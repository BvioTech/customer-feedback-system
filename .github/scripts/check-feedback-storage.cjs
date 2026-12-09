// Run via stdin in the CI app container, against its disposable MongoDB.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const store = require('./src/package/feedback/storage');

async function main() {
  assert.equal(new URL(process.env.MONGO_URL).pathname, '/ci_feedback');
  await mongoose.connect(process.env.MONGO_URL, { monitorCommands: true });
  const unsupported = [];
  mongoose.connection.getClient().on('commandStarted', ({ command }) => {
    for (const stage of command.pipeline || []) {
      if ('$facet' in stage || '$unionWith' in stage) unsupported.push(Object.keys(stage)[0]);
    }
    if (command.updates?.some(update => Array.isArray(update.u))) unsupported.push('update pipeline');
  });
  const root = 'http://127.0.0.1:' + process.env.PORT;
  const login = await fetch(root + '/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD }),
  });
  const { data, code } = await login.json();
  assert.equal(code, 200);
  assert.ok(data.token);
  assert.equal((await (await fetch(root + '/dict')).json()).code, 401);

  const q = randomUUID();
  const user = { id: 'ci', username: 'ci', admin: true, staffName: '林悦', activeStaff: ['林悦'] };
  const input = { title: q, quote: 'CI', channelId: 'chat', contactOwner: '林悦', priority: '中', urgency: 'urgent' };
  async function write(kind, payload) {
    return store.write(kind, payload, [], (await store.read()).revision, randomUUID(), user);
  }
  const first = await write('create', input);
  const second = await write('create', input);
  await write('action', { id: second.id, label: '批准进入研发', note: 'CI' });
  for (const options of [{}, { tabCounts: '1' }, { queue: 'tasks', bucket: '处理中' }]) {
    const query = { q, size: '1', page: '99', sort: '按编号', ...options };
    const expected = await store.list(query);
    const response = await fetch(root + '/feedback/tickets?' + new URLSearchParams(query), {
      headers: { Authorization: 'Bearer ' + data.token },
    });
    const actual = await response.json();
    assert.equal(actual.code, 200, actual.message);
    assert.deepEqual(actual.data, expected);
    assert.equal(expected.total, options.queue ? 1 : 2);
    assert.equal(expected.page, expected.total);
    assert.deepEqual(expected.items.map(row => row.id), [second.id]);
    assert.equal(expected.items[0].logs.length, 1);
    if (options.tabCounts) assert.deepEqual(expected.counts, {
      全部工单: 2, 待产品评审: 1, 研发处理中: 1, 已关闭: 0,
    });
  }
  assert.equal((await store.list({ q: first.id })).items[0].id, first.id);
  const db = mongoose.connection.db;
  const files = db.collection('feedback_files.files');
  const chunks = db.collection('feedback_files.chunks');
  const { ObjectId } = mongoose.mongo;
  const metadataOnly = new ObjectId(), chunkOnly = new ObjectId();
  await files.insertOne({ _id: metadataOnly, filename: 'empty', length: 0 });
  await chunks.insertOne({ files_id: chunkOnly, n: 0, data: Buffer.from('ci') });
  assert.equal(await store.reapAttachments(), 0);
  assert.equal(await store.reapAttachments(Date.now() + 2 * 86400000), 2);
  assert.equal(await files.countDocuments({ _id: metadataOnly }), 0);
  assert.equal(await chunks.countDocuments({ files_id: chunkOnly }), 0);
  assert.deepEqual(unsupported, []);
  console.log('PASS: authenticated ticket lists, pagination, counts and GridFS cleanup');
}

main().finally(() => mongoose.disconnect()).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
