// Run after npm run build. The provider is simulated; the browser, API and MongoDB are real.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(new URL('../../koa-server/package.json', import.meta.url))
const issuer = 'https://accounts.feishu.cn'
if (process.argv[2] === 'api') {
  const spent = new Set()
  globalThis.fetch = async (url, options) => {
    if (url === 'https://open.feishu.cn/open-apis/authen/v2/oauth/token') {
      assert.match(options.headers['Content-Type'], /^application\/json/)
      const form = JSON.parse(options.body)
      assert.equal(form.client_secret, process.env.FEISHU_APP_SECRET)
      assert.equal(form.redirect_uri, process.env.FEISHU_REDIRECT_URI)
      const code = form.code
      const challenge = createHash('sha256').update(form.code_verifier).digest('base64url')
      if (!code.endsWith('_' + challenge) || spent.has(code)) return Response.json({}, { status: 400 })
      spent.add(code)
      return Response.json({ access_token: code.split('_')[0] })
    }
    assert.equal(url, 'https://open.feishu.cn/open-apis/authen/v1/user_info')
    const foreign = options.headers.Authorization === 'Bearer foreign'
    return Response.json({ code: 0, data: {
      tenant_key: foreign ? 'another-team' : 'test-team', open_id: 'ou_employee', name: 'Admin'
    } })
  }
  require('./app.js')
} else {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const apiPort = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  const api = 'http://127.0.0.1:' + apiPort
  const uiServer = await preview({ root, configFile: false, base: '/admin/',
    preview: { host: '127.0.0.1', port: 0, proxy: { '^/(?!admin/)': api } } })
  const ui = 'http://127.0.0.1:' + uiServer.httpServer.address().port + '/admin'
  const mongo = new URL(process.env.DESIGN_MONGO_URL || 'mongodb://127.0.0.1:27017')
  const dbName = 'feedback_feishu_e2e_' + randomUUID().replaceAll('-', '')
  mongo.pathname = '/' + dbName
  const client = new (require('mongoose').mongo.MongoClient)(mongo.href)
  const db = client.db(dbName)
  const service = spawn(process.execPath, [fileURLToPath(import.meta.url), 'api'], {
    cwd: fileURLToPath(new URL('../../koa-server/', import.meta.url)), stdio: 'ignore', windowsHide: true,
    env: { ...process.env, PORT: String(apiPort), JWT_SECRET: randomUUID(), MONGO_URL: mongo.href,
      ADMIN_PASSWORD: randomUUID(), REDIS_URL: '', FEISHU_APP_ID: 'cli_test', FEISHU_APP_SECRET: randomUUID(),
      FEISHU_TENANT_KEY: 'test-team', FEISHU_REDIRECT_URI: ui + '/login' }
  })
  let browser
  try {
    await client.connect()
    for (let i = 0; i < 100 && !await db.collection('roles').findOne({ name: 'user' }); i++) await wait(100)
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    async function login(mode, expectedError) {
      const page = await browser.newPage()
      try {
        if (mode === 'delayed' || mode === 'expired') {
          await page.addInitScript(minutes => {
            if (new URLSearchParams(location.search).has('code')) {
              const at = Date.now()
              Date.now = () => at + minutes * 60_000
            }
          }, mode === 'delayed' ? 15 : 31)
        }
        await page.route(issuer + '/open-apis/authen/v1/authorize?**', async route => {
          const auth = new URL(route.request().url()).searchParams
          assert.equal(auth.get('client_id'), 'cli_test')
          assert.equal(auth.get('code_challenge_method'), 'S256')
          const callback = new URL(auth.get('redirect_uri'))
          callback.searchParams.set('state', mode === 'wrongstate' ? 'invalid' : auth.get('state'))
          if (mode === 'cancel') callback.searchParams.set('error', 'access_denied')
          else callback.searchParams.set('code', mode + '_' + auth.get('code_challenge'))
          await route.fulfill({ contentType: 'text/html', body:
            '<script>location.replace(' + JSON.stringify(callback.href) + ')</script>' })
        })
        await page.goto(ui + '/feedback/tickets/new')
        await page.getByRole('button', { name: '使用飞书登录' }).click()
        if (expectedError) {
          await page.getByRole('alert').filter({ hasText: expectedError }).waitFor()
          assert.ok(!(await page.context().cookies()).some(c => c.name === 'j2admin-token'))
        } else {
          await page.waitForURL(ui + '/feedback/tickets/new')
          const token = (await page.context().cookies()).find(c => c.name === 'j2admin-token').value
          const workspace = await fetch(api + '/feedback/workspace', { headers: { Authorization: 'Bearer ' + token } })
          const { data } = await workspace.json()
          assert.equal(data.viewer.admin, false)
          assert.match(data.viewer.username, /^fs_/)
        }
        assert.ok(!new URL(page.url()).searchParams.has('code'))
      } finally { await page.close() }
    }
    await login('foreign', '本企业')
    await login('wrongstate', '不匹配')
    await login('expired', '30 分钟')
    await login('cancel', '未完成')
    const identities = { feishuIdentity: { $exists: true } }
    assert.equal(await db.collection('accounts').countDocuments(identities), 0)
    await login('employee')
    await login('delayed')
    const first = await db.collection('accounts').findOne(identities)
    assert.equal(first.role, 'user')
    await login('employee')
    assert.equal(await db.collection('accounts').countDocuments(identities), 1)
    await db.collection('accounts').updateOne({ _id: first._id }, { $set: { status: 'inactive' } })
    await login('employee', '已停用')
    console.log('PASS Feishu browser login: onboarding, return URL, repeat login, tenant, state, cancellation and disabled account')
  } finally {
    await browser?.close()
    if (service.exitCode === null && !service.signalCode) {
      const exit = once(service, 'exit')
      service.kill()
      await exit
    }
    await uiServer.close()
    await db.dropDatabase()
    await client.close()
  }
}
