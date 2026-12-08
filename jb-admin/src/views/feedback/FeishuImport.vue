<template>
  <el-button native-type="button" @click="open = true">从飞书导入</el-button>
  <el-dialog
    v-model="open"
    title="从飞书导入"
    width="min(760px,95vw)"
    append-to-body
    :close-on-click-modal="!busy"
    :close-on-press-escape="!busy"
    :show-close="!busy"
  >
    <div class="import-form" :aria-busy="busy">
      <label v-if="enabledSources.length"
        >已登记来源<select
          class="feedback-select"
          :value="enabledSources.some((s) => s.url === url) ? url : ''"
          :disabled="busy"
          @change="selectSource"
        >
          <option value="">粘贴链接或选择来源</option>
          <option v-for="s in enabledSources" :key="s.url" :value="s.url">
            {{ s.name }} · {{ s.type === 'base' ? '多维表格' : '云文档' }}
          </option>
        </select></label
      >
      <label
        >飞书来源链接
        <el-input
          v-model.trim="url"
          :disabled="busy"
          placeholder="粘贴新版文档、多维表格或知识库链接"
          @keyup.enter="read('')"
        />
      </label>
      <div class="toolbar">
        <el-button :loading="loading" :disabled="busy || !url" @click="read('')">预览来源</el-button>
        <el-button v-if="isBaseLink" text :disabled="busy" @click="pasteMode = !pasteMode">{{
          pasteMode ? '收起复制导入' : '从表格复制导入'
        }}</el-button>
      </div>
      <template v-if="pasteMode && isBaseLink">
        <label
          >粘贴带表头的记录<el-input
            v-model="pasted"
            type="textarea"
            :rows="4"
            :disabled="busy"
            placeholder="复制标题、问题描述等列，第一行为列名。复制模式下请在建单后补充附件。"
        /></label>
        <el-button :disabled="busy || !pasted" @click="parsePaste">预览复制的记录</el-button>
      </template>
      <label v-if="tables.length"
        >数据表<select class="feedback-select" v-model="table" :disabled="busy" @change="changeTable">
          <option v-for="t in tables" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select></label
      >
      <details v-if="columns.length && !copied" class="field-map">
        <summary>字段对应关系</summary>
        <div class="routing">
          <label v-for="field in mapFields" :key="field.key"
            >{{ field.label }}
            <select
              class="feedback-select"
              v-model="mapping[field.key]"
              :disabled="busy"
              @change="read(table)"
            >
              <option value="">按常用列名识别</option>
              <option v-for="col in columns" :key="col" :value="col">{{ col }}</option>
            </select>
          </label>
        </div>
      </details>
      <p v-if="error" role="alert">{{ error }}</p>
      <section v-if="doc" class="document">
        <div class="toolbar">
          <strong>{{ doc.title }}</strong
          ><span>文档 · V{{ doc.revision }}</span>
        </div>
        <div class="body-text">{{ doc.description || '正文为空' }}</div>
        <div v-if="doc.attachments.length" class="files">
          <b>随单附件 · {{ doc.attachments.length }}</b
          ><span v-for="(file, i) in doc.attachments" :key="i">{{ file }}</span>
        </div>
        <p v-for="warning in doc.warnings" :key="warning">{{ warning }}</p>
        <TicketLink v-if="documentTicket" :id="documentTicket"
          >已导入 {{ documentTicket }} · 查看工单</TicketLink
        >
      </section>
      <template v-if="rows.length">
        <div class="toolbar">
          <strong>选择要建单的记录</strong
          ><span>已选 {{ selected.length }} / {{ rows.length }} 条</span>
        </div>
        <div class="records">
          <div v-for="r in rows" :key="r.id" class="record">
            <label
              ><input
                type="checkbox"
                :value="r.id"
                v-model="selected"
                :disabled="busy || !r.title || !!ticketFor(r)"
              />
              <strong>{{ r.title || '缺少标题，请设置标题列' }}</strong></label
            >
            <small>{{
              [r.kind, r.priority, r.attachments.length ? r.attachments.length + ' 份附件' : '']
                .filter(Boolean)
                .join(' · ')
            }}</small>
            <details v-if="r.description || r.details.length || r.attachments.length">
              <summary>内容与材料</summary>
              <div class="body-text">
                {{ [r.description, ...r.details, ...r.attachments].filter(Boolean).join('\n') }}
              </div>
            </details>
            <TicketLink v-if="ticketFor(r)" :id="ticketFor(r)!">已导入 {{ ticketFor(r) }}</TicketLink>
            <p v-if="rowErrors[r.id]" role="alert">{{ rowErrors[r.id] }}</p>
          </div>
        </div>
        <el-button v-if="cursor" :disabled="busy" @click="read(table, cursor)">加载更多记录</el-button>
      </template>
      <p v-else-if="readDone && !doc && !error">本表暂无记录。</p>
      <div v-if="rows.length || doc" class="routing">
        <label
          >导入渠道<select
            v-model="destinationId"
            class="feedback-select"
            :disabled="busy"
            @change="destinationOwner = destination?.owner || ''"
          >
            <option v-for="c in session.enabledChannels" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select></label
        >
        <label
          >导入后跟进人<select v-model="destinationOwner" class="feedback-select" :disabled="busy">
            <option v-for="name in destination?.members" :key="name">{{ name }}</option>
          </select></label
        >
      </div>
      <p v-if="message" role="status">{{ message }}</p>
    </div>
    <template #footer>
      <span v-if="doc || rows.length" class="destination">建单后进入一级初筛</span>
      <el-button :disabled="busy" @click="open = false">返回</el-button>
      <el-button type="primary" :loading="importing" :disabled="busy || !canSubmit" @click="submit">{{
        doc ? '导入为工单' : '导入所选记录'
      }}</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { feedbackJson } from './api'
