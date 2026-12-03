<template>
  <section class="picker" aria-label="待添加附件">
    <div
      class="drop"
      :class="{ over: dragging }"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="drop"
    >
      <slot name="prompt"><span>拖入文件，或</span></slot>
      <label class="choose"
        >选择附件<input type="file" multiple aria-label="选择附件" @change="change"
      /></label>
    </div>
    <ul v-if="modelValue.length">
      <li v-for="(file, i) in modelValue" :key="i">
        <span>{{ file.name }}</span
        ><small>{{ fileSize(file.size) }}</small
        ><button type="button" :aria-label="'移除 ' + file.name" @click="remove(i)">移除</button>
      </li>
    </ul>
  </section>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { fileSize } from './materials'
const props = defineProps<{ modelValue: File[] }>()
const emit = defineEmits<{ 'update:modelValue': [files: File[]] }>()
const dragging = ref(false)
function append(files: FileList | null) {
  if (files?.length) emit('update:modelValue', [...props.modelValue, ...Array.from(files)])
}
function change(e: Event) {
  const el = e.target as HTMLInputElement
  append(el.files)
  el.value = ''
}
function drop(e: DragEvent) {
  dragging.value = false
  append(e.dataTransfer?.files || null)
}
function remove(i: number) {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, j) => i !== j)
  )
}
</script>
<style scoped>
.picker {
  margin: 8px 0;
}
.drop {
  padding: 15px;
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-light);
  text-align: center;
  font-size: 13px;
}
.drop.over,
.choose:focus-within {
  outline: 2px solid var(--el-color-primary);
}
.picker .choose {
  display: inline-block;
  position: relative;
  margin: 0;
  color: var(--el-color-primary);
  cursor: pointer;
}
.choose input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  cursor: pointer;
}
ul {
  margin: 8px 0;
  padding: 0;
  max-height: 170px;
  overflow: auto;
  list-style: none;
}
li {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 5px 0;
  overflow-wrap: anywhere;
}
li span {
  flex: 1;
  min-width: 0;
}
small {
  color: var(--el-text-color-secondary);
}
button {
  color: var(--el-color-primary);
  border: 0;
  background: none;
  cursor: pointer;
}
</style>
