<template>
  <main class="management module" aria-label="业务管理">
    <PageHeading
      title="业务管理"
      :icon="feedbackIcons.management"
      description="维护产品目录、渠道、分类标签及三级流程的办理规则。"
    />
    <section v-if="legacy" class="legacy-settings">
      <span
        >此浏览器保存有旧版业务配置，可导入 {{ legacy.channels.length }} 个渠道、{{
          legacy.catalog.length
        }}
        个标签。</span
      >
      <el-button :loading="session.busy" @click="importSettings">导入旧配置</el-button>
    </section>
    <el-tabs v-model="active">
      <el-tab-pane label="产品目录" name="products" lazy><ProductDirectory /></el-tab-pane>
      <el-tab-pane label="渠道与跟进人" name="channels" lazy>
        <template #label
          ><span class="tab-label"
            ><el-icon aria-hidden="true"><Connection /></el-icon>渠道与跟进人</span
          ></template
        >
        <ChannelDirectory />
      </el-tab-pane>
      <el-tab-pane label="分类标签" name="tags" lazy>
        <template #label
          ><span class="tab-label"
            ><el-icon aria-hidden="true"><PriceTag /></el-icon>分类标签</span
          ></template
        >
        <section class="directory" aria-label="分类标签词表">
          <div class="tools">
            <div>
              <h2>分类标签</h2>
              <p>按问题领域归类，例如连接配对、固件升级、供电续航。停用标签后保留历史标记。</p>
            </div>
            <el-button v-if="session.viewer?.admin" type="primary" @click="newTag()"
              >新增标签</el-button
            >
          </div>
          <div class="filters">
            <el-input
              class="directory-search"
              clearable
              :prefix-icon="Search"
              v-model.trim="tagQuery"
              type="search"
              aria-label="搜索标签"
              placeholder="搜索标签名称"
            />
          </div>
          <div class="suggestions" v-if="session.viewer?.admin && suggestedTags.length">
            <span>常用领域</span><el-button v-for="name in suggestedTags" :key="name" link type="primary" @click="newTag(name)">{{ name }}</el-button>
          </div>
          <div class="scroll">
            <table aria-label="标签词表">
              <thead>
                <tr>
                  <th>标签名称</th>
                  <th>已标记工单</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in visibleTags" :key="t.key">
                  <td data-label="标签名称">
                    <strong>{{ t.name }}</strong>
                  </td>
                  <td data-label="已标记工单">
                    {{
                      session.tickets.filter((ticket) =>
                        ticket.tags.some((item) => item.key === t.key)
                      ).length
                    }}
                  </td>
                  <td data-label="状态">
                    <el-tag size="small" :type="t.enabled ? 'success' : 'info'">{{
                      t.enabled ? '启用' : '停用'
                    }}</el-tag>
                  </td>
                  <td data-label="操作">
                    <el-button
                      v-if="session.viewer?.admin"
                      text
                      type="primary"
                      @click="toggleTag(t)"
                      >{{ t.enabled ? '停用' : '启用' }}</el-button
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <el-empty v-if="!visibleTags.length" description="没有匹配的标签" />
        </section>
      </el-tab-pane>
      <el-tab-pane label="飞书来源" name="feishu" lazy><FeishuSources /></el-tab-pane>
      <el-tab-pane label="团队与名册" name="roster" lazy><TeamRoster /></el-tab-pane>
      <el-tab-pane label="成员与提醒" name="notify" lazy><TeamNotify /></el-tab-pane>
      <el-tab-pane label="流程与时效" name="workflow" lazy><WorkflowManagement /></el-tab-pane>
    </el-tabs>
    <el-dialog
      class="feedback-dialog"
      v-model="tagDialog"
      title="新增分类标签"
      width="min(440px,94vw)"
      destroy-on-close
    >
      <form class="edit" @submit.prevent="submitTag">
        <label
          >标签名称<input
            v-model.trim="tagName"
            maxlength="32"
            required
            placeholder="例如：连接配对、固件升级"
        /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="action-row">
          <el-button @click="tagDialog = false">取消</el-button
          ><el-button type="primary" native-type="submit">保存标签</el-button>
        </div>
      </form>
    </el-dialog>
  </main>
</template>
<script setup lang="ts">
import PageHeading from '@/components/PageHeading.vue'
import { feedbackIcons } from '@/menu'

