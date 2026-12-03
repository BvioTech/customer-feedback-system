<template>
  <div class="app_menu" :class="{ dark: isDark }">
    <div class="logo mr-20">
      <span class="brand-symbol" aria-hidden="true"><el-icon><ChatLineSquare /></el-icon></span><span class="logo-text">{{ title }}</span>
    </div>
    <el-menu
      class="elmenu"
      :router="true"
      mode="horizontal"
      menu-trigger="hover"
      :text-color="textColor"
      :active-text-color="activeTextColor"
      :background-color="backgroundColor"
    >
      <template v-for="(item, index1) in menu" :key="index1">
        <el-menu-item
          class="menu-item"
          :class="{ active: currentParent === item.title || currentPage === item.url }"
          :route="item.url"
          :disabled="item.disabled"
          @click="onMenuClick(item)"
        >
          <el-icon v-if="item.icon">
            <component :is="item.icon" />
          </el-icon>
          <span class="menu-text">{{ item.title }}</span>
        </el-menu-item>
      </template>
    </el-menu>

    <button type="button" class="theme-control menu-trigger" :aria-label="layoutStore.isDark ? '切换浅色主题' : '切换深色主题'" @click="layoutStore.isDark = !layoutStore.isDark"><el-icon><Sunny v-if="layoutStore.isDark" /><Moon v-else /></el-icon></button>
    <el-badge
      :value="unreadCount"
      :hidden="!unreadCount"
      class="notify-badge"
      @click="openNotification"
    >
      <el-icon class="notify-icon"><Bell /></el-icon>
    </el-badge>

    <div class="user-nickname">欢迎{{ userInfo.name }}</div>
    <el-dropdown trigger="click" popper-class="feedback-popup">
      <button type="button" class="flex dropdown menu-trigger" aria-label="账号菜单">
        <span class="user-avatar ml-10">
          <span class="user-avatar-name">
            {{ userInfo.name[0] }}
          </span>
          <!-- <img src="@/assets/icons/avatar.svg" /> -->
        </span>
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item @click="changeUserPwd">修改密码</el-dropdown-item>
          <el-dropdown-item divided @click="logoutBtn">退出登录</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <NotificationDrawer ref="notificationDrawer" v-model:unreadCount="unreadCount" />

    <!-- 修改密码对话框 -->
    <el-dialog v-model="pwdDialogVisible" title="修改密码" width="30%">
      <el-form :model="pwdForm" label-width="120px" :rules="pwdRules" ref="pwdFormRef">
        <el-form-item label="账号">
          <el-input v-model="pwdForm.username" readonly></el-input>
        </el-form-item>
        <el-form-item label="当前密码" prop="password">
          <el-input
            v-model="pwdForm.password"
            type="password"
            placeholder="请输入当前密码"
          ></el-input>
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input
            v-model="pwdForm.newPassword"
            type="password"
            placeholder="请输入新密码"
          ></el-input>
        </el-form-item>
        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input
            v-model="pwdForm.confirmPassword"
            type="password"
            placeholder="请再次输入新密码"
          ></el-input>
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="pwdDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitChangePassword">确定</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch, type ComputedRef } from "vue";
import { useRouter } from 'vue-router';
import { useLayoutStore } from '../../stores/layout';
import { useUserStore } from "@/stores/user";
import { type MenuItem } from '../../menu';
import request from '@/plugin/request';
import { ElMessage, ElMessageBox } from "element-plus";
import {
    Bell,
    House,
    Tools,
    Box,
    ChatLineSquare, Sunny, Moon, Operation,
    ShoppingCart,
    DataLine,
    Setting
} from '@element-plus/icons-vue'
import NotificationDrawer from '@/components/NotificationDrawer.vue'

const layoutStore = useLayoutStore();
const userStore = useUserStore();
const router = useRouter();
const isDark = computed(() => layoutStore.isDark)
const notificationDrawer = ref<InstanceType<typeof NotificationDrawer> | null>(null)
const unreadCount = ref(0)

function openNotification() {
    notificationDrawer.value?.open()
}