import { useFeedbackSession } from './session'
import TicketLink from './TicketLink.vue'
const props = defineProps<{ channelId: string; owner: string }>()
const session = useFeedbackSession()
interface Row {
  id: string
  title: string
  description: string
  kind: string
  priority: string
  details: string[]
  attachments: string[]
  fingerprint?: string
  snapshot?: string
}
interface Doc {
  document: string
  revision: number
  title: string
  description: string
  attachments: string[]
  warnings: string[]
}
interface Table {
  id: string
  name: string
}
interface Page {
  type: 'docx' | 'base'
  document?: Doc
  base?: string
  tables?: Table[]
  rows?: Row[]
  columns?: string[]
  table?: string
  cursor?: string
}
const open = ref(false),
  url = ref(''),
  base = ref(''),
  doc = ref<Doc>(),
  table = ref(''),
  tables = ref<Table[]>([]),
  rows = ref<Row[]>([])
const columns = ref<string[]>([]),
  mapping = ref({ title: '', description: '' })
const mapFields = [
  { key: 'title', label: '工单标题列' },
  { key: 'description', label: '问题描述列' }
] as const
const selected = ref<string[]>([]),
  saved = ref<Record<string, string>>({}),
  cursor = ref('')
const loading = ref(false),
  importing = ref(false),
  pasteMode = ref(false),
  pasted = ref(''),
  copied = ref(false)
const error = ref(''),
  rowErrors = ref<Record<string, string>>({}),
  message = ref(''),
  readDone = ref(false)
const busy = computed(() => loading.value || importing.value)
const destinationId = ref(''),
  destinationOwner = ref('')
