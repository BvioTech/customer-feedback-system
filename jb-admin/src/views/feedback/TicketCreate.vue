<template>
  <main class="create-page" aria-labelledby="create-title">
    <form class="sheet" @submit.prevent="submit">
      <header class="page-header">
        <div>
          <nav aria-label="当前位置">
            <button type="button" @click="finish('/feedback/' + origin.key)">
              {{ origin.title }}</button
            ><span aria-hidden="true"> / </span>新建工单
          </nav>
          <h1 id="create-title">新建工单</h1>
        </div>
        <div class="actions">
          <el-button @click="finish('/feedback/' + origin.key)">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="submitting">创建工单</el-button>
        </div>
      </header>

      <div class="columns">
        <div class="writing">
          <section class="card" aria-labelledby="content-heading">
            <h2 id="content-heading">
              <el-icon><Document /></el-icon>客户反馈
            </h2>
            <label for="ticket-title">反馈标题 <span class="required">必填</span></label>
            <input
              id="ticket-title"
              ref="titleInput"
              v-model="title"
              maxlength="100"
              required
              placeholder="简短描述客户遇到的问题"
            />
            <label for="ticket-body">原始反馈</label>
            <textarea
              id="ticket-body"
              ref="bodyInput"
              v-model="body"
              rows="7"
              placeholder="保留客户原话、发生经过和具体表现"
              aria-describedby="content-hint"
            />
            <p
              id="content-hint"
              :class="{ invalid: missingContent }"
              :role="missingContent ? 'alert' : undefined"
            >
              原始反馈和附件至少填写一项。
            </p>
            <div class="attachments">
              <h3>
                <el-icon><Paperclip /></el-icon>附件材料<span v-if="files.length"
                  >{{ files.length }} 份</span
                >
              </h3>
              <FilePicker v-model="files" />
            </div>
          </section>
          <details class="card supplement">
            <summary>补充发生环境、影响与期望结果</summary>
            <label for="ticket-environment">发生环境与复现经过</label>
            <textarea id="ticket-environment" v-model.trim="context.environment" rows="3" />
            <label for="ticket-impact">实际影响</label>
            <textarea id="ticket-impact" v-model.trim="context.impact" rows="2" />
            <label for="ticket-expectation">期望结果</label>
            <textarea id="ticket-expectation" v-model.trim="context.expectation" rows="2" />
          </details>
        </div>
        <aside class="card properties" aria-labelledby="properties-heading">
          <h2 id="properties-heading">
            <el-icon><SetUp /></el-icon>工单属性
          </h2>
          <label for="ticket-source">来源渠道</label>
          <select id="ticket-source" v-model="source">
            <option v-for="c in session.channels" :key="c.name">{{ c.name }}</option>
          </select>
          <div class="follow-up">
            <span>原渠道跟进人</span><strong>{{ contactOwner }}</strong> <span>办理起点</span
            ><strong>一级 · 渠道初筛</strong>
          </div>
          <label for="ticket-urgency">紧急程度</label>
          <select id="ticket-urgency" v-model="urgency">
            <option v-for="(label, key) in urgencyNames" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
          <label for="ticket-priority">处理优先级</label>
          <select id="ticket-priority" v-model="priority">
            <option v-for="p in ['高', '中', '低']" :key="p">{{ p }}</option>
          </select>
          <label for="ticket-tags">分类标签</label>
          <el-select
            id="ticket-tags"
            v-model="tags"
            multiple
            filterable
            clearable
            aria-label="分类标签"
            placeholder="选择已有标签（可选）"
          >
            <el-option
              v-for="tag in session.tagOptions"
              :key="tag.key"
              :label="tag.name"
              :value="tag.name"
            />
          </el-select>
        </aside>
      </div>
    </form>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { Document, Paperclip, SetUp } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { usePageStore } from '@/stores/page'
import { useFeedbackSession } from './session'
import { feedbackPage } from './pages'
import { makeTicket, urgencyNames, type Ticket, type Urgency } from './prototype'
import { attachMaterials, blankContext } from './materials'
import FilePicker from './FilePicker.vue'

const route = useRoute(),
  router = useRouter(),
  session = useFeedbackSession(),
  employee = useUserStore()
const pages = usePageStore()
session.enter(employee.username || 'demo')
const origin = computed(() => feedbackPage(route.query.origin === 'inbox' ? 'inbox' : 'workbench'))
const title = ref(''),
  body = ref(''),
  source = ref<string>(session.channels[0].name)
const priority = ref<Ticket['priority']>('中'),
  urgency = ref<Urgency>('unassessed'),
  tags = ref<string[]>([])
const context = ref(blankContext()),
  files = shallowRef<File[]>([])
const contactOwner = computed(() => session.channels.find((c) => c.name === source.value)?.owner)
const titleInput = ref<HTMLInputElement>(),
  bodyInput = ref<HTMLTextAreaElement>()
