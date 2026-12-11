<template>
  <section class="module process-page" :data-page="page" :aria-label="feedbackPage(page).title">
    <PageHeading
      :title="feedbackPage(page).title"
      :icon="feedbackIcons[page]"
      :description="
        page === 'reports'
          ? '选择指标或责任部门，查看对应的原始工单。'
          : '查看每一步的责任团队、交接去向和关闭条件。'
      "
    />
    <div class="work-surface">
      <template v-if="page === 'reports'">
        <div class="stat-grid">
          <button
            v-for="m in metrics"
            :key="m.name"
            class="metric"
            :aria-pressed="metric === m.name"
            @click="metric = m.name"
          >
            <span>{{ m.name }}</span
            ><strong>{{ channelRows.filter(m.test).length }}</strong>
          </button>
        </div>
        <section class="breakdown" aria-label="责任部门分布">
          <div class="subhead">
            <h3>{{ metric }} · 责任部门分布</h3>
            <button v-if="reportTeam" class="link" @click="reportTeam = ''">清除部门筛选</button>
          </div>
          <div class="bars">
            <button
              v-for="item in distribution"
              :key="item.team"
              :aria-pressed="reportTeam === item.team"
              @click="reportTeam = reportTeam === item.team ? '' : item.team"
            >
              <span>{{ item.team }}</span
              ><i
                ><em
                  :style="{ width: (100 * item.count) / (distribution[0]?.count || 1) + '%' }"
                ></em></i
              ><b>{{ item.count }}</b>
            </button>
          </div>
        </section>
        <div class="filters">
          <strong>{{ metric }}</strong
          ><label
            >来源渠道
            <select class="feedback-select" v-model="channel">
              <option value="">全部渠道</option>
              <option v-for="c in session.channels" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select></label
          >
        </div>
        <div class="scroll">
          <table class="case-table report-table">
            <thead>
              <tr>
                <th>原始反馈</th>
                <th>来源</th>
                <th>责任层级</th>
                <th>当前处置人 / 时限</th>
                <th>处理结果</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="t in metricRows"
                :key="t.id"
                class="ticket-list-row"
                @click="openTicketRow"
              >
                <td>
                  <TicketLink :id="t.id"> {{ t.id }} · {{ t.title }} </TicketLink>
                </td>
                <td data-label="来源">{{ t.source }}</td>
                <td data-label="责任层级">{{ tierNames[currentTier(t)] }}</td>
                <td data-label="当前处置人 / 时限">
                  {{ currentHandler(t) }}<small>{{ dueText(t, now) }}</small>
                </td>
                <td data-label="处理结果">{{ t.resolution?.category || t.stage }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <el-empty v-if="!metricRows.length" description="此范围内暂无工单" :image-size="48" />
      </template>
      <div v-else class="scroll">
        <router-link class="rules-link" to="/feedback/management?tab=workflow">查看流程与时效 · V{{ session.workflow.version }}</router-link>
        <table class="flow-table" aria-label="固定办理流程">
          <thead>
            <tr>
              <th>办理环节</th>
              <th>责任团队</th>
              <th>完成后</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="step in steps" :key="step[0]">
              <td>
                <span class="flow-step">{{ step[0] }}</span>
              </td>
              <td data-label="责任团队">{{ step[1] }}</td>
              <td data-label="完成后">{{ step[2] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import { openTicketRow } from './ticketRow'

import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'

import { feedbackPage } from './pages'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useFeedbackSession } from './session'
import { dueTime, dueText } from './desk'
import { currentTier, tierNames, type Ticket } from './prototype'
import { currentHandler } from './queueFacts'
defineProps<{ page: 'settings' | 'reports' }>()
const session = useFeedbackSession()
const reportTeam = ref('')
const teams = computed(() => [...new Set(session.roster.map((s) => s.team))])
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 30_000)
})
onUnmounted(() => clearInterval(timer))
const metric = ref('全部反馈'),
  channel = ref('')
const metrics: { name: string; test: (t: Ticket) => boolean }[] = [
  { name: '全部反馈', test: () => true },
  { name: '未结超时', test: (t) => t.stage !== '已结案' && dueTime(t) < now.value },
  { name: '已批准研发', test: (t) => !!t.task },
  { name: '待产品评审', test: (t) => t.stage === '待评估' },
  { name: '研发处理中', test: (t) => t.stage === '研发修改' },
  { name: '已关闭', test: (t) => t.stage === '已结案' }
]
const channelRows = computed(() =>
  session.tickets.filter((t) => !channel.value || session.channelFor(t)?.id === channel.value)
)
const metricCases = computed(() =>
  channelRows.value.filter(metrics.find((m) => m.name === metric.value)!.test)
)
const distribution = computed(() =>
  teams.value
    .map((team) => ({ team, count: metricCases.value.filter((t) => t.team === team).length }))
    .filter((i) => i.count)
    .sort((a, b) => b.count - a.count)
)
watch([channel, metric], () => {
  reportTeam.value = ''
})
const metricRows = computed(() =>
  metricCases.value.filter((t) => !reportTeam.value || t.team === reportTeam.value)
)
const steps = [
  ['客服建单', '客服', '填写问题和附件，提交后自动进入产品评审'],
  ['产品评审', '产品评估组', '批准后交研发；不进入研发时说明原因并关闭'],
  ['研发处理', '研发组', '填写处理结果并关闭，有交付版本可一并记录']
]
</script>
<style scoped src="./module.css">.rules-link { display:inline-block; margin:8px 12px; color:var(--el-color-primary); }
</style>
