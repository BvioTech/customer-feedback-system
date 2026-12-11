const roster = require('../roster');
const { unlink } = require('node:fs/promises');
const { koaBody } = require('koa-body');
const Account = require('../../account/model');
const Role = require('../../role/model');
const { check } = require('../commands');
const store = require('../storage');
const base = require('../feishu-base');
const documentImport = require('../feishu-document');
const org = require('../feishu-org');
const analyst = require('../agent');
const sync = require('../feishu-sync');
const { connect } = require('../feishu-client');
const multipart = koaBody({
  multipart: true,
  formidable: {
    multiples: true,
    maxFiles: 40,
    maxFileSize: 1024 ** 3,
    maxTotalFileSize: 1024 ** 3,
    maxFieldsSize: 512 * 1024,
  },
});

function staffNameFor({ username, feedbackStaffId }, bindings, list) {
  if (feedbackStaffId) return list.find(person => person.id === feedbackStaffId)?.name || username;
  return Object.hasOwn(bindings, username) ? bindings[username] : username;
}
async function activeStaffNames() {
  const roles = await Role.distinct('name', { canLoginAdmin: { $ne: false } });
  const users = await Account.find({ status: 'active', role: { $in: roles } }).select('username feedbackStaffId').lean();
  const bindings = JSON.parse(process.env.FEEDBACK_STAFF_MAP || '{}');
  const list = roster.rosterOf(await store.read());
  const active = new Set(users.map(account => staffNameFor(account, bindings, list)));
  return list.map((s) => s.name).filter((name) => active.has(name));
}
async function principal(ctx) {
  check(ctx.user?._id, '请先登录', 401);
  const a = await Account.findById(ctx.user._id)
    .select('username role status feedbackStaffId')
    .lean();
  const role = a && (await Role.findOne({ name: a.role }).lean());
  check(
    a?.status === 'active' && role && role.canLoginAdmin !== false,
    '需要有效的内部账号',
    403,
  );
  const bindings = JSON.parse(process.env.FEEDBACK_STAFF_MAP || '{}');
  const staffName = staffNameFor(a, bindings, roster.rosterOf(await store.read()));
  return {
    id: String(a._id),
    username: a.username,
    staffName,
    admin: a.role === 'admin',
  };
}
function endpoint(handler) {
  return async (ctx) => {
    ctx.set('Cache-Control', 'private, no-store');
    try {
      await handler(ctx, await principal(ctx));
    } catch (error) {
      const code = error.feedbackCode || error.status || 500;
      if (code === 500) ctx.app.emit('error', error, ctx);
      ctx.status = code;
      ctx.error(
        code,
        code === 500 ? '反馈服务暂时不可用，请重试' : error.message,
      );
    }
  };
}
module.exports = {
  name: '反馈工作台',
  '预览飞书来源@POST /feishu-preview': endpoint(async ctx => {
    const input = ctx.request.body || {};
    const conn = await connect(input.url,undefined,(await store.read()).feishuSources);
    ctx.success(conn.type === 'docx' ? await documentImport.preview(conn) : await base.preview(input, conn));
  }),
  '飞书导入预览@POST /base-preview': endpoint(async ctx => {
    const input = ctx.request.body || {};
    ctx.success(await base.preview(input,await connect(input.url,'base',(await store.read()).feishuSources)));
  }),
  '读取工作台@GET /workspace': endpoint(async (ctx, user) => {
    const state = await store.read();
    ctx.success({
      activeStaff: await activeStaffNames(),
      state: String(state.revision) === ctx.query.since ? null : ctx.query.format === 'summary' ? await store.workspace(state,ctx.query.since) : state,
      viewer: {
        username: user.username,
        staffName: user.staffName,
        admin: user.admin,
      },
    });
  }),
  '流程版本记录@GET /workflow-history': endpoint(async ctx => {
    ctx.success(await store.workflowHistory(ctx.query.before));
  }),
  '名册@GET /staff': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success(roster.rosterOf(await store.read()));
  }),
  '名册补齐@POST /staff-sync': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    const roles = await Role.distinct('name', { canLoginAdmin: { $ne: false } });
    const accounts = await Account.find({ status: 'active', role: { $in: roles } })
      .select('name feedbackStaffId')
      .lean();
    const known = new Set(roster.rosterOf(await store.read()).map((person) => person.name));
    let created = 0;
    for (const account of accounts) {
      const name = String(account.name || '').trim();
      if (!name || known.has(name)) continue;
      const person = await roster.ensureMember(name);
      if (!person) continue;
      known.add(name);
      created += 1;
      if (account.feedbackStaffId !== person.id) {
        await Account.updateOne({ _id: account._id }, { $set: { feedbackStaffId: person.id } });
      }
    }
    ctx.success({ created, accounts: accounts.length, staff: roster.rosterOf(await store.read()).length });
  }),
  '工单列表@GET /tickets': endpoint(async (ctx) => {
    ctx.success(await store.list(ctx.query));
  }),
  '读取工单@GET /tickets/:id': endpoint(async (ctx) => {
    const { tickets, revision } = await store.read();
    const ticket = tickets.find((t) => t.id === ctx.params.id);
    check(ticket, '工单不存在', 404);
    ctx.success({ ticket, revision });
  }),
  '办理反馈@POST /commands': endpoint(async (ctx, user) => {
    const parse = ctx.is('multipart/form-data');
    let files = [];
    try {
      if (parse) await multipart(ctx, async () => {});
      files = Object.values(ctx.request.files || {}).flat();
      let command = ctx.request.body;
      if (parse) {
        try {
          command = JSON.parse(command.command);
        } catch {
          check(false, '提交格式无效');
        }
      }
      check(
        command &&
          typeof command.kind === 'string' &&
          command.data &&
          !Array.isArray(command.data) &&
          typeof command.data === 'object',
        '无效的办理请求',
      );
      const respond = async result => {
        if (ctx.query.format === 'summary') {
          ctx.success({id:result.id,state:await store.workspace(result.state,command.revision)});
        } else ctx.success(result);
      };
      if (['action', 'assign', 'workflowPolicy', 'channel', 'contact', 'create', 'importSettings', 'baseRecord', 'baseCopy', 'feishuDocument'].includes(command.kind)) user.activeStaff = await activeStaffNames();
      check(command.kind !== 'importedTicket', '无效的办理请求');
      if (['baseRecord', 'baseCopy', 'feishuDocument'].includes(command.kind)) {
        const p = command.data;
        const registered = (await store.read()).feishuSources;
        check(!files.length, '飞书导入不接受额外上传');
        const save = (row, origin, attachments) => store.write('importedTicket', {
          channelId: p.channelId, contactOwner: p.contactOwner, row: {
            title: row.title, description: row.description, details: row.details,
            priority: row.priority, kind: row.kind
          }, origin
        }, attachments, command.revision, command.requestId, user);
        if (command.kind === 'feishuDocument') await respond(await documentImport.importDocument(p, save, registered));
        else if (command.kind === 'baseRecord') await respond(await base.importRecord(p, save, registered));
        else {
          const src = base.source(p.url, registered);
          const table = p.table || src.table;
          check(/^tbl[a-zA-Z0-9]{1,60}$/.test(table), '复制导入需要包含 table 的数据表链接');
          check(p.row && typeof p.row === 'object', '请选择要导入的记录');
          await respond(await save(p.row, { base: src.base, table, record: '', url: src.url + '?table=' + table }, []));
        }
        return;
      }
      await respond(
        await store.write(
          command.kind,
          command.data,
          files,
          command.revision,
          command.requestId,
          user,
        ),
      );
    } finally {
      await Promise.all(files.map((f) => unlink(f.filepath).catch(() => {})));
    }
  }),
  '预览飞书成员@POST /feishu-org-preview': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success(await org.preview(ctx.request.body?.departmentIds));
  }),
  '同步飞书成员@POST /feishu-org-sync': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success(await org.provision(ctx.request.body?.departmentIds));
  }),
  '导入飞书成员@POST /feishu-org-import': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success(await org.importMembers(ctx.request.body?.members));
  }),
  '同步状态@GET /feishu-sync-status': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success({
      last: await sync.lastRun(),
      sources: (await store.read()).feishuSources || [],
    });
  }),
  '立即同步@POST /feishu-sync-now': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    try {
      ctx.success(await sync.pollAndRecord());
    } catch (error) {
      ctx.success({ ok: false, error: String(error.message || error) });
    }
  }),
  '重建检索@POST /reindex': endpoint(async (ctx, user) => {
    check(user.admin, '需要管理员权限', 403);
    ctx.success(await store.reindex());
  }),
  '数据分析@POST /agent': endpoint(async (ctx, user) => {
    const body = ctx.request.body || {};
    ctx.success(await analyst.ask({
      question: body.question,
      history: body.history,
      model: body.model,
      userId: user.id,
    }));
  }),
  '分析会话列表@GET /agent/sessions': endpoint(async (ctx, user) => {
    ctx.success(await analyst.listSessions(user.id));
  }),
  '新建分析会话@POST /agent/sessions': endpoint(async (ctx, user) => {
    ctx.success(await analyst.createSession(user.id, ctx.request.body?.title));
  }),
  '读取分析会话@GET /agent/sessions/:id': endpoint(async (ctx, user) => {
    const session = await analyst.getSession(user.id, ctx.params.id);
    check(session, '会话不存在', 404);
    ctx.success(session);
  }),
  '删除分析会话@DEL /agent/sessions/:id': endpoint(async (ctx, user) => {
    ctx.success({ removed: await analyst.removeSession(user.id, ctx.params.id) });
  }),
  '会话内提问@POST /agent/sessions/:id/messages': async (ctx) => {
    let user;
    try {
      user = await principal(ctx);
    } catch (error) {
      ctx.status = error.status || 401;
      ctx.error(ctx.status, error.message);
      return;
    }
    const body = ctx.request.body || {};
    ctx.respond = false;
    ctx.res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    const abort = new AbortController();
    ctx.req.on('close', () => abort.abort());
    const write = (payload) => {
      if (!ctx.res.writableEnded) ctx.res.write(JSON.stringify(payload) + '\n');
    };
    try {
      const out = await analyst.streamSession({
        userId: user.id,
        sessionId: ctx.params.id,
        question: body.question,
        model: body.model,
        signal: abort.signal,
        onEvent: write,
      });
      write({ type: 'done', text: out.text });
    } catch (error) {
      if (error?.cause?.kind === 'limited') {
        write({ type: 'error', message: '这次回答超过长度上限，把问题问得更具体一点再试' });
      } else {
        write({ type: 'error', message: error?.message || '分析失败，请重试' });
      }
    } finally {
      ctx.res.end();
    }
  },
  '数据分析流@POST /agent/stream': async (ctx) => {
    let user;
    try {
      user = await principal(ctx);
    } catch (error) {
      ctx.status = error.status || 401;
      ctx.error(ctx.status, error.message);
      return;
    }
    const body = ctx.request.body || {};
    ctx.respond = false;
    ctx.res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    const abort = new AbortController();
    ctx.req.on('close', () => abort.abort());
    const write = (payload) => {
      if (!ctx.res.writableEnded) ctx.res.write(JSON.stringify(payload) + '\n');
    };
    try {
      const out = await analyst.stream({
        question: body.question,
        history: body.history,
        model: body.model,
        userId: user.id,
        signal: abort.signal,
        onEvent: write,
      });
      write({ type: 'done', text: out.text });
    } catch (error) {
      if (error?.cause?.kind === 'limited') {
        write({ type: 'error', message: '这次回答超过长度上限，把问题问得更具体一点再试' });
      } else {
        write({ type: 'error', message: error?.message || '分析失败，请重试' });
      }
    } finally {
      ctx.res.end();
    }
  },
  '下载材料@GET /files/:id': endpoint(async (ctx) => {
    const { item, stream } = await store.file(ctx.params.id);
    ctx.attachment(item.filename);
    ctx.type = 'application/octet-stream';
    ctx.set('X-Content-Type-Options', 'nosniff');
    ctx.length = item.length;
    ctx.body = stream;
  }),
};
