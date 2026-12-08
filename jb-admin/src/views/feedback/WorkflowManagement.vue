<template>
  <form class="policy" aria-label="流程与时效" @submit.prevent="publish">
    <header class="policy-head">
      <div>
        <div class="title-line"><h2>三级办理流程</h2><el-tag size="small" :type="draft ? 'warning' : 'info'">{{ draft ? '编辑中' : snapshot ? '历史版本' : '生效中' }} · V{{ shown.version }}</el-tag></div>
        <p>{{ shown.updatedAt ? shown.updatedBy + ' 发布于 ' + stamp(shown.updatedAt) : '系统初始规则' }}</p>
      </div>
      <div class="buttons">
        <template v-if="draft">
          <el-button :disabled="session.busy" @click="draft = undefined">取消编辑</el-button>
          <el-button type="primary" native-type="submit" :loading="session.busy" :disabled="!changed || stale">发布规则</el-button>
        </template>
        <template v-else>
          <el-button v-if="snapshot" @click="snapshot = undefined">返回当前版本</el-button>
          <el-button @click="toggleHistory">{{ historyOpen ? '收起历史' : '版本历史' }}</el-button>
          <el-button v-if="session.viewer?.admin && !snapshot" type="primary" @click="editCurrent">编辑规则</el-button>
        </template>
      </div>
    </header>
    <div v-if="stale" role="alert">其他管理员已发布新版本。<el-button link type="primary" @click="editCurrent">载入最新规则重新编辑</el-button></div>
    <section v-if="historyOpen" aria-label="历史版本" class="history">
      <div v-for="item in history" :key="item.version"><strong>V{{ item.version }}</strong><span>{{ item.updatedBy || '系统初始规则' }}</span><time>{{ stamp(item.updatedAt) }}</time>
        <el-button link type="primary" @click="snapshot = item.version === session.workflow.version ? undefined : item">{{ item.version === session.workflow.version ? '当前规则' : '查看规则' }}</el-button>
      </div>
      <el-button v-if="more || historyError" :loading="loading" @click="readHistory">{{ historyError ? '重试加载' : '加载更多' }}</el-button>
      <p v-if="historyError" role="alert">{{ historyError }}</p>
    </section>

    <section class="panel">
      <div class="section-head"><div><h3>环节与办理时限</h3><p>从进入环节时连续计时，含节假日。新规则在下一次进入环节时使用，已约定的期限保留。</p></div></div>
      <div v-for="group in groups.filter(g => g.nodes.some(n => shown.hours[n.stage] !== undefined))" :key="group.name" class="lane">
        <h4>{{ group.name }}</h4>
        <div class="nodes">
          <div v-for="node in group.nodes.filter(n => shown.hours[n.stage] !== undefined)" :key="node.stage" class="node">
            <div class="node-main"><strong>{{ node.stage }}</strong><small>{{ node.detail }}</small></div>
            <label v-if="draft" class="number"><input v-model.number="draft.hours[node.stage]" type="number" min="0.25" max="720" step="0.25" required :aria-label="node.stage + '时限'">小时</label>
            <span v-else class="duration">{{ shown.hours[node.stage] }} <small>小时</small></span>
          </div>
        </div>
      </div>
      <div class="warning"><div><strong>临期提醒</strong><p>工单进入提醒窗口后，在首页与列表的临期筛选中显示。逾期后计入超时。</p></div>
        <label v-if="draft" class="number"><input v-model.number="draft.warningMinutes" aria-label="提前提醒分钟数" type="number" min="1" max="10080" step="1" required>分钟前</label>
        <span v-else class="duration">提前 {{ shown.warningMinutes }} 分钟</span>
      </div>
    </section>

    <div class="rule-grid">
      <section class="panel">
        <div class="section-head"><div><h3>可选流转分支</h3><p>关闭后，该入口从下一次办理起停用。已发出的交接仍可接单。</p></div></div>
        <div v-for="branch in branches" :key="branch" class="branch">
          <div><strong>{{ branch }}</strong><small>{{ branchNotes[branch] }}</small></div>
          <button v-if="draft" type="button" class="branch-switch" role="switch" :aria-label="branch" :aria-checked="!draft.disabledBranches.includes(branch)" @click="setBranch(branch, draft.disabledBranches.includes(branch))"><span /></button>
          <el-tag v-else size="small" :type="shown.disabledBranches.includes(branch) ? 'info' : 'success'">{{ shown.disabledBranches.includes(branch) ? '停用' : '启用' }}</el-tag>
        </div>
      </section>
      <section class="panel">
        <div class="section-head"><div><h3>交接与接单条件</h3><p>发起交接时可指定符合条件的成员。接单前由原经办人跟进。</p></div></div>
        <div v-for="stage in handoffStages" :key="stage" class="handoff">
          <strong>{{ stage }} → {{ handoffRoute(stage)!.stage }}</strong>
          <template v-if="draft">
            <div class="fields">
              <label>接收部门<select v-model="draft.handoffs[stage].team" :aria-label="stage + '接收部门'"><option v-for="team in teamsFor(stage)" :key="team">{{ team }}</option></select></label>
              <label>岗位职级<select v-model="draft.handoffs[stage].grade" :aria-label="stage + '接单职级'"><option v-for="grade in ['不限', '中级', '高级']" :key="grade">{{ grade }}</option></select></label>
            </div>
            <label class="outcome">期望产出<input v-model.trim="draft.handoffs[stage].expectedOutcome" required maxlength="200" :aria-label="stage + '期望产出'"></label>
          </template>
          <p v-else>{{ shown.handoffs[stage].team }} · {{ handoffRoute(stage)!.job }} · {{ shown.handoffs[stage].grade === '不限' ? '职级不限' : shown.handoffs[stage].grade }}<small>{{ shown.handoffs[stage].expectedOutcome }}</small></p>
        </div>
      </section>
    </div>
  </form>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { branches, defaultWorkflow, handoffStages, type HandoffStage, type TimedStage, type WorkflowPolicy } from '../../../../shared/feedback/workflow.ts'
