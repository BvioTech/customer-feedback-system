const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const vm = require('node:vm');
const store = require('./storage');
const { dueTime } = require('../../../../shared/feedback/queue.ts');

const DAY = 86400000;
const isOpen = (t) => t.stage !== '已结案';
const names = (tags) => (tags || []).map((tag) => tag.name);
const productOf = (t) =>
  [t.product?.name, t.product?.softwareVersion].filter(Boolean).join(' ').trim();

function brief(t, now) {
  const due = dueTime(t);
  const logs = t.logs || [];
  const entered = [...logs].reverse().find((entry) => entry.flow?.to?.stage === t.stage);
  const since = entered?.at || logs[0]?.at;
  return {
    id: t.id,
    title: t.title,
    stage: t.stage,
    team: t.team,
    owner: t.owner,
    priority: t.priority,
    urgency: t.urgency,
    tags: names(t.tags),
    source: t.source,
    product: productOf(t),
    due: due ? new Date(due).toISOString().slice(0, 10) : '',
    overdueDays: due && due < now ? Math.round((now - due) / DAY) : 0,
    lastAction: t.logs?.at(-1)?.action || '',
    lastAt: t.logs?.at(-1)?.at || '',
    stageDays: since ? Math.round((now - Date.parse(since)) / DAY) : null,
  };
}

