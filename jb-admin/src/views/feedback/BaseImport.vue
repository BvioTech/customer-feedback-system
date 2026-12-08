<template>
  <el-button native-type="button" @click="open = true">从飞书多维表格导入</el-button>
  <el-dialog v-model="open" title="从飞书多维表格导入" width="min(850px, 95vw)" append-to-body :close-on-click-modal="!busy" :close-on-press-escape="!busy" :show-close="!busy">
    <div class="import-form" :aria-busy="busy">
      <label>多维表格链接<el-input v-model.trim="url" :disabled="busy" placeholder="粘贴飞书多维表格或数据表链接" /></label>
      <div class="toolbar">
        <el-button :loading="loading" :disabled="busy || !url" @click="read('')">读取飞书表格</el-button>
        <el-button text :disabled="busy" @click="pasteMode = !pasteMode">{{ pasteMode ? '收起复制导入' : '从表格复制导入' }}</el-button>
      </div>
      <label v-if="tables.length">选择数据表<select class="feedback-select" v-model="table" :disabled="busy" @change="read(table)"><option v-for="t in tables" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
      <template v-if="pasteMode">
        <label>粘贴带表头的记录<el-input v-model="pasted" type="textarea" :rows="4" :disabled="busy" placeholder="复制需求、Why、优先级、需求类型等列，第一行为列名。附件请从原表下载并补充。" /></label>
        <el-button :disabled="busy || !pasted || !url" @click="parsePaste">预览复制的记录</el-button>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
      <template v-if="rows.length">
        <div class="routing">
          <label>导入渠道<select v-model="destinationId" class="feedback-select" :disabled="busy" @change="destinationOwner = destination?.owner || ''"><option v-for="c in session.enabledChannels" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
          <label>导入后跟进人<select v-model="destinationOwner" class="feedback-select" :disabled="busy"><option v-for="name in destination?.members" :key="name">{{ name }}</option></select></label>
        </div>
        <div class="toolbar"><strong>选择要建单的记录</strong><span>{{ selected.length }} / {{ rows.length }} 条</span></div>
        <div class="records">
          <label v-for="r in rows" :key="r.id" class="record">
            <input type="checkbox" :value="r.id" v-model="selected" :disabled="busy || !r.title || !!existing(r) || !!saved[r.id]" />
            <span><strong>{{ r.title || '缺少需求标题' }}</strong><small>{{ [r.kind, r.priority, r.attachments.length ? r.attachments.length + ' 份附件' : '', r.description].filter(Boolean).join(' · ') }}</small></span>
            <b v-if="saved[r.id] || existing(r)">已导入 {{ saved[r.id] || existing(r) }}</b>
          </label>
        </div>
        <el-button v-if="cursor" :disabled="busy" @click="read(table, cursor)">加载更多记录</el-button>
      </template>
      <p v-else-if="readDone && !error">本表暂无记录。</p>
      <p v-if="message" role="status">{{ message }}</p>
    </div>
    <template #footer>
      <span class="destination">{{ destination?.name || '请选择来源渠道' }} · {{ destinationOwner || '请选择跟进人' }} · 一级初筛</span>
      <el-button :disabled="busy" @click="open = false">返回</el-button>
      <el-button type="primary" :loading="importing" :disabled="busy || !selected.length || !destination?.members.includes(destinationOwner)" @click="submit">导入所选记录</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { feedbackJson } from './api'
