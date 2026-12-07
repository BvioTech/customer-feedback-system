<template>
  <div class="ticket-product">
    <strong>产品反馈</strong>
    <span>{{
      classification || (ticket.product?.targets?.length ? '待判断' : '产品与反馈类型待确认')
    }}</span>
    <el-button v-if="canEdit" link type="primary" @click="open">编辑产品信息</el-button>
    <ul v-if="ticket.product?.targets?.length" aria-label="涉及产品与现场环境">
      <li v-for="env in ticket.product.targets" :key="env.id">{{ environmentSummary(env) }}</li>
    </ul>
    <el-dialog v-model="editing" title="编辑产品信息" width="min(640px, 94vw)" append-to-body>
      <form @submit.prevent="save">
        <ProductFields v-model="draft" />
        <div class="buttons">
          <el-button @click="editing = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="session.busy"
            >保存产品信息</el-button
          >
        </div>
      </form>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { blankProduct, environmentSummary, productSummary, type Ticket } from './prototype'
import { useFeedbackSession } from './session'
import ProductFields from './ProductFields.vue'
const props = defineProps<{ ticket: Ticket }>()
const session = useFeedbackSession()
const classification = computed(
  () => props.ticket.product && productSummary({ ...props.ticket.product, targets: [] })
)
const editing = ref(false)
const draft = ref(blankProduct())
let original = blankProduct()
const canEdit = computed(() => props.ticket.stage !== '已结案' && session.canAssign(props.ticket))
function open() {
  original = { ...(props.ticket.product || blankProduct()) }
  draft.value = {
    ...original,
    ...(original.targets && { targets: original.targets.map((e) => ({ ...e })) })
  }
  editing.value = true
}
async function save() {
  if (await session.perform('product', { id: props.ticket.id, product: draft.value, original }))
    editing.value = false
}
</script>
<style scoped>
.ticket-product {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  margin: 8px 0;
  font-size: 13px;
}
.ticket-product ul {
  flex-basis: 100%;
  padding: 0;
  margin: 0;
  list-style: none;
  display: grid;
  gap: 4px;
  overflow-wrap: anywhere;
}
.ticket-product strong {
  color: var(--el-text-color-secondary);
}
.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
</style>
