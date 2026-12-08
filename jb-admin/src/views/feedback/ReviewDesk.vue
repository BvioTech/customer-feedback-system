<template>
  <div class="review-desk">
    <div class="filters">
      <button v-for="label in scopes" :key="label" :aria-pressed="status === label" @click="status = label">
        {{ label }} <small>{{ cases.filter(t => scopeOf(t) === label).length }}</small>
      </button>
      <select v-if="status === '评估记录'" class="feedback-select" aria-label="筛选评估结果" v-model="outcome">
        <option v-for="label in outcomes" :key="label">{{ label }}</option>
      </select>
      <el-input v-model="query" clearable placeholder="搜索标题、编号或处理人" aria-label="搜索评估" />
    </div>
    <div v-if="!filtered.length" class="review-empty">
      <p>{{ emptyMessage }}</p>
      <el-button v-if="query" text type="primary" @click="query = ''">清除搜索</el-button>
      <el-button v-else-if="status === '待评估' && cases.some(t => scopeOf(t) === '评估记录')" text type="primary" @click="status = '评估记录'; outcome = '全部结果'">查看评估记录</el-button>
    </div>
    <div v-else class="review-layout">
      <aside aria-label="评估队列">
        <article
          v-for="t in filtered"
          :key="t.id"
          class="review-item ticket-list-row"
          :class="{ chosen: selected?.id === t.id }"
          @click="openTicketRow"
        >
          <small>{{ t.id }} · {{ reviewStatus(t) }}</small>
          <TicketLink :id="t.id">{{ t.title }}</TicketLink>
          <span>{{ t.source }} · {{ t.priority }}优先级</span>
          <small>当前处置人 · {{ currentHandler(t) }}</small>
          <el-button size="small" :aria-pressed="selected?.id === t.id" @click="id = t.id"
            >查看依据与处置</el-button
          >
        </article>
      </aside>
      <section v-if="selected" class="brief" aria-label="评估依据">
        <div class="brief-head">
          <div>
            <h3>{{ selected.title }}</h3>
            <small>{{ selected.id }} · {{ reviewStatus(selected) }} · 当前处置人 {{ currentHandler(selected) }}</small>
          </div>
          <button class="link" @click="$emit('open', selected.id)">查看原单</button>
        </div>
        <dl>
          <template v-if="selected.awaitingInfo"
            ><dt>等待补充</dt>
            <dd>
              {{ selected.awaitingInfo.question }} · {{ selected.awaitingInfo.collector }} 于
              {{ new Date(selected.awaitingInfo.due).toLocaleString('zh-CN', {hour12:false}) }} 跟进
            </dd></template
          >
          <template v-else-if="reviewStatus(selected) === '待补证'">
            <dt>需补证事项</dt>
            <dd>{{ reason(latest(selected, ['退回补证'])) }}</dd>
          </template>
          <dt>产品反馈</dt>
          <dd>{{ productSummary(selected.product) || '产品与反馈类型待确认' }}</dd>
          <dt>提交依据</dt>
          <dd>{{ reason(latest(selected, reviewSubmissions)) || '尚无提交说明' }}</dd>
          <dt>实际影响</dt>
          <dd>{{ selected.context?.impact || '未登记影响范围' }}</dd>
          <dt>期望结果</dt>
          <dd>{{ selected.context?.expectation || '未单独登记' }}</dd>
          <template v-if="selected.task"
            ><dt>验收标准</dt>
            <dd>{{ selected.task.criteria }} · {{ selected.task.approvedBy }}</dd></template
          >
        </dl>
        <div v-if="selected.stage === '待评估' && session.actionsFor(selected).length" class="decision-buttons">
          <TicketActions :ticket="selected" :prominent="['批准进入研发', '退回补证', '转业务处置']" @act="$emit('act', selected.id, $event)" />
        </div>
        <h4>原始案例与证据</h4>
        <div v-for="t in related" :key="t.id" class="evidence-line">
          <div>
            <b>{{ t.id }} · {{ t.source }}</b>
            <p>{{ excerpt(t.quote, 120) }}</p>
          </div>
          <button class="link" @click="$emit('open', t.id, 'materials')">
            正文与附件（{{ fileCount(t) }}）
          </button>
        </div>
        <h4 v-if="decisions.length">评估记录</h4>
        <ol class="decisions">
          <li v-for="(e, i) in decisions" :key="i">
            <strong>{{ e.action }}</strong
            ><span>{{ e.actor }} · {{ e.at }}</span>
            <p>{{ reason(e) }}</p>
          </li>
        </ol>

      </section>
    </div>
  </div>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import TicketActions from './TicketActions.vue'
import { productSummary, type Ticket } from './prototype'
import { openTicketRow } from './ticketRow'

import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useFeedbackSession } from './session'
import { fileCount, excerpt } from './materials'
import { currentHandler, latest, reason, reviewSubmissions, reviewActions, reviewStatus } from './queueFacts'
defineEmits<{
  open: [id: string, tab?: 'materials' | 'history']
  act: [id: string, label: string]
}>()
const session = useFeedbackSession(),
  query = ref('')
