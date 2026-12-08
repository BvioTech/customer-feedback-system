<template>
  <section class="catalog" aria-label="产品目录">
    <header>
      <h2>产品目录</h2>
      <p>选择一个产品端，维护建单时可选的版本和系统。员工也可以填写现场遇到的新版本。</p>
    </header>
    <article v-for="end in productEnds" :key="end.id">
      <div class="title">
        <div>
          <strong>{{ end.label }}</strong
          ><code>{{ end.id }}</code>
        </div>
        <el-button v-if="session.viewer?.admin" text type="primary" @click="open(end.id)"
          >维护版本与系统</el-button
        >
      </div>
      <dl>
        <template v-if="end.id === 'device'"
          ><dt>硬件版本</dt>
          <dd>{{ format(end.id, 'hardwareVersions') }}</dd></template
        >
        <dt>{{ end.id === 'device' ? '固件版本' : '软件版本' }}</dt>
        <dd>{{ format(end.id, 'softwareVersions') }}</dd>
        <dt>系统及版本</dt>
        <dd>{{ format(end.id, 'systems') }}</dd>
      </dl>
    </article>
    <el-dialog
      v-model="editing"
      :title="'维护版本与系统 · ' + id"
      width="min(540px,94vw)"
      append-to-body
    >
      <form @submit.prevent="save">
        <p>每行填写一个可选值。</p>
        <label v-if="id === 'device'">硬件版本<textarea v-model="hardware" rows="3" /></label>
        <label
          >{{ id === 'device' ? '固件版本' : '软件版本' }}<textarea v-model="software" rows="3" />
        </label>
        <label>系统及版本<textarea v-model="systems" rows="3" /></label>
        <footer>
          <el-button @click="editing = false">取消</el-button
          ><el-button type="primary" native-type="submit" :loading="session.busy"
            >保存目录</el-button
          >
        </footer>
      </form>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { productEnds, type EndOptions, type ProductEnd } from './prototype'
import { useFeedbackSession } from './session'
const session = useFeedbackSession()
const id = ref<ProductEnd>('violoop-pc'),
  editing = ref(false)
const hardware = ref(''),
  software = ref(''),
  systems = ref('')
let original: EndOptions
function format(end: ProductEnd, key: keyof EndOptions) {
  return session.productDirectory[end][key].join('、') || '暂无预设，可在工单中填写'
}
function open(end: ProductEnd) {
  id.value = end
  original = session.productDirectory[end]
  hardware.value = original.hardwareVersions.join('\n')
  software.value = original.softwareVersions.join('\n')
  systems.value = original.systems.join('\n')
  editing.value = true
}
const lines = (s: string) =>
  s
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean)
async function save() {
  if (
    await session.perform('productOptions', {
      id: id.value,
      original,
      hardwareVersions: lines(hardware.value),
      softwareVersions: lines(software.value),
      systems: lines(systems.value)
    })
  )
    editing.value = false
}
</script>
<style scoped>
.catalog {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: var(--panel-radius);
}
header,
article {
  padding: 9px 16px;
}
h2,
p,
dl {
  margin: 0;
}
h2 {
  font-size: var(--workspace-section);
}
p,
dt,
code {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
header p {
  margin-top: 3px;
}
article {
  border-top: 1px solid var(--el-border-color-lighter);
}
.title,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
code {
  margin-left: 10px;
}
dl {
  display: grid;
  grid-template-columns: 78px 1fr;
  gap: 3px;
  margin-top: 4px;
  font-size: 13px;
}
dd {
  margin: 0;
  overflow-wrap: anywhere;
}
form,
label {
  display: grid;
  gap: 4px;
}
form {
  gap: 8px;
}
textarea {
  font: inherit;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  padding: 4px;
  border-radius: 5px;
}
footer {
  justify-content: flex-end;
}
</style>
