<template>
  <main class="bench">
    <header class="heading">
      <div>
        <h1>反馈工作台</h1>
        <p>交互演练 · 使用示例记录，刷新后重置</p>
      </div>
      <el-button type="primary" @click="openIntake">登记反馈</el-button>
    </header>
    <div class="columns">
      <section class="queue panel" aria-label="反馈队列">
        <h2>
          反馈队列 <small>{{ filtered.length }}</small>
        </h2>
        <el-input
          v-model="search"
          clearable
          aria-label="搜索反馈"
          placeholder="搜索编号、标题或渠道"
        />
        <el-select v-model="filter" aria-label="按阶段筛选">
          <el-option v-for="item in filters" :key="item" :label="item" :value="item" />
        </el-select>
        <button
          v-for="item in filtered"
          :key="item.id"
          type="button"
          class="queue-row"
          :aria-pressed="selected?.id === item.id"
          @click="selectedId = item.id"
        >
          <span class="row-meta"
            ><span>{{ item.source }}</span
            ><span>{{ item.id }}</span></span
          >
          <strong>{{ item.title }}</strong>
          <span class="row-meta"
            ><span>{{ item.stage }}</span
            ><span>{{ item.team }}</span></span
          >
        </button>
        <el-empty v-if="!filtered.length" description="没有匹配的反馈" :image-size="48" />
      </section>

      <article v-if="selected" class="detail panel" aria-label="反馈详情">
        <div class="detail-head">
          <span>{{ selected.id }} · {{ selected.source }}</span
          ><el-tag>{{ selected.stage }}</el-tag>
        </div>
        <h2>{{ selected.title }}</h2>
        <blockquote>{{ selected.quote }}</blockquote>
        <dl>
          <div>
            <dt>当前责任部门</dt>
            <dd>{{ selected.team }}</dd>
          </div>
          <div>
            <dt>当前跟进人</dt>
            <dd>{{ selected.owner }}</dd>
          </div>
        </dl>
        <div v-if="selected.target" class="pending">
          待 {{ selected.target.team }} 接单 · {{ selected.target.job }} · {{ selected.target.grade
          }}<br />
          接单期限 {{ selected.target.due.replace('T', ' ') }}
        </div>
        <div class="buttons">
          <el-button
            v-for="(action, index) in availableActions(selected)"
            :key="action.label"
            :type="index === 0 ? 'primary' : 'default'"
            @click="openAction(action)"
            >{{ action.label }}</el-button
          >
        </div>
        <h3>
          处理记录 <small>{{ selected.logs.length }}</small>
        </h3>
        <ol class="timeline">
          <li v-for="(entry, i) in [...selected.logs].reverse()" :key="selected.logs.length - i">
            <div class="event-title">
              <strong>{{ entry.action }}</strong
              ><time>{{ entry.at }}</time>
            </div>
            <span>{{ entry.actor }}</span>
            <p>{{ entry.detail }}</p>
          </li>
        </ol>
      </article>
      <section v-else class="panel detail"><el-empty description="请选择一条反馈" /></section>
    </div>

    <el-dialog
      v-model="dialog"
      :title="activeAction?.label || '登记反馈'"
      width="min(560px, 94vw)"
      destroy-on-close
    >
      <form @submit.prevent="submit">
        <template v-if="activeAction">
          <label>经手人（演练）<input v-model.trim="actor" required maxlength="40" /></label>
          <label
            >{{ activeAction.prompt
            }}<textarea v-model.trim="note" required rows="3" maxlength="1200"></textarea>
          </label>
          <template v-if="activeAction.next === '待接单'">
            <label
              >期望接收方完成什么<input v-model.trim="expectedOutcome" required maxlength="200"
            /></label>
            <div class="form-grid">
              <label>接收部门<input v-model.trim="team" required /></label>
              <label>岗位类型<input v-model.trim="job" required /></label>
              <label>职级或资格<input v-model.trim="grade" required /></label>
              <label>接单期限<input v-model="due" type="datetime-local" required /></label>
            </div>
          </template>
        </template>
        <template v-else>
          <label
            >来源渠道<select v-model="channel">
              <option v-for="source in sources" :key="source">{{ source }}</option>
            </select></label
          >
          <label>反馈标题<input v-model.trim="title" required maxlength="100" /></label>
          <label
            >原始反馈<textarea v-model.trim="note" required rows="3" maxlength="1200"></textarea>
          </label>
        </template>
        <div class="buttons footer">
          <el-button @click="dialog = false">取消</el-button
          ><el-button type="primary" native-type="submit">保存记录</el-button>
        </div>
      </form>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { applyAction, availableActions, makeTicket, type Action } from './prototype'

