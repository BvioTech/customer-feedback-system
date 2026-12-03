<template>
  <header class="page-heading">
    <div class="page-heading-main">
      <span v-if="icon" class="page-symbol" aria-hidden="true"
        ><el-icon><component :is="icon" /></el-icon
      ></span>
      <div>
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
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.page-heading-main,
.page-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.page-actions {
  flex-wrap: wrap;
}
.page-symbol {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 21px;
  flex: none;
}
h1 {
  margin: 0;
  font-size: clamp(22px, 2vw, 29px);
  line-height: 1.3;
  letter-spacing: -0.035em;
  font-weight: 650;
  color: var(--heading-color);
}
p {
  font-size: 13px;
  line-height: 1.55;
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
}
@media (max-width: 650px) {
  .page-symbol {
    width: 34px;
    height: 34px;
  }
  .page-heading-main {
    gap: 8px;
  }
  header.page-heading {
    margin-bottom: 14px;
  }
}
</style>
