<template>
  <nav class="feedback-nav" :class="{ compact: collapsed }" aria-label="反馈工作台导航">
    <section v-for="group in groups" :key="group.name" :aria-label="group.name">
      <h2 v-if="!collapsed">{{ group.name }}</h2>
      <router-link
        v-for="item in group.entries"
        :key="item.page.key"
        :to="item.url"
        :class="{ selected: activeUrl === item.url }"
        :aria-current="activeUrl === item.url ? 'location' : undefined"
        :aria-label="item.page.title"
        :title="[item.page.stage, item.page.title, item.page.hint].filter(Boolean).join(' · ')"
      >
        <span class="tier" v-if="item.page.stage && !collapsed" aria-hidden="true">{{
          item.page.stage
        }}</span>
        <el-icon v-else aria-hidden="true"><component :is="item.icon" /></el-icon>
        <span v-if="!collapsed">{{ item.page.title }}</span>
      </router-link>
    </section>
  </nav>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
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
  if (route.name !== 'FeedbackTicket') return route.path
  if (route.query.origin === 'home') return ''
  const origin = feedbackPages.find((p) => p.key === route.query.origin)?.key || 'workbench'
  return '/feedback/' + origin
})
</script>
<style scoped>
.feedback-nav {
  flex: 1;
  padding: 6px 8px 12px;
  min-height: 0;
  overflow-y: auto;
}
section + section {
  margin-top: 9px;
  border-top: 1px solid var(--el-border-color-lighter);
}
h2 {
  margin: 12px 7px 5px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
a {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 33px;
  padding: 3px 7px;
  border-radius: 5px;
  text-decoration: none;
  color: var(--el-text-color-primary);
  font-size: 14px;
  line-height: 1.4;
}
a:hover,
a:focus-visible {
  background: var(--el-fill-color-light);
}
a:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
a.selected {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
  box-shadow: inset 3px 0 var(--el-color-primary);
}
.tier {
  font-size: 11px;
  white-space: nowrap;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  padding: 2px 4px;
  color: var(--el-text-color-secondary);
}
.compact {
  padding: 8px 5px;
}
.compact a {
  justify-content: center;
}
.compact section + section {
  padding-top: 7px;
}
</style>
