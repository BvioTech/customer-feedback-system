<template>
  <p class="problem-copy"><span
    v-for="(part, index) in parts"
    :key="index"
    :class="{ 'paragraph-gap': index % 2 === 1 }"
  >{{ part }}</span></p>
</template>

<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ text?: string }>()

// Keep the source separators in the DOM while giving blank-line runs a compact visual height.
const parts = computed(() => {
  if (!props.text?.trim()) return ['原始反馈见附件材料。']
  return props.text.replace(/\r\n?/g, '\n').split(/(\n(?:[^\S\n]*\n)+)/)
})
</script>

<style scoped>
.problem-copy {
  margin: 0;
  font-size: var(--workspace-text);
  line-height: 0;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.problem-copy > span:not(.paragraph-gap) { line-height: var(--workspace-leading); }
.paragraph-gap {
  display: inline-block;
  vertical-align: top;
  width: 100%;
  height: 4px;
  overflow: hidden;
}
</style>
