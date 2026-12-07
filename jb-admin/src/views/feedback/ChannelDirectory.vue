<template>
  <section class="module" aria-label="来源渠道管理">
    <header>
      <div>
        <h2>{{ editing ? (existing ? '编辑渠道' : '新增渠道') : '来源渠道' }}</h2>
        <p>原渠道跟进人负责收件和回访。可按姓名反查负责的渠道。</p>
      </div>
      <el-button v-if="!editing && session.viewer?.admin" type="primary" @click="start()"
        >新增渠道</el-button
      >
    </header>
    <div v-if="!editing" class="filters">
      <el-input
        class="directory-search"
        clearable
        :prefix-icon="Search"
        type="search"
        v-model.trim="query"
        aria-label="搜索渠道"
        placeholder="搜索渠道或跟进人"
      />
      <select class="feedback-select" v-model="status" aria-label="渠道状态">
        <option value="all">全部状态</option>
        <option value="enabled">启用</option>
        <option value="disabled">停用</option>
      </select>
    </div>
    <div v-if="!editing" class="scroll">
      <table aria-label="来源渠道清单">
        <thead>
          <tr>
            <th>渠道</th>
            <th>默认跟进人</th>
            <th>其他可选跟进人</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in filteredChannels" :key="c.id">
            <td data-label="渠道">
              <strong>{{ c.name }}</strong>
            </td>
            <td data-label="默认跟进人">{{ c.owner }}<small v-if="!session.activeStaff.includes(c.owner)"> · 账号不可用，请交接</small></td>
            <td data-label="可选跟进人">{{ c.members.filter(n => n !== c.owner).join('、') || '—' }}</td>
            <td data-label="状态">
              <el-tag size="small" :type="c.enabled ? 'success' : 'info'">{{
                c.enabled ? '启用' : '停用'
              }}</el-tag>
            </td>
            <td data-label="操作">
              <el-button v-if="session.viewer?.admin" text type="primary" @click="start(c)"
                >编辑</el-button
              >
            </td>
          </tr>
        </tbody>
      </table>
      <el-empty v-if="!filteredChannels.length" description="没有匹配的渠道" />
    </div>
    <form v-else class="channel-form" @submit.prevent="save">
      <label
        >渠道名称<input
          v-model.trim="draft.name"
          required
          maxlength="32"
          placeholder="例如：客户群"
      /></label>
      <fieldset>
        <legend>
          可选跟进人 <small>已选 {{ draft.members.length }} 人</small>
        </legend>
        <el-input
          class="directory-search"
          v-model.trim="memberQuery"
          clearable
          :prefix-icon="Search"
          aria-label="查找可选跟进人"
          placeholder="搜索姓名或部门"
        />
        <div class="people">
          <label
            v-for="s in visibleStaff"
            :key="s.name"
            :class="{ picked: draft.members.includes(s.name) }"
            ><input v-model="draft.members" type="checkbox" :value="s.name" /><span
              >{{ s.name }}<small>{{ s.team }}{{ session.activeStaff.includes(s.name) ? '' : ' · 账号不可用，请移除' }}</small></span
            ></label
          >
        </div>
        <p v-if="!visibleStaff.length" class="empty">没有匹配的员工</p>
      </fieldset>
      <label
        >默认跟进人<select
          class="feedback-select"
          v-model="draft.owner"
          aria-label="默认跟进人"
          required
        >
          <option value="" disabled>选择跟进人</option>
          <option v-for="name in draft.members.filter(n => session.activeStaff.includes(n))" :key="name">{{ name }}</option>
        </select></label
      >
      <label class="enabled"
        ><input v-model="draft.enabled" type="checkbox" />允许新建工单使用此渠道</label
      >
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="save-row">
        <el-button @click="editing = false">取消编辑</el-button
        ><el-button type="primary" native-type="submit">保存渠道</el-button>
      </div>
    </form>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { staff } from './desk'
import { useFeedbackSession, type IntakeChannel } from './session'
const session = useFeedbackSession()
const query = ref(''),
  status = ref('all')
const filteredChannels = computed(() =>
  session.channels.filter(
    (c) =>
      (status.value === 'all' || c.enabled === (status.value === 'enabled')) &&
      [c.name, ...c.members].some((value) => value.includes(query.value))
  )
)
const memberQuery = ref('')
const visibleStaff = computed(() =>
  staff.filter((s) => (session.activeStaff.includes(s.name) || draft.value.members.includes(s.name)) && (s.name + s.team).includes(memberQuery.value))
)
const editing = ref(false),
  existing = ref<IntakeChannel>(),
  error = ref('')
const empty = (): IntakeChannel => ({ id: '', name: '', owner: '', members: [], enabled: true })
const draft = ref(empty())
function start(channel?: IntakeChannel) {
  draft.value = channel
    ? { ...channel, members: [...channel.members] }
    : { ...empty(), id: crypto.randomUUID() }
  memberQuery.value = ''
  existing.value = channel
  error.value = ''
  editing.value = true
}
watch(
  () => draft.value.members,
  (members) => {
    if (!members.includes(draft.value.owner)) draft.value.owner = members[0] || ''
  }
)
async function save() {
  error.value = (await session.saveChannel(draft.value, existing.value)) || ''
  if (error.value) return
  editing.value = false
  query.value = ''
  status.value = 'all'
  ElMessage.success('渠道设置已保存')
}
</script>
<style scoped src="./module.css"></style>
<style scoped>
.channel-form {
  padding: 18px 24px;
  display: grid;
  gap: 15px;
}
.channel-form > label {
  display: grid;
  gap: 5px;
}
.channel-form select {
  width: 100%;
  max-width: 440px;
}
.channel-form input:not([type='checkbox'], .el-input__inner) {
  box-sizing: border-box;
  max-width: 440px;
  width: 100%;
  padding: 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  color: inherit;
  background: var(--el-bg-color);
  font: inherit;
}
.channel-form fieldset {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 14px 16px 16px;
  margin: 0;
  max-height: none;
  min-width: 0;
}
.channel-form legend {
  padding-inline: 5px;
  font-weight: 600;
}
.channel-form legend small {
  margin-inline-start: 8px;
  font-weight: 400;
}
.channel-form fieldset .directory-search {
  max-width: 260px;
  margin: 4px 0 12px;
}
.channel-form .people label {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  cursor: pointer;
}
.channel-form .people label:hover {
  border-color: var(--el-text-color-placeholder);
}
.channel-form .people label.picked {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}
.people small {
  display: block;
}
.channel-form input[type='checkbox'] {
  accent-color: var(--el-color-primary);
  width: 15px;
  height: 15px;
}
.channel-form .save-row {
  display: flex;
  justify-content: flex-end;
  padding-top: 14px;
  border-top: 1px solid var(--el-border-color-light);
}

.people {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
}
.people label,
.channel-form .enabled {
  display: flex;
  align-items: center;
  gap: 5px;
}
.people small {
  margin: 0;
}
.channel-form [role='alert'] {
  color: var(--el-color-danger);
}
</style>
