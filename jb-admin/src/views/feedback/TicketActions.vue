<template>
  <div v-if="actions.length" class="ticket-actions" @click.stop>
    <el-button size="small" @click="$emit('act', actions[0].label)">{{
      actions[0].label
    }}</el-button>
    <el-dropdown
      v-if="actions.length > 1"
      trigger="click"
      popper-class="feedback-popup"
      @command="$emit('act', $event)"
    >
      <el-button size="small" aria-label="更多办理操作" title="更多办理操作"
        ><el-icon><MoreFilled /></el-icon
      ></el-button>
      <template #dropdown
        ><el-dropdown-menu
          ><el-dropdown-item
            v-for="action in actions.slice(1)"
            :key="action.label"
            :command="action.label"
            :divided="action.label === '终止并关闭'"
            >{{ action.label }}</el-dropdown-item
          ></el-dropdown-menu
        ></template
      >
    </el-dropdown>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { MoreFilled } from '@element-plus/icons-vue'
import { useFeedbackSession } from './session'
import { type Ticket } from './prototype'
const props = defineProps<{ ticket: Ticket; person?: string }>()
defineEmits<{ act: [label: string] }>()
const session = useFeedbackSession()
const actions = computed(() => session.actionsFor(props.ticket, props.person))
</script>
<style scoped>
.ticket-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.ticket-actions .el-button {
  min-height: 28px;
}
</style>
