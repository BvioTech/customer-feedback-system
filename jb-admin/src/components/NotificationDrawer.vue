<template>
  <el-drawer v-model="visible" size="420px" :with-header="false" class="notification-drawer">
    <header class="head">
      <div>
        <strong>通知</strong>
        <span v-if="unread" class="badge">{{ unread }}</span>
      </div>
      <div class="head-actions">
        <button v-if="unread" class="link" @click="markAllAsRead">全部已读</button>
        <button class="link ghost" @click="visible = false">关闭</button>
      </div>
    </header>

    <div class="tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        role="tab"
        :aria-selected="filter === tab.key"
        :class="{ on: filter === tab.key }"
        @click="changeFilter(tab.key)"
      >
        {{ tab.label }}<em v-if="tab.count">{{ tab.count }}</em>
      </button>
    </div>

    <div class="list better_scroll">
      <template v-if="loading && !notifications.length">
        <div v-for="n in 3" :key="n" class="skeleton" />
      </template>
      <div v-else-if="!notifications.length" class="empty">
        <p>暂无通知</p>
        <small>有人指派工单或在备注里 @ 你时，会出现在这里。</small>
      </div>
      <article
        v-for="item in notifications"
        :key="item._id"
        class="item"
        :class="{ unread: item.status === 'unread' }"
        @click="openItem(item)"
      >
        <span class="icon" :class="iconOf(item)">{{ letterOf(item) }}</span>
        <div class="body">
          <div class="title">
            <span v-if="item.status === 'unread'" class="dot" />
            <span class="text">{{ item.title }}</span>
          </div>
          <p class="content">{{ item.content }}</p>
          <time>{{ human(item.createdAt) }}</time>
        </div>
      </article>
      <button v-if="hasMore" class="more" :disabled="loading" @click="loadMore">
        {{ loading ? '加载中…' : '加载更多' }}
      </button>
      <p v-else-if="notifications.length" class="end">没有更多了</p>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import request from '@/plugin/request'

interface Notification {
  _id: string
  title: string
  content?: string
  status: 'read' | 'unread'
  link?: string
  type?: string
  createdAt: string
}

const router = useRouter()
const visible = ref(false)
const notifications = ref<Notification[]>([])
const page = ref(1)
const total = ref(0)
const loading = ref(false)
const filter = ref<'all' | 'unread'>('all')
const emit = defineEmits<{ (e: 'update:unreadCount', count: number): void }>()

const unread = computed(() => notifications.value.filter((item) => item.status === 'unread').length)
const hasMore = computed(() => notifications.value.length < total.value)
const tabs = computed(() => [
  { key: 'all' as const, label: '全部', count: total.value },
  { key: 'unread' as const, label: '未读', count: unread.value }
])

function letterOf(item: Notification) {
  if (item.title.includes('@')) return '@'
  if (item.title.includes('指派')) return '→'
  if (item.title.includes('到期')) return '!'
  return '·'
}
function iconOf(item: Notification) {
  if (item.title.includes('@')) return 'mention'
  if (item.title.includes('指派')) return 'assign'
  if (item.title.includes('到期')) return 'due'
  return 'system'
}
function human(time: string) {
  const at = dayjs(time)
  const minutes = dayjs().diff(at, 'minute')
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟前'
  if (at.isSame(dayjs(), 'day')) return '今天 ' + at.format('HH:mm')
  if (at.isSame(dayjs().subtract(1, 'day'), 'day')) return '昨天 ' + at.format('HH:mm')
  return at.format('MM-DD HH:mm')
}

