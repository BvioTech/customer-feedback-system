<template>
  <section class="journey" aria-label="闭环进度">
    <header>
      <h3>闭环进度</h3>
      <span>最近更新　{{ ticket.logs[ticket.logs.length - 1]?.at || '暂无记录' }}</span>
    </header>
    <ol class="track">
      <li
        v-for="(step, i) in steps"
        :key="step"
        :data-state="state(i)"
        :aria-current="i === active ? 'step' : undefined"
      >
        <div class="rail"><i aria-hidden="true"></i></div>
        <strong>{{ step }}</strong>
        <small>{{ state(i) }}</small>
        <div v-if="assignments[i].length || handled[i].size" class="step-people">
          <div v-for="line in assignments[i]" :key="line.label" class="pending-person">
            <span>{{ line.label }}</span> {{ line.name }}
          </div>
          <div v-if="handled[i].size" class="handled">
            <span>经手人</span> {{ [...handled[i]].join('、') }}
          </div>
        </div>
      </li>
    </ol>
    <div class="handoff">
      <div>
        <small>{{ ticket.stage === '已结案' ? '结案记录人' : '当前责任方' }}</small
        ><b
          >{{ ticket.team }} ·
          {{ ticket.owner === ticket.team + '值班' ? '值班队列' : ticket.owner }}</b
        >
      </div>
      <div>
        <small>{{
          ticket.target ? '等待接收' : ticket.stage === '已结案' ? '结案结果' : '当前事项'
        }}</small
        ><b>{{ next }}</b>
      </div>
      <div v-if="ticket.stage !== '已结案'">
        <small>{{
          ticket.awaitingInfo ? '下次跟进时间' : ticket.target ? '接单期限' : '处理期限'
        }}</small
        ><b>{{ new Date(dueTime(ticket)).toLocaleString('zh-CN', { hour12: false }) }}</b>
      </div>
    </div>
    <div v-if="ticket.stage === '结果回传'" class="return-route" aria-label="本轮回传路径">
      <strong>本轮回传路径</strong>
      <ol>
        <li
          v-for="(team, i) in [...ticket.returnPath].reverse()"
          :key="i"
          :aria-current="
            ticket.returnPath.length - 1 - i === ticket.returnStep ? 'step' : undefined
          "
        >
          {{ team
          }}<small>{{
            ticket.returnPath.length - 1 - i > ticket.returnStep
              ? '已验收'
              : ticket.returnPath.length - 1 - i === ticket.returnStep
                ? '当前验收'
                : team === ticket.returnPath[0]
                  ? '待回访'
                  : '待验收'
          }}</small>
        </li>
      </ol>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import {
  stageLabel,
  currentTier,
  responsibility,
  type Responsibility,
  type Ticket
} from './prototype'
import { dueTime, operators } from './desk'
const props = defineProps<{ ticket: Ticket }>()
const steps = [
  '一级 · 渠道初筛',
  '二级 · 分析评估',
  '三级 · 研发交付',
  '二级 · 交付验收',
  '一级 · 回访结案'
]
function phase(node: Responsibility) {
  if (node.stage === '结果回传') return 3
  if (node.stage === '已结案' && props.ticket.resolution?.stoppedAt) return node.tier - 1
  if (node.stage === '渠道回访' || node.stage === '已结案') return 4
  return node.tier - 1
}
const active = computed(() => phase(responsibility(props.ticket)))
const handled = computed(() => {
  const people = steps.map(() => new Set<string>())
  for (const entry of props.ticket.logs) {
    if (entry.flow) {
      // Acceptance is performed by the receiving team. Other decisions belong to the sender.
      const node = entry.action === '接单' ? entry.flow.to : entry.flow.from
      people[phase(node)].add(entry.actor.split(' · ')[0])
    } else if (entry.action === '收件登记') {
      people[0].add(entry.actor.split(' · ')[0])
    }
  }
  return people
})
const assignments = computed(() => {
  const t = props.ticket
  const rows = steps.map((): { label: string; name: string }[] => [])
  if (t.stage === '已结案') return rows
  const current = rows[active.value]
  if (t.owner === t.team + '值班') {
    const candidates = operators(t).map((s) => s.name)
    current.push({ label: '待分派', name: t.team })
    if (!t.target && !t.awaitingInfo && candidates.length)
      current.push({ label: '可办理', name: candidates.join('、') })
  } else {
    current.push({ label: '当前负责人', name: t.owner })
  }
  if (t.awaitingInfo) current.push({ label: '待补充', name: t.awaitingInfo.collector })
  if (t.target) rows[1].push({ label: '待接单', name: t.target.member || t.target.team + '队列' })
  return rows
})
const visited = computed(() => {
  const stages = new Set([0, active.value])
  for (const e of props.ticket.logs)
    if (e.flow) {
      stages.add(phase(e.flow.from))
      stages.add(phase(e.flow.to))
    }
  return stages
})
function state(i: number) {
  if (i === active.value)
    return props.ticket.stage === '已结案'
      ? stageLabel(props.ticket)
      : props.ticket.stage === '待接单'
        ? '等待接单'
        : props.ticket.awaitingInfo
          ? '待补充'
          : '当前环节'
  if (visited.value.has(i)) return i > active.value ? '前轮已办理' : '已办理'
  if (props.ticket.target && i === 1 && currentTier(props.ticket) === 1) return '待接收'
  return i < active.value || props.ticket.stage === '已结案' ? '未经过' : '尚未进入'
}
const next = computed(() => {
  const t = props.ticket
  if (t.awaitingInfo) return '等待 ' + t.awaitingInfo.collector + ' 补充材料'
  if (t.target) return t.target.team + ' · ' + (t.target.member || '部门队列')
  if (t.resolution && t.stage === '已结案')
    return t.resolution.category + ' · ' + t.resolution.evidence
  return t.stage
})
</script>
<style scoped>
.journey {
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  background: var(--el-bg-color);
  margin-bottom: 16px;
  overflow: hidden;
}
header,
.track,
.handoff {
  padding: 14px 20px;
}
header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
  padding-bottom: 0;
}
h3 {
  margin: 0;
  font-size: 16px;
}
header span,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.track {
  margin: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0;
  padding-bottom: 17px;
}
.track li {
  min-width: 0;
  display: grid;
  align-content: start;
  gap: 4px;
}
.track strong {
  font-size: 14px;
}
.step-people {
  padding-inline-end: 8px;
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  color: var(--el-text-color-primary);
}
.step-people span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.pending-person {
  font-weight: 600;
}
.pending-person span {
  font-weight: 400;
}
.rail {
  position: relative;
  height: 14px;
  display: flex;
  align-items: center;
}
.rail:after {
  content: '';
  height: 2px;
  background: var(--el-border-color);
  flex: 1;
}
.track li:last-child .rail:after {
  display: none;
}
.rail i {
  width: 9px;
  height: 9px;
  border: 2px solid var(--el-border-color);
  border-radius: 50%;
  background: var(--el-bg-color);
}
li[data-state='已办理'] i,
li[data-state='前轮已办理'] i,
li[data-state='已结案'] i {
  background: var(--el-color-success);
  border-color: var(--el-color-success);
}
li[aria-current] i {
  outline: 3px solid var(--el-color-primary-light-8);
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
}
li[aria-current] strong,
li[aria-current] small {
  color: var(--el-color-primary);
}
.handoff {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  background: var(--el-fill-color-light);
  border-top: 1px solid var(--el-border-color-lighter);
}
.handoff div {
  display: grid;
  gap: 4px;
}
.handoff b {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.return-route {
  padding: 12px 20px;
  border-top: 1px solid var(--el-border-color-lighter);
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
}
.return-route ol {
  padding: 0;
  margin: 0;
  list-style: none;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.return-route li {
  display: flex;
  align-items: center;
  gap: 5px;
}
.return-route li + li:before {
  content: '→';
  color: var(--el-text-color-secondary);
}
.return-route li[aria-current],
.return-route li[aria-current] small {
  color: var(--el-color-primary);
}
@media (max-width: 800px) {
  .track {
    grid-template-columns: 1fr;
    gap: 0;
  }
  .track li {
    grid-template-columns: 16px 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
  }
  .step-people {
    grid-column: 2 / -1;
    padding: 0 0 4px;
  }
  .rail:after {
    display: none;
  }
  .handoff {
    grid-template-columns: 1fr;
  }
  .handoff div {
    grid-template-columns: 85px 1fr;
  }
  header {
    flex-wrap: wrap;
  }
}
.journey {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
.track li[aria-current] strong,
.handoff b {
  font-weight: 650;
}
.handoff {
  background: var(--el-fill-color-lighter);
  border-radius: 9px;
  padding: 12px;
}
</style>
