const { createHash } = require('node:crypto');
const { check } = require('./commands');
const { parseLink, allowedTypes, connect, json, withMaterials } = require('./feishu-client');

// Copied rows need a registered base but do not require an online API read.
function source(input, registered) {
  const link = parseLink(input);
  check(link.type === 'base', '复制导入需要打开原多维表格的数据表链接');
  check(allowedTypes(link, registered).includes('base'), '此表未设为工作台反馈来源', 403);
  return { base: link.token, url: link.url, table: link.table };
}
function recordsPath(conn, table) {
  check(/^tbl[a-zA-Z0-9]{1,60}$/.test(table), '请选择有效的数据表');
  return '/bitable/v1/apps/' + conn.token + '/tables/' + table + '/records';
}
function cell(value) {
  if (Array.isArray(value)) return value.map(cell).filter(Boolean).join(' ');
  if (value && typeof value === 'object') return String(value.text || value.name || value.link || '');
  return value == null ? '' : String(value);
}
function mapRecord(record, mapping = {}) {
  check(
    mapping &&
      typeof mapping === 'object' &&
      ['title', 'description'].every(
        (key) =>
          mapping[key] == null || (typeof mapping[key] === 'string' && mapping[key].length <= 200),
      ),
    '字段映射无效',
  );
  const f = record.fields || {};
  const columns = Object.keys(f).sort();
  const findColumn = (key, defaults) => mapping[key] || defaults.find((name) => cell(f[name]));
  const titleColumn = findColumn('title', ['需求', '反馈标题', '标题', '问题标题', '问题']);
  const descriptionColumn = findColumn('description', ['Why', '原始反馈', '问题描述', '描述']);
  const value = (key) => (key && Object.hasOwn(f, key) ? cell(f[key]).trim() : '');
  const title = value(titleColumn),
    description = value(descriptionColumn);
  const priority = value('优先级'),
    kind = value('需求类型') || value('反馈类型');
  const attachments = [],
    details = [];
  for (const column of columns) {
    const data = f[column];
    const files = Array.isArray(data) ? data.filter((item) => item?.file_token) : [];
    if (files.length) attachments.push(...files);
    else if (column !== titleColumn && column !== descriptionColumn && value(column)) {
      details.push(column + '：' + value(column));
    }
  }
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([title, description]))
    .digest('hex');
  const snapshot = createHash('sha256')
    .update(
      JSON.stringify([
        title,
        description,
        priority,
        kind,
        details,
        attachments.map((a) => [a.file_token, a.name, a.size]),
      ]),
    )
    .digest('hex');
  return {
    id: record.record_id,
    title,
    description,
    priority,
    kind,
    details,
    attachments,
    snapshot,
    fingerprint,
  };
}
async function preview(p, conn) {
  conn ||= await connect(p.url, 'base');
  const table = p.table || conn.table;
  const params = new URLSearchParams({ page_size: '100' });
  if (p.cursor) params.set('page_token', String(p.cursor));
  if (!table) {
    const { data } = await json('/bitable/v1/apps/' + conn.token + '/tables?' + params, {
      headers: conn.headers,
    });
    return {
      type: 'base',
      tables: (data.items || []).map((t) => ({ id: t.table_id, name: t.name })),
      cursor: data.has_more ? data.page_token : '',
    };
  }
  const path = recordsPath(conn, table);
  let records,
    cursor = '';
  if (conn.record && table === conn.table) {
    check(/^rec[a-zA-Z0-9]+$/.test(conn.record), '记录链接无效');
    const { data } = await json(path + '/' + conn.record, { headers: conn.headers });
    records = [data.record];
  } else {
    if (conn.view && table === conn.table) params.set('view_id', conn.view);
    const { data } = await json(path + '?' + params, { headers: conn.headers });
    records = data.items || [];
    cursor = data.has_more ? data.page_token : '';
  }
  const columns = [...new Set(records.flatMap((r) => Object.keys(r.fields || {})))];
  const rows = records
    .map((r) => mapRecord(r, p.mapping))
    .map(({ attachments, ...row }) => ({
      ...row,
      attachments: attachments.map((a) => a.name),
    }));
  return { type: 'base', base: conn.token, rows, columns, table, cursor };
}
async function importRecord(p, save, registered) {
  const conn = await connect(p.url, 'base', registered);
  check(/^rec[a-zA-Z0-9]{1,70}$/.test(p.record), '请选择飞书记录');
  const { data } = await json(recordsPath(conn, p.table) + '/' + p.record, { headers: conn.headers });
  const row = mapRecord(data.record, p.mapping);
  check(!p.snapshot || p.snapshot === row.snapshot, '飞书记录已更新，请重新预览', 409);
  check(row.title, '本行缺少标题，请选择标题列');
  const origin = {
    base: conn.token,
    table: p.table,
    record: row.id,
    url: conn.url + '?' + new URLSearchParams({ table: p.table, record: row.id }),
  };
  return withMaterials(row.attachments, conn.headers, (files) => save(row, origin, files));
}
module.exports = { preview, importRecord, source, mapRecord };
