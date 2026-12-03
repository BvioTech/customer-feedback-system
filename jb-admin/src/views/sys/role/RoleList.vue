<template>
  <div class="view role-list">
    <div class="card">
      <div class="card-title">{{ title }}</div>
      <fs-crud ref="crudRef" v-bind="crudBinding" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { usePageStore } from '@/stores/page'
import { useFs } from '@fast-crud/fast-crud'
import { useRouter } from 'vue-router'
import createCrudOptions from './crud'

const router = useRouter()
const pageStore = usePageStore()

const title = ref('角色管理')

const context: any = { router }

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context })

onMounted(() => {
  pageStore.setTitle({ title: title.value })
  crudExpose.doRefresh()
})
</script>

<style scoped lang="less">
.role-list {
  width: 100%;
  height: 100%;

  .card {
    height: 100%;
  }
}
</style>
