<template>
  <div v-if="filterable" class="ledger-tools">
    <small>{{ rows.length }} 条记录</small>
    <label
      >时间顺序
      <select class="feedback-select" v-model="newestFirst">
        <option :value="false">从收件开始</option>
        <option :value="true">最近在前</option>
      </select>
    </label>
    <details class="history-filters">
      <summary>
        筛选记录<span v-if="tier || kind !== '全部记录'">
          ·
          {{
            [tier && levels[tier], kind !== '全部记录' && kind].filter(Boolean).join(' / ')
          }}</span
        >
      </summary>
      <div class="filter-fields">
        <label
          >经办层级
          <select class="feedback-select" v-model="tier">
            <option value="">全部层级</option>
            <option v-for="n in orders" :key="n" :value="n">{{ tierNames[n] }}</option>
          </select></label
        >
        <label
          >记录类型
          <select class="feedback-select" v-model="kind">
            <option>全部记录</option>
            <option>流程动作</option>
            <option>退回与重开</option>
            <option>指派与协作</option>
            <option>标签与紧急程度</option>
          </select></label
        >
      </div>
    </details>
  </div>
  <ol class="timeline">
    <li
      v-for="{ entry, index } in rows"
      :key="index"
      :class="{ returned: returns.includes(entry.action) }"
    >
      <header>
        <strong>{{ headline(entry) }}</strong
        ><time>{{ entry.at }}</time>
      </header>
      <div class="who">
        {{ entry.tier ? levels[entry.tier] + ' · ' : '' }}经手人 {{ entry.actor
        }}<span v-if="entry.recordedBy && entry.recordedBy !== entry.actor.split(' · ')[0]">
          · 登录账号 {{ entry.recordedBy }}</span
        >
      </div>
      <template v-if="entry.flow">
        <p>
          <b>{{ reasonLabel(entry) }}</b
          >　{{ entry.flow.reason }}
        </p>
        <p v-if="entry.flow.to.stage === '待接单'" class="pending-owner">
          接单前仍由{{ assignee(entry.flow.from) }}负责。
        </p>
        <details>
          <summary>查看交接明细</summary>
          <dl>
            <dt>办理前</dt>
            <dd>{{ nodeLabel(entry.flow.from) }}</dd>
            <dt>办理后</dt>
            <dd>{{ nodeLabel(entry.flow.to) }}</dd>
          </dl>
          <div v-if="entry.flow.request" class="request">
            <div>
              接收要求　{{ entry.flow.request.team }} · {{ entry.flow.request.job }} ·
              {{ entry.flow.request.grade }} · {{ entry.flow.request.member || '部门队列' }}
            </div>
            <div>接单期限　{{ new Date(entry.flow.request.due).toLocaleString('zh-CN', {hour12:false}) }}</div>
            <div>期望产出　{{ entry.flow.request.expectedOutcome }}</div>
          </div>
          <div v-if="entry.timing" class="request">{{ entry.timing.stage }}截止　{{ new Date(entry.timing.dueAt).toLocaleString('zh-CN', {hour12:false}) }} · 规则 V{{ entry.timing.version }}</div>
          <div v-if="entry.release" class="request">
            发布版本　{{ entry.release.version }}<br />生效范围　{{ entry.release.scope }}
          </div>
        </details>
      </template>
      <p v-else>{{ entry.detail }}</p>
      <el-button
        v-if="entry.materialId"
        text
        size="small"
        type="primary"
        @click="$emit('material', entry.materialId)"
        >查看关联材料</el-button
      >
    </li>
  </ol>
  <p v-if="filterable && !rows.length" class="empty">当前筛选下没有处理记录。</p>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { tierNames, type LogEntry, type Responsibility, type Tier } from './prototype'
const props = defineProps<{ entries: LogEntry[]; filterable?: boolean }>()
defineEmits<{ material: [id: string] }>()
const orders: Tier[] = [1, 2, 3]
const levels: Record<Tier, string> = { 1: '一级', 2: '二级', 3: '三级' }
const newestFirst = ref(false)
const tier = ref<Tier | ''>(''),
  kind = ref('全部记录')
