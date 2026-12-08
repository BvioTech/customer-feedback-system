<template>
  <section class="journal" aria-label="版本发布记录">
    <div class="journal-head">
      <h3>版本发布记录</h3>
      <select class="feedback-select" aria-label="选择发布版本" v-model="version">
        <option value="">全部版本</option>
        <option v-for="v in versions" :key="v">{{ v }}</option>
      </select>
    </div>
    <ul>
      <li v-for="row in filtered" :key="row.key" class="ticket-list-row" @click="openTicketRow">
        <div>
          <strong>{{ row.version }}</strong
          ><span>{{ row.scope }}</span>
        </div>
        <TicketLink :id="row.ticket.id" tab="history">
          {{ row.ticket.id }} · {{ row.ticket.title }}</TicketLink
        ><small>{{ row.at }} · {{ row.actor }}</small>
      </li>
    </ul>
    <p v-if="!filtered.length">{{ query.trim() || version ? '没有匹配的发布记录' : '尚未登记发布' }}</p>
  </section>
</template>
<script setup lang="ts">
import TicketLink from './TicketLink.vue'
import { openTicketRow } from './ticketRow'

import { computed, ref } from 'vue'
import { useFeedbackSession } from './session'
const props = defineProps<{ query: string }>()
const session = useFeedbackSession(),
  version = ref('')
const rows = computed(() =>
  session.tickets
    .flatMap((ticket) => {
      const events = ticket.logs.filter((e) => e.release || e.action === '登记发布')
      return events.map((e, i) => {
        const release = e.release || (i === events.length - 1 ? ticket.release : undefined)
        return {
          key: ticket.id + '-' + i,
          ticket,
          version: release?.version || '未记录版本',
          scope: release?.scope || '范围未登记',
          at: e.at,
          actor: e.actor,
          seq: i
        }
      })
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.seq - a.seq)
)
const versions = computed(() => [...new Set(rows.value.map((r) => r.version))])
const filtered = computed(() =>
  rows.value.filter(r => (!version.value || r.version === version.value) &&
    [r.ticket.title, r.ticket.id, r.ticket.owner, r.version, r.scope, r.actor].join(' ').toLowerCase().includes(props.query.trim().toLowerCase()))
)
</script>
<style scoped src="./module.css">
.journal {
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-light);
}
.journal li {
  border-inline-start: 3px solid var(--el-color-primary);
  border-radius: 8px;
  background: var(--el-bg-color);
  padding: 6px 10px;
}
.journal strong {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
</style>
<style scoped>
.journal {
  padding: 9px 16px;
  border-top: 1px solid var(--el-border-color-light);
}
.journal-head,
.journal li,
.journal li div {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.journal-head {
  justify-content: space-between;
}
.journal h3 {
  font-size: var(--workspace-section);
}
.journal ul {
  padding: 0;
  margin: 4px 0 0;
  list-style: none;
}
.journal li {
  padding: 5px 0;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.journal small {
  margin: 0 0 0 auto;
}
.journal strong {
  color: var(--el-color-primary);
}
.journal {
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-light);
}
.journal li {
  border-inline-start: 3px solid var(--el-color-primary);
  border-radius: 8px;
  background: var(--el-bg-color);
  padding: 6px 10px;
}
.journal strong {
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
</style>
