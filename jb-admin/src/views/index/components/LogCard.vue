<template>
  <section class="logcard" aria-label="最近数据变更" v-loading="loading">
    <header>
      <h2>最近数据变更</h2>
      <el-button text :disabled="loading" @click="getLogs">刷新</el-button>
    </header>
    <p v-if="failed" role="alert">数据变更记录加载失败，请刷新重试。</p>
    <p v-else-if="!loading && !logs.length">暂无数据变更记录</p>
    <ul v-else>
      <li v-for="item in logs" :key="item._id">
        <span>{{
          item.content || [item.action, item.modelName, item.modelId].filter(Boolean).join(' · ')
        }}</span
        ><small
          >{{ actorName(item.user) }} · {{ dayjs(item.createdAt).format('MM-DD HH:mm') }}</small
        >
      </li>
    </ul>
  </section>
</template>
<script setup lang="ts">
import dayjs from 'dayjs'
import { ref, onMounted } from 'vue'
import request from '@/plugin/request'
import type { Log } from '@/types/document'
const logs = ref<Log[]>([]),
  loading = ref(false),
  failed = ref(false)
function actorName(user: Log['user']) {
  if (user && typeof user === 'object' && 'username' in user && typeof user.username === 'string')
    return user.username
  return typeof user === 'string' && user ? user : '未知用户'
}
async function getLogs() {
  if (loading.value) return
  loading.value = true
  failed.value = false
  try {
    const res = await request({
      url: '/log',
      method: 'GET',
      params: { currentPage: 1, pageSize: 20, populate: 'user' }
    })
    logs.value = Array.isArray(res.items) ? res.items : []
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(getLogs)
</script>
<style scoped>
.logcard {
  background: var(--el-bg-color);
  border: 1px solid var(--border-color);
  border-radius: var(--panel-radius);
  padding: 16px;
  min-width: 0;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  font-size: 16px;
  font-weight: 600;
}
ul {
  list-style: none;
  padding: 0;
  max-height: 260px;
  overflow: auto;
}
li {
  display: grid;
  gap: 3px;
  padding: 8px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  overflow-wrap: anywhere;
}
p,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
