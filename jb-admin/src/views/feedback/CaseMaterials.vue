<template>
  <section :aria-labelledby="titleId" class="materials" ref="materials">
    <header class="materials-head">
      <div class="title-line">
        <el-icon aria-hidden="true"><Paperclip /></el-icon>
        <h2 :id="titleId">材料与附件</h2>
        <span class="count">{{ fileCount(ticket) }} 份附件</span>
      </div>
      <div class="material-actions">
        <el-input v-if="batches.length" v-model="query"
          :prefix-icon="Search" clearable size="small" aria-label="检索材料" placeholder="搜索材料" />
        <el-button v-if="!readOnly && ticket.awaitingInfo && canRespond" size="small" @click="$emit('respond')">提交补充材料</el-button>
        <el-button v-else-if="!readOnly && !ticket.awaitingInfo" size="small" @click="start">补充材料</el-button>
      </div>
    </header>
    <p v-if="!matches.length" class="empty-materials">{{ query ? '没有匹配的材料' : '暂无附件或材料说明' }}</p>
    <article v-for="batch in matches" :key="batch.id" :id="'batch-' + batch.id"
      class="batch" tabindex="-1" :class="{ focused: focusedBatch === batch.id }">
      <header class="batch-head">
        <strong>{{ batch.action }}</strong>
        <time>{{ batch.at }}</time>
      </header>
      <p class="byline">{{ tierNames[batch.tier] }} · {{ batch.stage }} · {{ batch.actor }}</p>
      <p v-if="batch.description" class="body">{{ batch.description }}</p>
      <ul v-for="group in fileGroups(batch.files)" :key="group.kind"
        class="files" :class="group.kind" :aria-label="group.kind === 'gallery' ? '图片附件' : '文件附件'">
        <li v-for="item in group.items" :key="item.key" :aria-label="item.file.name"
          :class="group.kind === 'gallery' ? 'picture' : 'document'">
          <ImageAttachment v-if="group.kind === 'gallery'" :file="item.file" />
          <span v-else class="file-icon" aria-hidden="true">
            <span v-if="item.extension && item.extension.length <= 5">{{ item.extension.slice(1).toUpperCase() }}</span>
            <el-icon v-else><Document /></el-icon>
          </span>
          <div class="file-caption">
            <span class="filename" :title="item.file.name">
              <span class="file-stem">{{ item.stem }}</span><span class="extension">{{ item.extension }}</span>
            </span>
            <small class="filesize">{{ fileSize(item.file.size) }}</small>
          </div>
          <div class="file-actions">
            <button v-if="group.kind === 'documents' && previewType(item.file)" type="button"
              aria-label="预览" :title="'预览 ' + item.file.name" @click="openPreview(item.file)">
              <el-icon aria-hidden="true"><View /></el-icon>
            </button>
            <button type="button" aria-label="下载" :title="'下载 ' + item.file.name" @click="download(item.file)">
              <el-icon aria-hidden="true"><Download /></el-icon>
            </button>
          </div>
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
    <el-dialog v-model="previewing" :title="preview?.name" class="attachment-preview file-preview"
      width="min(800px, 94vw)" align-center append-to-body destroy-on-close>
      <template v-if="preview"
        ><video
          v-if="kind === 'video'"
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
import { computed, nextTick, ref, shallowRef, useId, watch, onBeforeUnmount } from 'vue'
import { Document, Download, Paperclip, Search, View } from '@element-plus/icons-vue'
import { tierNames, type Ticket } from './prototype'
import { fileCount, fileSize, isImageAttachment } from './materials'
import ImageAttachment from './ImageAttachment.vue'
import { useFeedbackSession } from './session'
import { readMaterial } from './api'
import type { MaterialFile } from './materials'
import { ElMessage } from 'element-plus'
import FilePicker from './FilePicker.vue'
defineEmits<{ respond: [] }>()
const props = defineProps<{ ticket: Ticket; readOnly?: boolean }>()
const titleId = useId()
const session = useFeedbackSession()
const canRespond = computed(() => session.actionsFor(props.ticket).some(action => action.label === '登记补充结果'))
const materials = ref<HTMLElement>()
const focusedBatch = ref('')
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
function fileGroups(files: MaterialFile[]) {
  const items = files.map((file, index) => {
    const dot = file.name.lastIndexOf('.')
    const extension = dot > 0 && dot < file.name.length - 1 ? file.name.slice(dot) : ''
    return {
      file, key: 'id' in file ? file.id : index,
      stem: extension ? file.name.slice(0, dot) : file.name,
      extension, image: isImageAttachment(file)
    }
  })
  return [
    { kind: 'gallery', items: items.filter(item => item.image) },
    { kind: 'documents', items: items.filter(item => !item.image) }
  ].filter(group => group.items.length)
}
async function focusBatch(id: string) {
  query.value = ''
  focusedBatch.value = id
  await nextTick()
  const batch = materials.value?.querySelector<HTMLElement>('#' + CSS.escape('batch-' + id))
  batch?.scrollIntoView({ block: 'center' })
  batch?.focus({ preventScroll: true })
}
defineExpose({ focusBatch })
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
.materials { container-type: inline-size; min-width: 0; }
.materials-head, .title-line, .batch-head, .file-actions, .controls {
  display: flex; align-items: center; flex-wrap: wrap;
}
.materials-head { justify-content: space-between; gap: 6px; }
.title-line { gap: 7px; }
.title-line .el-icon { color: var(--el-color-primary); width: 26px; height: 26px; font-size: 15px; border-radius: 9px; background: var(--el-color-primary-light-9); }
.title-line h2 { margin: 0; font-size: var(--workspace-section); font-weight: 650; }
.count, .byline, .filesize, time, .empty-materials {
  color: var(--el-text-color-secondary); font-size: 12px;
}
.count { border-radius: 999px; background: var(--el-fill-color-light); padding: 2px 8px; }
.material-actions { display: flex; align-items: center; gap: 6px; }
.material-actions .el-input { width: clamp(94px, 18cqw, 132px); }
.material-actions :deep(.el-input__wrapper) { min-height: 27px; border-radius: var(--control-radius); background: var(--el-fill-color-lighter); }
.empty-materials { margin: 6px 0 0; }
.batch { border-top: 1px solid var(--el-border-color-lighter); margin-top: 8px; padding-top: 7px; scroll-margin-block: 30px; }
.batch.focused { outline: 1px solid var(--el-color-primary); outline-offset: 3px; border-radius: 3px; }
.batch-head { justify-content: space-between; gap: 3px 8px; }
.batch-head strong { font-size: 13px; font-weight: 600; }
time, .filesize { font-variant-numeric: tabular-nums; }
.byline { margin: 1px 0 0; overflow-wrap: anywhere; }
.body, pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.body { margin: 4px 0 0; color: var(--el-text-color-regular); }
.files {
  display: grid;
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
}
.gallery {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 156px), 1fr));
  gap: 8px;
}
.picture, .documents {
  min-width: 0;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
  overflow: hidden;
}
.picture {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  align-content: start;
  column-gap: 4px;
  padding: 4px;
}
.picture :deep(.image-attachment) { display: block; grid-column: 1 / -1; }
.picture :deep(.image-thumb) {
  display: grid;
  place-items: center;
  width: 100%;
  height: auto;
  aspect-ratio: 3 / 2;
  max-height: 155px;
  border: 0;
  border-radius: 8px;
  background: var(--el-fill-color-light);
}
.picture :deep(.image-thumb img) { min-height: 0; min-width: 0; }
.picture :deep(.image-thumb:focus-visible) { outline-offset: -3px; }
.file-caption { min-width: 0; }
.picture .file-caption { padding: 5px 0 2px 4px; }
.filename {
  display: flex;
  align-items: baseline;
  font-size: 12px;
  font-weight: 550;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}
