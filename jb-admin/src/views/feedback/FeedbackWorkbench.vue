<template>
  <main class="bench">
    <header v-if="!isTicket && section === 'workbench'" class="heading">
      <div>
        <h1>{{ feedbackPage('workbench').title }}</h1>
        <p>一级初筛 → 二级分析评估 → 三级研发处理 · 演练数据，刷新后重置</p>
      </div>
    </header>
    <DeskQueue
      v-if="!isTicket && section === 'workbench'"
      :tickets="tickets"
      @open="openTicket"
      @assign="openAssignment"
      @intake="openIntake"
    />
    <OperationsPage
      v-else-if="!isTicket && (section === 'reports' || section === 'settings')"
      :page="section"
      @open="openTicket"
    />
    <WorkflowPage
      v-else-if="!isTicket && workflowSection"
      :page="workflowSection"
      @open="openTicket"
      @intake="openIntake"
      @act="startFromQueue"
    />
    <el-empty v-if="isTicket && !selected" description="当前演练中没有这条工单"
      ><el-button @click="backToSource">返回列表</el-button></el-empty
    >
    <article v-if="selected" class="case" aria-label="反馈详情">
      <button class="back" @click="backToSource">← 返回{{ origin.title }}</button>
      <div class="case-heading">
        <div class="detail-head">
          <span
            >{{ selected.id }} · {{ selected.source }} ·
            {{ tierNames[currentTier(selected)] }}</span
          ><el-tag>{{ selected.stage }}</el-tag>
        </div>
        <h2>{{ selected.title }}</h2>
        <TicketLabels :key="selected.id" :ticket="selected" />
      </div>
      <CaseProgress :ticket="selected" />
      <div class="case-columns">
        <section class="detail panel">
          <div class="tabs">
            <button v-for="v in tabs" :key="v" :aria-pressed="tab === v" @click="tab = v">
              {{ v }}
            </button>
          </div>
          <template v-if="tab === '事项概览'">
            <h3>原始反馈</h3>
            <blockquote class="excerpt">{{ excerpt(selected.quote, 240) }}</blockquote>
            <el-button text type="primary" @click="showMaterial()"
              >查看完整反馈与材料（{{ fileCount(selected) }} 份附件）</el-button
            >
            <details v-if="linkedGroup || selected.task || selected.release">
              <summary>关联问题与研发记录</summary>
              <p v-if="linkedGroup">
                关联问题　{{ linkedGroup.id }} · {{ linkedGroup.title }}（{{
                  linkedGroup.ids.join('、')
                }}）
              </p>
              <section v-if="selected.release" class="pending">
                <strong>最近发布　{{ selected.release.version }}</strong>
                <p>生效范围　{{ selected.release.scope }}</p>
              </section>
              <section v-if="selected.task" class="pending">
                <strong>关联研发工作项　{{ selected.task.id }}</strong>
                <p>验收标准　{{ selected.task.criteria }}</p>
                <p>批准人　{{ selected.task.approvedBy }}</p>
              </section>
            </details>
            <section v-if="selected.resolution" class="pending">
              <strong>关闭依据 · {{ selected.resolution.category }}</strong>
              <p>{{ selected.resolution.evidence }}</p>
              <p>记录人　{{ selected.resolution.actor }}</p>
            </section>
          </template>
          <CaseMaterials v-if="tab === '反馈与材料'" :ticket="selected" :focus-id="materialFocus" />
          <template v-if="tab === '内部协作'"
            ><h3>添加内部备注</h3>
            <form @submit.prevent="addNote">
              <label
                >调查记录或待核事项<textarea
                  v-model.trim="memo"
                  required
                  rows="3"
                ></textarea></label
              ><el-button native-type="submit">记录备注</el-button>
            </form></template
          >
          <template v-if="tab === '流转历史'">
            <div class="history-views" role="group" aria-label="历史查看方式">
              <button
                v-for="view in historyViews"
                :key="view"
                :aria-pressed="historyView === view"
                @click="historyView = view"
              >
                {{ view }}
              </button>
            </div>
            <CaseEvents
              v-if="historyView === '按时间看经过'"
              :entries="selected.logs"
              filterable
              @material="showMaterial"
            />
            <CaseTiers v-else :ticket="selected" @material="showMaterial" />
          </template>
          <p v-if="tab === '事项概览' && visibleLog[0]" class="last-event">
            最近处置 · {{ visibleLog[0].action }} · {{ visibleLog[0].actor }}
            <el-button text type="primary" @click="tab = '流转历史'"
              >查看流转历史（{{ selected.logs.length }}）</el-button
            >
          </p>
          <template v-if="tab === '内部协作'"
            ><h3>协作记录</h3>
            <CaseEvents :entries="visibleLog" @material="showMaterial" />
            <el-empty v-if="!visibleLog.length" description="暂无协作记录" :image-size="44"
          /></template>
        </section>
        <aside class="detail panel case-side">
          <h3>{{ selected.stage === '已结案' ? '结案信息' : '办理这张工单' }}</h3>
          <div class="buttons">
            <el-button
              v-for="(action, i) in availableActions(selected)"
              :key="action.label"
              :type="i === 0 ? 'primary' : 'default'"
              @click="openAction(action)"
              >{{ action.label }}</el-button
            >
          </div>
          <dl>
            <div>
              <dt>原渠道跟进人</dt>
              <dd>{{ selected.contactOwner }}</dd>
            </div>
            <div>
              <dt>优先级</dt>
              <dd>{{ selected.priority }}</dd>
            </div>
          </dl>
          <el-button v-if="selected.stage !== '已结案'" @click="openAssignment(selected.id)"
            >人员指派</el-button
          >
          <div v-if="selected.target" class="pending">
            <strong>接单要求</strong>
            <p>{{ selected.target.job }} · {{ selected.target.grade }}</p>
            <p>{{ selected.target.expectedOutcome }}</p>
          </div>
        </aside>
      </div>
    </article>
    <el-dialog
      v-model="dialog"
      :title="mode === 'assign' ? '人员指派' : mode === 'action' ? activeAction?.label : '登记反馈'"
      width="min(580px,94vw)"
      destroy-on-close
    >
      <form @submit.prevent="submit">
        <template v-if="mode === 'assign' && assigned">
          <p class="context">{{ assigned.id }} · {{ assigned.target?.team || assigned.team }}</p>
          <label
            >指派给<select v-model="person" required>
              <option value="" disabled>选择部门成员</option>
              <option v-for="s in assignable(assigned)" :key="s.name" :value="s.name">
                {{ s.name }} · {{ s.job }} · {{ s.grade }}
              </option>
            </select></label
          >
          <p v-if="assigned.target" class="context">
            指派后等待接收人接单，当前责任人仍为 {{ assigned.owner }}。
          </p>
        </template>
        <template v-else-if="mode === 'action' && activeAction && selected">
          <p class="context">{{ selected.id }} · {{ selected.title }}</p>
          <label
            >操作人员（演练）<select v-model="actor" required>
              <option v-for="s in operators" :value="s.name" :key="s.name">
                {{ s.name }} · {{ s.team }} · {{ s.job }}
              </option>
            </select></label
          >
          <label
            >{{ activeAction.label === '批准进入研发' ? '批准理由' : activeAction.prompt
            }}<textarea v-model.trim="note" required rows="3" maxlength="1200"></textarea>
          </label>
          <template v-if="activeAction.next === '待接单'">
            <div class="form-grid">
              <label
                >接收部门<select v-model="team">
                  <option v-for="d in targetTeams" :key="d">{{ d }}</option>
                </select></label
              >
              <label
                >岗位类型<select v-model="job">
                  <option v-for="j in jobs" :key="j">{{ j }}</option>
                </select></label
              >
              <label
                >职级或资格<select v-model="grade">
                  <option>不限</option>
                  <option>高级</option>
                </select></label
              >
              <label>接单期限<input v-model="due" type="datetime-local" required /></label>
            </div>
            <label
              >接收人<select v-model="person">
                <option value="">进入部门队列</option>
                <option v-for="s in members(team, job, grade)" :key="s.name">{{ s.name }}</option>
              </select></label
            >
            <label
              >期望接收方完成什么<input v-model.trim="expectedOutcome" required maxlength="200"
            /></label>
          </template>
          <label v-if="activeAction.label === '批准进入研发'"
            >可验证的验收标准<input v-model.trim="criteria" required maxlength="320"
          /></label>
          <div v-if="activeAction.label === '登记发布'" class="form-grid">
            <label>发布版本<input v-model.trim="version" required maxlength="80" /></label
            ><label>生效范围<input v-model.trim="scope" required maxlength="200" /></label>
          </div>
          <p v-if="selected.task && selected.stage === '测试复验'" class="context">
            原验收标准　{{ selected.task.criteria }}
          </p>
          <label v-if="activeAction.label === '确认解决'"
            >解决类别<select v-model="category">
              <option>版本修复</option>
              <option>配置调整</option>
              <option>操作指导</option>
            </select></label
          >
          <FilePicker v-model="draftFiles" />
        </template>
        <template v-else>
          <div class="form-grid">
            <label
              >来源渠道<select v-model="channel">
                <option v-for="s in sources" :key="s">{{ s }}</option>
              </select></label
            >
            <label
              >优先级<select v-model="newPriority">
                <option>高</option>
                <option>中</option>
                <option>低</option>
              </select></label
            >
          </div>
          <label>反馈标题<input v-model.trim="title" required maxlength="100" /></label
          ><label
            >原始反馈<textarea
              v-model="note"
              required
              rows="6"
              placeholder="保留客户原话、事件经过或原会话中的多段说明"
            ></textarea>
          </label>
          <label
            >紧急程度<select v-model="newUrgency" aria-label="紧急程度">
              <option v-for="(label, key) in urgencyNames" :key="key" :value="key">
                {{ label }}
              </option>
            </select></label
          >
          <details class="context-fields">
            <summary>补充发生环境、影响与期望结果</summary>
            <label
              >发生环境与复现经过<textarea
                v-model.trim="intakeContext.environment"
                rows="3"
              ></textarea>
            </label>
            <label
              >实际影响<textarea v-model.trim="intakeContext.impact" rows="2"></textarea>
            </label>
            <label
              >期望结果<textarea v-model.trim="intakeContext.expectation" rows="2"></textarea>
            </label>
          </details>
          <FilePicker v-model="draftFiles" />
        </template>
        <div class="buttons footer">
          <el-button @click="dialog = false">取消</el-button
          ><el-button type="primary" native-type="submit">{{
            mode === 'assign' ? '确认指派' : '保存记录'
          }}</el-button>
        </div>
      </form>
    </el-dialog>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { feedbackPages, feedbackPage, type FeedbackPage } from './pages'
