<template>
  <nav class="pagination" aria-label="工单分页">
    <span>共 {{ total }} 条</span>
    <label>每页条数
      <select v-model.number="listSize" class="feedback-select" aria-label="每页条数">
        <option v-for="n in [10, 20, 50, 100]" :key="n" :value="n">{{ n }} 条</option>
      </select>
    </label>
    <el-pagination v-model:current-page="listPage" :page-size="listSize" :total="total"
      :pager-count="5" layout="prev, pager, next" prev-text="上一页" next-text="下一页" />
  </nav>
</template>
<script setup lang="ts">
defineProps<{total: number}>()
const listPage = defineModel<number>('page', {required:true})
const listSize = defineModel<number>('size', {required:true})
</script>
<style scoped>
.pagination { display:flex; align-items:center; justify-content:flex-end; flex-wrap:wrap; gap:6px 12px; padding:7px 14px; border-top:1px solid var(--el-border-color-lighter); font-size:13px; }
.pagination label { display:flex; align-items:center; gap:4px; }
.pagination :deep(.el-pagination) { flex-wrap:wrap; }
</style>