.file-stem, .extension { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extension { flex: none; max-width: 45%; }
.filesize { display: block; font-size: 11px; line-height: 1.4; }
.file-actions { gap: 2px; flex-wrap: nowrap; }
.file-actions button {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font-size: 15px;
}
.file-actions button:hover, .file-actions button:focus-visible {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.document {
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
}
.document + .document { border-top: 1px solid var(--el-border-color-lighter); }
.file-icon {
  display: grid;
  place-items: center;
  min-width: 34px;
  height: 32px;
  padding-inline: 4px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 10px;
  font-weight: 650;
}
.gallery:has(> :only-child) { grid-template-columns: min(100%, 250px); }
@container (min-width: 560px) {
  .gallery:has(> :nth-child(2):last-child) { grid-template-columns: repeat(2, minmax(0, 240px)); }
}
@container (min-width: 250px) and (max-width: 390px) {
  .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .material-actions .el-input { width: 90px; }
}
@media (pointer: coarse) {
  .file-actions button { width: 36px; height: 36px; }
}
form label {
  display: grid;
  gap: 3px;
}
textarea {
  font: inherit;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  padding: 4px;
  resize: vertical;
}
.controls {
  justify-content: flex-end;
  margin-top: 6px;
}
video,
audio {
  display: block;
  max-width: 100%;
  max-height: 65vh;
  margin: auto auto 6px;
}
pre {
  max-height: 60vh;
  overflow: auto;
  background: var(--el-fill-color-light);
  padding: 7px;
}

.batch-head time { font-size: 11px; }
</style>
