import { openTicketAction } from './feedback-action-bar.mjs'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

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
      const person = page.getByLabel('查看员工')
      await person.waitFor()
      assert.equal(await person.inputValue(), name)
      assert.ok(await person.isDisabled())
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
    assert.deepEqual(
      await form
        .getByLabel('操作人员')
        .locator('option')
        .evaluateAll((o) => o.map((v) => v.value)),
      [name]
    )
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
    assert.equal(await page.locator('.current-handler strong').innerText(), '林悦')
    await act('林悦', '请求补充', '一线初筛', '请查收对应订单号', (f) =>
      f.getByLabel('材料跟进人').selectOption('陈禾')
    )
    assert.equal(await page.locator('.current-handler strong').innerText(), '陈禾 · 待补充材料')
    await act('陈禾', '登记补充结果', '一线初筛', '已核实退款单 R-101')
    assert.equal(await page.locator('.current-handler strong').innerText(), '林悦')
    await act('林悦', '升级到业务组', '待接单', '业务需核实是否漏行', (f) =>
      f.getByLabel('接收人').selectOption('周扬')
    )
    assert.equal(ticket.target.member, '周扬')
    assert.equal(ticket.owner, '林悦')

    await openAs('宋岚', ui + '/index')
    await page.locator('.ticket-row').filter({hasText:title}).getByText('当前处置人 · 周扬 · 待接单').first().waitFor()
    await page.goto(ui + '/feedback/workbench')
    const handlerCell = page.getByRole('row').filter({hasText:title}).locator('[data-label="当前处置人"]')
    assert.match(await handlerCell.innerText(), /周扬 · 待接单/)
    assert.match(await handlerCell.innerText(), /当前负责：渠道组 · 林悦/)
    await page.goto(ticketUrl)
    assert.equal(await page.locator('.current-handler strong').innerText(), '周扬 · 待接单')
    const pendingSteps = page.getByRole('region', { name: '闭环进度' }).locator('.track li')
    assert.match(await pendingSteps.nth(0).innerText(), /当前负责人\s*林悦/)
    assert.match(await pendingSteps.nth(1).innerText(), /待接单\s*周扬/)
    assert.equal(await pendingSteps.nth(1).locator('.handled').count(), 0)
    assert.equal(await page.getByRole('button', { name: '接单', exact: true }).count(), 0)
    const headers = {
      Authorization: 'Bearer ' + sessions.get('宋岚').token,
      'Content-Type': 'application/json'
    }
    const before = (await (await fetch(api + '/feedback/workspace', { headers })).json()).data.state
    const denied = await fetch(api + '/feedback/commands', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        kind: 'action',
        data: { id: ticket.id, actor: '周扬', label: '接单', note: '尝试代接' },
        revision: before.revision,
        requestId: randomUUID()
      })
    })
    assert.equal(denied.status, 403)
    const after = (await (await fetch(api + '/feedback/workspace', { headers })).json()).data.state
    assert.equal(after.revision, before.revision)
    await act('周扬', '接单', '业务分流', '已核对业务明细')
    await act('周扬', '请二级专项协查', '待接单', '请求技术复现', (f) =>
      f.getByLabel('接收人').selectOption('李辰')
    )
    await act('李辰', '接单', '专项核实', '已接收导出日志')
    await act('李辰', '提交评估', '待评估', '两个不同订单均可复现')
    assert.equal(await page.locator('.current-handler strong').innerText(), '产品评估组 · 待分派')
    await act('何佳', '批准进入研发', '研发修改', '影响月结', (f) =>
      f.getByLabel('可验证的验收标准').fill('报表每行对应一笔退款')
    )
    await act('吴桐', '提交复验', '测试复验', '补齐退款过滤条件')
    await act('罗敏', '退回研发', '研发修改', '跨日订单仍漏行')
    await act('吴桐', '提交复验', '测试复验', '修正跨日边界')
    await act('罗敏', '复验通过', '待发布', '跨日订单通过验收')
    await act('孙昕', '登记发布', '结果回传', '部署已完成', async (f) => {
      await f.getByLabel('发布版本').fill('e2e-1.0')
      await f.getByLabel('生效范围').fill('联调环境')
    })
    await act('何佳', '回传下一节点', '结果回传', '验收标准达成')
    await act('李辰', '回传下一节点', '结果回传', '复现样本通过')
    await act('周扬', '回传下一节点', '渠道回访', '业务账单复核通过')
    assert.equal(ticket.owner, '林悦')
    await act('林悦', '确认解决', '已结案', '原渠道确认金额和明细一致', (f) =>
      f.getByLabel('解决类别').selectOption('版本修复')
    )
    await openAs('陈禾', ticketUrl)
    await page.getByText('关闭依据 · 版本修复').waitFor()
    assert.equal(await page.locator('.current-handler strong').innerText(), '已结案，无待办')
    const steps = page.getByRole('region', { name: '闭环进度' }).locator('.track li')
    assert.deepEqual((await steps.locator('.handled').allTextContents()).map((s) => s.trim()), [
      '经手人 林悦、陈禾', '经手人 周扬、李辰、何佳', '经手人 吴桐、罗敏、孙昕'
    ])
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
        ' audited steps, named handoff, QA retry, return and closure'
    )
  } finally {
    await page?.context().close()
  }
}