import { computed, ref } from 'vue'
import { Connection, PriceTag, Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import ChannelDirectory from './ChannelDirectory.vue'
import ProductDirectory from './ProductDirectory.vue'
import FeishuSources from './FeishuSources.vue'
import TeamNotify from './TeamNotify.vue'
import TeamRoster from './TeamRoster.vue'
import WorkflowManagement from './WorkflowManagement.vue'
import { useRoute, useRouter } from 'vue-router'
import { useFeedbackSession, type IntakeChannel } from './session'
import { tagKey } from './prototype'
const session = useFeedbackSession()
const legacy = computed(() => {
  const login = session.viewer
  if (!login?.admin) return
  try {
    const channels = JSON.parse(
      localStorage.getItem('feedback.channels.v1.' + login.username) || '[]'
    ) as IntakeChannel[]
    const catalog = JSON.parse(
      localStorage.getItem('feedback.tags.v1.' + login.username) || '[]'
    ) as typeof session.catalog
    if (!Array.isArray(channels) || !Array.isArray(catalog)) return
    const changed =
      channels.some(
        (c) =>
          !session.channels.some(
            (x) =>
              x.id === c.id &&
              x.name === c.name &&
              x.owner === c.owner &&
              x.enabled === c.enabled &&
              x.members.join('|') === c.members.join('|')
          )
      ) ||
      catalog.some((t) => !session.catalog.some((x) => x.key === t.key && x.enabled === t.enabled))
    if (changed) return { channels, catalog }
  } catch {
    return
  }
})
async function importSettings() {
  if (legacy.value && (await session.perform('importSettings', legacy.value)))
    ElMessage.success('旧业务配置已导入')
}

const route = useRoute(), router = useRouter()
const active = computed({
  get: () => ['channels', 'tags', 'workflow', 'feishu', 'notify'].includes(String(route.query.tab)) ? String(route.query.tab) : 'products',
  set: (tab: string) => { void router.replace({ query: { ...route.query, tab } }) }
})
const tagQuery = ref('')
const visibleTags = computed(() =>
  session.catalog.filter((t) => t.key.includes(tagKey(tagQuery.value)))
)
const error = ref('')
const tagDialog = ref(false),
  tagName = ref('')
const suggestedTags = computed(() => ['连接配对','固件升级','供电续航','数据同步'].filter(name => !session.catalog.some(t => t.key === tagKey(name))))
function newTag(name = '') {
  tagName.value = name
  error.value = ''
  tagDialog.value = true
}
async function submitTag() {
  error.value = (await session.saveCatalogTag(tagName.value)) || ''
  if (error.value) return
  tagDialog.value = false
  tagQuery.value = ''
  ElMessage.success('标签已添加')
}
async function toggleTag(tag: { key: string; name: string; enabled: boolean }) {
  const problem = await session.saveCatalogTag(tag.name, !tag.enabled, tag.key)
  if (problem) ElMessage.error(problem)
}
</script>
<style scoped src="./module.css">
.management {
  background: var(--el-bg-color-page);
  padding: var(--page-gutter);
}
.management :deep(.directory),
.management :deep(.el-tab-pane > .module) {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
</style>
<style scoped>
.suggestions { display:flex; gap:5px; align-items:center; flex-wrap:wrap; padding:4px 16px; font-size:13px; }
.legacy-settings {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px;
  flex-wrap: wrap;
}
.management {
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
  border: 0;
  border-radius: 0;
  padding: 24px clamp(16px, 3vw, 44px);
  background: var(--el-fill-color-lighter);
}
.management > header {
  padding: 0;
  border: 0;
}
h1 {
  margin: 0 0 9px;
  font-size: var(--workspace-title);
  font-weight: 650;
  line-height: 1.3;
}
.management :deep(.el-tabs__item) {
  font-size: var(--workspace-section);
}
.management :deep(.el-tabs__header) {
  margin-bottom: 11px;
}
.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.management :deep(.el-tabs__nav-wrap:after) {
  height: 1px;
}
.management :deep(.el-tabs__item.is-active) {
  font-weight: 600;
}
.management :deep(.el-tabs__item:focus-visible) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.management :deep(.filters) {
  gap: 5px;
  padding: 7px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.management :deep(.filters .directory-search) {
  max-width: 265px;
  margin: 0;
  flex: 1 1 160px;
}
.management :deep(th) {
  font-size: 12px;
  font-weight: 600;
  padding-block: 6px;
}
.management :deep(td) {
  padding-block: 7px;
}
.management :deep(td strong) {
  font-weight: 600;
}
.management :deep(tbody tr:hover) {
  background: var(--el-fill-color-lighter);
}
.management :deep(.module header),
.tools {
  border: 0;
}
.management :deep(.module h2) {
  font-size: var(--workspace-section);
  font-weight: 600;
}
.directory {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  overflow: hidden;
}
.tools {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  padding: 11px 18px;
  flex-wrap: wrap;
}
.tools h2 {
  font-size: var(--workspace-section);
  font-weight: 600;
}
.tools p,
.edit p {
  margin: 3px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.edit,
.edit label {
  display: grid;
  gap: 4px;
}
.edit {
  gap: 9px;
}
.edit input {
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  padding: 5px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  color: inherit;
  background: var(--el-bg-color);
}
.edit [role='alert'] {
  color: var(--el-color-danger);
}
.action-row {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 560px) {
  .management :deep(table) {
    min-width: 0;
  }
  .management :deep(thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    overflow: hidden;
  }
  .management :deep(tbody tr) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 3px 8px;
    padding: 6px 10px;
    border-top: 1px solid var(--el-border-color-lighter);
  }
  .management :deep(td) {
    min-width: 0;
    padding: 0;
    border: 0;
    overflow-wrap: anywhere;
  }
  .management :deep(td:first-child) {
    grid-column: 1;
    grid-row: 1;
  }
  .management :deep(td:last-child) {
    grid-column: 2;
    grid-row: 1;
    text-align: right;
  }
  .management :deep(td:not(:first-child, :last-child)) {
    grid-column: 1 / -1;
  }
  .management :deep(td:not(:first-child, :last-child)::before) {
    content: attr(data-label);
    display: inline-block;
    min-width: 7em;
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }
  .management :deep(.el-tabs__item) {
    padding-inline: 10px;
    font-size: 13px;
  }
  .tab-label {
    gap: 2px;
  }
}
@media (max-width: 760px) {
  .management {
    padding: 8px 8px;
  }
  .tools {
    padding: 8px;
  }
}
.management {
  background: var(--el-bg-color-page);
  padding: var(--page-gutter);
}
.management :deep(.directory),
.management :deep(.el-tab-pane > .module) {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
.management :deep(.el-tabs__header) { margin-bottom: 8px; }
.management :deep(.el-tabs__item) { height: 33px; font-size: 13px; }
.management :deep(.el-tabs__active-bar) { height: 2px; }
</style>
