import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

// Exercise review fixes against the same isolated database and HTTP server as the browser.
export async function testReviewFixes({ json, admin, worker, accounts, db, mongo, require, create, fileId }) {
  const summary = async (since = -1) =>
    (await json('/feedback/workspace?format=summary&since=' + since, admin)).data.state
  let revision = (await summary()).revision
  const command = (kind, data, at = revision, token = admin) =>
    json('/feedback/commands?format=summary', token, {
      kind,
      data,
      revision: at,
      requestId: randomUUID()
    })
  async function run(kind, data, token = admin) {
    const result = await command(kind, data, revision, token)
    assert.equal(result.code, 200, result.message)
    revision = result.data.state.revision
    return result.data
  }
  const detail = async (id) => (await json('/feedback/tickets/' + id, admin)).data.ticket
  const quote = '故障现场的完整原文'.repeat(5000)
  const a = (await run('create', { ...create, title: '审阅回归 A', quote })).id
  const b = (await run('create', { ...create, title: '审阅回归 B', quote })).id
  const since = revision
  const simultaneous = await Promise.all(
    [a, b].map((id) => command('note', { id, note: '独立并发办理' }, since))
  )
  assert.deepEqual(
    simultaneous.map((r) => r.code),
    [200, 200]
  )
  const delta = await summary(since)
  revision = delta.revision
  assert.equal(delta.partial, true)
  assert.deepEqual(delta.tickets.map((t) => t.id).sort(), [a, b].sort())
  assert.equal(delta.catalog, undefined)
  assert.ok(delta.tickets.every((t) => t.summary && t.quote.length <= 160 && !t.materials))
  const plain = (await json('/feedback/tickets?q=' + a, admin)).data
  const filtered = (
    await json('/feedback/tickets?' + new URLSearchParams({ q: a, view: '全部工单' }), admin)
  ).data
  assert.deepEqual(plain, filtered)
  assert.equal(plain.total, 1)
  const lastPage = (
    await json(
      '/feedback/tickets?' +
        new URLSearchParams({ q: '审阅回归', size: '1', page: '99', sort: '按编号' }),
      admin
    )
  ).data
  assert.deepEqual([lastPage.total, lastPage.page, lastPage.items[0].id], [2, 2, b])
  assert.equal(plain.items[0].logs.length, 1)
  assert.equal((await detail(a)).quote, quote)

  const group = await run('group', { ids: [a, b], title: '同类现场异常' })
  const journal = db.collection('feedback_commits')
  const entry = await journal.findOne({ _id: group.state.revision })
  assert.deepEqual(entry.groupUpsert.ids, [a, b])
  assert.ok(entry.changes.every((c) => !c.fields && c.patch && !Object.hasOwn(c.patch, 'quote')))
  assert.ok(Buffer.byteLength(JSON.stringify(entry)) < 10000)
  assert.deepEqual(group.state.groups.at(-1).ids, [a, b])

  const employees = db.collection('accounts')
  const active = (username, enabled) =>
    employees.updateOne({ username }, { $set: { status: enabled ? 'active' : 'inactive' } })
  const staffToken = async (name) => {
    const {username, password} = accounts.find(account => account.username === name)
    return (await json('/login', null, { username, password })).data.token
  }
  const act = (label, extra = {}) => ({ id: a, label, note: '现场核实', ...extra })
  await active('陈禾', false)
  assert.equal((await command('assign', { id: a, member: '陈禾' })).code, 422)
  assert.equal((await command('action', act('请求补充', { collector: '陈禾' }))).code, 422)
  await active('陈禾', true)
  await run('action', act('请求补充', { collector: '陈禾' }))
  await active('陈禾', false)
  await run('assign', { id: a, member: '林悦' })
  assert.equal((await detail(a)).awaitingInfo.collectorStaffId, 'staff-001')
  await run('action', act('登记补充结果'))
  await active('陈禾', true)
  await active('周扬', false)
  assert.equal((await command('action', act('升级到业务组', { member: '周扬' }))).code, 422)
  await active('周扬', true)
  await run('action', act('升级到业务组', { member: '周扬' }))
  const handler = await staffToken('周扬')
  await run('action', act('接单'), handler)
  await run('action', act('提交评估'), handler)
  await run('action', act('转业务处置'), await staffToken('何佳'))
  const returned = await detail(a)
  assert.deepEqual(
    [returned.stage, returned.team, returned.owner, returned.ownerStaffId],
    ['结果回传', '业务运营组', '周扬', 'staff-005']
  )
  const event = returned.logs.at(-1)
  assert.equal(event.flow.to.ownerStaffId, 'staff-005')
  assert.equal(event.actorStaffId, 'staff-009')
  assert.ok(event.recordedById)
  await run('action', act('回传下一节点'), handler)
  assert.equal((await detail(a)).stage, '渠道回访')

  const loggedIn = await employees.findOne({ username: 'worker' })
  const bind = (feedbackStaffId) =>
    json('/account', admin, { _id: loggedIn._id, feedbackStaffId }, 'PUT')
  assert.equal((await bind('unknown')).code, 400)
  assert.equal((await bind('staff-005')).code, 200)
  assert.equal(
    (await json('/feedback/workspace?format=summary', worker)).data.viewer.staffName,
    '周扬'
  )
  assert.equal((await bind('')).code, 200)
  assert.equal(
    (await json('/feedback/workspace?format=summary', worker)).data.viewer.staffName,
    '林悦'
  )

  const mongoose = require('mongoose')
  await mongoose.connect(mongo.href)
  try {
    const store = require('./src/package/feedback/storage')
    const replayed = await store.read()
    assert.deepEqual(
      replayed.tickets.find((t) => t.id === a).logs.map((l) => l.action),
      (await detail(a)).logs.map((l) => l.action)
    )
    assert.equal(replayed.tickets.find((t) => t.id === b).quote, quote)
    const { ObjectId } = mongoose.mongo
    const now = Date.now()
    function agedId(days) {
      return new ObjectId(
        Math.floor((now - days * 86400000) / 1000).toString(16) +
          new ObjectId().toHexString().slice(8)
      )
    }
    const complete = agedId(3),
      partial = agedId(2),
      fresh = agedId(0)
    const chunks = db.collection('feedback_files.chunks'),
      files = db.collection('feedback_files.files')
    await files.insertOne({
      _id: complete,
      length: 1,
      chunkSize: 255 * 1024,
      uploadDate: new Date(now - 3 * 86400000),
      filename: 'orphan'
    })
    await chunks.insertMany(
      [complete, partial, fresh].map((files_id) => ({ files_id, n: 0, data: Buffer.from('X') }))
    )
    assert.equal(await store.reapAttachments(now), 2)
    assert.equal(await files.countDocuments({ _id: complete }), 0)
    assert.equal(await chunks.countDocuments({ files_id: { $in: [partial, complete] } }), 0)
    assert.equal(await chunks.countDocuments({ files_id: fresh }), 1)
    assert.equal(await store.reapAttachments(now), 0)
    assert.equal(await store.reapAttachments(now + 2 * 86400000), 1)
    assert.equal(await files.countDocuments({ _id: new ObjectId(fileId) }), 1)
    assert.ok(await chunks.countDocuments({ files_id: new ObjectId(fileId) }))
  } finally {
    await mongoose.disconnect()
  }
  console.log(
    'PASS: per-ticket concurrency, compact journal and list, account binding, reassignment, business handback, replay and GridFS recovery'
  )
}
