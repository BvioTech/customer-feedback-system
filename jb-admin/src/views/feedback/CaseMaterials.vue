<template>
  <section aria-label="反馈正文与附件" class="materials">
    <header>
      <h3>反馈正文</h3>
      <small>{{ ticket.source }} · {{ ticket.id }}</small>
    </header>
    <p v-if="ticket.quote" class="body">{{ ticket.quote }}</p>
    <p v-else class="muted">原始反馈见下方收件附件。</p>
    <div v-for="field in fields" :key="field.key" class="field">
      <strong>{{ field.label }}</strong>
      <p>{{ ticket.context?.[field.key] }}</p>
    </div>
    <header>
      <h3>
        材料记录 <small>{{ batches.length }} 次提交 · {{ fileCount(ticket) }} 份附件</small>
      </h3>
      <el-button v-if="ticket.awaitingInfo" size="small" @click="$emit('respond')"
        >登记补充结果</el-button
      >
      <el-button v-else size="small" @click="start">补充材料</el-button>
    </header>
    <el-input
      v-if="batches.length"
      v-model="query"
      clearable
      aria-label="检索材料"
      placeholder="搜索文件名、说明或提交人"
    />
    <p v-if="!matches.length" class="muted">
      {{ query ? '没有匹配的材料' : '暂无补充说明或附件' }}
    </p>
    <article
      v-for="batch in matches"
      :key="batch.id"
      :id="'batch-' + batch.id"
      :class="{ focused: focusId === batch.id }"
    >
      <header>
        <strong>{{ batch.action }}</strong
        ><time>{{ batch.at }}</time>
      </header>
      <small>{{ tierNames[batch.tier] }} · {{ batch.stage }} · {{ batch.actor }}</small>
      <p v-if="batch.description" class="body">{{ batch.description }}</p>
      <ul>
        <li v-for="(file, i) in batch.files" :key="i">
          <div>
            <b>{{ file.name }}</b
            ><small>{{ fileSize(file.size) }}</small>
          </div>
          <button v-if="previewType(file)" type="button" @click="openPreview(file)">预览</button>
          <button type="button" @click="download(file)">下载</button>
        </li>
      </ul>
    </article>
    <el-dialog v-model="adding" title="补充反馈材料" width="min(610px,94vw)" destroy-on-close>
      <form @submit.prevent="save">
        <label
          >补充说明<textarea
            v-model.trim="description"
            rows="5"
            placeholder="可记录新发现、复现步骤或说明附件之间的关系"
          ></textarea>
        </label>
        <FilePicker v-model="files" />
        <div class="controls">
          <el-button @click="adding = false">取消</el-button
          ><el-button type="primary" native-type="submit" :disabled="!description && !files.length"
            >保存材料</el-button
          >
        </div>
      </form>
    </el-dialog>
    <el-dialog v-model="previewing" :title="preview?.name" width="min(800px,94vw)" destroy-on-close>
      <template v-if="preview"
        ><img v-if="kind === 'image'" :src="url" :alt="preview.name" /><video
          v-else-if="kind === 'video'"
          :src="url"
          controls
        ></video
        ><audio v-else-if="kind === 'audio'" :src="url" controls></audio
        ><template v-else
          ><p v-if="preview.size > textLimit">仅预览前 128 KB，可下载完整文件。</p>
          <pre>{{ content }}</pre></template
        ><el-button @click="download(preview)">下载原文件</el-button></template
      >
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch, onBeforeUnmount } from 'vue'
import { isFeature, tierNames, type Ticket } from './prototype'
import { fileCount, fileSize, type FeedbackContext } from './materials'
import { useFeedbackSession } from './session'
import { readMaterial } from './api'
import type { MaterialFile } from './materials'
import { ElMessage } from 'element-plus'
import FilePicker from './FilePicker.vue'
defineEmits<{ respond: [] }>()
const props = defineProps<{ ticket: Ticket; focusId?: string }>()
const session = useFeedbackSession()
const fieldLabels = computed<{ key: keyof FeedbackContext; label: string }[]>(() => [
  { key: 'environment', label: isFeature(props.ticket.product) ? '使用场景与现有做法' : '发生环境与复现经过' },
  { key: 'impact', label: '实际影响' },
  { key: 'expectation', label: '期望结果' }
])
const fields = computed(() => fieldLabels.value.filter((f) => props.ticket.context?.[f.key]))
const batches = computed(() => (props.ticket.materials || []).slice().reverse())
const query = ref(''),
  adding = ref(false),
  description = ref(''),
  files = shallowRef<File[]>([])
