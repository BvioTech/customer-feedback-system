<template>
  <div class="product-fields">
    <label
      >反馈类型<select v-model="product.kind" aria-label="反馈类型" class="feedback-select">
        <option v-for="k in feedbackKinds" :key="k">{{ k }}</option>
      </select></label
    >
    <fieldset class="end-picker">
      <legend>涉及产品端（可多选）</legend>
      <label v-for="end in productEnds" :key="end.id">
        <input
          type="checkbox"
          :checked="product.targets?.some((t) => t.id === end.id)"
          @change="toggle(end.id, ($event.target as HTMLInputElement).checked)"
        />
        {{ end.label }} · {{ end.id }}
      </label>
    </fieldset>
    <p v-if="!product.targets?.length" class="hint">产品端尚待确认，可先登记现象，初筛时补录。</p>
    <section
      v-for="env in product.targets"
      :key="env.id"
      class="environment"
      :aria-label="env.id + ' 环境'"
    >
      <strong>{{ productEnds.find((e) => e.id === env.id)?.label }} · {{ env.id }}</strong>
      <div class="inputs">
        <label v-if="env.id === 'device'"
          >硬件版本<input
            v-model.trim="env.hardwareVersion"
            :list="uid + env.id + 'hw'"
            maxlength="80"
            placeholder="设备标注的硬件修订号"
        /></label>
        <label
          >{{ env.id === 'device' ? '设备软件 / 固件版本' : '软件版本'
          }}<input
            v-model.trim="env.softwareVersion"
            :list="uid + env.id + 'sw'"
            maxlength="80"
            placeholder="选择或填写实际版本"
        /></label>
        <label
          >系统及版本<input
            v-model.trim="env.system"
            :list="uid + env.id + 'os'"
            maxlength="100"
            :placeholder="
              env.id === 'mobile'
                ? '例如 Android 15'
                : env.id === 'violoop-pc'
                  ? '例如 Windows 11'
                  : '设备运行的系统及版本'
            "
        /></label>
      </div>
      <p v-if="missing(env).length" class="pending">待补充：{{ missing(env).join('、') }}</p>
      <datalist :id="uid + env.id + 'sw'">
        <option v-for="v in directory[env.id].softwareVersions" :key="v" :value="v" />
      </datalist>
      <datalist :id="uid + env.id + 'hw'">
        <option v-for="v in directory[env.id].hardwareVersions" :key="v" :value="v" />
      </datalist>
      <datalist :id="uid + env.id + 'os'">
        <option v-for="v in directory[env.id].systems" :key="v" :value="v" />
      </datalist>
    </section>
    <p v-if="legacy" class="hint">原登记信息：{{ legacy }}</p>
  </div>
</template>
<script setup lang="ts">
import { computed, useId } from 'vue'
import {
  feedbackKinds,
  productEnds,
  type EndEnvironment,
  type ProductEnd,
  type ProductFeedback
} from './prototype'
import { useFeedbackSession } from './session'
const product = defineModel<ProductFeedback>({ required: true })
const session = useFeedbackSession()
const directory = computed(() => session.productDirectory)
const uid = useId()
const legacy = computed(() =>
  [
    product.value.name,
    product.value.model,
    product.value.softwareVersion,
    product.value.firmware,
    product.value.type !== '待确认' && product.value.type
  ]
    .filter(Boolean)
    .join(' · ')
)
const removed = new Map<ProductEnd, EndEnvironment>()
function missing(env: EndEnvironment) {
  return [
    env.id === 'device' && !env.hardwareVersion && '硬件版本',
    !env.softwareVersion && (env.id === 'device' ? '固件版本' : '软件版本'),
    !env.system && '系统及版本'
  ].filter(Boolean)
}
function toggle(id: ProductEnd, checked: boolean) {
  const rows = product.value.targets || []
  const old = rows.find((t) => t.id === id)
  if (old) removed.set(id, old)
  const next = rows.filter((t) => t.id !== id)
  if (checked)
    next.push(removed.get(id) || { id, softwareVersion: '', hardwareVersion: '', system: '' })
  product.value = { ...product.value, targets: next }
}
</script>
<style scoped>
.product-fields {
  display: grid;
  gap: 6px;
}
label {
  display: grid;
  align-content: start;
  gap: 3px;
  font-size: 13px;
  font-weight: 600;
}
.product-fields > label {
  max-width: 240px;
}
fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
legend {
  font-size: 13px;
  font-weight: 600;
  padding: 0;
  margin-bottom: 3px;
}
.end-picker label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin: 0 6px 2px 0;
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  cursor: pointer;
}
.end-picker label:has(input:checked) {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
}
.end-picker input {
  width: auto;
  margin: 0;
  accent-color: var(--el-color-primary);
}
.pending {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 4px 0 0;
}
.hint {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.environment {
  padding: 7px;
  background: var(--el-fill-color-lighter);
  border-radius: 8px;
}
.environment strong {
  font-size: 13px;
}
.inputs {
  display: grid;
  gap: 5px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
  margin-top: 4px;
}
.inputs input {
  font: inherit;
  font-weight: 400;
  min-width: 0;
  padding: 4px;
  color: inherit;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  background: var(--el-bg-color);
}
@container (min-width: 700px) {
  .product-fields {
    grid-template-columns: minmax(150px, 220px) minmax(0, 1fr);
    column-gap: 14px;
  }
  .environment, .hint { grid-column: 1 / -1; }
}
</style>
