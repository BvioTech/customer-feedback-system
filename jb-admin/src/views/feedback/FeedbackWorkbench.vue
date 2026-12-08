<template>
  <main class="bench" :class="{ 'ticket-view': selected }">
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
    <el-empty v-if="isTicket && selectedHead?.summary && !selected" :description="detailFailed ? '工单详情加载失败' : '正在加载工单详情'">
      <el-button v-if="detailFailed" @click="loadSelected">重试</el-button>
    </el-empty>
    <el-empty v-else-if="isTicket && !selected" description="未找到这张工单"
      ><el-button @click="backToSource">返回列表</el-button></el-empty
    >
    <article v-if="selected" class="case" aria-label="反馈详情">
      <el-alert v-if="detailFailed" type="warning" :closable="false">
        工单已更新，最新详情加载失败。<el-button link @click="loadSelected">重新加载</el-button>
      </el-alert>
      <header class="case-toolbar">
        <nav class="detail-head" aria-label="工单导航">
          <button class="back" :aria-label="'返回' + origin.title" :title="'返回' + origin.title" @click="backToSource">
            <el-icon aria-hidden="true"><ArrowLeft /></el-icon><span>返回{{ origin.title }}</span>
          </button>
          <b class="ticket-id">{{ selected.id }}</b>
          <button v-if="!materialsInView" class="back material-jump" aria-label="回到材料与附件"
            title="回到材料与附件" @click="returnToMaterials">
            <el-icon aria-hidden="true"><Paperclip /></el-icon><span>回到材料与附件</span>
          </button>
        </nav>
        <TicketActionBar :key="selected.id" :ticket="selected" @act="openAction"
          @assign="openAssignment(selected.id)" @contact="openContact" />
      </header>
      <div ref="caseScroll" class="case-scroll">
        <header class="case-heading">
          <div class="case-title">
            <h1>{{ selected.title }}</h1>
            <TicketStage :ticket="selected" />
            <span class="case-tier">{{ tierNames[currentTier(selected)] }}</span>
          </div>
          <div class="ticket-context">
            <p class="current-handler">
              <el-icon aria-hidden="true"><User /></el-icon>
              <span>当前处置人</span><strong>{{ currentHandler(selected) }}</strong>
            </p>
            <dl class="header-fields">
              <div><dt>原渠道跟进人</dt><dd>{{ selected.contactOwner }}</dd></div>
              <div><dt>来源</dt><dd>{{ selected.source }}</dd></div>
              <div><dt>优先级</dt><dd>{{ selected.priority }}</dd></div>
              <div v-if="selected.stage !== '已结案'" class="mobile-due"><dt>{{ selected.awaitingInfo ? '跟进截止' : selected.target ? '接单截止' : '办理截止' }}</dt><dd>{{ new Date(dueTime(selected)).toLocaleString('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false}) }}</dd></div>
            </dl>
            <button type="button" class="progress-jump text-action" @click="jumpToProgress">查看闭环进度</button>
          </div>
        </header>
        <div class="case-columns" :class="{ 'history-folded': !expanded.流转历史 }">
          <div class="case-content">
            <div ref="progressBlock" class="work-summary" tabindex="-1">
              <CaseProgress class="progress-summary" :ticket="selected" />
              <section v-if="selected.awaitingInfo" class="info-request" aria-label="当前补充请求">
                <strong>待补充 · {{ selected.awaitingInfo.question }}</strong>
                <p>
                  {{ selected.awaitingInfo.collector }} 负责收集 ·
                  {{ new Date(selected.awaitingInfo.due).toLocaleString('zh-CN', {hour12:false}) }} 跟进
                </p>
                <small>收到材料后，由 {{ selected.owner }} 继续{{ selected.stage }}。</small>
              </section>
              <p v-if="session.viewer && selected.stage !== '已结案' && !session.actionsFor(selected).length" class="routing-hint">{{ handlingHint }}</p>
              <p v-else-if="selected.stage === '一线初筛' && !selected.awaitingInfo" class="routing-hint">{{ session.workflow.disabledBranches.includes('提交产品评估') ? '请记录初筛依据，交业务组核实。' : '影响明确时可交产品评估，需要复现时交业务组核实。' }}</p>
              <p v-else-if="selected.stage === '待评估' && !selected.awaitingInfo" class="routing-hint">交研发前，请写明可验证的验收标准。</p>
              <div v-if="selected.target" class="pending">
                <strong>接单要求</strong>
                <p>{{ selected.target.job }} · {{ selected.target.grade }}</p>
                <p>{{ selected.target.expectedOutcome }}</p>
              </div>
            </div>
            <div class="case-primary">
              <div id="record-反馈与材料" ref="materialBlock" class="detail panel material-panel" tabindex="-1">
                <CaseMaterials ref="materialList" :key="selected.id" :ticket="selected"
                  @respond="startFromQueue(selected.id, '登记补充结果')" />
              </div>
              <div class="case-narrative">
                <section class="detail panel problem" aria-label="问题详情">
                  <header class="section-title">
                    <h2 class="subheading"><el-icon aria-hidden="true"><Document /></el-icon>问题描述</h2>
                    <a v-if="selected.feishuSource" :href="selected.feishuSource.url" target="_blank" rel="noopener noreferrer">{{ selected.feishuSource.kind === 'docx' ? '查看飞书文档 · V' + selected.feishuSource.revision : '查看飞书表格记录' }}</a>
                  </header>
                  <ProblemDescription class="excerpt" :text="selected.quote" />
                  <dl v-if="selected.context?.impact || selected.context?.environment || selected.context?.expectation" class="facts">
                    <div v-if="selected.context.impact"><dt>实际影响</dt><dd>{{ selected.context.impact }}</dd></div>
                    <div v-if="selected.context.environment"><dt>{{ isFeature(selected.product) ? '使用场景' : '复现环境' }}</dt><dd>{{ selected.context.environment }}</dd></div>
                    <div v-if="selected.context.expectation"><dt>期望结果</dt><dd>{{ selected.context.expectation }}</dd></div>
                  </dl>
                  <div class="classification">
                    <TicketProduct :key="selected.id" :ticket="selected" />
                    <TicketLabels :key="selected.id" :ticket="selected" />
                  </div>
                </section>
                <section v-if="linkedGroup || selected.task || selected.release || selected.resolution || duplicateReports.length" class="detail panel outcome" aria-label="关联与结果">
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
                  <section v-if="linkedGroup || selected.task || selected.release" class="development">
                    <h3>关联问题与研发记录</h3>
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
                  </section>
                  <section v-if="selected.resolution" class="pending">
                    <strong>关闭依据 · {{ selected.resolution.category }}</strong>
                    <p>{{ selected.resolution.evidence }}</p>
                    <p>记录人　{{ selected.resolution.actor }}</p>
                  </section>

                </section>
              </div>
            </div>
            <section class="case-records detail panel record">
              <h2><button class="disclosure" :aria-expanded="expanded.内部协作" aria-controls="record-内部协作" @click="expanded.内部协作 = !expanded.内部协作">
                <span>内部协作</span><small aria-hidden="true">{{ notes.length }} 条</small><i aria-hidden="true"></i>
              </button></h2>
              <div v-if="expanded.内部协作" id="record-内部协作" class="record-body">
                <form @submit.prevent="addNote">
                  <label>调查记录或待核事项<textarea v-model.trim="memo" required rows="3"></textarea></label>
                  <el-button native-type="submit">记录备注</el-button>
                </form>
                <CaseEvents v-if="notes.length" :entries="notes" @material="showMaterial" />
                <p v-else class="muted">暂无协作记录</p>
              </div>
            </section>
          </div>
          <section class="history-column detail panel record" aria-label="流转历史">
            <h2><button class="disclosure" :aria-expanded="expanded.流转历史" aria-controls="record-流转历史" @click="expanded.流转历史 = !expanded.流转历史">
              <span>流转历史</span><small aria-hidden="true">{{ selected.logs.length }} 条</small><i aria-hidden="true"></i>
            </button></h2>
            <div v-if="expanded.流转历史" id="record-流转历史" class="record-body">
              <div class="history-views" role="group" aria-label="历史查看方式">
                <button v-for="view in historyViews" :key="view" :aria-pressed="historyView === view" @click="historyView = view">{{ view }}</button>
              </div>
              <div :key="selected.id + historyView" class="history-list" role="region" aria-label="流转记录" tabindex="0">
                <section v-if="recentDecision && selected.logs.length > 1 && historyView === '按时间看经过'" class="recent" aria-label="最近处置">
                  <header class="section-title"><h2>最近处置</h2><time>{{ recentDecision.at }}</time></header>
                  <div class="decision-byline"><strong>{{ recentDecision.action }}</strong><span>{{ recentDecision.actor }}</span></div>
                  <p v-if="recentDecision.flow && recentDecision.flow.from.team !== recentDecision.flow.to.team" class="route-summary">{{ recentDecision.flow.from.team }} → {{ recentDecision.flow.to.team }}</p>
                  <p v-if="decisionText" class="decision-reason">{{ fullDecision ? decisionText : decisionPreview }}</p>
                  <button v-if="decisionPreview !== decisionText" class="text-action" :aria-expanded="fullDecision" @click="fullDecision = !fullDecision">{{ fullDecision ? '收起说明' : '展开处置说明' }}</button>
                </section>
                <CaseEvents v-if="historyView === '按时间看经过'" :entries="selected.logs" :filterable="selected.logs.length > 1" @material="showMaterial" />
                <CaseTiers v-else :ticket="selected" @material="showMaterial" />
              </div>
            </div>
          </section>
        </div>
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
              <option value="" disabled>{{ assigned.awaitingInfo ? '选择材料跟进人' : '选择部门成员' }}</option>
              <option v-for="s in (assigned.awaitingInfo ? staff : assignable(assigned)).filter(s => session.activeStaff.includes(s.name))" :key="s.name" :value="s.name">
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
                <option v-for="s in staff.filter(s => session.activeStaff.includes(s.name))" :key="s.name" :value="s.name">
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
                  v-for="s in members(nextRoute.team, nextRoute.job, nextRoute.grade).filter(s => session.activeStaff.includes(s.name))"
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
          <div v-if="['登记发布', '交付已验证修复'].includes(activeAction.label)" class="form-grid">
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
import { deadlineFor } from '../../../../shared/feedback/workflow.ts'

import { computed, nextTick, ref, shallowRef, watch } from 'vue'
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
import ProblemDescription from './ProblemDescription.vue'
import { useIntersectionObserver } from '@vueuse/core'
import { currentHandler, latest, reason, reviewSubmissions } from './queueFacts'
const decisionButtons: Record<string, string> = {
  提交产品评估: '交给产品评估组', 提交评估: '交给产品评估组', 批准进入研发: '交给研发组',
  升级到业务组: '交给业务组核实'
}
import TicketLink from './TicketLink.vue'
import TicketStage from './TicketStage.vue'
import TicketActionBar from './TicketActionBar.vue'
import { ArrowLeft, Document, Paperclip, User } from '@element-plus/icons-vue'
import { operators as eligibleOperators, assignable, members, staff, dueTime } from './desk'
import {
  duplicateCandidates,
  isFeature,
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
const selectedHead = computed(() => tickets.value.find(t => t.id === route.params.id))
// Keep the open detail and its dialogs mounted while a newer revision loads.
const selected = computed<Ticket | undefined>((previous) => {
  const head = selectedHead.value
  if (!head?.summary) return head
  return previous?.id === head.id ? previous : undefined
})
const detailFailed = ref(false)
async function loadSelected() {
  const head = selectedHead.value
  detailFailed.value = false
  if (head?.summary && !await session.loadTicket(head.id) && selectedHead.value === head) detailFailed.value = true
}
watch(selectedHead, loadSelected, {immediate:true})
const caseScroll = ref<HTMLElement>()
const materialBlock = ref<HTMLElement>()
const progressBlock = ref<HTMLElement>()
function jumpToProgress() {
  progressBlock.value?.scrollIntoView({block: 'start'})
  progressBlock.value?.focus({preventScroll: true})
}
const materialList = ref<InstanceType<typeof CaseMaterials>>()
const materialsInView = ref(true)
useIntersectionObserver(materialBlock, ([entry]) => {
  if (entry) materialsInView.value = entry.isIntersecting
}, { root: caseScroll })
function returnToMaterials() {
  materialBlock.value?.scrollIntoView({ block: 'start' })
  materialBlock.value?.focus({ preventScroll: true })
}
const handlingHint = computed(() => {
  const t = selected.value!
  if (t.target) return '正在等待' + (t.target.member || t.target.team) + '接单。'
  if (t.awaitingInfo) return '正在等待' + t.awaitingInfo.collector + '补充材料，随后由' + t.owner + '继续办理。'
  return '本环节由' + (t.owner === t.team + '值班' ? t.team : t.team + '的' + t.owner) + '办理。'
})
const duplicateReports = computed(() =>
  selected.value
    ? tickets.value.filter((t) => t.resolution?.duplicateOf === selected.value!.id)
    : []
)
const linkedGroup = computed(() =>
  session.groups.find((g) => selected.value && g.ids.includes(selected.value.id))
)
const assigned = computed(() => tickets.value.find((t) => t.id === assignmentId.value))
const defaultExpanded = { 流转历史: true, 内部协作: true }
const expanded = ref({ ...defaultExpanded })
const memo = ref('')
const fullDecision = ref(false)
const notes = computed(() => selected.value?.logs.filter(e => e.action === '内部备注').reverse() || [])
const recentDecision = computed(() => [...(selected.value?.logs || [])].reverse().find(e => e.flow || ['收件登记', '人员指派', '移交渠道跟进人', '登记补充结果'].includes(e.action)) || selected.value?.logs.slice(-1)[0])
const decisionText = computed(() => reason(recentDecision.value))
const decisionPreview = computed(() => {
  const text = decisionText.value
  const preview = text.split('\n').slice(0, 3).join('\n').slice(0, 150)
  return text.length > preview.length ? preview + '…' : text
})
const historyViews = ['按时间看经过', '按层级看处置'] as const
const historyView = ref<(typeof historyViews)[number]>('按时间看经过')
watch([() => selected.value?.id, () => route.query.tab], async ([id, tab]) => {
  fullDecision.value = false
  memo.value = ''
  historyView.value = historyViews[0]
  expanded.value = { ...defaultExpanded }
  if (id && (tab === 'history' || tab === 'materials')) {
    await nextTick()
    document.getElementById(tab === 'history' ? 'record-流转历史' : 'record-反馈与材料')?.scrollIntoView({ block: 'start' })
  }
}, { immediate: true })
function showMaterial(id: string) {
  void materialList.value?.focusBatch(id)
}
const draftFiles = shallowRef<File[]>([])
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
const nextRoute = computed(() => actionTicket.value && handoffRoute(actionTicket.value.stage, session.workflow))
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
async function startFromQueue(id: string, label: string, operator?: string) {
  const ticket = await session.loadTicket(id)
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
  const defaultDate = new Date(deadlineFor(session.workflow, a.next === '待接单' ? '待接单' : '待补充'))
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
        due: due.value && (activeAction.value.next === '待接单' || activeAction.value.label === '请求补充')
          ? new Date(due.value).toISOString() : undefined,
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
  const nextTeam = actionTicket.value?.target?.team || activeAction.value?.assignee
  ElMessage.success(mode.value === 'action' && activeAction.value && decisionButtons[activeAction.value.label]
    ? '已交' + (nextTeam || session.workflow.handoffs['一线初筛'].team) + '办理'
    : '办理记录已保存')
}
</script>
<style scoped>
.bench {
  height: 100%;
  overflow: auto;
  box-sizing: border-box;
  container: ticket-bench / inline-size;
  padding: var(--page-gutter);
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.bench.ticket-view { overflow: hidden; padding: 0; }
.case { height: 100%; display: flex; flex-direction: column; --case-edge: var(--panel-radius); }
.case-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: grid;
  grid-auto-rows: max-content;
  align-content: start;
  gap: 10px;
  padding: var(--page-gutter);
}
.case-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 6px var(--page-gutter);
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color-light);
}
.detail-head { display: flex; min-width: 0; align-items: center; gap: 6px; min-height: 28px; }
.ticket-id { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--el-text-color-regular); }
.detail-head .back { display: inline-flex; align-items: center; gap: 4px; min-height: 28px; padding: 2px 5px; border-radius: 6px; }
.detail-head .back:hover { background: var(--el-fill-color-light); }
.case-toolbar :deep(.ticket-bar) { margin-inline-start: auto; }
.material-panel, .record-body { scroll-margin-block-start: 8px; }
.material-panel:focus-visible { outline: 2px solid var(--el-color-primary); }
.case h1, .case h2, .case h3, .case p, dl, dd { margin: 0; }
.case-heading { display: grid; gap: 4px; }
.case-title, .section-title, .buttons {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 9px;
}
.detail-head { color: var(--el-text-color-secondary); font-size: 12px; }
.back, .text-action {
  cursor: pointer; font: inherit; color: var(--el-color-primary);
  background: none; border: 0; padding: 2px 0;
}
.case h1 { font-size: var(--workspace-title); font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.current-handler { font-size: 13px; }
.current-handler span { color: var(--el-text-color-secondary); margin-right: 5px; }
.case-columns { display:grid; min-width:0; gap:10px; }
.case-primary { min-width:0; display:grid; align-content:start; }
.detail {
  padding: 8px 12px; min-width: 0; background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light); border-radius: var(--panel-radius);
  overflow-wrap: anywhere;
}
.case h2 { font-size: var(--workspace-section); font-weight: 650; line-height: var(--workspace-leading); }
.case h3 { font-size: 14px; font-weight: 600; }
.section-title { justify-content: space-between; }
.case .case-title { gap: 4px 8px; }
.case .current-handler { display: inline-flex; gap: 4px; align-items: baseline; }
.case .current-handler strong { font-weight: 650; }

.case .detail { border-radius: var(--case-edge); }
.case .material-panel { border-color: color-mix(in srgb, var(--el-color-primary) 24%, var(--el-border-color-light)); }
.problem .section-title { margin-bottom: 6px; }
.decision-byline { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 9px; }
.decision-byline strong { font-weight: 650; }
.decision-byline span { color: var(--el-text-color-secondary); font-size: 12px; overflow-wrap: anywhere; }
.case .decision-reason { color: var(--el-text-color-regular); }
.section-title a, .text-action { font-size: 13px; color: var(--el-color-primary); }
.case small, .case time, .muted, dt { color: var(--el-text-color-secondary); font-size: 12px; }
.classification, .facts { border-top: 1px solid var(--el-border-color-lighter); margin-top: 6px; padding-top: 6px; }
.facts { display: grid; gap: 3px; }
.facts div { display: grid; grid-template-columns: 5em minmax(0, 1fr); gap: 4px; align-items: baseline; }
.facts dd { font-size: 13px; white-space: pre-line; }
.classification :deep(.ticket-product), .classification :deep(.labels) { margin: 0; }
.classification :deep(.labels) { margin-top: 3px; }
.work-summary :deep(.journey) { margin: 0; }
.recent p, .outcome p { line-height: var(--workspace-leading); font-size: 13px; }
.recent .section-title, .outcome h3 { margin-bottom: 3px; }
.route-summary { color: var(--el-color-primary); }
.case .decision-reason { margin-top: 2px; color: var(--el-text-color-regular); white-space: pre-line; }
.work-summary, .case-records { border: 1px solid var(--el-border-color-light); border-radius: var(--case-edge); background: var(--el-bg-color); }
.work-summary { min-width: 0; }
.work-summary :deep(.journey) { border: 0; border-radius: inherit; }
.case .case-records { gap: 0; }
.case .decision-byline span { white-space: normal; }

.routing-hint, .context { color: var(--el-text-color-regular); font-size: 13px; line-height: var(--workspace-leading); }
.buttons { gap: 3px; }
.buttons:empty { display: none; }
.buttons :deep(.el-button) { margin-left: 0; }
.related-ticket + *, .development + *, .pending + * { margin-top: 4px; }
.pending { padding: 4px 8px; background: var(--el-fill-color-lighter); border-radius: 5px; font-size: 13px; }
.info-request { padding: 4px 8px; margin: 3px 0; background: var(--el-color-warning-light-9); font-size: 13px; }
.record { padding: 0; }
.disclosure { display: flex; gap: 5px; align-items: center; width: 100%; padding: 6px 12px; cursor: pointer; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
.disclosure small { font-weight: 400; }
.disclosure i { width: 7px; height: 7px; border: solid var(--el-text-color-secondary); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); margin: -3px 3px 0 auto; }
.disclosure[aria-expanded='true'] i { transform: rotate(225deg); margin-top: 2px; }
.record-body { padding: 7px 12px; border-top: 1px solid var(--el-border-color-lighter); }
.history-views { display: inline-flex; flex-wrap: wrap; padding: 2px; margin-bottom: 5px; background: var(--el-fill-color-light); border-radius: 5px; }
.history-views button { cursor: pointer; border: 0; background: none; font: inherit; color: var(--el-text-color-regular); padding: 3px 6px; }
.history-views button[aria-pressed='true'] { background: var(--el-bg-color); color: var(--el-color-primary); }
form label { display: grid; gap: 3px; margin-bottom: 6px; }
form input, form textarea { font: inherit; background: var(--el-bg-color); color: var(--el-text-color-primary); padding: 5px; border: 1px solid var(--el-border-color); border-radius: 5px; min-width: 0; }
form textarea { resize: vertical; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.context-fields { margin: 5px 0; }
.context-fields summary { cursor: pointer; color: var(--el-color-primary); margin-bottom: 4px; }
.footer { justify-content: flex-end; margin-top: 6px; }
@container ticket-bench (max-width: 740px) {
  .case-columns { grid-template-columns: minmax(0, 1fr); gap: 5px; }
  .case-primary, .case-narrative { display: contents; }
  .material-panel { order: -1; }
  .case .current-handler { margin-inline-start: 0; }
  .problem { order: 0; }
  .work-summary { order: 1; }
  .outcome { order: 4; }
  .case-records { order: 5; }
}
@media (max-width: 650px) {
  .form-grid { grid-template-columns: 1fr; }
  .detail:not(.record) { padding: 6px 9px; }
}

.case-heading { padding: 1px 2px 6px; }
.case-title h1 { flex: 0 1 auto; letter-spacing: .005em; }
.case .current-handler { align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; background: var(--el-bg-color); border: 1px solid var(--el-border-color-light); }
.case .current-handler .el-icon { color: var(--primary-color); }
.subheading { display: inline-flex; align-items: center; gap: 7px; }
.subheading .el-icon { color: var(--el-text-color-secondary); }
.case .material-panel, .case .problem, .case .outcome { padding: 15px 17px; }
@container ticket-bench (max-width: 740px) {
  .case-title h1 { flex-basis: 100%; }
  .case .material-panel, .case .problem { padding: 9px 10px; }
}

.case-title { min-height: 30px; }
.subheading .el-icon { width: 24px; height: 24px; border-radius: 8px; background: var(--el-fill-color-light); }
.case-records { overflow: hidden; }
.disclosure:hover, .disclosure:focus-visible { background: var(--el-fill-color-light); }
.disclosure { padding: 9px 14px; }
.classification { margin-top: 9px; }
@container ticket-bench (max-width: 540px) {
  .case-toolbar { gap: 4px; padding-inline: 6px; }
  .detail-head { gap: 2px; }
  .detail-head .back { justify-content: center; width: 30px; min-height: 34px; }
  .detail-head .back span:not(.el-icon) { display: none; }
}
@media (max-width: 640px) {
  .case-scroll { gap: 6px; }
  .case-title { align-items: flex-start; }
}


.history-column {display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
.history-column .record-body {display:flex;flex-direction:column;min-height:0;padding:0;flex:1}
.history-column .history-views {align-self:flex-start;flex:none;margin:7px 10px 5px}
.history-list {flex:1;min-height:0;min-width:0;overflow:auto;scrollbar-gutter:stable;padding:2px 10px 8px;overflow-wrap:anywhere}
.history-list:focus-visible {outline:2px solid var(--el-color-primary);outline-offset:-2px}
.case-content {min-width:0;min-height:0}
@container ticket-bench (min-width:741px) {
  .case-scroll {grid-template-rows:auto minmax(0,1fr);grid-auto-rows:auto;align-content:stretch;overflow:hidden}
  .case-columns {grid-template-columns:minmax(0,1fr) clamp(272px,29%,420px);align-items:stretch;gap:10px;min-height:0}
  .case-content {container:ticket-main / inline-size;display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:max-content;align-items:start;align-content:start;gap:9px;overflow:auto;overscroll-behavior-y:contain}
  .history-list {overscroll-behavior-y:contain}
  .history-folded {grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}
}
@container ticket-bench (max-width:740px) {
  .case-content {display:contents}
  .history-column {order:3}
  .history-list {flex:auto;max-height:min(58dvh,36rem)}
}


.ticket-context,.header-fields,.header-fields div {display:flex;align-items:baseline;flex-wrap:wrap}
.ticket-context {gap:4px 14px}
.header-fields {gap:3px 14px;font-size:12px}
.header-fields div {gap:5px}
.header-fields dd {color:var(--el-text-color-regular)}
.case .ticket-context .current-handler {padding:0;border:0;background:none}
.work-summary {overflow:hidden}
.work-summary > .routing-hint,.work-summary > .info-request,.work-summary > .pending {padding:6px 14px;margin:0;border-top:1px solid var(--el-border-color-lighter)}
.case-primary,.case-narrative {gap:8px}
.case-narrative {display:grid;min-width:0;align-content:start}
.recent {margin:3px 0 10px;padding:8px 10px;border-inline-start:2px solid var(--el-color-primary-light-5);border-radius:0 7px 7px 0;background:var(--el-fill-color-lighter)}
.case .recent h2 {font-size:12px}
.case .recent time {font-size:11px}
.case .case-heading {gap:5px}
.history-column .disclosure {font-weight:650}
@container ticket-main (min-width:625px) {
  .case-primary {grid-template-columns:minmax(230px,.78fr) minmax(0,1.22fr);align-items:start}

}
@container ticket-bench (max-width:740px) {
  .ticket-context,.header-fields {gap:3px 9px}
  .case .case-title h1 {flex-basis:auto}
}


.header-fields .mobile-due,.progress-jump {display:none}
@container ticket-bench (max-width:740px) {
  .header-fields .mobile-due {display:flex}
  .progress-jump {display:inline-block;font-size:12px}
  .work-summary:focus-visible {outline:2px solid var(--el-color-primary);outline-offset:-2px}
}

.case-tier {color:var(--el-text-color-secondary);font-size:12px}
</style>
