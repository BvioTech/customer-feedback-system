<template>
  <div class="system-page view permission-list">
    <PageHeading title="权限管理" :icon="KeyIcon" description="查看接口访问级别与员工授权。" />
    <div class="card system-surface">

      <el-alert type="info" :closable="false" show-icon class="tip">
        <template #title>
          接口的访问级别有三档：<b>匿名可访问</b>（谁都能调）、<b>登录即可</b>（新接口的默认值）、
          <b>按人授权</b>（还要在「用户授权」里给具体用户开通）。
          接口清单由后端启动时自动登记，这里只改访问级别。
        </template>
      </el-alert>

      <el-tabs v-model="tab" class="tabs">
        <el-tab-pane label="接口清单" name="api">
          <fs-crud ref="apiCrudRef" v-bind="apiCrudBinding" />
        </el-tab-pane>
        <el-tab-pane label="用户授权" name="right">
          <fs-crud ref="rightCrudRef" v-bind="rightCrudBinding" />
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeading from '@/components/PageHeading.vue'
import { Key as KeyIcon } from '@element-plus/icons-vue'

import { ref, onMounted } from 'vue'
import { usePageStore } from '@/stores/page'
import { useFs } from '@fast-crud/fast-crud'
import { useRouter } from 'vue-router'
import createApiCrudOptions from './apiCrud'
import createRightCrudOptions from './rightCrud'

const router = useRouter()
const pageStore = usePageStore()

const title = ref('权限管理')
const tab = ref('api')

const context: any = { router }

const {
  crudRef: apiCrudRef,
  crudBinding: apiCrudBinding,
  crudExpose: apiCrudExpose
} = useFs({ createCrudOptions: createApiCrudOptions, context })

const {
  crudRef: rightCrudRef,
  crudBinding: rightCrudBinding,
  crudExpose: rightCrudExpose
} = useFs({ createCrudOptions: createRightCrudOptions, context })

onMounted(() => {
  pageStore.setTitle({ title: title.value })
  apiCrudExpose.doRefresh()
  rightCrudExpose.doRefresh()
})
</script>

<style scoped lang="less">
.permission-list {
  width: 100%;
  height: 100%;

  .card {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  .tip {
    margin-bottom: 8px;
  }

  .tabs {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;

    :deep(.el-tabs__content) {
      flex: 1;
      min-height: 0;
    }

    :deep(.el-tab-pane) {
      height: 100%;
    }
  }
}
</style>
