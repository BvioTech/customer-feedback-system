<template>
  <section class="journey" aria-label="闭环进度">
    <header>
      <h3><el-icon aria-hidden="true"><Connection /></el-icon>闭环进度</h3>
      <span>最近更新　{{ ticket.logs[ticket.logs.length - 1]?.at || '暂无记录' }}</span>
    </header>
    <ol class="track">
      <li
        v-for="(step, i) in steps"
        :key="step"
        :data-state="state(i)"
        :aria-current="i === active ? 'step' : undefined"
      >
        <div class="rail" aria-hidden="true"><i>{{ i + 1 }}</i></div>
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
import { Connection } from '@element-plus/icons-vue'
import {
  stageLabel,
  currentTier,
  type Ticket
} from './prototype'
import { dueTime, operators } from './desk'
const props = defineProps<{ ticket: Ticket }>()
const steps = ['一级 · 渠道初筛', '二级 · 分析评估', '三级 · 研发交付']
const active = computed(() => currentTier(props.ticket) - 1)
const handled = computed(() => {
  const people = steps.map(() => new Set<string>())
  for (const entry of props.ticket.logs) {
    if (entry.flow) {
      // Acceptance is performed by the receiving team. Other decisions belong to the sender.
      const node = entry.action === '接单' ? entry.flow.to : entry.flow.from
      people[node.tier - 1].add(entry.actor.split(' · ')[0])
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
      stages.add(e.flow.from.tier - 1)
      stages.add(e.flow.to.tier - 1)
    }
  return stages
})
function state(i: number) {
  if (i === active.value && ['结果回传', '渠道回访'].includes(props.ticket.stage)) return props.ticket.stage === '结果回传' ? '交付验收中' : '渠道回访中'
  if (i === active.value)
    return props.ticket.stage === '已结案'
      ? stageLabel(props.ticket)
      : props.ticket.stage === '待接单'
        ? '等待接单'
        : props.ticket.awaitingInfo
          ? '待补充'
          : '当前环节'
  if (visited.value.has(i)) return '已办理'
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
  margin-bottom: 9px;
  overflow: hidden;
}
header,
.track,
.handoff {
  padding: 8px 15px;
}
header {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  align-items: center;
  padding-bottom: 0;
}
h3 {
  margin: 0;
  font-size: var(--workspace-section);
}
header span,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.track {
  list-style: none;
  margin: 0;
  display: grid;
}
.track li {
  position: relative;
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: baseline;
  column-gap: 6px;
  padding: 3px 0;
}
.track strong { grid-column: 2; font-size: 13px; font-weight: 550; }
.track li > small { grid-column: 3; grid-row: 1; }
.step-people {
  grid-column: 2 / -1;
  grid-row: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  font-size: 12px;
  line-height: var(--workspace-leading);
  overflow-wrap: anywhere;
}
.step-people span { color: var(--el-text-color-secondary); }
.pending-person { font-weight: 600; }
.pending-person span { font-weight: 400; }
.rail { grid-column: 1; grid-row: 1; align-self: start; }
.rail i {
  position: relative;
  display: grid;
  place-items: center;
  width: 19px;
  height: 19px;
  font: 600 11px/1 var(--ui-font);
  color: var(--el-text-color-secondary);
  box-sizing: border-box;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 50%;
}
.track li:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 9px;
  top: 10px;
  bottom: -10px;
  width: 1px;
  background: var(--el-border-color);
}
li[data-state='已办理'] i, li[data-state='已结案'] i {
  background: var(--el-color-success-light-9);
  color: var(--el-text-color-primary);
  border-color: var(--el-color-success-light-5);
}
li[aria-current] i {
  outline: 3px solid var(--el-color-primary-light-9);
  color: var(--text-color-dark);
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
}
li[aria-current] strong, li[aria-current] small { color: var(--el-color-primary); }
.handoff {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  background: var(--el-fill-color-light);
  border-top: 1px solid var(--el-border-color-lighter);
}
.handoff div {
  display: grid;
  gap: 2px;
}
.handoff b {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.return-route {
  padding: 7px 15px;
  border-top: 1px solid var(--el-border-color-lighter);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
}
.return-route ol {
  padding: 0;
  margin: 0;
  list-style: none;
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.return-route li {
  display: flex;
  align-items: center;
  gap: 3px;
}
.return-route li + li:before {
  content: '→';
  color: var(--el-text-color-secondary);
}
.return-route li[aria-current],
.return-route li[aria-current] small {
  color: var(--el-color-primary);
}
header, .track { padding: 12px 15px; }
header { padding-bottom: 0; flex-wrap: wrap; }
.track { padding-block: 4px 7px; }
.handoff { padding: 5px 11px; gap: 4px; }
.handoff div { align-content: start; }
.handoff b { font-weight: 600; }
@container (max-width: 740px) {
  .track li { grid-template-columns: 20px minmax(0, 1fr) auto; }
  .track li > small { grid-column: 3; }
  .step-people { grid-column: 2 / -1; grid-row: 2; }
}
.journey { border-color: var(--el-border-color-light); border-radius: var(--panel-radius); }

header h3 { display: inline-flex; gap: 7px; align-items: center; font-weight: 650; }
header h3 .el-icon { color: var(--el-color-primary); }
.track { padding-inline: 16px; }
.track li { padding-block: 5px; }
.track li > small { padding: 2px 7px; border-radius: 999px; font-size: 11px; }
.track li[aria-current] > small { background: var(--el-color-primary-light-9); }
.step-people { padding-top: 2px; }
.handoff { margin: 0 12px 11px; padding: 8px 9px; border: 0; border-radius: 10px; }
.handoff div + div { padding-left: 7px; border-left: 1px solid var(--el-border-color-light); }

.progress-summary {container:progress-summary / inline-size}
.progress-summary .handoff {grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr))}
@container progress-summary (min-width:510px) {
  .track {grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:0;padding:9px 0}
  .track li {grid-template-columns:19px minmax(0,1fr);grid-template-rows:auto auto auto;align-items:start;align-content:start;gap:2px 6px;padding:1px 10px}
  .track li + li {border-left:1px solid var(--el-border-color-lighter)}
  .track li:not(:last-child)::before {display:none}
  .track strong {grid-column:2;grid-row:1}
  .track li > small {grid-column:2;grid-row:2;justify-self:start;line-height:1.3;padding:1px 5px}
  .step-people {grid-column:2;grid-row:3;gap:0 6px;padding-top:0;line-height:1.4}
  .handoff {display:flex;flex-wrap:wrap;gap:3px 16px;margin:0;border-radius:0;border-top:1px solid var(--el-border-color-lighter);padding:6px 12px;background:var(--el-fill-color-extra-light)}
  .handoff div {display:block;min-width:0}
  .handoff div + div {border:0;padding:0}
  .handoff small {margin-right:6px}
  .handoff b {font-weight:550}
}

</style>
