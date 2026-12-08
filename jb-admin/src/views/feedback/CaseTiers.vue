<template>
  <section aria-label="分级处置" class="tiers">
    <h3>分级处置</h3>
    <div class="level-grid">
      <section
        v-for="row in summaries"
        :key="row.tier"
        class="level"
        :class="{ current: row.current }"
      >
        <header>
          <h4>{{ names[row.tier] }}</h4>
          <span>{{ row.status }}</span>
        </header>
        <template v-if="row.latest"
          ><div class="decision">
            <b>{{ row.latest.action }}</b>
            <p>{{ row.latest.flow?.reason || row.latest.detail }}</p>
          </div>
          <small>经办　{{ row.actors.join('、') }}</small>
        </template>
        <p v-else class="quiet">
          {{
            row.current
              ? '等待 ' + ticket.team + ' 办理'
              : row.status === '待接收'
                ? '已发起交接，接单后开始本级处置。'
                : '暂无本级处置记录。'
          }}
        </p>
        <button
          v-if="row.events.length"
          type="button"
          :aria-expanded="expanded === row.tier"
          @click="expanded = expanded === row.tier ? undefined : row.tier"
        >
          {{ expanded === row.tier ? '收起' : '查看' }}本级 {{ row.events.length }} 条记录
        </button>
      </section>
    </div>
    <div v-if="opened" class="level-events">
      <h4>{{ names[opened.tier] }} · 处置记录</h4>
      <CaseEvents :entries="opened.events" @material="$emit('material', $event)" />
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { stageLabel, currentTier, type Ticket, type Tier } from './prototype'
import CaseEvents from './CaseEvents.vue'
const props = defineProps<{ ticket: Ticket }>()
defineEmits<{ material: [id: string] }>()
const tiers: Tier[] = [1, 2, 3]
const expanded = ref<Tier>()
const names: Record<Tier, string> = {
  1: '一级 · 渠道初筛与回访',
  2: '二级 · 分析、评估与验收',
  3: '三级 · 研发交付与结果确认'
}
const summaries = computed(() =>
  tiers.map((tier) => {
    const t = props.ticket,
      events = t.logs
        .filter((e) => e.tier === tier)
        .slice()
        .reverse()
    const decisions = events.filter((e) => e.flow || e.action === '收件登记')
    const current = currentTier(t) === tier && t.stage !== '已结案'
    const reached = events.length > 0 || t.logs.some((e) => e.flow?.to.tier === tier)
    const pending = t.stage === '待接单' && tier === 2
    const pastReturn = t.stage === '待确认发布结果' || t.stage === '渠道回访' || t.stage === '结果回传' || t.stage === '已结案'
    const status = current
      ? stageLabel(t)
      : t.stage === '已结案' && tier === currentTier(t)
        ? stageLabel(t)
        : pending
          ? '待接收'
          : reached
            ? '已参与'
            : pastReturn
              ? '未经过'
              : '尚未进入'
    return {
      tier,
      current,
      status,
      events,
      latest: decisions[0],
      actors: [...new Set(decisions.map((e) => e.actor.split(' · ')[0]))]
    }
  })
)
const opened = computed(() => summaries.value.find((row) => row.tier === expanded.value))
</script>
<style scoped>
.tiers {
  margin: 8px 0 11px;
  container-type: inline-size;
}
.level-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}
@container (max-width:560px) {
  .level-grid {
    grid-template-columns: 1fr;
  }
}
.level-events {
  padding: 7px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 7px;
  margin-top: 4px;
}
.level-events h4 {
  margin-bottom: 6px;
}
.tiers h3 {
  font-size: var(--workspace-section);
  margin: 0 0 4px;
}
.level {
  padding: 7px 10px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 7px;
  margin-top: 4px;
}
.level.current {
  border-left: 3px solid var(--el-color-primary);
  padding-left: 12px;
}
.level header,
.decision {
  display: flex;
  align-items: baseline;
  gap: 4px;
  flex-wrap: wrap;
}
.level header {
  justify-content: space-between;
}
h4 {
  margin: 0;
  font-size: 14px;
}
.level header span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.level.current header span {
  color: var(--el-color-primary);
}
.decision {
  margin-top: 3px;
  line-height: var(--workspace-leading);
  font-size: 13px;
}
.decision p,
.quiet {
  margin: 0;
}
.quiet,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
small,
.quiet {
  display: block;
  margin-top: 3px;
}
.level button {
  margin-top: 4px;
  background: transparent;
  border: 0;
  padding: 0;
  text-align: left;
  font-size: 12px;
  color: var(--el-color-primary);
  cursor: pointer;
}
</style>
