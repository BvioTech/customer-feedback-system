<template>
  <main class="management module" aria-labelledby="management-title">
    <header><h1 id="management-title">业务管理</h1></header>
    <el-tabs v-model="active">
      <el-tab-pane label="来源渠道" name="channels" lazy>
        <ChannelDirectory />
      </el-tab-pane>
      <el-tab-pane label="跟进职责" name="people" lazy>
        <section class="directory" aria-label="跟进职责">
          <div class="tools">
            <div>
              <h2>跟进职责</h2>
              <p>按员工查看负责的渠道，调整新工单的接收人选。</p>
            </div>
            <input
              v-model.trim="personQuery"
              type="search"
              aria-label="搜索员工"
              placeholder="搜索姓名或部门"
            />
          </div>
          <div class="scroll">
            <table aria-label="员工跟进职责">
              <thead>
                <tr>
                  <th>员工</th>
                  <th>默认跟进渠道</th>
                  <th>其他可跟进渠道</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in people" :key="p.name">
                  <td>
                    <strong>{{ p.name }}</strong
                    ><small>{{ p.team }} · {{ p.job }}</small>
                  </td>
                  <td>{{ responsibilities(p.name, true) }}</td>
                  <td>{{ responsibilities(p.name, false) }}</td>
                  <td>
                    <el-button text type="primary" @click="openPerson(p.name)">调整职责</el-button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <el-empty v-if="!people.length" description="没有匹配的员工" />
        </section>
      </el-tab-pane>
      <el-tab-pane label="分类标签" name="tags" lazy>
        <section class="directory" aria-label="分类标签词表">
          <div class="tools">
            <div>
              <h2>分类标签</h2>
              <p>启用的标签可用于工单分类。停用后，历史标记仍可查询。</p>
            </div>
            <el-button type="primary" @click="newTag">新增标签</el-button>
          </div>
          <div class="filters">
            <input
              v-model.trim="tagQuery"
              type="search"
              aria-label="搜索标签"
              placeholder="搜索标签名称"
            />
          </div>
          <div class="scroll">
            <table aria-label="标签词表">
              <thead>
                <tr>
                  <th>标签名称</th>
                  <th>已标记工单</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in visibleTags" :key="t.key">
                  <td>
                    <strong>{{ t.name }}</strong>
                  </td>
                  <td>
                    {{
                      session.tickets.filter((ticket) =>
                        ticket.tags.some((item) => item.key === t.key)
                      ).length
                    }}
                  </td>
                  <td>
                    <el-tag size="small" :type="t.enabled ? 'success' : 'info'">{{
                      t.enabled ? '启用' : '停用'
                    }}</el-tag>
                  </td>
                  <td>
                    <el-button text type="primary" @click="toggleTag(t)">{{
                      t.enabled ? '停用' : '启用'
                    }}</el-button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <el-empty v-if="!visibleTags.length" description="没有匹配的标签" />
        </section>
      </el-tab-pane>
    </el-tabs>
    <el-dialog
      v-model="personDialog"
      :title="'调整跟进职责 · ' + person"
      width="min(500px,94vw)"
      destroy-on-close
    >
      <form class="edit" @submit.prevent="savePerson">
        <label
          >来源渠道<select
            :value="assignment?.id"
            @change="chooseChannel(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="c in session.channels" :key="c.id" :value="c.id">
              {{ c.name }}{{ c.enabled ? '' : '（停用）' }}
            </option>
          </select></label
        >
        <label
          >跟进职责<select v-model="role" aria-label="跟进职责">
            <option value="default">默认跟进人</option>
            <option value="member">可选跟进人</option>
            <option value="none">不参与该渠道</option>
          </select></label
        >
        <label v-if="needsReplacement"
          >接替默认跟进人<select v-model="replacement" aria-label="接替默认跟进人" required>
            <option value="" disabled>选择接替人员</option>
            <option v-for="s in staff.filter((s) => s.name !== person)" :key="s.name">
              {{ s.name }}
            </option>
          </select></label
        >
        <p v-if="role === 'default' && assignment?.owner !== person">
          保存后，{{ person }} 将接替 {{ assignment?.owner }} 成为该渠道新单的默认跟进人。
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="action-row">
          <el-button @click="personDialog = false">取消</el-button
          ><el-button type="primary" native-type="submit">保存职责</el-button>
        </div>
      </form>
    </el-dialog>
    <el-dialog v-model="tagDialog" title="新增分类标签" width="min(440px,94vw)" destroy-on-close>
      <form class="edit" @submit.prevent="submitTag">
        <label
          >标签名称<input
            v-model.trim="tagName"
            maxlength="32"
            required
            placeholder="例如：退款进度"
        /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="action-row">
          <el-button @click="tagDialog = false">取消</el-button
          ><el-button type="primary" native-type="submit">保存标签</el-button>
        </div>
      </form>
    </el-dialog>
  </main>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import ChannelDirectory from './ChannelDirectory.vue'
