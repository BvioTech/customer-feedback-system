<template>
  <div class="desk list-page">
    <section class="board list-card" aria-label="工单列表">
      <div class="list-tools">
        <header>
          <div class="board-title">
            <span class="queue-symbol" aria-hidden="true"><el-icon><Tickets /></el-icon></span>
            <h1>全部工单</h1>
            <p v-if="total !== null">共 {{ total }} 条工单</p>
          </div>
          <el-button type="primary" :icon="Plus" @click="$emit('intake')">新建工单</el-button>
        </header>
        <div class="state-filter" role="group" aria-label="工单状态筛选">
          <button v-for="v in views" :key="v" :aria-pressed="view === v" @click="view = v">
            {{ v }} <b>{{ counts[v] ?? '…' }}</b>
          </button>
        </div>
        <TicketListFilters :filters="session" />
      </div>
      <div :key="pageQuery" class="scroll list-content" :aria-busy="loading" role="region" aria-label="可滚动的工单内容" tabindex="0">
        <table>
          <thead>
            <tr>
              <th>反馈事项</th>
              <th>紧急程度</th>
              <th>办理阶段</th>
              <th>当前处置人</th>
              <th>最近处置</th>
              <th>处理时限</th>
              <th>办理</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in rows" :key="t.id" class="ticket-list-row" @click="openTicketRow">
              <td data-label="反馈事项">
                <div class="issue-line">
                  <TicketLink class="issue" :id="t.id" :aria-label="t.title + ' · ' + t.id + ' · ' + t.source"
                    @keydown.space.prevent="peek(t.id, $event)"><strong>{{ t.title }}</strong></TicketLink>
                  <button class="peek-trigger" :aria-label="'快览 ' + t.id" title="快览工单（聚焦标题后按空格）"
                    @click.stop="peek(t.id, $event)"><el-icon><View /></el-icon></button>
                </div>
                <div class="issue-meta">
                  <span>{{ t.id }} · {{ t.source }}</span>
                  <span v-if="productSummary(t.product)">{{ productSummary(t.product) }}</span>
                  <span v-if="t.tags.length">{{ t.tags.slice(0, 3).map(tag => tag.name).join(' · ') }}<template v-if="t.tags.length > 3"> 等 {{ t.tags.length }} 个</template></span>
                  <button v-if="fileCount(t)" class="person" @click="$emit('open', t.id, 'materials')">{{ fileCount(t) }} 份附件</button>
                </div>
              </td>
              <td data-label="紧急程度 / 优先级">
                <span class="urgency" :data-level="t.urgency">{{ urgencyNames[t.urgency] }}</span>
                <span class="priority" :class="{ high: t.priority === '高' }"
                  ><i></i>{{ t.priority }}优先级</span
                >
              </td>
              <td data-label="责任层级 / 阶段" :data-tier="currentTier(t)">
                <TicketStage :ticket="t" />
                <small>{{ tierNames[currentTier(t)] }}</small>
                <small v-if="t.awaitingInfo"
                  >{{ t.awaitingInfo.collector }} 跟进 · {{ t.awaitingInfo.question }}</small
                >
              </td>
              <td data-label="当前处置人">
                <div class="owner-cell">
                  <span class="owner-icon" aria-hidden="true">
                    <el-icon v-if="t.stage === '已结案'"><CircleCheck /></el-icon>
                    <template v-else-if="t.owner && currentHandler(t) === t.owner">{{ t.owner.slice(0, 1) }}</template>
                    <el-icon v-else><User /></el-icon>
                  </span>
                  <div>
                    <strong>{{ currentHandler(t) }}</strong>
                    <button v-if="t.stage !== '已结案' && !t.awaitingInfo && session.canAssign(t)"
                      class="assign-owner" :aria-label="'指派 ' + t.id" title="指派处置人" @click="$emit('assign', t.id)">
                      <el-icon><ArrowDown /></el-icon>
                    </button>
                    <small v-if="t.target || t.awaitingInfo">当前负责：{{ ownerLabel(t) }}</small>
                    <small v-else-if="t.stage !== '已结案' && t.owner && t.owner !== t.team + '值班'">{{ t.team }}</small>
                  </div>
                </div>
              </td>
              <td data-label="最近处置">
                {{ latest(t)?.action || '待登记' }}<small>{{ latest(t)?.at }}</small>
                <em v-if="lastNote(t)" class="last-note">{{ lastNote(t) }}</em>
              </td>
              <td data-label="处理时限" :class="{ late: t.stage !== '已结案' && dueTime(t) < now }">
                {{ dueText(t, now) }}
              </td>
              <td data-label="办理">
                <TicketActions
                  v-if="t.stage !== '已结案'"
                  :ticket="t"
                  @act="$emit('act', t.id, $event)"
                /><span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="error" class="pagination" role="alert">{{ error }} <el-button @click="retry++">重试</el-button></div>
        <p v-else-if="loading" class="pagination" role="status">正在加载工单…</p>
        <el-empty v-else-if="total === 0" description="没有匹配的反馈" :image-size="60" />
      </div>
      <TicketPagination v-if="total !== null && total > 0" v-model:page="listPage" v-model:size="listSize" :total="total" />
    </section>
    <TicketPeek v-model="peekOpen" :ticket="peekTicket" :index="peekIndex" :count="rows.length"
      @step="stepPeek" @detail="openPeekDetail" @closed="closePeek" />
  </div>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import TicketPeek from './TicketPeek.vue'
