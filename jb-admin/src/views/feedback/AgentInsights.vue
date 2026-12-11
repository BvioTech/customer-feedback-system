<template>
  <section class="agent-page" aria-label="数据分析">
    <aside class="agent-rail">
      <button class="new-chat" :disabled="streaming" @click="newSession">
        <el-icon><Plus /></el-icon>新对话
      </button>
      <div class="rail-list better_scroll">
        <div v-if="!sessions.length" class="rail-empty">还没有对话</div>
        <button
          v-for="item in sessions"
          :key="item.id"
          class="rail-item"
          :class="{ on: item.id === currentId }"
          :disabled="streaming"
          @click="openSession(item.id)"
        >
          <span class="rail-title">{{ item.title }}</span>
          <span class="rail-meta">{{ shortTime(item.updatedAt) }}</span>
          <el-icon class="rail-del" @click.stop="dropSession(item.id)"><Delete /></el-icon>
        </button>
      </div>
    </aside>

    <div class="agent-main">
      <header class="agent-head">
        <div>
          <h1>数据分析</h1>
          <p>直接问数据，回答里会带工单编号。只读，不会修改任何工单。</p>
        </div>
      </header>

      <div class="agent-thread better_scroll">
        <div v-if="!messages.length" class="agent-empty">
          <p>可以这样问：</p>
          <div class="prompts">
            <button v-for="item in prompts" :key="item" :disabled="streaming" @click="ask(item)">{{ item }}</button>
          </div>
        </div>
        <div v-for="(item, index) in messages" :key="index" class="bubble" :class="item.role">
          <div class="who">{{ item.role === 'user' ? '我' : '分析助手' }}</div>
          <p class="text" v-html="render(item.text || (streaming && item.role === 'assistant' ? '正在查询数据…' : ''))"></p>
          <span v-if="streaming && index === messages.length - 1 && item.role === 'assistant'" class="caret" />
        </div>
        <div v-if="streaming && (!messages.length || messages[messages.length - 1].role === 'user')" class="bubble assistant">
          <div class="who">分析助手</div>
          <p class="text thinking">正在查询数据…</p>
        </div>
        <p v-if="error" class="error">{{ error }}</p>
      </div>

      <footer class="agent-input">
        <el-input
          v-model="draft"
          type="textarea"
          :rows="2"
          resize="none"
          :disabled="streaming"
          placeholder="例如：这周新增了多少单，哪些超期最久？（Ctrl+Enter 发送）"
          @keydown.enter.ctrl.prevent="send"
        />
        <el-button type="primary" :loading="streaming" :disabled="!draft.trim()" @click="send">发送</el-button>
      </footer>
    </div>
  </section>
</template>
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Delete, Plus } from '@element-plus/icons-vue'
import util from '@/libs/util'

interface Message {
  role: 'user' | 'assistant'
  text: string
}
interface Session {
  id: string
  title: string
  updatedAt: string
  count?: number
}

const prompts = [
  '现在整体情况怎么样？',
  '哪些工单超期最久？',
  '哪个产品版本的问题最集中？',
  '有没有卡在待评估太久的单？'
]
const sessions = ref<Session[]>([])
const currentId = ref('')
const messages = ref<Message[]>([])
const draft = ref('')
const streaming = ref(false)
const error = ref('')

const api = import.meta.env.VITE_APP_BASE_API
function authHeaders() {
  const token = util.cookies.get('token')
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: 'Bearer ' + token } : {})
  }
}

