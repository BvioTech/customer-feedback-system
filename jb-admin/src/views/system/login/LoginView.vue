<template>
  <main class="login-page">
    <section class="login-panel">
      <div class="login-brand">
        <span
          ><el-icon><ChatLineSquare /></el-icon></span
        >{{ title }}
      </div>
      <h1>员工登录</h1>
      <p v-if="loginError" class="login-error" role="alert">{{ loginError }}</p>
      <p v-if="config?.enabled === false" class="login-hint">飞书登录待配置，开发期间可用账号密码登录。</p>
      <template v-if="config?.enabled || completing">
        <el-button type="primary" size="large" class="login-button" :loading="completing || leaving"
          @click="startFeishu">{{ completing ? '正在验证飞书身份' : '使用飞书登录' }}</el-button>
        <button v-if="!completing" class="account-switch" @click="showPassword = !showPassword"
          :aria-expanded="showPassword">开发账号登录</button>
      </template>
      <el-form
        v-if="!completing && (showPassword || config?.enabled === false)"
        ref="loginForm"
        :rules="rules"
        :model="formLogin"
        size="large"
        label-position="top"
        @submit.prevent="submit"
      >
        <el-form-item prop="username" label="用户名"
          ><el-input
            v-model="formLogin.username"
            autocomplete="username"
            placeholder="用户名"
            :prefix-icon="User"
        /></el-form-item>
        <el-form-item prop="password" label="密码"
          ><el-input
            v-model="formLogin.password"
            type="password"
            autocomplete="current-password"
            show-password
            :prefix-icon="Lock"
            placeholder="密码"
        /></el-form-item>
        <el-button native-type="submit" type="primary" class="login-button" :loading="loading"
          >登录</el-button
        >
      </el-form>
    </section>
  </main>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { authorize, completeLogin, loginConfig } from './feishu'
import { User, Lock, ChatLineSquare } from '@element-plus/icons-vue'
import { type FormInstance, type FormRules } from 'element-plus'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()
const config = ref<Awaited<ReturnType<typeof loginConfig>>>()
const loginError = ref('')
const completing = ref(false)
const leaving = ref(false)
const showPassword = ref(false)

async function startFeishu() {
  if (!config.value || leaving.value || completing.value) return
  loginError.value = ''
  leaving.value = true
  try {
    const redirect = router.currentRoute.value.query.redirect
    await authorize(config.value, typeof redirect === 'string' ? redirect : '/')
  } catch (e) {
    loginError.value = e instanceof Error ? e.message : '无法打开飞书登录'
    leaving.value = false
  }
}
const loading = ref(false)

const title = import.meta.env.VITE_APP_TITLE

const mock = import.meta.env.VITE_APP_MOCK === 'true'

interface RuleForm {
  username: string
  password: string
}

const formLogin = ref<RuleForm>({
  username: '',
  password: ''
})

const loginForm = ref<FormInstance>()

const rules = ref<FormRules<RuleForm>>({
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
})

function submit() {
  if (loading.value) return
  loading.value = true
  loginForm.value!.validate(async (valid) => {
    if (valid) {
      const username = formLogin.value.username
      const password = formLogin.value.password
      try {
        await userStore.requestLogin(username, password)
      } catch (error) {
        console.error(error)
      } finally {
        loading.value = false
      }
    } else {
      loading.value = false
    }
  })
}

onMounted(async () => {
  const params = new URLSearchParams(location.search)
  if (params.has('code') || params.has('state') || params.has('error')) {
    completing.value = true
    try {
      await router.replace({ path: '/login' })
      const { user, returnTo } = await completeLogin(params)
      await userStore.finishLogin(user, false, returnTo)
      return
    } catch (e) {
      loginError.value = e instanceof Error ? e.message : '飞书登录失败'
    } finally {
      completing.value = false
    }
  }
  try {
    config.value = await loginConfig()
  } catch {
    loginError.value ||= '无法加载登录配置，请刷新重试'
    showPassword.value = true
  }
  if (mock) {
    formLogin.value.username = 'admin'
    formLogin.value.password = '123456'
  }
})
</script>
<style scoped>
.login-page {
  height: 100%;
  overflow: auto;
  display: grid;
  place-items: center;
  padding: 13px;
  background: linear-gradient(115deg, var(--el-color-primary-light-9), var(--el-bg-color-page) 60%);
}
.login-panel {
  width: min(410px, 100%);
  padding: clamp(16px, 2vw, 24px);
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--el-bg-color);
  box-shadow: 0 18px 45px var(--shadow-color);
}
.login-brand {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
  color: var(--el-color-primary);
}
.login-brand span {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  font-size: 20px;
}
h1 {
  font-size: var(--workspace-title);
  font-weight: 650;
  margin: 13px 0 10px;
}
.login-button {
  width: 100%;
  margin-top: 3px;
  border-radius: 8px;
}
.account-switch {
  display: block;
  margin: 9px auto;
  border: 0;
  background: transparent;
  color: var(--el-color-primary);
  cursor: pointer;
}
.login-hint { color: var(--el-text-color-secondary); font-size: 14px; }
.login-error { color: var(--el-color-danger); }
</style>