import { handoffRoute } from './prototype'
import { staff } from './desk'
import { feedbackJson } from './api'
import { useFeedbackSession } from './session'
const session = useFeedbackSession()
const draft = ref<WorkflowPolicy>(), snapshot = ref<WorkflowPolicy>()
const shown = computed(() => draft.value || snapshot.value || session.workflow)
const stale = computed(() => !!draft.value && draft.value.version !== session.workflow.version)
const changed = computed(() => !!draft.value && JSON.stringify(draft.value) !== JSON.stringify(session.workflow))
const historyOpen = ref(false), history = ref<WorkflowPolicy[]>([]), more = ref(false), loading = ref(false), historyError = ref('')
const groups: { name: string; nodes: {stage: TimedStage; detail: string}[] }[] = [
  { name: '一级 · 渠道初筛', nodes: [{stage:'一线初筛',detail:'原渠道跟进人核对反馈、记录初筛结论'}] },
  { name: '二级 · 分析评估', nodes: [{stage:'业务分流',detail:'业务经办人核实影响与处理路径'}, {stage:'专项核实',detail:'支持工程师核对证据与复现条件'}, {stage:'待评估',detail:'产品负责人决定是否进入研发'}] },
  { name: '三级 · 研发交付', nodes: [{stage:'研发修改',detail:'研发按验收标准修复或改进'}, {stage:'测试复验',detail:'测试验证，未通过可退回研发'}, {stage:'待发布',detail:'发布负责人登记版本和适用范围'}] },
  { name: '发布结果确认', nodes: [{stage:'待确认发布结果',detail:'交付人核对发布效果，确认并关闭或退回研发'}] },
  { name: '业务处置与回访', nodes: [{stage:'结果回传',detail:'业务组办理评估意见，完成后交渠道跟进'}, {stage:'渠道回访',detail:'原渠道确认解决或退回重办'}] },
  { name: '跨环节跟进', nodes: [{stage:'待接单',detail:'接收方确认交接，可单独约定期限'}, {stage:'待补充',detail:'材料跟进人补证，交回后沿用原环节期限'}] }
]
const branchNotes = {
  提交产品评估: '初筛证据充分时，直接交产品评估',
  登记处理办法: '一线已有解决办法，直接进入渠道回访',
  请二级专项协查: '业务核实期间，交支持工程师补充证据',
  转业务处置: '评估后沿来路回传业务处理意见',
  交付已验证修复: '研发登记已验证的版本，直接进入发布结果确认'
}
function teamsFor(stage: HandoffStage) {
  return [...new Set(staff.filter(s => s.job === handoffRoute(stage)!.job).map(s => s.team))]
}
function stamp(date: string) { return date ? new Date(date).toLocaleString('zh-CN', {hour12:false}) : '' }
function editCurrent() {
  historyOpen.value = false
  snapshot.value = undefined
  draft.value = JSON.parse(JSON.stringify(session.workflow))
}
function setBranch(label: string, enabled: boolean) {
  if (draft.value) draft.value.disabledBranches = branches.filter(b => b === label ? !enabled : draft.value!.disabledBranches.includes(b))
}
async function publish() {
  if (!draft.value || stale.value || !changed.value) return
  if (await session.perform('workflowPolicy', {version: draft.value.version, rules: draft.value})) {
    draft.value = undefined
    ElMessage.success('流程规则已发布')
  }
}
async function toggleHistory() {
  historyOpen.value = !historyOpen.value
  if (!historyOpen.value) return
  history.value = []
  more.value = false
  await readHistory()
}
async function readHistory() {
  if (loading.value) return
  loading.value = true
  historyError.value = ''
  try {
    const last = history.value[history.value.length - 1]
    const response = await feedbackJson<{items: WorkflowPolicy[]; more: boolean}>('workflow-history' + (last ? '?before=' + last.version : ''))
    history.value.push(...response.items)
    more.value = response.more
    if (!response.more) history.value.push(defaultWorkflow())
  } catch (e) { historyError.value = e instanceof Error ? e.message : '读取历史版本失败' }
  finally { loading.value = false }
}
</script>
<style scoped>
.policy {display:grid;gap:12px;color:var(--el-text-color-primary);font-size:13px;line-height:1.45}
.policy-head,.section-head,.branch,.warning,.node,.buttons,.title-line,.history>div {display:flex;align-items:center;justify-content:space-between;gap:10px}
.policy-head {flex-wrap:wrap;padding:5px 2px}
.title-line,.buttons {justify-content:flex-start;flex-wrap:wrap}
.buttons :deep(.el-button+.el-button){margin-left:0}
h2,h3,h4,p {margin:0}
h2 {font-size:17px} h3 {font-size:14px} strong,h2,h3,h4 {font-weight:600}
p,small {color:var(--el-text-color-secondary);font-size:12px}
small {display:block}.policy-head p,.section-head p {margin-top:3px}
.panel,.history {overflow:hidden;background:var(--el-bg-color);border:1px solid var(--el-border-color-light);border-radius:12px}
.section-head,.warning {padding:12px 16px;background:var(--el-fill-color-extra-light)}
.lane {display:grid;grid-template-columns:128px minmax(0,1fr);border-top:1px solid var(--el-border-color-lighter)}
h4 {font-size:12px;padding:10px 16px;color:var(--el-text-color-regular)}
.nodes {display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.node {align-items:flex-start;padding:9px 12px;border-left:1px solid var(--el-border-color-lighter)}
.node-main,.handoff,.branch>div {min-width:0}
.duration,.number {white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--el-text-color-regular);font-size:12px}
.duration small {display:inline}.number {display:inline-flex;align-items:center;gap:4px}
.policy input,.policy select {box-sizing:border-box;min-width:0;border:1px solid var(--el-border-color);border-radius:6px;padding:4px 7px;background:var(--el-bg-color);color:inherit;font:inherit}
.number input {width:72px;text-align:right}.warning {border-top:1px solid var(--el-border-color-light)}
.rule-grid {display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
.branch,.handoff,.history>div {padding:8px 16px;border-top:1px solid var(--el-border-color-lighter)}
.handoff p {margin-top:4px}.fields {display:grid;grid-template-columns:1fr 1fr;gap:8px}.fields label,.outcome {display:grid;gap:3px;margin-top:6px;color:var(--el-text-color-regular);font-size:12px}
.history>div {justify-content:flex-start;flex-wrap:wrap}.history time {color:var(--el-text-color-secondary)}
[role=alert]{color:var(--el-color-danger)}
@media(max-width:1200px){.lane{grid-template-columns:110px minmax(0,1fr)}.node{flex-wrap:wrap;gap:4px}}
@media(max-width:850px){.rule-grid{grid-template-columns:1fr}.lane{display:block}h4{padding:7px 12px 0}.nodes{grid-template-columns:repeat(auto-fit,minmax(165px,1fr))}.node{border-left:0}}
@media(max-width:600px){.nodes{grid-template-columns:1fr}.node{flex-wrap:nowrap}.warning{align-items:flex-start;flex-wrap:wrap}}
.branch-switch {display:inline-flex;align-items:center;flex:none;width:36px;height:21px;padding:2px;border:0;border-radius:16px;cursor:pointer;background:var(--el-text-color-placeholder)}
.branch-switch span {display:block;width:17px;height:17px;border-radius:50%;background:white;transition:transform .15s ease}
.branch-switch[aria-checked=true] {background:var(--el-color-primary)}
.branch-switch[aria-checked=true] span {transform:translateX(15px)}
.branch-switch:focus-visible {outline:2px solid var(--el-color-primary);outline-offset:3px}
</style>
