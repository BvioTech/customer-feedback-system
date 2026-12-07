const { isDeepStrictEqual } = require('node:util');
const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const { check, emptyWorkspace, execute } = require('./commands');

const { initialize } = require('./schema');
const journal = () => mongoose.connection.db.collection('feedback_commits');
const tickets = () =>
  mongoose.connection.db.collection('feedback_ticket_views');
const bucket = () =>
  new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'feedback_files',
  });
let ready,
  cache = emptyWorkspace();

function indexes() {
  if (!ready) ready = initialize(mongoose.connection.db,emptyWorkspace()).catch(error => {ready=null;throw error;});
  return ready;
}
function changes(before, after, operator) {
  const prior = new Map(before.tickets.map((t) => [t.id, t]));
  const changed = [];
  for (const t of after.tickets) {
    const old = prior.get(t.id);
    const { logs, materials = [], ...fields } = t;
    if (old && isDeepStrictEqual(old, t)) continue;
    const entries = logs.slice(old?.logs.length || 0);
    for (const e of entries) e.recordedBy = operator;
    changed.push({
      id: t.id,
      fields,
      entries,
      materials: materials.slice(old?.materials?.length || 0),
    });
  }
  return changed;
}
function replay(state, commit) {
  const map = new Map(state.tickets.map((t) => [t.id, t]));
  for (const c of commit.changes) {
    const t = map.get(c.id);
    map.set(c.id, {
      ...c.fields,
      logs: [...(t?.logs || []), ...c.entries],
      materials: [...(t?.materials || []), ...c.materials],
    });
  }
  return {
    ...state,
    ...commit.settings,
    revision: commit._id,
    tickets: [...map.values()].sort(
      (a, b) => Number(b.id.slice(3)) - Number(a.id.slice(3)),
    ),
  };
}
// The journal is authoritative. Rebuild a missing or interrupted projection on restart.
async function project(commit) {
  if (!commit.changes.length) return;
  await tickets().bulkWrite(
    commit.changes.map((c) => ({
      updateOne: {
        filter: { _id: c.id },
        upsert: true,
        update: [
          {
            $replaceWith: {
              $cond: [
                { $lt: [{ $ifNull: ['$revision', 0] }, commit._id] },
                { $literal: { ...c.fields, _id: c.id, revision: commit._id } },
                '$$ROOT',
              ],
            },
          },
        ],
      },
    })),
    { ordered: false },
  );
}
async function read() {
  await indexes();
  let state = cache;
  for await (const c of journal()
    .find({ _id: { $gt: state.revision } })
    .sort({ _id: 1 })) {
    await project(c);
    state = replay(state, c);
  }
  if (state.revision > cache.revision) cache = state;
  return cache;
}
async function write(kind, p, uploads, revision, requestId, user) {
  check(
    typeof requestId === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(requestId),
    '请求编号无效',
  );
  check(Number.isSafeInteger(revision) && revision >= 0, '缺少数据版本');
  check(uploads.length <= 40, '每次最多提交 40 份附件');
  const state = await read();
  const key = { principal: user.id, requestId };
  const fingerprint = createHash('sha256').update(JSON.stringify([kind, p]));
  for (const f of uploads) {
    fingerprint.update(
      JSON.stringify([f.originalFilename, f.size, f.mimetype]),
    );
    for await (const chunk of createReadStream(f.filepath))
      fingerprint.update(chunk);
  }
  const digest = fingerprint.digest('hex');
  const previous = await journal().findOne(key);
  if (previous) {
    check(previous.digest === digest, '请求编号已被其他操作使用', 409);
    return { state: await read(), id: previous.resultId };
  }
  check(
    revision === state.revision,
    '数据已被其他人更新，请核对最新内容后重新提交',
    409,
  );
  const next = structuredClone(state);
  const ids = uploads.map(() => new mongoose.Types.ObjectId());
  const files = uploads.map((f, i) => ({
    id: ids[i].toHexString(),
    name: String(f.originalFilename || '附件').slice(0, 255),
    type: f.mimetype || 'application/octet-stream',
    size: f.size,
  }));
  const resultId = execute(next, kind, p, files, user);
  const settings = {};
  for (const k of ['channels', 'catalog', 'groups', 'productDirectory', 'workflow'])
    if (!isDeepStrictEqual(state[k], next[k])) settings[k] = next[k];
  const commit = {
    _id: revision + 1,
    ...key,
    digest,
    kind,
    recordedBy: user.username,
    at: new Date(),
    resultId,
    settings,
    changes: changes(state, next, user.username),
    blobIds: files.map((f) => f.id),
  };
  const stored = [];
  const fs = bucket();
  try {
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
  } catch (error) {
    await Promise.all(stored.map((id) => fs.delete(id)));
    throw error;
  }
  try {
    await journal().insertOne(commit, { writeConcern: { w: 'majority' } });
  } catch (error) {
    // An ambiguous acknowledgement can still represent a committed command. Keep its files.
    const winner = await journal().findOne(key);
    if (
      !winner ||
      !winner.blobIds.some((id) => files.some((f) => f.id === id))
    ) {
      if (error.code === 11000 || winner)
        await Promise.all(stored.map((id) => fs.delete(id)));
    }
    if (winner && winner.digest === digest)
      return { state: await read(), id: winner.resultId };
    if (error.code === 11000)
      check(false, '其他人已先提交，请核对最新记录', 409);
    throw error;
  }
  return { state: await read(), id: resultId };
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
// The desk uses the same revision as workflow actions, including pending handoffs.
function deskPage(state, query, page, size) {
  const { inView, dueTime, views } = require('../../../../shared/feedback/queue.ts');
  const { productSummary } = require('../../../../shared/feedback/prototype.ts');
  const rank = { 高: 0, 中: 1, 低: 2 };
  const now = Date.now();
  const search = String(query.q || '').trim().toLowerCase();
  check(views.includes(query.view), '工单视图无效');
  const matching = state.tickets.filter((t) => {
    if ((query.end && !t.product?.targets?.some(e => e.id === query.end)) || !inView(t, query.view) || (query.kind && (t.product?.kind || '待判断') !== query.kind)
      || (query.urgency && t.urgency !== query.urgency)
      || (query.tag && !t.tags.some((tag) => tag.key === query.tag))
      || (query.priority && t.priority !== query.priority)) return false;
    const due = dueTime(t);
    if (query.time === '已超时' && (t.stage === '已结案' || due >= now)) return false;
    if (query.time === '临期' && (t.stage === '已结案' || due < now || due > now + state.workflow.warningMinutes * 60000)) return false;
    if (query.time === '两小时内到期' && (t.stage === '已结案' || due < now || due > now + 7200000)) return false;
    return !search || [t.id, t.title, productSummary(t.product), t.source, t.owner, t.team,
      t.awaitingInfo?.collector, t.target?.member, t.target?.team].join(' ').toLowerCase().includes(search);
  });
  matching.sort((a,b) => {
    const byId = Number(a.id.slice(3)) - Number(b.id.slice(3));
    if (query.sort === '按编号') return byId;
    const byDue = dueTime(a) - dueTime(b) || byId;
    return query.sort === '按优先级' ? rank[a.priority] - rank[b.priority] || byDue : byDue;
  });
  const total = matching.length;
  const current = Math.min(page, Math.max(1, Math.ceil(total / size)));
  return { items: matching.slice((current - 1) * size, current * size), total, page: current, revision: state.revision };
}
async function list(query) {
  const state = await read();
  const { revision } = state;
  const number = (s, d) =>
    Number.isSafeInteger(Number(s)) && Number(s) > 0 ? Number(s) : d;
  const page = Math.min(1000000, number(query.page, 1)),
    size = Math.min(100, number(query.size, 50));
  if (query.view) return deskPage(state, query, page, size);
  const filter = {};
  if (query.end) filter['product.targets.id'] = String(query.end);
  if (query.stage) filter.stage = String(query.stage);
  if (query.q) {
    const q = String(query.q).slice(0, 200);
    const scalarMatch = {
      $or: ['title', 'id', 'product.name', 'product.type', 'product.kind', 'product.softwareVersion', 'product.model', 'product.firmware'].map((k) => ({
        $gte: [{ $indexOfCP: ['$' + k, { $literal: q }] }, 0],
      })),
    };
    filter.$expr = { $or: [scalarMatch, { $anyElementTrue: [{ $map: {
      input: { $ifNull: ['$product.targets', []] }, as: 'env', in: {
        $or: ['id', 'system', 'softwareVersion', 'hardwareVersion'].map(k => ({
          $gte: [{ $indexOfCP: ['$$env.' + k, { $literal: q }] }, 0]
        }))
      }
    } }] }] };
  }
  const [items, total] = await Promise.all([
    tickets()
      .find(filter, { projection: { _id: 0 } })
      .sort({ deadline: 1, _id: 1 })
      .skip((page - 1) * size)
      .limit(size)
      .toArray(),
    tickets().countDocuments(filter),
  ]);
  return { items, total, revision };
}
async function workflowHistory(before) {
  await indexes();
  const filter = { kind: 'workflowPolicy' };
  if (before !== undefined) {
    const cursor = Number(before);
    check(Number.isSafeInteger(cursor) && cursor > 0, '历史版本无效');
    filter['settings.workflow.version'] = { $lt: cursor };
  }
  const records = await journal().find(filter, { projection: { 'settings.workflow': 1 } })
    .sort({ 'settings.workflow.version': -1 }).limit(11).toArray();
  return { items: records.slice(0, 10).map(r => r.settings.workflow), more: records.length > 10 };
}
module.exports = { read, write, file, list, workflowHistory };
