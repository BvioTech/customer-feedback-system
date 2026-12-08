<template>
  <main class="create-page" aria-labelledby="create-title">
    <form class="sheet" @submit.prevent="submit">
      <div class="scroll-area">
        <div class="workspace">
          <header class="page-header">
            <button class="back" type="button" @click="finish(originPath)">
              <el-icon><ArrowLeft /></el-icon>返回{{ origin.title }}
            </button>
            <div class="section-head"><h1 id="create-title">新建工单</h1>
              <FeishuImport :channel-id="source" :owner="contactOwner" />
            </div>
          </header>

          <div class="intake-document">
            <section class="intake-strip" aria-label="来源与跟进">
              <div class="channels" role="radiogroup" aria-labelledby="source-heading">
                <strong id="source-heading">来源渠道</strong>
                <div class="choices">
                  <label
                    v-for="channel in session.enabledChannels"
                    :key="channel.id"
                    class="choice"
                    :class="{ chosen: source === channel.id }"
                  >
                    <input v-model="source" type="radio" name="ticket-channel" :value="channel.id" />
                    <el-icon aria-hidden="true"
                      ><component :is="sourceIcons[channel.id] || Message" /></el-icon
                    >{{ channel.name }}
                  </label>
                </div>
              </div>
              <div class="follow-up">
                <label for="intake-contact">原渠道跟进人</label>
                <select
                  class="feedback-select"
                  id="intake-contact"
                  v-model="contactOwner"
                  :disabled="!selectedChannel" required
                >
                  <option v-if="selectedChannel && !selectedChannel.owner" value="" disabled>请选择原渠道跟进人</option>
                  <option v-for="name in selectedChannel?.members" :key="name">{{ name }}</option>
                </select>
              </div>
              <p v-if="!selectedChannel">
                暂无可用渠道。请在业务管理中启用渠道并指定可登录的跟进人。
              </p>
            </section>

            <section class="classify panel" aria-label="产品与反馈类型">
              <h2>产品与反馈类型</h2>
              <ProductFields v-model="product" />
            </section>

            <section class="capture panel" aria-label="反馈内容与附件">
              <div class="writing">
                <div class="section-head"><h2>反馈内容</h2></div>
                <label class="field-label" for="ticket-title">反馈标题 <small>必填</small></label>
                <input
                  id="ticket-title"
                  ref="titleInput"
                  v-model="title"
                  maxlength="100"
                  required
                  placeholder="例如：设备升级后无法配对，或希望支持批量配置"
                />
                <label class="field-label" for="ticket-body">原始反馈</label>
                <textarea
                  id="ticket-body"
                  ref="bodyInput"
                  v-model="body"
                  rows="6"
                  :placeholder="isFeature(product) ? '谁在什么场景下想完成什么？目前如何操作？' : '记录用户原话、操作步骤、实际现象或报错信息…'"
                  aria-describedby="content-hint"
                  :aria-invalid="missingContent"
                />
                <p
                  id="content-hint"
                  :role="missingContent ? 'alert' : undefined"
                  :class="{ invalid: missingContent }"
                >
                  正文或附件，至少提供一项。
                </p>
              </div>
              <section class="evidence" aria-labelledby="files-heading">
                <div class="section-head">
                  <h2 id="files-heading">
                    <el-icon><Paperclip /></el-icon>附件材料
                  </h2>
                  <span v-if="files.length">{{ files.length }} 份</span>
                </div>
                <FilePicker v-model="files">
                  <template #prompt>
                    <div class="upload-symbol">
                      <el-icon><UploadFilled /></el-icon>
                    </div>
                    <strong>将文件拖到此处</strong>
                    <span class="upload-hint">可同时添加截图、设备照片、日志或录屏</span>
                  </template>
                </FilePicker>
              </section>
            </section>

            <details class="supplement panel">
              <summary>{{ isFeature(product) ? '补充使用场景、影响与期望结果' : '补充发生环境、影响与期望结果' }}</summary>
              <div class="context-grid">
                <div>
                  <label class="field-label" for="ticket-environment">{{ isFeature(product) ? '使用场景与现有做法' : '发生环境与复现经过' }}</label
                  ><textarea id="ticket-environment" v-model.trim="context.environment" rows="3" />
                </div>
                <div>
                  <label class="field-label" for="ticket-impact">实际影响</label
                  ><textarea id="ticket-impact" v-model.trim="context.impact" rows="3" />
                </div>
                <div>
                  <label class="field-label" for="ticket-expectation">期望结果</label
                  ><textarea id="ticket-expectation" v-model.trim="context.expectation" rows="3" />
                </div>
              </div>
            </details>
            <section class="classify panel" aria-labelledby="properties-heading">
              <h2 id="properties-heading">分类与处理</h2>
              <div class="attribute-grid">
                <div>
                  <label class="field-label" for="ticket-urgency">紧急程度</label>
                  <select class="feedback-select" id="ticket-urgency" v-model="urgency">
                    <option v-for="(label, key) in urgencyNames" :key="key" :value="key">
                      {{ label }}
                    </option>
                  </select>
                </div>
                <div>
                  <label class="field-label" for="ticket-priority">处理优先级</label>
                  <select class="feedback-select" id="ticket-priority" v-model="priority">
                    <option v-for="p in ['高', '中', '低']" :key="p">{{ p }}</option>
                  </select>
                </div>
                <div>
                  <label class="field-label" for="ticket-tags">分类标签</label>
                  <el-select
                    class="feedback-multiselect"
                    popper-class="feedback-popup"
                    size="default"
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
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
      <footer class="submit-bar">
        <div class="footer-inner">
          <div class="submission-info">
            <strong>{{ completeness }}</strong
            ><span>提交后进入一级渠道初筛</span>
          </div>
          <div class="actions">
            <el-button @click="finish(originPath)">取消</el-button>
            <el-button
              type="primary"
              native-type="submit"
              :loading="submitting"
              :disabled="!selectedChannel"
              >
                创建工单<el-icon class="submit-arrow"><ArrowRight /></el-icon
            ></el-button>
          </div>
        </div>
      </footer>
    </form>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import {
  ArrowLeft,
  ChatDotRound,
  Message,
  Phone,
  User,
  UploadFilled,
  Paperclip,
  ArrowRight
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { usePageStore } from '@/stores/page'
import { useFeedbackSession } from './session'
import { feedbackPage } from './pages'
import { urgencyNames, type Ticket, type Urgency } from './prototype'
import { blankContext } from './materials'
import { blankProduct, isFeature } from './prototype'
import ProductFields from './ProductFields.vue'
const product = ref(blankProduct())
import FilePicker from './FilePicker.vue'
import FeishuImport from './FeishuImport.vue'

const route = useRoute(),
  router = useRouter(),
  session = useFeedbackSession()
const pages = usePageStore()

const origin = computed(() =>
  route.query.origin === 'home'
    ? { key: 'home', title: '办理首页' }
    : feedbackPage(route.query.origin === 'inbox' ? 'inbox' : 'workbench')
)
const originPath = computed(() =>
  origin.value.key === 'home' ? '/index' : '/feedback/' + origin.value.key
)
const title = ref(''),
  body = ref(''),
  source = ref(session.enabledChannels[0]?.id || '')
const priority = ref<Ticket['priority']>('中'),
  urgency = ref<Urgency>('unassessed'),
  tags = ref<string[]>([])
const context = ref(blankContext()),
  files = shallowRef<File[]>([])
const sourceIcons: Record<string, typeof Message> = {
  chat: ChatDotRound,
  email: Message,
  phone: Phone,
  visit: User
}
const overrideOwner = ref('')
const selectedChannel = computed(() => session.enabledChannels.find((c) => c.id === source.value))
watch(
  () => session.enabledChannels,
  (channels) => {
    if (!channels.some((c) => c.id === source.value)) source.value = channels[0]?.id || ''
    if (!selectedChannel.value?.members.includes(overrideOwner.value)) overrideOwner.value = ''
  },
  { flush: 'sync' }
)
watch(
  source,
  () => {
    overrideOwner.value = ''
  },
  { flush: 'sync' }
)
const completeness = computed(() => {
  if (!selectedChannel.value) return '待配置可用渠道'
  if (!contactOwner.value) return '待选择原渠道跟进人'
  const needsTitle = !title.value.trim()
  const needsEvidence = !body.value.trim() && !files.value.length
  if (needsTitle && needsEvidence) return '待填写标题，待补充正文或附件'
  if (needsTitle) return '待填写反馈标题'
  if (needsEvidence) return '待补充正文或附件'
  return '已具备建单信息'
})
watch(
  () => session.tagOptions,
  (options) => {
    tags.value = tags.value.filter((name) => options.some((tag) => tag.name === name))
  }
)
const contactOwner = computed({
  get: () => overrideOwner.value || selectedChannel.value?.owner || '',
  set: (name: string) => {
    overrideOwner.value = name
  }
})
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
  const channel = selectedChannel.value
  if (!channel || !channel.members.includes(contactOwner.value)) return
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
  try {
    const saved = await session.perform(
      'create',
      {
        title: title.value,
        quote: body.value,
        channelId: channel.id,
        contactOwner: contactOwner.value,
        priority: priority.value,
        urgency: urgency.value,
        context: { ...context.value },
        product: { ...product.value },
        tags: tags.value
      },
      files.value
    )
    if (!saved?.id) return
    await finish({
      name: 'FeedbackTicket',
      params: { id: saved.id },
      query: { origin: origin.value.key }
    })
    ElMessage.success('已创建工单 ' + saved.id)
  } finally {
    submitting.value = false
  }
}
</script>
<style scoped>
.create-page {
  height: 100%;
  width: 100%;
  container-type: inline-size;
  box-sizing: border-box;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-page);
}
.sheet {
  height: 100%;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
}
.scroll-area {
  overflow: auto;
  min-height: 0;
  scrollbar-gutter: stable;
}
.workspace,
.footer-inner {
  width: 100%;
  box-sizing: border-box;
  max-width: 1512px;
  margin-inline: auto;
  padding-inline: var(--page-gutter);
}
.workspace {
  padding-block: 12px 13px;
}
.page-header {
  margin-bottom: 6px;
}
.back {
  display: inline-flex;
  gap: 3px;
  align-items: center;
  font: inherit;
  font-size: 12px;
  background: transparent;
  border: 0;
  color: var(--el-text-color-secondary);
  padding: 2px 0;
  cursor: pointer;
}
.back:hover {
  color: var(--el-color-primary);
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  font-size: var(--workspace-title);
  line-height: 1.3;
  margin-top: 3px;
  letter-spacing: 0.025em;
}
h2 {
  font-size: var(--workspace-section);
  font-weight: 650;
  display: flex;
  align-items: center;
  gap: 4px;
}
.intake-strip,
.panel {
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  background: var(--el-bg-color);
}
.intake-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 15px;
  margin-bottom: 8px;
}
.channels,
.choices,
.choice,
.follow-up,
.section-head,
.footer-inner,
.actions {
  display: flex;
  align-items: center;
}
.channels,
.follow-up {
  gap: 6px;
}
.channels > strong,
.follow-up {
  font-size: 13px;
}
.choices {
  gap: 3px;
  flex-wrap: wrap;
}
.choice {
  position: relative;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  gap: 3px;
  padding: 4px 8px;
  cursor: pointer;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.choice input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.choice.chosen {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}
.choice:focus-within {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}
.follow-up {
  border-left: 1px solid var(--el-border-color-light);
  padding-left: 16px;
  white-space: nowrap;
}
.follow-up select {
  width: auto;
  max-width: 100%;
}
.follow-up {
  flex-wrap: wrap;
}
.follow-up span,
.section-head > span,
.upload-hint,
.submission-info span {
  color: var(--el-text-color-secondary);
}
.capture {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(240px, 1fr);
}
.writing,
.evidence,
.classify {
  padding: 11px 18px;
  min-width: 0;
}
.evidence {
  border-left: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  border-radius: 0 10px 10px 0;
}
.section-head {
  justify-content: space-between;
  margin-bottom: 8px;
}
.section-head > span,
.field-label small,
#content-hint,
.upload-hint {
  font-size: 12px;
}
.field-label {
  display: block;
  margin: 6px 0 3px;
  font-size: 13px;
  font-weight: 550;
}
.field-label small {
  margin-left: 4px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}
.attribute-grid select {
  width: 100%;
}
.writing input,
textarea {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  color: inherit;
  background: var(--el-bg-color);
  font: inherit;
  font-size: 14px;
  padding: 5px 8px;
}
textarea {
  display: block;
  resize: vertical;
  line-height: var(--workspace-leading);
}
input:focus-visible,
textarea:focus-visible,
select:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
input::placeholder,
textarea::placeholder {
  color: var(--el-text-color-placeholder);
}
#content-hint {
  margin-top: 3px;
  color: var(--el-text-color-secondary);
}
#content-hint.invalid {
  color: var(--el-color-danger);
}
.evidence :deep(.drop) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 96px;
  padding: 9px;
  border-radius: 8px;
  background: var(--el-bg-color);
}
.evidence :deep(.choose) {
  margin-top: 2px;
  padding: 3px 9px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
}
.upload-symbol {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 9px;
  padding: 4px;
  display: flex;
  font-size: 23px;
}
.supplement,
.classify {
  margin-top: 6px;
}
.supplement {
  padding: 7px 18px;
}
summary {
  cursor: pointer;
  color: var(--el-text-color-regular);
  font-size: 14px;
  font-weight: 550;
}
.context-grid,
.attribute-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.attribute-grid {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.5fr);
}
.classify :deep(.el-select__wrapper) {
  min-height: 28px;
}
.classify :deep(.el-select__placeholder) {
  pointer-events: none;
}
.submit-bar {
  background: var(--el-bg-color);
  border-top: 1px solid var(--el-border-color);
}
.footer-inner {
  justify-content: space-between;
  gap: 8px;
  padding-block: 7px;
}
.submission-info {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
  font-size: 13px;
}
.submission-info span {
  font-size: 12px;
}
.actions {
  flex-shrink: 0;
}
.actions :deep(.el-button) {
  height: 30px;
  padding-inline: 15px;
}
.submit-arrow {
  margin-left: 7px;
}
@container (max-width:830px) {
  .channels {
    align-items: flex-start;
    flex-direction: column;
    gap: 3px;
  }
  .writing,
  .evidence,
  .classify {
    padding: 9px;
  }
  .capture {
    grid-template-columns: minmax(0, 1.5fr) minmax(210px, 1fr);
  }
}
@container (max-width:650px) {
  .capture,
  .context-grid,
  .attribute-grid {
    grid-template-columns: 1fr;
  }
  .context-grid,
  .attribute-grid {
    gap: 0;
  }
  .intake-strip {
    align-items: flex-start;
    flex-direction: column;
    padding: 7px 12px;
  }
  .follow-up {
    border: 0;
    padding: 0;
  }
  .choice {
    padding: 3px 6px;
  }
  .evidence {
    border-left: 0;
    border-top: 1px solid var(--el-border-color-lighter);
    border-radius: 0 0 10px 10px;
  }
  .evidence :deep(.drop) {
    min-height: 88px;
  }
  .submission-info {
    flex-direction: column;
    font-size: 12px;
  }
}
@container (max-width:410px) {
  .workspace,
  .footer-inner {
    padding-inline: 12px;
  }
  .submission-info span {
    display: none;
  }
  .actions :deep(.el-button) {
    padding-inline: 9px;
    margin-left: 4px;
  }
}
.create-page .intake-strip,
.create-page .panel {
  border-radius: var(--panel-radius);
  box-shadow: var(--surface-shadow);
}
.page-header { display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; }
.page-header .section-head { flex: 1 1 auto; margin: 0; }
.page-header h1 {
  margin: 0;
  font-weight: 650;
  font-size: var(--workspace-title);
}
.classify .field-label,
.capture .field-label {
  font-weight: 600;
}
.submit-bar {
  box-shadow: 0 -3px 14px var(--shadow-color);
}

.intake-document { border: 1px solid var(--el-border-color-light); border-radius: var(--panel-radius); background: var(--el-bg-color); box-shadow: var(--surface-shadow); }
.create-page .intake-document > .panel, .create-page .intake-document > .intake-strip {
  margin: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent;
}
.create-page .intake-document > * + * { border-top: 1px solid var(--el-border-color-light); }
.create-page .intake-document > .intake-strip { background: var(--el-fill-color-lighter); border-radius: var(--panel-radius) var(--panel-radius) 0 0; }
.intake-document .evidence { border-radius: 0; }
.intake-document .evidence :deep(.drop) { background: var(--el-bg-color); border-color: var(--el-border-color); }
</style>
