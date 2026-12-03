<template>
  <el-drawer v-model="visible" :title="false" :size="400" :destroy-on-close="false" class="notification-drawer">
    <template #header>
      <div class="drawer-header">
        <span class="drawer-title">通知列表</span>
        <el-button type="primary" link size="small" @click="markAllAsRead" v-if="hasUnread">
          全部已读
        </el-button>
      </div>
    </template>
    <div class="notification-container">
      <div class="notification-list better_scroll">
        <div v-if="notifications.length === 0" class="empty-text">暂无消息</div>
        <div v-for="item in notifications" :key="item._id" class="notification-item"
          :class="{ unread: item.status === 'unread' }">
          <div class="notification-content">
            <div class="notification-title">
              <span v-if="item.status === 'unread'" class="unread-dot"></span>
              {{ item.title }}
            </div>
            <div class="notification-message">{{ item.message }}</div>
            <div v-if="item.desc" class="notification-desc">{{ item.desc }}</div>
            <div class="notification-time">{{ formatTime(item.createTime) }}</div>
          </div>
          <el-button v-if="item.status === 'unread'" type="primary" link size="small" @click="markAsRead(item._id)">
            标记已读
          </el-button>
        </div>
        <div v-if="hasMore" class="load-more" ref="loadMoreTrigger">
          <el-icon class="is-loading">
            <Loading />
          </el-icon>
          <span>加载更多...</span>
        </div>
        <div v-else-if="notifications.length > 0" class="no-more">
          没有更多数据了
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import request from '@/plugin/request'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'

interface Notification {
  _id: string
  title: string
  message: string
  createTime: string
  status: 'read' | 'unread'
  desc?: string
}

const visible = ref(false)
const notifications = ref<Notification[]>([])
const currentPage = ref(1)
const pageSize = ref(10)
const totalNum = ref(0)
const loadMoreTrigger = ref<HTMLElement | null>(null)
const loading = ref(false)
const hasMore = computed(() => notifications.value.length < totalNum.value)

const emit = defineEmits(['update:unreadCount'])

// 添加一个计算属性判断是否有未读消息
const hasUnread = computed(() => {
  return notifications.value.some(item => item.status === 'unread')
})

// 获取未读消息数量
async function getUnreadCount() {
  try {
    const res = await request({
      url: '/notification/count/unread',
      method: 'get'
    });
    emit('update:unreadCount', res.count);
  } catch (error) {
    console.error('获取未读消息数量失败:', error);
  }
}

// 获取通知列表
async function getNotifications() {
  if (loading.value) return

  try {
    loading.value = true
    const res = await request({
      url: '/notification',
      method: 'get',
      params: {
        currentPage: currentPage.value,
        pageSize: pageSize.value
      }
    }) as any;

    if (currentPage.value === 1) {
      notifications.value = res.items;
    } else {
      notifications.value = [...notifications.value, ...res.items];
    }
    totalNum.value = res.totalNum;
  } catch (error) {
    console.error('获取通知列表失败:', error);
    ElMessage.error('获取通知列表失败');
  } finally {
    loading.value = false
  }
}

// 标记消息为已读
async function markAsRead(id: string) {
  try {
    await request({
      url: `/notification/${id}/read`,
      method: 'put',
    });

    // 更新本地状态
    notifications.value = notifications.value.map(item => {
      if (item._id === id) {
        return { ...item, status: 'read' };
      }
      return item;
    });

    // 重新获取未读数量
    await getUnreadCount();
  } catch (error) {
    console.error('标记已读失败:', error);
    ElMessage.error('标记已读失败');
  }
}

// 全部标记为已读
async function markAllAsRead() {
  try {
    await request({
      url: '/notification/read/all',
      method: 'put'
    });

    // 更新本地状态
    notifications.value = notifications.value.map(item => ({
      ...item,
      status: 'read'
    }));

    // 更新未读数量
    emit('update:unreadCount', 0);
  } catch (error) {
    console.error('标记全部已读失败:', error);
    ElMessage.error('标记全部已读失败');
  }
}

// 添加观察者
let observer: IntersectionObserver | null = null

function setupIntersectionObserver() {
  if (!loadMoreTrigger.value) return

  observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && hasMore.value && !loading.value) {
        currentPage.value++
        getNotifications()
      }
    },
    {
      rootMargin: '100px',
      threshold: 0.1
    }
  )

  observer.observe(loadMoreTrigger.value)
}

// 格式化时间
function formatTime(time: string) {
  return dayjs(time).format('YYYY-MM-DD HH:mm:ss')
}

// 打开抽屉时获取最新数据
function open() {
  visible.value = true
  currentPage.value = 1
  getNotifications()
  setTimeout(() => {
    setupIntersectionObserver()
  }, 100)
}

// 定时轮询
let timer: number
onMounted(() => {
  getUnreadCount() // 初始化时获取未读数量
  timer = window.setInterval(getUnreadCount, 30000) // 每30秒轮询未读数量
})

// 组件销毁时清除定时器
onUnmounted(() => {
  if (timer) {
    clearInterval(timer)
  }
  if (observer) {
    observer.disconnect()
    observer = null
  }
})

defineExpose({
  open
})
</script>

<style lang="less">
.notification-drawer {
  .el-drawer__header {
    margin-bottom: 0;
    padding: 12px 15px;
    border-bottom: 1px solid #eee;
    margin-right: 0;
  }

  .el-drawer__body {
    padding: 0 10px;
    height: calc(100% - 41px);
    display: flex;
    flex-direction: column;
  }
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.drawer-title {
  font-size: 16px;
  font-weight: 500;
  color: #303133;
}
</style>

<style scoped lang="less">
.notification-container {
  padding: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.notification-list {
  flex: 1;
  overflow-y: auto;
}

.notification-item {
  padding: 8px 15px;
  border-bottom: 1px solid #eee;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  font-size: 13px;

  &.unread {
    background-color: #f5f7fa;
  }

  &:last-child {
    border-bottom: none;
  }
}

.notification-content {
  flex: 1;
  margin-right: 8px;
}

.notification-title {
  font-weight: bold;
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  font-size: 14px;
}

.unread-dot {
  width: 6px;
  height: 6px;
  background-color: #409eff;
  border-radius: 50%;
  margin-right: 6px;
  display: inline-block;
  flex-shrink: 0;
}

.notification-message {
  color: #666;
  margin-bottom: 4px;
  line-height: 1.4;
}

.notification-time {
  font-size: 12px;
  color: #999;
}

.empty-text {
  text-align: center;
  color: #999;
  padding: 20px 0;
}

.load-more {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 0;
  color: #909399;
  font-size: 13px;

  .el-icon {
    margin-right: 4px;
  }
}

.no-more {
  text-align: center;
  padding: 12px 0;
  color: #909399;
  font-size: 13px;
}

.notification-desc {
  color: #909399;
  font-size: 12px;
  margin-bottom: 4px;
  line-height: 1.4;
}
</style>