<template>
  <div class="desk">
    <section class="board" aria-label="工单列表">
      <header>
        <div>
          <h2>工单列表</h2>
          <p v-if="total !== null">共 {{ total }} 条工单</p>
        </div>
        <el-button type="primary" :icon="Plus" @click="$emit('intake')">新建工单</el-button>
      </header>
      <div class="state-filter" role="group" aria-label="工单状态筛选">
        <span>状态筛选</span>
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
          <option>两小时内到期</option>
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
              <th>紧急程度 / 优先级</th>
              <th>责任层级 / 阶段</th>
              <th>处理组 / 经办人</th>
              <th>最近处置</th>
              <th>处理时限</th>
              <th>办理</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in rows" :key="t.id" class="ticket-list-row" @click="openTicketRow">
              <td data-label="反馈事项">
                <TicketLink class="issue" :id="t.id">
                  <strong>{{ t.title }}</strong
                  ><span>{{ t.id }}　·　{{ t.source }}</span>
                </TicketLink>
                <small v-if="productSummary(t.product)">{{ productSummary(t.product) }}</small>
                <small v-if="t.tags.length"
                  >{{
                    t.tags
                      .slice(0, 3)
                      .map((tag) => tag.name)
                      .join(' · ')
                  }}<template v-if="t.tags.length > 3"> 等 {{ t.tags.length }} 个</template></small
                >
                <button
                  v-if="fileCount(t)"
                  class="person"
                  @click="$emit('open', t.id, 'materials')"
                >
                  {{ fileCount(t) }} 份附件
                </button>
              </td>
              <td data-label="紧急程度 / 优先级">
                <span class="urgency" :data-level="t.urgency">{{ urgencyNames[t.urgency] }}</span>
                <span class="priority" :class="{ high: t.priority === '高' }"
                  ><i></i>{{ t.priority }}优先级</span
                >
              </td>
              <td data-label="责任层级 / 阶段">
                <span
                  class="badge"
                  :class="{ waiting: t.stage === '待接单', finished: t.stage === '已结案' }"
                  >{{ stageLabel(t) }}</span
                >
                <small>{{ tierNames[currentTier(t)] }}</small>
                <small v-if="t.awaitingInfo"
                  >{{ t.awaitingInfo.collector }} 跟进 · {{ t.awaitingInfo.question }}</small
                >
              </td>
              <td data-label="处理组 / 经办人">
                <div>{{ t.team }}</div>
                <small v-if="t.target">当前 {{ t.owner }} · 待 {{ t.target.team }} 接单</small>
                <button
                  v-if="t.stage !== '已结案' && !t.awaitingInfo && session.canAssign(t)"
                  class="person"
                  :aria-label="'指派 ' + t.id"
                  @click="$emit('assign', t.id)"
                >
                  {{ t.target ? t.target.member || '选择接收人' : t.owner }}
                  <el-icon><ArrowDown /></el-icon></button
                ><small v-else>{{ t.owner }}</small>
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
  </div>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import { productEnds, feedbackKinds, productSummary } from './prototype'
import { openTicketRow } from './ticketRow'
import TicketActions from './TicketActions.vue'

import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { feedbackJson } from './api'
import { ArrowDown, Plus, Search } from '@element-plus/icons-vue'
import { stageLabel, currentTier, urgencyNames, tierNames, type Ticket } from './prototype'
import { latest } from './queueFacts'
import { fileCount } from './materials'
import { dueText, dueTime, inView, views } from './desk'
import { storeToRefs } from 'pinia'
import { useFeedbackSession } from './session'
const props = defineProps<{ tickets: Ticket[] }>()
defineEmits<{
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
  margin: 0 22px 10px;
  font-size: 13px;
}
.label-filter summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
.urgency {
  display: block;
  margin-bottom: 3px;
  font-size: 13px;
}
.urgency[data-level='urgent'] {
  color: var(--el-color-warning);
  font-weight: 600;
}
.urgency[data-level='critical'] {
  color: var(--el-color-danger);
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
  gap: 6px;
  padding: 8px 22px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.state-filter > span {
  margin-right: 5px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.state-filter button {
  padding: 7px 10px;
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
  gap: 12px;
  padding: 18px 22px;
}
.board header {
  justify-content: space-between;
}
.board h2 {
  margin: 0;
  font-size: 21px;
}
.board p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.toolbar {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-block: 12px;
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
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 20px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.pagination label { display: flex; align-items: center; gap: 6px; }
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
  padding: 13px 14px;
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
.issue span,
.person,
small {
  display: block;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 5px;
}
.person .el-icon {
  vertical-align: middle;
}
.badge {
  white-space: nowrap;
  padding: 3px 7px;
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
  gap: 7px;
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
    padding: 8px 12px;
  }
  .board header,
  .toolbar {
    padding: 12px;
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
.board header h2 {
  font-size: 17px;
  font-weight: 600;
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
    gap: 8px 10px;
    padding: 14px;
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
</style>
