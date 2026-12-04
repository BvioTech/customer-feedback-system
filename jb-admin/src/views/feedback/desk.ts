import { attachMaterials } from './materials'
import {
  applyAction,
  markTag,
  changeUrgency,
  availableActions,
  makeTicket,
  currentTier,
  eventTime,
  type Ticket,
  type HandoffInput
} from './prototype'

export const staff = [
  { name: '林悦', team: '渠道组', job: '客服专员', grade: '高级' },
  { name: '陈禾', team: '渠道组', job: '客服专员', grade: '中级' },
  { name: '张宁', team: '结算运营组', job: '运营专员', grade: '高级' },
  { name: '许安', team: '结算运营组', job: '运营专员', grade: '中级' },
  { name: '周扬', team: '业务运营组', job: '运营专员', grade: '高级' },
  { name: '宋岚', team: '业务运营组', job: '运营专员', grade: '中级' },
  { name: '李辰', team: '技术支持组', job: '支持工程师', grade: '高级' },
  { name: '赵青', team: '技术支持组', job: '支持工程师', grade: '中级' },
  { name: '何佳', team: '产品评估组', job: '产品负责人', grade: '高级' },
  { name: '吴桐', team: '研发组', job: '开发工程师', grade: '高级' },
  { name: '罗敏', team: '测试组', job: '测试工程师', grade: '高级' },
  { name: '孙昕', team: '发布组', job: '发布负责人', grade: '高级' }
]
export function members(team: string, job?: string, grade?: string) {
  return staff.filter(
    (s) =>
      s.team === team &&
      (!job || s.job === job) &&
      (!grade || grade === '不限' || s.grade === grade)
  )
}
export function assignable(ticket: Ticket) {
  const target = ticket.target
  return target ? members(target.team, target.job, target.grade) : members(ticket.team)
}
export function assign(ticket: Ticket, member: string, operator: string) {
  if (
    ticket.awaitingInfo ||
    ticket.stage === '已结案' ||
    !assignable(ticket).some((s) => s.name === member)
  )
    return false
  const previous = ticket.target ? ticket.target.member || '部门队列' : ticket.owner
  if (ticket.target) ticket.target.member = member
  else ticket.owner = member
  ticket.logs.push({
    at: eventTime(),
    tier: currentTier(ticket),
    action: '人员指派',
    actor: operator,
    detail:
      previous +
      ' → ' +
      member +
      ' · ' +
      (ticket.target?.team || ticket.team) +
      (ticket.target ? ' ｜ 待本人接单，原经办人继续跟进' : '')
  })
  return true
}
export const views = [
  '全部工单',
  '待分流',
  '待补充',
  '待接单',
  '待评估',
  '待回访',
  '已关闭'
] as const
export type DeskView = (typeof views)[number]
export function inView(t: Ticket, v: DeskView) {
  if (v === '全部工单') return true
  if (t.awaitingInfo) return v === '待补充'
  if (v === '待补充') return false
  if (v === '待分流') return ['一线初筛', '业务分流', '专项核实'].includes(t.stage)
  if (v === '待接单') return t.stage === '待接单'
  if (v === '待评估') return t.stage === '待评估'
  if (v === '待回访') return t.stage === '渠道回访'
  return t.stage === '已结案'
}
export function dueTime(t: Ticket) {
  if (t.awaitingInfo) return Date.parse(t.awaitingInfo.due)
  return t.target ? new Date(t.target.due).getTime() : t.deadline
}
export function dueText(t: Ticket, now: number) {
  if (t.stage === '已结案') return t.resolution?.stoppedAt ? '已终止' : '已完成'
  const mins = Math.ceil((dueTime(t) - now) / 60000)
  const duration =
    Math.abs(mins) >= 60 ? Math.floor(Math.abs(mins) / 60) + ' 小时' : Math.abs(mins) + ' 分钟'
  if (t.awaitingInfo) return mins < 0 ? '跟进已到期 · ' + duration : duration + '后跟进'
  return mins < 0 ? '超时 ' + duration : '剩余 ' + duration
}
function seedStep(
  t: Ticket,
  label: string,
  actor: string,
  note: string,
  target?: HandoffInput & { collector?: string }
) {
  const action = availableActions(t).find((a) => a.label === label)
  if (!action || !applyAction(t, action, actor, note, target)) throw new Error('无效的演练阶段')
}
export function seedTickets() {
  const samples = [
    ['批量导出后，退款日期错位', '客服会话', '导出上月退款明细后，跨日订单的日期比页面晚一天。'],
    ['月底对账时明细总额不一致', '邮件', '同一个账期，汇总和明细差了三笔退款。'],
    ['导出入口很难找到', '现场访谈', '每个月做对账，都要先问客服从哪里下载。'],
    ['退款状态同步延迟', '电话', '退款到账后，明细页仍显示处理中。'],
    ['打印回单的抬头被截断', '客服会话', '较长的企业名称在打印时少了最后四个字。'],
    ['希望按门店保存对账筛选条件', '现场访谈', '每周都要手动选相同的十二家门店。'],
    ['新员工找不到历史账单', '邮件', '开通查询权限后仍看不到上个月的账单。'],
    ['下载明细时提示超时', '电话', '月底数据有两万行，重新下载仍然超时。'],
    ['夜间退款通知重复', '邮件', '同一笔退款在夜间收到了两封通知。'],
    ['门店切换后出现旧账期', '客服会话', '切到下一家门店后仍看到上一家账期。'],
    [
      '导出的门店编码丢失前导零',
      '电话',
      '财务同事在后台导出门店明细，用表格软件打开后，0018 变成了 18，0007 变成了 7。后台页面上还是完整的四位编码。\n\n我们试过重新下载，也请另一家门店导了一份。两份文件导入对账工具后都匹配不到门店，只能逐行手工补零。希望确认是导出文件的字段类型变了，还是导入时需要额外设置。'
    ],
    ['订阅日报的时间不正确', '邮件', '日报到达时间比设置的时间早了一小时。'],
    ['离线收银后出现重复小票', '电话', '断网恢复后，同一笔订单打印了两张小票。'],
    ['补发账单仍发到旧邮箱', '邮件', '重新设置了门店邮箱，补发账单时仍收到旧地址的投递回执。'],
    ['撤销订单后库存未还原', '客服会话', '撤销包含赠品的订单，主商品库存恢复了，赠品少了一件。'],
    [
      '找不到季度归档账单',
      '现场访谈',
      '新的财务同事只会看本月账单，不知道如何取回上一季度的归档记录。'
    ]
  ]
  const tickets = samples.map(([title, source, quote], i) =>
    makeTicket('FB-' + (101 + i), title, source, quote)
  )
  for (const [i, t] of tickets.entries()) {
    t.priority = i === 1 || i === 7 ? '高' : i === 5 ? '低' : '中'
    t.deadline = Date.now() + [4, 1, 5, 6, 12, 24, 2, -1, 6, 12, 4, 8, 5, 2, 9, 8][i] * 3600000
  }
  for (const i of [1, 3, 4, 5, 8, 9, 10, 12, 14, 15]) {
    const t = tickets[i]
    const due = new Date(t.deadline)
    const local = new Date(due.getTime() - due.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
    seedStep(t, '升级到业务组', t.owner, '已核对原渠道的操作记录，需业务人员核实。', {
      due: local,
      expectedOutcome: '核对业务场景并提供处理结论'
    })
    if (i === 1) continue
    seedStep(t, '接单', '周扬', '核对原始资料')
    if (i === 3) continue
    seedStep(t, '提交评估', '周扬', '多个环境复现，需确定处理范围')
    if (i === 12) {
      seedStep(t, '退回补证', '何佳', '缺少离线队列重试日志，请核对两张小票是否对应同一流水。')
      continue
    }
    if (i === 15) {
      seedStep(t, '转业务处置', '何佳', '归档查询已具备，由运营组补充操作指引并安排回访。')
      continue
    }
    if (i === 14) {
      const criteria = '撤销后主商品和赠品库存均恢复到下单前的数量'
      seedStep(t, '批准进入研发', '何佳', criteria)
      t.task = { id: 'DEV-115', criteria, approvedBy: '何佳' }
      seedStep(t, '提交复验', '吴桐', '已处理主商品与赠品的库存回滚')
      seedStep(t, '退回研发', '罗敏', '同一订单含两种赠品时，第二种仍少一件。')
      continue
    }
    if (i === 5 || i >= 8) {
      const criteria = [
        '重新登录后可恢复已保存的门店条件',
        '同一笔退款仅发送一次通知',
        '切换门店时重新加载账期',
        '导出编码与原始门店编码逐字一致'
      ][i === 5 ? 0 : i - 7]
      seedStep(t, '批准进入研发', '何佳', criteria)
      t.task = { id: 'DEV-' + t.id.slice(3), criteria, approvedBy: '何佳' }
      if (i >= 8) seedStep(t, '提交复验', '吴桐', '修改完成，按原反馈样本复验')
      if (i === 10) {
        seedStep(t, '退回研发', '罗敏', '重新导入导出文件时，门店编码 0018 仍显示为 18。')
        seedStep(t, '提交复验', '吴桐', '改用文本写入编码列，补测重新导入的场景。')
      }
      if (i >= 9) seedStep(t, '复验通过', '罗敏', criteria)
      if (i === 10) {
        t.release = { version: '2.4.1', scope: '试点门店 · Windows' }
        seedStep(t, '登记发布', '孙昕', '2.4.1 已在 Windows 试点门店生效')
        t.logs[t.logs.length - 1].release = { ...t.release }
      }
    }
  }
  seedStep(tickets[6], '登记处理办法', tickets[6].owner, '重新同步账号的账单读取权限后复测')
  seedStep(tickets[13], '登记处理办法', tickets[13].owner, '重新保存通知邮箱，补发一份账单。')
  seedStep(
    tickets[13],
    '仍有问题',
    tickets[13].contactOwner,
    '门店复测时仍投递到旧邮箱，请业务组核实补发任务读取的地址。'
  )
  tickets[4].context = {
    environment: '收银台打印长企业名称的退款回单。',
    impact: '两家试点门店需要手工补写抬头，财务无法直接归档。',
    expectation: '长企业名称自动换行，完整保留抬头。'
  }
  seedStep(tickets[11], '登记处理办法', tickets[11].owner, '更新订阅时区后重新发送日报')
  seedStep(tickets[11], '确认解决', tickets[11].contactOwner, '已按原时间收到日报')
  tickets[11].resolution = {
    category: '配置调整',
    evidence: '原邮件确认日报已按时收到',
    actor: tickets[11].contactOwner
  }
  // Spread the sample history over a shift so individual rounds can be read chronologically.
  markTag(tickets[0], '账单对账', '林悦')
  markTag(tickets[0], '账单对账', '张宁')
  markTag(tickets[7], '数据导出', '陈禾')
  changeUrgency(tickets[7], 'urgent', '陈禾', '门店需要在本次对账前取得明细。')
  const now = Date.now()
  const followUp = new Date(now + 90 * 60_000)
  seedStep(
    tickets[2],
    '请求补充',
    tickets[2].owner,
    '请提供门店账号看到的导航截图，标明平时查找导出入口的位置。',
    {
      collector: '林悦',
      due: new Date(followUp.getTime() - followUp.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
    }
  )
  for (const [index, ticket] of tickets.entries()) {
    const lastUpdate = now - (8 + index) * 60_000
    ticket.logs.forEach((entry, step) => {
      entry.at = eventTime(lastUpdate - (ticket.logs.length - 1 - step) * 45 * 60_000)
    })
  }
  const sample = tickets[10]
  attachMaterials(tickets[4], tickets[4].logs[0], '两家门店上报的打印对照结果。', [
    new File(
      ['案例 A：抬头末尾缺少四个字。\n案例 B：开启紧凑打印后缺少六个字。'],
      '回单打印核对.txt',
      { type: 'text/plain' }
    )
  ])
  sample.context = {
    environment: 'Windows 门店终端。导出月度明细，在表格软件中打开，再导入对账工具。',
    impact: '试点两家门店的月末核对转为手工处理。',
    expectation: '导出和重新导入后均保留四位门店编码。'
  }
  attachMaterials(sample, sample.logs[0], '电话回访后收到两家门店的脱敏样本。', [
    new File(['门店编码,页面值,导出后显示值\n0018,0018,18\n0007,0007,7\n'], '门店对照样本.csv', {
      type: 'text/csv'
    }),
    new File(
      [
        '现场操作记录\n1. 打开月度门店明细。\n2. 导出文件并在表格软件中打开。\n3. 重新导入后提示未匹配到门店。'
      ],
      '现场操作记录.txt',
      { type: 'text/plain' }
    )
  ])
  const retry = sample.logs.find((e) => e.action === '退回研发')
  if (retry)
    attachMaterials(sample, retry, '测试组复验时保留的导入结果。', [
      new File(['样本: 0018\n导入值: 18\n校验: 未匹配到门店\n'], '重新导入结果.log', {
        type: 'text/plain'
      })
    ])
  return tickets
}
