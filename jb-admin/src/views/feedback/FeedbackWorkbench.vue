<template>
  <main class="bench">
    <PageHeading
      v-if="!isTicket && section === 'workbench'"
      title="全部工单"
      :icon="feedbackIcons.workbench"
      description="按状态、责任人和处理期限查找原始反馈。"
    />
    <DeskQueue
      v-if="!isTicket && section === 'workbench'"
      :tickets="tickets"
      @open="openTicket"
      @assign="openAssignment"
      @act="startFromQueue"
      @intake="openIntake"
    />
    <OperationsPage
      v-else-if="!isTicket && (section === 'reports' || section === 'settings')"
      :page="section"
    />
    <WorkflowPage
      v-else-if="!isTicket && workflowSection"
      :page="workflowSection"
      @open="openTicket"
      @intake="openIntake"
      @act="startFromQueue"
    />
    <el-empty v-if="isTicket && !selected" description="未找到这张工单"
      ><el-button @click="backToSource">返回列表</el-button></el-empty
    >
    <article v-if="selected" class="case" aria-label="反馈详情">
      <button class="back" @click="backToSource">← 返回{{ origin.title }}</button>
      <div class="case-heading">
        <div class="detail-head">
          <span
            >{{ selected.id }} · {{ selected.source }} ·
            {{ tierNames[currentTier(selected)] }}</span
          ><el-tag>{{ stageLabel(selected) }}</el-tag>
        </div>
        <h2>{{ selected.title }}</h2>
        <TicketProduct :key="selected.id" :ticket="selected" />
        <TicketLabels :key="selected.id" :ticket="selected" />
      </div>
      <CaseProgress :ticket="selected" />
      <section v-if="selected.awaitingInfo" class="info-request" aria-label="当前补充请求">
        <strong>待补充 · {{ selected.awaitingInfo.question }}</strong>
        <p>
          {{ selected.awaitingInfo.collector }} 负责收集 ·
          {{ selected.awaitingInfo.due.replace('T', ' ') }} 跟进
        </p>
        <small>收到材料后，由 {{ selected.owner }} 继续{{ selected.stage }}。</small>
      </section>
      <div class="case-columns">
        <section class="detail panel">
          <div class="tabs">
            <button v-for="v in tabs" :key="v" :aria-pressed="tab === v" @click="tab = v">
              {{ v }}
            </button>
          </div>
          <template v-if="tab === '事项概览'">
            <h3>原始反馈</h3>
            <blockquote v-if="selected.quote" class="excerpt">
              {{ excerpt(selected.quote, 240) }}
            </blockquote>
            <p v-else>原始反馈见附件材料。</p>
            <el-button text type="primary" @click="showMaterial()"
              >查看完整反馈与材料（{{ fileCount(selected) }} 份附件）</el-button
            >
            <p v-if="selected.resolution?.duplicateOf" class="related-ticket">
              本次重复登记的原单　<TicketLink :id="selected.resolution.duplicateOf"
                >{{ selected.resolution.duplicateOf }} ·
                {{
                  tickets.find((t) => t.id === selected?.resolution?.duplicateOf)?.title
                }}</TicketLink
              >
            </p>
            <p v-for="copy in duplicateReports" :key="copy.id" class="related-ticket">
              关联的重复登记　<TicketLink :id="copy.id"
                >{{ copy.id }} · {{ copy.title }}</TicketLink
              >
            </p>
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
          <CaseMaterials
            v-if="tab === '反馈与材料'"
            :ticket="selected"
            :focus-id="materialFocus"
            @respond="startFromQueue(selected.id, '登记补充结果')"
          />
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
          <p v-if="selected.stage === '一线初筛' && !selected.awaitingInfo" class="routing-hint">现象或需求和影响已明确，可交产品评估。需要业务查证或复现时，再升级到业务组。</p>
          <p v-else-if="selected.stage === '待评估' && !selected.awaitingInfo" class="routing-hint">由产品评估组决定是否交研发。批准时写明验收标准，研发和测试将据此办理。</p>
          <div class="buttons">
            <el-button
              v-for="(action, i) in session.actionsFor(selected)"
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
              <el-button
                v-if="selected.stage !== '已结案' && session.canAssign(selected)"
                text
                type="primary"
                @click="openContact"
                >移交跟进人</el-button
              >
            </div>
            <div>
              <dt>优先级</dt>
              <dd>{{ selected.priority }}</dd>
            </div>
          </dl>
          <el-button
            v-if="
              selected.stage !== '已结案' && !selected.awaitingInfo && session.canAssign(selected)
            "
            @click="openAssignment(selected.id)"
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
      class="feedback-dialog"
      v-model="dialog"
      :title="
        mode === 'contact' ? '移交跟进人' : mode === 'assign' ? '人员指派' : activeAction?.label
      "
      width="min(580px,94vw)"
      destroy-on-close
    >
      <form @submit.prevent="submit">
        <template v-if="mode === 'contact' && selected">
          <p class="context">{{ selected.source }} · 当前跟进人 {{ selected.contactOwner }}</p>
          <label
            >新跟进人<select
              class="feedback-select"
              v-model="person"
              required
              aria-label="新跟进人"
            >
              <option value="" disabled>选择跟进人</option>
              <option v-for="name in contactChoices" :key="name">{{ name }}</option>
            </select></label
          >
          <p v-if="!contactChoices.length">请在「业务管理」的「渠道与跟进人」中为该渠道安排跟进人。</p>
          <label>移交原因<textarea v-model.trim="note" rows="3" required /></label>
        </template>
        <template v-else-if="mode === 'assign' && assigned">
          <p class="context">{{ assigned.id }} · {{ assigned.target?.team || assigned.team }}</p>
          <label
            >指派给<select class="feedback-select" v-model="person" required>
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
        <template v-else-if="mode === 'action' && activeAction && actionTicket">
          <p class="context">{{ actionTicket.id }} · {{ actionTicket.title }}</p>
          <details v-if="activeAction.label === '提交产品评估'" class="context-fields" open>
            <summary>初筛依据</summary>
            <p>{{ excerpt(actionTicket.quote, 360) || '原始反馈见附件。' }}</p>
            <p v-if="actionTicket.context?.impact">实际影响　{{ actionTicket.context.impact }}</p>
            <RouterLink v-if="fileCount(actionTicket)" :to="{name: 'FeedbackTicket', params: { id: actionTicket.id }, query: {tab: 'materials'}}" target="_blank" rel="noopener">
              查看 {{ fileCount(actionTicket) }} 份附件（新窗口）
            </RouterLink>
          </details>
          <p v-if="activeAction.label === '提交产品评估'" class="routing-hint">
            下一站：产品评估组。请说明已确认的现象或使用场景，产品负责人将据此判断是否投入研发。
          </p>
          <p v-if="activeAction.label === '批准进入研发'" class="routing-hint">
            <strong>提交依据</strong>　{{ reason(latest(actionTicket, reviewSubmissions)) || actionTicket.quote }}<br />
            下一站：研发组。验收标准会随工单一起交付。
          </p>
          <label
            >操作人员<select class="feedback-select" v-model="actor" required>
              <option v-for="s in operators" :value="s.name" :key="s.name">
                {{ s.name }} · {{ s.team }} · {{ s.job }}
              </option>
            </select></label
          >
          <label
            >{{ activeAction.label === '批准进入研发' ? '批准理由' : activeAction.prompt
            }}<textarea v-model.trim="note" required rows="3" maxlength="1200"></textarea>
          </label>
          <div v-if="activeAction.label === '请求补充'" class="form-grid">
            <label
              >材料跟进人<select class="feedback-select" v-model="collector" required>
                <option v-for="s in staff" :key="s.name" :value="s.name">
                  {{ s.name }} · {{ s.team }}
                </option>
              </select></label
            >
            <label>下次跟进时间<input type="datetime-local" v-model="due" required /></label>
          </div>
          <p
            class="context"
            v-if="actionTicket.awaitingInfo && activeAction.label === '登记补充结果'"
          >
            待补材料　{{ actionTicket.awaitingInfo.question }}<br />登记后交回
            {{ actionTicket.owner }} 继续{{ actionTicket.stage }}。
          </p>
          <template v-if="activeAction.label === '标记重复登记'">
            <label
              >同一次反馈的原单
              <el-select
                v-model="originalId"
                filterable
                aria-label="选择原单"
                placeholder="搜索工单编号或标题"
              >
                <el-option
                  v-for="t in originals"
                  :key="t.id"
                  :value="t.id"
                  :label="t.id + ' · ' + t.title"
                />
              </el-select>
            </label>
            <p class="context">
              {{
                originals.length
                  ? '确认后关闭本次登记，两张工单保留各自的原始材料。不同客户遇到相同问题，可在二级核实中关联同类反馈。'
                  : '暂无可关联原单。已作为其他登记原单的工单会保留独立记录。'
              }}
            </p>
          </template>
          <template v-if="activeAction.next === '待接单' && nextRoute">
            <p class="context">下一站：{{ nextRoute.team }} · {{ nextRoute.stage }}</p>
            <label
              >接收人<select class="feedback-select" v-model="person">
                <option value="">由团队接单</option>
                <option
                  v-for="s in members(nextRoute.team, nextRoute.job, nextRoute.grade)"
                  :key="s.name"
                >
                  {{ s.name }}
                </option>
              </select></label
            >
            <details class="context-fields">
              <summary>交接期限与期望结果</summary>
              <label>接单期限<input v-model="due" type="datetime-local" required /></label>
              <label
                >期望接收方完成什么<input
                  v-model.trim="expectedOutcome"
                  maxlength="200"
                  :placeholder="nextRoute.expectedOutcome"
              /></label>
            </details>
          </template>
          <label v-if="activeAction.label === '批准进入研发'"
            >可验证的验收标准<input v-model.trim="criteria" required maxlength="320"
          /></label>
          <div v-if="activeAction.label === '登记发布'" class="form-grid">
            <label>发布版本<input v-model.trim="version" required maxlength="80" /></label
            ><label>生效范围<input v-model.trim="scope" required maxlength="200" /></label>
          </div>
          <p v-if="actionTicket.task && actionTicket.stage === '测试复验'" class="context">
            原验收标准　{{ actionTicket.task.criteria }}
          </p>
          <label v-if="activeAction.label === '确认解决'"
            >解决类别<select class="feedback-select" v-model="category">
              <option>版本修复</option>
              <option>配置调整</option>
              <option>操作指导</option>
            </select></label
          >
          <FilePicker v-model="draftFiles" />
        </template>
        <div class="buttons footer">
          <el-button @click="dialog = false">取消</el-button
          ><el-button
            :type="terminating ? 'danger' : 'primary'"
            native-type="submit"
            :loading="session.busy"
            >{{
              mode === 'assign'
                ? '确认指派'
                : terminating
                  ? activeAction?.label === '标记重复登记'
                    ? '确认重复并关闭'
                    : '确认终止并关闭'
                  : mode === 'action' && activeAction && decisionButtons[activeAction.label]
                    ? decisionButtons[activeAction.label]
                    : '保存记录'
            }}</el-button
          >
        </div>
      </form>
    </el-dialog>
  </main>
