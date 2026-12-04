/**
 * Internal feedback schema specification. Importing it opens no connection.
 * Collection validators and indexes can be exercised on an isolated database.
 * Existing Account, Department, Role, Dict and Notification are reused.
 */
const id = { bsonType: 'objectId' };
const text = { bsonType: 'string', minLength: 1 };
const date = { bsonType: 'date' };
const bool = { bsonType: 'bool' };
const count = { bsonType: ['int', 'long'], minimum: 0 };
const version = { bsonType: ['int', 'long'], minimum: 1 };

const choice = (...values) => ({ enum: values });
const list = (items) => ({ bsonType: 'array', items });
const object = (required, properties) => ({
  bsonType: 'object', ...(required.length ? { required } : {}), properties, additionalProperties: false,
});

const staff = object(['personId', 'displayName', 'deptId', 'deptName', 'job', 'grade', 'actedAt'], {
  personId: id, displayName: text, deptId: id, deptName: text, job: text, grade: text, actedAt: date,
});
const automation = object(['serviceKey', 'ruleRevision', 'actedAt'], {
  serviceKey: text, ruleRevision: version, actedAt: date,
});
const actor = { oneOf: [staff, automation] };
const subjectType = choice('ticket', 'candidate', 'handoff', 'review', 'task', 'release', 'delivery');
const environment = object([], { platform: text, productVersion: text, channel: text, deployment: text });
const scope = object(['platforms'], {
  platforms: list(text), channels: list(text), customerRefs: list(text), deployments: list(text),
});
const outcome = choice('approved', 'needs_evidence', 'deferred', 'declined', 'business');
const workType = choice('defect', 'improvement');
const priority = choice('low', 'normal', 'high');
const urgency = choice('unassessed', 'routine', 'urgent', 'critical');
const tagName = { ...text, maxLength: 32 };
const ticketStatus = choice('received', 'triage', 'awaiting_info', 'tracking', 'verifying', 'closed', 'archived', 'terminated');
const decisionStages = ['intake', 'business', 'specialist', 'review'];
const stagesByTier = [
  ['intake', 'follow_up', 'closed', 'archived'],
  ['business', 'specialist', 'review', 'acceptance'],
  ['development', 'testing', 'release'],
];
const stage = choice(...stagesByTier.flat());
const pendingInfo = object(['question', 'collectorId', 'followUpAt', 'requestedBy'], { question: { ...text, pattern: '\\S' }, collectorId: id, followUpAt: date, requestedBy: staff });
const termination = object(['reason', 'actor'], { duplicateOf: id, reason: { ...text, pattern: '\\S' }, actor: staff });
const ticketState = object(['status', 'currentStage', 'priority', 'urgency', 'contactOwnerId', 'contactOwnerName', 'departmentId', 'departmentName'], {
  status: ticketStatus, currentStage: stage, priority, urgency, contactOwnerId: id, contactOwnerName: text,
  departmentId: id, departmentName: text, ownerId: id, ownerName: text, deliveryId: id, pendingInfo, termination,
});
ticketState.dependencies = { ownerId: ['ownerName'], ownerName: ['ownerId'] };
const idx = (key, options = {}) => ({ key, ...options });
const unique = (key) => idx(key, { unique: true });
function collection(required, fields, indexes) {
  return {
    validator: { $jsonSchema: object(['createdAt', 'updatedAt', ...required], {
      _id: id, createdAt: date, updatedAt: date, ...fields,
    }) },
    indexes,
  };
}

