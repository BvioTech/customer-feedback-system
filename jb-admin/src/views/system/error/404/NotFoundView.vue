<template>
  <div class="view notfound-view">
    <el-empty class="empty" description="此页面不存在或已移动">
      <el-button type="primary" @click="toIndex">返回首页</el-button>
    </el-empty>
  </div>
</template>

<script lang="ts" setup>
import { useRouter } from 'vue-router'
const router = useRouter()
const toIndex = () => {
  router.push('/index')
}
</script>

<style lang="less">
  .notfound-view {
    height: 100%;
    background: var(--el-bg-color-page);
    .empty { background:var(--el-bg-color);border:1px solid var(--border-color);border-radius:var(--panel-radius);padding:32px clamp(30px,6vw,80px); }
    display: flex;
    justify-content: center;
    align-items: center;
  }
</style>