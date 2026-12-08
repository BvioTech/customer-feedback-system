<template>
  <el-popover v-if="compact" v-model:visible="pagesOpen" trigger="click" placement="bottom-end"
    :width="280" popper-class="opened-pages">
    <template #reference>
      <button class="pages-trigger" type="button" aria-label="已打开页面" :aria-expanded="pagesOpen">
        <el-icon><Files /></el-icon><span>已打开</span><b>{{ opened.length }}</b>
      </button>
    </template>
    <nav aria-label="已打开页面" class="pages-list">
      <div v-for="(page, index) in opened" :key="page.fullPath" class="opened-row">
        <button :title="tabTitle(page)" :aria-current="activeType(page) === 'success' ? 'page' : undefined"
          @click="pagesOpen = false; handleClick(page)">{{ tabTitle(page) }}</button>
        <button v-if="page.fullPath !== '/index'" :aria-label="'关闭 ' + tabTitle(page)" @click="handleClose(index)">
          <el-icon><Close /></el-icon>
        </button>
      </div>
    </nav>
    <div class="pages-actions">
      <button @click="handleCloseOther(undefined)">关闭其他</button>
      <button @click="pagesOpen = false; handleCloseAll()">关闭全部</button>
    </div>
  </el-popover>
  <div v-else class="tabs">
    <div class="container better_scroll" id="menutabs">
      <div
        v-for="(element, index) in opened"
        class="tabs-item"
        :key="element.fullPath"
        :id="activeType(element) === 'success' ? 'active' : ''"
        :class="activeType(element)"
        @click="handleClick(element)"
      >
        <el-dropdown
          popper-class="feedback-popup"
          trigger="contextmenu"
          :ref="(el: DropdownInstance) => getDropdownRef(el, index)"
          @visible-change="(e: any) => handleVisible(e, index)"
        >
          <div class="tabs-item-label" :class="activeType(element)" size="large">
            <span class="tab-title" :title="tabTitle(element)">{{ tabTitle(element) }}</span>
            <el-icon
              v-if="element.fullPath !== '/index'"
              class="icon"
              @click.stop="handleClose(index)"
            >
              <Close />
            </el-icon>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-if="element.fullPath !== '/index'"
                @click="handleClose(index)"
                >关闭</el-dropdown-item
              >
              <el-dropdown-item @click="handleCloseOther(index)"
                >关闭其他</el-dropdown-item
              >
              <el-dropdown-item @click="handleCloseAll()">关闭全部</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>
    <!-- scroll control -->
    <div class="scroll-control">
      <button type="button" class="menu-trigger" aria-label="向左滚动标签页" @click="scrollLeft"><el-icon class="scroll-control-icon"><ArrowLeft /></el-icon></button>
      <el-dropdown trigger="click" popper-class="feedback-popup">
        <button type="button" class="menu-trigger" aria-label="标签页操作"><el-icon class="scroll-control-icon"><Menu /></el-icon></button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item @click="handleClose(undefined)">关闭当前</el-dropdown-item>
            <el-dropdown-item @click="handleCloseOther(undefined)"
              >关闭其他</el-dropdown-item
            >
            <el-dropdown-item @click="handleCloseAll()">关闭全部</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <button type="button" class="menu-trigger" aria-label="向右滚动标签页" @click="scrollRight"><el-icon class="scroll-control-icon"><ArrowRight /></el-icon></button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { feedbackPages } from '@/views/feedback/pages'
import { computed, ref, type ComputedRef, onMounted, watch, nextTick } from "vue";
import { useRouter } from 'vue-router';
import { usePageStore } from "@/stores/page";
import type { DropdownInstance } from 'element-plus';

import { Files, Close } from '@element-plus/icons-vue'
defineProps<{ compact?: boolean }>()
const pagesOpen = ref(false)
function tabTitle(page: (typeof opened.value)[number]) {
    return feedbackPages.find(p => page.path === '/feedback/' + p.key)?.title || page.title || page.meta.title
}

const pageStore = usePageStore();
const router = useRouter();

watch(router.currentRoute, (to, from) => {
    // scroll into view of current tab
    nextTick(() => {
        const index = opened.value.findIndex((e) => e.fullPath === to.fullPath);
        if (index !== -1) {
            const container = document.getElementById('menutabs');
            const el = container?.children[index] as HTMLElement;
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }
        }
    })
});

const opened = computed({
    get: () => {
        // 移除重复的 fullPath，只保留第一个出现的
        const seen = new Set();
        return pageStore.opened.filter(tab => {
            if (seen.has(tab.fullPath)) {
                return false;
            }
            seen.add(tab.fullPath);
            return true;
        });
    },
    set: (val) => pageStore.openedValueUpdate(val)
});

const dropdownRefMap = new Map<string, DropdownInstance>();

const drag = ref(false);

function activeType(page: any) {
    return page.fullPath === router.currentRoute.value.fullPath ? 'success' : 'info';
}

function handleClick(page: any) {
    router.push(page.fullPath);
}

