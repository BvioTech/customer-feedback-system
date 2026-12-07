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
  PORT: String(apiPort),
  MONGO_URL: mongo.href,
  REDIS_URL: '',
  ADMIN_PASSWORD: password,
  JWT_SECRET: randomUUID(),
  FEEDBACK_STAFF_MAP: JSON.stringify({ worker: '林悦' })
}
async function json(path, token, body) {
  const res = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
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
  const action = (label, actor, note = label, extra = {}, user = admin) =>
    run('action', { id, label, actor, note, ...extra }, user)
  const due = new Date(Date.now() + 3600000).toISOString()
  await action('请求补充', '林悦', '补订单截图', { collector: '陈禾', due }, worker)
  assert.equal(
    (await post('action', { id, label: '登记补充结果', actor: '陈禾', note: '冒名' }, worker)).code,
    403
  )
  await action('登记补充结果', '陈禾', '提供了订单截图')
  await action('升级到业务组', '林悦', '重复复现', { due, member: '周扬' }, worker)
  assert.equal(
    (await post('action', { id, label: '接单', actor: '周扬', note: '冒名' }, worker)).code,
    403
  )
  await action('接单', '周扬')
  await action('提交评估', '周扬')
  await action('批准进入研发', '何佳', '同意', { criteria: '正确导出' })
  await action('提交复验', '吴桐')
  await action('复验通过', '罗敏')
  await action('登记发布', '孙昕', '已发布', { version: '3.1', scope: '试点' })
  while (state.tickets[0].stage === '结果回传') {
    const actor = { 产品评估组: '何佳', 业务运营组: '周扬' }[state.tickets[0].team]
    await action('回传下一节点', actor)
  }
  await action('确认解决', '林悦', '原渠道复测通过', { category: '版本修复' }, worker)
  assert.equal(state.tickets[0].stage, '已结案')
  assert.ok(state.tickets[0].logs.every((e) => e.recordedBy))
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
    .setInputFiles({
      name: '反馈.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('独立测试材料')
    })
  await page.getByRole('button', { name: '创建工单' }).click()
  await page.getByRole('heading', { name: '附件持久化验证' }).waitFor()
  const ticketUrl = page.url()
  await page.getByRole('button', { name: '编辑产品信息' }).click()
  const productDialog = page.getByRole('dialog', { name: '编辑产品信息' })
  await productDialog.getByLabel('反馈类型', { exact: true }).selectOption('功能改进')
  await productDialog.getByRole('button', { name: '保存产品信息' }).click()
  await productDialog.waitFor({ state: 'hidden' })
  await page.reload()
  await page.getByRole('button', { name: '反馈与材料', exact: true }).click()
  await page.getByRole('button', { name: '预览', exact: true }).click()
  await page.getByText('独立测试材料', { exact: true }).waitFor()
  await testStaffWorkflow({ browser, ui, api, accounts })
  await stop(server)
  server = launch(serverDir, ['app.js'], env)
  admin = await login()
  const after = (await json('/feedback/workspace', worker)).data.state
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
  const fileId = uiTicket.materials[0].files[0].id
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
        settings: { groups: [{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }] },
        blobIds,
        kind:'fixture',at:new Date(),principal: 'fixture',
        requestId: randomUUID()
      })
    server = launch(serverDir, ['app.js'], env)
    await login()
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
