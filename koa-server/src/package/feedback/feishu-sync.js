const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { check } = require('./commands');
const rowMapper = require('./feishu-base');
const { parseLink, sourceCatalog, tenantToken } = require('./feishu-client');
const roster = require('./roster');
const Account = require('../account/model');
const Role = require('../role/model');
const log = require('../../../util/log');

const ROOT = 'https://open.feishu.cn/open-apis';
const INTERVAL_INBOUND = 15 * 60 * 1000;
const INTERVAL_OUTBOUND = 30 * 1000;
const COLUMNS = {
  number: '工单编号（系统）',
  stage: '工单状态（系统）',
  owner: '当前经办（系统）',
  result: '处理结果（系统）',
  release: '交付版本（系统）',
  syncedAt: '最后同步（系统）',
};

const db = () => mongoose.connection.db;
const outbox = () => db().collection('feedback_feishu_outbox');
const fieldsReady = new Map();

function store() {
  // storage requires this module lazily; keep the cycle one-directional.
  return require('./storage');
}
function stamp(at = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    at.getFullYear() + '-' + pad(at.getMonth() + 1) + '-' + pad(at.getDate()) + ' ' +
    pad(at.getHours()) + ':' + pad(at.getMinutes())
  );
}
async function feishu(path, init, what) {
  const headers = {
    ...(await authHeaders()),
    ...(init.body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
  };
  let response, data;
  try {
    response = await fetch(ROOT + path, { ...init, headers, signal: AbortSignal.timeout(20000) });
    data = await response.json();
  } catch {
    throw new Error(what + '失败：连接飞书超时');
  }
  if (!response.ok || data.code !== 0) {
    const detail = data?.code || response.status;
    const hint = [99991672, 91403, 1254302].includes(detail)
      ? '，请给应用开通多维表格编辑权限（bitable:app）并把表授权给应用'
      : '';
    throw new Error(what + '失败（' + detail + '）' + (data?.msg ? '：' + data.msg : '') + hint);
  }
  return data.data;
}
let authCache;
async function authHeaders() {
  const appId = process.env.FEISHU_APP_ID;
  if (authCache && authCache.appId === appId && authCache.until > Date.now()) {
    return { Authorization: 'Bearer ' + authCache.token };
  }
  const token = await tenantToken();
  authCache = { appId, token, until: Date.now() + 10 * 60 * 1000 };
  return { Authorization: 'Bearer ' + token };
}
async function ensureColumns(base, table) {
  const key = base + '|' + table;
  if (fieldsReady.has(key)) return fieldsReady.get(key);
  const { items } = await feishu(
    '/bitable/v1/apps/' + base + '/tables/' + table + '/fields?page_size=100',
    { method: 'GET' },
    '读取表格列',
  );
  const names = new Set((items || []).map((f) => f.field_name));
  for (const name of Object.values(COLUMNS)) {
    if (names.has(name)) continue;
    await feishu(
      '/bitable/v1/apps/' + base + '/tables/' + table + '/fields',
      { method: 'POST', body: JSON.stringify({ field_name: name, type: 1 }) },
      '新建列「' + name + '」',
    );
    names.add(name);
  }
  fieldsReady.set(key, names);
  return names;
}
function appendLine(existing, line) {
  const rows = String(existing || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (rows.at(-1) === line) return rows.join('\n');
  rows.push(line);
  return rows.slice(-30).join('\n');
}
function recordUrl(source) {
  return source.url ? source.url.split('?')[0] : '';
}
async function activeStaffNames() {
  const roles = await Role.distinct('name', { canLoginAdmin: { $ne: false } });
  const users = await Account.find({ status: 'active', role: { $in: roles } })
    .select('username feedbackStaffId')
    .lean();
  const bindings = JSON.parse(process.env.FEEDBACK_STAFF_MAP || '{}');
  const list = roster.rosterOf(await store().read());
  const names = new Set(
    users.map((a) =>
      a.feedbackStaffId
        ? list.find((x) => x.id === a.feedbackStaffId)?.name || a.username
        : Object.hasOwn(bindings, a.username) ? bindings[a.username] : a.username,
    ),
  );
  return list.map((s) => s.name).filter((name) => names.has(name));
}
function entryChannel(state, active) {
  for (const channel of state.channels || []) {
    if (!channel.enabled) continue;
    const owner = (channel.members || []).find((name) => active.includes(name));
    if (owner) return { channelId: channel.id, contactOwner: owner };
  }
  return null;
}
// 同步开关存放在来源配置里，管理员在「业务管理 → 飞书来源」逐条控制。
function syncMode(sources, base) {
  for (const item of sources || []) {
    if (item.type !== 'base') continue;
    try {
      if (parseLink(item.url).token === base) return item.sync || 'off';
    } catch {
      // Ignore malformed entries.
    }
  }
  return 'off';
}
async function systemUser(active) {
  const account = await Account.findOne({ username: 'feishu-sync' }).lean();
  return {
    id: account?._id?.toString() || 'system:feishu-sync',
    username: account?.username || 'feishu-sync',
    staffName: '飞书同步',
    admin: true,
    activeStaff: active,
  };
}
async function enqueue(ticketId, workspace) {
  if (!ticketId) return;
  // 调用方（storage.write）已经算好提交后的工作区快照，无需再全量 read 一次。
  const state = workspace || (await store().read());
  const ticket = state.tickets.find((t) => t.id === ticketId);
  const source = ticket?.feishuSource;
  if (!source?.base || !source.table || !source.record) return;
  if (syncMode(state.feishuSources, source.base) !== 'both') return;
  await outbox().updateOne(
    { ticketId, record: source.record, status: 'pending' },
    {
      $setOnInsert: { ticketId, base: source.base, table: source.table, record: source.record, at: new Date() },
      $set: { nextAt: new Date(), attempts: 0 },
    },
    { upsert: true },
  );
}
async function push(job, ticket) {
  if (!ticket?.feishuSource?.record) return;
  await ensureColumns(job.base, job.table);
  const current = await feishu(
    '/bitable/v1/apps/' + job.base + '/tables/' + job.table + '/records/' + job.record,
    { method: 'GET' },
    '读取飞书记录',
  );
  const existing = current.record?.fields || {};
  const now = stamp();
  const lastLog = ticket.logs?.at(-1);
  const next = {
    [COLUMNS.number]: existing[COLUMNS.number] || ticket.id,
    [COLUMNS.stage]: appendLine(
      existing[COLUMNS.stage],
      now + ' ' + ticket.stage + (ticket.team ? ' · ' + ticket.team : '') +
        (ticket.owner ? ' · ' + ticket.owner : ''),
    ),
    [COLUMNS.owner]: ticket.owner || ticket.team || '',
    [COLUMNS.release]: ticket.release?.version || existing[COLUMNS.release] || '',
    [COLUMNS.syncedAt]: now,
  };
  if (lastLog && ['完成并关闭', '终止并关闭', '不进入研发'].includes(lastLog.action)) {
    next[COLUMNS.result] = appendLine(
      existing[COLUMNS.result],
      now + ' ' + lastLog.action + (lastLog.detail ? '：' + lastLog.detail : ''),
    );
  } else if (existing[COLUMNS.result]) {
    next[COLUMNS.result] = existing[COLUMNS.result];
  }
  const changed = Object.entries(next).some(([name, value]) => String(existing[name] ?? '') !== String(value));
  if (!changed) return;
  await feishu(
    '/bitable/v1/apps/' + job.base + '/tables/' + job.table + '/records/' + job.record,
    { method: 'PUT', body: JSON.stringify({ fields: next }) },
    '回写工单进度',
  );
}
async function flush(limit = 20) {
  const jobs = await outbox()
    .find({ status: 'pending', nextAt: { $lte: new Date() } })
    .sort({ at: 1 })
    .limit(limit)
    .toArray();
  if (!jobs.length) return 0;
  // 同一记录多次变更只发最后一版，旧的直接作废，避免重复读写飞书。
  const latest = new Map();
  for (const job of jobs) {
    const key = job.base + '|' + job.table + '|' + job.record;
    const kept = latest.get(key);
    if (kept && kept.at > job.at) {
      await outbox().updateOne(
        { _id: job._id },
        { $set: { status: 'done', doneAt: new Date(), note: 'superseded' }, $unset: { nextAt: '' } },
      );
      continue;
    }
    if (kept) {
      await outbox().updateOne(
        { _id: kept._id },
        { $set: { status: 'done', doneAt: new Date(), note: 'superseded' }, $unset: { nextAt: '' } },
      );
    }
    latest.set(key, job);
  }
  // 整批共用一次工作区快照，而不是每个任务各读一次。
  const state = await store().read();
  const tickets = new Map(state.tickets.map((t) => [t.id, t]));
  for (const job of latest.values()) {
    try {
      // 管理员关掉回写后，排队中的任务直接作废，不再打飞书接口。
      if (syncMode(state.feishuSources, job.base) !== 'both') {
        await outbox().updateOne(
          { _id: job._id },
          { $set: { status: 'done', doneAt: new Date(), note: 'sync off' }, $unset: { nextAt: '' } },
        );
        continue;
      }
      await push(job, tickets.get(job.ticketId));
      await outbox().updateOne(
        { _id: job._id },
        { $set: { status: 'done', doneAt: new Date(), error: '' }, $unset: { nextAt: '' } },
      );
    } catch (error) {
      const message = String(error.message);
      const permission = /权限|Access denied|99991672/.test(message);
      const attempts = (job.attempts || 0) + 1;
      const failed = permission || attempts >= 5;
      await outbox().updateOne(
        { _id: job._id },
        {
          $set: {
            attempts,
            status: failed ? 'failed' : 'pending',
            error: message.slice(0, 300),
            nextAt: new Date(Date.now() + Math.min(30, 2 ** attempts) * 60000),
          },
        },
      );
      log.error('Feedback Feishu writeback ' + job.ticketId + ': ' + message);
    }
  }
  return latest.size;
}
async function ingest(source, tableId, record, user, mapping) {
  const row = rowMapper.mapRecord(record, mapping);
  if (!row.title) return 'skipped';
  const state = await store().read();
  const existing = state.tickets.find((t) => {
    const src = t.feishuSource;
    return src && src.kind !== 'docx' && src.base === source.base && src.table === tableId && src.record === row.id;
  });
  if (existing) {
    if (existing.feishuSource.fingerprint === row.fingerprint) return 'unchanged';
    const revision = state.revision;
    await store().write(
      'note',
      { ticketId: existing.id, note: '飞书来源记录有更新：' + row.title + '（' + recordUrl(existing.feishuSource) + '）' },
      [],
      revision,
      randomUUID(),
      user,
    );
    await db()
      .collection('feedback_feishu_sync')
      .updateOne(
        { ticketId: existing.id },
        { $set: { base: source.base, table: tableId, record: row.id, fingerprint: row.fingerprint, syncedAt: new Date() } },
        { upsert: true },
      );
    return 'updated';
  }
  const entry = entryChannel(state, user.activeStaff);
  if (!entry) throw new Error('没有可用的渠道跟进人，无法自动建单');
  const origin = {
    base: source.base,
    table: tableId,
    record: row.id,
    url: source.url + '?' + new URLSearchParams({ table: tableId, record: row.id }),
  };
  await store().write(
    'importedTicket',
    { ...entry, row: { title: row.title, description: row.description, details: row.details, priority: row.priority, kind: row.kind }, origin },
    [],
    state.revision,
    randomUUID(),
    user,
  );
  await db()
    .collection('feedback_feishu_sync')
    .updateOne(
      { base: source.base, table: tableId, record: row.id },
      { $set: { fingerprint: row.fingerprint, syncedAt: new Date(), createdAt: new Date() } },
      { upsert: true },
    );
  return 'created';
}
const runs = () => mongoose.connection.db.collection('feedback_sync_runs');
async function recordRun(entry) {
  try {
    await runs().insertOne({ ...entry, at: new Date() });
    await runs().deleteMany({ at: { $lt: new Date(Date.now() - 30 * 86400000) } });
  } catch {
    // 记录失败不影响同步本身
  }
}
async function lastRun() {
  if (!mongoose.connection.db) return null;
  const row = await runs().find({}).sort({ at: -1 }).limit(1).next();
  return row ? { ...row, _id: undefined } : null;
}
async function poll() {
  const startedAt = new Date();
  const state = await store().read();
  const sources = sourceCatalog(state.feishuSources).filter(
    (s) => s.enabled && s.type === 'base' && (s.sync === 'in' || s.sync === 'both'),
  );
  if (!sources.length) return { created: 0, updated: 0, scanned: 0 };
  const active = await activeStaffNames();
  if (!active.length) throw new Error('没有可用的工单经办账号，跳过飞书同步');
  const user = await systemUser(active);
  const result = { created: 0, updated: 0, scanned: 0, errors: [] };
  for (const source of sources) {
    const link = parseLink(source.url);
    if (link.type !== 'base') continue;
    const tables = await feishu(
      '/bitable/v1/apps/' + link.token + '/tables?page_size=100',
      { method: 'GET' },
      '读取数据表目录',
    );
    for (const table of tables.items || []) {
      let pageToken = '';
      do {
        const params = new URLSearchParams({ page_size: '100' });
        if (pageToken) params.set('page_token', pageToken);
        const page = await feishu(
          '/bitable/v1/apps/' + link.token + '/tables/' + table.table_id + '/records?' + params,
          { method: 'GET' },
          '读取表 ' + table.name + ' 的记录',
        );
        for (const record of page.items || []) {
          result.scanned += 1;
          try {
            const outcome = await ingest({ base: link.token, url: source.url }, table.table_id, record, user);
            if (outcome === 'created') result.created += 1;
            if (outcome === 'updated') result.updated += 1;
          } catch (error) {
            const message = String(error.message || error);
            if (result.errors.length < 5) result.errors.push({ record: record.record_id, message });
            log.error('Feedback Feishu ingest ' + record.record_id + ': ' + message);
          }
        }
        pageToken = page.has_more ? page.page_token : '';
      } while (pageToken);
    }
  }
  return { ...result, at: new Date(), ok: true };
}
async function pollAndRecord() {
  try {
    const result = await poll();
    await recordRun(result);
    return result;
  } catch (error) {
    await recordRun({ ok: false, scanned: 0, created: 0, updated: 0, error: String(error.message || error) });
    throw error;
  }
}
function start() {
  const inbound = async () => {
    try {
      const result = await pollAndRecord();
      if (result.scanned) log.log('Feishu sync: scanned ' + result.scanned + ', created ' + result.created + ', updated ' + result.updated);
    } catch (error) {
      log.error('Feishu sync poll: ' + error.message);
    } finally {
      setTimeout(inbound, INTERVAL_INBOUND).unref();
    }
  };
  const outbound = async () => {
    try {
      await flush();
    } catch (error) {
      log.error('Feishu sync flush: ' + error.message);
    } finally {
      setTimeout(outbound, INTERVAL_OUTBOUND).unref();
    }
  };
  setTimeout(inbound, 20000).unref();
  setTimeout(outbound, 10000).unref();
}

module.exports = { enqueue, flush, poll, pollAndRecord, lastRun, start, COLUMNS };