async function countUnread() {
  try {
    const res = (await request({ url: '/notification/count/unread', method: 'get' })) as unknown as { count: number }
    emit('update:unreadCount', res.count)
  } catch {
    /* 未读数失败不打断界面 */
  }
}
async function fetchPage(reset = false) {
  if (loading.value) return
  loading.value = true
  try {
    const res = (await request({
      url: '/notification',
      method: 'get',
      params: { currentPage: page.value, pageSize: 15 }
    })) as unknown as { items: Notification[]; totalNum: number }
    notifications.value = reset ? res.items : [...notifications.value, ...res.items]
    total.value = res.totalNum
  } finally {
    loading.value = false
  }
}
async function loadMore() {
  page.value += 1
  await fetchPage()
}
function changeFilter(key: 'all' | 'unread') {
  filter.value = key
  page.value = 1
  void fetchPage(true)
}
async function markAsRead(id: string) {
  await request({ url: '/notification/' + id + '/read', method: 'put' })
  notifications.value = notifications.value.map((item) =>
    item._id === id ? { ...item, status: 'read' } : item
  )
  await countUnread()
}
async function openItem(item: Notification) {
  if (item.status === 'unread') await markAsRead(item._id)
  if (item.link) {
    visible.value = false
    void router.push(item.link)
  }
}
async function markAllAsRead() {
  await request({ url: '/notification/read/all', method: 'put' })
  notifications.value = notifications.value.map((item) => ({ ...item, status: 'read' }))
  emit('update:unreadCount', 0)
}
function open() {
  visible.value = true
  page.value = 1
  void fetchPage(true)
}

let timer: number | undefined
onMounted(() => {
  void countUnread()
  timer = window.setInterval(countUnread, 30000)
})
onUnmounted(() => {
  if (timer) window.clearInterval(timer)
})
defineExpose({ open })
</script>
<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 16px 11px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}
.head strong {
  font-size: 15px;
}
.badge {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 10px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 11px;
}
.head-actions {
  display: flex;
  gap: 10px;
}
.link {
  border: 0;
  background: none;
  color: var(--el-color-primary);
  font-size: 12px;
  cursor: pointer;
}
.link.ghost {
  color: var(--el-text-color-secondary);
}
.tabs {
  display: flex;
  gap: 4px;
  padding: 0 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.tabs button {
  border: 0;
  background: none;
  padding: 8px 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  border-bottom: 2px solid transparent;
}
.tabs button.on {
  color: var(--el-color-primary);
  border-bottom-color: var(--el-color-primary);
}
.tabs em {
  margin-left: 4px;
  font-style: normal;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 10px 18px;
}
.item {
  display: flex;
  gap: 11px;
  padding: 11px 12px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.item + .item {
  margin-top: 6px;
}
.item:hover {
  background: var(--el-fill-color-light);
}
.item.unread {
  background: var(--el-color-primary-light-9);
  box-shadow: inset 2px 0 0 var(--el-color-primary);
}
.item.unread:hover {
  background: var(--el-color-primary-light-8);
}
.icon {
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 600;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.04);
}
.icon.mention {
  background: #e6e8ff;
  color: #4338ca;
}
.icon.assign {
  background: #dcfce7;
  color: #15803d;
}
.icon.due {
  background: #ffedd5;
  color: #c2410c;
}
.body {
  min-width: 0;
  flex: 1;
}
.title {
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  line-height: 1.5;
}
.title .text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
}
.content {
  margin: 4px 0 5px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
time {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}
.empty {
  padding: 48px 16px;
  text-align: center;
  color: var(--el-text-color-secondary);
}
.empty p {
  margin: 0 0 6px;
  font-size: 13px;
}
.empty small {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.skeleton {
  height: 62px;
  margin: 8px;
  border-radius: 8px;
  background: linear-gradient(90deg, var(--el-fill-color-lighter), var(--el-fill-color), var(--el-fill-color-lighter));
  background-size: 200% 100%;
  animation: shine 1.4s infinite;
}
.more {
  display: block;
  width: calc(100% - 16px);
  margin: 10px 8px 0;
  padding: 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color);
  font-size: 12px;
  cursor: pointer;
}
.end {
  text-align: center;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  padding: 14px 0 4px;
}
.notification-drawer :deep(.el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
}
</style>
