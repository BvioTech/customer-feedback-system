<template>
  <section class="module process-page list-page" :data-page="page" :aria-label="info.title">
    <PageHeading :title="info.title" :description="info.hint" :icon="feedbackIcons[page]">
      <el-button v-if="page === 'inbox'" type="primary" @click="$emit('intake')">新建工单</el-button>
      <label v-if="page === 'work' && session.viewer?.admin">查看员工
        <select v-model="person" class="feedback-select">
          <option v-for="name in people" :key="name">{{ name }}</option>
        </select>
      </label>
    </PageHeading>
    <div class="work-surface list-card">
      <div class="list-tools">
        <div class="filters">
          <button v-for="label in workflowBuckets[page]" :key="label" :aria-pressed="state.bucket === label" @click="state.bucket = label">
            {{ label }} <small>{{ counts[label] ?? '…' }}</small>
          </button>
        </div>
        <TicketListFilters :filters="state" search-label="搜索工单" />
      </div>
      <div :key="pageQuery" class="scroll list-content" :aria-busy="loading" role="region" aria-label="可滚动的工单内容" tabindex="0">
        <table v-if="rows.length" class="case-table">
          <thead><tr><th>反馈事项</th><th>{{ page === 'tasks' ? '研发处理要求' : '问题描述' }}</th><th>当前状态</th><th>当前处置人</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="t in rows" :key="t.id" class="ticket-list-row" @click="openTicketRow">
              <td><TicketLink :id="t.id">{{ t.title }}</TicketLink><small>{{ t.id }} · {{ t.source }}</small>
                <button v-if="fileCount(t)" class="link material-link" @click="$emit('open', t.id, 'materials')">{{ fileCount(t) }} 份附件</button>
              </td>
              <td :data-label="page === 'tasks' ? '处理要求' : '问题描述'">{{ excerpt((page === 'tasks' && t.task?.criteria) || t.quote, 100) || '见附件材料' }}</td>
              <td data-label="状态"><TicketStage :ticket="t" /></td>
              <td data-label="处置人">{{ t.stage === '已结案' ? t.resolution?.actor || t.owner : currentHandler(t) }}
                <small v-if="t.stage !== '已结案'">{{ dueText(t, now) }}</small>
              </td>
              <td><TicketActions v-if="canAct(t)" :ticket="t" :prominent="['批准进入研发', '不进入研发', '完成并关闭']" @act="$emit('act', t.id, $event)" />
                <TicketLink v-else :id="t.id">查看详情</TicketLink></td>
            </tr>
          </tbody>
        </table>
        <p v-if="error" role="alert">{{ error }} <el-button @click="retry++">重试</el-button></p>
        <p v-else-if="loading" role="status">正在加载工单…</p>
        <el-empty v-else-if="total === 0" description="没有匹配的工单" :image-size="44" />
      </div>
      <TicketPagination v-if="total !== null && total > 0" v-model:page="state.listPage" v-model:size="state.listSize" :total="total" />
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useIntervalFn } from '@vueuse/core'
import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'
import TicketLink from './TicketLink.vue'
import TicketStage from './TicketStage.vue'
import TicketActions from './TicketActions.vue'
import { openTicketRow } from './ticketRow'
import { dueText } from './desk'
import type { Ticket } from './prototype'
import { useFeedbackSession } from './session'
import { excerpt, fileCount } from './materials'
import { currentHandler } from './queueFacts'
import TicketListFilters from './TicketListFilters.vue'
import TicketPagination from './TicketPagination.vue'
import { workflowBuckets, listParams, useTicketPage, type QueueName } from './ticketList'
import { feedbackPage } from './pages'
const props = defineProps<{page: QueueName}>()
defineEmits<{open: [id: string, tab?: 'materials' | 'history']; intake: []; act: [id: string, label: string]}>()
const info = computed(() => feedbackPage(props.page))
const session = useFeedbackSession()
const { workPerson: person } = storeToRefs(session)
const people = computed(() => [...new Set([session.viewer?.staffName || '', ...session.roster.map(s => s.name)])].filter(Boolean))
const state = computed(() => session.queues[props.page])
const now = ref(Date.now())
useIntervalFn(() => { now.value = Date.now() }, 30000)
const pageNumber = computed({
  get: () => state.value.listPage,
  set: value => { state.value.listPage = value }
})
const pageQuery = computed(() => {
  const params = listParams(state.value)
  params.set('queue', props.page)
  params.set('bucket', state.value.bucket)
  if (props.page === 'work') params.set('person', person.value)
  return params.toString()
})
const { rows, total, counts, error, loading, retry } = useTicketPage(pageQuery, pageNumber, now, session)
function canAct(t: Ticket) {
  const current = props.page === 'work' ||
    (props.page === 'reviews' && t.stage === '待评估') ||
    (props.page === 'tasks' && t.stage === '研发修改')
  return current && session.actionsFor(t).length > 0
}
</script>
<style scoped src="./module.css"></style>
<style scoped src="./ticketListLayout.css"></style>