const destination = computed(() => session.enabledChannels.find((c) => c.id === destinationId.value))
const documentTicket = computed(
  () =>
    doc.value &&
    (saved.value[doc.value.document] ||
      session.tickets.find(
        (t) => t.feishuSource?.kind === 'docx' && t.feishuSource.document === doc.value?.document
      )?.id)
)
const canSubmit = computed(
  () =>
    destination.value?.members.includes(destinationOwner.value) &&
    (doc.value ? !documentTicket.value : selected.value.length > 0)
)
const enabledSources = computed(() => session.feishuSources.filter((s) => s.enabled))
function selectSource(event: Event) {
  url.value = (event.target as HTMLSelectElement).value
  if (url.value) void read('')
}
const isBaseLink = computed(() => {
  try {
    return new URL(url.value).pathname.startsWith('/base/')
  } catch {
    return false
  }
})
watch(open, (visible) => {
  if (!visible) return
  destinationId.value =
    session.enabledChannels.find((c) => c.id === 'feishu-base')?.id || props.channelId
  destinationOwner.value =
    destinationId.value === props.channelId ? props.owner : destination.value?.owner || ''
})
function clearRows() {
  rows.value = []
  doc.value = undefined
  selected.value = []
  cursor.value = ''
  saved.value = {}
  readDone.value = false
  error.value = ''
  rowErrors.value = {}
  message.value = ''
}
watch(
  url,
  () => {
    clearRows()
    tables.value = []
    base.value = ''
    table.value = ''
    columns.value = []
    mapping.value = { title: '', description: '' }
    copied.value = false
    pasteMode.value = false
    pasted.value = ''
  },
  { flush: 'sync' }
)
function ticketFor(row: Row) {
  return (
    saved.value[row.id] ||
    session.tickets.find((t) => {
      const src = t.feishuSource
      return (
        src &&
        src.kind !== 'docx' &&
        src.base === base.value &&
        src.table === table.value &&
        (copied.value || !src.record ? src.fingerprint === row.fingerprint : src.record === row.id)
      )
    })?.id
  )
}
function request(t: string, token = '') {
  return feedbackJson<Page>('feishu-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: url.value, table: t, cursor: token, mapping: mapping.value })
  })
}
function changeTable() {
  mapping.value = { title: '', description: '' }
  columns.value = []
  void read(table.value)
}
async function read(t: string, token = '') {
  if (busy.value || !url.value) return
  if (!token) clearRows()
  loading.value = true
  copied.value = false
  pasteMode.value = false
  error.value = ''
  try {
    let page = await request(t, token)
    if (page.document) {
      if (destinationId.value === 'feishu-base') {
        destinationId.value =
          session.enabledChannels.find((c) => c.id === 'feishu-doc')?.id || props.channelId
        destinationOwner.value =
          destinationId.value === props.channelId ? props.owner : destination.value?.owner || ''
      }
      doc.value = page.document
      return
    }
    if (page.tables) {
      tables.value = page.tables
      const visited = new Set<string>()
      while (page.cursor) {
        if (visited.has(page.cursor)) throw new Error('飞书分页异常，请重新读取')
        visited.add(page.cursor)
        page = await request('', page.cursor)
        tables.value.push(...(page.tables || []))
      }
      table.value = tables.value[0]?.id || ''
      if (!table.value) {
        readDone.value = true
        return
      }
      page = await request(table.value)
    }
    base.value = page.base || ''
    table.value = page.table || t
    const known = new Set(rows.value.map((r) => r.id))
    rows.value.push(...(page.rows || []).filter((r) => !known.has(r.id)))
    columns.value = [...new Set([...columns.value, ...(page.columns || [])])]
    cursor.value = page.cursor || ''
    readDone.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : '读取失败'
  } finally {
    loading.value = false
  }
}
async function parsePaste() {
  clearRows()
  loading.value = true
  try {
    const link = new URL(url.value)
    base.value = link.pathname.split('/')[2]
    table.value ||= link.searchParams.get('table') || ''
    if (!table.value) throw new Error('请从飞书打开目标数据表，复制地址栏中包含 table 的链接')
    const XLSX = await import('xlsx')
    const wb = XLSX.read(pasted.value, { type: 'string', raw: true, FS: '\t' })
    const grid = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], {
      header: 1,
      raw: false,
      defval: ''
    })
    const headers = (grid.shift() || []).map((s) => String(s).trim())
    const titleIndex = headers.findIndex((s) => ['需求', '反馈标题', '标题'].includes(s))
    if (titleIndex < 0) throw new Error('第一行需要包含「需求」「反馈标题」或「标题」列')
    copied.value = true
    rows.value = await Promise.all(
      grid
        .filter((cells) => cells.some(Boolean))
        .map(async (cells, i) => {
          const get = (name: string) => cells[headers.indexOf(name)] || ''
          const title = (cells[titleIndex] || '').trim()
          const description = (get('Why') || get('原始反馈') || get('问题描述')).trim()
          const hash = await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(JSON.stringify([title, description]))
          )
          const fingerprint = Array.from(new Uint8Array(hash), (n) =>
            n.toString(16).padStart(2, '0')
          ).join('')
          return {
            id: String(i),
            title,
            description,
            fingerprint,
            kind: get('需求类型'),
            priority: get('优先级'),
            attachments: [],
            details: headers.flatMap((h, j) =>
              j !== titleIndex && !['Why', '原始反馈', '问题描述'].includes(h) && cells[j]
                ? [h + '：' + cells[j]]
                : []
            )
          }
        })
    )
    readDone.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : '复制内容解析失败'
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (busy.value || !canSubmit.value) return
  importing.value = true
  error.value = ''
  message.value = ''
  const routing = {
    url: url.value,
    channelId: destinationId.value,
    contactOwner: destinationOwner.value
  }
  try {
    if (doc.value) {
      const result = await session.perform(
        'feishuDocument',
        { ...routing, document: doc.value.document, revision: doc.value.revision },
        [],
        (reason) => {
          error.value = reason
        }
      )
      if (result?.id) saved.value[doc.value.document] = result.id
      return
    }
    let count = 0
    for (const id of [...selected.value]) {
      const row = rows.value.find((r) => r.id === id)!
      delete rowErrors.value[id]
      if (!ticketFor(row)) {
        const result = await session.perform(
          copied.value ? 'baseCopy' : 'baseRecord',
          {
            ...routing,
            table: table.value,
            ...(copied.value ? { row } : { record: id, snapshot: row.snapshot, mapping: mapping.value })
          },
          [],
          (reason) => {
            rowErrors.value[id] = reason
          }
        )
        if (!result?.id) continue
        saved.value[id] = result.id
        count++
      }
      selected.value = selected.value.filter((v) => v !== id)
    }
    message.value =
      '本次已导入 ' +
      count +
      ' 条记录' +
      (selected.value.length ? '，另有 ' + selected.value.length + ' 条待核对' : '')
  } finally {
    importing.value = false
  }
}
</script>
<style scoped>
.import-form,
.import-form > label,
.routing label,
.document,
.records {
  display: grid;
  gap: 5px;
}
.import-form {
  gap: 10px;
  font-size: 13px;
}
.toolbar,
.files {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.toolbar span,
small,
.destination {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.routing {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.record,
.document,
.field-map {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 9px;
  padding: 8px 10px;
}
.record label {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}
.record > small,
.record > a {
  margin-inline-start: 8px;
}
.records,
.body-text {
  overflow: auto;
  max-height: 35vh;
}
.body-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--el-text-color-regular);
  line-height: 1.45;
}
summary {
  cursor: pointer;
  color: var(--el-text-color-regular);
  font-size: 12px;
}
details[open] > summary {
  margin-bottom: 6px;
}
.files span {
  border-radius: 6px;
  background: var(--el-fill-color-light);
  padding: 2px 6px;
}
.destination {
  margin-inline-end: 10px;
}
p {
  margin: 0;
}
[role='alert'] {
  color: var(--el-color-danger);
}
</style>
