<template>
  <section aria-label="飞书来源" class="sources">
    <header>
      <div>
        <h2>反馈来源</h2>
        <p>启用的文档和多维表格可供内部员工预览并建单。</p>
        <p v-if="last" class="sync-line">
          上次同步 {{ when(last.at) }} · 扫描 {{ last.scanned ?? 0 }} · 新增 {{ last.created ?? 0 }} · 更新
          {{ last.updated ?? 0 }}
          <span v-if="last.ok === false" class="sync-error">· {{ last.error }}</span>
        </p>
      </div>
      <div class="head-actions">
        <el-button v-if="session.viewer?.admin" :loading="running" @click="runSync">立即同步</el-button>
        <el-button v-if="session.viewer?.admin" type="primary" @click="edit()">登记来源</el-button>
      </div>
    </header>
    <ul v-if="session.feishuSources.length">
      <li v-for="item in session.feishuSources" :key="item.url">
        <div>
          <strong>{{ item.name }}</strong
          ><small
            >{{ item.type === 'base' ? '多维表格' : '云文档' }} ·
            {{ item.enabled ? '已启用' : '已停用' }} · {{ syncLabel(item) }}</small
          >
        </div>
        <a :href="item.url" target="_blank" rel="noopener noreferrer">打开飞书</a>
        <el-button v-if="session.viewer?.admin" text @click="edit(item)">编辑</el-button>
      </li>
    </ul>
    <el-empty v-else description="尚未登记飞书反馈来源" />
    <el-dialog
      v-model="open"
      :title="original ? '编辑飞书来源' : '登记飞书来源'"
      width="min(480px,94vw)"
      append-to-body
    >
      <form class="edit" @submit.prevent="save">
        <label
          >来源名称<el-input
            v-model.trim="name"
            required
            maxlength="80"
            placeholder="例如：移动端体验反馈"
        /></label>
        <label
          >飞书链接<el-input
            v-model.trim="url"
            type="url"
            required
            :disabled="!!original"
            placeholder="粘贴文档、多维表格或知识库链接"
        /></label>
        <label
          >来源类型<select v-model="type" class="feedback-select">
            <option value="docx">云文档</option>
            <option value="base">多维表格</option>
          </select></label
        >
        <small v-if="type === 'base'">登记范围是整个多维表格，包括其中各个数据表。</small>
        <label v-if="type === 'base'"
          >同步方式<select v-model="sync" class="feedback-select">
            <option value="off">不自动同步（只手动导入）</option>
            <option value="in">自动接入新记录</option>
            <option value="both">自动接入并回写工单进度</option>
          </select></label
        >
        <small v-if="type === 'base'"
          >自动接入每 15 分钟扫描一次新记录；回写在工单办理后 30 秒内推送到多维表格。</small
        >
        <label class="enabled"><input v-model="enabled" type="checkbox" />允许员工从此来源导入</label>
        <p v-if="error" role="alert">{{ error }}</p>
        <footer>
          <el-button @click="open = false">取消</el-button>
          <el-button
            type="primary"
            native-type="submit"
            :loading="session.busy"
            :disabled="!name || !url"
            >保存来源</el-button
          >
        </footer>
      </form>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/plugin/request'
import { type FeishuSource, useFeedbackSession } from './session'
const session = useFeedbackSession()
const last = ref<{ at?: string; scanned?: number; created?: number; updated?: number; ok?: boolean; error?: string } | null>(null)
const running = ref(false)
function when(value?: string) {
  if (!value) return '—'
  const at = new Date(value)
  return at.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
async function loadStatus() {
  try {
    const data = (await request({ url: '/feedback/feishu-sync-status', method: 'get' })) as unknown as { last: typeof last.value }
    last.value = data.last || null
  } catch {
    last.value = null
  }
}
async function runSync() {
  running.value = true
  try {
    const data = (await request({ url: '/feedback/feishu-sync-now', method: 'post', data: {}, timeout: 120000 })) as unknown as {
      ok?: boolean
      scanned?: number
      created?: number
      updated?: number
      error?: string
    }
    if (data.error) ElMessage.error('同步失败：' + data.error)
    else ElMessage.success('扫描 ' + (data.scanned || 0) + ' 条，新增 ' + (data.created || 0) + '，更新 ' + (data.updated || 0))
    await loadStatus()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '同步失败')
  } finally {
    running.value = false
  }
}
onMounted(loadStatus)
const open = ref(false),
  original = ref<FeishuSource | null>(null)
const name = ref(''),
  url = ref(''),
  type = ref<FeishuSource['type']>('docx'),
  enabled = ref(true),
  sync = ref<NonNullable<FeishuSource['sync']>>('off'),
  error = ref('')
watch(url, (value) => {
  try {
    const path = new URL(value).pathname
    if (path.startsWith('/base/')) type.value = 'base'
    else if (path.startsWith('/docx/')) type.value = 'docx'
  } catch {
    /* The address is still being entered. */
  }
})
function syncLabel(item: FeishuSource) {
  if (item.type !== 'base') return '不参与同步'
  return item.sync === 'both' ? '接入并回写' : item.sync === 'in' ? '仅自动接入' : '不自动同步'
}
function edit(item?: FeishuSource) {
  original.value = item ? { ...item } : null
  name.value = item?.name || ''
  url.value = item?.url || ''
  type.value = item?.type || 'docx'
  enabled.value = item?.enabled ?? true
  sync.value = item?.sync || 'off'
  error.value = ''
  open.value = true
}
async function save() {
  const result = await session.perform(
    'feishuSource',
    {
      name: name.value,
      url: url.value,
      type: type.value,
      enabled: enabled.value,
      sync: type.value === 'base' ? sync.value : 'off',
      original: original.value
    },
    [],
    (reason) => {
      error.value = reason
    }
  )
  if (result) open.value = false
}
</script>
<style scoped>
.sources header,
.sources li,
footer,
.enabled {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sources header {
  justify-content: space-between;
  margin-bottom: 10px;
}
h2 {
  margin: 0;
  font-size: 16px;
}
p,
small {
  color: var(--el-text-color-secondary);
  margin: 3px 0;
  font-size: 12px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  padding: 8px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}
li div {
  flex: 1;
  display: grid;
  gap: 2px;
}
a {
  font-size: 12px;
  color: var(--el-color-primary);
}
.edit,
.edit label:not(.enabled) {
  display: grid;
  gap: 5px;
}
.edit {
  gap: 12px;
}
footer {
  justify-content: flex-end;
}
[role='alert'] {
  color: var(--el-color-danger);
}
</style>