import TicketStage from './TicketStage.vue'
import { productSummary } from './prototype'
import { openTicketRow } from './ticketRow'
import TicketActions from './TicketActions.vue'

import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import TicketListFilters from './TicketListFilters.vue'
import TicketPagination from './TicketPagination.vue'
import { listParams, useTicketPage } from './ticketList'
import { ArrowDown, CircleCheck, Plus, Tickets, User, View } from '@element-plus/icons-vue'
import { currentTier, urgencyNames, tierNames, type Ticket } from './prototype'
import { currentHandler, latest, ownerLabel } from './queueFacts'
import { fileCount } from './materials'
import { dueText, dueTime, views } from './desk'
import { storeToRefs } from 'pinia'
import { useFeedbackSession } from './session'
const props = defineProps<{ tickets: Ticket[] }>()
const emit = defineEmits<{
  open: [id: string, tab?: 'materials' | 'history']
  act: [id: string, label: string]
  assign: [id: string]
  intake: []
}>()
const session = useFeedbackSession()
function lastNote(t: Ticket) {
  const entry = latest(t, ['内部备注'])
  return entry ? entry.detail.split('\n')[0].slice(0, 42) : ''
}
const { view, listPage, listSize } = storeToRefs(session)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => (now.value = Date.now()), 30000)
})
onUnmounted(() => clearInterval(timer))
const pageQuery = computed(() => {
  const params = listParams(session)
  params.set('view', view.value)
  params.set('tabCounts', '1')
  return params.toString()
})
const { rows, total, counts, loading, error, retry } = useTicketPage(pageQuery, listPage, now, session)
const peekOpen = ref(false)
const peekId = ref('')
const peekIndex = computed(() => rows.value.findIndex(t => t.id === peekId.value))
const peekHead = computed(() => props.tickets.find(t => t.id === peekId.value))
const peekTicket = computed(() => peekHead.value?.summary ? undefined : peekHead.value)
watch(peekHead, head => { if (head?.summary) void session.loadTicket(head.id) })
let peekTrigger: HTMLElement | null = null
function peek(id: string, event: Event) {
  peekTrigger = event.currentTarget as HTMLElement
  peekId.value = id
  peekOpen.value = true
}
function stepPeek(delta: number) {
  const next = rows.value[peekIndex.value + delta]
  if (next) peekId.value = next.id
}
function closePeek() {
  if (peekOpen.value) return
  peekId.value = ''
  if (peekTrigger?.isConnected) peekTrigger.focus({ preventScroll: true })
  peekTrigger = null
}
function openPeekDetail() {
  if (!peekTicket.value) return
  peekOpen.value = false
  emit('open', peekTicket.value.id)
}
watch(peekIndex, index => { if (index < 0) peekOpen.value = false })
</script>
<style scoped>
.urgency {
  display: block;
  margin-bottom: 2px;
  font-size: 13px;
}
.urgency[data-level='urgent'] {
  color: var(--status-warning);
  font-weight: 600;
}
.urgency[data-level='critical'] {
  color: var(--status-danger);
  font-weight: 600;
}
.board {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
}
.state-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
  padding: 4px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.state-filter > span {
  margin-right: 5px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.state-filter button {
  padding: 4px 8px;
  cursor: pointer;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  text-align: left;
}
.state-filter b {
  margin-left: 4px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.state-filter button[aria-pressed='true'] {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.board {
  overflow: hidden;
}
.board header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
}
.board header {
  justify-content: space-between;
}
.board h1 {
  margin: 0;
  font-size: var(--workspace-title);
}
.board p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
  padding: 7px 15px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.scroll {
  overflow: auto;
}
table {
  border-collapse: collapse;
  width: 100%;
  min-width: 670px;
}
th,
td {
  text-align: left;
  padding: 7px 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
th {
  white-space: nowrap;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
}
td:first-child,
th:first-child {
  padding-left: 22px;
}
td:last-child {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.issue,
.person {
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  color: inherit;
  cursor: pointer;
}
.issue strong {
  font-size: 14px;
}
.issue:hover strong,
.person:hover {
  color: var(--el-color-primary);
}
.person,
small {
  display: block;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 3px;
}
.issue-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 1px 8px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.issue-meta > span { overflow-wrap: anywhere; }
.issue-meta .person { margin: 0; color: var(--el-color-primary); }
.person .el-icon {
  vertical-align: middle;
}
.badge {
  white-space: nowrap;
  padding: 2px 5px;
  background: var(--el-fill-color);
  border-radius: 4px;
}
.waiting,
.late {
  color: var(--el-color-warning);
}
.finished {
  color: var(--el-color-success);
}
.priority {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.priority i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-text-color-secondary);
}
.high i {
  background: var(--el-color-danger);
}
@media (max-width: 900px) {
  .state-filter {
    padding: 4px 9px;
  }
  .board header {
    padding: 7px;
  }
}
.board {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
  overflow: hidden;
}
.issue strong {
  font-weight: 600;
}
.board tbody tr:hover {
  background: var(--el-fill-color-lighter);
}
.board .badge {
  border-radius: 5px;
}
.board .late {
  color: var(--status-danger);
}
.board header h1 {
  font-size: var(--workspace-title);
  font-weight: 600;
}
@container (min-width: 960px) {
  td:nth-child(5) small, td:nth-child(6) { white-space: nowrap; }
  td:last-child :deep(.ticket-actions) { flex-wrap: nowrap; }
}
@media (max-width: 640px) {
  .board table,
  .board tbody {
    display: block;
    width: 100%;
    min-width: 0;
  }
  .board thead {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    overflow: hidden;
  }
  .board tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4px 8px;
    padding: 8px;
    border-top: 1px solid var(--el-border-color-light);
  }
  .board td {
    min-width: 0;
    border: 0;
    padding: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .board td:first-child {
    grid-column: 1/-1;
  }
  .board td:not(:first-child)::before {
    display: block;
    content: attr(data-label);
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
}
.board-title { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 9px; }
.board-title p { margin: 0; }

.owner-cell { display: flex; align-items: flex-start; gap: 5px; }
.owner-icon { flex: none; display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--el-color-primary-light-9); color: var(--primary-color); font-size: 11px; }
.owner-cell > div { min-width: 0; }
.assign-owner { display: inline-grid; place-items: center; width: 19px; height: 19px; padding: 0; background: none; color: var(--el-text-color-secondary); border: 0; border-radius: 3px; cursor: pointer; vertical-align: middle; }
.assign-owner:hover { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
.issue-line { display: flex; align-items: baseline; gap: 5px; }
.issue-line .issue { min-width: 0; overflow-wrap: anywhere; }
.peek-trigger { display: inline-grid; align-self: start; flex: none; width: 24px; height: 22px; place-items: center; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--el-text-color-secondary); cursor: pointer; }
.peek-trigger:hover, .peek-trigger:focus-visible { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
@media (hover: hover) {
  .peek-trigger { opacity: .48; }
  tr:hover .peek-trigger, tr:focus-within .peek-trigger { opacity: 1; }
}
.board .state-filter {
  width: fit-content;
  max-width: calc(100% - 32px);
  margin: 0 16px 4px;
  padding: 3px;
  gap: 2px;
  border: 0;
  border-radius: 12px;
  background: var(--el-fill-color-light);
}
.state-filter button {
  border-radius: 9px;
  padding: 4px 10px;
  color: var(--el-text-color-secondary);
  font: inherit;
}
.state-filter button:hover { color: var(--el-text-color-primary); }
.state-filter button[aria-pressed='true'] {
  color: var(--primary-color);
  background: var(--el-bg-color);
  box-shadow: 0 1px 4px var(--shadow-color);
  font-weight: 600;
}
.state-filter b { font-size: 11px; font-variant-numeric: tabular-nums; opacity: .9; }
.issue-meta { align-items: center; }
.issue-meta > span:first-child { font-variant-numeric: tabular-nums; }
@container (min-width: 760px) {
  td:nth-child(2), td:nth-child(3) :deep(.ticket-stage), td:nth-child(3) > small:first-of-type { white-space: nowrap; }
  td:first-child { width: 35%; }
}
.board th { font-size: 12px; color: var(--el-text-color-secondary); }

.queue-symbol { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; background: var(--el-color-primary-light-9); color: var(--primary-color); font-size: 16px; }
.board header { padding: 13px 16px 10px; }
.board td { vertical-align: middle; }
.board td strong { font-weight: 550; }
.board .issue strong { color: var(--heading-color); font-weight: 600; }
.board tr:is(:hover, :focus-within) .issue strong { color: var(--primary-color); }
.board .priority { color: var(--el-text-color-secondary); font-size: 12px; }
@media (max-width: 640px) {
  .board header { padding: 10px; }
  .board .state-filter { margin-inline: 8px; max-width: calc(100% - 16px); }
  .state-filter button { padding: 4px 7px; }
  .board .queue-symbol { width: 27px; height: 27px; }
}

</style>
<style scoped src="./ticketListLayout.css"></style>
