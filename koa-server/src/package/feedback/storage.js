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
  for (const k of ['channels', 'catalog', 'groups'])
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
async function list(query) {
  const { revision } = await read();
  const number = (s, d) =>
    Number.isSafeInteger(Number(s)) && Number(s) > 0 ? Number(s) : d;
  const page = Math.min(1000000, number(query.page, 1)),
    size = Math.min(100, number(query.size, 50));
  const filter = {};
  if (query.stage) filter.stage = String(query.stage);
  if (query.q) {
    const q = String(query.q).slice(0, 200);
    filter.$expr = {
      $or: ['title', 'id', 'product.name', 'product.type', 'product.kind', 'product.softwareVersion', 'product.model', 'product.firmware'].map((k) => ({
        $gte: [{ $indexOfCP: ['$' + k, { $literal: q }] }, 0],
      })),
    };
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
module.exports = { read, write, file, list };
