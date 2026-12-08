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
import { staff, dueTime, dueText } from './desk'
import { currentTier, handoffRoute, tierNames, type Ticket } from './prototype'
import { currentHandler } from './queueFacts'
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
  { name: '待确认发布结果', test: (t) => t.stage === '待确认发布结果' },
  { name: '待业务回访', test: (t) => ['结果回传', '渠道回访'].includes(t.stage) },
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
const steps = computed(() => {
  const policy = session.workflow
  const enabled = (name: string) => !policy.disabledBranches.includes(name)
  return [
    ['一级 · 收件初筛', '渠道组', ['交业务核实', enabled('提交产品评估') && '直送产品评估', enabled('登记处理办法') && '登记处理办法', '终止关闭'].filter(Boolean).join(' / ')],
    ['二级 · 业务核实与评估', handoffRoute('一线初筛', policy)!.team + '、产品评估组', [enabled('请二级专项协查') && '专项协查', '评估后交研发或退回补证', enabled('转业务处置') && '转业务处置', '终止关闭'].filter(Boolean).join(' / ')],
    ['三级 · 研发交付', '研发组、测试组、发布组', (enabled('交付已验证修复') ? '可直接交付已验证修复，或提交复验。' : '修复后须复验并登记发布。') + '发布人确认实际效果后关闭；有问题直接退回研发。']
  ]
})
</script>
<style scoped src="./module.css">.rules-link { display:inline-block; margin:8px 12px; color:var(--el-color-primary); }
</style>
