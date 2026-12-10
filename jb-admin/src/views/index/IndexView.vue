<template>
  <main class="employee-home" aria-label="反馈办理首页">
    <div class="home-inner">
      <header class="home-head">
        <div class="home-title">
          <h1>反馈办理首页</h1>
          <p>
            {{
              new Date(now).toLocaleDateString('zh-CN', {
                month: 'long',
                day: 'numeric',
                weekday: 'long'
              })
            }}
            · {{ session.tickets.length }} 张工单
            <button class="meta-link" type="button" @click="go('work')">我的待办 {{ myWork.length }}</button>
            <button v-if="urgent.length" class="meta-link warn" type="button" @click="showUrgent">
              临期与超时 {{ urgent.length }}
            </button>
          </p>
        </div>
        <div class="home-actions">
          <form @submit.prevent="searchTickets">
            <el-input
              v-model.trim="query"
              clearable
              aria-label="查找工单"
              :prefix-icon="Search"
              placeholder="编号、标题或经办人"
            />
            <el-button native-type="submit">查找工单</el-button>
          </form>
          <el-button
            type="primary"
            :icon="Plus"
            @click="router.push({ name: 'FeedbackTicketCreate', query: { origin: 'home' } })"
            >新建工单</el-button
          >
        </div>
      </header>
      <nav class="home-queues" aria-label="办理入口">
        <button
          v-for="item in entries"
          :key="item.path"
          :class="'queue-' + item.path"
          @click="go(item.path)"
        >
          <span class="queue-title"
            ><el-icon><component :is="item.icon" /></el-icon>{{ item.name }}</span
          >
          <span class="quantity"
            ><b>{{ item.count }}</b
            ><small>{{ item.unit }}</small
            ><el-icon><ArrowRight /></el-icon
          ></span>
        </button>
      </nav>
      <div class="home-layout">
        <section class="home-panel">
          <div class="panel-head">
            <h2>
              <el-icon><Clock /></el-icon>临期与超时工单
            </h2>
            <button class="link" @click="showAllTickets">查看全部工单</button>
          </div>
          <ul class="due-list">
            <li v-for="t in urgent" :key="t.id">
              <RouterLink
                class="ticket-row"
                :to="ticketLocation(t.id)"
                :aria-label="t.id + ' ' + t.title + '，查看工单详情'"
              >
                <span class="ticket-summary">
                  <strong>{{ t.title }}</strong>
                  <span class="ticket-meta"><small>{{ t.id }} · {{ t.source }}</small><small>当前处置人 · {{ currentHandler(t) }}</small></span>
                </span>
                <b class="due" :class="{ late: dueTime(t) < now }">{{ dueText(t, now) }}</b>
                <el-icon class="row-arrow" aria-hidden="true"><ArrowRight /></el-icon>
              </RouterLink>
            </li>
          </ul>
          <el-empty
            v-if="!urgent.length"
            :description="`暂无已超时或将在 ${session.workflow.warningMinutes} 分钟内到期的工单`"
            :image-size="45"
          />
        </section>
        <section class="home-panel activity">
          <div class="panel-head">
            <h2>
              <el-icon><List /></el-icon>最近工单动态
            </h2>
          </div>
          <ol>
            <li v-for="row in recent" :key="row.ticket.id">
              <RouterLink
                class="ticket-row"
                :to="ticketLocation(row.ticket.id, 'history')"
                :aria-label="row.ticket.id + ' ' + row.ticket.title + '，查看流转历史'"
              >
                <span class="ticket-summary">
                  <strong>{{ row.ticket.title }}</strong>
                  <span class="ticket-meta"><small>{{ row.event.action }} · {{ row.event.actor }}</small><time>{{ row.event.at }}</time></span>
                  <small v-if="clip(row.event.detail)" class="note-line">{{ clip(row.event.detail) }}</small>
                  <small>当前处置人 · {{ currentHandler(row.ticket) }}</small>
                </span>
                <el-icon class="row-arrow" aria-hidden="true"><ArrowRight /></el-icon>
              </RouterLink>
            </li>
          </ol>
        </section>
      </div>
      <details
        class="home-extras"
        @toggle="extrasOpen = ($event.currentTarget as HTMLDetailsElement).open"
      >
        <summary>{{ user.isAdmin ? '工作日历与数据变更' : '工作日历' }}</summary>
        <div class="extras-grid">
          <section class="home-panel">
            <h2>工作日历</h2>
            <vc-calendar
              style="width: 100%"
              :attributes="calendar"
              borderless
              title-position="left"
              :trim-weeks="true"
              timezone="Asia/Shanghai"
              :is-dark="layout.isDark"
            />
          </section>
          <LogCard v-if="user.isAdmin && extrasOpen" />
        </div>
      </details>
    </div>
  </main>