const sources = ['客服会话', '邮件', '电话', '现场访谈']
const initial = [
  makeTicket(
    'FB-101',
    '批量导出后，退款日期错位',
    '客服会话',
    '导出上月的退款明细后，跨日订单的日期比页面晚一天。'
  ),
  makeTicket('FB-102', '月底对账时明细总额不一致', '邮件', '同一个账期，汇总和明细差了三笔退款。'),
  makeTicket('FB-103', '导出入口很难找到', '现场访谈', '每个月做对账，都要先问客服从哪里下载。')
]
const sample = initial[1]
applyAction(sample, availableActions(sample)[0], '林悦', '已核对账期，需运营复核三笔样本。', {
  stage: '业务分流',
  team: '结算运营组',
  job: '运营专员',
  grade: '不限',
  due: '2026-12-04T11:00',
  expectedOutcome: '核对三笔差额的归属账期'
})
const tickets = ref(initial)
const filters = [
  '全部阶段',
  '一线初筛',
  '待接单',
  '业务分流',
  '专项核实',
  '待评估',
  '研发修改',
  '测试复验',
  '待发布',
  '结果回传',
  '渠道回访',
  '已结案'
]
const selectedId = ref(initial[0].id)
const search = ref('')
const filter = ref('全部阶段')
const filtered = computed(() =>
  tickets.value.filter(
    (t) =>
      (filter.value === '全部阶段' || t.stage === filter.value) &&
      (t.title + t.id + t.source).toLowerCase().includes(search.value.trim().toLowerCase())
  )
)
const selected = computed(
  () => filtered.value.find((t) => t.id === selectedId.value) ?? filtered.value[0]
)
const dialog = ref(false)
const activeAction = shallowRef<Action>()
const note = ref('')
const actor = ref('')
const team = ref('')
const job = ref('')
const grade = ref('')
const due = ref('')
const expectedOutcome = ref('')
const title = ref('')
const channel = ref(sources[0])

watch(
  () => selected.value?.id,
  () => {
    dialog.value = false
  }
)
function openIntake() {
  activeAction.value = undefined
  title.value = ''
  note.value = ''
  channel.value = sources[0]
  dialog.value = true
}
function openAction(action: Action) {
  activeAction.value = action
  note.value = ''
  const current = selected.value
  actor.value =
    current?.stage === '待接单' || current?.owner.endsWith('值班') ? '' : current?.owner || ''
  team.value = selected.value?.stage === '业务分流' ? '技术支持组' : '业务运营组'
  job.value = selected.value?.stage === '业务分流' ? '支持工程师' : '运营专员'
  grade.value = '不限'
  due.value = ''
  expectedOutcome.value = ''
  dialog.value = true
}
function submit() {
  if (activeAction.value && selected.value) {
    const ticket = selected.value
    const target = ticket.stage === '业务分流' ? '专项核实' : '业务分流'
    if (
      !applyAction(ticket, activeAction.value, actor.value, note.value, {
        stage: target,
        team: team.value,
        grade: grade.value,
        job: job.value,
        due: due.value,
        expectedOutcome: expectedOutcome.value
      })
    )
      return
    filter.value = '全部阶段'
    selectedId.value = ticket.id
  } else {
    if (!title.value || !note.value) return
    const ticket = makeTicket(
      'FB-' + (101 + tickets.value.length),
      title.value,
      channel.value,
      note.value
    )
    tickets.value.unshift(ticket)
    search.value = ''
    filter.value = '全部阶段'
    selectedId.value = ticket.id
  }
  dialog.value = false
  ElMessage.success('已保存演练记录')
}
</script>

<style scoped>
.bench {
  height: calc(100% - 42px);
  overflow: auto;
  padding: 24px clamp(18px, 4vw, 56px) 42px;
  box-sizing: border-box;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-primary);
}
.heading,
.detail-head,
.row-meta,
.event-title,
.buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.heading,
.columns {
  max-width: 1220px;
  margin: 0 auto;
}
.heading {
  margin-bottom: 22px;
}
h1,
h2,
h3,
p,
blockquote,
dl,
dd {
  margin: 0;
}
.heading h1 {
  font-size: 26px;
  letter-spacing: 0.03em;
}
.heading p,
.row-meta,
.detail-head,
.timeline span,
.event-title time,
dt,
small {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.heading p {
  margin-top: 5px;
}
.columns {
  display: grid;
  grid-template-columns: minmax(240px, 0.82fr) minmax(360px, 1.7fr);
  gap: 20px;
  align-items: start;
}
.panel {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}
.queue {
  padding: 16px;
  display: grid;
  gap: 9px;
}
.queue h2,
.detail h3 {
  font-size: 16px;
}
.queue-row {
  text-align: left;
  display: grid;
  gap: 9px;
  padding: 14px;
  color: inherit;
  border: 1px solid var(--el-border-color-light);
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
}
.queue-row[aria-pressed='true'] {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.queue-row:hover {
  border-color: var(--el-color-primary);
}
.queue-row strong {
  font-size: 15px;
}
.detail {
  padding: clamp(18px, 2.5vw, 32px);
}
.detail h2 {
  margin: 12px 0;
  font-size: 23px;
}
.detail blockquote,
.pending {
  padding: 12px 15px;
  border-left: 3px solid var(--el-color-primary);
  background: var(--el-fill-color-light);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
dl,
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
dl {
  margin: 17px 0;
}
.detail dd {
  margin-top: 4px;
}
.buttons {
  justify-content: flex-start;
  flex-wrap: wrap;
  margin: 16px 0 22px;
}
.buttons :deep(.el-button) {
  margin-left: 0;
}
.timeline {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
}
.timeline li {
  border-left: 2px solid var(--el-border-color);
  padding: 0 0 14px 14px;
  overflow-wrap: anywhere;
}
.timeline p {
  margin-top: 4px;
  line-height: 1.5;
}
.event-title {
  justify-content: flex-start;
}
form label {
  display: grid;
  gap: 6px;
  margin-bottom: 12px;
}
form input,
form textarea,
form select {
  font: inherit;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  padding: 9px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  min-width: 0;
}
form textarea {
  resize: vertical;
}
.footer {
  justify-content: flex-end;
  margin: 12px 0 0;
}
@media (max-width: 760px) {
  .columns {
    grid-template-columns: 1fr;
  }
  .queue {
    max-height: 310px;
    overflow: auto;
  }
  .form-grid {
    grid-template-columns: 1fr;
  }
  .bench {
    padding: 16px 12px 50px;
  }
}
</style>
