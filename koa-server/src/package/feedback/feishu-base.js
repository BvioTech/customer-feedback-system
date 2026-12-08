const { createWriteStream } = require('node:fs');
const { mkdtemp, rm, stat } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { check } = require('./commands');
const root = 'https://open.feishu.cn/open-apis';

function source(input) {
  let url;
  try { url = new URL(input); } catch {}
  const base = url?.pathname.match(/^\/base\/([a-zA-Z0-9]+)\/?$/)?.[1];
  check(base && url.protocol === 'https:' && /^[a-z0-9-]+\.feishu\.cn$/.test(url.host), '请粘贴飞书多维表格链接');
  const allowed = (process.env.FEISHU_FEEDBACK_BASES || '').split(',').map(s => s.trim().replace(/\/$/, ''));
  check(allowed.includes(url.origin + '/base/' + base), '此表未设为工作台反馈来源', 403);
  return { base, url: url.origin + '/base/' + base, table: url.searchParams.get('table') || '' };
}
async function json(path, init) {
  let res, data;
  try {
    res = await fetch(root + path, { ...init, signal: AbortSignal.timeout(20000) });
    data = await res.json();
  } catch { check(false, '连接飞书超时或响应不可读，请重试', 502); }
  check(res.ok && data.code === 0, '飞书读取失败（' + (data.code || res.status) + '），请检查应用只读权限及表格共享范围', 422);
  return data;
}
async function connect(input) {
  const src = source(input);
  const auth = await json('/auth/v3/tenant_access_token/internal', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: process.env.FEISHU_APP_ID, app_secret: process.env.FEISHU_APP_SECRET })
  });
  const headers = { Authorization: 'Bearer ' + auth.tenant_access_token };
  const tablesPath = '/bitable/v1/apps/' + src.base + '/tables';
  return { src, headers, tablesPath };
}
function tablePath(conn, table) {
  check(/^tbl[a-zA-Z0-9]{1,60}$/.test(table), '请选择有效的数据表');
  return conn.tablesPath + '/' + table + '/records';
}
function cell(value) {
  if (Array.isArray(value)) return value.map(cell).filter(Boolean).join(' ');
  if (value && typeof value === 'object') return value.text || value.name || value.link || '';
  return value == null ? '' : String(value);
}
function mapRecord(record) {
  const f = record.fields;
  const title = cell(f['需求'] || f['反馈标题'] || f['标题']).trim();
  const description = cell(f.Why || f['原始反馈'] || f['问题描述']);
  const priority = cell(f['优先级']), kind = cell(f['需求类型']);
  const attachments = Object.values(f).filter(Array.isArray).flat().filter(v => v?.file_token);
  const details = ['需求编号','提交人','提出人','优先级','需求类型','工程师留言/反馈'].map(k => cell(f[k]) && k + '：' + cell(f[k])).filter(Boolean);
  return { id: record.record_id, title, description, priority, kind, details, attachments };
}
async function preview(p) {
  const conn = await connect(p.url);
  const page = new URLSearchParams({page_size: '100'});
  if (p.cursor) page.set('page_token', String(p.cursor));
  const table = p.table || conn.src.table;
  const path = table ? tablePath(conn, table) : conn.tablesPath;
  const { data } = await json(path + '?' + page, { headers: conn.headers });
  if (!table) return { tables: data.items.map(t => ({ id: t.table_id, name: t.name })), cursor: data.has_more ? data.page_token : '' };
  const rows = data.items.map(mapRecord).map(({ attachments, ...row }) => ({ ...row, attachments: attachments.map(a => a.name) }));
  return { rows, table, cursor: data.has_more ? data.page_token : '' };
}
async function importRecord(p, save) {
  const conn = await connect(p.url);
  check(/^rec[a-zA-Z0-9]{1,70}$/.test(p.record), '请选择飞书记录');
  const { data } = await json(tablePath(conn, p.table) + '/' + p.record, { headers: conn.headers });
  const row = mapRecord(data.record);
  check(row.title, '本行缺少需求或标题');
  const sourceUrl = conn.src.url + '?table=' + p.table + '&record=' + row.id;
  const dir = await mkdtemp(join(tmpdir(), 'feedback-base-'));
  try {
    const files = [];
    let total = 0;
    check(row.attachments.length <= 40, '该记录的附件超过 40 份');
    for (const a of row.attachments) {
      check(/^[a-zA-Z0-9_-]+$/.test(a.file_token), '飞书附件标识无效');
      const res = await fetch(root + '/drive/v1/medias/' + a.file_token + '/download', { headers: conn.headers, signal: AbortSignal.timeout(90000) });
      check(res.ok && res.body, '飞书附件「' + a.name + '」下载失败，本行尚未导入', 422);
      const filepath = join(dir, String(files.length));
      const limit = new Transform({ transform(chunk, encoding, done) {
        total += chunk.length;
        done(total > 1024 ** 3 ? new Error('附件超过工作台大小限制') : null, chunk);
      } });
      await pipeline(Readable.fromWeb(res.body), limit, createWriteStream(filepath));
      const { size } = await stat(filepath);
      check(a.size == null || size === a.size, '附件大小不符，请重试');
      files.push({ filepath, originalFilename: a.name, mimetype: a.type || 'application/octet-stream', size });
    }
    return await save(row, { base: conn.src.base, table: p.table, record: row.id, url: sourceUrl }, files);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
module.exports = { preview, importRecord, source };

