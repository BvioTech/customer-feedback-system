<template>
  <el-container class="layout">
    <el-header height="50px" style="padding: 0">
      <app-menu></app-menu>
    </el-header>
    <el-container>
      <el-aside v-if="sideMenu.length > 1" :width="collapse ? 'clamp(44px, 8vw, 60px)' : route.path.startsWith('/feedback/') ? 'clamp(165px, 20vw, 213px)' : '160px'">
        <side-menu></side-menu>
      </el-aside>
      <el-main class="work-area" style="padding: 0">
        <app-tabs></app-tabs>
        <div class="page-host">
          <el-result v-if="isFeedback && !feedback.ready" :title="feedback.error || '正在加载反馈工作台'">
            <template v-if="feedback.error" #extra><el-button @click="feedback.load()">重试</el-button></template>
          </el-result>
          <router-view v-else v-slot="{ Component }">
            <keep-alive :include="keepAlive" :max="10">
              <transition name="fade-in">
                <component :is="Component" :key="route.meta.key || route.fullPath" />
              </transition>
            </keep-alive>
          </router-view>
        </div>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import AppMenu from "@/layout/components/AppMenu.vue";
import AppTabs from "@/layout/components/AppTabs.vue";
import SideMenu from "@/layout/components/SideMenu.vue";
import { usePageStore } from "@/stores/page";
import { useLayoutStore } from "@/stores/layout";
import { useRouter, useRoute } from "vue-router";
import { computed, watch, onBeforeUnmount, type ComputedRef } from "vue";
import { ArrowRight } from "@element-plus/icons-vue";
import type { MenuItem } from "@/menu";

import { useFeedbackSession } from '@/views/feedback/session'
import { useUserStore } from '@/stores/user'
const route = useRoute();
const feedback = useFeedbackSession()
const user = useUserStore()
const isFeedback = computed(() => route.path === '/index' || route.path.startsWith('/feedback/'))
watch(() => user.token, () => { feedback.reset(); if (user.token && isFeedback.value) void feedback.load() }, {immediate:true})
watch(() => route.fullPath, () => { if (user.token && isFeedback.value) void feedback.load() })
function refresh() {
  if (isFeedback.value && !feedback.busy && !document.hidden && !document.querySelector('[aria-modal="true"]')) void feedback.load()
}
const timer = window.setInterval(() => { if (!route.path.endsWith('/new') && route.path !== '/feedback/management' && !document.querySelector('.case,.inbox-reader')) refresh() },15000)
window.addEventListener('focus', refresh)
onBeforeUnmount(() => { window.clearInterval(timer); window.removeEventListener('focus', refresh); feedback.reset() })

const layoutStore = useLayoutStore();

const pageStore = usePageStore();

const keepAlive = computed(() => pageStore.keepAlive);

const collapse = computed(() => layoutStore.collapsed);

const sideMenu: ComputedRef<Array<MenuItem>> = computed(() => layoutStore.sideMenu || [])
</script>

<style scoped lang="less">
.layout > .el-container { min-height:0;overflow:hidden; }
.work-area { display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden; }
.work-area > :deep(.tabs) { flex:0 0 auto; }
.page-host { flex:1;min-height:0;width:100%;overflow:hidden; }
// 过渡动画 横向渐变
.fade-transverse-leave-active,
.fade-transverse-enter-active {
  transition: all 0.5s;
}

.fade-transverse-enter {
  opacity: 0;
  transform: translateX(-30px);
}

.fade-transverse-leave-to {
  opacity: 0;
  transform: translateX(30px);
}

// 过渡动画 缩放渐变
.fade-scale-leave-active,
.fade-scale-enter-active {
  transition: all 0.3s;
}

.fade-scale-enter {
  opacity: 0;
  transform: scale(1.2);
}

.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.8);
}

.layout {
  height: 100%;
  width: 100%;

  &-content {
    height: 100%;
    width: 100%;

    &-view {
      height: 100%;
      display: flex;
      flex-direction: column;

      &-breadcrumb {
        margin-left: 16px;
        margin-top: 16px;
        margin-bottom: 16px;
        flex: none;
      }

      &-router-view {
        height: calc(100% - 52px);
      }
    }
  }
}
</style>
