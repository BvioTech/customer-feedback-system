<template>
  <RouterLink
    class="ticket-link"
    :to="{ name: 'FeedbackTicket', params: { id }, query: { origin, tab } }"
    ><slot
  /></RouterLink>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { FeedbackPage } from './pages'
defineProps<{ id: string; tab?: 'materials' | 'history' }>()
const route = useRoute()
const origin = computed(
  () =>
    (route.meta.section as FeedbackPage | undefined) ||
    (typeof route.query.origin === 'string' ? route.query.origin : 'workbench')
)
</script>
<style scoped>
.ticket-link {
  color: var(--el-text-color-primary);
  font-weight: 600;
  text-decoration: none;
}
.ticket-link:hover,
.ticket-link:focus-visible {
  color: var(--el-color-primary);
  text-decoration: underline;
}
</style>