module.exports = {
  feedback_settings: collection(['kind', 'key', 'revision', 'active', 'rules'], {
    kind: choice('product', 'channel', 'qualification', 'calendar', 'routing'), key: text,
    revision: version, active: bool, rules: { bsonType: 'object' },
  }, [unique({ kind: 1, key: 1, revision: 1 }), idx({ kind: 1, key: 1 }, { unique: true, partialFilterExpression: { active: true } }),
    idx({ 'rules.normalizedName': 1 }, { unique: true, partialFilterExpression: { kind: 'channel', active: true } })]),

  channel_messages: collection(['channelId', 'sourceEventId', 'direction', 'occurredAt', 'receivedAt', 'recordedBy'], {
    channelId: id, sourceEventId: text, threadRef: text, direction: choice('inbound', 'outbound'),
    senderRef: text, rawText: text, occurredAt: date, receivedAt: date, attachmentIds: list(id), recordedBy: actor,
  }, [unique({ channelId: 1, sourceEventId: 1 }), idx({ channelId: 1, threadRef: 1, occurredAt: 1 })]),

  feedback_tags: collection(['name', 'normalizedName', 'createdBy'], {
    name: tagName, normalizedName: text, enabled: { bsonType: 'bool' }, createdBy: staff,
  }, [unique({ normalizedName: 1 })]),

  ticket_tag_marks: collection(['ticketId', 'tagId', 'markedBy'], {
    ticketId: id, tagId: id, markedBy: staff,
  }, [unique({ ticketId: 1, tagId: 1, 'markedBy.personId': 1 }), idx({ tagId: 1, ticketId: 1 })]),

  feedback_tickets: collection(['number', 'title', 'sourceMessageId', 'partNo', 'channelId', 'recordedBy', 'contactOwnerId', 'priority', 'urgency', 'currentStage', 'departmentId', 'status', 'nextAction', 'version'], {
    number: text, title: text, sourceMessageId: id, partNo: version, channelId: id, channelRevision: version, customerRef: text,
    recordedBy: actor, productId: id, environment, reproduction: text, impact: text, expectedResult: text, ownerId: id, departmentId: id,
    status: ticketStatus, currentStage: stage, priority, urgency, contactOwnerId: id, deliveryId: id,
    pendingInfo, termination,
    classification: choice('complaint', 'defect', 'inquiry', 'suggestion'),
    nextAction: text, dueAt: date, version,
  }, [unique({ number: 1 }), unique({ sourceMessageId: 1, partNo: 1 }),
    idx({ 'pendingInfo.collectorId': 1, 'pendingInfo.followUpAt': 1 }, { sparse: true }),
    idx({ 'termination.duplicateOf': 1 }, { sparse: true }), idx({ departmentId: 1, status: 1, dueAt: 1 }), idx({ customerRef: 1, createdAt: -1 }),
    idx({ ownerId: 1, status: 1, dueAt: 1 }), idx({ contactOwnerId: 1, status: 1, dueAt: 1 }),
    idx({ currentStage: 1, priority: 1, dueAt: 1 }), idx({ urgency: 1, status: 1, dueAt: 1 })]),

  ticket_messages: collection(['ticketId', 'kind', 'author'], {
    ticketId: id, kind: choice('channel_contact', 'internal_note', 'evidence'), author: actor, sourceMessageId: id,
    body: text, attachmentIds: list(id), eventId: id, tier: choice(1, 2, 3), stage: text,
  }, [idx({ ticketId: 1, createdAt: 1, _id: 1 })]),

  evidence_files: collection(['subjectType', 'subjectId', 'storageKey', 'size', 'status'], {
    subjectType: choice(...subjectType.enum, 'channel_message'), subjectId: id, storageKey: text, originalName: text, size: count, contentType: text,
    status: choice('pending', 'linked', 'expired'), purpose: text, uploadedBy: actor,
  }, [unique({ storageKey: 1 }), idx({ subjectType: 1, subjectId: 1 })]),

  candidates: collection(['productId', 'type', 'summary', 'ownerId', 'status', 'version'], {
    productId: id, type: workType, summary: text, impact: text, scope, ownerId: id,
    status: choice('triage', 'specialist', 'review', 'tracking', 'resolved'), version,
  }, [idx({ productId: 1, status: 1, ownerId: 1 })]),

  candidate_links: collection(['ticketId', 'candidateId', 'active', 'linkedAt', 'reason'], {
    ticketId: id, candidateId: id, active: bool, linkedAt: date, endedAt: date, reason: text, changedBy: staff,
  }, [idx({ ticketId: 1 }, { unique: true, partialFilterExpression: { active: true } }), idx({ candidateId: 1, active: 1 })]),

  handoffs: collection(['subjectType', 'subjectId', 'sourceNodeKey', 'activePrincipal', 'direction', 'sourceStage',
    'sourceTier', 'targetTier', 'sourceDeptId', 'sourceDeptName', 'targetStage', 'assignmentType', 'targetDeptId', 'targetDeptName', 'targetJob', 'gradeRule', 'analysis', 'reason', 'expectedOutcome',
    'analyzedBy', 'initiatedBy', 'dueAt', 'status', 'version'], {
    subjectType, subjectId: id, prevHandoffId: id, sourceNodeKey: text, activePrincipal: bool,
    direction: choice('escalate', 'transfer', 'return_evidence', 'reassign', 'return_result'),
    sourceTier: choice(1, 2, 3), targetTier: choice(1, 2, 3),
    sourceStage: stage, targetStage: stage, sourceDeptId: id, sourceDeptName: text, targetDeptId: id, targetDeptName: text, targetJob: text,
    assignmentType: text, requestedAssigneeId: id, requestedAssigneeName: text, approvalDecisionId: id,
    gradeRule: text, qualifications: list(text), analysis: text, evidenceIds: list(id),
    reason: text, expectedOutcome: text, analyzedBy: staff, initiatedBy: staff, acceptedBy: staff, assigneeId: id,
    completedBy: staff, conclusion: text, resultEvidenceIds: list(id),
    dueAt: date, acceptedAt: date, completedAt: date,
    status: choice('pending', 'accepted', 'completed', 'rejected', 'reassigned'), version,
  }, [idx({ subjectType: 1, subjectId: 1, createdAt: 1 }), idx({ targetDeptId: 1, status: 1, dueAt: 1 }),
    idx({ assigneeId: 1, status: 1, dueAt: 1 }),
    idx({ subjectType: 1, subjectId: 1, sourceNodeKey: 1 }, { unique: true, partialFilterExpression: { activePrincipal: true } })]),

  reviews: collection(['candidateId', 'scopeVersion', 'status', 'reviewerId', 'version'], {
    candidateId: id, scopeVersion: version, evidenceSummary: text, reviewerId: id, dueAt: date,
    status: choice('pending', 'approved', 'needs_evidence', 'deferred', 'declined', 'business'), version,
  }, [idx({ status: 1, dueAt: 1 }), idx({ candidateId: 1, scopeVersion: 1 })]),

  review_decisions: collection(['reviewId', 'ordinal', 'outcome', 'reason', 'decidedBy'], {
    reviewId: id, ordinal: version, outcome, reason: text, decidedBy: staff, acceptanceCriteria: text,
    linkedTaskId: id, revisitAt: date, targetDeptId: id, missingEvidence: text, priority, approvedScope: scope,
  }, [unique({ reviewId: 1, ordinal: 1 }), idx({ linkedTaskId: 1, outcome: 1 })]),

  dev_tasks: collection(['originDecisionId', 'candidateId', 'type', 'ownerId', 'priority', 'status', 'acceptanceCriteria', 'version'], {
    originDecisionId: id, candidateId: id, type: workType, ownerId: id, priority,
    status: choice('queued', 'investigating', 'modifying', 'testing', 'verified'), acceptanceCriteria: text, version,
  }, [unique({ originDecisionId: 1 }), idx({ ownerId: 1, status: 1, updatedAt: -1 })]),

  releases: collection(['productId', 'taskIds', 'identifier', 'platform', 'scope', 'revision', 'status', 'fence'], {
    productId: id, taskIds: { ...list(id), minItems: 1 }, identifier: text, platform: text, scope,
    revision: version, status: choice('planned', 'effective', 'withdrawn'), effectiveAt: date, withdrawnAt: date, fence: count,
  }, [idx({ productId: 1, status: 1, platform: 1 })]),

  deliveries: collection(['ticketId', 'solutionRef', 'resolutionCategory', 'forwardPathRefs', 'returnStep', 'status', 'version'], {
    ticketId: id, solutionRef: text, releaseId: id, releaseRevision: version, forwardPathRefs: list(id),
    returnStep: count, dueAt: date, status: choice('awaiting_return', 'ready_to_contact', 'awaiting_confirmation',
      'confirmed', 'failed', 'rework', 'unreachable', 'archived', 'invalidated'), version, channelId: id,
    resolutionCategory: choice('version_fix', 'configuration', 'guidance', 'other'),
    recordedBy: staff, contactedAt: date, verificationNote: text, evidenceIds: list(id),
    unreachableReason: choice('no_reply', 'no_contact_route'),
  }, [unique({ ticketId: 1, solutionRef: 1 }), idx({ releaseId: 1, status: 1 }), idx({ returnStep: 1, status: 1, dueAt: 1 })]),

  workflow_events: collection(['subjectType', 'subjectId', 'seq', 'action', 'actorSnapshot', 'reason', 'correlationId', 'occurredAt'], {
    subjectType, subjectId: id, seq: version, action: text, actorSnapshot: actor, prevStatus: text, nextStatus: text,
    reason: text, evidenceIds: list(id), correlationId: text, occurredAt: date, correctsEventId: id,
    beforeTicket: ticketState, afterTicket: ticketState, handoffId: id, deliveryId: id, tagId: id, tagName,
  }, [unique({ subjectType: 1, subjectId: 1, seq: 1 }), idx({ correlationId: 1, occurredAt: 1 })]),

  command_receipts: collection(['principalKey', 'actionScope', 'key', 'bodyHash', 'resultRef', 'expiresAt'], {
    principalKey: text, actionScope: text, key: text, bodyHash: text, resultRef: id, resultVersion: version, expiresAt: date,
  }, [unique({ principalKey: 1, actionScope: 1, key: 1 }), idx({ expiresAt: 1 }, { expireAfterSeconds: 0 })]),

  outbox: collection(['eventId', 'destinationKey', 'kind', 'status', 'attempts', 'nextAttemptAt'], {
    eventId: id, destinationKey: text, kind: text, status: choice('pending', 'leased', 'sent', 'retry', 'manual'),
    attempts: count, leaseUntil: date, leaseOwner: text, nextAttemptAt: date, externalReceipt: text,
  }, [unique({ eventId: 1, destinationKey: 1, kind: 1 }), idx({ status: 1, nextAttemptAt: 1 }), idx({ status: 1, leaseUntil: 1 })]),

  channel_checkpoints: collection(['channelId', 'partitionKey', 'cursor'], {
    channelId: id, partitionKey: text, cursor: text, lastSuccessAt: date, lag: count, lastError: text,
  }, [unique({ channelId: 1, partitionKey: 1 })]),
};

