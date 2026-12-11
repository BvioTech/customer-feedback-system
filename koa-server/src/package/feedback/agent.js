const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const vm = require('node:vm');
const mongoose = require('mongoose');

const SENSITIVE = /^(password|passwd|pwd|token|tokens|secret|salt|hash|apikey|api_key|credential|credentials)$/i;
const sessions = () => mongoose.connection.db.collection('feedback_agent_sessions');
const oid = (id) => {
  try {
    return new mongoose.Types.ObjectId(String(id));
  } catch {
    return null;
  }
};

async function listSessions(userId) {
  const rows = await sessions()
    .find({ userId: String(userId) }, { projection: { messages: 0 } })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray();
  return rows.map((row) => ({
    id: String(row._id),
    title: row.title || '新对话',
    count: row.count || 0,
    updatedAt: row.updatedAt,
  }));
}
async function createSession(userId, title) {
  const now = new Date();
  const res = await sessions().insertOne({
    userId: String(userId),
    title: String(title || '').slice(0, 60) || '新对话',
    messages: [],
    count: 0,
    createdAt: now,
    updatedAt: now,
  });
  return { id: String(res.insertedId), title: title || '新对话', messages: [] };
}
async function getSession(userId, id) {
  const _id = oid(id);
  if (!_id) return null;
  const row = await sessions().findOne({ _id, userId: String(userId) });
  if (!row) return null;
  return { id: String(row._id), title: row.title, messages: row.messages || [], updatedAt: row.updatedAt };
}
async function saveTurn(userId, id, question, answer) {
  const _id = oid(id);
  if (!_id) return null;
  const now = new Date();
  const user = { role: 'user', text: String(question).slice(0, 4000), at: now.toISOString() };
  const assistant = { role: 'assistant', text: String(answer || '').slice(0, 20000), at: now.toISOString() };
  await sessions().updateOne(
    { _id, userId: String(userId) },
    {
      $push: { messages: { $each: [user, assistant] } },
      $inc: { count: 2 },
      $set: { updatedAt: now },
    },
  );
  const row = await sessions().findOne({ _id, userId: String(userId) }, { projection: { title: 1, messages: 1 } });
  if (row && (!row.title || row.title === '新对话')) {
    await sessions().updateOne({ _id }, { $set: { title: String(question).slice(0, 24) } });
  }
  return true;
}
async function removeSession(userId, id) {
  const _id = oid(id);
  if (!_id) return false;
  const res = await sessions().deleteOne({ _id, userId: String(userId) });
  return res.deletedCount > 0;
}

// 库里存着账号哈希和各类令牌，查询结果统一剔除，避免进入模型上下文。
function scrub(value, depth = 0) {
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 500).map((item) => scrub(item, depth + 1));
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE.test(key)) continue;
    out[key] = scrub(item, depth + 1);
  }
  return out;
}

function assertReadOnly(pipeline) {
  const text = JSON.stringify(pipeline || {});
  if (/\$(out|merge|function|where|accumulator)\b/.test(text)) {
    throw new Error('只读环境：不支持 $out / $merge / $function / $where / $accumulator');
  }
}

function collection(name) {
  const db = mongoose.connection.db;
  if (!db) throw new Error('数据库尚未连接');
  const safe = String(name || '').trim();
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(safe)) throw new Error('集合名不合法：' + name);
  return db.collection(safe);
}

function normalize(options = {}) {
  const out = {};
  if (options.limit) out.limit = Number(options.limit);
  if (options.skip) out.skip = Number(options.skip);
  if (options.projection) out.projection = options.projection;
  if (options.sort) out.sort = options.sort;
  return out;
}

function createDb() {
  return {
    async collections() {
      const list = await mongoose.connection.db.listCollections().toArray();
      const rows = [];
      for (const item of list) {
        const count = await mongoose.connection.db
          .collection(item.name)
          .estimatedDocumentCount()
          .catch(() => null);
        rows.push({ name: item.name, count });
      }
      return rows.sort((a, b) => a.name.localeCompare(b.name));
    },
    async find(name, filter = {}, options = {}) {
      assertReadOnly(filter);
      const items = await collection(name).find(filter || {}, normalize(options)).toArray();
      return scrub(items);
    },
    async findOne(name, filter = {}, options = {}) {
      assertReadOnly(filter);
      const doc = await collection(name).findOne(filter || {}, normalize({ ...options, limit: 1 }));
      return scrub(doc);
    },
    async count(name, filter = {}) {
      assertReadOnly(filter);
      return collection(name).countDocuments(filter || {});
    },
    async aggregate(name, pipeline = []) {
      assertReadOnly(pipeline);
      if (!Array.isArray(pipeline)) throw new Error('aggregate 的第二个参数必须是数组');
      const items = await collection(name).aggregate(pipeline).toArray();
      return scrub(items);
    },
    async sample(name, n = 3) {
      const items = await collection(name)
        .aggregate([{ $sample: { size: Math.min(Number(n) || 3, 20) } }])
        .toArray();
      return scrub(items);
    },
  };
}

const HELPER = `
const db = hostDb;
const q = async (name, filter, options) => db.find(name, filter, options);
const one = async (name, filter) => db.findOne(name, filter);
const count = async (name, filter) => db.count(name, filter);
const agg = async (name, pipeline) => db.aggregate(name, pipeline);
const cols = () => db.collections();
`;

