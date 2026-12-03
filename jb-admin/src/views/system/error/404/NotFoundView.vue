<template>
  <div class="view notfound-view">
    <el-empty class="empty" description="页面资源不存在">
      <el-button type="primary" @click="toIndex">返回</el-button>
    </el-empty>
  </div>
</template>

<script lang="ts" setup>
import { useRouter } from 'vue-router'
const router = useRouter()
const toIndex = () => {
  router.go(-1)
}
</script>

<style lang="less">
  .notfound-view {
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
  }
</style>