import { useFeedbackSession } from './session'
const props = defineProps<{ channelId: string; owner: string }>()
const session = useFeedbackSession()
interface Row { id: string; title: string; description: string; kind: string; priority: string; details: string[]; attachments: string[]; fingerprint?: string }
interface Table { id: string; name: string }
interface Page { tables?: Table[]; rows?: Row[]; table?: string; cursor: string }
const open = ref(false), url = ref(''), table = ref(''), tables = ref<Table[]>([]), rows = ref<Row[]>([])
const selected = ref<string[]>([]), saved = ref<Record<string,string>>({}), cursor = ref('')
const loading = ref(false), importing = ref(false), pasteMode = ref(false), pasted = ref(''), copied = ref(false)
const error = ref(''), message = ref(''), readDone = ref(false)
const busy = computed(() => loading.value || importing.value)
const destinationId = ref(''), destinationOwner = ref('')
const destination = computed(() => session.enabledChannels.find(c => c.id === destinationId.value))
watch(open, visible => {
  if (!visible) return
  destinationId.value = session.enabledChannels.find(c => c.id === 'feishu-base')?.id || props.channelId
  destinationOwner.value = destinationId.value === props.channelId ? props.owner : destination.value?.owner || ''
})
function clearRows() {
  rows.value = []; selected.value = []; cursor.value = ''; saved.value = {}; readDone.value = false
  error.value = ''; message.value = ''
}
watch(url, () => { clearRows(); tables.value = []; table.value = '' }, { flush: 'sync' })
function existing(r: Row) {
  const base = new URL(url.value).pathname.split('/')[2]
  return session.tickets.find(t => {
    const src = t.feishuSource
    return src && src.base === base && src.table === table.value &&
      (copied.value ? src.fingerprint === r.fingerprint : src.record === r.id)
  })?.id
}
async function request(t: string, token = '') {
  return feedbackJson<Page>('base-preview', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:url.value, table:t, cursor:token}) })
}
async function read(t: string, token = '') {
  if (busy.value) return
  if (!token) clearRows()
  loading.value = true; copied.value = false; error.value = ''
  try {
    let page = await request(t, token)
    if (page.tables) {
      tables.value = page.tables
      while (page.cursor) { page = await request('', page.cursor); tables.value.push(...(page.tables || [])) }
      table.value = tables.value[0]?.id || ''
      if (!table.value) { readDone.value = true; return }
      page = await request(table.value)
    }
    table.value = page.table || t
    rows.value.push(...(page.rows || [])); cursor.value = page.cursor; readDone.value = true
  } catch (e) { error.value = e instanceof Error ? e.message : '读取失败' }
  finally { loading.value = false }
}
async function parsePaste() {
  clearRows(); loading.value = true
  try {
    const link = new URL(url.value)
    table.value ||= link.searchParams.get('table') || ''
    if (!table.value) throw new Error('请从飞书打开目标数据表，复制地址栏中包含 table 的链接')
    const XLSX = await import('xlsx')
    const wb = XLSX.read(pasted.value, {type:'string', raw:true, FS:'\t'})
    const grid = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], {header:1, raw:false, defval:''})
    const headers = (grid.shift() || []).map(s => String(s).trim())
    const titleIndex = headers.findIndex(s => ['需求','反馈标题','标题'].includes(s))
    if (titleIndex < 0) throw new Error('第一行需要包含「需求」「反馈标题」或「标题」列')
    copied.value = true
    rows.value = await Promise.all(grid.filter(cells => cells.some(Boolean)).map(async (cells, i) => {
      const get = (name: string) => cells[headers.indexOf(name)] || ''
      const title = (cells[titleIndex] || '').trim()
      const description = (get('Why') || get('原始反馈') || get('问题描述')).trim()
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([title, description])))
      const fingerprint = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
      return { id: String(i), title, description, fingerprint, kind:get('需求类型'), priority:get('优先级'), attachments:[], details:headers.flatMap((h,j) => j !== titleIndex && !['Why','原始反馈','问题描述'].includes(h) && cells[j] ? [h + '：' + cells[j]] : []) }
    }))
    readDone.value = true
  } catch (e) { error.value = e instanceof Error ? e.message : '复制内容解析失败' }
  finally { loading.value = false }
}
async function submit() {
  if (busy.value) return
  importing.value = true; error.value = ''; message.value = ''
  let count = 0
  try {
    for (const id of [...selected.value]) {
      const row = rows.value.find(r => r.id === id)!
      if (existing(row)) { selected.value = selected.value.filter(v => v !== id); continue }
      const result = await session.perform(copied.value ? 'baseCopy' : 'baseRecord', {
        url:url.value, table:table.value, channelId:destinationId.value, contactOwner:destinationOwner.value,
        ...(copied.value ? {row} : {record:id})
      })
      if (!result?.id) { error.value = '该行未导入，请核对提示后重试。已完成的记录可在列表查看。'; break }
      saved.value[id] = result.id
      selected.value = selected.value.filter(v => v !== id)
      count++
    }
  } finally { importing.value = false; message.value = '本次已导入 ' + count + ' 条记录' }
}
</script>
<style scoped>
.import-form, .import-form > label, .record > span { display:grid; gap:4px }
.import-form { gap:8px }
.toolbar,.record { display:flex; align-items:center; gap:6px }
.routing { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px }
.routing label { display:grid; gap:3px }
.records { max-height:40vh; overflow:auto; border-block:1px solid var(--el-border-color) }
.record { padding:6px 3px; border-bottom:1px solid var(--el-border-color-lighter) }
.record span { min-width:0; flex:1 }
.record small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--el-text-color-secondary) }
.record b { color:var(--el-color-success); font-size:12px }
.destination { margin-right:12px; color:var(--el-text-color-secondary) }
[role=alert] { color:var(--el-color-danger) }
</style>
