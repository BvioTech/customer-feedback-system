const { check } = require('./commands');
const { connect, json, withMaterials } = require('./feishu-client');

async function readDocument(conn, expectedRevision) {
  const path = '/docx/v1/documents/' + conn.token;
  const get = async (suffix) => (await json(path + suffix, { headers: conn.headers })).data;
  const { document } = await get('');
  const revision = document.revision_id;
  check(Number.isSafeInteger(revision) && revision > 0, '飞书返回的文档版本无效', 502);
  check(
    expectedRevision === undefined || revision === expectedRevision,
    '文档已更新，请重新预览再导入',
    409,
  );
  const { content } = await get('/raw_content');
  check(typeof content === 'string', '飞书返回的文档正文无效', 502);
  check(content.length <= 100000, '文档正文超过工单 10 万字符上限，请拆分反馈后再导入');
  const files = new Map(),
    embedded = new Set(),
    pages = new Set();
  let cursor = '';
  do {
    check(!pages.has(cursor), '飞书文档分页异常，请重试', 502);
    pages.add(cursor);
    const params = new URLSearchParams({ page_size: '500', document_revision_id: String(revision) });
    if (cursor) params.set('page_token', cursor);
    const page = await get('/blocks?' + params);
    for (const block of page.items || []) {
      const media = block.image || block.file;
      if (media) {
        check(media.token, '文档中有无法读取的图片或文件，请核对素材权限');
        if (!files.has(media.token))
          files.set(media.token, {
            file_token: media.token,
            image: !!block.image,
            name: media.name || (block.image ? '文档图片 ' : '文档附件 ') + (files.size + 1),
          });
      }
      if (block.sheet || block.bitable || block.board || block.iframe)
        embedded.add('嵌入的表格、画板和网页请在飞书原文中查看');
    }
    cursor = page.has_more ? page.page_token : '';
    check(!page.has_more || cursor, '飞书文档分页不完整，请重试', 502);
  } while (cursor);
  // raw_content reads the current version. Do not combine it with older blocks.
  check((await get('')).document.revision_id === revision, '文档在读取期间有更新，请重新预览', 409);
  check(files.size <= 40, '文档内的图片和文件超过单张工单 40 份的上限');
  return {
    document: conn.token,
    revision,
    title: document.title || '未命名文档',
    description: content,
    attachments: [...files.values()],
    warnings: [...embedded],
  };
}
async function preview(conn) {
  const doc = await readDocument(conn);
  return { type: 'docx', document: { ...doc, attachments: doc.attachments.map((f) => f.name) } };
}
async function importDocument(p, save, registered) {
  check(Number.isSafeInteger(p.revision) && p.revision > 0, '请先预览要导入的文档版本');
  const conn = await connect(p.url, 'docx', registered);
  check(p.document === conn.token, '来源文档已变化，请重新预览', 409);
  const doc = await readDocument(conn, p.revision);
  const row = { title: doc.title, description: doc.description, details: [], kind: '', priority: '' };
  const origin = { kind: 'docx', document: conn.token, revision: doc.revision, url: conn.url };
  return withMaterials(doc.attachments, conn.headers, (files) => save(row, origin, files));
}
module.exports = { preview, importDocument };
