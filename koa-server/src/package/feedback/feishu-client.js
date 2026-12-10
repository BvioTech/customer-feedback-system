const { createWriteStream } = require('node:fs');
const { mkdtemp, rm, stat } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { check } = require('./commands');

const root = 'https://open.feishu.cn/open-apis';
function parseLink(input) {
  let url;
  try {
    url = new URL(input);
  } catch {}
  const match = url?.pathname.match(/^\/(base|docx|wiki)\/([a-zA-Z0-9]+)\/?$/);
  check(
    match &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      /^[a-z0-9-]+\.feishu\.cn$/.test(url.host),
    '请粘贴飞书新版文档、多维表格或知识库节点链接',
  );
  return {
    type: match[1],
    token: match[2],
    url: url.origin + '/' + match[1] + '/' + match[2],
    table: url.searchParams.get('table') || '',
    view: url.searchParams.get('view') || '',
    record: url.searchParams.get('record') || '',
  };
}
function sourceCatalog(registered = []) {
  const entries = new Map();
  for (const [type, list] of Object.entries({
    base: process.env.FEISHU_FEEDBACK_BASES,
    docx: process.env.FEISHU_FEEDBACK_DOCS,
  })) {
    for (const raw of (list || '').split(',')) {
      if (!raw.trim()) continue;
      try {
        const link = parseLink(raw.trim());
        const name = (type === 'base' ? '多维表格' : '文档') + ' · ' + link.token.slice(-6);
        entries.set(link.url, { url: link.url, type, name, enabled: true, sync: 'off' });
      } catch {
        /* Ignore malformed deployment entries. */
      }
    }
  }
  for (const item of registered) entries.set(item.url, { sync: 'off', ...item });
  return [...entries.values()];
}
function allowedTypes(link, registered) {
  return sourceCatalog(registered)
    .filter((s) => s.url === link.url && s.enabled)
    .map((s) => s.type);
}
async function json(path, init) {
  let res, data;
  try {
    res = await fetch(root + path, { ...init, signal: AbortSignal.timeout(20000) });
    data = await res.json();
  } catch {
    check(false, '连接飞书超时或响应不可读，请重试', 502);
  }
  if (res.status === 401) cachedAuth = undefined;
  check(
    res.ok && data?.code === 0,
    '飞书读取失败（' + (data?.code || res.status) + '），请核对只读权限与来源的共享范围',
    422,
  );
  return data;
}
let cachedAuth;
function tenantToken() {
  // 环境变量可能带尾随空白（例如 Vault 写入时多出的换行），飞书会直接判为 app secret invalid。
  const appId = String(process.env.FEISHU_APP_ID || '').trim(),
    secret = String(process.env.FEISHU_APP_SECRET || '').trim();
  check(appId && secret, '工作台尚未配置飞书应用凭据', 503);
  if (cachedAuth?.appId === appId && cachedAuth.secret === secret && cachedAuth.until > Date.now())
    return cachedAuth.token;
  const entry = { appId, secret, until: Infinity };
  entry.token = json('/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: appId, app_secret: secret }),
  })
    .then((auth) => {
      check(
        typeof auth.tenant_access_token === 'string' && auth.tenant_access_token,
        '飞书未返回有效应用凭据',
        502,
      );
      entry.until = Date.now() + Math.max(0, (Number(auth.expire) || 0) - 60) * 1000;
      return auth.tenant_access_token;
    })
    .catch((error) => {
      if (cachedAuth === entry) cachedAuth = undefined;
      throw error;
    });
  cachedAuth = entry;
  return entry.token;
}
async function connect(input, expected, registered) {
  const link = parseLink(input);
  const allowed = allowedTypes(link, registered);
  check(
    allowed.length && (link.type === 'wiki' || allowed.includes(link.type)),
    '此链接未设为工作台反馈来源',
    403,
  );
  const headers = { Authorization: 'Bearer ' + (await tenantToken()) };
  let { type, token } = link;
  if (type === 'wiki') {
    const { data } = await json('/wiki/v2/spaces/get_node?token=' + token, { headers });
    type = data.node.obj_type === 'bitable' ? 'base' : data.node.obj_type;
    token = data.node.obj_token;
  }
  check(['docx', 'base'].includes(type), '此知识库节点不是新版文档或多维表格');
  check(allowed.includes(type), '来源类型与配置不符', 403);
  check(!expected || type === expected, '请重新预览并确认来源类型');
  check(/^[a-zA-Z0-9]+$/.test(token), '飞书返回的来源标识无效', 502);
  return { ...link, type, token, headers };
}
// Only forward the permission parameter from Feishu's own media URL. All
// authenticated requests use the fixed Open Platform origin.
function mediaPath(file) {
  check(/^[a-zA-Z0-9_-]+$/.test(file.file_token), '飞书附件标识无效');
  const path = '/drive/v1/medias/' + file.file_token + '/download';
  let extra;
  if (file.url) {
    const url = new URL(file.url, root);
    if (url.origin === new URL(root).origin) extra = url.searchParams.get('extra');
  }
  return path + (extra ? '?' + new URLSearchParams({ extra }) : '');
}
async function withMaterials(attachments, headers, save) {
  check(attachments.length <= 40, '一个工单最多可导入 40 份附件');
  if (!attachments.length) return save([]);
  const dir = await mkdtemp(join(tmpdir(), 'feedback-feishu-'));
  const files = [];
  let total = 0;
  try {
    for (const file of attachments) {
      const path = mediaPath(file);
      const filepath = join(dir, String(files.length));
      let size, mimetype;
      try {
        const res = await fetch(root + path, { headers, signal: AbortSignal.timeout(90000) });
        check(res.ok && res.body, '无法读取附件「' + file.name + '」，请核对素材读取权限', 422);
        mimetype =
          file.type || res.headers.get('content-type')?.split(';')[0] || 'application/octet-stream';
        const limit = new Transform({
          transform(chunk, encoding, done) {
            total += chunk.length;
            done(
              total > 1024 ** 3
                ? Object.assign(new Error('附件合计超过 1 GB'), { feedbackCode: 422 })
                : null,
              chunk,
            );
          },
        });
        await pipeline(Readable.fromWeb(res.body), limit, createWriteStream(filepath));
        size = (await stat(filepath)).size;
        if (file.image && mimetype === 'application/octet-stream') {
          const image = await require('sharp')(filepath)
            .metadata()
            .catch(() => null);
          if (['png', 'jpeg', 'webp', 'gif'].includes(image?.format))
            mimetype = 'image/' + image.format;
        }
        check(file.size == null || Number(file.size) === size, '附件大小不符，请重新导入');
      } catch (err) {
        if (err.feedbackCode) throw err;
        check(false, '读取附件「' + file.name + '」失败，请重试', 502);
      }
      files.push({ filepath, originalFilename: file.name, mimetype, size });
    }
    return await save(files);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
module.exports = { parseLink, sourceCatalog, allowedTypes, connect, json, withMaterials, tenantToken };
