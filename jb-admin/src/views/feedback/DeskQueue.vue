<template>
  <div class="desk">
    <section class="board" aria-label="工单列表">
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
          {{ v }} <b>{{ tickets.filter((t) => inView(t, v)).length }}</b>
        </button>
      </div>
      <div class="toolbar">
        <el-input
          v-model="search"
          clearable
          :prefix-icon="Search"
          aria-label="搜索反馈"
          placeholder="搜索产品、型号、反馈或经办人"
        />
        <select class="feedback-select" v-model="priority" aria-label="优先级筛选">
          <option>全部优先级</option>
          <option v-for="p in ['高', '中', '低']" :key="p">{{ p }}</option>
        </select>
        <select class="feedback-select" v-model="sort" aria-label="排序">
          <option>按处理时限</option>
          <option>按优先级</option>
          <option>按编号</option>
        </select>
        <select class="feedback-select" v-model="timeScope" aria-label="时限筛选">
          <option>全部时限</option>
          <option>已超时</option>
          <option value="临期">即将到期（{{ session.workflow.warningMinutes }} 分钟内）</option>
        </select>
      </div>
      <details class="label-filter">
        <summary>
          按类型与标签筛选<span v-if="endFilter || kindFilter || tagFilter || urgencyFilter">
            ·
            {{
              [endFilter, kindFilter, activeTagName, urgencyFilter && urgencyNames[urgencyFilter]]
                .filter(Boolean)
                .join(' / ')
            }}</span
          >
        </summary>
        <div class="toolbar">
          <select class="feedback-select" v-model="endFilter" aria-label="产品端筛选">
            <option value="">全部产品端</option>
            <option v-for="end in productEnds" :key="end.id" :value="end.id">{{ end.label }} · {{ end.id }}</option>
          </select>
          <select class="feedback-select" v-model="kindFilter" aria-label="反馈类型筛选">
            <option value="">全部反馈类型</option>
            <option v-for="kind in feedbackKinds" :key="kind">{{ kind }}</option>
          </select>
          <select class="feedback-select" v-model="tagFilter" aria-label="分类标签筛选">
            <option value="">全部分类标签</option>
            <option v-for="tag in tagOptions" :key="tag.key" :value="tag.key">
              {{ tag.name }}
            </option>
          </select>
          <select class="feedback-select" v-model="urgencyFilter" aria-label="紧急程度筛选">
            <option value="">全部紧急程度</option>
            <option v-for="(name, key) in urgencyNames" :key="key" :value="key">{{ name }}</option>
          </select>
        </div>
      </details>
      <div class="scroll" :aria-busy="loading">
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
      </div>
      <div v-if="error" class="pagination" role="alert">{{ error }} <el-button @click="retry++">重试</el-button></div>
      <p v-else-if="loading" class="pagination" role="status">正在加载工单…</p>
      <el-empty v-else-if="total === 0" description="没有匹配的反馈" :image-size="60" />
      <nav v-if="total !== null && total > 0" class="pagination" aria-label="工单分页">
        <label>每页条数
          <select v-model.number="listSize" class="feedback-select" aria-label="每页条数">
            <option v-for="n in [10, 20, 50, 100]" :key="n" :value="n">{{ n }} 条</option>
          </select>
        </label>
        <el-pagination v-model:current-page="listPage" :page-size="listSize" :total="total"
          :pager-count="5" layout="prev, pager, next" prev-text="上一页" next-text="下一页" />
      </nav>
    </section>
    <TicketPeek v-model="peekOpen" :ticket="peekTicket" :index="peekIndex" :count="rows.length"
      @step="stepPeek" @detail="openPeekDetail" @closed="closePeek" />
  </div>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import TicketPeek from './TicketPeek.vue'
import TicketStage from './TicketStage.vue'
import { productEnds, feedbackKinds, productSummary } from './prototype'
import { openTicketRow } from './ticketRow'
import TicketActions from './TicketActions.vue'

import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { feedbackJson } from './api'
import { ArrowDown, CircleCheck, Plus, Search, Tickets, User, View } from '@element-plus/icons-vue'
import { currentTier, urgencyNames, tierNames, type Ticket } from './prototype'
import { currentHandler, latest, ownerLabel } from './queueFacts'
import { fileCount } from './materials'
import { dueText, dueTime, inView, views } from './desk'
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
const {
  view,
  listPage,
  listSize,
  search,
  priority,
  sort,
  timeScope,
  tagFilter,
  endFilter,
  kindFilter,
  urgencyFilter,
  catalog: tagOptions
} = storeToRefs(session)
const activeTagName = computed(
  () => tagOptions.value.find((tag) => tag.key === tagFilter.value)?.name || tagFilter.value
)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => (now.value = Date.now()), 30000)
})
onUnmounted(() => clearInterval(timer))
const rows = shallowRef<Ticket[]>([])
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
const total = ref<number | null>(null)
const loading = ref(false), error = ref(''), retry = ref(0)
const pageQuery = computed(() => new URLSearchParams({
  view: view.value, page: String(listPage.value), size: String(listSize.value),
  q: search.value.trim(), priority: priority.value === '全部优先级' ? '' : priority.value,
  time: timeScope.value, sort: sort.value, end: endFilter.value, kind: kindFilter.value,
  urgency: urgencyFilter.value, tag: tagFilter.value
}).toString())

watch([pageQuery, () => props.tickets, now, retry], async ([query], previous, onCleanup) => {
  const request = new AbortController()
  onCleanup(() => request.abort())
  if (query !== previous?.[0]) rows.value = []
  loading.value = true
  error.value = ''
  try {
    const reply = await feedbackJson<{ items: Ticket[]; total: number; page: number; revision: number }>(
      'tickets?' + query, { signal: request.signal }
    )
    if (request.signal.aborted) return
    if (reply.revision > session.getRevision()) {
      await session.load()
      if (request.signal.aborted) return
      if (session.error) throw new Error(session.error)
    }
    rows.value = reply.items
    total.value = reply.total
    listPage.value = reply.page
  } catch (cause) {
    if (request.signal.aborted) return
    error.value = cause instanceof Error ? cause.message : '加载列表失败'
    rows.value = []
    total.value = null
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>
<style scoped>
.label-filter {
  margin: 0 16px 5px;
  font-size: 13px;
}
.label-filter summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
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
.board header,
.toolbar {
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
.toolbar {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-block: 7px;
  flex-wrap: wrap;
}
.toolbar .el-input {
  max-width: 320px;
  min-width: 180px;
  flex: 1;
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
.pagination label { display: flex; align-items: center; gap: 3px; }
.pagination :deep(.el-pagination) { flex-wrap: wrap; }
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
  .board header,
  .toolbar {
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
  .toolbar .el-input {
    min-width: 0;
    flex: 1 1 100%;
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
.toolbar { border-top: 0; }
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
.board .toolbar { gap: 7px; }
.board .label-filter { margin-bottom: 8px; color: var(--el-text-color-secondary); }
.label-filter summary { width: fit-content; color: inherit; }
@media (max-width: 640px) {
  .board header { padding: 10px; }
  .board .state-filter { margin-inline: 8px; max-width: calc(100% - 16px); }
  .state-filter button { padding: 4px 7px; }
  .board .queue-symbol { width: 27px; height: 27px; }
}

</style>