watch(
  () => props.filterable,
  () => {
    tier.value = ''
    kind.value = '全部记录'
  }
)
const returns = ['原范围退回研发', '退回研发', '退回补证', '仍有问题']
const rows = computed(() => {
  const indexed = props.entries.map((entry, index) => ({ entry, index }))
  if (!props.filterable) return indexed
  const matches = indexed.filter(({ entry: e }) => {
    if (tier.value && e.tier !== tier.value) return false
    switch (kind.value) {
      case '退回与重开':
        return returns.includes(e.action)
      case '流程动作':
        return !!e.flow || e.action === '收件登记'
      case '指派与协作':
        return ['内部备注', '归并候选问题', '人员指派', '移交渠道跟进人', '补充反馈材料'].includes(
          e.action
        )
      case '标签与紧急程度':
        return ['添加分类标签', '撤回分类标签', '调整紧急程度'].includes(e.action)
      default:
        return true
    }
  })
  return newestFirst.value ? matches.reverse() : matches
})
function assignee(n: Responsibility) {
  return n.owner === n.team + '值班' ? n.team + '值班队列' : n.team + '的' + n.owner
}
function nodeLabel(n: Responsibility) {
  return levels[n.tier] + ' · ' + n.stage + ' · ' + assignee(n)
}
function headline(entry: LogEntry) {
  const flow = entry.flow
  if (!flow) return entry.action
  const { from, to, request } = flow
  if (to.stage === '待接单' && request) {
    return (
      from.team +
      '发起' +
      (request.stage === '专项核实' ? '专项协查' : '升级') +
      '，等待' +
      (request.member ? request.team + '的' + request.member : request.team) +
      '接单'
    )
  }
  switch (entry.action) {
    case '收件登记':
      return '客服建单，交产品评审'
    case '不进入研发':
      return '产品决定不进入研发，关闭工单'
    case '完成并关闭':
      return '研发完成处理，关闭工单'
    case '接单':
      return assignee(to) + '已接单，开始' + (to.stage === '专项核实' ? '专项核实' : '业务核实')
    case '提交产品评估':
      return from.team + '提交初筛结论，由' + to.team + '评估是否进入研发'
    case '提交评估':
      return from.team + '提交核实结果，由' + to.team + '评估'
    case '批准进入研发':
      return from.team + '批准修改，交' + to.team + '处理'
    case '提交复验':
      return from.team + '提交修改，由' + to.team + '复验'
    case '退回研发':
      if (from.stage === '待确认发布结果') return entry.actor.split(' · ')[0] + '确认发布结果时发现问题，退回研发修改'
      return from.team + '复验未通过，退回' + to.team + '修改'
    case '原范围退回研发':
      return from.team + '按原批准范围退回' + to.team + '修改'
    case '退回补证':
      return from.team + '退回' + to.team + '补充证据'
    case '复验通过':
      return from.team + '复验通过，交' + to.team + '安排发布'
    case '登记发布':
    case '交付已验证修复':
      if (to.stage === '待确认发布结果') return from.team + '交付' + (entry.release?.version || '修复版本') + '，由' + assignee(to) + '确认发布结果'
      return (
        from.team +
        '发布' +
        (entry.release?.version || '修复版本') +
        '，交' +
        to.team +
        (to.stage === '渠道回访' ? '回访' : '验收')
      )
    case '回传下一节点':
      return from.team + '完成验收，交' + to.team + (to.stage === '渠道回访' ? '回访' : '继续验收')
    case '仍有问题':
      return '原渠道回访仍有问题，交' + to.team + '重新核实'
    case '终止并关闭':
      return from.team + '在' + from.stage + '阶段终止并关闭工单'
    case '标记重复登记':
      return '本单为重复登记，已关闭并关联原单'
    case '登记补充结果':
      return '材料已收到，交回' + assignee(to) + '继续' + to.stage
    case '请求补充':
      return from.team + '请求补充材料'
    case '确认并关闭':
      return entry.actor.split(' · ')[0] + '确认发布结果，关闭工单'
    case '确认解决':
      return '原渠道回访确认解决，工单关闭'
    case '转业务处置':
      return from.team + '决定转业务处理，交' + to.team + '跟进'
    case '登记处理办法':
      return from.team + '已登记处理办法，交' + assignee(to) + '回访'
    default:
      return entry.action
  }
}
function reasonLabel(entry: LogEntry) {
  if (returns.includes(entry.action)) return '退回原因'
  if (entry.action === '终止并关闭') return '终止原因'
  if (entry.action === '接单') return '排查计划'
  if (entry.flow?.to.stage === '待接单') return '交接原因'
  if (entry.action === '批准进入研发') return '批准依据'
  if (entry.action === '提交复验') return '修改说明'
  if (entry.action === '提交产品评估') return '初筛结论'
  if (entry.action === '提交评估') return '核实情况'
  return '处置说明'
}
</script>
<style scoped>
.ledger-tools,
header {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.ledger-tools {
  padding: 0 0 8px;
  gap: 6px;
}
.history-filters summary {
  cursor: pointer;
  font-size: 12px;
  color: var(--el-color-primary);
}
.filter-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-top: 3px;
}
.ledger-tools label,
.ledger-tools small,
.who,
time,
.empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.timeline {
  list-style: none;
  margin: 0;
  padding: 0;
}
.timeline li {
  margin-left: 5px;
  border-left: 2px solid var(--el-border-color-light);
  position: relative;
  padding: 2px 0 9px 12px;
  overflow-wrap: anywhere;
}
.timeline li:before {
  content: '';
  position: absolute;
  top: 9px;
  left: -5px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--el-color-primary);
}
.timeline li.returned:before {
  background: var(--el-color-warning);
}
.returned header strong {
  color: var(--el-color-warning);
}
header {
  justify-content: space-between;
}
header strong {
  font-size: 14px;
}
.who {
  margin: 2px 0;
}
.request {
  background: var(--el-fill-color-light);
  padding: 2px 5px;
  border-radius: 4px;
}
p,
.request {
  font-size: 13px;
  line-height: var(--workspace-leading);
  margin: 3px 0 0;
}
.request {
  padding: 4px 8px;
}
.timeline details {
  margin: 3px 0;
  font-size: 12px;
}
.timeline summary {
  cursor: pointer;
  color: var(--el-color-primary);
  width: fit-content;
}
.timeline dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 8px;
}
.timeline dd {
  margin: 0;
}
.timeline dt,
.pending-owner,
.timeline p b {
  color: var(--el-text-color-secondary);
}
.timeline p b {
  font-weight: 500;
}
</style>
