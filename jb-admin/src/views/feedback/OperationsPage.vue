<template>
  <section class="module process-page" :data-page="page" :aria-label="feedbackPage(page).title">
    <PageHeading
      :title="feedbackPage(page).title"
      :icon="feedbackIcons[page]"
      :description="
        page === 'reports'
          ? '选择指标或责任部门，查看对应的原始工单。'
          : '查看每一步的责任团队、交接去向和回访路径。'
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
                <th>当前责任方 / 时限</th>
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
                <td data-label="当前责任方 / 时限">
                  {{ ownerLabel(t) }}<small>{{ dueText(t, now) }}</small>
                </td>
                <td data-label="处理结果">{{ t.resolution?.category || t.stage }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <el-empty v-if="!metricRows.length" description="此范围内暂无工单" :image-size="48" />
      </template>
      <div v-else class="scroll">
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
import { staff, dueTime, dueText } from './desk'
import { currentTier, handoffRoute, tierNames, type Ticket } from './prototype'
import { ownerLabel } from './queueFacts'
defineProps<{ page: 'settings' | 'reports' }>()
const session = useFeedbackSession()
const reportTeam = ref('')
const teams = [...new Set(staff.map((s) => s.team))]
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
  { name: '待验收回访', test: (t) => ['结果回传', '渠道回访'].includes(t.stage) },
  { name: '已关闭', test: (t) => t.stage === '已结案' }
]
const channelRows = computed(() =>
  session.tickets.filter((t) => !channel.value || session.channelFor(t)?.id === channel.value)
)
const metricCases = computed(() =>
  channelRows.value.filter(metrics.find((m) => m.name === metric.value)!.test)
)
const distribution = computed(() =>
  teams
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
  ['一级 · 收件初筛', '渠道组', '材料齐全可直接交产品评估；需查证可交业务核实，也可给出处理办法或终止。'],
  [
    '二级 · 业务核实与评估',
    handoffRoute('一线初筛')!.team + '、产品评估组',
    '可专项协查、提交评估或终止关闭。评估通过后交研发。'
  ],
  ['三级 · 修复、测试与发布', '研发组、测试组、发布组', '测试失败回研发；发布生效后回二级验收。'],
  ['二级 · 交付验收', '原评估及核实团队', '按原处理路径验收；通过后交原渠道，未通过则退回处理。'],
  ['一级 · 原渠道回访', '该工单的渠道跟进人', '确认解决后结案；仍有问题则回原二级团队。']
]
</script>
<style scoped src="./module.css"></style>
