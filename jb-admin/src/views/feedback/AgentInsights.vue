<template>
  <section class="agent-page" aria-label="数据分析">
    <header class="agent-head">
      <div>
        <h1>数据分析</h1>
        <p>直接问数据，回答里会带工单编号，可点开核对。只读，不会修改任何工单。</p>
      </div>
      <el-button v-if="messages.length" text @click="reset">清空对话</el-button>
    </header>

    <div class="agent-thread better_scroll">
      <div v-if="!messages.length" class="agent-empty">
        <p>可以这样问：</p>
        <div class="prompts">
          <button v-for="item in prompts" :key="item" @click="ask(item)">{{ item }}</button>
        </div>
      </div>
      <div v-for="(item, index) in messages" :key="index" class="bubble" :class="item.role">
        <div class="who">{{ item.role === 'user' ? '我' : '分析助手' }}</div>
        <p class="text" v-html="render(item.text)"></p>
      </div>
      <div v-if="loading" class="bubble assistant">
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
        placeholder="例如：这周新增了多少单，哪些超期最久？（Ctrl+Enter 发送）"
        @keydown.enter.ctrl.prevent="send"
      />
      <el-button type="primary" :loading="loading" :disabled="!draft.trim()" @click="send">发送</el-button>
    </footer>
  </section>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import request from '@/plugin/request'

interface Message {
  role: 'user' | 'assistant'
  text: string
}

const prompts = [
  '现在整体情况怎么样？',
  '哪些工单超期最久？',
  '哪个产品版本的问题最集中？',
  '有没有卡在待评估太久的单？'
]
const messages = ref<Message[]>([])
const draft = ref('')
const loading = ref(false)
const error = ref('')

function reset() {
  messages.value = []
  error.value = ''
}

async function ask(question: string) {
  const text = String(question || '').trim()
  if (!text || loading.value) return
  const history = messages.value.slice(-6)
  messages.value = [...messages.value, { role: 'user', text }]
  draft.value = ''
  loading.value = true
  error.value = ''
  try {
    const data = (await request({
      url: '/feedback/agent',
      method: 'post',
      data: { question: text, history },
      timeout: 120000
    })) as unknown as { text: string }
    messages.value = [...messages.value, { role: 'assistant', text: data.text || '（没有返回内容）' }]
  } catch (e) {
    error.value = e instanceof Error ? e.message : '分析失败，请重试'
  } finally {
    loading.value = false
  }
}

function render(text: string) {
  const escaped = String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}

function send() {
  void ask(draft.value)
}
</script>
<style scoped>
.agent-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 12px;
  padding: 4px 2px 0;
}
.agent-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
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
  gap: 12px;
  align-content: start;
  padding: 4px 2px 8px;
}
.agent-empty {
  padding: 20px;
  border: 1px dashed var(--el-border-color);
  border-radius: 12px;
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
  transition: border-color 0.15s ease, color 0.15s ease;
}
.prompts button:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-color-primary);
}
.bubble {
  max-width: min(720px, 92%);
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--el-fill-color-light);
}
.bubble.user {
  margin-left: auto;
  background: var(--el-color-primary-light-9);
}
.who {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}
.text {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.thinking {
  color: var(--el-text-color-secondary);
}
.agent-input {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  border-top: 1px solid var(--el-border-color-extra-light);
  padding-top: 10px;
}
.agent-input :deep(.el-textarea__inner) {
  font-size: 13px;
}
.error {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
}
</style>
