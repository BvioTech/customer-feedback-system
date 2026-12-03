<template>
  <section class="module" :aria-label="pageTitle">
    <header>
      <div>
        <h2>{{ pageTitle }}</h2>
        <p>{{ purpose[page] }}</p>
      </div>
      <el-button v-if="page === 'inbox'" type="primary" @click="$emit('intake')"
        >登记反馈</el-button
      >
      <el-button v-if="page === 'triage'" type="primary" @click="groupDialog = true"
        >归并候选问题</el-button
      >
      <label v-if="page === 'work'"
        >演练员工
        <select v-model="person">
          <option v-for="s in staff" :key="s.name">{{ s.name }}</option>
        </select></label
      >
    </header>

    <div v-if="page === 'triage'" class="group-list">
      <div v-for="g in session.groups" :key="g.id" class="summary">
        <strong>{{ g.id }} · {{ g.title }}</strong>
        <div class="links">
          <button v-for="id in g.ids" :key="id" @click="$emit('open', id)">{{ id }}</button>
        </div>
      </div>
    </div>

    <div v-if="page === 'tasks'" class="lanes">
      <section v-for="lane in lanes" :key="lane">
        <h3>
          {{ lane }} <small>{{ laneRows(lane).length }}</small>
        </h3>
        <button v-for="t in laneRows(lane)" :key="t.id" class="task" @click="$emit('open', t.id)">
          <small>{{ t.task?.id }} · {{ t.id }}</small
          ><strong>{{ t.title }}</strong> <span>验收标准 · {{ t.task?.criteria }}</span
          ><small>处理人　{{ t.owner }}</small>
        </button>
        <p v-if="!laneRows(lane).length" class="empty">暂无任务</p>
      </section>
    </div>

    <template v-else>
      <div class="filters">
        <label v-if="page === 'inbox'"
          >收件范围
          <select v-model="inboxScope">
            <option>待初筛</option>
            <option>全部收件</option>
          </select></label
        >
        <button v-for="f in filters" :key="f" :aria-pressed="active === f" @click="active = f">
          {{ f }}
        </button>
        <el-input
          v-model="query"
          clearable
          aria-label="搜索本页记录"
          placeholder="搜索标题、编号"
        />
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>反馈事项</th>
              <th v-for="c in columns" :key="c.label">{{ c.label }}</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in results" :key="t.id">
              <td>
                <button class="link" @click="$emit('open', t.id)">{{ t.title }}</button
                ><small>{{ t.id }} · {{ t.source }}</small>
              </td>
              <td v-for="c in columns" :key="c.label">{{ c.value(t) }}</td>
              <td>
                <el-button size="small" @click="$emit('open', t.id)">{{ rowAction(t) }}</el-button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-empty v-if="!results.length" description="当前条件下没有记录" :image-size="48" />
    </template>

    <el-dialog v-model="groupDialog" title="归并候选问题" width="min(540px,92vw)" destroy-on-close>
      <form @submit.prevent="saveGroup">
        <label>候选问题名称<input v-model.trim="groupTitle" required maxlength="100" /></label>
        <fieldset>
          <legend>选择至少两条尚未归并的来源反馈</legend>
          <label v-for="t in freeTickets" :key="t.id" class="check"
            ><input v-model="groupIds" type="checkbox" :value="t.id" />{{ t.id }} ·
            {{ t.title }}</label
          >
        </fieldset>
        <div class="footer">
          <el-button @click="groupDialog = false">取消</el-button
          ><el-button
            type="primary"
            native-type="submit"
            :disabled="!groupTitle || groupIds.length < 2"
            >保存归并</el-button
          >
        </div>
      </form>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { staff, dueText } from './desk'
import { currentTier, eventTime, tierNames, type Ticket } from './prototype'
import { useFeedbackSession } from './session'
import { excerpt } from './materials'
import { useUserStore } from '@/stores/user'
import { feedbackPages, type FeedbackPage } from './pages'
type Section = Exclude<FeedbackPage, 'settings' | 'reports' | 'workbench'>
const props = defineProps<{ page: Section }>()
defineEmits<{ open: [id: string]; intake: [] }>()
const session = useFeedbackSession()
const employee = useUserStore()
const purpose: Record<Section, string> = {
  work: '按当前责任人和接收资格查看需要办理的工单。',
  inbox: '登记原渠道反馈，查看原话与跟进人。',
  triage: '比对原始案例，核实影响并归并同一问题。',
  reviews: '对照原始反馈、影响和验收条件决定是否投入研发。',
  tasks: '按修改、复验和交付阶段查看已批准的研发任务。',
  releases: '核对待发布任务、已生效版本和适用范围。',
  deliveries: '按原路径验收，回到原渠道逐单记录结果。'
}
const pageTitle = computed(() => feedbackPages.find((p) => p.key === props.page)?.title)
const person = ref('林悦'),
  inboxScope = ref('待初筛'),
  query = ref(''),
  active = ref('全部')
const groupDialog = ref(false),
  groupTitle = ref(''),
  groupIds = ref<string[]>([])
const lanes = ['研发修改', '测试复验', '待发布', '已交付']
function laneRows(lane: string) {
  return session.tickets.filter(
    (t) =>
      t.task &&
      (lane === '已交付'
        ? !!t.release && !['研发修改', '测试复验', '待发布'].includes(t.stage)
        : t.stage === lane)
  )
}
const groupName = (t: Ticket) =>
  session.groups.find((g) => g.ids.includes(t.id))?.title || '尚未归并'
