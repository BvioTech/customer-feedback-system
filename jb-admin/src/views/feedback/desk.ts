import type { Ticket } from './prototype'
export * from '../../../../shared/feedback/staff.ts'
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