function run(code) {
  return new Promise((resolve) => {
    const sandbox = {
      hostDb: createDb(),
      JSON,
      Math,
      Date,
      Number,
      String,
      Boolean,
      Array,
      Object,
      RegExp,
      Set,
      Map,
      Promise,
      isNaN,
      parseInt,
      parseFloat,
      encodeURIComponent,
      decodeURIComponent,
    };
    vm.createContext(sandbox);
    let returned;
    try {
      returned = vm.runInContext('(async function(){\n' + HELPER + '\n' + code + '\n})()', sandbox);
    } catch (error) {
      return resolve({ error: String(error.message || error) });
    }
    Promise.resolve(returned)
      .then((value) => {
        let text;
        try {
          text = JSON.stringify(value);
        } catch {
          return resolve({ error: '结果无法序列化，请返回数字、字符串、数组或普通对象' });
        }
        if (text === undefined) return resolve({ result: null });
        resolve({ result: JSON.parse(text) });
      })
      .catch((error) => {
        resolve({ error: String((error && error.message) || error) });
      });
  });
}

function createTools() {
  const tool = defineTool({
    name: 'run_db_js',
    version: '2',
    effect: 'read',
    replay: 'safe',
    description: [
      '在只读 JavaScript 环境里查询整个数据库，返回可序列化结果。',
      '可用：db.collections() 列出集合与文档数；db.find(name, filter, {limit,sort,skip,projection})；db.findOne(name, filter)；db.count(name, filter)；db.aggregate(name, pipeline)；db.sample(name, n)。',
      '简写：cols()、q(name,filter)、one(name,filter)、count(name,filter)、agg(name,pipeline)。',
      '支持 await，没有条数、时长或结果长度限制，只受数据库与模型本身影响。',
      '只读：不支持 $out/$merge/$function/$where/$accumulator，也无法写入。',
      '代码是一个 async 函数体，用 return 返回结果。',
    ].join(''),
    input: jsonSchema({
      type: 'object',
      additionalProperties: false,
      required: ['code'],
      properties: { code: { type: 'string', minLength: 1, maxLength: 200000 } },
    }),
    async execute({ code }) {
      const payload = await run(code);
      const status = payload.error ? 'failed' : 'succeeded';
      return {
        kind: 'result',
        result: { status, content: [{ type: 'text', text: JSON.stringify(payload) }] },
      };
    },
  });
  return [tool];
}

const INSTRUCTIONS = [
  '你是公司客户反馈工作台的数据分析助手，只读不写。',
  '只有一个工具 run_db_js：在里面写 JavaScript，直接查 MongoDB（只读）。',
  '不知道表结构时，先 db.collections() 看集合和文档数，再 db.sample(集合名) 看几条样本，然后写查询。',
  '回答一律用中文，先给结论，再给关键数字；引用工单时带编号（例如 FB-146）。',
  '所有数字必须来自查询结果，不要凭印象编造；数据不足时直接说明缺什么。',
  '不要展示代码和内部字段名，面向业务人员用词；表格只在确实更好读时使用。',
].join('\n');

async function ask({ question, history = [], userId, model }) {
  const text = String(question || '').trim();
  if (!text) throw Object.assign(new Error('请先输入问题'), { status: 400 });
  const turns = (Array.isArray(history) ? history : [])
    .filter((item) => item && item.text)
    .map((item) => (item.role === 'assistant' ? '助手：' : '用户：') + String(item.text));
  const input = turns.length ? turns.concat('用户：' + text).join('\n') + '\n请回答最后一个问题。' : text;
  const { runBusinessAgent } = require('../../agent/run');
  let answer;
  try {
    answer = await runBusinessAgent(
      { id: 'feedback-analyst', instructions: INSTRUCTIONS, tools: createTools() },
      {
        input,
        userId,
        model,
        limits: { steps: 1000, modelRequests: 1000, toolCalls: 2000 },
      },
    );
  } catch (error) {
    if (error.cause?.kind === 'limited') {
      throw Object.assign(new Error('这次回答超过长度上限，把问题问得更具体一点再试'), { status: 429 });
    }
    if (error.cause?.error?.code === 'INVALID_SUMMARY') {
      throw Object.assign(new Error('查询过程中上下文过长，请把问题拆小一点再问一次'), { status: 429 });
    }
    throw error;
  }
  return { text: answer.text };
}

async function stream({ question, history = [], userId, model, signal, onEvent }) {
  const text = String(question || '').trim();
  if (!text) throw Object.assign(new Error('请先输入问题'), { status: 400 });
  const turns = (Array.isArray(history) ? history : [])
    .filter((item) => item && item.text)
    .map((item) => (item.role === 'assistant' ? '助手：' : '用户：') + String(item.text));
  const input = turns.length ? turns.concat('用户：' + text).join('\n') + '\n请回答最后一个问题。' : text;
  const { runBusinessAgent } = require('../../agent/run');
  const answer = await runBusinessAgent(
    { id: 'feedback-analyst', instructions: INSTRUCTIONS, tools: createTools() },
    {
      input,
      userId,
      model,
      signal,
      limits: { steps: 1000, modelRequests: 1000, toolCalls: 2000 },
      onEvent: async (payload) => {
        if (!payload || typeof onEvent !== 'function') return;
        if (payload.type === 'text_delta' && payload.text) await onEvent({ type: 'delta', text: payload.text });
        else if (payload.type === 'tool_preview') await onEvent({ type: 'tool' });
        else if (payload.type === 'attempt_discarded') await onEvent({ type: 'reset' });
      },
    },
  );
  return { text: answer.text };
}

async function streamSession({ userId, sessionId, question, model, signal, onEvent }) {
  const session = await getSession(userId, sessionId);
  if (!session) throw Object.assign(new Error('会话不存在'), { status: 404 });
  const history = (session.messages || []).slice(-12).map((item) => ({ role: item.role, text: item.text }));
  const out = await stream({ question, history, userId, model, signal, onEvent });
  await saveTurn(userId, sessionId, question, out.text);
  return out;
}

module.exports = {
  ask,
  stream,
  streamSession,
  createTools,
  listSessions,
  createSession,
  getSession,
  removeSession,
};