function handleClose(index: number | undefined) {
    if (index === undefined) {
        pageStore.close(router.currentRoute.value.fullPath);
        dropdownRefMap.delete(router.currentRoute.value.fullPath);
        return;
    }
    const page = opened.value[index!];
    pageStore.close(page.fullPath);
    dropdownRefMap.delete(page.fullPath);
}

function handleCloseOther(index: number | undefined) {
    if (index === undefined) {
        pageStore.closeOther(router.currentRoute.value.fullPath);
        const keys = Array.from(dropdownRefMap.keys());
        keys.forEach((key) => {
            if (key !== router.currentRoute.value.fullPath) {
                dropdownRefMap.delete(key);
            }
        });
    }
    const page = opened.value[index!];
    pageStore.closeOther(page.fullPath);
    const keys = Array.from(dropdownRefMap.keys());
    keys.forEach((key) => {
        if (key !== page.fullPath) {
            dropdownRefMap.delete(key);
        }
    });
}

function handleCloseAll() {
    pageStore.closeAll()
}

function getDropdownRef(el: DropdownInstance, index: number) {
    if (el) {
        dropdownRefMap.set(opened.value[index].fullPath, el);
    }
}

function handleVisible(visible: boolean, index: number) {
    if (visible) {
        const keys = Array.from(dropdownRefMap.keys());
        keys.forEach((key) => {
            if (key !== opened.value[index].fullPath) {
                dropdownRefMap.get(key)?.handleClose();
            }
        });
    }
}

function scrollSmothly(el: HTMLElement, to: number, duration: number) {
    if (duration <= 0) {
        return;
    }
    const difference = to - el.scrollLeft;
    const perTick = (difference / duration) * 10;

    setTimeout(() => {
        el.scrollLeft = el.scrollLeft + perTick;
        if (el.scrollLeft === to) {
            return;
        }
        scrollSmothly(el, to, duration - 10);
    }, 10);
}

function scrollLeft() {
    const container = document.getElementById('menutabs');
    if (container) {
        scrollSmothly(container, container.scrollLeft - 100, 100);
    }
}

function scrollRight() {
    const container = document.getElementById('menutabs');
    if (container) {
        scrollSmothly(container, container.scrollLeft + 100, 100);
    }
}
</script>

<style scoped lang="less">
.tabs {
  flex: 1;
  border-bottom: 1px solid var(--el-border-color-light);
  display: flex;
  overflow: hidden;

  .container {
    background-color: var(--el-fill-color-lighter);
    display: flex;
    flex-direction: row;
    align-items: flex-end;
    flex: 1; min-width: 0;
    overflow-x: overlay;
    overflow-y: hidden;
    height: 30px;
    padding-left: 10px;

    // scroll bar
    &::-webkit-scrollbar {
      display: none;
    }

    .tabs-item {
      display: flex;
      flex-direction: row;
      align-items: center;
      cursor: pointer;
      user-select: none;
      border-top: none;
      padding: 0 10px;
      flex: none;
      height: 100%;
      border: 1px solid var(--el-border-color-lighter);
      border-top: none;
      border-bottom: none;

      .tabs-item-label {
        font-size: 12px;
        display: flex;
        flex-direction: row;
        align-items: center;

        .tab-title { max-width: 24ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .icon {
          margin-left: 6px;

          &:hover {
            color: var(--el-color-primary);
          }
        }
      }

      &:not(:last-child) {
        border-right: none;
      }
    }
  }

  .scroll-control {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    flex: none; padding-inline: 4px;
    background-color: var(--el-bg-color);
    border-left: 1px solid var(--el-border-color-light);
    .menu-trigger { width: 26px; height: 26px; }
    .menu-trigger:hover { background: var(--el-fill-color); }
    height: 30px;

    .scroll-control-icon {
      font-size: 16px;
      color: var(--el-text-color-regular);
      margin: 0 4px;
      cursor: pointer;

      &:hover {
        color: var(--el-color-primary);
      }
    }
  }

  .success {
    background-color: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    border-color: var(--el-border-color-light);
  }
}

.pages-trigger, .opened-row button, .pages-actions button { font: inherit; border: 0; cursor: pointer; border-radius: 5px; color: var(--el-text-color-regular); background: none; }
.pages-trigger { display: inline-flex; align-items: center; gap: 5px; flex: none; padding: 4px 7px; font-size: 12px; }
.pages-trigger b { font-size: 11px; font-variant-numeric: tabular-nums; }
.pages-list { max-height: min(52vh, 360px); overflow: auto; }
.opened-row, .pages-actions { display: flex; align-items: center; }
.opened-row button { padding: 6px; font-size: 13px; text-align: left; }
.opened-row button:first-child { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opened-row button[aria-current], .pages-trigger:hover, .opened-row button:hover { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.pages-actions { gap: 7px; border-top: 1px solid var(--el-border-color-light); margin-top: 6px; padding-top: 5px; }
.pages-actions button { font-size: 12px; padding: 4px 6px; }
@media (max-width: 760px) { .pages-trigger span:not(.el-icon), .pages-trigger b { display: none; } }
</style>
