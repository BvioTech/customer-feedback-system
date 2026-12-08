import { makeTicket, changeUrgency } from '../../shared/feedback/prototype.ts'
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
  // Legacy snapshots exercise journal replay independently of the active state machine.
  const pending = tickets[1]
  Object.assign(pending,{stage:'待接单',team:'渠道组',owner:'林悦',target:{
    stage:'业务分流',team:'业务运营组',job:'运营专员',grade:'不限',due:new Date(pending.deadline).toISOString(),expectedOutcome:'核对差异'
  }})
  const release = tickets[10]
  release.release = {version:'2.4.1',scope:'试点'}
  release.task = {id:'DEV-111',criteria:'保留门店编码',approvedBy:'何佳'}
  release.logs.push({action:'登记发布',actor:'孙昕',at:new Date().toISOString(),detail:'已发布',tier:3,
    timing:{version:1,stage:'结果回传',dueAt:release.deadline},
    flow:{from:{tier:3,stage:'待发布',team:'发布组',owner:'孙昕'},to:{tier:2,stage:'结果回传',team:'产品评估组',owner:'何佳'},reason:'已发布'}})
  changeUrgency(tickets[7],'urgent','陈禾','月结前需要导出')
  return tickets
}