import { useFeedbackSession } from './session'
import OperationsPage from './OperationsPage.vue'
import WorkflowPage from './WorkflowPage.vue'
import { useUserStore } from '@/stores/user'
import DeskQueue from './DeskQueue.vue'
import CaseProgress from './CaseProgress.vue'
import CaseTiers from './CaseTiers.vue'
import CaseEvents from './CaseEvents.vue'
import CaseMaterials from './CaseMaterials.vue'
import TicketLabels from './TicketLabels.vue'
import FilePicker from './FilePicker.vue'
import { attachMaterials, blankContext, excerpt, fileCount } from './materials'
import { assign, assignable, members } from './desk'
import {
  applyAction,
  availableActions,
  currentTier,
  eventTime,
  makeTicket,
  tierNames,
  urgencyNames,
  type Urgency,
  type Action,
  type Ticket
} from './prototype'
const employee = useUserStore()
const route = useRoute(),
  router = useRouter(),
  session = useFeedbackSession()
session.enter(employee.username || 'demo')
const { tickets } = storeToRefs(session)
const sources = computed(() => session.channels.map((c) => c.name))
const section = computed(() => (route.meta.section as FeedbackPage) || 'workbench')
const workflowSection = computed(() => {
  const key = section.value
  return key === 'settings' || key === 'reports' || key === 'workbench' ? undefined : key
})
const isTicket = computed(() => route.name === 'FeedbackTicket')
const origin = computed(() =>
  route.query.origin === 'home'
    ? { key: 'home', title: '办理首页' }
    : feedbackPages.find((p) => p.key === route.query.origin) || feedbackPage('workbench')
)
const assignmentId = ref('')
const selected = computed(() => tickets.value.find((t) => t.id === route.params.id))
const linkedGroup = computed(() =>
  session.groups.find((g) => selected.value && g.ids.includes(selected.value.id))
)
const assigned = computed(() => tickets.value.find((t) => t.id === assignmentId.value))
const tabs = ['事项概览', '反馈与材料', '内部协作', '流转历史'],
  tab = ref(
    route.query.tab === 'materials'
      ? '反馈与材料'
      : route.query.tab === 'history'
        ? '流转历史'
        : tabs[0]
  ),
  memo = ref('')
