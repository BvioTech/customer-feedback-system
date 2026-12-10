<template>
  <section class="team-panel" aria-label="成员与提醒">
    <div class="card">
      <header>
        <h2>提醒设置</h2>
        <p>工单落到某人身上时，按这里的选择提醒他。</p>
      </header>
      <div class="grid">
        <label class="switch"><el-switch v-model="form.assign" />指派或移交跟进人时提醒</label>
        <label class="switch"><el-switch v-model="form.mention" />内部备注里 @ 到某人时提醒</label>
        <label class="switch"><el-switch v-model="form.due" />工单接近期限时提醒处理人</label>
      </div>
      <div class="grid">
        <label class="switch"><el-switch v-model="form.inapp" />站内通知</label>
        <label class="switch"><el-switch v-model="form.feishu" />飞书私信</label>
        <label class="minutes"
          >提前<el-input-number v-model="form.dueMinutes" :min="15" :max="10080" :step="15" size="small" />分钟提醒</label
        >
      </div>
      <footer>
        <span class="hint">飞书私信需要对方账号带 open_id，没有绑定飞书身份的账号只收站内通知。</span>
        <el-button type="primary" :loading="session.busy" @click="save">保存提醒设置</el-button>
      </footer>
    </div>

    <div class="card">
      <header>
        <h2>飞书成员</h2>
        <p>提前把同事建成账号，他们第一次用飞书登录就能直接进来。</p>
      </header>
      <div class="actions">
        <el-button :loading="loading" @click="preview">读取通讯录</el-button>
        <el-button type="primary" :loading="syncing" :disabled="!departments.length" @click="sync">
          同步所选部门（{{ selected.length }}）
        </el-button>
        <small v-if="summary">{{ summary }}</small>
      </div>
      <div v-if="departments.length" class="departments">
        <label v-for="item in departments" :key="item.id" :class="{ on: selected.includes(item.id) }">
          <input type="checkbox" :checked="selected.includes(item.id)" @change="toggle(item.id)" />
          <span>{{ item.name }}</span>
          <em>{{ item.members ? item.members + ' 人' : '人数待同步' }}</em>
        </label>
      </div>
      <p v-else class="hint">读取通讯录后可选择部门；默认同步全部部门。</p>
      <p v-if="error" class="error">{{ error }}</p>
    </div>
  </section>
</template>
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/plugin/request'
import { useFeedbackSession } from './session'

const session = useFeedbackSession()
const form = reactive({ ...session.notify })
const departments = ref<{ id: string; name: string; members: number }[]>([])
const selected = ref<string[]>([])
const loading = ref(false)
const syncing = ref(false)
const summary = ref('')
const error = ref('')

watch(
  () => session.notify,
  (value) => Object.assign(form, value),
  { deep: true }
)

function toggle(id: string) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((x) => x !== id)
    : [...selected.value, id]
}

async function save() {
  await session.perform('notifySettings', { ...form })
}

async function preview() {
  loading.value = true
  error.value = ''
  summary.value = ''
  try {
    const data = (await request({
      url: '/feedback/feishu-org-preview',
      method: 'post',
      data: {}
    })) as unknown as { departments: { id: string; name: string; members: number }[]; members: number }
    departments.value = data.departments || []
    selected.value = []
    summary.value = '通讯录共 ' + (data.departments?.length || 0) + ' 个部门，' + (data.members || 0) + ' 位成员'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '读取通讯录失败'
  } finally {
    loading.value = false
  }
}

async function sync() {
  syncing.value = true
  error.value = ''
  try {
    const data = (await request({
      url: '/feedback/feishu-org-sync',
      method: 'post',
      data: { departmentIds: selected.value }
    })) as unknown as { created: number; skipped: number; total: number }
    summary.value = '同步完成：新增 ' + data.created + '，已存在 ' + data.skipped + '，共 ' + data.total + ' 人'
    ElMessage.success('已同步 ' + data.created + ' 个账号')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '同步失败'
  } finally {
    syncing.value = false
  }
}
</script>
<style scoped>
.team-panel {
  display: grid;
  gap: 14px;
}
.card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  padding: 14px 16px;
  background: var(--el-bg-color);
  display: grid;
  gap: 10px;
}
header h2 {
  margin: 0;
  font-size: 15px;
}
header p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}
.switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.minutes {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.minutes :deep(.el-input-number) {
  width: 96px;
}
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.departments {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.departments label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
}
.departments label.on {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.departments em {
  font-style: normal;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.error {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
}
</style>
