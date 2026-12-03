<template>
  <main class="login-page">
    <section class="login-panel">
      <div class="login-brand">
        <span
          ><el-icon><ChatLineSquare /></el-icon></span
        >{{ title }}
      </div>
      <h1>员工登录</h1>
      <el-form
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
import { User, Lock, ChatLineSquare } from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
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

onMounted(() => {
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
  padding: 24px;
  background: linear-gradient(115deg, var(--el-color-primary-light-9), var(--el-bg-color-page) 60%);
}
.login-panel {
  width: min(410px, 100%);
  padding: clamp(24px, 4vw, 40px);
  border: 1px solid var(--border-color);
  border-radius: 18px;
  background: var(--el-bg-color);
  box-shadow: 0 18px 45px var(--shadow-color);
}
.login-brand {
  display: flex;
  align-items: center;
  gap: 10px;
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
  font-size: 27px;
  font-weight: 650;
  margin: 24px 0 18px;
}
.login-button {
  width: 100%;
  margin-top: 6px;
  border-radius: 8px;
}
</style>
