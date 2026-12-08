<template>
  <section class="module process-page" :data-page="page" :aria-label="info.title">
    <PageHeading :title="info.title" :description="info.hint" :icon="feedbackIcons[page]">
      <el-button v-if="page === 'inbox'" type="primary" @click="$emit('intake')">新建工单</el-button>
      <label v-if="page === 'work' && session.viewer?.admin">查看员工
        <select v-model="person" class="feedback-select">
          <option v-for="name in people" :key="name">{{ name }}</option>
        </select>
      </label>
    </PageHeading>
    <div class="work-surface">
      <div class="filters">
        <button v-for="filter in filters" :key="filter.label" :aria-pressed="active === filter.label" @click="active = filter.label">
          {{ filter.label }} <small>{{ matching.filter(filter.test).length }}</small>
        </button>
        <el-input v-model="query" clearable aria-label="搜索工单" placeholder="搜索标题、编号或处理人" />
      </div>
      <div v-if="rows.length" class="scroll">
        <table class="case-table">
          <thead><tr><th>反馈事项</th><th>{{ page === 'tasks' ? '研发处理要求' : '问题描述' }}</th><th>当前状态</th><th>当前处置人</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="t in rows" :key="t.id" class="ticket-list-row" @click="openTicketRow">
              <td><TicketLink :id="t.id">{{ t.title }}</TicketLink><small>{{ t.id }} · {{ t.source }}</small>
                <button v-if="fileCount(t)" class="link material-link" @click="$emit('open', t.id, 'materials')">{{ fileCount(t) }} 份附件</button>
              </td>
              <td :data-label="page === 'tasks' ? '处理要求' : '问题描述'">{{ excerpt((page === 'tasks' && t.task?.criteria) || t.quote, 100) || '见附件材料' }}</td>
              <td data-label="状态"><TicketStage :ticket="t" /></td>
              <td data-label="处置人">{{ t.stage === '已结案' ? t.resolution?.actor || t.owner : currentHandler(t) }}
                <small v-if="t.stage !== '已结案'">{{ dueText(t, now.getTime()) }}</small>
              </td>
              <td><TicketActions v-if="canAct(t)" :ticket="t" :prominent="['批准进入研发', '不进入研发', '完成并关闭']" @act="$emit('act', t.id, $event)" />
                <TicketLink v-else :id="t.id">查看详情</TicketLink></td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-empty v-else :description="query ? '没有匹配的工单' : '当前没有' + active + '的工单'" :image-size="44" />
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useIntervalFn } from '@vueuse/core'
import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'
import TicketLink from './TicketLink.vue'
import TicketStage from './TicketStage.vue'
import TicketActions from './TicketActions.vue'
import { openTicketRow } from './ticketRow'
import { staff, dueText, dueTime, operators } from './desk'
import type { Ticket } from './prototype'
import { useFeedbackSession } from './session'
import { excerpt, fileCount } from './materials'
import { currentHandler } from './queueFacts'
import { feedbackPage } from './pages'
const props = defineProps<{page: 'work' | 'inbox' | 'reviews' | 'tasks'}>()
defineEmits<{open: [id: string, tab?: 'materials' | 'history']; intake: []; act: [id: string, label: string]}>()
const info = computed(() => feedbackPage(props.page))
const session = useFeedbackSession()
const { workPerson: person } = storeToRefs(session)
const people = computed(() => [...new Set([session.viewer?.staffName || '', ...staff.map(s => s.name)])].filter(Boolean))
const query = ref(''), active = ref(''), now = ref(new Date())
useIntervalFn(() => { now.value = new Date() }, 30000)
const matching = computed(() => session.tickets.filter(t =>
  [t.id,t.title,t.source,t.team,t.owner,t.task?.id].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
function canAct(t: Ticket) {
  const current = props.page === 'work' ||
    (props.page === 'reviews' && t.stage === '待评估') ||
    (props.page === 'tasks' && t.stage === '研发修改')
  return current && session.actionsFor(t).length > 0
}
const filters = computed(() => {
  if (props.page === 'reviews') return [
    { label: '待产品评审', test: (t: Ticket) => t.stage === '待评估' },
    { label: '已交研发', test: (t: Ticket) => !!t.task },
    { label: '不进入研发', test: (t: Ticket) => t.resolution?.category === '评审不通过' }
  ]
  if (props.page === 'tasks') return [
    { label: '处理中', test: (t: Ticket) => t.stage === '研发修改' },
    { label: '已完成', test: (t: Ticket) => t.stage === '已结案' && !!t.task && !t.resolution?.stoppedAt }
  ]
  if (props.page === 'work') return [{label:'待办理', test:(t: Ticket) => t.stage !== '已结案' &&
    (t.owner === person.value || operators(t).some(s => s.name === person.value))}]
  return [{label:'已登记', test: (_t: Ticket) => true}]
})
watch(() => props.page, () => { active.value = filters.value[0].label; query.value = '' }, { immediate: true })
const rows = computed(() => {
  const filter = filters.value.find(f => f.label === active.value) || filters.value[0]
  const items = matching.value.filter(filter.test)
  return ['待产品评审','处理中','待办理'].includes(filter.label) ? items.sort((a,b) => dueTime(a)-dueTime(b)) : items
})
</script>
<style scoped src="./module.css"></style>