</template>
<script setup lang="ts">
import { feedbackPage } from '@/views/feedback/pages'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Search,
  Plus,
  ArrowRight,
  MessageBox,
  Stamp,
  SetUp,
  Clock,
  List
} from '@element-plus/icons-vue'
import { useLayoutStore } from '@/stores/layout'
import LogCard from './components/LogCard.vue'
import { useFeedbackSession } from '@/views/feedback/session'
import { useUserStore } from '@/stores/user'
import { dueText, dueTime } from '@/views/feedback/desk'
import { currentHandler } from '@/views/feedback/queueFacts'
const session = useFeedbackSession(),
  user = useUserStore(),
  router = useRouter(),
  layout = useLayoutStore()

const extrasOpen = ref(false)
const query = ref(''),
  now = ref(Date.now())
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => (now.value = Date.now()), 30_000)
})
onUnmounted(() => clearInterval(timer))
const entries = computed(() => [
  {
    name: feedbackPage('inbox').title,
    path: 'inbox',
    icon: MessageBox,
    count: session.tickets.length,
    unit: '条已登记'
  },
  {
    name: feedbackPage('reviews').title,
    path: 'reviews',
    icon: Stamp,
    count: session.tickets.filter((t) => !t.awaitingInfo && t.stage === '待评估').length,
    unit: '条待评审'
  },
  {
    name: feedbackPage('tasks').title,
    path: 'tasks',
    icon: SetUp,
    count: session.tickets.filter((t) => t.stage === '研发修改')
      .length,
    unit: '项处理中'
  },

])
const urgent = computed(() =>
  session.tickets
    .filter((t) => t.stage !== '已结案' && dueTime(t) <= now.value + session.workflow.warningMinutes * 60000)
    .sort((a, b) => dueTime(a) - dueTime(b))
)
const recent = computed(() =>
  session.tickets
    .flatMap((ticket) => {
      const event = ticket.logs[ticket.logs.length - 1]
      return event ? [{ ticket, event }] : []
    })
    .sort((a, b) => Date.parse(b.event.at) - Date.parse(a.event.at))
    .slice(0, 5)
)
const calendar = computed(() => [
  { key: 'today', highlight: { fillMode: 'outline' }, dates: new Date(now.value) }
])
function go(path: string) {
  router.push('/feedback/' + path)
}
function clip(text?: string, max = 52) {
  const line = String(text || '').split('\n')[0].trim()
  return line.length > max ? line.slice(0, max) + '…' : line
}
const myWork = computed(() => {
  const me = session.viewer?.staffName || ''
  if (!me) return []
  return session.tickets.filter((t) => {
    if (t.stage === '已结案') return false
    if (t.awaitingInfo) return t.awaitingInfo.collector === me
    if (t.target?.member) return t.target.member === me
    return t.owner === me
  })
})
function showUrgent() {
  session.search = ''
  session.view = '全部工单'
  session.timeScope = '临期'
  go('workbench')
}
function ticketLocation(id: string, tab?: 'history') {
  return { name: 'FeedbackTicket', params: { id }, query: { origin: 'home', tab } }
}
function showAllTickets() {
  query.value = ''
  searchTickets()
}
function searchTickets() {
  session.search = query.value
  session.view = '全部工单'
  session.priority = '全部优先级'
  session.urgencyFilter = ''
  session.tagFilter = ''
  session.timeScope = '全部时限'
  go('workbench')
}
</script>
<style scoped>
.employee-home {
  height: 100%;
  overflow: auto;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
  padding: var(--page-gutter);
}
.home-inner {
  max-width: 1440px;
  margin: auto;
}
.home-head,
.home-actions,
.home-actions form,
.panel-head,
.queue-title,
.quantity,
.panel-head h2 {
  display: flex;
  align-items: center;
  gap: 5px;
}
.home-head,
.panel-head {
  justify-content: space-between;
  flex-wrap: wrap;
}
.home-head {
  margin-bottom: 8px;
}
h1 {
  font-size: var(--workspace-title);
  letter-spacing: -0.04em;
  font-weight: 700;
  line-height: 1.3;
}
.home-head p,
small,
time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: var(--workspace-leading);
}
.home-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 9px; }
.home-head p {
  margin: 0;
}
.home-actions form {
  gap: 3px;
}
.home-actions .el-input {
  width: 205px;
}
.home-actions :deep(.el-input__wrapper),
.home-actions .el-button {
  min-height: 28px;
}
.home-queues {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 11px;
}
.home-queues button,
.home-panel,
.home-extras {
  border: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
.home-queues button {
  color: inherit;
  cursor: pointer;
  padding: 9px 14px;
  text-align: left;
  font: inherit;
  min-width: 0;
}
.home-queues button:hover,
.home-queues button:focus-visible {
  border-color: var(--el-color-primary);
  background: var(--el-fill-color-lighter);
}
.queue-title {
  font-weight: 600;
}
.queue-title .el-icon {
  padding: 4px;
  border-radius: 9px;
  width: 24px;
  height: 24px;
  font-size: var(--workspace-section);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.queue-reviews .queue-title .el-icon {
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning);
}
.queue-tasks .queue-title .el-icon {
  background: var(--el-color-info-light-9);
  color: var(--el-color-info);
}
.queue-deliveries .queue-title .el-icon {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}
.quantity {
  margin-top: 6px;
  align-items: baseline;
}
.quantity b {
  font-size: 19px;
  line-height: 1.1;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.quantity .el-icon {
  margin-left: auto;
  color: var(--el-text-color-secondary);
}
.home-layout,
.extras-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 10px;
  align-items: start;
}
.home-panel {
  min-width: 0;
  padding: 11px 18px;
}
.panel-head {
  margin-bottom: 5px;
}
.panel-head h2,
.extras-grid h2 {
  font-size: var(--workspace-section);
  font-weight: 650;
}
.panel-head h2 .el-icon {
  color: var(--el-text-color-secondary);
}
.home-panel ul,
.home-panel ol {
  list-style: none;
  padding: 0;
}
.due-list li {
  border-top: 1px solid var(--el-border-color-lighter);
}
.ticket-row {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 7px 4px;
  min-height: 32px;
  border-radius: 7px;
  text-decoration: none;
  color: var(--el-text-color-primary);
}
.ticket-row:hover,
.ticket-row:focus-visible {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}
.ticket-row:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.ticket-summary {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ticket-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 12px; }
.meta-link {
  margin-left: 6px;
  padding: 0 6px;
  border: 0;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 20px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}
.meta-link:hover { background: var(--el-fill-color); }
.meta-link.warn { color: var(--el-color-warning); background: var(--el-color-warning-light-9); }
.note-line {
  color: var(--el-text-color-regular);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ticket-meta time { font-variant-numeric: tabular-nums; }
.ticket-summary strong {
  font-weight: 600;
  line-height: var(--workspace-leading);
}
.row-arrow {
  flex: none;
  color: var(--el-color-primary);
}
.link {
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  font: inherit;
  text-align: left;
  color: var(--el-color-primary);
}
.link {
  font-size: 13px;
}
.due {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 25px;
  color: var(--status-warning);
  background: var(--el-color-warning-light-9);
}
.late {
  color: var(--status-danger);
  background: var(--el-color-danger-light-9);
}
.activity li {
  position: relative;
  margin-left: 5px;
  border-left: 1px solid var(--el-border-color);
  padding: 0;
}
.activity .ticket-row {
  padding: 3px 4px 6px 14px;
}
.activity li:last-child {
  padding-bottom: 0;
  border-color: transparent;
}
.activity li::before {
  content: '';
  position: absolute;
  top: 13px;
  left: -4px;
  border-radius: 50%;
  width: 7px;
  height: 7px;
  background: var(--el-color-primary);
}
.home-extras {
  margin-top: 10px;
  padding: 7px 14px;
}
.home-extras summary {
  cursor: pointer;
  color: var(--el-text-color-regular);
  font-weight: 550;
}
.extras-grid {
  margin-top: 8px;
  grid-template-columns: minmax(250px, 320px) minmax(0, 1fr);
}
@media (max-width: 900px) {
  .home-queues {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .home-layout {
    grid-template-columns: 1fr;
  }
  .home-actions {
    flex-wrap: wrap;
  }
}
@media (max-width: 560px) {
  .home-actions,
  .home-actions form {
    flex-wrap: wrap;
    max-width: 100%;
  }
  .home-actions form {
    flex: 1 1 100%;
  }
  .home-actions .el-input {
    flex: 1;
    width: auto;
  }
  .home-queues {
    gap: 4px;
  }
  .home-queues button {
    padding: 6px;
  }
  .quantity {
    gap: 2px;
  }
  .quantity b {
    font-size: 19px;
  }
  .queue-title {
    font-size: 13px;
    gap: 3px;
  }
  .queue-title .el-icon {
    width: 25px;
    height: 25px;
    padding: 3px;
  }
  .quantity .el-icon {
    display: none;
  }
  .home-panel {
    padding: 8px;
  }
  .extras-grid {
    grid-template-columns: 1fr;
  }
}

.home-queues { gap: 8px; }
.home-queues button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 62px;
  padding: 9px 13px;
}
.home-queues button:hover { background: var(--el-color-primary-light-9); border-color: var(--el-color-primary-light-7); }
.home-queues button:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: -2px; }
.quantity { margin: 0; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.quantity b { color: var(--heading-color); font-size: 21px; }
.quantity .el-icon { display: none; }
.panel-head { padding-bottom: 7px; margin-bottom: 0; border-bottom: 1px solid var(--el-border-color-light); }
.due-list li:first-child { border-top: 0; }
.activity ol { margin-top: 6px; }
@media (max-width: 760px) {
  .home-queues { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .home-queues button { align-items: flex-start; flex-direction: column; gap: 4px; }
  .quantity { padding-left: 3px; }
}
</style>
