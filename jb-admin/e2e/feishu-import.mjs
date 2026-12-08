import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export async function testFeishuImport({ page, ui, admin, json, db }) {
  const host = 'https://test.feishu.cn'
  const wiki = host + '/wiki/wikiTest'
  async function command(kind, data) {
    const {
      data: { state }
    } = await json('/feedback/workspace?format=summary', admin)
    return json('/feedback/commands', admin, {
      kind,
      revision: state.revision,
      requestId: randomUUID(),
      data: { channelId: 'chat', contactOwner: '林悦', ...data }
    })
  }
  const preview = (url) => json('/feedback/feishu-preview', admin, { url })
  assert.equal((await preview(host + '/docx/unlisted')).code, 403)
  assert.equal((await preview('https://example.org/docx/docTest')).code, 422)
  assert.equal((await preview(wiki)).data.document.attachments.length, 2)
  const document = { url: wiki, document: 'docTest', revision: 5 }
  assert.equal((await command('feishuDocument', { ...document, revision: 4 })).code, 409)
  const before = await db.collection('feedback_ticket_views').countDocuments()
  assert.equal(
    (await command('feishuDocument', { ...document, url: host + '/docx/broken', document: 'broken' }))
      .code,
    422
  )
  assert.equal(await db.collection('feedback_ticket_views').countDocuments(), before)

  const opener = page.getByRole('button', { name: '从飞书导入' })
  const dialog = page.getByRole('dialog', { name: '从飞书导入' })
  async function open(url) {
    await page.goto(ui + '/feedback/tickets/new')
    await opener.click()
    await dialog.getByLabel('飞书来源链接').fill(url)
    await dialog.getByRole('button', { name: '预览来源' }).click()
  }
  await page.goto(ui + '/feedback/management?tab=feishu')
  const sources = page.getByRole('region', { name: '飞书来源' })
  await sources.getByRole('button', { name: '登记来源' }).click()
  const editor = page.getByRole('dialog', { name: '登记飞书来源' })
  const managed = host + '/docx/managedDoc'
  await editor.getByLabel('来源名称').fill('售后现场文档')
  await editor.getByLabel('飞书链接').fill(managed)
  await editor.getByRole('button', { name: '保存来源' }).click()
  const entry = sources.getByRole('listitem').filter({ hasText: '售后现场文档' })
  await entry.waitFor()
  assert.equal((await preview(managed)).code, 200)
  await entry.getByRole('button', { name: '编辑' }).click()
  const editing = page.getByRole('dialog', { name: '编辑飞书来源' })
  await editing.getByLabel('允许员工从此来源导入').uncheck()
  await editing.getByRole('button', { name: '保存来源' }).click()
  await entry.getByText(/已停用/).waitFor()
  assert.equal((await preview(managed)).code, 403)
  await open(wiki)
  await dialog.getByText('配对异常现场报告', { exact: true }).waitFor()
  await dialog.getByText('诊断日志.txt', { exact: true }).waitFor()
  await dialog.getByRole('button', { name: '导入为工单' }).click()
  const link = dialog.getByRole('link', { name: /已导入 FB-/ })
  await link.waitFor()
  const id = (await link.innerText()).match(/FB-\d+/)[0]
  await link.click()
  await page.getByRole('heading', { name: '配对异常现场报告' }).waitFor()
  const doc = (await json('/feedback/tickets/' + id, admin)).data.ticket
  assert.deepEqual(
    [doc.feishuSource.document, doc.feishuSource.revision, doc.stage],
    ['docTest', 5, '一线初筛']
  )
  assert.equal(doc.materials[0].files.length, 2)
  assert.equal(doc.materials[0].files[0].type, 'image/png')
  assert.match(doc.quote, /第二次连接仍失败/)
  await page.getByRole('button', { name: /查看大图：文档图片/ }).click()
  await page.getByRole('dialog', { name: /文档图片/ }).waitFor()
  await page.keyboard.press('Escape')
  const duplicate = await command('feishuDocument', { ...document, url: host + '/docx/docTest' })
  assert.equal(duplicate.code, 409)
  assert.ok(duplicate.message.includes(id))

  await open(host + '/base/sample')
  await dialog.getByText('缺少标题，请设置标题列').waitFor()
  await dialog.getByText('字段对应关系').click()
  await dialog.getByLabel('工单标题列').selectOption('现场事项')
  await dialog.getByRole('checkbox', { name: '反馈现场 A' }).waitFor()
  await dialog.getByLabel('问题描述列').selectOption('现象原文')
  await dialog.getByRole('checkbox', { name: '反馈现场 A' }).check()
  await dialog.getByRole('button', { name: '导入所选记录' }).click()
  await dialog.getByText('本次已导入 1 条记录').waitFor()
  const baseId = (await link.innerText()).match(/FB-\d+/)[0]
  const t = (await json('/feedback/tickets/' + baseId, admin)).data.ticket
  assert.equal(t.feishuSource.record, 'recMapped')
  assert.match(t.quote, /重启时配对失败/)
  assert.match(t.quote, /系统版本：Android 15/)
  assert.equal(t.materials[0].files[0].name, '证据.txt')
  assert.equal(
    (
      await command('baseRecord', {
        url: host + '/base/sample',
        table: 'tblTest',
        record: 'recMapped',
        mapping: { title: '现场事项' },
        snapshot: 'outdated'
      })
    ).code,
    409
  )
  console.log(
    'PASS: Feishu doc/wiki and Base preview, field mapping, version conflict, material atomicity, image preview and duplicate detection'
  )
}
