// Loaded only by the isolated E2E server. Match Open Platform calls and leave the app's other fetches intact.
const originalFetch = global.fetch
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jh1sAAAAASUVORK5CYII=',
  'base64'
)
global.fetch = async (input, init) => {
  const url = new URL(input)
  if (url.origin !== 'https://open.feishu.cn') return originalFetch(input, init)
  const ok = (data) => Response.json({ code: 0, data })
  const path = url.pathname.replace('/open-apis', '')
  if (path === '/auth/v3/tenant_access_token/internal')
    return Response.json({ code: 0, tenant_access_token: 'fixture' })
  if (init?.headers?.Authorization !== 'Bearer fixture') return new Response(null, { status: 401 })
  if (path === '/wiki/v2/spaces/get_node')
    return ok({ node: { obj_type: 'docx', obj_token: 'docTest' } })
  if (path.startsWith('/docx/v1/documents/')) {
    const broken = path.includes('/broken')
    if (path.endsWith('/raw_content'))
      return ok({ content: '升级后设备无法配对。\n第二次连接仍失败。' })
    if (path.endsWith('/blocks')) {
      if (url.searchParams.get('document_revision_id') !== '5') throw Error('Missing document revision')
      return url.searchParams.has('page_token')
        ? ok({
            items: [
              { file: { token: broken ? 'missing' : 'log', name: '诊断日志.txt' } },
              { sheet: {} }
            ],
            has_more: false
          })
        : ok({ items: [{ image: { token: 'image' } }], has_more: true, page_token: 'p2' })
    }
    return ok({ document: { revision_id: 5, title: '配对异常现场报告' } })
  }
  const record = {
    record_id: 'recMapped',
    fields: {
      现场事项: '反馈现场 A',
      现象原文: '重启时配对失败',
      系统版本: 'Android 15',
      优先级: 'P1',
      证据: [
        {
          file_token: 'baseLog',
          name: '证据.txt',
          size: 3,
          type: 'text/plain',
          url: 'https://open.feishu.cn/open-apis/drive/v1/medias/baseLog/download?extra=fixture-context'
        }
      ]
    }
  }
  if (path === '/bitable/v1/apps/sample/tables')
    return ok({ items: [{ table_id: 'tblTest', name: '反馈收集' }] })
  if (path.endsWith('/records')) return ok({ items: [record], has_more: false })
  if (path.endsWith('/records/recMapped')) return ok({ record })
  if (path.endsWith('/image/download'))
    return new Response(png, { headers: { 'content-type': 'application/octet-stream' } })
  if (
    path.endsWith('/log/download') ||
    (path.endsWith('/baseLog/download') && url.searchParams.get('extra') === 'fixture-context')
  ) {
    return new Response('log', { headers: { 'content-type': 'text/plain' } })
  }
  return new Response(null, { status: 403 })
}
