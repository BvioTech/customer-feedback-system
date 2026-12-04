<template>
  <main class="employee-home" aria-label="反馈办理首页">
    <div class="home-inner">
      <header class="home-head">
        <div>
          <h1>反馈办理首页</h1>
          <p>
            {{
              new Date(now).toLocaleDateString('zh-CN', {
                month: 'long',
                day: 'numeric',
                weekday: 'long'
              })
            }}
            · 当前共 {{ session.tickets.length }} 张演练工单，刷新后恢复示例。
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
                  <small>{{ t.id }} · {{ t.source }}</small>
                  <strong>{{ t.title }}</strong>
                  <small>{{ ownerLabel(t) }}</small>
                </span>
                <b class="due" :class="{ late: dueTime(t) < now }">{{ dueText(t, now) }}</b>
                <el-icon class="row-arrow" aria-hidden="true"><ArrowRight /></el-icon>
              </RouterLink>
            </li>
          </ul>
          <el-empty
            v-if="!urgent.length"
            description="暂无两小时内到期或已超时的工单"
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
                  <small>{{ row.event.action }} · {{ row.event.actor }}</small>
                  <strong>{{ row.ticket.title }}</strong>
                  <time>{{ row.event.at }}</time>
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
  Finished,
  Clock,
  List
} from '@element-plus/icons-vue'
import { useLayoutStore } from '@/stores/layout'
import LogCard from './components/LogCard.vue'
import { useFeedbackSession } from '@/views/feedback/session'
import { useUserStore } from '@/stores/user'
import { dueText, dueTime } from '@/views/feedback/desk'
import { ownerLabel } from '@/views/feedback/queueFacts'
const session = useFeedbackSession(),
  user = useUserStore(),
  router = useRouter(),
  layout = useLayoutStore()
session.enter(user.username || 'demo')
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
    count: session.tickets.filter((t) => !t.awaitingInfo && t.stage === '一线初筛').length,
    unit: '条待初筛'
  },
  {
    name: feedbackPage('reviews').title,
    path: 'reviews',
    icon: Stamp,
    count: session.tickets.filter((t) => !t.awaitingInfo && t.stage === '待评估').length,
    unit: '条待决定'
  },
  {
    name: feedbackPage('tasks').title,
    path: 'tasks',
    icon: SetUp,
    count: session.tickets.filter((t) => ['研发修改', '测试复验', '待发布'].includes(t.stage))
      .length,
    unit: '项处理中'
  },
  {
    name: feedbackPage('deliveries').title,
    path: 'deliveries',
    icon: Finished,
    count: session.tickets.filter((t) => ['结果回传', '渠道回访'].includes(t.stage)).length,
    unit: '条待验收或回访'
  }
])
const urgent = computed(() =>
  session.tickets
    .filter((t) => t.stage !== '已结案' && dueTime(t) <= now.value + 7_200_000)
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
  if (path === 'reviews') session.reviewFilter = '待决定'
  router.push('/feedback/' + path)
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
  gap: 10px;
}
.home-head,
.panel-head {
  justify-content: space-between;
  flex-wrap: wrap;
}
.home-head {
  margin-bottom: 24px;
}
h1 {
  font-size: clamp(24px, 2.3vw, 34px);
  letter-spacing: -0.04em;
  font-weight: 700;
  line-height: 1.3;
}
.home-head p,
small,
time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}
.home-head p {
  margin-top: 7px;
}
.home-actions form {
  gap: 5px;
}
.home-actions .el-input {
  width: 205px;
}
.home-actions :deep(.el-input__wrapper),
.home-actions .el-button {
  min-height: 36px;
}
.home-queues {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 20px;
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
  padding: 16px 18px;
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
  padding: 8px;
  border-radius: 9px;
  width: 34px;
  height: 34px;
  font-size: 18px;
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
  margin-top: 12px;
  align-items: baseline;
}
.quantity b {
  font-size: 32px;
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
  gap: 18px;
  align-items: start;
}
.home-panel {
  min-width: 0;
  padding: 20px 24px;
}
.panel-head {
  margin-bottom: 10px;
}
.panel-head h2,
.extras-grid h2 {
  font-size: 17px;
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
  gap: 10px;
  padding: 12px 6px;
  min-height: 44px;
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
.ticket-summary strong {
  font-weight: 600;
  line-height: 1.55;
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
  padding: 3px 9px;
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
  padding: 5px 6px 10px 18px;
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
  margin-top: 18px;
  padding: 12px 18px;
}
.home-extras summary {
  cursor: pointer;
  color: var(--el-text-color-regular);
  font-weight: 550;
}
.extras-grid {
  margin-top: 14px;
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
    gap: 8px;
  }
  .home-queues button {
    padding: 11px;
  }
  .quantity {
    gap: 4px;
  }
  .quantity b {
    font-size: 25px;
  }
  .queue-title {
    font-size: 13px;
    gap: 6px;
  }
  .queue-title .el-icon {
    width: 25px;
    height: 25px;
    padding: 5px;
  }
  .quantity .el-icon {
    display: none;
  }
  .home-panel {
    padding: 14px;
  }
  .extras-grid {
    grid-template-columns: 1fr;
  }
}
</style>
