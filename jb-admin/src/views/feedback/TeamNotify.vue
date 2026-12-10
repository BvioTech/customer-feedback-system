<template>
  <section class="team-panel" aria-label="成员与提醒">
    <div class="card">
      <header>
        <div class="title">
          <h2>提醒设置</h2>
          <p>工单落到某人身上时，按这里的规则提醒他。</p>
        </div>
        <span class="pill">团队级配置</span>
      </header>

      <div class="body">
        <div class="group">
          <div class="group-title">触发时机</div>
          <div class="tiles">
            <div class="tile" :class="{ on: form.assign }">
              <div class="tile-head">
                <strong>指派或移交</strong>
                <el-switch v-model="form.assign" size="small" />
              </div>
              <small>跟进人发生变化时提醒新负责人</small>
            </div>
            <div class="tile" :class="{ on: form.mention }">
              <div class="tile-head">
                <strong>备注里 @ 到某人</strong>
                <el-switch v-model="form.mention" size="small" />
              </div>
              <small>内部备注中提到的同事会收到提醒</small>
            </div>
            <div class="tile" :class="{ on: form.due }">
              <div class="tile-head">
                <strong>临近处理期限</strong>
                <el-switch v-model="form.due" size="small" />
              </div>
              <small class="inline">
                提前<el-input-number
                  v-model="form.dueMinutes"
                  :min="15"
                  :max="10080"
                  :step="15"
                  size="small"
                  controls-position="right"
                />分钟提醒
              </small>
            </div>
          </div>
        </div>

        <div class="group">
          <div class="group-title">通知渠道</div>
          <div class="channels">
            <label class="channel" :class="{ on: form.inapp }">
              <el-switch v-model="form.inapp" size="small" />
              <span>
                <strong>站内通知</strong>
                <small>顶栏铃铛，登录即见</small>
              </span>
            </label>
            <label class="channel" :class="{ on: form.feishu }">
              <el-switch v-model="form.feishu" size="small" />
              <span>
                <strong>飞书私信</strong>
                <small>账号已绑定飞书身份时发送</small>
              </span>
            </label>
          </div>
        </div>
      </div>

      <footer>
        <span class="hint">没有绑定飞书身份的账号只会收到站内通知。</span>
        <el-button type="primary" :loading="session.busy" @click="save">保存提醒设置</el-button>
      </footer>
    </div>

    <div class="card">
      <header>
        <div class="title">
          <h2>飞书成员</h2>
          <p>提前把同事建成账号，他们第一次用飞书登录就能直接进来。</p>
        </div>
        <span v-if="summary" class="pill soft">{{ summary }}</span>
      </header>

      <div class="body">
        <div class="toolbar">
          <el-button :loading="loading" :icon="Refresh" @click="preview">读取通讯录</el-button>
          <div v-if="departments.length" class="picked">
            <span>已选 {{ selected.length }} 个部门</span>
            <el-button link type="primary" @click="selectAll">{{ allSelected ? '取消全选' : '全选' }}</el-button>
          </div>
          <el-button
            class="sync-btn"
            type="primary"
            :loading="syncing"
            :disabled="!departments.length"
            @click="sync"
          >
            {{ selected.length ? '同步所选 ' + selected.length + ' 个部门' : '同步全部成员' }}
          </el-button>
        </div>

        <div v-if="departments.length" class="departments">
          <label
            v-for="item in departments"
            :key="item.id"
            class="dept"
            :class="{ on: selected.includes(item.id) }"
          >
            <input type="checkbox" :checked="selected.includes(item.id)" @change="toggle(item.id)" />
            <span class="box" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="11" height="11">
                <path
                  d="M2 8.5l4 4 8-9"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
            <span class="dept-name">{{ item.name }}</span>
            <em>{{ item.members ? item.members + ' 人' : '人数待同步' }}</em>
          </label>
        </div>
        <div v-else class="empty">
          <p>还没有读取通讯录。</p>
          <small>点「读取通讯录」列出飞书里的部门，勾选后同步即可批量建号。</small>
        </div>

        <p v-if="error" class="error">{{ error }}</p>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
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

const allSelected = computed(
  () => departments.value.length > 0 && selected.value.length === departments.value.length
)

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

function selectAll() {
  selected.value = allSelected.value ? [] : departments.value.map((item) => item.id)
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
      data: {},
      timeout: 60000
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
      data: { departmentIds: selected.value },
      timeout: 120000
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
  gap: 16px;
}
.card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  overflow: hidden;
}
.card > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px 14px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}
.title h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.2px;
}
.title p {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
.pill {
  flex: none;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border: 1px solid var(--el-color-primary-light-7);
  white-space: nowrap;
}
.pill.soft {
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-color: var(--el-border-color-lighter);
}
.body {
  display: grid;
  gap: 18px;
  padding: 16px 20px 18px;
}
.group {
  display: grid;
  gap: 4px;
}
.group-title {
  font-size: 11px;
  letter-spacing: 1px;
  color: var(--el-text-color-placeholder);
  margin-bottom: 2px;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(228px, 1fr));
  gap: 10px;
}
.tile {
  display: grid;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.tile.on {
  border-color: var(--el-color-primary-light-5);
  box-shadow: inset 0 0 0 1px var(--el-color-primary-light-8);
}
.tile-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.tile-head strong {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.tile small {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
.tile small.inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tile small.inline :deep(.el-input-number) {
  width: 100px;
}
.channels {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.channel {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.channel.on {
  border-color: var(--el-color-primary-light-5);
  box-shadow: inset 0 0 0 1px var(--el-color-primary-light-8);
}
.channel span {
  display: grid;
  gap: 3px;
}
.channel strong {
  font-size: 13px;
  font-weight: 500;
}
.channel small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.card > footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 20px;
  border-top: 1px solid var(--el-border-color-extra-light);
  background: var(--el-fill-color-lighter);
}
.hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.picked {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.sync-btn {
  margin-left: auto;
}
.departments {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 10px;
}
.dept {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.dept:hover {
  border-color: var(--el-color-primary-light-7);
}
.dept.on {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.dept input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.dept .box {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: transparent;
  background: var(--el-bg-color);
  transition: all 0.15s ease;
}
.dept.on .box {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}
.dept-name {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dept em {
  margin-left: auto;
  flex: none;
  font-style: normal;
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
}
.empty {
  padding: 18px;
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  text-align: center;
  background: var(--el-fill-color-blank);
}
.empty p {
  margin: 0 0 4px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.empty small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.error {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
}
</style>
