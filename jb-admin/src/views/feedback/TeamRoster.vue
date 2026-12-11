<template>
  <section class="roster" aria-label="团队与名册">
    <header>
      <div>
        <h2>团队与名册</h2>
        <p>成员来自飞书：登录即自动入册，也可以在「成员与提醒」里从通讯录导入。这里维护组、岗位和等级。</p>
      </div>
      <div class="head-actions">
        <el-button v-if="session.viewer?.admin" :loading="syncing" @click="syncAccounts">补齐已有账号</el-button>
        <el-button v-if="session.viewer?.admin" type="primary" @click="edit()">预创建成员</el-button>
      </div>
    </header>
    <div class="teams">
      <span v-for="team in teams" :key="team" class="team-chip">{{ team }} · {{ countOf(team) }}</span>
    </div>
    <table aria-label="成员名册">
      <thead>
        <tr>
          <th>姓名</th>
          <th>组</th>
          <th>岗位</th>
          <th>等级</th>
          <th>账号</th>
          <th v-if="session.viewer?.admin">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="person in session.roster" :key="person.id">
          <td data-label="姓名"><strong>{{ person.name }}</strong></td>
          <td data-label="组">{{ person.team }}</td>
          <td data-label="岗位">{{ person.job || '—' }}</td>
          <td data-label="等级">{{ person.grade }}</td>
          <td data-label="账号">
            <el-tag size="small" :type="session.activeStaff.includes(person.name) ? 'success' : 'info'">
              {{ session.activeStaff.includes(person.name) ? '已接入' : '待接入' }}
            </el-tag>
          </td>
          <td v-if="session.viewer?.admin" data-label="操作">
            <el-button text type="primary" @click="edit(person)">编辑</el-button>
            <el-button text type="danger" @click="remove(person)">移除</el-button>
          </td>
        </tr>
      </tbody>
    </table>
    <el-empty v-if="!session.roster.length" description="名册为空，先新增成员" />
    <el-dialog
      v-model="open"
      :title="original ? '编辑成员' : '新增成员'"
      width="min(440px,94vw)"
      append-to-body
      destroy-on-close
    >
      <form class="edit" @submit.prevent="save">
        <label>姓名<el-input v-model.trim="name" required maxlength="40" placeholder="飞书显示的姓名" /></label>
        <label>
          组
          <el-input v-model.trim="team" required maxlength="30" list="team-options" placeholder="例如：产品评估组" />
          <datalist id="team-options">
            <option v-for="item in teams" :key="item" :value="item" />
          </datalist>
        </label>
        <label>岗位<el-input v-model.trim="job" maxlength="30" placeholder="例如：产品经理" /></label>
        <label>
          等级
          <select v-model="grade" class="feedback-select">
            <option value="高级">高级</option>
            <option value="中级">中级</option>
            <option value="不限">不限</option>
          </select>
        </label>
        <small>姓名需与飞书姓名一致，登录或从通讯录导入时才会自动绑定。预创建用于人还没登录的情况；改名或移除前要先交接在跟工单。</small>
        <p v-if="error" role="alert">{{ error }}</p>
        <footer>
          <el-button @click="open = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="session.busy" :disabled="!name || !team">
            保存
          </el-button>
        </footer>
      </form>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '@/plugin/request'
import { useFeedbackSession } from './session'
import type { StaffMember } from '../../../../shared/feedback/staff.ts'

const session = useFeedbackSession()
const open = ref(false)
const error = ref('')
const name = ref('')
const team = ref('')
const job = ref('')
const grade = ref('高级')
const original = ref<StaffMember | undefined>()
const syncing = ref(false)

const teams = computed(() => [...new Set(session.roster.map((person) => person.team))])
function countOf(target: string) {
  return session.roster.filter((person) => person.team === target).length
}

function edit(person?: StaffMember) {
  original.value = person
  name.value = person?.name || ''
  team.value = person?.team || ''
  job.value = person?.job || ''
  grade.value = person?.grade || '高级'
  error.value = ''
  open.value = true
}

async function save() {
  const result = await session.perform(
    'staff',
    {
      name: name.value,
      team: team.value,
      job: job.value,
      grade: grade.value,
      ...(original.value ? { original: original.value } : {}),
    },
    [],
    (reason) => {
      error.value = reason
    },
  )
  if (result) {
    open.value = false
    ElMessage.success(original.value ? '已更新成员' : '已新增成员')
  }
}

async function syncAccounts() {
  syncing.value = true
  try {
    const result: any = await request({ url: '/feedback/staff-sync', method: 'post', data: {} })
    await session.load()
    ElMessage.success(`已补入 ${result?.created ?? 0} 人，名册共 ${result?.staff ?? 0} 人`)
  } catch (error: any) {
    ElMessage.error(error?.message || '补齐失败')
  } finally {
    syncing.value = false
  }
}

async function remove(person: StaffMember) {
  const transferTo = async () => {
    const options = session.roster.filter((p) => p.id !== person.id).map((p) => p.name).join('、')
    try {
      const { value } = await ElMessageBox.prompt(
        '该成员还有工单在跟进，请填写交接人（名册里的人员）：' + options,
        '指定交接人',
        { confirmButtonText: '交接并移除', cancelButtonText: '取消' }
      )
      return (value || '').trim()
    } catch {
      return ''
    }
  }
  try {
    await ElMessageBox.confirm(
      '移除后该成员不能再被指派工单，确认移除 ' + person.name + '？',
      '移除成员',
      { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  let result = await session.perform('staffRemove', { id: person.id }, [], () => {})
  if (!result) {
    const to = await transferTo()
    if (!to) return
    result = await session.perform('staffRemove', { id: person.id, transferTo: to }, [], (reason) => {
      ElMessage.error(reason)
    })
  }
  if (result) ElMessage.success('已移除 ' + person.name)
}
</script>
<style scoped>
.roster header,
.roster li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.roster h2 {
  margin: 0;
  font-size: 16px;
}
.roster p,
.roster small {
  color: var(--el-text-color-secondary);
  margin: 3px 0;
  font-size: 12px;
}
.teams {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}
.team-chip {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--el-fill-color-light);
  font-size: 12px;
}
.roster table {
  width: 100%;
  border-collapse: collapse;
}
.roster th,
.roster td {
  text-align: left;
  padding: 8px 6px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
}
.edit {
  display: grid;
  gap: 12px;
}
.edit label {
  display: grid;
  gap: 6px;
  font-size: 13px;
}
.edit footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
