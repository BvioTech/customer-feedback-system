const { isDeepStrictEqual } = require('node:util');
const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const { check, emptyWorkspace, execute } = require('./commands');

const roster = require('./roster');
const { initialize } = require('./schema');
const journal = () => mongoose.connection.db.collection('feedback_commits');
const tickets = () => mongoose.connection.db.collection('feedback_ticket_views');
const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'feedback_files',
  });
let ready,
  cache = emptyWorkspace();

function indexes() {
  if (!ready)
    ready = initialize(mongoose.connection.db, emptyWorkspace()).catch((error) => {
      ready = null;
      throw error;
    });
  return ready;
}
// Old journal entries carry complete field snapshots. New updates carry only modified
// fields and appended records; in particular, grouping never duplicates ticket bodies.
function ticketChange(old, ticket, user, personIds) {
  const { logs, materials = [], revision, ...fields } = ticket;
  fields.ownerStaffId = personIds.get(ticket.owner) || null;
  fields.contactStaffId = personIds.get(ticket.contactOwner) || null;
  if (ticket.target)
    fields.target = {
      ...ticket.target,
      memberStaffId: personIds.get(ticket.target.member) || null,
    };
  if (ticket.awaitingInfo)
    fields.awaitingInfo = {
      ...ticket.awaitingInfo,
      collectorStaffId: personIds.get(ticket.awaitingInfo.collector) || null,
    };
  const entries = logs.slice(old?.logs.length || 0);
  const addedMaterials = materials.slice(old?.materials?.length || 0);
  for (const event of entries) {
    event.recordedBy = user.username;
    event.recordedById = user.id;
    event.actorStaffId =
      personIds.get(event.actor.split(' · ')[0]) || personIds.get(user.staffName) || null;
    if (event.flow)
      for (const node of [event.flow.from, event.flow.to])
        node.ownerStaffId = personIds.get(node.owner) || null;
  }
  const change = { id: ticket.id, entries, materials: addedMaterials };
  if (!old) return { ...change, fields };
  const patch = Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => !isDeepStrictEqual(value, old[key])),
  );
  const unset = Object.keys(old).filter(
    (k) => !['logs', 'materials', 'revision'].includes(k) && !Object.hasOwn(fields, k),
  );
  if (!entries.length && !addedMaterials.length && !Object.keys(patch).length && !unset.length)
    return null;
  return { ...change, patch, unset };
}
// Journal patches are relative to their historical fields. Keep that baseline when
// projecting an old open ticket or writing its first change under the new workflow.
const legacyBaseline = new WeakMap();
function restored(old, change, revision) {
  old = legacyBaseline.get(old) || old;
  const fields = change.fields || { ...old, ...change.patch };
  for (const key of change.unset || []) delete fields[key];
  const ticket = {
    ...fields,
    revision,
    logs: [...(old?.logs || []), ...change.entries],
    materials: [...(old?.materials || []), ...change.materials],
  };
  if (ticket.stage === '已结案') return ticket;
  let engineering = ['研发修改', '测试复验', '待发布', '待确认发布结果'].includes(ticket.stage);
  if (ticket.stage === '结果回传' || ticket.stage === '渠道回访') {
    const disposition = ticket.logs.findLast(e =>
      ['登记发布', '交付已验证修复', '转业务处置', '登记处理办法'].includes(e.action));
    engineering = disposition ? ['登记发布', '交付已验证修复'].includes(disposition.action) : !!ticket.release;
  }
  const stage = engineering ? '研发修改' : '待评估';
  const team = engineering ? '研发组' : '产品评估组';
  if (ticket.stage !== stage || ticket.team !== team || ticket.target || ticket.awaitingInfo) {
    const normalized = { ...ticket, stage, team };
    if (ticket.team !== team) {
      normalized.owner = team + '值班';
      normalized.ownerStaffId = null;
    }
    delete normalized.target;
    delete normalized.awaitingInfo;
    legacyBaseline.set(normalized, ticket);
    return normalized;
  }
  return ticket;
}
const settingsClock = Symbol('settingsClock');
function replay(state, commit) {
  const map = new Map(state.tickets.map((t) => [t.id, t]));
  const changed = commit.changes.map((c) => {
    const t = restored(map.get(c.id), c, commit._id);
    map.set(t.id, t);
    return t;
  });
  const next = { ...state, ...commit.settings, revision: commit._id };
  if (commit.settings.workflow && next.workflow.hours.待确认发布结果 === undefined) {
    next.workflow = { ...next.workflow, hours: { ...next.workflow.hours, 待确认发布结果: next.workflow.hours.结果回传 } };
  }
  const versions = { ...state[settingsClock] };
  for (const k of Object.keys(commit.settings)) versions[k] = commit._id;
  if (commit.groupUpsert) versions.groups = commit._id;
  next[settingsClock] = versions;
  if (commit.groupUpsert)
    next.groups = [
      ...state.groups.filter((g) => g.id !== commit.groupUpsert.id),
      commit.groupUpsert,
    ];
  if (changed.length)
    next.tickets = [...map.values()].sort((a, b) => Number(b.id.slice(3)) - Number(a.id.slice(3)));
  return { next, changed };
}
const { dueTime } = require('../../../../shared/feedback/queue.ts');
const { productSummary } = require('../../../../shared/feedback/prototype.ts');
function projectRow(t) {
  const { logs, materials = [], quote, context, ...fields } = t;
  // Queue screens need the latest outcome per action and the release journal. Full
  // evidence and decision histories are fetched by ticket ID when opened.
  const latest = new Map(logs.map((entry, index) => [entry.action, index]));
  const events = logs
    .filter(
      (entry, index) =>
        !index ||
        entry.release ||
        entry.action === '登记发布' ||
        latest.get(entry.action) === index,
    )
    .map((e) => ({
      action: e.action,
      at: e.at,
      actor: e.actor,
      detail: e.detail.slice(0, 180),
      tier: e.tier,
      release: e.release,
      ...(e.flow && {
        flow: { from: e.flow.from, to: e.flow.to, reason: e.flow.reason.slice(0, 180) },
      }),
    }));
  const text = [
    t.id,
    t.title,
    quote,
    ...Object.values(context || {}),
    ...logs.flatMap((entry) => [entry.action, entry.actor, entry.detail, entry.flow?.reason]),
    ...materials.flatMap((m) => [m.description, ...(m.files || []).map((f) => f.name)]),
    t.source,
    t.task?.id,
    t.owner,
    t.team,
    t.awaitingInfo?.collector,
    t.target?.member,
    t.target?.team,
    productSummary(t.product),
    t.product?.type,
    t.product?.name,
    t.product?.kind,
    t.product?.model,
    t.product?.firmware,
    t.product?.softwareVersion,
    ...(t.product?.targets || []).flatMap((e) => [
      e.id,
      e.system,
      e.softwareVersion,
      e.hardwareVersion,
    ]),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return {
    ...fields,
    quote: (quote || '').slice(0, 160),
    summary: true,
    attachmentCount: materials.reduce((n, m) => n + m.files.length, 0),
    logs: events,
    _id: t.id,
    number: Number(t.id.slice(3)),
    effectiveDue: dueTime(t),
    priorityRank: { 高: 0, 中: 1, 低: 2 }[t.priority],
    searchText: text,
    ...(context && {
      context: Object.fromEntries(Object.entries(context).map(([k, v]) => [k, v.slice(0, 160)])),
    }),
  };
}
async function project(changed) {
  if (!changed.length) return;
  const rows = changed.map(projectRow);
  const collection = tickets();
  // Create missing rows first. An equal revision can refresh a legacy projection,
  // but a slower replay must never overwrite a newer revision.
  await collection.bulkWrite(rows.map(row => ({
    updateOne: { filter: { _id: row._id }, update: { $setOnInsert: row }, upsert: true },
  })), { ordered: false });
  await collection.bulkWrite(rows.map(row => ({
    replaceOne: { filter: { _id: row._id, revision: { $lte: row.revision } }, replacement: row },
  })), { ordered: false });
}
async function read() {
  await indexes();
  let state = cache;
  for await (const commit of journal()
    .find({ _id: { $gt: state.revision } })
    .sort({ _id: 1 })) {
    const { next, changed } = replay(state, commit);
    await project(changed);
    state = next;
  }
  if (state.revision > cache.revision) cache = state;
  if (!Array.isArray(cache.staff) || !cache.staff.length) cache.staff = roster.seed();
  return cache;
}
const settingsFor = {
  feishuSource: ['feishuSources'],
  staff: ['staff'],
  staffRemove: ['staff'],
  channel: ['channels'],
  catalog: ['catalog'],
  importSettings: ['channels', 'catalog'],
  productOptions: ['productDirectory'],
  workflowPolicy: ['workflow'],
  notifySettings: ['notify'],
};
function prepare(state, kind, p, files, user, revision) {
  const touched = new Set([p.id, p.originalId]);
  if (kind === 'group') {
    for (const id of Array.isArray(p.ids) ? p.ids : []) touched.add(id);
  }
  if (kind === 'staffRemove') {
    const person = roster.rosterOf(state).find((s) => s.id === String(p.id || ''));
    if (person)
      for (const t of state.tickets)
        if (
          t.owner === person.name ||
          t.contactOwner === person.name ||
          t.target?.member === person.name ||
          t.awaitingInfo?.collector === person.name
        )
          touched.add(t.id);
  }
  const originals = new Map();
  const next = {
    ...state,
    tickets: state.tickets.map((t) => {
      if (!touched.has(t.id)) return t;
      check(t.revision <= revision, '工单已更新，请核对最新记录', 409);
      originals.set(t.id, legacyBaseline.get(t) || t);
      return structuredClone(t);
    }),
  };
  for (const key of settingsFor[kind] || []) next[key] = structuredClone(state[key]);
  if (kind === 'group')
    next.groups = state.groups.map((g) => (g.id === p.target ? structuredClone(g) : g));
  const resultId = execute(next, kind, p, files, user);
  if (kind === 'create' || kind === 'importedTicket') touched.add(resultId);
  const changes = next.tickets
    .filter((t) => touched.has(t.id))
    .map((t) => ticketChange(originals.get(t.id), t, user, roster.ids(state)))
    .filter(Boolean);
  const settings = {};
  for (const key of settingsFor[kind] || [])
    if (!isDeepStrictEqual(state[key], next[key])) settings[key] = next[key];
  const groupUpsert =
    kind === 'group' && next.groups.find((g) => g.id === (p.target || next.groups.at(-1).id));
  return { resultId, settings, changes, ...(groupUpsert && { groupUpsert }) };
}
async function write(kind, p, uploads, revision, requestId, user) {
  check(typeof requestId === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(requestId), '请求编号无效');
  check(Number.isSafeInteger(revision) && revision >= 0, '缺少数据版本');
  check(uploads.length <= 40, '每次最多提交 40 份附件');
  const key = { principal: user.id, requestId };
  const hash = createHash('sha256').update(JSON.stringify([kind, p]));
  for (const f of uploads) {
    hash.update(JSON.stringify([f.originalFilename, f.size, f.mimetype]));
    for await (const chunk of createReadStream(f.filepath)) hash.update(chunk);
  }
  const digest = hash.digest('hex');
  const ids = uploads.map(() => new mongoose.Types.ObjectId());
  const files = uploads.map((f, i) => ({
    id: ids[i].toHexString(),
    name: String(f.originalFilename || '附件').slice(0, 255),
    type: f.mimetype || 'application/octet-stream',
    size: f.size,
  }));
  const blobIds = files.map((f) => f.id);
  const fs = bucket(),
    stored = [];
  let ambiguous = false;
  try {
    for (;;) {
      const state = await read();
      const previous = await journal().findOne(key);
      if (previous) {
        check(previous.digest === digest, '请求编号已被其他操作使用', 409);
        return { state: await read(), id: previous.resultId };
      }
      check(revision <= state.revision, '工作区版本无效', 409);
      const scope = settingsFor[kind] || [];
      if (revision < state.revision && scope.length && kind !== 'workflowPolicy') {
        const conflict = scope.some((key) => (state[settingsClock]?.[key] || 0) > revision);
        check(!conflict, '配置已更新，请核对后重新提交', 409);
      }
      const payload = prepare(state, kind, p, files, user, revision);
      if (blobIds.length) {
        check(
          !(await journal().findOne(
            { retiredBlobIds: { $in: blobIds } },
            { projection: { _id: 1 } },
          )),
          '上传已过期，请重试',
          409,
        );
        if (!stored.length) {
          for (const [i, f] of uploads.entries()) {
            const stream = fs.openUploadStreamWithId(ids[i], files[i].name);
            try {
              await pipeline(createReadStream(f.filepath), stream);
            } catch (error) {
              await stream.abort().catch(() => {});
              throw error;
            }
            stored.push(ids[i]);
          }
        }
      }
      const commit = {
        _id: state.revision + 1,
        ...key,
        kind,
        digest,
        at: new Date(),
        recordedBy: user.username,
        blobIds,
        ...payload,
      };
      try {
        await journal().insertOne(commit, { writeConcern: { w: 'majority' } });
        ambiguous = true; // projection/read failures must never remove committed attachments
        const next = await read();
        try {
          await require('./feishu-sync').enqueue(payload.resultId, next);
          await require('./notify').afterCommit(next, payload.resultId);
        } catch (error) {
          require('../../../util/log').error('Feedback writeback enqueue: ' + error.message);
        }
        return { state: next, id: payload.resultId };
      } catch (error) {
        if (error.code === 11000 && !ambiguous) continue; // revalidate on the winning revision
        ambiguous = true;
        throw error;
      }
    }
  } finally {
    if (!ambiguous) await Promise.all(stored.map((id) => fs.delete(id)));
  }
}
async function file(id) {
  check(
    /^[a-f0-9]{24}$/.test(id) &&
      (await journal().findOne({ blobIds: id }, { projection: { _id: 1 } })),
    '附件不存在',
    404,
  );
  const oid = new mongoose.Types.ObjectId(id);
  const fs = bucket();
  const item = await fs.find({ _id: oid }).next();
  check(item, '附件不存在', 404);
  return { item, stream: fs.openDownloadStream(oid) };
}
const projection = { _id: 0, number: 0, priorityRank: 0, effectiveDue: 0, searchText: 0 };
async function workspace(state, since) {
  const start = Number(since);
  const all = !Number.isSafeInteger(start) || start < 0 || start > state.revision;
  const settings = { revision: state.revision };
  for (const key of ['workflow', 'groups', 'channels', 'catalog', 'productDirectory', 'feishuSources', 'notify', 'staff']) {
    if (all || (state[settingsClock]?.[key] || 0) > start) {
      settings[key] = key === 'feishuSources' ? require('./feishu-client').sourceCatalog(state[key]) : state[key];
    }
  }
  // Use this exact journal revision even if a concurrent request projects newer rows.
  const items = state.tickets
    .filter((t) => all || t.revision > start)
    .map((t) => {
      const row = projectRow(t);
      for (const key of Object.keys(projection)) delete row[key];
      return row;
    });
  return { ...settings, tickets: items, partial: !all };
}
async function list(query) {
  const state = await read();
  const { views, workflowBuckets } = require('../../../../shared/feedback/queue.ts');
  const queue = query.queue;
  check(!queue || Object.hasOwn(workflowBuckets, queue), '工单队列无效');
  const buckets = queue ? workflowBuckets[queue] : query.tabCounts === '1' ? views : [];
  const bucket = queue ? query.bucket || buckets[0] : buckets.length ? query.view || views[0] : undefined;
  check(!bucket || buckets.includes(bucket), '队列状态无效');
  check(!query.view || views.includes(query.view), '工单视图无效');
  const filter = {};
  const stages = {
    待分流: ['一线初筛', '业务分流', '专项核实'],
    待接单: ['待接单'],
    待产品评审: ['待评估'],
    研发处理中: ['研发修改'],
    待评估: ['待评估'],
    待确认发布结果: ['待确认发布结果'],
    待回访: ['渠道回访'],
    已关闭: ['已结案'],
  };
  if (!buckets.length && stages[query.view]) {
    filter.stage = { $in: stages[query.view] };
    filter.awaitingInfo = null;
  }
  if (query.view === '待补充') filter.awaitingInfo = { $ne: null };
  const conditions = [filter];
  if (queue === 'work') {
    const person = String(query.person || '');
    const member = roster.rosterOf(state).find(s => s.name === person);
    const owners = [{ owner: person }];
    if (member) owners.push({ team: member.team, owner: member.team + '值班' });
    conditions.push({ stage: { $ne: '已结案' }, $or: owners });
  }
  if (query.stage) conditions.push({ stage: String(query.stage) });
  if (query.end) filter['product.targets.id'] = String(query.end);
  if (query.kind)
    filter['product.kind'] =
      query.kind === '待判断' ? { $in: ['待判断', null] } : String(query.kind);
  if (query.tag) filter['tags.key'] = String(query.tag);
  for (const k of ['priority', 'urgency', 'source', 'owner']) if (query[k]) filter[k] = String(query[k]);
  if (query.q)
    filter.$expr = {
      $gte: [
        {
          $indexOfCP: [
            '$searchText',
            { $literal: String(query.q).trim().slice(0, 200).toLowerCase() },
          ],
        },
        0,
      ],
    };
  const now = Date.now();
  if (['已超时', '临期', '两小时内到期'].includes(query.time)) {
    conditions.push({ stage: { $ne: '已结案' } });
    filter.effectiveDue =
      query.time === '已超时'
        ? { $lt: now }
        : {
            $gte: now,
            $lte: now + 60000 * (query.time === '临期' ? state.workflow.warningMinutes : 120),
          };
  }
  const where = conditions.length === 1 ? filter : { $and: conditions };
  const sortOptions = {
    按编号: { number: 1 },
    最新登记: { number: -1 },
    按优先级: { priorityRank: 1, effectiveDue: 1, number: 1 },
  };
  const sort = Object.hasOwn(sortOptions, query.sort) ? sortOptions[query.sort] : { effectiveDue: 1, number: 1 };
  const bucketMatch = {
    全部工单: {}, 已登记: {}, 待办理: {},
    待产品评审: { stage: '待评估' },
    处理中: { stage: '研发修改' },
    研发处理中: { stage: '研发修改' },
    已关闭: { stage: '已结案' },
    已交研发: { task: { $ne: null } },
    不进入研发: { 'resolution.category': '评审不通过' },
    已完成: { stage: '已结案', task: { $ne: null }, 'resolution.stoppedAt': null },
  };
  const inBucket = name => name && Object.keys(bucketMatch[name]).length
    ? { $and: [where, bucketMatch[name]] }
    : where;
  const collection = tickets();
  const selected = inBucket(bucket);
  const positive = (v, d) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
  const size = Math.min(100, positive(query.size, 50));
  let page = Math.min(1000000, positive(query.page, 1));
  for (;;) {
    const counts = Object.fromEntries(await Promise.all(buckets.map(async name =>
      [name, await collection.countDocuments(inBucket(name))],
    )));
    const total = bucket ? counts[bucket] : await collection.countDocuments(selected);
    page = Math.min(page, Math.max(1, Math.ceil(total / size)));
    const items = await collection.find(selected, { projection: { ...projection, logs: { $slice: -1 } } })
      .sort(sort).skip((page - 1) * size).limit(size).toArray();
    if (items.length || page === 1) {
      return { items, total, page, revision: state.revision, ...(buckets.length > 0 && { counts }) };
    }
    // A concurrent handoff emptied this page after the count.
    page--;
  }
}
// Scan by file ID so a prefix of referenced files cannot hide older orphans.
// The chunk index starts with files_id; advancing past the last ID also skips
// the rest of a large file's chunks. Only IDs cross the database connection.
async function collectOrphans(collection, key, cutoff, candidates) {
  const limit = 200;
  let after;
  while (candidates.size < limit) {
    const range = { $lt: cutoff };
    if (after) range.$gt = after;
    const rows = await collection.find({ [key]: range }, { projection: { _id: 0, [key]: 1 } })
      .sort({ [key]: 1 }).limit(limit).toArray();
    if (!rows.length) break;
    const ids = new Map(rows.map(row => [row[key].toHexString(), row[key]]));
    const refs = await journal().distinct('blobIds', { blobIds: { $in: [...ids.keys()] } });
    for (const ref of refs) ids.delete(ref);
    for (const [hex, id] of ids) {
      candidates.set(hex, id);
      if (candidates.size === limit) break;
    }
    if (rows.length < limit) break;
    after = rows.at(-1)[key];
  }
}
// The journal revision fences cleanup against an upload committing in another
// process. Either its reference wins, or that attempt must restart with new IDs.
async function reapAttachments(now = Date.now()) {
  const db = mongoose.connection.db;
  const cutoff = mongoose.Types.ObjectId.createFromTime(Math.floor((now - 24 * 3600000) / 1000));
  const chunks = db.collection('feedback_files.chunks'),
    files = db.collection('feedback_files.files');
  const candidates = new Map();
  await collectOrphans(files, '_id', cutoff, candidates);
  await collectOrphans(chunks, 'files_id', cutoff, candidates);
  if (!candidates.size) return 0;
  const ids = [...candidates.keys()];
  for (;;) {
    const state = await read();
    const refs = await journal().distinct('blobIds', { blobIds: { $in: ids } });
    const unused = ids.filter(id => !refs.includes(id));
    if (!unused.length) return 0;
    const marked = await journal().distinct('retiredBlobIds', { retiredBlobIds: { $in: ids } });
    const retiredBlobIds = unused.filter(id => !marked.includes(id));
    if (retiredBlobIds.length) {
      try {
        await journal().insertOne(
          {
            _id: state.revision + 1,
            kind: 'retireAttachments',
            at: new Date(),
            principal: 'system',
            requestId: require('node:crypto').randomUUID(),
            retiredBlobIds,
            settings: {},
            changes: [],
            blobIds: [],
          },
          { writeConcern: { w: 'majority' } },
        );
      } catch (error) {
        if (error.code === 11000) continue;
        throw error;
      }
    }
    const objects = unused.map(id => candidates.get(id));
    await files.deleteMany({ _id: { $in: objects } });
    await chunks.deleteMany({ files_id: { $in: objects } });
    return objects.length;
  }
}
async function workflowHistory(before) {
  await indexes();
  const filter = { kind: 'workflowPolicy' };
  if (before !== undefined) {
    const cursor = Number(before);
    check(Number.isSafeInteger(cursor) && cursor > 0, '历史版本无效');
    filter['settings.workflow.version'] = { $lt: cursor };
  }
  const records = await journal()
    .find(filter, { projection: { 'settings.workflow': 1 } })
    .sort({ 'settings.workflow.version': -1 })
    .limit(11)
    .toArray();
  return { items: records.slice(0, 10).map((r) => r.settings.workflow), more: records.length > 10 };
}
async function reindex() {
  await indexes();
  let state = emptyWorkspace();
  for await (const commit of journal().find({}).sort({ _id: 1 })) {
    state = replay(state, commit).next;
  }
  await tickets().deleteMany({
    _id: { $nin: state.tickets.map((t) => t.id) },
  });
  await project(state.tickets);
  cache = state;
  return { tickets: state.tickets.length, revision: state.revision };
}
module.exports = { read, write, file, list, workspace, workflowHistory, reapAttachments, reindex };
