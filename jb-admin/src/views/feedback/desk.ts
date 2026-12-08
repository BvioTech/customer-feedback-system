import type { Ticket } from './prototype'
export * from '../../../../shared/feedback/staff.ts'
export * from '../../../../shared/feedback/queue.ts'
import { dueTime } from '../../../../shared/feedback/queue.ts'
export function dueText(t: Ticket, now: number) {
  if (t.stage === '已结案') return t.resolution?.stoppedAt ? '已终止' : '已完成'
  const remaining = dueTime(t) - now
  const mins = Math.ceil(Math.abs(remaining) / 60000)
  const duration =
    Math.abs(mins) >= 60 ? Math.floor(Math.abs(mins) / 60) + ' 小时' : Math.abs(mins) + ' 分钟'
  if (t.awaitingInfo) return remaining < 0 ? '跟进已到期 · ' + duration : duration + '后跟进'
  return remaining < 0 ? '超时 ' + duration : '剩余 ' + duration
}
