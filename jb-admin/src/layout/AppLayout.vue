<template>
  <el-container class="layout">
    <el-header height="80" style="padding: 0">
      <app-menu></app-menu>
    </el-header>
    <el-container>
      <el-aside v-if="sideMenu.length > 1" :width="collapse ? 'clamp(44px, 8vw, 60px)' : route.path.startsWith('/feedback/') ? 'clamp(165px, 20vw, 213px)' : '160px'">
        <side-menu></side-menu>
      </el-aside>
      <el-main style="padding: 0">
        <app-tabs></app-tabs>
        <div style="overflow: hidden; width: 100%; height: calc(100vh - 82px)">
          <router-view v-slot="{ Component }">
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
import { computed, type ComputedRef } from "vue";
import { ArrowRight } from "@element-plus/icons-vue";
import type { MenuItem } from "@/menu";

const route = useRoute();

const layoutStore = useLayoutStore();

const pageStore = usePageStore();

const keepAlive = computed(() => pageStore.keepAlive);

const collapse = computed(() => layoutStore.collapsed);

const sideMenu: ComputedRef<Array<MenuItem>> = computed(() => layoutStore.sideMenu || [])
</script>

<style scoped lang="less">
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
