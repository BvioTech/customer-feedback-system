<template>
  <section class="module process-page" :data-page="page" :aria-label="pageTitle">
    <PageHeading :title="pageTitle" :description="purpose[page]" :icon="feedbackIcons[page]">
      <el-button v-if="page === 'inbox'" type="primary" @click="$emit('intake')"
        >新建工单</el-button
      >
      <el-button
        v-if="page === 'triage' && session.canGroup"
        type="primary"
        @click="groupDialog = true"
        >归并候选问题</el-button
      >
      <label v-if="page === 'work'"
        >查看员工
        <select class="feedback-select" v-model="person" :disabled="!session.viewer?.admin">
          <option v-if="session.viewer && !staff.some(s => s.name === session.viewer?.staffName)">{{ session.viewer.staffName }}</option>
          <option v-for="s in staff" :key="s.name">{{ s.name }}</option>
        </select></label
      >
    </PageHeading>
    <div class="work-surface">
      <div v-if="page === 'triage'" class="group-list">
        <div v-for="g in session.groups" :key="g.id" class="summary">
          <strong>{{ g.id }} · {{ g.title }}</strong>
          <div class="links">
            <button v-for="id in g.ids" :key="id" @click="$emit('open', id)">{{ id }}</button>
          </div>
          <button
            class="link compare"
            :aria-expanded="compareId === g.id"
            @click="compareId = compareId === g.id ? '' : g.id"
          >
            {{ compareId === g.id ? '收起案例' : '对照来源案例' }} ·
            {{
              session.tickets.filter((t) => g.ids.includes(t.id) && !t.resolution?.duplicateOf)
                .length
            }}
            条独立反馈
          </button>
          <div v-if="compareId === g.id" class="case-compare">
            <div
              v-for="t in session.tickets.filter((t) => g.ids.includes(t.id))"
              :key="t.id"
              class="ticket-list-row"
              @click="openTicketRow"
            >
              <TicketLink :id="t.id">{{ t.source }} · {{ t.title }}</TicketLink>
              <p>{{ excerpt(t.quote, 140) }}</p>
              <small>{{ t.context?.impact || '未登记影响范围' }} · {{ stageLabel(t) }}</small>
              <button class="link" @click="$emit('open', t.id, 'materials')">
                核对原始材料（{{ fileCount(t) }}）
              </button>
            </div>
          </div>
        </div>
      </div>

      <ReviewDesk
        v-if="page === 'reviews'"
        @open="(id, tab) => $emit('open', id, tab)"
        @act="(id, label) => $emit('act', id, label)"
      />
      <template v-else-if="page === 'tasks'">
        <div class="filters">
          <button v-for="filter in taskFilters" :key="filter.label" :aria-pressed="taskFilter === filter.label" @click="taskFilter = filter.label">
            {{ filter.label }} <small>{{ filter.count }}</small>
          </button>
          <el-input aria-label="搜索研发任务" v-model="query" clearable placeholder="搜索工单、任务号或处理人" />
        </div>
        <div class="lanes">
          <section v-for="lane in taskLanes" :key="lane.stage">
            <h3>{{ lane.stage }} <small>{{ lane.tickets.length }}</small></h3>
            <p class="lane-instruction">{{ lane.hint }}</p>
            <article v-for="t in lane.tickets" :key="t.id" class="task ticket-list-row" @click="openTicketRow">
              <TicketLink :id="t.id">{{ t.title }}</TicketLink>
              <small class="task-reference">{{ t.id }} · {{ t.task?.id }}</small>
              <span><b class="task-label">验收标准</b>{{ t.task?.criteria || '见工单详情' }}</span>
              <span v-if="rework(t)"><b class="task-label">退回原因</b>{{ reason(latest(t, ['退回研发', '原范围退回研发'])) }}</span>
              <span v-else-if="lane.stage === '测试复验'"><b class="task-label">修改说明</b>{{ reason(latest(t, ['提交复验'])) }}</span>
              <div class="task-footer">
                <small>当前处置人 · {{ currentHandler(t) }}</small>
                <TicketActions :ticket="t" :prominent="lane.actions" @act="$emit('act', t.id, $event)" />
              </div>
            </article>
            <p v-if="!lane.tickets.length" class="empty">{{ query || taskFilter === '需返修' ? '没有匹配的任务' : '暂无' + lane.stage + '任务' }}</p>
          </section>
        </div>
        <div class="handoff-links">
          <RouterLink to="/feedback/releases">查看待发布工单</RouterLink>
          <RouterLink to="/feedback/deliveries">查看发布结果</RouterLink>
        </div>
      </template>

      <template v-else>
        <div class="filters">
          <template v-if="page === 'releases'">
            <button :aria-pressed="!showJournal" @click="showJournal = false">待登记发布 <small>{{ rows.length }}</small></button>
            <button :aria-pressed="showJournal" @click="showJournal = true">版本发布记录</button>
          </template>
          <label v-if="page === 'inbox'"
            >收件范围
            <select class="feedback-select" v-model="inboxScope">
              <option>待初筛</option>
              <option>待补充</option>
              <option>等待二级接单</option>
              <option>待渠道回访</option>
              <option>全部收件</option>
            </select></label
          >
          <button v-for="f in filters" :key="f" :aria-pressed="active === f" @click="active = f">
            {{ f }}
            <small>{{
              f === '全部' ? rows.length : rows.filter((t) => bucket(t) === f).length
            }}</small>
          </button>
          <el-input
            v-model="query"
            clearable
            aria-label="搜索本页记录"
            :placeholder="page === 'releases' || page === 'deliveries' ? '搜索工单、版本或处理人' : '标题、编号、经办人或渠道'"
          />
        </div>
        <ReleaseJournal v-if="page === 'releases' && showJournal" :query="query" />
        <div v-else class="scroll">
          <table class="case-table">
            <thead>
              <tr>
                <th>反馈事项</th>
                <th v-for="c in columns" :key="c.label">{{ c.label }}</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="t in results" :key="t.id" class="ticket-list-row" @click="openTicketRow">
                <td>
                  <TicketLink :id="t.id">{{ t.title }}</TicketLink
                  ><small>{{ t.id }} · {{ t.source }}</small>
                  <button
                    v-if="fileCount(t)"
                    class="link material-link"
                    @click="$emit('open', t.id, 'materials')"
                  >
                    {{ fileCount(t) }} 份附件
                  </button>
                </td>
                <td v-for="c in columns" :key="c.label" :data-label="c.label">
                  <span
                    v-if="c.label === '处理阶段' || c.label === '我的责任'"
                    class="stage-label"
                    >{{ c.value(t) }}</span
                  >
                  <strong
                    v-else-if="c.label === '处理期限'"
                    :class="{ overdue: dueTime(t) < now.getTime() && t.stage !== '已结案' }"
                    >{{ c.value(t) }}</strong
                  >
                  <template v-else>{{ c.value(t) }}</template>
                </td>
                <td>
                  <TicketActions
                    v-if="canActInQueue(t)"
                    :ticket="t"
                    :prominent="page === 'deliveries' ? ['确认并关闭', '退回研发'] : page === 'releases' ? ['登记发布'] : undefined"
                    @act="$emit('act', t.id, $event)"
                  />
                  <TicketLink v-else :id="t.id">查看原单</TicketLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <el-empty v-if="!results.length && !(page === 'releases' && showJournal)" :description="emptyMessage" :image-size="48" />
      </template>
    </div>
    <el-dialog
      class="feedback-dialog"
      v-model="groupDialog"
      title="归并候选问题"
      width="min(540px,92vw)"
      destroy-on-close
    >
      <form @submit.prevent="saveGroup">
        <p>不同客户反馈同一问题时可关联核实。各原单保留自己的跟进人和回访结果。</p>
        <label
          >归入问题<select v-model="groupTarget" class="feedback-select">
            <option value="">新建候选问题</option>
            <option v-for="g in session.groups" :key="g.id" :value="g.id">
              {{ g.id }} · {{ g.title }}
            </option>
          </select></label
        >
        <label v-if="!groupTarget"
          >候选问题名称<input v-model.trim="groupTitle" required maxlength="100"
        /></label>
        <fieldset>
          <legend>
            {{ groupTarget ? '选择要追加的来源反馈' : '选择至少两条尚未归并的来源反馈' }}
          </legend>
          <label v-for="t in freeTickets" :key="t.id" class="check"
            ><input v-model="groupIds" type="checkbox" :value="t.id" />{{ t.id }} ·
            {{ t.title }}</label
          >
        </fieldset>
        <div class="footer">
          <el-button @click="groupDialog = false">取消</el-button
          ><el-button type="primary" native-type="submit" :disabled="!canGroup">保存归并</el-button>
        </div>
      </form>
    </el-dialog>

  </section>
