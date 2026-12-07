const { isDeepStrictEqual } = require('node:util');
const {
  productTypes,
  feedbackKinds,
  productEnds,
} = require('../../../../shared/feedback/prototype.ts');
const string = { bsonType: 'string' };
const array = { bsonType: 'array' };
const snapshot = {
  bsonType: 'object',
  required: ['id', 'title', 'stage', 'team', 'owner', 'contactOwner', 'priority', 'urgency'],
  properties: {
    id: string,
    title: string,
    stage: string,
    team: string,
    owner: string,
    contactOwner: string,
    product: {
      bsonType: 'object',
      required: ['type', 'kind', 'name', 'softwareVersion', 'model', 'firmware'],
      properties: {
        targets: {
          bsonType: 'array',
          maxItems: 3,
          items: {
            bsonType: 'object',
            required: ['id', 'system', 'softwareVersion', 'hardwareVersion'],
            properties: {
              id: { enum: productEnds.map((p) => p.id) },
              system: string,
              softwareVersion: string,
              hardwareVersion: string,
            },
          },
        },
        type: { enum: [...productTypes] },
        kind: { enum: [...feedbackKinds] },
        name: string,
        softwareVersion: string,
        model: string,
        firmware: string,
      },
    },
    priority: { enum: ['高', '中', '低'] },
    urgency: { enum: ['unassessed', 'routine', 'urgent', 'critical'] },
  },
};
const schemas = {
  feedback_commits: {
    bsonType: 'object',
    required: ['_id', 'principal', 'requestId', 'kind', 'at', 'settings', 'changes', 'blobIds'],
    properties: {
      _id: { bsonType: ['int', 'long'], minimum: 1 },
      principal: string,
      requestId: string,
      kind: string,
      at: { bsonType: 'date' },
      settings: { bsonType: 'object' },
      blobIds: { bsonType: 'array', items: string },
      changes: {
        bsonType: 'array',
        items: {
          bsonType: 'object',
          required: ['id', 'entries', 'materials'],
          oneOf: [{ required: ['fields'] }, { required: ['patch'] }],
          properties: {
            id: string,
            fields: snapshot,
            patch: { bsonType: 'object' },
            unset: array,
            entries: array,
            materials: array,
          },
        },
      },
    },
  },
  feedback_ticket_views: { ...snapshot, required: [...snapshot.required, 'revision'] },
};
async function initialize(db, defaults) {
  for (const [name, schema] of Object.entries(schemas)) {
    const validator = { $jsonSchema: schema };
    const prior = await db.listCollections({ name }).next();
    if (!prior) {
      try {
        await db.createCollection(name, { validator });
      } catch (e) {
        if (e.code !== 48) throw e;
      }
    } else if (!isDeepStrictEqual(prior.options?.validator, validator)) {
      await db.command({ collMod: name, validator });
    }
  }
  const journal = db.collection('feedback_commits');
  await Promise.all([
    db
      .collection('feedback_ticket_views')
      .createIndexes([
        { key: { stage: 1, deadline: 1 } },
        { key: { owner: 1, stage: 1 } },
        { key: { effectiveDue: 1, number: 1 } },
        { key: { priorityRank: 1, effectiveDue: 1, number: 1 } },
        { key: { number: 1 } },
      ]),
    journal.createIndexes([
      { key: { principal: 1, requestId: 1 }, unique: true },
      { key: { blobIds: 1 }, sparse: true },
      { key: { 'changes.id': 1, _id: 1 } },
      { key: { retiredBlobIds: 1 }, sparse: true },
      {
        key: { 'settings.workflow.version': -1 },
        name: 'workflow_versions',
        unique: true,
        partialFilterExpression: { kind: 'workflowPolicy' },
      },
    ]),
  ]);
  await journal.updateOne(
    { _id: 1 },
    {
      $setOnInsert: {
        principal: 'system',
        requestId: 'initialize-workspace',
        kind: 'initialize',
        at: new Date(),
        settings: {
          workflow: defaults.workflow,
          productDirectory: defaults.productDirectory,
          channels: defaults.channels,
          catalog: defaults.catalog,
          groups: [],
        },
        changes: [],
        blobIds: [],
      },
    },
    { upsert: true },
  );
}
module.exports = { initialize };
