<template>
  <section class="labels" aria-label="工单标签">
    <el-tag :type="urgencyColor[ticket.urgency]"
      >紧急程度 · {{ urgencyNames[ticket.urgency] }}</el-tag
    >
    <el-tag
      v-for="tag in ticket.tags.slice(0, 3)"
      :key="tag.key"
      type="info"
      :title="tag.authors.join('、')"
      >{{ tag.name }}</el-tag
    >
    <span v-if="ticket.tags.length > 3">另 {{ ticket.tags.length - 3 }} 个</span>
    <el-button text type="primary" @click="open">编辑标签</el-button>
    <el-dialog
      class="feedback-dialog"
      v-model="editing"
      title="标签与紧急程度"
      width="min(480px,94vw)"
      destroy-on-close
    >
      <div class="editor">
        <label
          >经手人员<select
            class="feedback-select"
            v-model="actor"
            :disabled="!session.viewer?.admin"
          >
            <option v-if="actor && !staff.some((s) => s.name === actor)" :value="actor">
              {{ actor }}
            </option>
            <option v-for="member in staff" :key="member.name" :value="member.name">
              {{ member.name }} · {{ member.team }}
            </option>
          </select></label
        >
        <h3>分类标签</h3>
        <ul v-if="ticket.tags.length">
          <li v-for="tag in ticket.tags" :key="tag.key">
            <div>
              <strong>{{ tag.name }}</strong
              ><small>{{ tag.authors.join('、') }}</small>
            </div>
            <el-button
              v-if="tag.authors.includes(actor)"
              text
              @click="session.perform('removeTag', { id: ticket.id, key: tag.key, actor })"
              >撤回我的标记</el-button
            >
            <el-button
              v-else-if="session.tagOptions.some((t) => t.key === tag.key)"
              text
              type="primary"
              @click="add(tag.name)"
              >我也标记</el-button
            >
          </li>
        </ul>
        <form @submit.prevent="add(input)">
          <label
            >标签名称<select class="feedback-select" v-model="input" required>
              <option value="" disabled>选择分类标签</option>
              <option v-for="tag in session.tagOptions" :key="tag.key" :value="tag.name">
                {{ tag.name }}
              </option>
            </select></label
          >
          <el-button native-type="submit">添加标签</el-button>
        </form>
        <h3>紧急程度</h3>
        <form @submit.prevent="saveUrgency">
          <label
            >客户需要多快得到响应<select class="feedback-select" v-model="next">
              <option v-for="(name, key) in urgencyNames" :key="key" :value="key">
                {{ name }}
              </option>
            </select></label
          >
          <template v-if="next !== ticket.urgency">
            <label
              >调整依据<input
                v-model.trim="reason"
                required
                maxlength="240"
                placeholder="例如：月结今天截止，门店仍无法对账"
            /></label>
            <el-button type="primary" native-type="submit" :disabled="!reason"
              >保存紧急程度</el-button
            >
          </template>
        </form>
      </div>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { staff } from './desk'
import { useFeedbackSession } from './session'
import { urgencyNames, type Ticket, type Urgency } from './prototype'
const props = defineProps<{ ticket: Ticket }>()
const session = useFeedbackSession()
const editing = ref(false),
  actor = ref(''),
  input = ref(''),
  reason = ref('')
const next = ref<Urgency>('unassessed')
const urgencyColor = {
  unassessed: 'info',
  routine: 'primary',
  urgent: 'warning',
  critical: 'danger'
} as const
function open() {
  actor.value = session.viewer?.admin ? session.workPerson : session.viewer?.staffName || ''
  input.value = reason.value = ''
  next.value = props.ticket.urgency
  editing.value = true
}
async function add(name: string) {
  if (!(await session.perform('addTag', { id: props.ticket.id, name, actor: actor.value }))) return
  input.value = ''
}
async function saveUrgency() {
  if (
    !(await session.perform('urgency', {
      id: props.ticket.id,
      value: next.value,
      actor: actor.value,
      note: reason.value
    }))
  )
    return
  reason.value = ''
  ElMessage.success('紧急程度已更新')
}
</script>
<style scoped>
.labels {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
}
.editor {
  display: grid;
  gap: 5px;
}
.editor label {
  display: grid;
  gap: 2px;
}
.editor form {
  display: grid;
  gap: 4px;
  justify-items: start;
}
.editor form label {
  width: 100%;
}
.editor input {
  padding: 4px;
  width: 100%;
  box-sizing: border-box;
  font: inherit;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
}
.editor h3 {
  font-size: var(--workspace-section);
  margin: 3px 0 0;
}
.editor ul {
  margin: 0;
  padding: 0;
}
.editor li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding: 3px 0;
}
.editor small {
  display: block;
  color: var(--el-text-color-secondary);
}
</style>