const freeTickets = computed(() =>
  session.tickets.filter((t) => !session.groups.some((g) => g.ids.includes(t.id)))
)
watch(groupDialog, (open) => {
  if (open) {
    groupTitle.value = ''
    groupIds.value = []
  }
})
function saveGroup() {
  if (
    !groupTitle.value ||
    groupIds.value.length < 2 ||
    !groupIds.value.every((id) => freeTickets.value.some((t) => t.id === id))
  )
    return
  const group = {
    id: 'P-' + String(session.groups.length + 1).padStart(2, '0'),
    title: groupTitle.value,
    ids: [...groupIds.value]
  }
  const event = {
    at: eventTime(),
    action: '归并候选问题',
    actor: employee.username || '内部员工',
    detail: group.id + ' · ' + group.title + ' ｜ ' + group.ids.join('、')
  }
  for (const ticket of freeTickets.value.filter((t) => group.ids.includes(t.id)))
    ticket.logs.push({ ...event, tier: currentTier(ticket) })
  session.groups.push(group)
  groupDialog.value = false
}
function mine(t: Ticket) {
  const recipient = staff.find((s) => s.name === person.value)
  if (t.stage === '已结案' || !recipient) return false
  if (t.owner === person.value || (t.owner.endsWith('值班') && t.team === recipient.team))
    return true
  return (
    t.target?.team === recipient.team &&
    t.target.job === recipient.job &&
    (t.target.grade === '不限' || t.target.grade === recipient.grade) &&
    (!t.target.member || t.target.member === person.value)
  )
}
const rows = computed(() =>
  session.tickets.filter((t) => {
    switch (props.page) {
      case 'inbox':
        return inboxScope.value === '全部收件' || t.stage === '一线初筛'
      case 'work':
        return mine(t)
      case 'triage':
        return ['待接单', '业务分流', '专项核实'].includes(t.stage)
      case 'reviews':
        return t.stage === '待评估' || t.logs.some((e) => e.action === '提交评估')
      case 'releases':
        return t.stage === '待发布' || !!t.release
      case 'deliveries':
        return ['结果回传', '渠道回访', '已结案'].includes(t.stage)
      default:
        return false
    }
  })
)
const filters = computed(() => [
  '全部',
  ...new Set(rows.value.map((t) => (props.page === 'inbox' ? t.source : t.stage)))
])
watch(filters, (items) => {
  if (!items.includes(active.value)) active.value = '全部'
})
const results = computed(() =>
  rows.value.filter(
    (t) =>
      (active.value === '全部' || active.value === (props.page === 'inbox' ? t.source : t.stage)) &&
      (t.id + t.title).toLowerCase().includes(query.value.trim().toLowerCase())
  )
)
type Column = { label: string; value: (t: Ticket) => string }
const stage: Column = { label: '处理阶段', value: (t) => t.stage }
const cols: Record<Section, Column[]> = {
  inbox: [
    { label: '渠道原话', value: (t) => excerpt(t.quote, 90) },
    { label: '渠道跟进人', value: (t) => t.contactOwner },
    stage
  ],
  work: [
    { label: '责任层级', value: (t) => tierNames[currentTier(t)] },
    stage,
    { label: '处理期限', value: (t) => dueText(t, Date.now()) }
  ],
  triage: [
    { label: '候选问题', value: groupName },
    { label: '优先级', value: (t) => t.priority },
    stage
  ],
  reviews: [
    { label: '候选问题', value: groupName },
    {
      label: '评估依据',
      value: (t) =>
        t.logs
          .filter((e) => e.action === '提交评估')
          .slice(-1)[0]
          ?.detail.split(' ｜ ')[0] || t.quote
    },
    {
      label: '决定 / 验收标准',
      value: (t) =>
        t.task
          ? '已批准 · ' + t.task.criteria
          : t.logs.some((e) => e.action === '转业务处置')
            ? '转业务处置'
            : t.stage
    }
  ],
  tasks: [],
  releases: [
    { label: '研发任务', value: (t) => t.task?.id || '—' },
    {
      label: '版本 / 生效范围',
      value: (t) => (t.release ? t.release.version + ' · ' + t.release.scope : '待登记')
    },
    stage
  ],
  deliveries: [
    {
      label: '交付内容',
      value: (t) =>
        t.release
          ? t.release.version + ' · ' + t.release.scope
          : t.logs
              .filter((e) => ['转业务处置', '登记处理办法'].includes(e.action))
              .slice(-1)[0]
              ?.detail.split(' ｜ ')[0] || '待登记'
    },
    { label: '当前接手方', value: (t) => t.team + ' · ' + t.owner },
    {
      label: '回访结果',
      value: (t) => (t.resolution ? t.resolution.category + ' · ' + t.resolution.evidence : t.stage)
    }
  ]
}
const columns = computed(() => cols[props.page])
function rowAction(t: Ticket) {
  if (props.page === 'reviews' && t.stage === '待评估') return '办理评估'
  if (props.page === 'releases' && t.stage === '待发布') return '登记发布'
  if (props.page === 'deliveries')
    return t.stage === '已结案' ? '查关闭依据' : t.stage === '结果回传' ? '办理验收' : '登记回访'
  return '查看原单'
}
</script>
<style scoped src="./module.css"></style>