const matches = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term) return batches.value
  return batches.value.flatMap((b) => {
    if ([b.description, b.actor, b.action].join(' ').toLowerCase().includes(term)) return [b]
    const files = b.files.filter((f) => f.name.toLowerCase().includes(term))
    return files.length ? [{ ...b, files }] : []
  })
})
watch(
  () => props.focusId,
  async (id) => {
    if (id) {
      query.value = ''
      await nextTick()
      document.getElementById('batch-' + id)?.scrollIntoView({ block: 'center' })
    }
  },
  { immediate: true }
)
function start() {
  files.value = []
  description.value = ''
  adding.value = true
}
async function save() {
  if (
    !(await session.perform(
      'materials',
      { id: props.ticket.id, note: description.value },
      files.value
    ))
  )
    return
  query.value = ''
  adding.value = false
  files.value = []
  description.value = ''
}
function previewType(f: MaterialFile) {
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'].includes(f.type))
    return 'image'
  if (f.type.startsWith('audio/')) return 'audio'
  if (f.type.startsWith('video/')) return 'video'
  if (f.type.startsWith('text/') || /\.(txt|csv|log|json|md)$/i.test(f.name)) return 'text'
  return ''
}
const previewing = ref(false),
  preview = shallowRef<File>(),
  url = ref(''),
  content = ref(''),
  textLimit = 128 * 1024
const kind = computed(() => (preview.value ? previewType(preview.value) : ''))
function clear() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
  preview.value = undefined
  content.value = ''
}
async function openPreview(source: MaterialFile) {
  let file: File
  try {
    file = await readMaterial(source)
  } catch {
    ElMessage.error('附件读取失败')
    return
  }
  clear()
  preview.value = file
  previewing.value = true
  if (kind.value !== 'text') {
    url.value = URL.createObjectURL(file)
    return
  }
  try {
    const result = await file.slice(0, textLimit).text()
    if (preview.value === file) content.value = result
  } catch {
    if (preview.value === file) content.value = '无法读取预览，请下载原文件。'
  }
}
watch(previewing, (open) => {
  if (!open) clear()
})
onBeforeUnmount(clear)
async function download(source: MaterialFile) {
  let file: File
  try {
    file = await readMaterial(source)
  } catch {
    ElMessage.error('附件下载失败')
    return
  }
  const href = URL.createObjectURL(file),
    a = document.createElement('a')
  a.href = href
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}
</script>
<style scoped>
.materials {
  min-width: 0;
}
.materials header,
.controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.materials h3 {
  font-size: 16px;
  margin: 14px 0 8px;
}
.materials small,
time,
.muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.body,
.field p,
pre {
  white-space: pre-wrap;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.body,
.field p {
  margin: 5px 0 12px;
}
.field strong {
  font-size: 13px;
}
.materials article {
  margin: 12px 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 12px;
}
.materials article.focused {
  border-color: var(--el-color-primary);
}
article header {
  margin-bottom: 5px;
}
.materials ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.materials li {
  display: flex;
  align-items: center;
  gap: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 8px 0;
}
.materials li div {
  flex: 1;
  min-width: 0;
}
.materials li b {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.materials li small {
  margin-left: 8px;
}
.materials li button {
  border: 0;
  background: none;
  color: var(--el-color-primary);
  cursor: pointer;
}
form label {
  display: grid;
  gap: 6px;
}
textarea {
  font: inherit;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  padding: 8px;
  resize: vertical;
}
.controls {
  justify-content: flex-end;
  margin-top: 12px;
}
img,
video,
audio {
  display: block;
  max-width: 100%;
  max-height: 65vh;
  margin: auto auto 12px;
}
pre {
  max-height: 60vh;
  overflow: auto;
  background: var(--el-fill-color-light);
  padding: 12px;
}
</style>
