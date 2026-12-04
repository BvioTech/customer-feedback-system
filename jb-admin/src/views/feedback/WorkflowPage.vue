<template>
  <section class="module process-page" :data-page="page" :aria-label="pageTitle">
    <PageHeading :title="pageTitle" :description="purpose[page]" :icon="feedbackIcons[page]">
      <el-button v-if="page === 'inbox'" type="primary" @click="$emit('intake')"
        >新建工单</el-button
      >
      <el-button v-if="page === 'triage'" type="primary" @click="groupDialog = true"
        >归并候选问题</el-button
      >
      <label v-if="page === 'work'"
        >演练员工
        <select class="feedback-select" v-model="person">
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
      <template v-else-if="page === 'tasks'"
        ><div class="filters">
          <button
            v-for="f in ['全部任务', '需返修', '有复验记录']"
            :key="f"
            :aria-pressed="taskFilter === f"
            @click="taskFilter = f"
          >
            {{ f }}</button
          ><el-input
            aria-label="搜索研发任务"
            v-model="query"
            clearable
            placeholder="任务号、标题、经办人"
          />
        </div>
        <div class="lanes">
          <section v-for="lane in lanes" :key="lane">
            <h3>
              {{ lane }} <small>{{ laneRows(lane).length }}</small>
            </h3>
            <article
              v-for="t in laneRows(lane)"
              :key="t.id"
              class="task ticket-list-row"
              @click="openTicketRow"
            >
              <small>{{ t.task?.id }} · {{ t.id }}</small
              ><TicketLink :id="t.id">{{ t.title }}</TicketLink>
              <span>验收标准 · {{ t.task?.criteria }}</span>
              <span v-if="latest(t, ['退回研发', '原范围退回研发', '复验通过', '提交复验'])"
                >最近复验 ·
                {{
                  excerpt(
                    reason(latest(t, ['退回研发', '原范围退回研发', '复验通过', '提交复验'])),
                    85
                  )
                }}</span
              >
              <small>{{ ownerLabel(t) }} · {{ fileCount(t) }} 份附件</small>
              <TicketActions
                v-if="lane !== '已交付'"
                :ticket="t"
                @act="$emit('act', t.id, $event)"
              />
            </article>
            <p v-if="!laneRows(lane).length" class="empty">暂无任务</p>
          </section>
        </div></template
      >

      <template v-else>
        <ReleaseJournal v-if="page === 'releases'" />
        <div class="filters">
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
            placeholder="标题、编号、经办人或渠道"
          />
        </div>
        <div class="scroll">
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
                  <ol
                    v-if="
                      page === 'deliveries' &&
                      c.label === '回传路径 / 回访人' &&
                      t.stage === '结果回传'
                    "
                    class="relay"
                  >
                    <li
                      v-for="(team, i) in [...t.returnPath].reverse()"
                      :key="i"
                      :class="{ here: t.returnPath.length - 1 - i === t.returnStep }"
                    >
                      {{ team
                      }}<small>{{
                        t.returnPath.length - 1 - i > t.returnStep
                          ? '已验收'
                          : t.returnPath.length - 1 - i === t.returnStep
                            ? '当前验收'
                            : i === t.returnPath.length - 1
                              ? '待回访'
                              : '待验收'
                      }}</small>
                    </li>
                  </ol>
                  <span
                    v-else-if="c.label === '处理阶段' || c.label === '我的责任'"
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
                  <el-button
                    v-if="page === 'inbox' && !t.awaitingInfo && t.stage === '一线初筛'"
                    size="small"
                    @click="readIncoming(t)"
                    >办理初筛</el-button
                  >
                  <TicketActions
                    v-else-if="canActInQueue(t)"
                    :ticket="t"
                    :person="page === 'work' ? person : undefined"
                    @act="$emit('act', t.id, $event, page === 'work' ? person : undefined)"
                  />
                  <TicketLink v-else :id="t.id">查看原单</TicketLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <el-empty v-if="!results.length" description="当前条件下没有记录" :image-size="48" />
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
    <el-drawer v-model="reading" title="初筛来件" size="min(570px,94vw)" destroy-on-close>
      <section v-if="incoming" class="inbox-reader">
        <small>{{ incoming.id }} · {{ incoming.source }} · {{ incoming.logs[0]?.at }}</small>
        <h3>{{ incoming.title }}</h3>
        <p class="original">{{ incoming.quote }}</p>
        <p><strong>渠道跟进人</strong>　{{ incoming.contactOwner }}</p>
        <p v-if="incoming.context?.impact">
          <strong>实际影响</strong>　{{ incoming.context.impact }}
        </p>
        <button class="link" @click="$emit('open', incoming.id, 'materials')">
          查看完整反馈与材料（{{ fileCount(incoming) }} 份附件）
        </button>
        <div class="reader-actions">
          <h4>初筛处置</h4>
          <el-button
            v-for="(a, i) in availableActions(incoming)"
            :key="a.label"
            :type="i === 0 ? 'primary' : 'default'"
            @click="actOnIncoming(a.label)"
            >{{ a.label }}</el-button
          >
        </div>
      </section>
    </el-drawer>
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
import {
  stageLabel,
  availableActions,
  currentTier,
  eventTime,
  tierNames,
  type Ticket
} from './prototype'
import { useFeedbackSession } from './session'
import { excerpt, fileCount } from './materials'
import {
  latest,
  reason,
  ownerLabel,
  workRole,
  rework,
  returnRoute,
  returnedDelivery
} from './queueFacts'
import ReviewDesk from './ReviewDesk.vue'
import ReleaseJournal from './ReleaseJournal.vue'
import { useUserStore } from '@/stores/user'
import { feedbackPages, type FeedbackPage } from './pages'
type Section = Exclude<FeedbackPage, 'settings' | 'reports' | 'management' | 'workbench'>
const props = defineProps<{ page: Section }>()
const emit = defineEmits<{
  open: [id: string, tab?: 'materials' | 'history']
  intake: []
  act: [id: string, label: string, actor?: string]
}>()
const session = useFeedbackSession()
const employee = useUserStore()
const now = ref(new Date())
useIntervalFn(() => {
  now.value = new Date()
}, 30_000)
const purpose: Record<Section, string> = {
  work: '按当前责任人和接收资格查看需要办理的工单。',
  inbox: '登记原渠道反馈，查看原话与跟进人。',
  triage: '比对原始案例，核实影响并归并同一问题。',
  reviews: '对照原始反馈、影响和验收条件决定是否投入研发。',
  tasks: '按修改、复验和交付阶段查看已批准的研发任务。',
  releases: '核对待发布任务、已生效版本和适用范围。',
  deliveries: '按原路径验收，回到原渠道逐单记录结果。'
}
const pageTitle = computed(() => feedbackPages.find((p) => p.key === props.page)!.title)
const { workPerson: person } = storeToRefs(session)
const compareId = ref(''),
  taskFilter = ref('全部任务'),
  inboxScope = ref('待初筛'),
  query = ref(''),
  active = ref('全部')
