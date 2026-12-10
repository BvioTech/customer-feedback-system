<template>
  <div>
    <div class="toolbar">
      <el-input
        v-model="filters.search"
        clearable
        :prefix-icon="Search"
        :aria-label="searchLabel"
        placeholder="搜索编号、标题、原话、备注或经办人"
      />
      <select class="feedback-select" v-model="filters.priority" aria-label="优先级筛选">
        <option>全部优先级</option>
        <option v-for="p in ['高', '中', '低']" :key="p">{{ p }}</option>
      </select>
      <select class="feedback-select" v-model="filters.sort" aria-label="排序">
        <option>按处理时限</option>
        <option>按优先级</option>
        <option>按编号</option>
        <option>最新登记</option>
      </select>
      <select class="feedback-select" v-model="filters.timeScope" aria-label="时限筛选">
        <option>全部时限</option>
        <option>已超时</option>
        <option value="临期">即将到期（{{ session.workflow.warningMinutes }} 分钟内）</option>
      </select>
      <el-button v-if="isFiltered" link @click="clear">清除筛选</el-button>
    </div>
    <details class="label-filter">
      <summary>
        更多筛选<span v-if="filters.endFilter || filters.kindFilter || filters.tagFilter || filters.urgencyFilter || filters.sourceFilter || filters.ownerFilter">
          ·
          {{
            [filters.sourceFilter, filters.ownerFilter, filters.endFilter, filters.kindFilter, activeTagName, filters.urgencyFilter && urgencyNames[filters.urgencyFilter]]
              .filter(Boolean)
              .join(' / ')
          }}</span
        >
      </summary>
      <div class="toolbar">
        <select class="feedback-select" v-model="filters.sourceFilter" aria-label="来源渠道筛选">
          <option value="">全部渠道</option>
          <option v-for="name in sources" :key="name">{{ name }}</option>
        </select>
        <select class="feedback-select" v-model="filters.ownerFilter" aria-label="当前处置人筛选">
          <option value="">全部处置人</option>
          <option v-for="name in owners" :key="name">{{ name }}</option>
        </select>
        <select class="feedback-select" v-model="filters.endFilter" aria-label="产品端筛选">
          <option value="">全部产品端</option>
          <option v-for="end in productEnds" :key="end.id" :value="end.id">{{ end.label }} · {{ end.id }}</option>
        </select>
        <select class="feedback-select" v-model="filters.kindFilter" aria-label="反馈类型筛选">
          <option value="">全部反馈类型</option>
          <option v-for="kind in feedbackKinds" :key="kind">{{ kind }}</option>
        </select>
        <select class="feedback-select" v-model="filters.tagFilter" aria-label="分类标签筛选">
          <option value="">全部分类标签</option>
          <option v-for="tag in session.catalog" :key="tag.key" :value="tag.key">
            {{ tag.name }}
          </option>
        </select>
        <select class="feedback-select" v-model="filters.urgencyFilter" aria-label="紧急程度筛选">
          <option value="">全部紧急程度</option>
          <option v-for="(name, key) in urgencyNames" :key="key" :value="key">{{ name }}</option>
        </select>
      </div>
    </details>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { feedbackKinds, productEnds, urgencyNames } from './prototype'
import type { ListFilters } from './ticketList'
import { useFeedbackSession } from './session'

const props = withDefaults(defineProps<{filters: ListFilters; searchLabel?: string}>(), {searchLabel: '搜索反馈'})
const session = useFeedbackSession()
const sources = computed(() => [...new Set(session.tickets.map(t => t.source))].filter(Boolean).sort())
const owners = computed(() => [...new Set(session.tickets.map(t => t.owner))].filter(Boolean).sort())
const activeTagName = computed(() => session.catalog.find(t => t.key === props.filters.tagFilter)?.name || props.filters.tagFilter)
const isFiltered = computed(() => {
  const f = props.filters
  return !!(f.search || f.priority !== '全部优先级' || f.timeScope !== '全部时限' ||
    f.tagFilter || f.endFilter || f.kindFilter || f.urgencyFilter || f.sourceFilter || f.ownerFilter)
})
function clear() {
  Object.assign(props.filters, {search: '', priority: '全部优先级', timeScope: '全部时限',
    tagFilter: '', endFilter: '', kindFilter: '', urgencyFilter: '', sourceFilter: '', ownerFilter: ''})
}
</script>
<style scoped>
.toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:6px 14px; }
.toolbar .el-input { flex:1 1 180px; max-width:320px; }
.label-filter { margin:0 14px 8px; font-size:13px; color:var(--el-text-color-secondary); }
.label-filter summary { width:fit-content; cursor:pointer; }
.label-filter .toolbar { padding:6px 0 0; }
@media (max-width:640px) {
  .toolbar { padding-inline:8px; }
  .toolbar .el-input { max-width:none; flex-basis:100%; }
  .toolbar select { max-width:100%; }
  .label-filter { margin-inline:8px; }
}
</style>
