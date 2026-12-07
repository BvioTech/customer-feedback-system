<template>
  <div class="product-fields">
    <label
      >反馈类型<select v-model="product.kind" aria-label="反馈类型" class="feedback-select">
        <option v-for="k in feedbackKinds" :key="k">{{ k }}</option>
      </select></label
    >
    <label
      >产品形态<select v-model="product.type" aria-label="产品形态" class="feedback-select">
        <option v-for="t in productTypes" :key="t">{{ t }}</option>
      </select></label
    >
    <label
      >产品名称<input v-model.trim="product.name" maxlength="100" placeholder="产品或应用名称"
    /></label>
    <label
      v-if="product.type === '软件' || product.type === '软硬件联动' || product.softwareVersion"
      >软件版本<input v-model.trim="product.softwareVersion" maxlength="80" placeholder="如 3.2.1"
    /></label>
    <template
      v-if="
        product.type === '硬件' ||
        product.type === '软硬件联动' ||
        product.model ||
        product.firmware
      "
    >
      <label>设备型号<input v-model.trim="product.model" maxlength="80" /></label>
      <label>固件版本<input v-model.trim="product.firmware" maxlength="80" /></label>
    </template>
  </div>
</template>
<script setup lang="ts">
import { feedbackKinds, productTypes, type ProductFeedback } from './prototype'
const product = defineModel<ProductFeedback>({ required: true })
</script>
<style scoped>
.product-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 165px), 1fr));
  gap: 12px;
}
label {
  display: grid;
  align-content: start;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}
input,
select {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  min-height: 36px;
  font: inherit;
  font-weight: 400;
}
input {
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color);
  color: inherit;
  padding: 7px 10px;
}
input:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
</style>
