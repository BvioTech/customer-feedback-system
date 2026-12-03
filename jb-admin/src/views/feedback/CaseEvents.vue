<template>
  <div v-if="filterable" class="ledger-tools">
    <label
      >经办层级
      <select v-model="tier">
        <option value="">全部层级</option>
        <option v-for="n in orders" :key="n" :value="n">{{ tierNames[n] }}</option>
      </select></label
    >
    <label
      >记录类型
      <select v-model="kind">
        <option>全部记录</option>
        <option>流程动作</option>
        <option>退回与重开</option>
        <option>指派与协作</option>
      </select></label
    >
    <small>{{ rows.length }} 条 · 最近在前</small>
  </div>
  <ol class="timeline">
    <li v-for="(entry, i) in rows" :key="i" :class="{ returned: returns.includes(entry.action) }">
      <header>
        <strong>{{ entry.action }}</strong
        ><time>{{ entry.at }}</time>
      </header>
      <div class="who">
        {{ entry.tier ? tierNames[entry.tier] + '　·　' : '' }}{{ entry.actor }}
      </div>
      <template v-if="entry.flow">
        <div class="route">
          <span>{{ nodeLabel(entry.flow.from) }}</span
          ><b aria-label="转至">→</b><span>{{ nodeLabel(entry.flow.to) }}</span>
        </div>
        <p>{{ entry.flow.reason }}</p>
        <div v-if="entry.flow.request" class="request">
          <div>
            接收要求　{{ entry.flow.request.team }} · {{ entry.flow.request.job }} ·
            {{ entry.flow.request.grade }} · {{ entry.flow.request.member || '部门队列' }}
          </div>
          <div>接单期限　{{ entry.flow.request.due.replace('T', ' ') }}</div>
          <div>期望产出　{{ entry.flow.request.expectedOutcome }}</div>
        </div>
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
  if (!props.filterable) return props.entries
  return props.entries.filter((e) => {
    if (tier.value && e.tier !== tier.value) return false
    switch (kind.value) {
      case '退回与重开':
        return returns.includes(e.action)
      case '流程动作':
        return !!e.flow || e.action === '收件登记'
      case '指派与协作':
        return ['内部备注', '归并候选问题', '人员指派', '补充反馈材料'].includes(e.action)
      default:
        return true
    }
  })
})
function nodeLabel(n: Responsibility) {
  return n.stage + ' · ' + n.team + ' / ' + (n.owner === n.team + '值班' ? '值班队列' : n.owner)
}
</script>
<style scoped>
.ledger-tools,
header,
.route {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ledger-tools {
  padding-bottom: 8px;
}
.ledger-tools label,
.ledger-tools small,
.who,
time,
.empty {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
select {
  font: inherit;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 4px;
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
  padding: 4px 0 16px 16px;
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
  margin: 3px 0;
}
.route {
  font-size: 12px;
  margin-top: 8px;
}
.route span,
.request {
  background: var(--el-fill-color-light);
  padding: 4px 7px;
  border-radius: 4px;
}
.route b {
  color: var(--el-text-color-secondary);
}
p,
.request {
  font-size: 13px;
  line-height: 1.6;
  margin: 6px 0 0;
}
.request {
  padding: 7px 10px;
}
</style>
