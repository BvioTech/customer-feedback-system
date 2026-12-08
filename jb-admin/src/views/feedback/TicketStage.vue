<template>
  <span class="ticket-stage" :data-tier="currentTier(ticket)" :data-closed="ticket.stage === '已结案'">
    <i aria-hidden="true"></i>{{ stageLabel(ticket) }}
  </span>
</template>
<script setup lang="ts">
import { currentTier, stageLabel, type Ticket } from './prototype'
defineProps<{ ticket: Ticket }>()
</script>
<style scoped>
.ticket-stage {
  --stage-color: var(--primary-color);
  display: inline-flex; align-items: center; gap: 5px; max-width: 100%;
  border-radius: 999px; padding: 3px 9px; font-size: 12px; line-height: 1.4;
  color: var(--stage-color); background: color-mix(in srgb, var(--stage-color) 9%, var(--el-bg-color));
}
.ticket-stage[data-tier='2'] { --stage-color: var(--status-warning); }
.ticket-stage[data-tier='3'] { --stage-color: var(--secondary-color); }
.ticket-stage[data-closed='true'] { --stage-color: var(--el-text-color-secondary); }
.ticket-stage i { width: 7px; height: 7px; flex: none; border: 1.5px solid currentColor; border-radius: 50%; }
.ticket-stage[data-tier='3'] i, .ticket-stage[data-closed='true'] i { background: currentColor; }
</style>