function render(text: string) {
  const inline = (value: string) =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
  const lines = String(text || '').split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = []
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim())
        if (!cells.every((cell) => /^:?-{2,}:?$/.test(cell))) rows.push(cells)
        i += 1
      }
      if (rows.length) {
        const head = rows[0]
        const body = rows.slice(1)
        out.push(
          '<table><thead><tr>' +
            head.map((cell) => '<th>' + inline(cell) + '</th>').join('') +
            '</tr></thead><tbody>' +
            body.map((row) => '<tr>' + row.map((cell) => '<td>' + inline(cell) + '</td>').join('') + '</tr>').join('') +
            '</tbody></table>'
        )
      }
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(inline(lines[i].replace(/^\s*[-*]\s+/, '')))
        i += 1
      }
      out.push('<ul>' + items.map((item) => '<li>' + item + '</li>').join('') + '</ul>')
      continue
    }
    if (/^#{1,4}\s+/.test(line)) {
      out.push('<h4>' + inline(line.replace(/^#{1,4}\s+/, '')) + '</h4>')
      i += 1
      continue
    }
    if (!line.trim()) {
      i += 1
      continue
    }
    out.push('<p>' + inline(line) + '</p>')
    i += 1
  }
  return out.join('')
}
function shortTime(value: string) {
  if (!value) return ''
  const at = new Date(value)
  const now = new Date()
  const sameDay = at.toDateString() === now.toDateString()
  return sameDay
    ? at.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : at.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

async function loadSessions() {
  try {
    const res = await fetch(api + '/feedback/agent/sessions', { headers: authHeaders() })
    const json = await res.json()
    sessions.value = Array.isArray(json.data) ? json.data : []
  } catch {
    sessions.value = []
  }
}

async function openSession(id: string) {
  if (streaming.value || id === currentId.value) return
  currentId.value = id
  messages.value = []
  error.value = ''
  try {
    const res = await fetch(api + '/feedback/agent/sessions/' + id, { headers: authHeaders() })
    const json = await res.json()
    messages.value = (json.data?.messages || []).map((m: Message) => ({ role: m.role, text: m.text }))
  } catch {
    error.value = '读取会话失败'
  }
}

async function newSession() {
  if (streaming.value) return
  currentId.value = ''
  messages.value = []
  error.value = ''
}

async function dropSession(id: string) {
  if (streaming.value) return
  try {
    await fetch(api + '/feedback/agent/sessions/' + id, { method: 'DELETE', headers: authHeaders() })
    sessions.value = sessions.value.filter((item) => item.id !== id)
    if (currentId.value === id) newSession()
  } catch {
    ElMessage.error('删除失败')
  }
}

async function ensureSession(title: string) {
  if (currentId.value) return currentId.value
  const res = await fetch(api + '/feedback/agent/sessions', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ title: title.slice(0, 24) })
  })
  const json = await res.json()
  const id = json.data?.id
  if (!id) throw new Error('创建会话失败')
  currentId.value = id
  void loadSessions()
  return id
}

function patchLast(text: string) {
  const list = messages.value
  const last = list[list.length - 1]
  if (!last) return
  list[list.length - 1] = { ...last, text }
  messages.value = [...list]
}

async function ask(question: string) {
  const text = String(question || '').trim()
  if (!text || streaming.value) return
  streaming.value = true
  error.value = ''
  let answer = ''
  try {
    const id = await ensureSession(text)
    messages.value = [...messages.value, { role: 'user', text }, { role: 'assistant', text: '' }]
    draft.value = ''
    const res = await fetch(api + '/feedback/agent/sessions/' + id + '/messages', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ question: text })
    })
    if (!res.ok || !res.body) throw new Error('请求失败（' + res.status + '）')
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let index = buffer.indexOf('\n')
      while (index >= 0) {
        const line = buffer.slice(0, index).trim()
        buffer = buffer.slice(index + 1)
        if (line) {
          let event: { type?: string; text?: string; message?: string } = {}
          try {
            event = JSON.parse(line)
          } catch {
            event = {}
          }
          if (event.type === 'delta' && event.text) {
            answer += event.text
            patchLast(answer)
          } else if (event.type === 'reset') {
            answer = ''
            patchLast('')
          } else if (event.type === 'done') {
            answer = event.text || answer
            patchLast(answer)
          } else if (event.type === 'error') {
            throw new Error(event.message || '分析失败')
          }
        }
        index = buffer.indexOf('\n')
      }
    }
    if (!answer) patchLast('（没有返回内容）')
    void loadSessions()
  } catch (e) {
    patchLast(answer)
    error.value = e instanceof Error ? e.message : '分析失败，请重试'
  } finally {
    streaming.value = false
  }
}