const materialFocus = ref('')
const newUrgency = ref<Urgency>('unassessed')
const historyViews = ['按时间看经过', '按层级看处置'] as const
const historyView = ref<(typeof historyViews)[number]>('按时间看经过')
function showMaterial(id = '') {
  materialFocus.value = id
  tab.value = '反馈与材料'
}
const draftFiles = shallowRef<File[]>([]),
  intakeContext = ref(blankContext())
const visibleLog = computed(() => {
  const logs = [...(selected.value?.logs || [])].reverse()
  if (tab.value === '事项概览') return logs.slice(0, 1)
  return tab.value === '内部协作' ? logs.filter((e) => e.action === '内部备注') : logs
})
const dialog = ref(false),
  mode = ref<'intake' | 'assign' | 'action'>('intake'),
  activeAction = shallowRef<Action>()
const note = ref(''),
  actor = ref(''),
  team = ref(''),
  job = ref(''),
  grade = ref('不限'),
  due = ref(''),
  expectedOutcome = ref(''),
  person = ref(''),
  criteria = ref(''),
  version = ref(''),
  scope = ref(''),
  category = ref('版本修复')
const title = ref(''),
  channel = ref(sources.value[0]),
  newPriority = ref<Ticket['priority']>('中')
const targetTeams = computed(() =>
  selected.value?.stage === '业务分流' ? ['技术支持组'] : ['业务运营组', '结算运营组']
)
const jobs = computed(() => [...new Set(members(team.value).map((s) => s.job))])
const operators = computed(() => {
  const t = selected.value
  if (!t) return []
  if (t.target) return assignable(t).filter((s) => !t.target?.member || t.target.member === s.name)
  const pool = members(t.team)
  const owner = pool.find((s) => s.name === t.owner)
  return owner ? [owner] : pool
})
watch(team, () => {
  job.value = jobs.value[0] || ''
  person.value = ''
})
watch([job, grade], () => {
  person.value = ''
})
function openTicket(id: string, tab?: 'materials' | 'history') {
  router.push({ name: 'FeedbackTicket', params: { id }, query: { origin: section.value, tab } })
}
function startFromQueue(id: string, label: string, actor?: string) {
  session.pendingAction = { id, label, actor }
  openTicket(id)
}
onMounted(() => {
  const intent = session.pendingAction,
    t = selected.value
  if (!intent || !t || t.id !== intent.id) return
  session.pendingAction = undefined
  const action = availableActions(t).find((a) => a.label === intent.label)
  if (action) {
    openAction(action)
    if (intent.actor && operators.value.some((s) => s.name === intent.actor))
      actor.value = intent.actor
  }
})
function backToSource() {
  router.push(origin.value.key === 'home' ? '/index' : '/feedback/' + origin.value.key)
}
function openIntake() {
  draftFiles.value = []
  intakeContext.value = blankContext()
  mode.value = 'intake'
  title.value = ''
  note.value = ''
  newPriority.value = '中'
  newUrgency.value = 'unassessed'
  channel.value = sources.value[0]
  dialog.value = true
}
function openAssignment(id: string) {
  assignmentId.value = id
  mode.value = 'assign'
  person.value = ''
  dialog.value = true
}
function openAction(a: Action) {
  draftFiles.value = []
  activeAction.value = a
  mode.value = 'action'
  note.value = ''
  criteria.value = ''
  version.value = ''
  scope.value = ''
  expectedOutcome.value = ''
  person.value = ''
  grade.value = '不限'
  team.value = targetTeams.value[0]
  job.value = jobs.value[0] || ''
  category.value = selected.value?.task ? '版本修复' : '操作指导'
  const t = selected.value
  actor.value =
    operators.value.find((s) => s.name === t?.owner)?.name || operators.value[0]?.name || ''
  const defaultDate = new Date(Date.now() + 3600000)
  due.value = new Date(defaultDate.getTime() - defaultDate.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
  dialog.value = true
}
function addNote() {
  if (!selected.value || !memo.value) return
  selected.value.logs.push({
    at: eventTime(),
    tier: currentTier(selected.value),
    action: '内部备注',
    actor: employee.username || '内部员工',
    detail: memo.value
  })
  memo.value = ''
}
function submit() {
  if (mode.value === 'assign') {
    if (!assigned.value || !assign(assigned.value, person.value, employee.username || '内部员工'))
      return
  } else if (mode.value === 'action') {
    const a = activeAction.value,
      t = selected.value
    if (!a || !t || !operators.value.some((s) => s.name === actor.value)) return
    const dest = t.stage === '业务分流' ? '专项核实' : '业务分流'
    let evidence = note.value
    if (a.label === '批准进入研发') evidence += ' ｜ 验收标准 ' + criteria.value
    if (a.label === '确认解决') evidence += ' ｜ 解决类别 ' + category.value
    if (a.label === '登记发布')
      evidence += ' ｜ 版本 ' + version.value + ' ｜ 生效范围 ' + scope.value
    if (
      !applyAction(t, a, actor.value, evidence, {
        stage: dest,
        team: team.value,
        job: job.value,
        grade: grade.value,
        due: due.value,
        expectedOutcome: expectedOutcome.value,
        member: person.value || undefined
      })
    )
      return
    attachMaterials(
      t,
      t.logs[t.logs.length - 1],
      draftFiles.value.length ? note.value : '',
      draftFiles.value
    )
    if (a.label === '登记发布') {
      t.release = { version: version.value, scope: scope.value }
      t.logs[t.logs.length - 1].release = { ...t.release }
    }
    if (a.label === '批准进入研发')
      t.task = {
        id: t.task?.id || 'DEV-' + t.id.slice(3),
        criteria: criteria.value,
        approvedBy: actor.value
      }
    if (a.label === '确认解决')
      t.resolution = { category: category.value, evidence: note.value, actor: actor.value }
  } else {
    if (!note.value.trim()) {
      ElMessage.warning('请填写原始反馈')
      return
    }
    const t = makeTicket(
      'FB-' + (101 + tickets.value.length),
      title.value,
      channel.value,
      note.value
    )
    t.priority = newPriority.value
    t.urgency = newUrgency.value
    t.logs[0].detail += ' · 紧急程度：' + urgencyNames[t.urgency]
    t.owner = t.contactOwner =
      session.channels.find((c) => c.name === channel.value)?.owner || t.owner
    t.logs[0].actor = employee.username || '内部员工'
    t.context = { ...intakeContext.value }
    attachMaterials(t, t.logs[0], '', draftFiles.value)
    tickets.value.unshift(t)
    openTicket(t.id)
  }
  dialog.value = false
  draftFiles.value = []
  ElMessage.success('已保存演练记录')
}
</script>
<style scoped>
.excerpt {
  white-space: pre-wrap;
}
.context-fields {
  margin: 10px 0;
}
.context-fields summary {
  cursor: pointer;
  color: var(--el-color-primary);
  margin-bottom: 8px;
}
.tabs {
  flex-wrap: wrap;
}
.bench {
  height: calc(100% - 42px);
  overflow: auto;
  padding: 24px clamp(18px, 4vw, 56px) 42px;
  box-sizing: border-box;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.heading,
.detail-head,
.row-meta,
.event-title,
.buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.heading,
.columns {
  max-width: 1220px;
  margin: 0 auto;
}
.heading {
  margin-bottom: 22px;
}
h1,
h2,
h3,
p,
blockquote,
dl,
dd {
  margin: 0;
}
.heading h1 {
  font-size: 26px;
  letter-spacing: 0.03em;
}
.heading p,
.row-meta,
.detail-head,
.timeline span,
.event-title time,
dt,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.heading p {
  margin-top: 5px;
}
.columns {
  display: grid;
  grid-template-columns: minmax(240px, 0.82fr) minmax(360px, 1.7fr);
  gap: 20px;
  align-items: start;
}
.panel {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}
.queue {
  padding: 16px;
  display: grid;
  gap: 9px;
}
.queue h2,
.detail h3 {
  font-size: 16px;
}
.queue-row {
  text-align: left;
  display: grid;
  gap: 9px;
  padding: 14px;
  color: inherit;
  border: 1px solid var(--el-border-color-light);
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
}
.queue-row[aria-pressed='true'] {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.queue-row:hover {
  border-color: var(--el-color-primary);
}
.queue-row strong {
  font-size: 15px;
}
.detail {
  padding: clamp(18px, 2.5vw, 32px);
}
.detail h2 {
  margin: 12px 0;
  font-size: 23px;
}
.detail blockquote,
.pending {
  padding: 12px 15px;
  border-left: 3px solid var(--el-color-primary);
  background: var(--el-fill-color-light);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
dl,
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
dl {
  margin: 17px 0;
}
.detail dd {
  margin-top: 4px;
}
.buttons {
  justify-content: flex-start;
  flex-wrap: wrap;
  margin: 16px 0 22px;
}
.buttons :deep(.el-button) {
  margin-left: 0;
}
.timeline {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
}
.timeline li {
  border-left: 2px solid var(--el-border-color);
  padding: 0 0 14px 14px;
  overflow-wrap: anywhere;
}
.timeline p {
  margin-top: 4px;
  line-height: 1.5;
}
.event-title {
  justify-content: flex-start;
}
form label {
  display: grid;
  gap: 6px;
  margin-bottom: 12px;
}
form input,
form textarea,
form select {
  font: inherit;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  padding: 9px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  min-width: 0;
}
form textarea {
  resize: vertical;
}
.footer {
  justify-content: flex-end;
  margin: 12px 0 0;
}
@media (max-width: 760px) {
  .columns {
    grid-template-columns: 1fr;
  }
  .queue {
    max-height: 310px;
    overflow: auto;
  }
  .form-grid {
    grid-template-columns: 1fr;
  }
  .bench {
    padding: 16px 12px 50px;
  }
}
.bench {
  max-width: none;
  margin: 0;
  padding: 20px clamp(16px, 3vw, 48px) 44px;
}
.heading {
  max-width: none;
  margin-bottom: 18px;
}
.case {
  max-width: 1240px;
  margin: auto;
}
.case-heading {
  padding: 14px 0;
}
.case-heading h2 {
  margin: 8px 0;
}
.case-columns {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(220px, 1fr);
  gap: 16px;
}
.back,
.tabs button {
  background: none;
  border: none;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font: inherit;
}
.back {
  color: var(--el-color-primary);
  padding: 0;
}
.tabs {
  display: flex;
  border-bottom: 1px solid var(--el-border-color-light);
  gap: 16px;
  margin-bottom: 18px;
}
.tabs button {
  padding: 8px 0;
  border-bottom: 2px solid transparent;
}
.tabs button[aria-pressed='true'] {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.detail h3 {
  margin: 20px 0 10px;
}
.case-side h3:first-child {
  margin-top: 0;
}
.detail details {
  margin: 14px 0;
}
.detail summary {
  cursor: pointer;
  color: var(--el-color-primary);
}
.last-event {
  border-top: 1px solid var(--el-border-color-light);
  padding-top: 12px;
  color: var(--el-text-color-secondary);
}
.history-views {
  display: inline-flex;
  padding: 3px;
  gap: 3px;
  margin-bottom: 12px;
  background: var(--el-fill-color-light);
  border-radius: 7px;
}
.history-views button {
  background: transparent;
  border: 0;
  border-radius: 5px;
  color: var(--el-text-color-secondary);
  font: inherit;
  padding: 6px 10px;
  cursor: pointer;
}
.history-views button[aria-pressed='true'] {
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  box-shadow: 0 0 0 1px var(--el-border-color);
}
.pending {
  margin-top: 14px;
}
.context {
  color: var(--el-text-color-secondary);
  margin: 0 0 12px;
}
.case-side .buttons {
  align-items: flex-start;
}
@media (max-width: 800px) {
  .case-columns {
    display: flex;
    flex-direction: column;
  }
  .case-side {
    order: -1;
  }
}
</style>