const menu: ComputedRef<Array<MenuItem>> = computed(() => layoutStore.menu.filter((e: any) => {
    if (e.meta?.role && e.meta.role !== userStore.userInfo.role) {
        return false
    }
    return true
}));
const currentPage = computed(() => router.currentRoute.value.path);
const currentParent = computed(() => {
    let parent = '';
    menu.value.forEach((m) => {
        if (m.child?.some((e: any) => e.url === currentPage.value)) parent = m.title
    })
    return parent;
})

const userInfo = computed(() => userStore.userInfo || {});
const title = import.meta.env.VITE_APP_TITLE || "管理后台";

// 主题相关的计算属性
const textColor = computed(() => isDark.value ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.85)')
const activeTextColor = computed(() => 'var(--el-color-primary)')
const backgroundColor = computed(() => 'var(--el-bg-color)')

onMounted(() => {
})


function onMenuClick(item: MenuItem) {
    if (!item.url) {
        return;
    }
    router.push(item.url);
}

// 修改密码对话框相关数据和方法
const pwdDialogVisible = ref(false)
const pwdFormRef = ref()
const pwdForm = ref({
    username: '',
    password: '',
    newPassword: '',
    confirmPassword: ''
})

const validateConfirmPassword = (rule: any, value: any, callback: any) => {
    if (value === '') {
        callback(new Error('请再次输入新密码'))
    } else if (value !== pwdForm.value.newPassword) {
        callback(new Error('两次输入密码不一致'))
    } else {
        callback()
    }
}

const pwdRules = {
    password: [{ required: true, message: '请输入当前密码', trigger: 'blur' }],
    newPassword: [{ required: true, message: '请输入新密码', trigger: 'blur' }],
    confirmPassword: [
        { required: true, message: '请再次输入新密码', trigger: 'blur' },
        { validator: validateConfirmPassword, trigger: 'blur' }
    ]
}

function changeUserPwd() {
    // 后端按 token 里的用户改密码，账号只作展示
    pwdForm.value = {
        username: userStore.userInfo?.username || userStore.username || '',
        password: '',
        newPassword: '',
        confirmPassword: ''
    }
    pwdDialogVisible.value = true
}
function submitChangePassword() {
    pwdFormRef.value.validate((valid: any) => {
        if (valid) {
            // 之前调的是 /insResetPWD，后端根本没有这个接口，改密码必然失败
            request({
                url: '/changePWD',
                method: 'post',
                data: {
                    currentPassword: pwdForm.value.password,
                    newPassword: pwdForm.value.newPassword
                }
            }).then(() => {
                ElMessage.success('密码修改成功')
                pwdDialogVisible.value = false
            }).catch(err => {
                ElMessage.error(err.message || '修改密码失败')
            })
        }
    })
}

function logoutBtn() {
    ElMessageBox.confirm(
        '确认退出登录吗？',
        '提示',
        {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning',
        },
    ).then(() => {
        userStore.requestLogout();
        window.location.href = '/';
    }).catch(() => {
        console.log('cancel');
    });
}

function showNotifications() {
    notificationDrawer.value?.open()
}
</script>

<style scoped lang="less">
.notify-badge {
  margin-right: 14px;
  cursor: pointer;

  .notify-icon {
    font-size: 18px;
    vertical-align: middle;
  }

  &:hover .notify-icon {
    color: var(--el-color-primary);
  }
}

