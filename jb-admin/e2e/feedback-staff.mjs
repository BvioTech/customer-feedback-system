import { openTicketAction } from './feedback-action-bar.mjs'
import assert from 'node:assert/strict'

// Each employee signs in through the form. Only that employee's cookies and
// local storage are restored when the next handoff returns to them.
export async function testStaffWorkflow({ browser, ui, api, accounts, title = '多人交接 · 退款报表漏行' }) {
  const sessions = new Map()
  let ticketUrl, ticket, page, account
  const expected = []
  async function openAs(name, url) {
    if (page) await page.context().close()
    account = accounts.find((p) => p.username === name)
    assert.ok(account, name)
    const session = sessions.get(name)
    const context = await browser.newContext({ storageState: session?.storage })
    page = await context.newPage()
    page.setDefaultTimeout(12000)
    if (!session) {
      await page.goto(ui + '/feedback/work')
      await page.getByPlaceholder('用户名').fill(name)
      await page.getByPlaceholder('密码', { exact: true }).fill(account.password)
      const signedIn = page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/login' && r.request().method() === 'POST'
      )
      await page.getByRole('button', { name: '登录', exact: true }).click()
      const { data } = await (await signedIn).json()
      assert.ok(data?.token, name + ' 登录失败')
      await page.getByRole('menuitem', { name: '首页', exact: true }).waitFor()
      await page.goto(ui + '/feedback/work')
      sessions.set(name, { storage: await context.storageState(), token: data.token })
    }
    await page.goto(url)
    if (url === ticketUrl) await page.getByRole('heading', { name: title }).waitFor()
  }
  function commandResponse() {
    return page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.endsWith('/feedback/commands') && r.request().method() === 'POST'
    )
  }
  async function result(reply, name, label) {
    const body = await (await reply).json()
    assert.equal(body.code, 200, name + ' ' + label + ' ' + body.message)
    const id = ticket?.id || body.data.id
    assert.ok(body.data.state.partial)
    const detail = await fetch(api + '/feedback/tickets/' + id, {headers:{Authorization:'Bearer ' + sessions.get(name).token}})
    ticket = (await detail.json()).data.ticket
    assert.equal(ticket.title, title)
    assert.equal(ticket.logs.at(-1).actor.split(' · ')[0], name)
    expected.push([name, label])
    assert.deepEqual(
      ticket.logs.map((e) => [e.recordedBy, e.action]),
      expected
    )
  }
  async function act(name, label, stage, note, fill) {
    await openAs(name, ticketUrl)
    await openTicketAction(page, label)
    const form = page.getByRole('dialog')
    assert.equal(await form.getByLabel('操作人员').count(), 0)
    await form.locator('textarea').fill(note)
    if (fill) await fill(form)
    const reply = commandResponse()
    await form.locator('button[type=submit]').click()
    await result(reply, name, label)
    await form.waitFor({ state: 'hidden' })
    assert.equal(ticket.stage, stage)
    assert.ok(ticket.logs.at(-1).flow?.reason.includes(note))
  }

  try {
    await openAs('林悦', ui + '/feedback/tickets/new')
    await page.getByLabel('反馈标题').fill(title)
    await page.getByRole('radio', { name: '客服会话' }).check()
    await page.getByLabel('原始反馈').fill('退款汇总比订单明细少一行')
    await page.getByLabel('选择附件').setInputFiles({
      name: '样本.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('退款单 R-101')
    })
    const reply = commandResponse()
    await page.getByRole('button', { name: '创建工单' }).click()
    await result(reply, '林悦', '收件登记')
    await page.getByRole('heading', { name: title }).waitFor()
    ticketUrl = page.url()
    assert.equal(ticket.stage,'待评估')
    assert.equal(await page.getByRole('button',{name:'批准进入研发',exact:true}).count(),0)
    await act('何佳','批准进入研发','研发修改','每行对应一笔退款')
    await act('吴桐','完成并关闭','已结案','已验证全部退款逐笔对应')
    await openAs('林悦',ticketUrl)
    await page.getByText('关闭依据 · 研发完成').waitFor()
    const steps = page.getByRole('region',{name:'闭环进度'}).locator('.track li')
    assert.deepEqual((await steps.locator('.handled').allTextContents()).map(s=>s.trim()), ['经手人 林悦','经手人 何佳','经手人 吴桐'])
    await page.getByRole('button', { name: '流转历史', exact: true, expanded: true }).waitFor()
    assert.equal(await page.locator('#record-流转历史 .timeline li').count(), expected.length)
    await page.getByRole('region', { name: '材料与附件', exact: true }).waitFor()
    await page.getByRole('button', { name: '预览', exact: true }).click()
    await page.getByText('退款单 R-101', { exact: true }).waitFor()
    console.log(
      'PASS: ' +
        sessions.size +
        ' independent employee logins, ' +
        expected.length +
        ' audited steps, intake, product review and engineering closure'
    )
  } finally {
    await page?.context().close()
  }
}
