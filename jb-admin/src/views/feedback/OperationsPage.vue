<template>
  <section class="module" :aria-label="page === 'reports' ? '运营看板' : '渠道与组织配置'">
    <header>
      <div>
        <h2>{{ page === 'reports' ? '运营看板' : '渠道与组织配置' }}</h2>
        <p>
          {{
            page === 'reports'
              ? '指标按当前演练工单计算，选择指标可查看原单。'
              : '查看收件渠道、各组人员及三级流转规则。'
          }}
        </p>
      </div>
    </header>

    <template v-if="page === 'reports'">
      <div class="stat-grid">
        <button
          v-for="m in metrics"
          :key="m.name"
          class="metric"
          :aria-pressed="metric === m.name"
          @click="metric = m.name"
        >
          <span>{{ m.name }}</span
          ><strong>{{ session.tickets.filter(m.test).length }}</strong>
        </button>
      </div>
      <div class="filters">
        <strong>{{ metric }}</strong
        ><label
          >来源渠道
          <select v-model="channel">
            <option>全部渠道</option>
            <option v-for="c in session.channels" :key="c.name">{{ c.name }}</option>
          </select></label
        >
      </div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>原始反馈</th>
              <th>来源</th>
              <th>责任层级</th>
              <th>处理结果</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in metricRows" :key="t.id">
              <td>
                <button class="link" @click="$emit('open', t.id)">
                  {{ t.id }} · {{ t.title }}
                </button>
              </td>
              <td>{{ t.source }}</td>
              <td>{{ tierNames[currentTier(t)] }}</td>
              <td>{{ t.resolution?.category || t.stage }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-empty v-if="!metricRows.length" description="此范围内暂无工单" :image-size="48" />
    </template>
    <template v-else>
      <div class="filters">
        <button v-for="t in tabs" :key="t" :aria-pressed="tab === t" @click="tab = t">
          {{ t }}
        </button>
      </div>
      <div v-if="tab === '收件渠道'" class="scroll">
        <table>
          <thead>
            <tr>
              <th>渠道</th>
              <th>跟进人</th>
              <th>已收反馈</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in session.channels" :key="c.name">
              <td>{{ c.name }}</td>
              <td>{{ c.owner }}</td>
              <td>{{ session.tickets.filter((t) => t.source === c.name).length }}</td>
              <td><el-button size="small" @click="edit(c)">调整负责人</el-button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else-if="tab === '部门与岗位'" class="scroll">
        <table>
          <thead>
            <tr>
              <th>部门</th>
              <th>员工</th>
              <th>岗位</th>
              <th>任职等级</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in staff" :key="s.name">
              <td>{{ s.team }}</td>
              <td>{{ s.name }}</td>
              <td>{{ s.job }}</td>
              <td>{{ s.grade }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="scroll">
        <table>
          <thead>
            <tr>
              <th>责任层级</th>
              <th>办理范围</th>
              <th>流转条件</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rule in rules" :key="rule[0]">
              <td>{{ rule[0] }}</td>
              <td>{{ rule[1] }}</td>
              <td>{{ rule[2] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <el-dialog v-model="dialog" title="调整渠道负责人" width="min(420px,92vw)">
      <form @submit.prevent="save">
        <label
          >{{ editing }} · 新登记反馈的跟进人<select v-model="owner">
            <option v-for="s in staff.filter((p) => p.team === '渠道组')" :key="s.name">
              {{ s.name }}
            </option>
          </select></label
        >
        <div class="footer">
          <el-button @click="dialog = false">取消</el-button
          ><el-button native-type="submit" type="primary">保存配置</el-button>
        </div>
      </form>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { ref, computed } from 'vue'
import { useFeedbackSession } from './session'
import { staff, dueTime } from './desk'
import { currentTier, tierNames, type Ticket } from './prototype'
defineProps<{ page: 'settings' | 'reports' }>()
defineEmits<{ open: [id: string] }>()
const session = useFeedbackSession()
const metric = ref('全部反馈'),
  channel = ref('全部渠道')
const metrics: { name: string; test: (t: Ticket) => boolean }[] = [
  { name: '全部反馈', test: () => true },
  { name: '未结超时', test: (t) => t.stage !== '已结案' && dueTime(t) < Date.now() },
  { name: '已批准研发', test: (t) => !!t.task },
  { name: '待验收回访', test: (t) => ['结果回传', '渠道回访'].includes(t.stage) },
  { name: '已关闭', test: (t) => t.stage === '已结案' }
]
const metricRows = computed(() =>
  session.tickets.filter(
    (t) =>
      metrics.find((m) => m.name === metric.value)!.test(t) &&
      (channel.value === '全部渠道' || t.source === channel.value)
  )
)
const tabs = ['收件渠道', '部门与岗位', '流转规则'],
  tab = ref(tabs[0])
const rules = [
  ['一级 · 渠道', '收件、初筛、补问、原渠道回访', '已有办法可直接回访；需深入分析则交二级'],
  [
    '二级 · 业务',
    '归并、专项协查、评估与交付验收',
    '批准范围和验收标准后进入三级；验收不通过退回原任务'
  ],
  ['三级 · 研发', '修复、测试、发布', '发布生效后回二级验收，再由一级回访']
]
const editing = ref(''),
  owner = ref(''),
  dialog = ref(false)
function edit(c: { name: string; owner: string }) {
  editing.value = c.name
  owner.value = c.owner
  dialog.value = true
}
function save() {
  const c = session.channels.find((c) => c.name === editing.value)
  if (c) c.owner = owner.value
  dialog.value = false
}
</script>
<style scoped src="./module.css"></style>
