// Run with node design/verify-feedback.js from koa-server. Uses only a new, isolated database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoClient, ObjectId } = require('mongoose').mongo;
const collections = require('./feedback-collections');

async function verify() {
  const client = new MongoClient(process.env.DESIGN_MONGO_URL || 'mongodb://127.0.0.1:27017');
  const db = client.db('feedback_design_test_' + randomUUID().replaceAll('-', ''));
  const now = new Date();
  const record = (value) => ({ createdAt: now, updatedAt: now, ...value });
  try {
    await client.connect();
    for (const [name, spec] of Object.entries(collections)) {
      await db.createCollection(name, { validator: spec.validator });
      await db.collection(name).createIndexes(spec.indexes);
    }
    const channelId = new ObjectId();
    const actor = { personId: new ObjectId(), displayName: '测试人员', deptId: new ObjectId(), deptName: '业务组', job: '运营', grade: '专员', actedAt: now };
    const msg = record({ channelId, sourceEventId: 'mail-101', direction: 'inbound', rawText: '退款日期错位', occurredAt: now, receivedAt: now, recordedBy: actor });
    const source = await db.collection('channel_messages').insertOne({ ...msg });
    await assert.rejects(db.collection('channel_messages').insertOne({ ...msg }), { code: 11000 });
    const ticket = record({ number: 'FB-101', title: '退款日期错位', sourceMessageId: source.insertedId, partNo: 1,
      recordedBy: actor, departmentId: actor.deptId, channelId, status: 'triage', version: 1, nextAction: '升级业务核实' });
    const { insertedId: ticketId } = await db.collection('feedback_tickets').insertOne({ ...ticket });
    await assert.rejects(db.collection('feedback_tickets').insertOne({ ...ticket, number: 'FB-102' }), { code: 11000 });
    await assert.rejects(db.collection('feedback_tickets').insertOne({ ...ticket, status: 'unknown' }), { code: 121 });
    const link = record({ ticketId, candidateId: new ObjectId(), active: true, linkedAt: now, reason: '复现一致' });
    const links = db.collection('candidate_links');
    const first = await links.insertOne({ ...link });
    await assert.rejects(links.insertOne({ ...link, candidateId: new ObjectId() }), { code: 11000 });
    await links.updateOne({ _id: first.insertedId }, { $set: { active: false, endedAt: now } });
    await links.insertOne({ ...link, candidateId: new ObjectId() });
    const handoff = record({ subjectType: 'ticket', subjectId: ticketId, sourceNodeKey: 'triage', activePrincipal: true,
      direction: 'escalate', sourceTier: 1, targetTier: 2, sourceStage: 'intake', targetStage: 'business', targetDeptId: actor.deptId, targetDeptName: '业务组',
      targetJob: '运营', gradeRule: '不限', analysis: '已核对日期', reason: '需复核原始数据', expectedOutcome: '复核日期', initiatedBy: actor,
      dueAt: now, status: 'pending', version: 1 });
    const messages = db.collection('ticket_messages');
    const evidence = record({ ticketId, author: actor, kind: 'evidence', eventId: new ObjectId(), tier: 3, stage: 'testing' });
    await messages.insertOne({ ...evidence, attachmentIds: [new ObjectId(), new ObjectId()] });
    await messages.insertOne({ ...evidence, body: '复验发现另一个受影响的门店' });
    await assert.rejects(messages.insertOne({ ...evidence, attachmentIds: [] }), { code: 121 });
    await assert.rejects(messages.insertOne(record({ ticketId, author: actor, kind: 'internal_note' })), { code: 121 });
    const handoffs = db.collection('handoffs');
    await assert.rejects(handoffs.insertOne({ ...handoff, targetTier: 3 }), { code: 121 });
    await assert.rejects(handoffs.insertOne({ ...handoff, sourceTier: 2, targetTier: 2 }), { code: 121 });
    for (const [direction, sourceTier, targetTier] of [
      ['transfer', 2, 2], ['escalate', 2, 3], ['return_result', 3, 2], ['return_result', 2, 1],
    ]) {
      await handoffs.insertOne({ ...handoff, direction, sourceTier, targetTier, sourceNodeKey: direction + sourceTier });
    }
    const round = await handoffs.insertOne({ ...handoff });
    await assert.rejects(handoffs.updateOne({ _id: round.insertedId }, { $set: { status: 'accepted' } }), { code: 121 });
    const claim = () => handoffs.updateOne({ _id: round.insertedId, status: 'pending', version: 1 }, {
      $set: { status: 'accepted', acceptedBy: actor, assigneeId: actor.personId, acceptedAt: now }, $inc: { version: 1 },
    });
    const claims = await Promise.all([claim(), claim()]);
    assert.equal(claims.reduce((sum, result) => sum + result.modifiedCount, 0), 1);
    const decision = record({ reviewId: new ObjectId(), ordinal: 1, outcome: 'approved', reason: '影响月结', decidedBy: actor });
    await assert.rejects(db.collection('review_decisions').insertOne({ ...decision }), { code: 121 });
    const taskId = new ObjectId();
    const approved = await db.collection('review_decisions').insertOne({ ...decision, linkedTaskId: taskId, acceptanceCriteria: '跨日日期匹配' });
    const task = record({ originDecisionId: approved.insertedId, candidateId: link.candidateId, type: 'defect', ownerId: actor.personId,
      status: 'queued', acceptanceCriteria: '跨日日期匹配', version: 1 });
    await db.collection('dev_tasks').insertOne({ ...task, _id: taskId });
    await assert.rejects(db.collection('dev_tasks').insertOne({ ...task }), { code: 11000 });
    const delivery = record({ ticketId, solutionRef: 'release-101', forwardPathRefs: [round.insertedId], returnStep: 0, status: 'confirmed', version: 1 });
    await assert.rejects(db.collection('deliveries').insertOne({ ...delivery }), { code: 121 });
    await db.collection('deliveries').insertOne({ ...delivery, contactedAt: now, channelId, recordedBy: actor, verificationNote: '原会话确认' });
    console.log(Object.keys(collections).length + ' collections verified; intake, linkage, handoff, approval and follow-up checks passed.');
  } finally {
    try { await db.dropDatabase(); } finally { await client.close(); }
  }
}
verify().catch((err) => { console.error(err.message); process.exitCode = 1; });