function countBy(list, pick) {
  const map = new Map();
  for (const item of list) {
    const key = pick(item);
    if (key === undefined || key === null || key === '') continue;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
}

function sortRows(rows, sort) {
  const list = [...rows];
  if (sort === '期限') return list.sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')));
  if (sort === '阶段停留') return list.sort((a, b) => (b.stageDays || 0) - (a.stageDays || 0));
  if (sort === '最新登记') return list.sort((a, b) => String(b.id).localeCompare(String(a.id), 'zh', { numeric: true }));
  return list.sort(
    (a, b) => (b.overdueDays || 0) - (a.overdueDays || 0) || String(a.due || '').localeCompare(String(b.due || '')),
  );
}

async function snapshot() {
  const state = await store.read();
  const now = Date.now();
  const tickets = (state.tickets || []).map((t) => ({ raw: t, brief: brief(t, now) }));
  return { now, tickets };
}

function result(value) {
  return { kind: 'result', result: { status: 'succeeded', content: [{ type: 'text', text: JSON.stringify(value) }] } };
}

function createFeedbackTools() {
  const overview = defineTool({
    name: 'ticket_overview',
    version: '1',
    effect: 'read',
    replay: 'safe',
    description:
      '查看工单全量统计：总量、未结案、已结案、按阶段/团队/优先级/标签/产品的分布，以及超期和七天内到期的工单。用来回答"现在整体怎么样"。',
    input: jsonSchema({ type: 'object', additionalProperties: false, properties: {} }),
    async execute() {
      const { now, tickets } = await snapshot();
      const open = tickets.filter((item) => isOpen(item.raw));
      const closed = tickets.length - open.length;
      const overdue = open
        .filter((item) => item.brief.overdueDays > 0)
        .sort((a, b) => b.brief.overdueDays - a.brief.overdueDays);
      const soon = open.filter((item) => {
        const due = dueTime(item.raw);
        return due && due >= now && due - now <= 7 * DAY;
      });
      return result({
        total: tickets.length,
        open: open.length,
        closed,
        byStage: countBy(open, (item) => item.brief.stage),
        byTeam: countBy(open, (item) => item.brief.team),
        byPriority: countBy(open, (item) => item.brief.priority),
        byUrgency: countBy(open, (item) => item.brief.urgency),
        byTag: countBy(open, (item) => names(item.raw.tags)[0]).slice(0, 10),
        byProduct: countBy(open, (item) => productOf(item.raw)).slice(0, 10),
        overdue: overdue.slice(0, 8).map((item) => item.brief),
        overdueTotal: overdue.length,
        dueInSevenDays: soon.length,
      });
    },
  });

  const query = defineTool({
    name: 'ticket_query',
    version: '1',
    effect: 'read',
    replay: 'safe',
    description:
      '按条件筛选工单，返回精简列表。所有条件可选，多个条件是"并且"关系；关键词会在编号、标题、客户原话、内部备注和材料描述里匹配。',
    input: jsonSchema({
      type: 'object',
      additionalProperties: false,
      properties: {
        q: { type: 'string', maxLength: 100 },
        stage: { type: 'string' },
        team: { type: 'string' },
        owner: { type: 'string' },
        priority: { type: 'string' },
        tag: { type: 'string' },
        product: { type: 'string' },
        overdueOnly: { type: 'boolean' },
        stageDaysMin: { type: 'integer', minimum: 0, maximum: 365 },
        openOnly: { type: 'boolean' },
        sort: { type: 'string', enum: ['默认', '期限', '阶段停留', '最新登记'] },
        offset: { type: 'integer', minimum: 0 },
        limit: { type: 'integer', minimum: 1, maximum: 100 },
      },
    }),
    async execute(input) {
      const { tickets } = await snapshot();
      const keyword = String(input.q || '').trim().toLowerCase();
      const limit = input.limit || 20;
      const offset = input.offset || 0;
      const hits = tickets.filter(({ raw, brief: row }) => {
        if (input.openOnly && !isOpen(raw)) return false;
        if (input.overdueOnly && !row.overdueDays) return false;
        if (input.stageDaysMin !== undefined && (row.stageDays || 0) < input.stageDaysMin) return false;
        if (input.stage && row.stage !== input.stage) return false;
        if (input.team && row.team !== input.team) return false;
        if (input.owner && row.owner !== input.owner) return false;
        if (input.priority && row.priority !== input.priority) return false;
        if (input.tag && !names(raw.tags).includes(input.tag)) return false;
        if (input.product && !productOf(raw).includes(input.product)) return false;
        if (!keyword) return true;
        const text = [
          raw.id,
          raw.title,
          raw.quote,
          ...Object.values(raw.context || {}),
          ...(raw.logs || []).map((log) => log.detail),
          ...(raw.materials || []).map((m) => m.description),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return text.includes(keyword);
      });
      const ordered = sortRows(hits.map((item) => item.brief), input.sort);
      return result({
        matched: ordered.length,
        returned: Math.max(0, Math.min(limit, ordered.length - offset)),
        offset,
        nextOffset: offset + limit < ordered.length ? offset + limit : null,
        items: ordered.slice(offset, offset + limit),
      });
    },
  });

  const walk = defineTool({
    name: 'ticket_walk',
    version: '1',
    effect: 'read',
    replay: 'safe',
    description:
      '不分筛选地逐页遍历全部工单，每页返回精简列表和下一页游标。需要看完整清单或自己逐张比对时用它，按 offset 一直拿到 nextOffset 为 null 为止。',
    input: jsonSchema({
      type: 'object',
      additionalProperties: false,
      properties: {
        offset: { type: 'integer', minimum: 0 },
        limit: { type: 'integer', minimum: 1, maximum: 60 },
      },
    }),
    async execute(input = {}) {
      const { tickets } = await snapshot();
      const offset = Number(input.offset) || 0;
      const limit = Number(input.limit) || 40;
      const rows = tickets.map((item) => item.brief);
      return result({
        total: rows.length,
        offset,
        nextOffset: offset + limit < rows.length ? offset + limit : null,
        items: rows.slice(offset, offset + limit),
      });
    },
  });

  const detail = defineTool({
    name: 'ticket_detail',
    version: '1',
    effect: 'read',
    replay: 'safe',
    description: '读取一张工单的完整背景：客户原话、环境/影响/期望、分类标签、最近八条办理记录。回答"这单具体是什么情况"时用。',
    input: jsonSchema({
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string', minLength: 2, maxLength: 20 } },
    }),
    async execute({ id }) {
      const { now, tickets } = await snapshot();
      const found = tickets.find((item) => item.raw.id.toLowerCase() === String(id).trim().toLowerCase());
      if (!found) return result({ error: '没有找到这张工单：' + id });
      const t = found.raw;
      return result({
        ...found.brief,
        quote: String(t.quote || '').slice(0, 1200),
        context: t.context || {},
        awaitingInfo: t.awaitingInfo || null,
        target: t.target || null,
        release: t.release || null,
        resolution: t.resolution || null,
        timeline: (t.logs || []).slice(-8).map((log) => ({
          at: log.at,
          action: log.action,
          actor: log.actor,
          detail: String(log.detail || '').slice(0, 240),
        })),
        ageDays: t.logs?.length ? Math.round((now - Date.parse(t.logs[0].at)) / DAY) : null,
      });
    },
  });

  const runJs = defineTool({
    name: 'run_analysis_js',
    version: '1',
    effect: 'read',
    replay: 'safe',
    description:
      '在只读沙箱里执行一段 JavaScript，对全量工单数据做任意筛选、聚合、排序和统计。数据通过 input（JSON 字符串）传入，结构是 { tickets, workflow, generatedAt }。代码是一个函数体，用 return 返回可序列化结果，最多 20KB。没有网络、没有数据库写入、没有 require，4 秒超时。',
    input: jsonSchema({
      type: 'object',
      additionalProperties: false,
      required: ['code'],
      properties: { code: { type: 'string', minLength: 1, maxLength: 4000 } },
    }),
    async execute({ code }) {
      const state = await store.read();
      const all = state.tickets || [];
      const payload = {
        generatedAt: new Date().toISOString(),
        truncated: all.length > 2000,
        workflow: state.workflow || null,
        catalog: state.catalog || null,
        tickets: all.slice(0, 2000).map((t) => ({
          id: t.id,
          title: t.title,
          stage: t.stage,
          team: t.team,
          owner: t.owner,
          priority: t.priority,
          urgency: t.urgency,
          source: t.source,
          tags: names(t.tags),
          product: productOf(t),
          quote: String(t.quote || '').slice(0, 600),
          context: t.context || {},
          awaitingInfo: t.awaitingInfo || null,
          target: t.target || null,
          release: t.release || null,
          resolution: t.resolution || null,
          deadline: t.deadline ? new Date(t.deadline).toISOString() : null,
          createdAt: t.logs?.[0]?.at || null,
          logs: (t.logs || []).slice(-12).map((log) => ({
            at: log.at,
            action: log.action,
            actor: log.actor,
            detail: String(log.detail || '').slice(0, 300),
          })),
        })),
      };
      const sandbox = {
        input: JSON.stringify(payload),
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
        isNaN,
        parseInt,
        parseFloat,
        encodeURIComponent,
        decodeURIComponent,
      };
      vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
      let value;
      try {
        value = vm.runInContext('(function(){\n' + code + '\n})()', sandbox, { timeout: 4000 });
      } catch (error) {
        return result({ error: '执行失败：' + String(error.message || error).slice(0, 300) });
      }
      let text;
      try {
        text = JSON.stringify(value);
      } catch {
        return result({ error: '结果无法序列化，请只返回数字、字符串、数组或普通对象' });
      }
      if (text === undefined) return result({ result: null });
      if (text.length > 8000) return result({ truncated: true, result: text.slice(0, 8000) });
      return result({ result: JSON.parse(text) });
    },
  });

  return [overview, query, walk, detail, runJs];
}

const INSTRUCTIONS = [
  '你是公司客户反馈工作台的数据分析助手，只读不写。',
  '回答一律用中文，先给结论，再给支撑数字；引用工单时带编号（例如 FB-146）。',
  '所有数字必须来自工具返回，不要凭印象编造；数据不足时直接说明缺什么。',
  '问题模糊时，先按最合理的口径给出答案，并在末尾用一句话说明你所采用的口径。',
  '不要输出 SQL、代码块或内部字段名；面向业务人员用词。',
  '问题涉及"卡在某个阶段多久"时，用 stageDays（进入当前阶段以来的天数），不要用截止日期推算。',
  '需要完整清单时用 ticket_walk 翻页，按 nextOffset 继续直到为 null；ticket_query 单次最多 100 条，超出用 offset。',
  '现成工具算不出来的统计（分组均值、趋势、交叉表、自定义去重）直接用 run_analysis_js 写代码算，先 JSON.parse(input) 取数据。',
  '单次回答控制在 300 字以内，必要时用短列表。',
].join('\n');

async function ask({ question, history = [], userId, model }) {
  const text = String(question || '').trim();
  if (!text) throw Object.assign(new Error('请先输入问题'), { status: 400 });
  const turns = (Array.isArray(history) ? history : [])
    .filter((item) => item && item.text)
    .slice(-6)
    .map((item) => (item.role === 'assistant' ? '助手：' : '用户：') + String(item.text).slice(0, 400));
  const input = turns.length ? turns.concat('用户：' + text).join('\n') + '\n请回答最后一个问题。' : text;
  const { runBusinessAgent } = require('../../agent/run');
  let answer;
  try {
    answer = await runBusinessAgent(
      { id: 'feedback-analyst', instructions: INSTRUCTIONS, tools: createFeedbackTools() },
      { input, userId, model, timeoutMs: 90000 },
    );
  } catch (error) {
    if (error.cause?.kind === 'limited') {
      throw Object.assign(new Error('这次回答超过长度上限，把问题问得更具体一点再试'), { status: 429 });
    }
    throw error;
  }
  return { text: answer.text };
}

module.exports = { ask, createFeedbackTools };
