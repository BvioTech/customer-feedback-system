<template>
  <div class="side_menu" :class="{ 'workspace-rail': workspace }">
    <RouterLink v-if="workspace" class="rail-brand" to="/index" aria-label="产品反馈工作台首页">
      <span class="rail-mark"><el-icon><ChatLineSquare /></el-icon></span>
      <strong v-if="!collapse">产品反馈工作台</strong>
    </RouterLink>
    <FeedbackNavigation v-if="workspace" :items="workspaceMenu" :collapsed="collapse" />
    <el-menu
      v-else
      :collapse="collapse"
      class="elmenu"
      size="mini"
      :router="true"
      :text-color="textColor"
      :active-text-color="activeTextColor"
      :background-color="backgroundColor"
    >
      <template v-for="(item, index1) in sideMenu" :key="index1">
        <el-sub-menu
          class="menu-item"
          v-if="item.child"
          :key="`${item.title}-${index1}-s`"
          :index="`${item.title}-${index1}-s`"
        >
          <template #title>
            <el-icon v-if="item.icon">
              <component :is="item.icon" />
            </el-icon>
            <span>{{ item.title }}</span>
          </template>
          <el-menu-item
            v-for="(child, index2) in item.child"
            :key="`${item.title}-${index1}-${index2}`"
            :class="currentPage === child.url ? 'active' : ''"
            :disabled="child.disabled"
            :route="child.url"
            @click="onMenuClick(child)"
          >
            <el-icon v-if="child.icon">
              <component :is="child.icon" />
            </el-icon>
            <span>{{ child.title }}</span>
          </el-menu-item>
        </el-sub-menu>
        <el-menu-item
          class="menu-item"
          :class="currentPage === item.url ? 'active' : ''"
          :route="item.url"
          v-else
          :key="`${item.title}-${index1}`"
          :disabled="item.disabled"
          @click="onMenuClick(item)"
        >
          <el-icon v-if="item.icon">
            <component :is="item.icon" />
          </el-icon>
          <span>{{ item.title }}</span>
        </el-menu-item>
      </template>
    </el-menu>
    <div class="footer">
      <el-button text @click="onCollapse" size="small" class="collapse-btn" :aria-label="collapse?'展开导航':'收起导航'">
        <el-icon size="16">
          <ArrowRight v-if="collapse" />
          <ArrowLeft v-else />
        </el-icon><span v-if="!collapse">收起导航</span>
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, type ComputedRef } from 'vue'
import { useRouter } from 'vue-router'
import { useLayoutStore } from '../../stores/layout'
import { type MenuItem } from '../../menu'
import FeedbackNavigation from './FeedbackNavigation.vue'
import {
  ArrowLeft,
  ArrowRight,
  ChatLineSquare,
} from '@element-plus/icons-vue'

defineProps<{ workspace: boolean }>()
const layoutStore = useLayoutStore()
const workspaceMenu = computed(() => layoutStore.menu.find(item => item.module === 'feedback')?.child || [])
const router = useRouter()
const isDark = computed(() => layoutStore.isDark)

const sideMenu: ComputedRef<Array<MenuItem>> = computed(() => layoutStore.sideMenu || [])
const currentPage = computed(() => router.currentRoute.value.path)
const collapse = computed(() => layoutStore.collapsed)

// 主题相关的计算属性
const textColor = computed(() => isDark.value ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.85)')
const activeTextColor = computed(() => 'var(--el-color-primary)')
const backgroundColor = computed(() => 'var(--el-bg-color)')

function onMenuClick(item: MenuItem) {
    if (!item.url) {
        return
    }
    router.push(item.url)
}

function onCollapse() {
    layoutStore.toggleCollapse()
}
</script>

<style scoped lang="less">
.side_menu {
  flex: none;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  background: @bg-color;
  flex-direction: column;
  box-sizing: border-box;
  display: flex;
  border-right: 1px solid var(--border-color);

  .elmenu {
    flex: 1;
    background-color: transparent;
    border-right: none;
    user-select: none;
    transition: all 0.3s ease;

    :deep(.el-menu-item) {
      height: 40px;
      background: transparent;
      transition: @transition-base;
      color: @text-color-secondary;

      &:hover {
        background-color: @gradient-start;
        color: var(--menu-text-hover);
      }
    }

    :deep(.is-opened) {
      .el-sub-menu__title {
        color: @text-color-secondary;
        background: rgba(0, 200, 255, 0.05);
        backdrop-filter: blur(10px);
        z-index: 99999;

        &:hover {
          background-color: @gradient-start;
          color: var(--menu-text-hover);
        }
      }
    }

    .el-menu--inline {
      backdrop-filter: blur(10px);

      li {
        margin-right: -1px;

        &:last-child {
          border-bottom: 1px solid @border-color-base;
        }
      }
    }

    :deep(.el-menu--inline) {
      backdrop-filter: blur(10px);
    }

    :deep(.el-sub-menu__title) {
      height: 40px;
      transition: @transition-base;
      color: @text-color-secondary;

      &:hover {
        background-color: rgba(0, 200, 255, 0.1);
        color: var(--menu-text-hover);
      }
    }

    .active {
      background: linear-gradient(to right, @gradient-start, @gradient-end);
      color: var(--menu-text-hover);
      position: relative;

      &::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: unset;
        bottom: 0;
        width: 3px;
        background: @primary-color;
        box-shadow: 0 0 10px @primary-color;
        border: none;
        border-top-right-radius: 3px;
        border-bottom-right-radius: 3px;
      }

      &:hover {
        background: linear-gradient(to right, @gradient-start, @gradient-end);
      }
    }
  }

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background: @border-color-base;
    border-radius: 2px;

    &:hover {
      background: @text-color-secondary;
    }
  }

  .footer {
    width: 100%;
    height: 40px;
    display: flex;
    justify-content: center;
    align-items: center;
    overflow: hidden;
    .collapse-btn {
      width: 100%;
      height: 40px;
      border-radius: 0;
      border: 0;
      border-top: 1px solid var(--el-border-color-lighter);
      color: var(--el-text-color-secondary);
      background: var(--el-bg-color);
      padding: 0;
      margin: 0;
    }
  }
}

.side_menu.workspace-rail { background: var(--rail-bg); color: var(--rail-text); border: 0; }
.rail-brand { display: flex; align-items: center; gap: 10px; min-height: 58px; padding: 0 12px; color: var(--heading-color); white-space: nowrap; }
.rail-mark { flex: none; display: grid; width: 30px; height: 30px; place-items: center; border-radius: 10px; color: white; background: linear-gradient(140deg, #8875e9, #5341b8); box-shadow: inset 0 1px 1px #ffffff55; }
.rail-brand strong { color: inherit; font-size: 14px; font-weight: 650; letter-spacing: .02em; }
.workspace-rail .footer { background: transparent; border-color: var(--rail-line); }
.side_menu.workspace-rail .footer .collapse-btn { color: var(--rail-text); background: transparent; border-color: var(--rail-line); }
.workspace-rail .collapse-btn:hover { background: var(--rail-hover); color: var(--rail-active); }
</style>