// Conditional fields are validated even when records are written outside Mongoose.
module.exports.feedback_settings.validator.$or = [
  { kind: { $ne: 'channel' } },
  { $and: [
    { $jsonSchema: { properties: { rules: object(
      ['name', 'normalizedName', 'enabled', 'memberIds', 'defaultOwnerId', 'changedBy'],
      { name: { ...text, maxLength: 32 }, normalizedName: text, enabled: bool,
        memberIds: { ...list(id), minItems: 1, uniqueItems: true }, defaultOwnerId: id, changedBy: staff }
    ) } } },
    { $expr: { $in: ['$rules.defaultOwnerId', { $cond: [{ $isArray: '$rules.memberIds' }, '$rules.memberIds', []] }] } },
  ] },
];
module.exports.channel_messages.validator.$jsonSchema.anyOf = [
  { required: ['rawText'] }, { required: ['attachmentIds'], properties: { attachmentIds: { minItems: 1 } } },
];
module.exports.feedback_tickets.validator.$or = [
  { currentStage: 'intake', status: { $in: ['received', 'triage', 'awaiting_info'] } },
  { currentStage: { $in: ['business', 'specialist', 'review'] }, status: { $in: ['triage', 'awaiting_info', 'tracking'] } },
  { currentStage: { $in: stagesByTier[2] }, status: 'tracking' },
  { currentStage: { $in: ['acceptance', 'follow_up'] }, status: 'verifying', deliveryId: { $exists: true } },
  { currentStage: 'closed', status: 'closed', deliveryId: { $exists: true } },
  { currentStage: 'archived', status: 'archived' },
  { currentStage: { $in: decisionStages }, status: 'terminated', termination: { $exists: true } },
];
module.exports.feedback_tickets.validator.$and = [
  { $or: [{ status: 'awaiting_info', pendingInfo: { $exists: true }, ownerId: { $exists: true } },
    { status: { $ne: 'awaiting_info' }, pendingInfo: { $exists: false } }] },
  { $or: [{ 'termination.duplicateOf': { $exists: false } }, { $expr: { $ne: ['$_id', '$termination.duplicateOf'] } }] },
  { $or: [{ status: 'terminated' }, { termination: { $exists: false } }] },
];
module.exports.workflow_events.validator.$or = [
  { subjectType: { $ne: 'ticket' } },
  { subjectType: 'ticket', action: 'ticket_created', afterTicket: { $exists: true } },
  { subjectType: 'ticket', action: { $ne: 'ticket_created' }, beforeTicket: { $exists: true }, afterTicket: { $exists: true } },
];
module.exports.workflow_events.validator.$and = [
  { $or: [
    { action: { $ne: 'terminate' } },
    { subjectType: 'ticket', 'beforeTicket.currentStage': { $in: decisionStages },
      'beforeTicket.status': { $in: ['received', 'triage', 'tracking', 'awaiting_info'] }, 'afterTicket.status': 'terminated',
      'actorSnapshot.personId': { $exists: true }, $expr: { $eq: ['$beforeTicket.currentStage', '$afterTicket.currentStage'] } },
  ] },
  { $or: [
    { action: { $nin: ['add_tag', 'remove_tag'] } },
    { subjectType: 'ticket', tagId: { $exists: true }, tagName: { $exists: true }, 'actorSnapshot.personId': { $exists: true } },
  ] },
  { $or: [
    { action: { $ne: 'set_urgency' } },
    { subjectType: 'ticket', 'actorSnapshot.personId': { $exists: true }, $expr: { $ne: ['$beforeTicket.urgency', '$afterTicket.urgency'] } },
  ] },
];
module.exports.ticket_messages.validator.$jsonSchema.anyOf = [
  { properties: { kind: choice('channel_contact', 'internal_note') }, required: ['body'] },
  {
    properties: { kind: choice('evidence') }, required: ['eventId', 'tier', 'stage'],
    anyOf: [
      { required: ['body'] },
      { required: ['attachmentIds'], properties: { attachmentIds: { minItems: 1 } } },
    ],
  },
];
// Technical consultation, assessment and acceptance can all be within tier 2.
module.exports.handoffs.validator.$or = [
  { direction: 'escalate', sourceTier: 1, targetTier: 2 },
  { direction: 'escalate', sourceTier: 2, targetTier: 3, approvalDecisionId: { $exists: true } },
  { direction: { $in: ['transfer', 'reassign'] }, $expr: { $eq: ['$sourceTier', '$targetTier'] } },
  { direction: { $in: ['return_result', 'return_evidence'] }, $expr: {
    $in: [{ $subtract: ['$sourceTier', '$targetTier'] }, [0, 1]]
  } },
];
module.exports.handoffs.validator.$and = ['source', 'target'].map((side) => ({
  $or: stagesByTier.map((stages, index) => ({ [side + 'Tier']: index + 1, [side + 'Stage']: { $in: stages } })),
}));
module.exports.handoffs.validator.$and.push({ $or: [
  { status: { $nin: ['accepted', 'completed'] } },
  { $and: [
    { $expr: { $eq: ['$assigneeId', '$acceptedBy.personId'] } },
    { $or: [{ requestedAssigneeId: { $exists: false } }, { $expr: { $eq: ['$requestedAssigneeId', '$assigneeId'] } }] },
  ] },
] });
module.exports.handoffs.validator.$jsonSchema.dependencies = {
  requestedAssigneeId: ['requestedAssigneeName'], requestedAssigneeName: ['requestedAssigneeId'],
};
module.exports.handoffs.validator.$jsonSchema.anyOf = [
  { properties: { status: choice('pending', 'rejected', 'reassigned') } },
  { properties: { status: choice('accepted') }, required: ['acceptedBy', 'assigneeId', 'acceptedAt'] },
  { properties: { status: choice('completed') }, required: ['acceptedBy', 'assigneeId', 'acceptedAt', 'completedAt', 'completedBy', 'conclusion'] },
];
module.exports.review_decisions.validator.$jsonSchema.oneOf = [
  { properties: { outcome: choice('approved') }, required: ['linkedTaskId', 'acceptanceCriteria', 'priority', 'approvedScope'] },
  { properties: { outcome: choice('needs_evidence') }, required: ['missingEvidence', 'targetDeptId'] },
  { properties: { outcome: choice('deferred') }, required: ['revisitAt'] },
  { properties: { outcome: choice('declined') } },
  { properties: { outcome: choice('business') }, required: ['targetDeptId'] },
];
module.exports.deliveries.validator.$jsonSchema.anyOf = [
  { properties: { status: choice('awaiting_return', 'ready_to_contact', 'awaiting_confirmation', 'archived', 'invalidated') } },
  { properties: { status: choice('rework') }, required: ['recordedBy', 'verificationNote'] },
  { properties: { status: choice('confirmed', 'failed') }, required: ['recordedBy', 'contactedAt', 'channelId', 'verificationNote'] },
  { properties: { status: choice('unreachable'), unreachableReason: choice('no_reply') },
    required: ['recordedBy', 'contactedAt', 'channelId', 'verificationNote', 'unreachableReason'] },
  { properties: { status: choice('unreachable'), unreachableReason: choice('no_contact_route') },
    required: ['recordedBy', 'channelId', 'verificationNote', 'unreachableReason'] },
];
module.exports.deliveries.validator.$and = [
  { $expr: { $lte: ['$returnStep', { $size: { $cond: [{ $isArray: '$forwardPathRefs' }, '$forwardPathRefs', []] } }] } },
  { $or: [
    { status: { $in: ['awaiting_return', 'rework'] }, returnStep: { $gt: 0 } },
    { status: { $in: ['ready_to_contact', 'awaiting_confirmation', 'confirmed', 'failed', 'unreachable'] }, returnStep: 0 },
    { status: { $in: ['archived', 'invalidated'] } },
  ] },
  { $or: [
    { resolutionCategory: 'version_fix', releaseId: { $exists: true }, releaseRevision: { $exists: true } },
    { resolutionCategory: { $ne: 'version_fix' } },
  ] },
];