.app_menu {
  flex: none;
  display: flex;
  flex-direction: row;
  transition: @transition-base;
  overflow: hidden;
  background: @bg-color;
  box-sizing: border-box;
  border-bottom: 1px solid var(--border-color);
  height: 50px;
  align-items: center;
  padding: 0 15px;

  &.dark {
    background: @dark-bg-color;
    border-bottom-color: @dark-border-color;
  }

  .logo {
    color: @primary-color;
    font-weight: bold;
    font-size: 18px;
    transition: @transition-base;
    flex: none;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;

    .logo-img {
      height: 20px;
      filter: var(--logo-filter, none);
    }

    .logo-text {
      background: linear-gradient(to right, var(--primary-color), var(--secondary-color));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      font-weight: 600;
      letter-spacing: 0.5px;
    }
  }

  .elmenu {
    flex: 1;
    border-bottom: none;
    background-color: transparent;
    height: 100%;
    display: flex;
    align-items: center;

    :deep(.el-menu-item) {
      height: 40px;
      line-height: 40px;
      background: transparent;
      transition: @transition-base;
      color: @text-color-secondary;
      position: relative;
      padding: 0 10px;

      &:hover {
        color: var(--primary-color);
      }

      .menu-text {
        font-size: 12px;
        font-weight: 500;
      }
    }

    .active {
      color: var(--menu-text-hover);
      position: relative;
      color: var(--primary-color);

      &::after {
        content: "";
        position: absolute;
        bottom: 0;
        left: 50%;
        transform: translateX(-50%);
        width: 100%;
        height: 2px;
        background: @primary-color;
        border-radius: 1px;
        box-shadow: 0 0 6px @primary-color;
      }
    }
  }

  .user {
    align-items: center;
    flex: none;
    gap: 15px;

    &-nickname {
      font-size: 13px;
      color: @text-color-secondary;
      padding: 4px 8px;
      border-radius: @border-radius-base;
      background: rgba(0, 200, 255, 0.05);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(0, 200, 255, 0.1);
      transition: @transition-base;

      &:hover {
        background: rgba(0, 200, 255, 0.1);
        border-color: rgba(0, 200, 255, 0.2);
      }
    }

    &-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      overflow: hidden;
      width: 28px;
      height: 28px;
      transition: @transition-base;
      border: 2px solid transparent;

      &:hover {
        border-color: @primary-color;
        transform: scale(1.05);
        box-shadow: 0 0 10px rgba(0, 200, 255, 0.3);
      }

      &-name {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, @primary-color, @secondary-color);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        text-transform: capitalize;
      }
    }
  }

  .dropdown {
    align-items: center;
    cursor: pointer;
    outline: none;
    transition: @transition-base;

    &:hover {
      transform: scale(1.05);
    }
  }
}

.notification-badge {
  display: flex;
  align-items: center;

  :deep(.el-badge__content) {
    background: @primary-color;
    border: none;
  }
}

.notification-btn {
  color: @text-color-secondary;
  font-size: 18px;
  padding: 6px;
  height: auto;
  border-radius: @border-radius-base;
  transition: @transition-base;

  &:hover {
    color: @primary-color;
    background: rgba(0, 200, 255, 0.1);
    transform: scale(1.1);
  }

  :deep(.el-icon) {
    vertical-align: middle;
  }
}

// 深色模式适配
html[class="dark"] {
  .app_menu {
    .logo {
      .logo-img {
        filter: brightness(0) invert(1);
      }
    }

    .user-nickname {
      background: rgba(0, 200, 255, 0.1);
      border-color: rgba(0, 200, 255, 0.2);
      color: rgba(255, 255, 255, 0.85);

      &:hover {
        background: rgba(0, 200, 255, 0.15);
        border-color: rgba(0, 200, 255, 0.3);
      }
    }

    .notification-btn {
      color: rgba(255, 255, 255, 0.65);

      &:hover {
        color: #00c8ff;
        background: rgba(0, 200, 255, 0.15);
      }
    }
  }
}
@media (max-width: 640px) {
  .app_menu { padding-inline: 8px; gap: 4px; }
  .app_menu .user-nickname { display: none; }
  .app_menu .elmenu { min-width: 0; }
  .app_menu .logo { display: none; }
  .app_menu .notify-badge { margin-right: 4px; }
}
.app_menu, .app_menu.dark {background:var(--el-bg-color);border-color:var(--border-color)}
.app_menu .logo {gap:9px}
.brand-symbol {display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--primary-color);color:var(--text-color-dark)}
.app_menu .logo .logo-text {background:none;-webkit-text-fill-color:var(--heading-color);font-size:16px;letter-spacing:0;font-weight:650}
.app_menu .theme-control {margin:0 10px 0 4px;width:30px;height:30px;color:var(--text-color-secondary)}
.app_menu .theme-control:hover {background:var(--el-fill-color-light)}
.app_menu .elmenu :deep(.el-menu-item.active) {background:var(--el-color-primary-light-9);border-radius:6px;box-shadow:none}
.app_menu .elmenu :deep(.el-menu-item.active::after) {box-shadow:none}
</style>
