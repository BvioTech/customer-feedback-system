import { assignable } from './desk'
import type { Ticket, LogEntry } from './prototype'

export function latest(t: Ticket, actions?: string[]) {
  return [...t.logs].reverse().find((e) => !actions || actions.includes(e.action))
}
export function reason(e?: LogEntry) {
  return e?.flow?.reason || e?.detail.split(' ｜ ')[0] || ''
}
export function ownerLabel(t: Ticket) {
  return t.team + ' · ' + (t.owner === t.team + '值班' ? '值班队列' : t.owner)
}
export function currentHandler(t: Ticket) {
  if (t.stage === '已结案') return '已结案，无待办'
  if (t.awaitingInfo) return t.awaitingInfo.collector + ' · 待补充材料'
  if (t.target) return t.target.member
    ? t.target.member + ' · 待接单'
    : t.target.team + ' · 待接单（未指定个人）'
  if (!t.owner || t.owner === t.team + '值班') return t.team + ' · 待分派'
  return t.owner
}
export function workRole(t: Ticket, person: string, team: string) {
  if (t.stage === '已结案') return ''
  if (t.awaitingInfo)
    return t.awaitingInfo.collector === person ? '待我补充' : t.owner === person ? '等候补充' : ''
  if (
    t.target &&
    (!t.target.member || t.target.member === person) &&
    assignable(t).some((s) => s.name === person)
  )
    return '待我接单'
  if (t.owner === person) return t.target ? '等待对方接单' : '由我办理'
  if (t.team === team && t.owner === team + '值班') return t.target ? '等待对方接单' : '部门值班'
  return ''
}
export function returnRoute(t: Ticket) {
  if (t.resolution?.stoppedAt) return t.resolution.actor + ' · 已终止'
  if (t.stage === '渠道回访') return t.source + ' · ' + t.contactOwner + ' 回访'
  if (t.stage === '已结案') return (t.resolution?.actor || t.owner) + ' · 已确认'
  if (t.stage === '结果回传')
    return t.returnPath
      .slice(0, t.returnStep + 1)
      .reverse()
      .join(' → ')
  return ownerLabel(t)
}
export const reviewSubmissions = ['提交产品评估', '提交评估', '仍有问题']
export const reviewActions = ['提交产品评估', '提交评估', '退回补证', '转业务处置', '批准进入研发']
export function reviewStatus(t: Ticket) {
  if (t.awaitingInfo) return '待补充'
  if (t.resolution?.stoppedAt) return '已终止'
  const action = latest(t, reviewActions)?.action
  return t.stage === '待评估'
    ? '待决定'
    : action === '退回补证'
      ? '待补证'
      : action === '批准进入研发'
        ? '已批准'
        : action === '转业务处置'
          ? '转业务处置'
          : '待决定'
}
export function rework(t: Ticket) {
  return (
    t.stage === '研发修改' &&
    ['退回研发', '原范围退回研发'].includes(
      latest(t, ['批准进入研发', '退回研发', '原范围退回研发'])?.action || ''
    )
  )
}
export function returnedDelivery(t: Ticket) {
  return (
    !['已结案', '渠道回访', '结果回传'].includes(t.stage) &&
    !!latest(t, ['仍有问题', '原范围退回研发'])
  )
}