const attempted = ref(false),
  submitting = ref(false)
const missingContent = computed(() => attempted.value && !body.value.trim() && !files.value.length)
async function finish(location: RouteLocationRaw) {
  const createPath = route.fullPath
  const failure = await router.replace(location)
  if (!failure && pages.opened.some((page) => page.fullPath === createPath)) pages.close(createPath)
}
async function submit() {
  if (submitting.value) return
  attempted.value = true
  if (!title.value.trim()) {
    title.value = ''
    titleInput.value?.focus()
    ElMessage.warning('请填写反馈标题')
    return
  }
  if (missingContent.value) {
    bodyInput.value?.focus()
    return
  }
  submitting.value = true
  const ticket = makeTicket(
    'FB-' + (101 + session.tickets.length),
    title.value.trim(),
    source.value,
    body.value.trim() ? body.value : ''
  )
  const recordedBy = employee.username || '内部员工'
  ticket.priority = priority.value
  ticket.urgency = urgency.value
  ticket.context = { ...context.value }
  ticket.logs[0].actor = recordedBy
  ticket.logs[0].detail += ' · 紧急程度：' + urgencyNames[ticket.urgency]
  attachMaterials(ticket, ticket.logs[0], '', files.value)
  for (const name of tags.value) session.addTicketTag(ticket, name, recordedBy)
  session.tickets.unshift(ticket)
  await finish({
    name: 'FeedbackTicket',
    params: { id: ticket.id },
    query: { origin: origin.value.key }
  })
  ElMessage.success('已创建工单 ' + ticket.id)
}
</script>
<style scoped>
.create-page {
  height: 100%;
  overflow: auto;
  box-sizing: border-box;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.sheet {
  max-width: 1180px;
  margin: auto;
  padding: 24px clamp(16px, 3vw, 42px) 40px;
}
.page-header,
.actions,
h2,
h3 {
  display: flex;
  align-items: center;
}
.page-header {
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
}
nav {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
nav span {
  padding: 0 6px;
}
nav button {
  background: none;
  padding: 0;
  border: 0;
  color: var(--el-color-primary);
  font: inherit;
  cursor: pointer;
}
h1 {
  font-size: 28px;
  margin: 8px 0 0;
  font-weight: 650;
  letter-spacing: 0.02em;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(230px, 1fr);
  gap: 18px;
  align-items: start;
}
.actions :deep(.el-button) {
  min-height: 36px;
  padding-inline: 16px;
}
.properties :deep(.el-select__wrapper) {
  min-height: 38px;
}
.properties :deep(.el-select__placeholder) {
  pointer-events: none;
}
.writing {
  display: grid;
  gap: 14px;
  min-width: 0;
}
.card {
  box-sizing: border-box;
  min-width: 0;
  padding: 22px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  background: var(--el-bg-color);
}
h2,
h3 {
  gap: 8px;
  margin: 0;
  font-weight: 600;
}
h2 {
  font-size: 17px;
}
h3,
summary {
  font-size: 14px;
}
h2 .el-icon,
h3 .el-icon {
  color: var(--el-color-primary);
}
label {
  display: block;
  font-size: 13px;
  font-weight: 550;
  margin: 17px 0 6px;
}
.required,
h3 span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 400;
  margin-left: 5px;
}
input,
select,
textarea {
  display: block;
  width: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color);
  color: inherit;
  padding: 9px 11px;
  font: inherit;
  font-size: 14px;
  box-sizing: border-box;
}
textarea {
  resize: vertical;
  line-height: 1.65;
}
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
input::placeholder,
textarea::placeholder {
  color: var(--el-text-color-placeholder);
}
#content-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 6px 0 0;
}
#content-hint.invalid {
  color: var(--el-color-danger);
}
.attachments {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 16px;
  margin-top: 18px;
}
.attachments :deep(.drop) {
  padding: 20px 10px;
}
.supplement {
  padding: 16px 22px;
}
summary {
  cursor: pointer;
  font-weight: 550;
}
.follow-up {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  align-items: center;
  margin-top: 10px;
  padding: 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 12px;
}
.follow-up span {
  color: var(--el-text-color-secondary);
}
.follow-up strong {
  font-weight: 550;
}
@media (max-width: 880px) {
  .page-header {
    position: sticky;
    top: 0;
    z-index: 2;
    padding-block: 10px;
    background: var(--el-bg-color-page);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .columns {
    grid-template-columns: 1fr;
  }
  .card {
    padding: 16px;
  }
}
@media (max-width: 540px) {
  .page-header {
    flex-wrap: wrap;
  }
  .sheet {
    padding: 16px 12px 36px;
  }
  h1 {
    font-size: 23px;
  }
}
</style>
