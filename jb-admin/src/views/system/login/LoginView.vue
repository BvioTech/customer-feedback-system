<template>
  <div class="page-login">
    <div class="page-login--layer">
      <!-- 动态背景效果 -->
      <div class="animated-background">
        <div class="particle" v-for="n in 20" :key="n"></div>
      </div>

      <div class="page-login--content">
        <div class="login-container">
          <!-- logo部分 -->
          <div class="logo-area">
            <div class="logo-icon">
              <el-icon><Monitor /></el-icon>
            </div>
            <h1 class="brand-name">{{ title }}</h1>
            <div class="welcome-text">欢迎回来</div>
          </div>

          <!-- 登录表单 -->
          <div class="login-form-container">
            <el-form ref="loginForm" :rules="rules" :model="formLogin" size="large">
              <el-form-item prop="username">
                <el-input
                  type="text"
                  v-model="formLogin.username"
                  placeholder="用户名"
                  :prefix-icon="User"
                  class="custom-input"
                />
              </el-form-item>
              <el-form-item prop="password">
                <el-input
                  type="password"
                  show-password
                  v-model="formLogin.password"
                  :prefix-icon="CreditCard"
                  @keyup.enter="submit"
                  placeholder="密码"
                  class="custom-input"
                />
              </el-form-item>
              <el-form-item>
                <el-button
                  @click="submit"
                  type="primary"
                  class="login-button"
                  :loading="loading"
                >
                  登录
                </el-button>
              </el-form-item>
            </el-form>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { User, CreditCard } from "@element-plus/icons-vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import { useUserStore } from "@/stores/user";

const userStore = useUserStore();
const loading = ref(false);

const title = import.meta.env.VITE_APP_TITLE;

const mock = import.meta.env.VITE_APP_MOCK === "true";

interface RuleForm {
  username: string;
  password: string;
}

const formLogin = ref<RuleForm>({
  username: "",
  password: "",
});

const loginForm = ref<FormInstance>();

const rules = ref<FormRules<RuleForm>>({
  username: [{ required: true, message: "请输入用户名", trigger: "blur" }],
  password: [{ required: true, message: "请输入密码", trigger: "blur" }],
});

function submit() {
  loading.value = true;
  loginForm.value!.validate(async (valid) => {
    if (valid) {
      const username = formLogin.value.username;
      const password = formLogin.value.password;
      try {
        await userStore.requestLogin(username, password);
      } catch (error) {
        console.error(error);
      } finally {
        loading.value = false;
      }
    } else {
      loading.value = false;
    }
  });
}

// 初始化粒子动画
onMounted(() => {
  animateParticles();
  if (mock) {
    formLogin.value.username = "admin";
    formLogin.value.password = "123456";
  }
});

// 粒子动画函数
function animateParticles() {
  const particles = document.querySelectorAll(".particle");
  particles.forEach((particle) => {
    const elem = particle as HTMLElement;
    // 随机粒子大小
    const size = Math.random() * 15 + 5;
    // 随机位置
    const posX = Math.random() * window.innerWidth;
    const posY = Math.random() * window.innerHeight;
    // 随机透明度
    const opacity = Math.random() * 0.6 + 0.1;
    // 随机动画时长
    const duration = Math.random() * 20 + 10;

    elem.style.width = `${size}px`;
    elem.style.height = `${size}px`;
    elem.style.left = `${posX}px`;
    elem.style.top = `${posY}px`;
    elem.style.opacity = `${opacity}`;
    elem.style.animationDuration = `${duration}s`;
    // 随机动画延迟
    elem.style.animationDelay = `${Math.random() * 5}s`;
  });
}
</script>

<style lang="less">
.page-login {
  height: 100vh;
  width: 100vw;
  position: relative;
  background: linear-gradient(135deg, #000000, #1e1e1e);
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial,
    sans-serif;

  // 动态背景效果
  .animated-background {
    position: absolute;
    width: 100%;
    height: 100%;
    z-index: 1;

    .particle {
      position: absolute;
      background: radial-gradient(
        circle,
        rgba(255, 255, 255, 0.8) 0%,
        rgba(255, 255, 255, 0) 70%
      );
      border-radius: 50%;
      animation: float 15s infinite ease-in-out;
    }
  }

  @keyframes float {
    0%,
    100% {
      transform: translateY(0) translateX(0);
    }
    25% {
      transform: translateY(-100px) translateX(50px);
    }
    50% {
      transform: translateY(-50px) translateX(100px);
    }
    75% {
      transform: translateY(-150px) translateX(-50px);
    }
  }

  // 层
  .page-login--layer {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  // 登陆页面控件的容器
  .page-login--content {
    z-index: 2;
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .login-container {
    width: 400px;
    background: rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border-radius: 20px;
    padding: 40px;
    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.2);
    border: 1px solid rgba(255, 255, 255, 0.1);
    animation: fadeIn 1.2s ease-in-out;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .logo-area {
    text-align: center;
    margin-bottom: 30px;

    .logo-icon {
      width: 80px;
      height: 80px;
      margin: 0 auto 15px;
      background: linear-gradient(135deg, #0061ff, #60efff);
      border-radius: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 40px;
      color: white;
      animation: pulse 3s infinite;
    }

    @keyframes pulse {
      0% {
        box-shadow: 0 0 0 0 rgba(0, 97, 255, 0.4);
      }
      70% {
        box-shadow: 0 0 0 15px rgba(0, 97, 255, 0);
      }
      100% {
        box-shadow: 0 0 0 0 rgba(0, 97, 255, 0);
      }
    }

    .brand-name {
      font-size: 32px;
      font-weight: 600;
      background: linear-gradient(to right, #ffffff, #bdc3c7);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin: 0 0 10px;
    }

    .welcome-text {
      font-size: 18px;
      color: rgba(255, 255, 255, 0.8);
      margin-bottom: 10px;
    }
  }

  .login-form-container {
    .el-form-item {
      margin-bottom: 25px;
    }

    .custom-input {
      :deep(.el-input__wrapper) {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 12px;
        border: none;
        box-shadow: none;
        padding: 12px 15px;
        transition: all 0.3s ease;

        &:hover,
        &.is-focus {
          background: rgba(255, 255, 255, 0.1);
          box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.2);
        }

        .el-input__inner {
          color: white;
          height: 24px;
          font-size: 16px;

          &::placeholder {
            color: rgba(255, 255, 255, 0.5);
          }
        }

        .el-input__prefix {
          color: rgba(255, 255, 255, 0.7);
          font-size: 18px;
        }
      }
    }

    .login-button {
      width: 100%;
      height: 50px;
      background: linear-gradient(to right, #0061ff, #60efff);
      border: none;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 500;
      transition: all 0.3s ease;
      margin-top: 10px;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 7px 15px rgba(0, 97, 255, 0.3);
      }

      &:active {
        transform: translateY(1px);
      }
    }
  }

  // 错误信息样式
  :deep(.el-form-item__error) {
    color: #ff6b6b;
  }
}
</style>
