<template>
  <section class="module" aria-label="渠道与跟进人">
    <header>
      <div>
        <h2>{{ editing ? (existing ? '编辑渠道' : '新增渠道') : '渠道与跟进人' }}</h2>
        <p>默认跟进人负责这个渠道的新单；在办工单可以单独移交。</p>
      </div>
      <el-button v-if="!editing" type="primary" @click="start()">新增渠道</el-button>
    </header>
    <div v-if="!editing" class="scroll">
      <table>
        <thead>
          <tr>
            <th>渠道</th>
            <th>默认跟进人</th>
            <th>可选跟进人</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in session.channels" :key="c.id">
            <td>{{ c.name }}</td>
            <td>{{ c.owner }}</td>
            <td>{{ c.members.join('、') }}</td>
            <td>{{ c.enabled ? '启用' : '停用' }}</td>
            <td><el-button text type="primary" @click="start(c)">编辑</el-button></td>
          </tr>
        </tbody>
      </table>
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
        <legend>可选跟进人</legend>
        <div class="people">
          <label v-for="s in staff" :key="s.name"
            ><input v-model="draft.members" type="checkbox" :value="s.name" />{{ s.name
            }}<small>{{ s.team }}</small></label
          >
        </div>
      </fieldset>
      <label
        >默认跟进人<select v-model="draft.owner" aria-label="默认跟进人" required>
          <option value="" disabled>选择跟进人</option>
          <option v-for="name in draft.members" :key="name">{{ name }}</option>
        </select></label
      >
      <label class="enabled"
        ><input v-model="draft.enabled" type="checkbox" />允许新建工单使用此渠道</label
      >
      <p v-if="error" role="alert">{{ error }}</p>
      <div>
        <el-button @click="editing = false">取消编辑</el-button
        ><el-button type="primary" native-type="submit">保存渠道</el-button>
      </div>
    </form>
  </section>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { staff } from './desk'
import { useFeedbackSession, type IntakeChannel } from './session'
const session = useFeedbackSession()
const editing = ref(false),
  existing = ref<IntakeChannel>(),
  error = ref('')
const empty = (): IntakeChannel => ({ id: '', name: '', owner: '', members: [], enabled: true })
const draft = ref(empty())
function start(channel?: IntakeChannel) {
  draft.value = channel
    ? { ...channel, members: [...channel.members] }
    : { ...empty(), id: crypto.randomUUID() }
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
function save() {
  error.value = session.saveChannel(draft.value, existing.value) || ''
  if (error.value) return
  editing.value = false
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
.channel-form input:not([type='checkbox']),
.channel-form select {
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
  padding: 10px;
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
