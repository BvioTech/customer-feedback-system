const { staff } = require('../../../../../shared/feedback/staff.ts');
const { unlink } = require('node:fs/promises');
const { koaBody } = require('koa-body');
const Account = require('../../account/model');
const Role = require('../../role/model');
const { check } = require('../commands');
const store = require('../storage');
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

function staffNameFor(username, bindings) {
  return Object.hasOwn(bindings, username) ? bindings[username] : username;
}
async function activeStaffNames() {
  const roles = await Role.distinct('name', { canLoginAdmin: { $ne: false } });
  const users = await Account.distinct('username', { status: 'active', role: { $in: roles } });
  const bindings = JSON.parse(process.env.FEEDBACK_STAFF_MAP || '{}');
  const active = new Set(users.map((name) => staffNameFor(name, bindings)));
  return staff.map((s) => s.name).filter((name) => active.has(name));
}
async function principal(ctx) {
  check(ctx.user?._id, '请先登录', 401);
  const a = await Account.findById(ctx.user._id)
    .select('username role status')
    .lean();
  const role = a && (await Role.findOne({ name: a.role }).lean());
  check(
    a?.status === 'active' && role && role.canLoginAdmin !== false,
    '需要有效的内部账号',
    403,
  );
  const bindings = JSON.parse(process.env.FEEDBACK_STAFF_MAP || '{}');
  const staffName = staffNameFor(a.username, bindings);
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
  '读取工作台@GET /workspace': endpoint(async (ctx, user) => {
    const state = await store.read();
    ctx.success({
      activeStaff: await activeStaffNames(),
      state: String(state.revision) === ctx.query.since ? null : state,
      viewer: {
        username: user.username,
        staffName: user.staffName,
        admin: user.admin,
      },
    });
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
      if (['channel', 'contact', 'create', 'importSettings'].includes(command.kind)) user.activeStaff = await activeStaffNames();
      ctx.success(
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
  '下载材料@GET /files/:id': endpoint(async (ctx) => {
    const { item, stream } = await store.file(ctx.params.id);
    ctx.attachment(item.filename);
    ctx.type = 'application/octet-stream';
    ctx.set('X-Content-Type-Options', 'nosniff');
    ctx.length = item.length;
    ctx.body = stream;
  }),
};