const reading = ref(false),
  inboxId = ref('')
const incoming = computed(() => session.tickets.find((t) => t.id === inboxId.value))
const groupDialog = ref(false),
  groupTarget = ref(''),
  groupTitle = ref(''),
  groupIds = ref<string[]>([])
const lanes = ['研发修改', '测试复验', '待发布', '已交付']
function laneRows(lane: string) {
  return session.tickets.filter(
    (t) =>
      t.task &&
      searchMatches(t) &&
      (taskFilter.value === '全部任务' ||
        (taskFilter.value === '需返修' ? rework(t) : !!latest(t, ['复验通过', '退回研发']))) &&
      (lane === '已交付'
        ? !t.resolution?.stoppedAt &&
          !!t.release &&
          !['研发修改', '测试复验', '待发布'].includes(t.stage)
        : t.stage === lane)
  )
}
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
function saveGroup() {
  if (!canGroup.value) return
  const group = existingGroup.value || {
    id: 'P-' + String(session.groups.length + 1).padStart(2, '0'),
    title: groupTitle.value,
    ids: [] as string[]
  }
  group.ids.push(...groupIds.value)
  const event = {
    at: eventTime(),
    action: '归并候选问题',
    actor: employee.username || '内部员工',
    detail: group.id + ' · ' + group.title + ' ｜ 本次关联 ' + groupIds.value.join('、')
  }
  for (const ticket of session.tickets.filter((t) => group.ids.includes(t.id)))
    ticket.logs.push({ ...event, tier: currentTier(ticket) })
  if (!existingGroup.value) session.groups.push(group)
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
  if (props.page === 'deliveries' && returnedDelivery(t)) return '退回跟进'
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
        return t.stage === '待发布' || !!t.release
      case 'deliveries':
        return (
          !t.resolution?.stoppedAt &&
          (['结果回传', '渠道回访', '已结案'].includes(t.stage) || returnedDelivery(t))
        )
      default:
        return false
    }
  })
)
const filters = computed(() => ['全部', ...new Set(rows.value.map(bucket))])
watch(filters, (items) => {
  if (!items.includes(active.value)) active.value = '全部'
})
const results = computed(() =>
  rows.value
    .filter((t) => (active.value === '全部' || active.value === bucket(t)) && searchMatches(t))
    .sort((a, b) => (props.page === 'work' ? dueTime(a) - dueTime(b) : 0))
)
type Column = { label: string; value: (t: Ticket) => string }
const stage: Column = { label: '处理阶段', value: stageLabel }
const cols: Record<Section, Column[]> = {
  inbox: [
    { label: '渠道原话', value: (t) => excerpt(t.quote, 90) },
    { label: '渠道跟进人', value: (t) => t.contactOwner },
    { label: '登记时间', value: (t) => t.logs[0]?.at || '未登记' },
    stage
  ],
  work: [
    {
      label: '我的责任',
      value: (t) => (t.awaitingInfo ? relation(t) + ' · ' + t.awaitingInfo.question : relation(t))
    },
    {
      label: '当前责任 / 等待接收',
      value: (t) =>
        ownerLabel(t) +
        (t.target ? ' → ' + t.target.team + ' · ' + (t.target.member || t.target.job) : '')
    },
    { label: '责任层级 / 阶段', value: (t) => tierNames[currentTier(t)] + ' · ' + stageLabel(t) },
    { label: '处理期限', value: (t) => dueText(t, now.value.getTime()) }
  ],
  triage: [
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
    { label: '研发任务', value: (t) => t.task?.id || '—' },
    {
      label: '版本 / 生效范围',
      value: (t) => (t.release ? t.release.version + ' · ' + t.release.scope : '待登记')
    },
    {
      label: '测试结论',
      value: (t) => excerpt(reason(latest(t, ['复验通过', '退回研发'])) || '尚无复验结论', 90)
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
    { label: '回传路径 / 回访人', value: returnRoute },
    {
      label: '回访结果',
      value: (t) =>
        t.resolution
          ? t.resolution.category + ' · ' + t.resolution.evidence
          : returnedDelivery(t)
            ? '退回跟进 · ' + reason(latest(t, ['仍有问题', '原范围退回研发']))
            : t.stage
    }
  ]
}
const columns = computed(() => cols[props.page])
function readIncoming(ticket: Ticket) {
  inboxId.value = ticket.id
  reading.value = true
}
function actOnIncoming(label: string) {
  if (!incoming.value) return
  reading.value = false
  emit('act', incoming.value.id, label)
}
function canActInQueue(t: Ticket) {
  if (!availableActions(t).length) return false
  switch (props.page) {
    case 'work':
      return !!relation(t) && relation(t) !== '等待对方接单'
    case 'inbox':
      return !!t.awaitingInfo || t.stage === '渠道回访'
    case 'releases':
      return t.stage === '待发布'
    case 'deliveries':
      return ['结果回传', '渠道回访'].includes(t.stage) || returnedDelivery(t)
    case 'triage':
      return true
    default:
      return false
  }
}
</script>
<style scoped src="./module.css"></style>