function send() {
  void ask(draft.value)
}

onMounted(async () => {
  await loadSessions()
  const first = sessions.value[0]
  if (first) await openSession(first.id)
})
</script>
<style scoped>
.agent-page {
  height: 100%;
  box-sizing: border-box;
  padding: var(--page-gutter);
  display: grid;
  grid-template-columns: 208px minmax(0, 1fr);
  gap: 12px;
  min-height: 0;
  background: var(--el-bg-color-page);
  overflow: hidden;
}
.agent-rail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  padding: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
}
.new-chat {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-blank);
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
}
.new-chat:hover:not(:disabled) {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.rail-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  gap: 4px;
  align-content: start;
}
.rail-empty {
  padding: 12px 6px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.rail-item {
  position: relative;
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: none;
  text-align: left;
  cursor: pointer;
}
.rail-item:hover {
  background: var(--el-fill-color-light);
}
.rail-item.on {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-7);
}
.rail-title {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rail-meta {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}
.rail-del {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  opacity: 0;
  color: var(--el-text-color-secondary);
  transition: opacity 0.15s ease;
}
.rail-item:hover .rail-del {
  opacity: 1;
}
.agent-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}
.agent-head h1 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
}
.agent-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.agent-thread {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  gap: 14px;
  align-content: start;
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
}
.agent-empty {
  padding: 16px;
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
}
.agent-empty p {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.prompts button {
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.prompts button:hover:not(:disabled) {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.prompts button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.bubble {
  max-width: 100%;
  padding: 2px 0;
  border-radius: 12px;
  background: none;
}
.bubble.assistant {
  padding: 10px 14px;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-extra-light);
}
.bubble.user {
  max-width: min(620px, 82%);
  margin-left: auto;
  padding: 9px 14px;
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-8);
}
.who {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}
.text {
  margin: 0;
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.text :deep(p) {
  margin: 0 0 6px;
}
.text :deep(p:last-child) {
  margin-bottom: 0;
}
.text :deep(h4) {
  margin: 10px 0 5px;
  font-size: 13px;
  font-weight: 600;
}
.text :deep(ul) {
  margin: 0 0 6px;
  padding-left: 18px;
}
.text :deep(li) {
  margin: 2px 0;
}
.text :deep(code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--el-fill-color);
  font-size: 12px;
}
.text :deep(table) {
  width: 100%;
  margin: 6px 0 8px;
  border-collapse: collapse;
  font-size: 12.5px;
}
.text :deep(th),
.text :deep(td) {
  padding: 5px 9px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  text-align: left;
  vertical-align: top;
}
.text :deep(th) {
  background: var(--el-fill-color-light);
  font-weight: 600;
  white-space: nowrap;
}
.thinking {
  color: var(--el-text-color-secondary);
}
.caret {
  display: inline-block;
  width: 7px;
  height: 14px;
  margin-left: 2px;
  background: var(--el-color-primary);
  vertical-align: -2px;
  animation: blink 1s steps(2, start) infinite;
}
@keyframes blink {
  to {
    visibility: hidden;
  }
}
.agent-input {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  padding: 12px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
}
.agent-input :deep(.el-textarea__inner) {
  font-size: 13px;
  box-shadow: none;
}
.error {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
}
@media (max-width: 900px) {
  .agent-page {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }
  .agent-rail {
    flex-direction: row;
    align-items: center;
    overflow-x: auto;
  }
  .rail-list {
    display: flex;
    gap: 6px;
    overflow-x: auto;
  }
  .rail-item {
    min-width: 140px;
  }
}
</style>
