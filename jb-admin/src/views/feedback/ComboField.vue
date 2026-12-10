<template>
  <el-select
    class="feedback-combo"
    popper-class="feedback-popup"
    :model-value="modelValue"
    :placeholder="placeholder"
    :aria-label="label"
    :disabled="disabled"
    :no-data-text="hint"
    filterable
    allow-create
    default-first-option
    :reserve-keyword="false"
    @update:model-value="update"
  >
    <el-option v-for="option in choices" :key="option" :label="option" :value="option" />
  </el-select>
</template>
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: string[]
    label: string
    placeholder?: string
    hint?: string
    disabled?: boolean
    maxlength?: number
  }>(),
  { placeholder: '选择或输入', hint: '可直接输入新值', disabled: false, maxlength: 80 }
)

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const choices = computed(() => [...new Set(props.options.filter(Boolean))])

function update(value: string | null) {
  emit('update:modelValue', (value ?? '').trim().slice(0, props.maxlength))
}
</script>
<style scoped>
.feedback-combo {
  width: 100%;
}
.feedback-combo :deep(.el-select__wrapper) {
  min-height: 28px;
  border-radius: 8px;
  font-size: 13px;
  padding: 1px 8px;
}
.feedback-combo :deep(.el-select__placeholder),
.feedback-combo :deep(.el-select__selected-item) {
  font-size: 13px;
}
</style>
