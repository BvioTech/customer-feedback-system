<template>
  <nav class="feedback-nav" :class="{ compact: collapsed }" aria-label="反馈工作台导航">
    <section v-for="group in groups" :key="group.name" :aria-label="group.name">
      <h2 v-if="!collapsed && ['日常工作', '管理'].includes(group.name)">{{ group.name }}</h2>
      <button
        v-else-if="!collapsed"
        class="group-toggle"
        :aria-expanded="expanded === group.name"
        @click="expanded = expanded === group.name ? '' : group.name"
      >
        {{ group.name }}<el-icon class="group-arrow" aria-hidden="true"><ArrowRight /></el-icon>
      </button>
      <div v-show="collapsed || ['日常工作', '管理'].includes(group.name) || expanded === group.name">
        <router-link
          v-for="item in group.entries"
          :key="item.page.key"
          :to="item.url"
          :class="{ selected: activeUrl === item.url }"
          :aria-current="activeUrl === item.url ? 'location' : undefined"
          :aria-label="item.page.title"
          :title="[item.page.stage, item.page.title, item.page.hint].filter(Boolean).join(' · ')"
        >
          <el-icon aria-hidden="true"><component :is="item.icon" /></el-icon>
          <span v-if="!collapsed">{{ item.page.title }}</span>
          <span class="tier" v-if="item.page.stage && !collapsed" aria-hidden="true">{{
            item.page.stage
          }}</span>
        </router-link>
      </div>
    </section>
  </nav>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowRight } from '@element-plus/icons-vue'
import type { MenuItem } from '@/menu'
import { feedbackPages } from '@/views/feedback/pages'
const props = defineProps<{ items: MenuItem[]; collapsed: boolean }>()
const route = useRoute()
const groups = computed(() => {
  const entries = feedbackPages.flatMap((page) => {
    const url = '/feedback/' + page.key,
      item = props.items.find((i) => i.url === url)
    return item ? [{ page, url, icon: item.icon }] : []
  })
  return [...new Set(entries.map((e) => e.page.group))].map((name) => ({
    name,
    entries: entries.filter((e) => e.page.group === name)
  }))
})
const activeUrl = computed(() => {
  if (route.name !== 'FeedbackTicket' && route.name !== 'FeedbackTicketCreate') return route.path
  if (route.query.origin === 'home') return ''
  const origin = feedbackPages.find((p) => p.key === route.query.origin)?.key || 'workbench'
  return '/feedback/' + origin
})
const expanded = ref('')
watch(
  activeUrl,
  (url) => {
    const group = groups.value.find((g) => g.entries.some((entry) => entry.url === url))
    expanded.value = group && !['日常工作', '管理'].includes(group.name) ? group.name : '反馈处理流程'
  },
  { immediate: true }
)
</script>
<style scoped>
.feedback-nav { flex: 1; min-height: 0; overflow-y: auto; padding: 3px 9px 12px; }
section + section { margin-top: 15px; }
h2, .group-toggle { font: inherit; font-size: 12px; color: var(--rail-muted); }
h2 { margin: 4px 9px; }
.group-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 4px 8px; background: none; border: 0; cursor: pointer; }
a { display: flex; align-items: center; gap: 8px; min-height: 33px; margin: 2px 0; padding: 4px 9px; border-radius: 10px; color: var(--rail-text); font-size: 13px; text-decoration: none; }
a:hover, .group-toggle:hover { background: var(--rail-hover); color: var(--rail-active); }
a.selected { color: var(--rail-active); background: var(--rail-selected); font-weight: 600; box-shadow: 0 1px 4px var(--shadow-color); }
a:focus-visible, .group-toggle:focus-visible { outline: 2px solid var(--rail-active); outline-offset: -2px; }
a .el-icon { width: 16px; font-size: 15px; flex: none; }
.group-arrow { font-size: 11px; }
.group-toggle[aria-expanded="true"] .group-arrow { transform: rotate(90deg); }
.tier { margin-left: auto; white-space: nowrap; font-size: 10px; color: var(--rail-muted); }
.compact { padding-inline: 5px; }
.compact a { justify-content: center; padding-inline: 0; }
</style>