</template>

<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import { openTicketRow } from './ticketRow'
import TicketActions from './TicketActions.vue'

import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'

import { computed, ref, watch } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { staff, dueText, dueTime } from './desk'
import { stageLabel, currentTier, tierNames, type Ticket } from './prototype'
import { useFeedbackSession } from './session'
import { excerpt, fileCount } from './materials'
import {
  latest,
  reason,
  ownerLabel,
  currentHandler,
  workRole,
  rework,
  returnedDelivery
} from './queueFacts'
import ReviewDesk from './ReviewDesk.vue'
import ReleaseJournal from './ReleaseJournal.vue'
import { feedbackPages, type FeedbackPage } from './pages'
type Section = Exclude<FeedbackPage, 'settings' | 'reports' | 'management' | 'workbench'>
const props = defineProps<{ page: Section }>()
const emit = defineEmits<{
  open: [id: string, tab?: 'materials' | 'history']
  intake: []
  act: [id: string, label: string]
}>()
const session = useFeedbackSession()
const now = ref(new Date())
useIntervalFn(() => {
  now.value = new Date()
}, 30_000)
const purpose: Record<Section, string> = {
  work: '待我接单、办理或补充材料',
  inbox: '一级 · 判断影响，决定是否送评或核实',
  triage: '二级 · 核实影响、归并同类问题',
  reviews: '产品评估人核对问题与影响，决定交研发、退回补证或由业务处理。',
  tasks: '研发提交修改，测试按验收标准复验。通过后交发布组。',
  releases: '发布组在版本生效后登记版本号和覆盖范围，登记人继续确认发布结果。',
  deliveries: '交付人按版本和验收标准核对原问题，已解决就关闭，仍可复现就退回研发。'
}
const pageTitle = computed(() => feedbackPages.find((p) => p.key === props.page)!.title)
const { workPerson: person } = storeToRefs(session)
const compareId = ref(''),
  taskFilter = ref('进行中'),
  inboxScope = ref('待初筛'),
  query = ref(''),
  active = ref('全部'),
  showJournal = ref(false)

