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
    const attachmentOnly = { ...msg, sourceEventId: 'mail-102', attachmentIds: [new ObjectId()] };
    delete attachmentOnly.rawText;
    await db.collection('channel_messages').insertOne({ ...attachmentOnly });
    await assert.rejects(db.collection('channel_messages').insertOne({ ...attachmentOnly, sourceEventId: 'mail-103', attachmentIds: [] }), { code: 121 });
    const contact = { ...actor, personId: new ObjectId(), displayName: '原渠道坐席', deptId: new ObjectId(), deptName: '渠道组', job: '坐席' };
    const settings = db.collection('feedback_settings');
    const channelRules = { name: '客户群', normalizedName: '客户群', enabled: true,
      memberIds: [contact.personId], defaultOwnerId: contact.personId, changedBy: actor };
    const channelSetting = record({ kind: 'channel', key: channelId.toHexString(), revision: 1, active: true, rules: channelRules });
    await settings.insertOne({ ...channelSetting });
    await assert.rejects(settings.insertOne({ ...channelSetting, key: 'another-channel' }), { code: 11000 });
    await assert.rejects(settings.updateOne({ key: channelSetting.key }, { $set: { 'rules.defaultOwnerId': actor.personId } }), { code: 121 });
    await assert.rejects(settings.updateOne({ key: channelSetting.key }, { $set: { 'rules.memberIds': [] } }), { code: 121 });
    await settings.updateOne({ key: channelSetting.key }, { $set: { active: false } });
    await settings.insertOne({ ...channelSetting, revision: 2, rules: { ...channelRules, enabled: false } });
    const ticket = record({ number: 'FB-101', title: '退款日期错位', sourceMessageId: source.insertedId, partNo: 1,
      recordedBy: actor, contactOwnerId: contact.personId, ownerId: contact.personId, departmentId: contact.deptId, channelId,
      currentStage: 'intake', priority: 'normal', urgency: 'unassessed', status: 'triage', version: 1, nextAction: '升级业务核实' });
    const { insertedId: ticketId } = await db.collection('feedback_tickets').insertOne({ ...ticket });
    await assert.rejects(db.collection('feedback_tickets').insertOne({ ...ticket, number: 'FB-102' }), { code: 11000 });
    await assert.rejects(db.collection('feedback_tickets').insertOne({ ...ticket, status: 'unknown' }), { code: 121 });
    const tickets = db.collection('feedback_tickets');
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $unset: { urgency: '' } }), { code: 121 });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { urgency: 'high' } }), { code: 121 });
    const tags = db.collection('feedback_tags');
    const tag = record({ name: '导出', normalizedName: '导出', createdBy: actor });
    const { insertedId: tagId } = await tags.insertOne({ ...tag });
    await assert.rejects(tags.insertOne({ ...tag }), { code: 11000 });
    const marks = db.collection('ticket_tag_marks');
    const mark = record({ ticketId, tagId, markedBy: actor });
    await marks.insertOne({ ...mark });
    await marks.insertOne({ ...mark, markedBy: contact });
    await assert.rejects(marks.insertOne({ ...mark }), { code: 11000 });
    await marks.deleteOne({ ticketId, tagId, 'markedBy.personId': actor.personId });
    assert.equal(await marks.countDocuments({ ticketId, tagId, 'markedBy.personId': contact.personId }), 1);
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $unset: { contactOwnerId: '' } }), { code: 121 });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $unset: { priority: '' } }), { code: 121 });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { priority: 'urgent' } }), { code: 121 });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { currentStage: 'testing' } }), { code: 121 });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { currentStage: 'closed', status: 'closed' } }), { code: 121 });
    const waiting = { status: 'awaiting_info', pendingInfo: { question: '请补充截图', collectorId: contact.personId, followUpAt: now, requestedBy: actor } };
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { status: 'awaiting_info' } }), { code: 121 });
    await tickets.updateOne({ _id: ticketId }, { $set: waiting });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { status: 'triage' } }), { code: 121 });
    await tickets.updateOne({ _id: ticketId }, { $set: { status: 'triage' }, $unset: { pendingInfo: '' } });
    await assert.rejects(tickets.updateOne({ _id: ticketId }, { $set: { status: 'terminated', termination: { actor, reason: '同一电话', duplicateOf: ticketId } } }), { code: 121 });
    const ended = { ...ticket, number: 'FB-END', partNo: 2, currentStage: 'review', status: 'terminated', nextAction: '已终止' };
    await assert.rejects(tickets.insertOne({ ...ended }), { code: 121 });
    await assert.rejects(tickets.insertOne({ ...ended, termination: { actor, reason: '   ' } }), { code: 121 });
    const termination = { actor, reason: '重复登记，原单继续办理' };
    await assert.rejects(tickets.insertOne({ ...ended, currentStage: 'testing', termination }), { code: 121 });
    await tickets.insertOne({ ...ended, termination });
    const link = record({ ticketId, candidateId: new ObjectId(), active: true, linkedAt: now, reason: '复现一致' });
    const links = db.collection('candidate_links');
    const first = await links.insertOne({ ...link });
    await assert.rejects(links.insertOne({ ...link, candidateId: new ObjectId() }), { code: 11000 });
    await links.updateOne({ _id: first.insertedId }, { $set: { active: false, endedAt: now } });
    await links.insertOne({ ...link, candidateId: new ObjectId() });
    const handoff = record({ subjectType: 'ticket', subjectId: ticketId, sourceNodeKey: 'triage', activePrincipal: true,
      direction: 'escalate', sourceTier: 1, targetTier: 2, sourceStage: 'intake', targetStage: 'business',
      sourceDeptId: contact.deptId, sourceDeptName: contact.deptName, targetDeptId: actor.deptId, targetDeptName: '业务组', assignmentType: '业务核实',
      targetJob: '运营', gradeRule: '不限', analysis: '已核对日期', reason: '需复核原始数据', expectedOutcome: '复核日期', analyzedBy: contact, initiatedBy: actor,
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
    const decisionId = new ObjectId();
    const toDevelopment = { ...handoff, sourceTier: 2, targetTier: 3, sourceStage: 'review', targetStage: 'development' };
    await assert.rejects(handoffs.insertOne({ ...toDevelopment }), { code: 121 });
    await assert.rejects(handoffs.insertOne({ ...handoff, sourceStage: 'review' }), { code: 121 });
    for (const [direction, sourceTier, sourceStage, targetTier, targetStage] of [
      ['transfer', 2, 'business', 2, 'specialist'], ['escalate', 2, 'review', 3, 'development'],
      ['return_result', 3, 'release', 2, 'acceptance'], ['return_result', 2, 'acceptance', 1, 'follow_up'],
    ]) {
      await handoffs.insertOne({ ...handoff, direction, sourceTier, targetTier, sourceStage, targetStage,
        ...(targetTier === 3 ? { approvalDecisionId: decisionId } : {}), sourceNodeKey: direction + sourceTier });
    }
    const round = await handoffs.insertOne({ ...handoff });
    await assert.rejects(handoffs.updateOne({ _id: round.insertedId }, { $set: { status: 'accepted' } }), { code: 121 });
    const claim = (member) => handoffs.updateOne({ _id: round.insertedId, status: 'pending', version: 1 }, {
      $set: { status: 'accepted', acceptedBy: member, assigneeId: member.personId, acceptedAt: now }, $inc: { version: 1 },
    });
    const alternate = { ...actor, displayName: '另一业务人员', personId: new ObjectId() };
    const directed = { ...handoff, sourceNodeKey: 'directed', requestedAssigneeId: alternate.personId, requestedAssigneeName: alternate.displayName };
    await assert.rejects(handoffs.insertOne({ ...directed, status: 'accepted', acceptedBy: actor, assigneeId: actor.personId, acceptedAt: now }), { code: 121 });
    const claims = await Promise.all([claim(actor), claim(alternate)]);
    assert.equal(claims.reduce((sum, result) => sum + result.modifiedCount, 0), 1);
    const winner = (await handoffs.findOne({ _id: round.insertedId })).acceptedBy;
    await assert.rejects(handoffs.updateOne({ _id: round.insertedId }, { $set: { status: 'completed', completedAt: now } }), { code: 121 });
    await handoffs.updateOne({ _id: round.insertedId, version: 2 }, {
      $set: { status: 'completed', completedAt: now, completedBy: winner, conclusion: '已复现跨日日期异常', activePrincipal: false }, $inc: { version: 1 },
    });
    const accepted = await tickets.updateOne({ _id: ticketId, version: 1 }, {
      $set: { ownerId: winner.personId, departmentId: winner.deptId, currentStage: 'business' }, $inc: { version: 1 },
    });
    assert.equal(accepted.modifiedCount, 1);
    assert.ok((await tickets.findOne({ _id: ticketId })).contactOwnerId.equals(contact.personId));
    const state = { status: 'triage', currentStage: 'business', priority: 'normal', urgency: 'unassessed', contactOwnerId: contact.personId,
      contactOwnerName: contact.displayName, departmentId: winner.deptId, departmentName: winner.deptName,
      ownerId: winner.personId, ownerName: winner.displayName };
    const events = db.collection('workflow_events');
    const event = record({ subjectType: 'ticket', subjectId: ticketId, seq: 1, action: 'set_priority', actorSnapshot: actor,
      reason: '即将截止月结', correlationId: randomUUID(), occurredAt: now, beforeTicket: state });
    await assert.rejects(events.insertOne({ ...event }), { code: 121 });
    const afterTicket = { ...state, priority: 'high' };
    await assert.rejects(events.insertOne({ ...event, action: 'add_tag', afterTicket: state }), { code: 121 });
    await assert.rejects(events.insertOne({ ...event, action: 'set_urgency', afterTicket: state }), { code: 121 });
    await events.insertOne({ ...event, seq: 3, action: 'set_urgency', afterTicket: { ...state, urgency: 'critical' } });
    const change = () => tickets.updateOne({ _id: ticketId, version: 2 }, { $set: { priority: 'high' }, $inc: { version: 1 } });
    assert.equal((await change()).modifiedCount, 1);
    assert.equal((await change()).modifiedCount, 0);
    await events.insertOne({ ...event, afterTicket });
    assert.equal((await events.findOne({ subjectId: ticketId, seq: 1 })).beforeTicket.priority, 'normal');
    const replacement = { ...contact, personId: new ObjectId(), displayName: '接替回访的坐席' };
    await tickets.updateOne({ _id: ticketId, version: 3 }, {
      $set: { contactOwnerId: replacement.personId }, $inc: { version: 1 },
    });
    await events.insertOne({ ...event, seq: 2, correlationId: randomUUID(), action: 'reassign_contact', reason: '原坐席离岗',
      beforeTicket: afterTicket, afterTicket: { ...afterTicket, contactOwnerId: replacement.personId, contactOwnerName: replacement.displayName } });
    assert.ok((await tickets.findOne({ _id: ticketId })).ownerId.equals(winner.personId));
    assert.ok((await events.findOne({ subjectId: ticketId, seq: 2 })).beforeTicket.contactOwnerId.equals(contact.personId));
    const decision = record({ reviewId: new ObjectId(), ordinal: 1, outcome: 'approved', reason: '影响月结', decidedBy: actor });
    await assert.rejects(db.collection('review_decisions').insertOne({ ...decision }), { code: 121 });
    const taskId = new ObjectId();
    const approved = await db.collection('review_decisions').insertOne({ ...decision, _id: decisionId, priority: 'high',
      approvedScope: { platforms: ['web'] }, linkedTaskId: taskId, acceptanceCriteria: '跨日日期匹配' });
    const task = record({ originDecisionId: approved.insertedId, candidateId: link.candidateId, type: 'defect', ownerId: actor.personId,
      status: 'queued', priority: 'high', acceptanceCriteria: '跨日日期匹配', version: 1 });
    await db.collection('dev_tasks').insertOne({ ...task, _id: taskId });
    await assert.rejects(db.collection('dev_tasks').insertOne({ ...task }), { code: 11000 });
    const deliveries = db.collection('deliveries');
    const direct = record({ ticketId, solutionRef: 'guide-1', resolutionCategory: 'guidance', forwardPathRefs: [], returnStep: 0, status: 'ready_to_contact', version: 1 });
    await deliveries.insertOne({ ...direct });
    await assert.rejects(deliveries.insertOne({ ...direct, solutionRef: 'bad-cursor', status: 'awaiting_return', returnStep: 1 }), { code: 121 });
    await assert.rejects(deliveries.insertOne({ ...direct, solutionRef: 'no-release', resolutionCategory: 'version_fix' }), { code: 121 });
    const delivery = record({ ticketId, solutionRef: 'release-101', resolutionCategory: 'version_fix', releaseId: new ObjectId(),
      releaseRevision: 1, forwardPathRefs: [round.insertedId], returnStep: 0, status: 'confirmed', version: 1 });
    await assert.rejects(deliveries.insertOne({ ...delivery }), { code: 121 });
    await deliveries.insertOne({ ...delivery, solutionRef: 'prior-release', status: 'rework', returnStep: 1, recordedBy: actor, verificationNote: '二级复验仍失败' });
    await assert.rejects(deliveries.insertOne({ ...delivery, status: 'ready_to_contact', returnStep: 1 }), { code: 121 });
    const unreachable = { ...direct, solutionRef: 'unreachable', status: 'unreachable', channelId, recordedBy: replacement, verificationNote: '来源未提供回复入口' };
    await assert.rejects(deliveries.insertOne({ ...unreachable, unreachableReason: 'no_reply' }), { code: 121 });
    await deliveries.insertOne({ ...unreachable, unreachableReason: 'no_contact_route' });
    const confirmed = await deliveries.insertOne({ ...delivery, contactedAt: now, channelId, recordedBy: replacement, verificationNote: '原会话确认' });
    await tickets.updateOne({ _id: ticketId }, { $set: { deliveryId: confirmed.insertedId, currentStage: 'follow_up', status: 'verifying' } });
    const close = (deliveryId) => tickets.updateOne({ _id: ticketId, currentStage: 'follow_up', deliveryId, version: 4 }, {
      $set: { currentStage: 'closed', status: 'closed' }, $inc: { version: 1 },
    });
    assert.equal((await close(new ObjectId())).modifiedCount, 0);
    assert.equal((await close(confirmed.insertedId)).modifiedCount, 1);
    const reopened = await tickets.updateOne({ _id: ticketId, status: 'closed', version: 5 }, {
      $set: { currentStage: 'intake', status: 'triage', ownerId: replacement.personId, departmentId: replacement.deptId, nextAction: '交二级复核新增证据' },
      $unset: { deliveryId: '' }, $inc: { version: 1 },
    });
    assert.equal(reopened.modifiedCount, 1);
    assert.equal((await deliveries.findOne({ _id: confirmed.insertedId })).status, 'confirmed');
    console.log(Object.keys(collections).length + ' collections verified; intake, ownership, priority, tags, urgency, audit, handoff, approval and delivery checks passed.');
  } finally {
    try { await db.dropDatabase(); } finally { await client.close(); }
  }
}
verify().catch((err) => { console.error(err.message); process.exitCode = 1; });
