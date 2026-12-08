<template>
  <div class="review-desk">
    <div class="filters">
      <button v-for="f in statuses" :key="f" :aria-pressed="status === f" @click="status = f">
        {{ f }} <small>{{ count(f) }}</small></button
      ><el-input v-model="query" clearable placeholder="搜索事项或编号" aria-label="搜索评估" />
    </div>
    <div class="review-layout">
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
            >查看评估依据</el-button
          >
        </article>
        <el-empty v-if="!filtered.length" description="没有匹配的评估事项" :image-size="48" />
      </aside>
      <section v-if="selected" class="brief" aria-label="评估依据">
        <div class="brief-head">
          <div>
            <h3>{{ selected.title }}</h3>
            <small>{{ selected.id }} · {{ reviewStatus(selected) }}</small>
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
        <h4>评估记录</h4>
        <ol class="decisions">
          <li v-for="(e, i) in decisions" :key="i">
            <strong>{{ e.action }}</strong
            ><span>{{ e.actor }} · {{ e.at }}</span>
            <p>{{ reason(e) }}</p>
          </li>
        </ol>
        <div v-if="selected.stage === '待评估'" class="decision-buttons">
          <el-button
            v-for="(a, i) in session.actionsFor(selected)"
            :key="a.label"
            :type="i === 0 ? 'primary' : 'default'"
            @click="$emit('act', selected.id, a.label)"
            >{{ a.label }}</el-button
          >
        </div>
      </section>
    </div>
  </div>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import { productSummary } from './prototype'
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
const statuses = ['待决定', '待补充', '待补证', '已批准', '转业务处置', '已终止', '全部']
const cases = computed(() =>
  session.tickets.filter((t) => t.stage === '待评估' || !!latest(t, reviewActions))
)
function count(s: string) {
  return cases.value.filter((t) => s === '全部' || reviewStatus(t) === s).length
}
const filtered = computed(() =>
  cases.value.filter(
    (t) =>
      (status.value === '全部' || reviewStatus(t) === status.value) &&
      (t.title + t.id).toLowerCase().includes(query.value.trim().toLowerCase())
  )
)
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
