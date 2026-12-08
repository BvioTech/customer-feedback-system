// Run against a uniquely named temporary database. No application data is modified.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { makeCredentials, provisionStaff } from '../../koa-server/design/provision-staff.mjs'
import { testFeishuImport } from './feishu-import.mjs'
import { testReviewFixes } from './feedback-review.mjs'
import { testStaffWorkflow } from './feedback-staff.mjs'

const serverDir = fileURLToPath(new URL('../../koa-server/', import.meta.url))
const adminDir = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(serverDir + '/package.json')
const { MongoClient } = require('mongoose').mongo
const dbName = 'feedback_e2e_' + randomUUID().replaceAll('-', '')
const mongo = new URL(process.env.DESIGN_MONGO_URL || 'mongodb://127.0.0.1:27017')
mongo.pathname = '/' + dbName
const dbClient = new MongoClient(mongo.href)
const password = randomUUID() + 'aA9'
const children = new Set()
async function port() {
  const s = createServer()
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  const p = s.address().port
  await new Promise((resolve) => s.close(resolve))
  return p
}
const apiPort = await port(),
  uiPort = await port()
const api = 'http://127.0.0.1:' + apiPort,
  ui = 'http://127.0.0.1:' + uiPort + '/admin'
function launch(dir, args, env) {
  const child = spawn(process.execPath, args, {
    cwd: dir,
    env: { ...process.env, ...env },
    stdio: 'ignore',
    windowsHide: true
  })
  children.add(child)
  child.once('exit', () => children.delete(child))
  return child
}
async function stop(child) {
  if (children.has(child)) {
    const ended = once(child, 'exit')
    child.kill()
    await ended
  }
}
const env = {
  NODE_ENV: 'development',
  FEISHU_APP_ID: '',
  FEISHU_FEEDBACK_BASES: 'https://test.feishu.cn/base/sample',
  PORT: String(apiPort),
  MONGO_URL: mongo.href,
  REDIS_URL: '',
  ADMIN_PASSWORD: password,
  JWT_SECRET: randomUUID(),
  FEEDBACK_STAFF_MAP: JSON.stringify({ worker: '林悦' })
}
async function json(path, token, body, method = body ? 'POST' : 'GET') {
  const res = await fetch(api + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' })
    },
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined
  })
  const data = await res.json()
  return data
}
async function login(username = 'admin') {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await json('/login', null, { username, password })
      if (r.data?.token) return r.data.token
    } catch {}
    await wait(250)
  }
  throw Error('Test account login timed out')
}
let server, browser
try {
  await dbClient.connect()
  server = launch(serverDir, ['app.js'], env)
  let admin = await login()
  const db = dbClient.db(dbName)
  const accounts = makeCredentials()
  assert.equal(await provisionStaff(api, admin, accounts), accounts.length)
  const registered = await json('/register', admin, {
    username: 'worker', name: '映射账号', role: 'user', password
  })
  assert.equal(registered.code, 200, registered.message)
  const worker = await login('worker')
  assert.equal((await json('/feedback/workspace')).code, 401)
  let state = (await json('/feedback/workspace', admin)).data.state
  assert.equal(state.tickets.length, 0)
  const post = (kind, data, token = admin, revision = state.revision, requestId = randomUUID()) =>
    json('/feedback/commands', token, { kind, data, revision, requestId })
  const run = async (kind, data, token = admin) => {
    const r = await post(kind, data, token)
    assert.equal(r.code, 200, r.message)
    state = r.data.state
    return r.data.id
  }
  const create = {
    channelId: 'chat',
    contactOwner: '林悦',
    title: '结算超时',
    quote: '退款列表无法导出',
    priority: '中',
    urgency: 'urgent',
    tags: []
  }
  assert.equal((await post('productOptions', {id:'device',original:state.productDirectory.device, ...state.productDirectory.device}, worker)).code,403)
  // Disabling an account must also remove its eligibility as an intake contact.
  const employee = db.collection('accounts')
  await employee.updateOne({username:'陈禾'},{$set:{status:'inactive'}})
  assert.ok(!(await json('/feedback/workspace?since='+state.revision,admin)).data.activeStaff.includes('陈禾'))
  assert.equal((await post('create',{...create,contactOwner:'陈禾'})).code,422)
  await employee.updateOne({username:'陈禾'},{$set:{status:'active'}})
  const key = randomUUID(),
    fixed = state.revision
  const first = await post('create', create, worker, fixed, key)
  assert.equal(first.code, 200, first.message)
  state = first.data.state
  const id = first.data.id
  assert.equal((await post('create', create, worker, fixed, key)).data.id, id)
  assert.equal(
    (await post('create', { ...create, title: 'different' }, worker, fixed, key)).code,
    409
  )
  assert.equal((await post('note', { id, note: 'stale' }, admin, fixed)).code, 409)
  const race = await Promise.all(
    ['A', 'B'].map((note) => post('note', { id, note }, admin, state.revision))
  )
  assert.deepEqual(race.map((r) => r.code).sort(), [200, 409])
  state = race.find((r) => r.code === 200).data.state
  assert.equal(
    (
      await post(
        'channel',
        { id: 'x', name: 'test', members: ['林悦'], owner: '林悦', enabled: true },
        worker
      )
    ).code,
    403
  )
  await run('channel', {
    id: 'ops',
    name: '运营来件',
    members: ['林悦', '陈禾'],
    owner: '林悦',
    enabled: true
  })
  await run('catalog', { name: '账单异常', enabled: true })
  await run('importSettings', {
    channels: [
      { id: 'legacy', name: '旧业务渠道', owner: '陈禾', members: ['陈禾'], enabled: true }
    ],
    catalog: [{ name: '旧标签', enabled: true }]
  })
  assert.ok(
    state.channels.some((c) => c.id === 'legacy') && state.catalog.some((c) => c.name === '旧标签')
  )
  await run('addTag', { id, name: '账单异常', actor: '冒名' }, worker)
  assert.deepEqual(state.tickets[0].tags[0].authors, ['林悦'])
  await run('addTag', { id, name: '账单异常', actor: '陈禾' }, admin)
  assert.deepEqual(state.tickets[0].tags[0].authors, ['林悦', 'admin'])
  await run('removeTag', { id, key: state.tickets[0].tags[0].key, actor: '林悦' }, admin)
  assert.deepEqual(state.tickets[0].tags[0].authors, ['林悦'])
  const action = (label, note = label, extra = {}, user = admin) =>
    run('action', { id, label, note, ...extra }, user)
  const due = new Date(Date.now() + 3600000).toISOString()
  await action('请求补充', '补订单截图', { collector: '陈禾', due }, worker)
  assert.equal(
    (await post('action', { id, label: '登记补充结果', actor: '陈禾', note: '冒名' }, worker)).code,
    403
  )
  await action('登记补充结果', '提供了订单截图', {actor: '陈禾'})
  assert.equal(state.tickets[0].logs.at(-1).actor, 'admin')
  await action('升级到业务组', '重复复现', { due, member: '周扬' }, worker)
  assert.equal(
    (await post('action', { id, label: '接单', actor: '周扬', note: '冒名' }, worker)).code,
    403
  )
  await action('接单', '领取定向工单', {actor: '周扬'})
  assert.equal(state.tickets[0].owner, 'admin')
  assert.equal(state.tickets[0].logs.at(-1).actor, 'admin · 业务运营组')
  await action('提交评估')
  await action('批准进入研发', '同意', { criteria: '正确导出' })
  await action('提交复验')
  await action('复验通过')
  await action('登记发布', '已发布', { version: '3.1', scope: '试点' })
  assert.equal(state.tickets[0].stage, '待确认发布结果')
  assert.equal(state.tickets[0].owner,'admin')
  const publisher = accounts.find(a => a.username === '孙昕')
  const publisherToken = (await json('/login', null, {username:publisher.username, password:publisher.password})).data.token
  assert.equal((await post('action',{id, label:'确认并关闭', actor:'admin', note:'尝试操作他人工单'}, publisherToken)).code,403)
  assert.equal((await post('action',{id,label:'回传下一节点',actor:'孙昕',note:'旧操作'})).code,422)
  await action('确认并关闭', '发布后复测通过')
  assert.equal(state.tickets[0].stage, '已结案')
  assert.ok(state.tickets[0].logs.every((e) => e.recordedBy))
  // A well-evidenced report needs one intake decision and one product decision.
  const direct = await run('create', { ...create, title: '已复现的移动端问题' }, worker)
  const reviewerAccount = accounts.find(a => a.username === '何佳')
  const reviewer = (await json('/login', null, {username:reviewerAccount.username,password:reviewerAccount.password})).data.token
  const send = (label, token, note, extra = {}) => run('action', {id:direct, label, note, ...extra}, token)
  const directTicket = () => state.tickets.find(t => t.id === direct)
  await send('提交产品评估',worker,'两台设备在相同版本可复现，已附原始反馈')
  assert.equal(directTicket().stage, '待评估')
  assert.deepEqual(directTicket().returnPath, ['渠道组','产品评估组'])
  assert.equal((await post('action',{id:direct,label:'批准进入研发',note:'尝试越权',criteria:'能连接'},worker)).code,403)
  await send('批准进入研发',reviewer,'影响配对', {criteria:'两个样本都能配对'})
  assert.equal(directTicket().stage, '研发修改')
  assert.deepEqual(directTicket().logs.map(e => e.action), ['收件登记','提交产品评估','批准进入研发'])
  assert.equal(directTicket().task.approvedBy,'何佳')
  const returned = await run('create',{...create,title:'待核实的配对场景'},worker)
  const step = (label, token, note) => run('action',{id:returned,label,note},token)
  await step('提交产品评估',worker,'两次相同报错')
  await step('退回补证',reviewer,'缺少版本记录')
  let back = state.tickets.find(t => t.id === returned)
  assert.deepEqual([back.stage,back.owner,...back.returnPath],['一线初筛','林悦','渠道组'])
  await step('提交产品评估',worker,'已补齐版本')
  await step('转业务处置',reviewer,'按已有配对流程回访')
  assert.equal(state.tickets.find(t => t.id === returned).stage,'渠道回访')
  await step('仍有问题',worker,'仍无法配对')
  back = state.tickets.find(t => t.id === returned)
  assert.deepEqual([back.stage,back.team,...back.returnPath],['待评估','产品评估组','渠道组','产品评估组'])
  const other = await run('create', { ...create, title: '重复来件' })
  await run('action', {
    id: other,
    label: '标记重复登记',
    actor: '林悦',
    note: '同一封邮件',
    originalId: id
  })
  const list = await json('/feedback/tickets?q=' + encodeURIComponent('重复'), worker)
  assert.equal(list.data.total, 1)
  // Real browser upload and reload. Start Vite on an isolated origin pointing to this API.
  launch(
    adminDir,
    ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(uiPort)],
    { VITE_APP_BASE_API: api, VITE_APP_MOCK: 'false' }
  )
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(ui + '/')).ok) break
    } catch {}
    await wait(250)
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('Browser error:', e.message))
  if (process.env.E2E_DEBUG) {
    page.on('response', (r) => {
      if (r.status() >= 400 || /\/(login|workspace)$/.test(r.url()))
        console.error(r.status(), r.url())
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.error('console:', m.text().slice(0, 220))
    })
  }
  await page.goto(ui + '/feedback/tickets/new')
  await page.getByPlaceholder('用户名').fill('admin')
  await page.getByPlaceholder('密码', { exact: true }).fill(password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.getByRole('menuitem', { name: '首页', exact: true }).waitFor()
  await page.goto(ui + '/feedback/tickets/new')
  await page.goto(ui + '/feedback/management')
  await page.getByRole('tab',{name:'产品目录'}).click()
  await page.locator('article').filter({has:page.locator('code',{hasText:'device'})}).getByRole('button',{name:'维护版本与系统'}).click()
  const catalogForm=page.getByRole('dialog',{name:'维护版本与系统 · device'})
  await catalogForm.getByLabel('硬件版本').fill('E2E-H1')
  await catalogForm.getByRole('button',{name:'保存目录'}).click()
  await catalogForm.waitFor({state:'hidden'})
  await page.goto(ui + '/feedback/tickets/new')
  await page.getByLabel('反馈标题').fill('附件持久化验证')
  await page.getByLabel('反馈类型', { exact: true }).selectOption('缺陷（Bug）')
  for (const id of ['violoop-pc','device','mobile']) await page.getByRole('checkbox',{name:new RegExp(id)}).check()
  const environment = id => page.getByRole('region',{name:id+' 环境'})
  await environment('violoop-pc').getByLabel('软件版本').fill('3.2')
  await environment('violoop-pc').getByLabel('系统及版本').fill('Windows 11')
  await environment('device').getByLabel('硬件版本').fill('E2E-H1')
  await environment('device').getByLabel('固件版本').fill('1.8')
  await environment('device').getByLabel('系统及版本').fill('测试系统 2')
  await environment('mobile').getByLabel('软件版本').fill('5.1')
  await environment('mobile').getByLabel('系统及版本').fill('Android 15')
  await page
    .getByLabel('选择附件')
    .setInputFiles([{
      name: '反馈.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('独立测试材料')
    }, {
      name: '截图.png', mimeType: 'application/octet-stream',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/9ZkAAAAASUVORK5CYII=', 'base64')
    }])
  await page.getByRole('button', { name: '创建工单' }).click()
  await page.getByRole('heading', { name: '附件持久化验证' }).waitFor()
  const ticketUrl = page.url()
  const originalViewport = page.viewportSize()
  await page.setViewportSize({width: 1280, height: 720})
  for (const selector of ['.current-handler', '.problem .excerpt', '.materials .picture', '.journey .track', '.history-list .timeline li:first-child', '.ticket-bar .el-button--primary']) {
    const box = await page.locator(selector).first().boundingBox()
    assert.ok(box && box.y >= 0 && box.y + box.height <= 720, selector + ' should fit in the opening view: ' + JSON.stringify(box))
  }
  assert.equal(await page.locator('.history-list .recent').count(), 0, 'the first event is displayed once')
  const stageBoxes = await page.locator('.journey .track li').evaluateAll(entries =>
    entries.map(el => ({top: el.getBoundingClientRect().top, left: el.getBoundingClientRect().left})))
  assert.ok(stageBoxes.every((box, i) => Math.abs(box.top - stageBoxes[0].top) < 1 && (!i || box.left > stageBoxes[i-1].left)))
  const progressBox = await page.locator('.work-summary').boundingBox()
  const evidenceBox = await page.locator('.case-primary').boundingBox()
  assert.ok(evidenceBox.y >= progressBox.y + progressBox.height, 'progress and evidence occupy separate rows')
  const bar = page.getByRole('region', { name: '工单操作' })
  for (const width of [1280, 390]) {
    await page.setViewportSize({width, height: 720})
    const scroller = page.locator(width === 1280 ? '.case-content' : '.case-scroll')
    const initial = await bar.boundingBox()
    await scroller.evaluate(el => { el.scrollTop = el.scrollHeight })
    const final = await bar.boundingBox()
    assert.ok(initial && final && Math.abs(initial.y - final.y) < 1)
    const lastRecord = await page.locator('.case-records').boundingBox()
    const viewport = await scroller.boundingBox()
    assert.ok(viewport && final.y + final.height <= viewport.y + 1, 'actions sit above the scrollable content')
    assert.ok(lastRecord && lastRecord.y + lastRecord.height <= viewport.y + viewport.height + 1)
    assert.ok(await bar.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await scroller.evaluate(el => { el.scrollTop = 0 })
  }
  await page.setViewportSize(originalViewport)
  async function checkImage(region) {
    const thumb = region.getByRole('button', { name: '查看大图：截图.png' })
    await thumb.scrollIntoViewIfNeeded()
    await thumb.click()
    const dialog = page.getByRole('dialog', { name: '截图.png' })
    await dialog.getByRole('img', {name:'截图.png'}).evaluate(img => img.decode())
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
  }
  await checkImage(page.getByRole('region', { name: '材料与附件' }))
  await page.getByRole('button', { name: '编辑产品信息' }).click()
  const productDialog = page.getByRole('dialog', { name: '编辑产品信息' })
  await productDialog.getByLabel('反馈类型', { exact: true }).selectOption('功能改进')
  await productDialog.getByRole('button', { name: '保存产品信息' }).click()
  await productDialog.waitFor({ state: 'hidden' })
  await page.reload()
  await checkImage(page.getByRole('region', { name: '材料与附件' }))
  await page.getByRole('button', { name: '预览', exact: true }).click()
  await page.getByText('独立测试材料', { exact: true }).waitFor()
  await page.goto(ticketUrl)
  await page.getByRole('button', {name:'提交产品评估',exact:true}).click()
  const intake = page.getByRole('dialog',{name:'提交产品评估'})
  await intake.locator('textarea').fill('已复现配对断连，影响两种设备')
  await intake.getByRole('button',{name:'交给产品评估组'}).click()
  await intake.waitFor({state:'hidden'})
  await page.getByRole('button',{name:'批准进入研发',exact:true}).click()
  const approval = page.getByRole('dialog',{name:'批准进入研发'})
  await approval.getByText(/已复现配对断连/).waitFor()
  await approval.locator('textarea').fill('影响正常连接')
  await approval.getByLabel('可验证的验收标准').fill('两种设备均可稳定连接')
  await approval.getByRole('button',{name:'交给研发组'}).click()
  await approval.waitFor({state:'hidden'})
  await page.getByRole('button',{name:'更多操作',exact:true}).click()
  await page.getByRole('menuitem',{name:'提交复验',exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'交付已验证修复',exact:true}).click()
  const delivery = page.getByRole('dialog',{name:'交付已验证修复'})
  await delivery.locator('textarea').first().fill('已对照两台设备复验并交付')
  await delivery.getByLabel('发布版本').fill('3.2.1')
  await delivery.getByLabel('生效范围').fill('两台联调设备')
  await delivery.locator('button[type=submit]').click()
  await delivery.waitFor({state:'hidden'})
  await page.getByRole('button',{name:'确认并关闭',exact:true}).waitFor()
  await page.goto(ui + '/feedback/tickets/new')
  await page.getByRole('button',{name:'从飞书导入'}).click()
  const imp = page.getByRole('dialog',{name:'从飞书导入'})
  await imp.getByLabel('飞书来源链接').fill('https://test.feishu.cn/base/sample?table=tblTest')
  await imp.getByRole('button',{name:'从表格复制导入'}).click()
  await imp.getByLabel('粘贴带表头的记录').fill('需求\tWhy\t优先级\t需求类型\n端侧更新\t更新后无法配对\tP1 优先安排\tBug修复')
  await imp.getByRole('button',{name:'预览复制的记录'}).click()
  await imp.getByRole('checkbox',{name:/端侧更新/}).check()
  await imp.getByRole('button',{name:'导入所选记录'}).click()
  await imp.getByText('本次已导入 1 条记录').waitFor()
  await imp.getByRole('button',{name:'预览复制的记录'}).click()
  await imp.getByText(/^已导入 FB-/).waitFor()
  assert.ok(await imp.getByRole('checkbox',{name:/端侧更新/}).isDisabled())
  const duplicateImport = await post('baseCopy', { url:'https://test.feishu.cn/base/sample?table=tblTest',
    channelId:'chat', contactOwner:'林悦', row:{title:'端侧更新',description:'更新后无法配对', kind:'Bug修复', priority:'P1 优先安排',details:[]} },
    worker, (await json('/feedback/workspace',worker)).data.state.revision)
  assert.match(duplicateImport.message, /已导入 FB-/)
  const copied = (await json('/feedback/workspace', worker)).data.state.tickets.filter(t => t.feishuSource)
  assert.equal(copied.length, 1)
  assert.equal(copied[0].priority, '高')
  assert.equal(copied[0].stage, '一线初筛')
  assert.equal(copied[0].product.kind, '缺陷（Bug）')
  console.log('PASS: direct engineering delivery, pasted Base record mapping and duplicate protection')
  await testStaffWorkflow({ browser, ui, api, accounts })
  state = (await json('/feedback/workspace', admin)).data.state
  const previous = state.workflow
  const originalDeadline = state.tickets.find(t => t.id === copied[0].id).deadline
  await page.goto(ui + '/feedback/management?tab=workflow')
  await page.getByRole('button', {name:'编辑规则'}).click()
  await page.getByLabel('一线初筛时限').fill('0.5')
  await page.getByLabel('待接单时限').fill('2')
  await page.getByLabel('提前提醒分钟数').fill('45')
  await page.getByLabel('一线初筛接收部门').selectOption('结算运营组')
  await page.getByLabel('一线初筛接单职级').selectOption('高级')
  await page.getByRole('switch', {name:'提交产品评估',exact:true}).click()
  await page.getByRole('button', {name:'发布规则'}).click()
  await page.getByText('生效中 · V2').waitFor()
  await page.getByRole('button', {name:'版本历史'}).click()
  await page.getByRole('button', {name:'查看规则'}).click()
  await page.getByText('历史版本 · V1').waitFor()
  await page.getByRole('button', {name:'返回当前版本'}).click()
  state = (await json('/feedback/workspace', admin)).data.state
  assert.equal(state.tickets.find(t => t.id === copied[0].id).deadline, originalDeadline)
  assert.equal((await post('workflowPolicy', {version:2, rules:previous}, worker)).code,403)
  assert.equal((await post('workflowPolicy', {version:1, rules:previous})).code,409)
  assert.equal((await post('workflowPolicy', {version:2, rules:{...previous, warningMinutes:0}})).code,422)
  const managedId = await run('create', {...create, title:'流程规则验证'})
  const managed = () => state.tickets.find(t => t.id === managedId)
  const near = (ts, hours) => assert.ok(Math.abs(ts - Date.now() - hours*3600000) < 15000)
  near(managed().deadline, 0.5)
  assert.equal((await json('/feedback/tickets?' + new URLSearchParams({view:'全部工单', time:'临期', q:managedId}),worker)).data.total,1)
  await page.goto(ui + '/feedback/tickets/' + managedId)
  await page.getByRole('heading', {name:'流程规则验证'}).waitFor()
  assert.equal(await page.getByRole('button',{name:'提交产品评估',exact:true}).count(),0)
  const routeData = {id:managedId, actor:'林悦',note:'核实新规则'}
  assert.equal((await post('action', {...routeData,label:'提交产品评估'})).code,422)
  assert.equal((await post('action', {...routeData,label:'升级到业务组',member:'许安'})).code,422)
  await run('action', {...routeData,label:'升级到业务组',member:'张宁'})
  assert.equal(managed().target.team,'结算运营组')
  near(Date.parse(managed().target.due),2)
  assert.equal(managed().logs.at(-1).timing.version,2)
  assert.equal((await json('/feedback/tickets?' + new URLSearchParams({view:'全部工单', time:'临期', q:managedId}),worker)).data.total,0)
  await run('workflowPolicy', {version:2, rules:previous})
  await run('action', {...routeData, actor:'张宁', label:'接单'})
  near(managed().deadline, previous.hours['业务分流'])
  assert.equal(managed().team,'结算运营组')
  assert.equal(managed().logs.at(-1).timing.version,3)
  console.log('PASS: policy editor, version history, branch enforcement, receiver eligibility, deadlines and reminder window')
  await stop(server)
  server = launch(serverDir, ['--require', fileURLToPath(new URL('./feishu-import-provider.cjs',import.meta.url)), 'app.js'], {
    ...env, FEISHU_APP_ID:'fixture', FEISHU_APP_SECRET:'fixture', FEISHU_FEEDBACK_DOCS:
      ['docx/docTest','docx/broken','wiki/wikiTest'].map(path => 'https://test.feishu.cn/' + path).join(',')
  })
  admin = await login()
  const after = (await json('/feedback/workspace', worker)).data.state
  assert.equal(after.workflow.version,3)
  assert.deepEqual((await json('/feedback/workflow-history',worker)).data.items.map(x=>x.version),[3,2])
  const uiTicket = after.tickets.find((t) => t.title === '附件持久化验证')
  assert.deepEqual(after.productDirectory.device.hardwareVersions,['E2E-H1'])
  assert.equal(uiTicket.product.kind,'功能改进')
  assert.deepEqual(uiTicket.product.targets, [
    {id:'violoop-pc',softwareVersion:'3.2',system:'Windows 11',hardwareVersion:''},
    {id:'device',softwareVersion:'1.8',system:'测试系统 2',hardwareVersion:'E2E-H1'},
    {id:'mobile',softwareVersion:'5.1',system:'Android 15',hardwareVersion:''}
  ])
  assert.ok(uiTicket.logs.some(e => e.action === '更新产品反馈信息' && e.detail.includes('缺陷（Bug）') && e.detail.includes('功能改进')))
  assert.equal((await json('/feedback/tickets?q=E2E-H1', worker)).data.total, 1)
  const savedFiles = uiTicket.materials[0].files
  assert.deepEqual(savedFiles.map(f => f.name).sort(), ['反馈.txt', '截图.png'])
  const fileId = savedFiles.find(f => f.name === '反馈.txt').id
  assert.equal((await fetch(api + '/feedback/files/' + fileId)).status, 401)
  assert.equal(
    await (
      await fetch(api + '/feedback/files/' + fileId, {
        headers: { Authorization: 'Bearer ' + worker }
      })
    ).text(),
    '独立测试材料'
  )
  assert.ok(after.catalog.some((t) => t.name === '账单异常'))
  assert.ok(after.channels.some((c) => c.id === 'ops'))
  assert.equal(after.tickets.find((t) => t.id === id).stage, '已结案')
  assert.equal(
    (await json('/feedback/tickets/' + other, worker)).data.ticket.resolution.duplicateOf,
    id
  )
  assert.ok(ticketUrl.includes(uiTicket.id))
  await testFeishuImport({page,ui,admin,json,db})
  await testReviewFixes({json, admin, worker, accounts, db, mongo, require, create, fileId})
  if (process.argv.includes('--full')) {
    await browser.close()
    browser = undefined
    await stop(server)
    const { seedTickets } = await import('./feedback-fixtures.mts')
    const tickets = seedTickets(),
      blobIds = []
    const bucket = new (require('mongoose').mongo.GridFSBucket)(db, {
      bucketName: 'feedback_files'
    })
    for (const t of tickets)
      for (const batch of t.materials || []) {
        for (const [i, f] of batch.files.entries()) {
          const out = bucket.openUploadStream(f.name),
            done = once(out, 'finish')
          out.end(Buffer.from(await f.arrayBuffer()))
          await done
          batch.files[i] = { id: String(out.id), name: f.name, type: f.type, size: f.size }
          blobIds.push(String(out.id))
        }
      }
    // Replace only the fixture workspace in this run's temporary database.
    assert.match(db.databaseName, /^feedback_e2e_[a-f0-9]{32}$/)
    await db.collection('feedback_commits').deleteMany({})
    await db.collection('feedback_ticket_views').deleteMany({})
    // A release already waiting for a business reviewer keeps its owner and SLA.
    const oldRelease = tickets.find(t => t.id === 'FB-111')
    Object.assign(oldRelease,{stage:'结果回传',team:'产品评估组',owner:'何佳'})
    const oldEvent = oldRelease.logs.findLast(e => e.action === '登记发布')
    Object.assign(oldEvent.flow.to,{stage:'结果回传',tier:2,team:oldRelease.team,owner:oldRelease.owner})
    oldEvent.timing.stage = '结果回传'
    const oldPolicy = require('../shared/feedback/workflow.ts').defaultWorkflow()
    delete oldPolicy.hours.待确认发布结果
    const changes = tickets.map(({ logs, materials = [], ...fields }) => ({
      id: fields.id,
      fields,
      entries: logs,
      materials
    }))
    await db
      .collection('feedback_commits')
      .insertOne({
        _id: 1,
        changes,
        settings: { workflow:oldPolicy, groups: [{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }] },
        blobIds,
        kind:'fixture',at:new Date(),principal: 'fixture',
        requestId: randomUUID()
      })
    server = launch(serverDir, ['app.js'], env)
    await login()
    const migrated = (await json('/feedback/tickets/FB-111', worker)).data.ticket
    assert.deepEqual([migrated.stage,migrated.team,migrated.owner,migrated.deadline],
      ['待确认发布结果',oldRelease.team,oldRelease.owner,oldRelease.deadline])
    assert.equal(migrated.logs.findLast(e => e.action === '登记发布').flow.to.stage,'结果回传')
    const pending = (await json('/feedback/tickets?' + new URLSearchParams({view:'待确认发布结果'}), worker)).data
    assert.ok(pending.items.some(t => t.id === oldRelease.id))
    assert.equal((await json('/feedback/workspace',worker)).data.state.workflow.hours.待确认发布结果,oldPolicy.hours.结果回传)
    const legacy = spawn(process.execPath, ['e2e/feedback-prototype.mjs'], {
      cwd: adminDir,
      env: {
        ...process.env,
        E2E_USER: 'admin',
        E2E_PWD: password,
        BASE_URL: 'http://127.0.0.1:' + uiPort,
        FEEDBACK_TEST_DB: dbName
      },
      stdio: 'inherit',
      windowsHide: true
    })
    assert.equal((await once(legacy, 'exit'))[0], 0, 'Workflow browser suite failed')
  }
  console.log(
    'PASS: authenticated API, two employees, concurrency, idempotency, routing to closure, duplicate handling, browser upload/reload, attachment bytes and restart recovery'
  )
} finally {
  await browser?.close()
  await Promise.all([...children].map(stop))
  if (/^feedback_e2e_[a-f0-9]{32}$/.test(dbName)) await dbClient.db(dbName).dropDatabase()
  await dbClient.close()
}