const { reviewFilter: status, reviewId: id } = storeToRefs(session)
const scopes = ['待评估', '等待补充材料', '评估记录']
const outcome = ref('全部结果')
const outcomes = ['全部结果', '已批准', '转业务处置', '已终止']
const cases = computed(() =>
  session.tickets.filter(t => t.stage === '待评估' || !!latest(t, reviewActions))
)
function scopeOf(t: Ticket) {
  const state = reviewStatus(t)
  if (state === '待补证' || state === '待补充') return '等待补充材料'
  if (t.stage === '待评估') return '待评估'
  return '评估记录'
}
const filtered = computed(() => cases.value.filter(t =>
  scopeOf(t) === status.value &&
  (status.value !== '评估记录' || outcome.value === '全部结果' || reviewStatus(t) === outcome.value) &&
  [t.title, t.id, currentHandler(t)].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
))
const emptyMessage = computed(() => {
  if (query.value.trim()) return '没有找到匹配的工单'
  if (status.value === '待评估') return '当前没有待评估工单。初筛或核实人员提交评估后，工单会出现在这里。'
  return status.value === '等待补充材料' ? '当前没有等待补充材料的评估事项' : '没有符合条件的评估记录'
})
const selected = computed(() => filtered.value.find((t) => t.id === id.value) || filtered.value[0])
watch(selected, ticket => { if (ticket?.summary) void session.loadTicket(ticket.id) }, {immediate:true})
const decisions = computed(
  () =>
    selected.value?.logs
      .filter(
        (e) =>
          reviewActions.includes(e.action) ||
          ['终止并关闭', '标记重复登记'].includes(e.action) ||
          (e.flow?.from.stage === '待评估' && ['请求补充', '登记补充结果'].includes(e.action))
      )
      .slice()
      .reverse() || []
)
const related = computed(() => {
  const t = selected.value
  if (!t) return []
  const group = session.groups.find((g) => g.ids.includes(t.id))
  return [
    t,
    ...session.tickets.filter(
      (c) => c.id !== t.id && !c.resolution?.duplicateOf && group?.ids.includes(c.id)
    )
  ]
})
</script>
<style scoped src="./module.css">
.review-item.chosen {
  background: var(--el-color-primary-light-9);
  box-shadow: inset 3px 0 var(--el-color-primary);
}
.review-item strong,
.brief h3,
.brief h4 {
  font-weight: 600;
}
.brief dl {
  border-radius: 9px;
  padding: 9px;
  gap: 5px;
}
.evidence-line {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-block: 7px;
}
.decision-buttons {
  border-top: 1px solid var(--el-border-color-light);
  padding-top: 8px;
  margin-top: 6px;
}
</style>
<style scoped>
.review-empty { display: grid; justify-items: center; gap: 4px; padding: 24px 16px; border-top: 1px solid var(--el-border-color-light); color: var(--el-text-color-secondary); text-align: center; }
.review-empty p { margin: 0; font-size: 13px; }
.review-layout {
  display: grid;
  grid-template-columns: minmax(200px, 30%) minmax(0, 1fr);
  border-top: 1px solid var(--el-border-color-light);
}
aside {
  padding: 7px;
  background: var(--el-fill-color-lighter);
  display: grid;
  gap: 4px;
  align-content: start;
}
.review-item {
  border: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  border-radius: 6px;
  color: inherit;
  padding: 7px;
  text-align: left;
  cursor: pointer;
  display: grid;
  gap: 3px;
}
.review-item .el-button { justify-self: start; }
.review-item.chosen {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-5);
}
.review-item span,
.decisions span,
.evidence-line p {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.brief {
  padding: 10px 16px;
  min-width: 0;
}
.brief h3 {
  font-size: var(--workspace-section);
  margin: 3px 0;
}
.brief h4 {
  margin: 8px 0 3px;
}
.brief-head,
.evidence-line,
.decision-buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.brief dl {
  display: grid;
  grid-template-columns: 80px 1fr;
  gap: 4px;
  margin: 6px 0;
  background: var(--el-fill-color-light);
  padding: 7px;
  font-size: 13px;
}
.brief dd,
.brief p {
  margin: 0;
  overflow-wrap: anywhere;
}
.brief dt {
  color: var(--el-text-color-secondary);
}
.evidence-line {
  align-items: start;
  padding: 4px 0;
}
.evidence-line button {
  flex-shrink: 0;
}
.decisions {
  padding-left: 18px;
}
.decisions li {
  margin: 4px 0;
  font-size: 13px;
}
.decisions span {
  margin-left: 8px;
}
.decision-buttons {
  justify-content: start;
  flex-wrap: wrap;
}
.decision-buttons .el-button {
  margin: 0;
}
@media (max-width: 800px) {
  .review-layout {
    grid-template-columns: 1fr;
  }
  aside {
    max-height: 230px;
    overflow: auto;
  }
  .brief {
    padding: 7px;
  }
  .evidence-line {
    flex-wrap: wrap;
  }
}
.review-item.chosen {
  background: var(--el-color-primary-light-9);
  box-shadow: inset 3px 0 var(--el-color-primary);
}
.review-item strong,
.brief h3,
.brief h4 {
  font-weight: 600;
}
.brief dl {
  border-radius: 9px;
  padding: 9px;
  gap: 5px;
}
.evidence-line {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-block: 7px;
}
.decision-buttons {
  border-top: 1px solid var(--el-border-color-light);
  padding-top: 8px;
  margin-top: 6px;
}
</style>
