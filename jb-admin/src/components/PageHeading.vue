<template>
  <header class="page-heading">
    <div class="page-heading-main">
      <span v-if="icon" class="page-symbol" aria-hidden="true"
        ><el-icon><component :is="icon" /></el-icon
      ></span>
      <div class="heading-copy">
        <h1>{{ title }}</h1>
        <p v-if="description">{{ description }}</p>
      </div>
    </div>
    <div v-if="$slots.default" class="page-actions"><slot /></div>
  </header>
</template>
<script setup lang="ts">
import type { Component } from 'vue'
defineProps<{ title: string; description?: string; icon?: Component }>()
</script>
<style scoped>
header.page-heading {
  background: transparent;
  border: 0;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.page-heading-main,
.page-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.page-actions {
  flex-wrap: wrap;
}
.page-symbol {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: var(--workspace-section);
  flex: none;
}
.heading-copy { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 9px; }
h1 {
  margin: 0;
  font-size: var(--workspace-title);
  line-height: 1.3;
  letter-spacing: -.01em;
  font-weight: 650;
  color: var(--heading-color);
}
p {
  font-size: 13px;
  line-height: var(--workspace-leading);
  margin: 0;
  color: var(--el-text-color-secondary);
}
@media (max-width: 650px) {
  .page-symbol {
    width: 24px;
    height: 24px;
  }
  .page-heading-main {
    gap: 4px;
  }
  header.page-heading {
    margin-bottom: 8px;
  }
}

.page-symbol { width: 32px; height: 32px; border-radius: 10px; background: var(--el-color-primary-light-9); color: var(--primary-color); }
.heading-copy { align-items: center; }
.heading-copy p { padding-inline-start: 3px; }
@media (max-width: 650px) { .heading-copy p { padding: 0; border: 0; } }
</style>
