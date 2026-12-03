<template>
  <main class="employee-home" aria-label="反馈办理首页">
    <header class="home-head">
      <div>
        <h1>反馈办理首页</h1>
        <p>当前演练共 {{ session.tickets.length }} 张工单，刷新后恢复示例。</p>
      </div>
      <form @submit.prevent="searchTickets">
        <el-input
          v-model.trim="query"
          clearable
          aria-label="查找工单"
          placeholder="工单编号、反馈标题或经办人"
        /><el-button type="primary" native-type="submit">查找工单</el-button>
      </form>
    </header>
    <div class="home-layout">
      <div class="main-col">
        <nav aria-label="办理入口">
          <button v-for="item in entries" :key="item.path" @click="go(item.path)">
            <strong>{{ item.name }}</strong
            ><span>{{ item.count }} {{ item.unit }}</span>
          </button>
        </nav>
        <section class="home-panel">
          <div class="panel-head">
            <h2>临期与超时工单</h2>
            <button class="link" @click="searchTickets">查看全部工单</button>
          </div>
          <ul>
            <li v-for="t in urgent" :key="t.id">
              <div>
                <button class="link" @click="open(t.id)">{{ t.title }}</button
                ><small>{{ t.id }} · {{ ownerLabel(t) }}</small>
              </div>
              <b>{{ dueText(t, now) }}</b>
            </li>
          </ul>
          <el-empty
            v-if="!urgent.length"
            description="暂无两小时内到期或已超时的工单"
            :image-size="45"
          />
        </section>
        <section class="home-panel">
          <div class="panel-head"><h2>最近工单动态</h2></div>
          <ul>
            <li v-for="row in recent" :key="row.ticket.id">
              <div>
                <button class="link" @click="open(row.ticket.id, 'history')">
                  {{ row.ticket.title }}</button
                ><small>{{ row.event.action }} · {{ row.event.actor }}</small>
              </div>
              <time>{{ row.event.at }}</time>
            </li>
          </ul>
        </section>
      </div>
      <aside>
        <section class="home-panel">
          <h2>工作日历</h2>
          <vc-calendar
            style="width: 100%"
            :attributes="calendar"
            borderless
            title-position="left"
            :trim-weeks="true"
            timezone="Asia/Shanghai"
            :is-dark="isDark"
          />
        </section>
        <LogCard />
      </aside>
    </div>
  </main>
</template>
<script setup lang="ts">
import { feedbackPage } from '@/views/feedback/pages'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useDark } from '@vueuse/core'
import LogCard from './components/LogCard.vue'
import { useFeedbackSession } from '@/views/feedback/session'
import { useUserStore } from '@/stores/user'
import { dueText, dueTime } from '@/views/feedback/desk'
import { ownerLabel } from '@/views/feedback/queueFacts'
const session = useFeedbackSession(),
  user = useUserStore(),
  router = useRouter(),
  isDark = useDark()
session.enter(user.username || 'demo')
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
    count: session.tickets.filter((t) => t.stage === '一线初筛').length,
    unit: '条待初筛'
  },
  {
    name: feedbackPage('reviews').title,
    path: 'reviews',
    count: session.tickets.filter((t) => t.stage === '待评估').length,
    unit: '条待决定'
  },
  {
    name: feedbackPage('tasks').title,
    path: 'tasks',
    count: session.tickets.filter((t) => ['研发修改', '测试复验', '待发布'].includes(t.stage))
      .length,
    unit: '项处理中'
  },
  {
    name: feedbackPage('deliveries').title,
    path: 'deliveries',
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
function open(id: string, tab?: 'history') {
  router.push({ name: 'FeedbackTicket', params: { id }, query: { origin: 'home', tab } })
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
  box-sizing: border-box;
  height: calc(100% - 42px);
  overflow: auto;
  padding: 22px clamp(14px, 3vw, 42px);
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.home-head,
.panel-head,
form,
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.home-head {
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.home-head form {
  min-width: min(280px, 100%);
}
h1 {
  font-size: 24px;
  margin: 0;
}
h2 {
  font-size: 16px;
  margin: 0 0 8px;
}
p,
small,
time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0;
}
.home-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 310px);
  gap: 16px;
}
.main-col,
aside {
  display: grid;
  align-content: start;
  gap: 12px;
  min-width: 0;
}
nav {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
}
nav button,
.home-panel {
  font: inherit;
  color: inherit;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  padding: 14px;
  background: var(--el-bg-color);
}
nav button {
  display: grid;
  text-align: left;
  gap: 5px;
  cursor: pointer;
}
nav button:hover {
  border-color: var(--el-color-primary);
}
nav span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.home-panel ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 9px 0;
  font-size: 13px;
}
li small {
  display: block;
}
.link {
  font: inherit;
  color: var(--el-color-primary);
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  text-align: left;
}
aside :deep(.changes) {
  min-height: 160px;
}
@media (max-width: 850px) {
  .home-layout {
    grid-template-columns: 1fr;
  }
  .home-head form {
    width: 100%;
  }
  .employee-home {
    padding: 14px;
  }
}
</style>