</template>
<script setup lang="ts">
import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'

import { computed, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { feedbackPages, feedbackPage, type FeedbackPage } from './pages'
import { useFeedbackSession } from './session'
import OperationsPage from './OperationsPage.vue'
import WorkflowPage from './WorkflowPage.vue'
import DeskQueue from './DeskQueue.vue'
import CaseProgress from './CaseProgress.vue'
import TicketProduct from './TicketProduct.vue'
import CaseTiers from './CaseTiers.vue'
import CaseEvents from './CaseEvents.vue'
import CaseMaterials from './CaseMaterials.vue'
import TicketLabels from './TicketLabels.vue'
import FilePicker from './FilePicker.vue'
import { excerpt, fileCount } from './materials'
import { latest, reason, reviewSubmissions } from './queueFacts'
const decisionButtons: Record<string, string> = {
  提交产品评估: '交给产品评估组', 提交评估: '交给产品评估组', 批准进入研发: '交给研发组',
  升级到业务组: '交给业务组核实'
}
import TicketLink from './TicketLink.vue'
import { operators as eligibleOperators, assignable, members, staff } from './desk'
import {
  duplicateCandidates,
  stageLabel,
  currentTier,
  handoffRoute,
  tierNames,
  type Ticket,
  type Action
} from './prototype'
const route = useRoute(),
  router = useRouter(),
  session = useFeedbackSession()

const { tickets } = storeToRefs(session)
const section = computed(() => (route.meta.section as FeedbackPage) || 'workbench')
const workflowSection = computed(() => {
  const key = section.value
  return key === 'settings' || key === 'reports' || key === 'management' || key === 'workbench'
    ? undefined
    : key
})
const isTicket = computed(() => route.name === 'FeedbackTicket')
const origin = computed(() =>
  route.query.origin === 'home'
    ? { key: 'home', title: '办理首页' }
    : feedbackPages.find((p) => p.key === route.query.origin) || feedbackPage('workbench')
)
const assignmentId = ref('')
const selected = computed(() => tickets.value.find((t) => t.id === route.params.id))
const duplicateReports = computed(() =>
  selected.value
    ? tickets.value.filter((t) => t.resolution?.duplicateOf === selected.value!.id)
    : []
)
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
const historyViews = ['按时间看经过', '按层级看处置'] as const
const historyView = ref<(typeof historyViews)[number]>('按时间看经过')
function showMaterial(id = '') {
  materialFocus.value = id
  tab.value = '反馈与材料'
}
const draftFiles = shallowRef<File[]>([])
const visibleLog = computed(() => {
  const logs = [...(selected.value?.logs || [])].reverse()
  if (tab.value === '事项概览') return logs.slice(0, 1)
  return tab.value === '内部协作' ? logs.filter((e) => e.action === '内部备注') : logs
})
const dialog = ref(false),
  mode = ref<'assign' | 'action' | 'contact'>('action'),
  activeAction = shallowRef<Action>()
const note = ref(''),
  actor = ref(''),
  due = ref(''),
  expectedOutcome = ref(''),
  person = ref(''),
  criteria = ref(''),
  version = ref(''),
  scope = ref(''),
  category = ref('版本修复')
const originalId = ref(''),
  collector = ref('')
const terminating = computed(
  () =>
    mode.value === 'action' &&
    activeAction.value?.next === '已结案' &&
    activeAction.value.label !== '确认解决'
)
const actionTicketId = ref('')
const actionTicket = computed(() => tickets.value.find((t) => t.id === actionTicketId.value))
const originals = computed(() =>
  actionTicket.value ? duplicateCandidates(actionTicket.value, tickets.value) : []
)
const nextRoute = computed(() => actionTicket.value && handoffRoute(actionTicket.value.stage))
const operators = computed(() => {
  const choices = actionTicket.value
    ? eligibleOperators(actionTicket.value, activeAction.value?.label)
    : []
  return session.viewer?.admin
    ? choices
    : choices.filter((s) => s.name === session.viewer?.staffName)
})
function openTicket(id: string, tab?: 'materials' | 'history') {
  router.push({ name: 'FeedbackTicket', params: { id }, query: { origin: section.value, tab } })
}
function startFromQueue(id: string, label: string, operator?: string) {
  const ticket = tickets.value.find((t) => t.id === id)
  const action = ticket && session.actionsFor(ticket).find((a) => a.label === label)
  if (ticket && action) openAction(action, ticket, operator)
}
function backToSource() {
  router.push(origin.value.key === 'home' ? '/index' : '/feedback/' + origin.value.key)
}
function openIntake() {
  router.push({ name: 'FeedbackTicketCreate', query: { origin: section.value } })
}
function openAssignment(id: string) {
  assignmentId.value = id
  mode.value = 'assign'
  person.value = ''
  dialog.value = true
}
const contactChoices = computed(() => {
  const t = selected.value
  return t ? session.channelFor(t)?.members.filter((name) => name !== t.contactOwner && session.activeStaff.includes(name)) || [] : []
})
function openContact() {
  mode.value = 'contact'
  note.value = ''
  person.value = ''
  dialog.value = true
}
function openAction(a: Action, t: Ticket | undefined = selected.value, operator?: string) {
  if (!t) return
  originalId.value = ''
  collector.value = t.contactOwner
  actionTicketId.value = t.id
  draftFiles.value = []
  activeAction.value = a
  mode.value = 'action'
  note.value = ''
  criteria.value = ''
  version.value = ''
  scope.value = ''
  person.value = ''
  expectedOutcome.value = nextRoute.value?.expectedOutcome || ''
  category.value = t.task ? '版本修复' : '操作指导'
  actor.value =
    operators.value.find((s) => s.name === (operator || t.owner))?.name ||
    operators.value[0]?.name ||
    ''
  const defaultDate = new Date(Date.now() + 3600000)
  due.value = new Date(defaultDate.getTime() - defaultDate.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
  dialog.value = true
}
async function addNote() {
  if (!selected.value || !memo.value) return
  if (await session.perform('note', { id: selected.value.id, note: memo.value })) memo.value = ''
}
async function submit() {
  let saved
  if (mode.value === 'contact' && selected.value) {
    saved = await session.perform('contact', {
      id: selected.value.id,
      member: person.value,
      note: note.value
    })
  } else if (mode.value === 'assign' && assigned.value) {
    saved = await session.perform('assign', { id: assigned.value.id, member: person.value })
  } else if (mode.value === 'action' && actionTicket.value && activeAction.value) {
    saved = await session.perform(
      'action',
      {
        id: actionTicket.value.id,
        label: activeAction.value.label,
        actor: actor.value,
        note: note.value,
        due: due.value,
        member: person.value,
        expectedOutcome: expectedOutcome.value,
        collector: collector.value,
        originalId: originalId.value,
        version: version.value,
        scope: scope.value,
        criteria: criteria.value,
        category: category.value
      },
      draftFiles.value
    )
  }
  if (!saved) return
  dialog.value = false
  draftFiles.value = []
  const nextTeam = activeAction.value?.assignee
  ElMessage.success(mode.value === 'action' && activeAction.value && decisionButtons[activeAction.value.label]
    ? '已交' + (nextTeam || '业务运营组') + '办理'
    : '办理记录已保存')
}
</script>
<style scoped>
.routing-hint { font-size:13px; line-height:1.65; color:var(--el-text-color-regular); margin:8px 0 14px; }
.info-request {
  padding: 14px 18px;
  margin-bottom: 16px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 8px;
  background: var(--el-color-warning-light-9);
}
.info-request p,
.related-ticket {
  margin: 6px 0;
}
.info-request small {
  color: var(--el-text-color-secondary);
}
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
  height: 100%;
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
form textarea {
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
.bench {
  padding: var(--page-gutter);
}
.case-heading h2 {
  font-size: clamp(22px, 2.15vw, 30px);
  font-weight: 650;
  line-height: 1.35;
}
.case-columns .panel {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
.case-side {
  align-self: start;
  border-top: 3px solid var(--el-color-primary);
}
.detail .excerpt {
  border-inline-start: 3px solid var(--el-border-color);
  line-height: 1.8;
}
.detail h3 {
  font-weight: 600;
}
@media (max-width: 800px) {
  .case-side {
    align-self: stretch;
  }
  .tabs {
    gap: 10px;
    flex-wrap: wrap;
  }
}
</style>
