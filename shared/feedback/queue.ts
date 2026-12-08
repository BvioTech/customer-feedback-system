import type { Ticket } from './prototype.ts'
export const views = ['全部工单', '待产品评审', '研发处理中', '已关闭'] as const
export type DeskView = (typeof views)[number]
export function inView(t: Ticket, v: DeskView) {
  return v === '全部工单' || (v === '待产品评审' && t.stage === '待评估') ||
    (v === '研发处理中' && t.stage === '研发修改') || (v === '已关闭' && t.stage === '已结案')
}
export function dueTime(t: Ticket) {
  if (t.awaitingInfo) return Date.parse(t.awaitingInfo.due)
  return t.target ? new Date(t.target.due).getTime() : t.deadline
}

export const workflowBuckets = {
  work: ['待办理'],
  inbox: ['已登记', '待产品评审', '研发处理中', '已关闭'],
  reviews: ['待产品评审', '已交研发', '不进入研发'],
  tasks: ['处理中', '已完成']
} as const

export type QueueName = keyof typeof workflowBuckets
