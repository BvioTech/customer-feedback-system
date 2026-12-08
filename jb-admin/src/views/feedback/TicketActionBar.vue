<template>
  <div v-if="actions.length || canTransfer" class="ticket-bar" role="region" aria-label="工单操作">
    <el-dropdown v-if="canTransfer" trigger="click" placement="bottom-end"
      popper-class="feedback-popup" @command="choose">
      <el-button class="more" aria-label="更多操作" title="更多操作">
        <span class="more-label">更多操作</span>
        <el-icon class="more-arrow" aria-hidden="true"><ArrowDown /></el-icon>
        <el-icon class="more-icon" aria-hidden="true"><MoreFilled /></el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-if="canReassign" command="assign">人员指派</el-dropdown-item>
          <el-dropdown-item v-if="canTransfer" command="contact">移交跟进人</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <el-button v-for="action in actions" :key="action.label" :type="action.label === '不进入研发' ? 'default' : 'primary'" @click="emit('act', action)">
      {{ action.label }}
    </el-button>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, MoreFilled } from '@element-plus/icons-vue'
import type { Action, Ticket } from './prototype'
import { useFeedbackSession } from './session'

const props = defineProps<{ ticket: Ticket }>()
const emit = defineEmits<{ act: [action: Action]; assign: []; contact: [] }>()
const session = useFeedbackSession()
const actions = computed(() => session.viewer ? session.actionsFor(props.ticket) : [])
const canTransfer = computed(() => !!session.viewer && props.ticket.stage !== '已结案' && session.canAssign(props.ticket))

const canReassign = computed(() => canTransfer.value && (!props.ticket.awaitingInfo || !session.activeStaff.includes(props.ticket.awaitingInfo.collector)))
function choose(command: string) {
  if (command === 'assign' && canReassign.value) emit('assign')
  else if (command === 'contact' && canTransfer.value) emit('contact')

}
</script>
<style scoped>
.ticket-bar { display: flex; align-items: center; gap: 6px; }
.ticket-bar .el-button { margin: 0; min-height: 32px; }
.ticket-bar .el-icon { margin-left: 5px; }
.ticket-bar .more-icon { display: none; }
@container (max-width: 460px) {
  .ticket-bar .el-button { padding-inline: 8px; min-height: 36px; }
  .more-label, .ticket-bar .more-arrow { display: none; }
  .ticket-bar .more-icon { display: inline-flex; margin: 0; }
  .ticket-bar .more { width: 36px; }
}
</style>