import { staff } from './desk'
import { useFeedbackSession, type IntakeChannel } from './session'
import { tagKey } from './prototype'
const session = useFeedbackSession()
session.enter(useUserStore().username || 'demo')
const active = ref('channels')
const personQuery = ref(''),
  tagQuery = ref('')
const people = computed(() => staff.filter((s) => (s.name + s.team).includes(personQuery.value)))
const visibleTags = computed(() =>
  session.catalog.filter((t) => t.key.includes(tagKey(tagQuery.value)))
)
function responsibilities(name: string, defaults: boolean) {
  return (
    session.channels
      .filter((c) => c.members.includes(name) && (c.owner === name) === defaults)
      .map((c) => c.name + (c.enabled ? '' : '（停用）'))
      .join('、') || '—'
  )
}
const personDialog = ref(false),
  person = ref(''),
  assignment = ref<IntakeChannel>()
const role = ref<'member' | 'none' | 'default'>('none'),
  replacement = ref('')
const error = ref('')
const needsReplacement = computed(
  () => assignment.value?.owner === person.value && role.value !== 'default'
)
function chooseChannel(id: string) {
  const c = session.channels.find((c) => c.id === id)
  assignment.value = c
  role.value =
    c?.owner === person.value ? 'default' : c?.members.includes(person.value) ? 'member' : 'none'
  replacement.value = ''
  error.value = ''
}
function openPerson(name: string) {
  person.value = name
  chooseChannel((session.channels.find((c) => c.members.includes(name)) || session.channels[0]).id)
  personDialog.value = true
}
function savePerson() {
  const c = assignment.value
  if (!c) return
  const owner =
    role.value === 'default' ? person.value : needsReplacement.value ? replacement.value : c.owner
  const members = new Set(c.members)
  if (role.value === 'none') members.delete(person.value)
  else members.add(person.value)
  members.add(owner)
  error.value = session.saveChannel({ ...c, owner, members: [...members] }, c) || ''
  if (error.value) return
  personDialog.value = false
  ElMessage.success('跟进职责已保存')
}
const tagDialog = ref(false),
  tagName = ref('')
function newTag() {
  tagName.value = error.value = ''
  tagDialog.value = true
}
function submitTag() {
  error.value = session.saveCatalogTag(tagName.value) || ''
  if (error.value) return
  tagDialog.value = false
  tagQuery.value = ''
  ElMessage.success('标签已添加')
}
function toggleTag(tag: { key: string; name: string; enabled: boolean }) {
  const problem = session.saveCatalogTag(tag.name, !tag.enabled, tag.key)
  if (problem) ElMessage.error(problem)
}
</script>
<style scoped src="./module.css"></style>
<style scoped>
.management {
  height: 100%;
  box-sizing: border-box;
  overflow: auto;
  border: 0;
  border-radius: 0;
  padding: 24px clamp(16px, 3vw, 44px);
  background: var(--el-fill-color-lighter);
}
.management > header {
  padding: 0;
  border: 0;
}
h1 {
  margin: 0 0 16px;
  font-size: 25px;
}
.management :deep(.el-tabs__item) {
  font-size: 15px;
}
.management :deep(.el-tabs__header) {
  margin-bottom: 20px;
}
.directory {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  overflow: hidden;
}
.tools {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  flex-wrap: wrap;
}
.tools h2 {
  font-size: 18px;
}
.tools p,
.edit p {
  margin: 5px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.edit,
.edit label {
  display: grid;
  gap: 8px;
}
.edit {
  gap: 16px;
}
.edit input,
.edit select {
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  padding: 9px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  color: inherit;
  background: var(--el-bg-color);
}
.edit [role='alert'] {
  color: var(--el-color-danger);
}
.action-row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 760px) {
  .management {
    padding: 14px 10px;
  }
  .tools {
    padding: 14px;
  }
}
</style>