const groupDialog = ref(false),
  groupTarget = ref(''),
  groupTitle = ref(''),
  groupIds = ref<string[]>([])
const lanes = [
  { stage: '研发修改', hint: '修复后提交测试。已完成验证并可交付的修复，可直接交付。', actions: ['提交复验', '交付已验证修复'] },
  { stage: '测试复验', hint: '能通过验收就交给发布组，仍可复现就退回研发。', actions: ['复验通过', '退回研发'] }
]
const activeTasks = computed(() => session.tickets
  .filter(t => lanes.some(lane => lane.stage === t.stage) && searchMatches(t))
  .sort((a, b) => dueTime(a) - dueTime(b)))
const reworkTasks = computed(() => activeTasks.value.filter(rework))
const taskFilters = computed(() => [
  { label: '进行中', count: activeTasks.value.length },
  { label: '需返修', count: reworkTasks.value.length }
])
const taskLanes = computed(() => {
  const tickets = taskFilter.value === '需返修' ? reworkTasks.value : activeTasks.value
  return lanes.map(lane => ({ ...lane, tickets: tickets.filter(t => t.stage === lane.stage) }))
})
const groupName = (t: Ticket) =>
  session.groups.find((g) => g.ids.includes(t.id))?.title || '尚未归并'
const freeTickets = computed(() =>
  session.tickets.filter(
    (t) => !t.resolution?.duplicateOf && !session.groups.some((g) => g.ids.includes(t.id))
  )
)
watch(groupDialog, (open) => {
  if (open) {
    groupTarget.value = ''
    groupTitle.value = ''
    groupIds.value = []
  }
})
const existingGroup = computed(() => session.groups.find((g) => g.id === groupTarget.value))
const canGroup = computed(
  () =>
    (existingGroup.value
      ? groupIds.value.length > 0
      : !!groupTitle.value && groupIds.value.length >= 2) &&
    groupIds.value.every((id) => freeTickets.value.some((t) => t.id === id))
)
async function saveGroup() {
  if (!canGroup.value) return
  if (
    await session.perform('group', {
      target: groupTarget.value,
      title: groupTitle.value,
      ids: groupIds.value
    })
  )
    groupDialog.value = false
}
const department = computed(() => staff.find((s) => s.name === person.value)?.team || '')
function relation(t: Ticket) {
  const role = workRole(t, person.value, department.value)
  return role === '待我补充' && dueTime(t) <= now.value.getTime() ? '补充跟进已到期' : role
}
function searchMatches(t: Ticket) {
  return [
    t.id,
    t.title,
    t.owner,
    t.team,
    t.contactOwner,
    t.source,
    t.task?.id,
    t.target?.member,
    t.target?.team,
    t.awaitingInfo?.collector,
    t.release?.version
  ]
    .join(' ')
    .toLowerCase()
    .includes(query.value.trim().toLowerCase())
}
function bucket(t: Ticket) {
  if (props.page === 'inbox') return t.source
  if (props.page === 'work') return relation(t)
  if (props.page === 'deliveries') {
    if (t.stage === '已结案') return '已关闭'
    if (returnedDelivery(t)) return '已退回研发'
  }
  return stageLabel(t)
}
const rows = computed(() =>
  session.tickets.filter((t) => {
    switch (props.page) {
      case 'inbox':
        if (inboxScope.value === '全部收件') return true
        if (inboxScope.value === '待补充') return !!t.awaitingInfo
        if (t.awaitingInfo) return false
        if (inboxScope.value === '等待二级接单') return t.stage === '待接单' && currentTier(t) === 1
        return t.stage === (inboxScope.value === '待渠道回访' ? '渠道回访' : '一线初筛')
      case 'work':
        return !!relation(t)
      case 'triage':
        return ['待接单', '业务分流', '专项核实'].includes(t.stage)
      case 'releases':
        return t.stage === '待发布'
      case 'deliveries':
        return t.stage === '待确认发布结果' || !!t.release
      default:
        return false
    }
  })
)
const filters = computed(() => {
  if (props.page === 'releases') return []
  if (props.page === 'deliveries') return ['待确认发布结果', '已退回研发', '已关闭', '全部']
  return ['全部', ...new Set(rows.value.map(bucket))]
})
watch(() => props.page, page => {
  active.value = page === 'deliveries' ? '待确认发布结果' : '全部'
  showJournal.value = false
  taskFilter.value = '进行中'
  query.value = ''
}, { immediate: true })
watch(filters, items => {
  if (items.length && !items.includes(active.value)) active.value = items[0]
})
const emptyMessage = computed(() => {
  if (query.value.trim()) return '没有匹配的工单'
  if (props.page === 'releases') return '暂无待发布工单。测试复验通过后会出现在这里。'
  if (props.page === 'deliveries' && active.value === '待确认发布结果') return '暂无待确认的工单。登记发布或交付已验证的修复后会出现在这里。'
  return '当前条件下没有记录'
})
const results = computed(() =>
  rows.value
    .filter((t) => (active.value === '全部' || active.value === bucket(t)) && searchMatches(t))
    .sort((a, b) => (props.page === 'work' || props.page === 'releases' || (props.page === 'deliveries' && active.value === '待确认发布结果') ? dueTime(a) - dueTime(b) : 0))
)
type Column = { label: string; value: (t: Ticket) => string }
const deadline: Column = { label: '处理期限', value: t => dueText(t, now.value.getTime()) }
const stage: Column = { label: '处理阶段', value: stageLabel }
const handler: Column = { label: '当前处置人', value: currentHandler }
const cols: Record<Section, Column[]> = {
  inbox: [
    { label: '渠道原话', value: (t) => excerpt(t.quote, 90) },
    { label: '渠道跟进人', value: (t) => t.contactOwner },
    handler,
    { label: '登记时间', value: (t) => t.logs[0]?.at || '未登记' },
    stage
  ],
  work: [
    {
      label: '我的责任',
      value: (t) => (t.awaitingInfo ? relation(t) + ' · ' + t.awaitingInfo.question : relation(t))
    },
    handler,
    { label: '责任层级 / 阶段', value: (t) => tierNames[currentTier(t)] + ' · ' + stageLabel(t) },
    deadline
  ],
  triage: [
    handler,
    { label: '候选问题', value: groupName },
    {
      label: '核实依据',
      value: (t) =>
        excerpt(reason(latest(t, ['升级到业务组', '请二级专项协查', '退回补证'])) || t.quote, 95)
    },
    {
      label: '接手方 / 接收资格',
      value: (t) =>
        t.target
          ? [t.target.team, t.target.job, t.target.grade, t.target.member || '部门队列'].join(' · ')
          : ownerLabel(t)
    },
    stage
  ],
  reviews: [],
  tasks: [],
  releases: [
    { label: '测试结论', value: t => reason(latest(t, ['复验通过'])) || '见测试记录' },
    handler,
    deadline
  ],
  deliveries: [
    { label: '发布版本与范围', value: t => t.release ? t.release.version + ' · ' + t.release.scope : '未登记版本' },
    { label: '核对依据', value: t => t.task?.criteria || excerpt(t.quote, 100) },
  ]
}
const confirmation: Column = {
  label: '确认结果',
  value: t => t.resolution?.evidence || (returnedDelivery(t)
    ? '已退回研发 · ' + reason(latest(t, ['退回研发', '原范围退回研发']))
    : stageLabel(t))
}
const closedBy: Column = { label: '关闭人', value: t => t.resolution?.actor || latest(t, ['确认并关闭', '确认解决', '终止并关闭', '标记重复登记'])?.actor || '未记录' }
const columns = computed(() => props.page === 'deliveries'
  ? [...cols.deliveries, active.value === '已关闭' ? closedBy : handler,
      active.value === '待确认发布结果' ? deadline : confirmation]
  : cols[props.page])
function canActInQueue(t: Ticket) {
  if (!session.actionsFor(t).length) return false
  switch (props.page) {
    case 'work':
      return !!relation(t) && relation(t) !== '等待对方接单'
    case 'inbox':
      return !!t.awaitingInfo || t.stage === '渠道回访' || t.stage === '一线初筛'
    case 'releases':
      return t.stage === '待发布'
    case 'deliveries':
      return t.stage === '待确认发布结果'
    case 'triage':
      return true
    default:
      return false
  }
}
</script>
<style scoped src="./module.css"></style>
