<template>
  <el-drawer v-model="open" class="ticket-peek" title="工单快览" size="min(530px, 100%)"
    append-to-body destroy-on-close @closed="$emit('closed')">
    <template v-if="ticket">
      <header ref="identity" class="identity">
        <div class="eyeline"><span>{{ ticket.id }}</span><span>{{ ticket.source }}</span></div>
        <h2>{{ ticket.title }}</h2>
        <div class="properties"><TicketStage :ticket="ticket" />
          <span>当前处置人 <strong>{{ currentHandler(ticket) }}</strong></span></div>
      </header>
      <CaseMaterials :key="ticket.id" :ticket="ticket" read-only />
      <section class="summary"><h3>问题描述</h3><ProblemDescription :text="ticket.quote" /></section>
      <CaseProgress :ticket="ticket" />
    </template>
    <template #footer>
      <div class="peek-footer">
        <span class="pager">
          <el-button :icon="ArrowLeft" :disabled="index <= 0" aria-label="上一张工单" @click="$emit('step', -1)" />
          <span>{{ index + 1 }} / {{ count }}</span>
          <el-button :icon="ArrowRight" :disabled="index >= count - 1" aria-label="下一张工单" @click="$emit('step', 1)" />
        </span>
        <el-button type="primary" :disabled="!ticket" @click="$emit('detail')">进入工单详情</el-button>
      </div>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import CaseMaterials from './CaseMaterials.vue'
import CaseProgress from './CaseProgress.vue'
import TicketStage from './TicketStage.vue'
import type { Ticket } from './prototype'
import { currentHandler } from './queueFacts'
import ProblemDescription from './ProblemDescription.vue'
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ ticket?: Ticket; index: number; count: number }>()
const identity = ref<HTMLElement>()
watch(() => props.ticket?.id, () => identity.value?.parentElement?.scrollTo({ top: 0 }), { flush: 'post' })
defineEmits<{ step: [delta: number]; detail: []; closed: [] }>()
</script>
<style>
.el-drawer.ticket-peek { --el-drawer-padding-primary: 18px; max-width: 100vw; }
@media (min-width: 650px) {
  .el-drawer.ticket-peek { top: 8px; right: 8px; height: calc(100% - 16px); border-radius: var(--panel-radius); overflow: hidden; }
}
.ticket-peek .el-drawer__header { margin: 0; padding: 13px 18px; align-items: center; border-bottom: 1px solid var(--el-border-color-light); }
.ticket-peek .el-drawer__title { font-size: 14px; font-weight: 600; color: var(--el-text-color-primary); }
.ticket-peek .el-drawer__body { container-type: inline-size; font-size: 13px; }
.ticket-peek .el-drawer__footer { padding: 9px 18px; border-top: 1px solid var(--el-border-color-light); }
</style>
<style scoped>
.identity { margin-bottom: 14px; }
.eyeline, .properties, .peek-footer, .pager { display: flex; align-items: center; gap: 9px; }
.eyeline, .properties, .pager { font-size: 12px; color: var(--el-text-color-secondary); }
.eyeline span:first-child, .pager { font-variant-numeric: tabular-nums; }
.identity h2 { margin: 5px 0 8px; font-weight: 650; font-size: var(--workspace-title); line-height: 1.4; overflow-wrap: anywhere; }
.properties { flex-wrap: wrap; }
.properties strong { color: var(--el-text-color-primary); font-weight: 600; }
.summary { border-top: 1px solid var(--el-border-color-light); padding-block: 10px; margin-top: 12px; }
.summary h3 { font-size: var(--workspace-section); font-weight: 600; }
.summary h3 { margin-bottom: 4px; }
.peek-footer { justify-content: space-between; }
.pager .el-button { margin: 0; padding: 5px; min-width: 28px; }
</style>
