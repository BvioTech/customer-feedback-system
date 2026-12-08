import { deadlineFor, defaultWorkflow, type TimedStage } from './workflow.ts'
import type { FeedbackContext, MaterialBatch } from './materials.ts'
export type Stage =
  | '一线初筛'
  | '待接单'
  | '业务分流'
  | '专项核实'
  | '待评估'
  | '研发修改'
  | '测试复验'
  | '待发布'
  | '待确认发布结果'
  | '结果回传'
  | '渠道回访'
  | '已结案'
type DecisionStage = '一线初筛' | '业务分流' | '专项核实' | '待评估'
export type Destination = '业务分流' | '专项核实'
export const intakeChannels = [
  { id: 'chat', name: '客服会话', owner: '林悦' },
  { id: 'email', name: '邮件', owner: '陈禾' },
  { id: 'phone', name: '电话', owner: '林悦' },
  { id: 'visit', name: '现场访谈', owner: '陈禾' }
] as const
export function handoffRoute(stage: Stage, policy = defaultWorkflow()) {
  if (stage === '一线初筛')
    return { stage: '业务分流' as const, job: '运营专员', ...policy.handoffs[stage] }
  if (stage === '业务分流')
    return { stage: '专项核实' as const, job: '支持工程师', ...policy.handoffs[stage] }
}
export type HandoffInput = { due: string; expectedOutcome?: string; member?: string }
export type Tier = 1 | 2 | 3
export const urgencyNames = {
  unassessed: '待判断',
  routine: '常规',
  urgent: '紧急',
  critical: '非常紧急'
} as const
export type Urgency = keyof typeof urgencyNames
export interface TicketTag {
  name: string
  key: string
  authors: string[]
}
export function tagKey(name: string) {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}
export const tierNames: Record<Tier, string> = { 1: '客服建单', 2: '产品评审', 3: '研发处理' }
const stageTier: Record<Exclude<Stage, '待接单'>, Tier> = {
  一线初筛: 1,
  渠道回访: 1,
  已结案: 1,
  业务分流: 2,
  专项核实: 2,
  待评估: 2,
  结果回传: 2,
  研发修改: 3,
  测试复验: 3,
  待确认发布结果: 3,
  待发布: 3
}
export function currentTier(t: Ticket): Tier {
  // Pending assignments still belong to their sender until accepted.
  if (t.stage === '待接单') return t.target?.stage === '专项核实' ? 2 : 1
  return stageTier[t.resolution?.closedFrom || t.resolution?.stoppedAt || t.stage]
}
export interface LogEntry {
  timing?: { version: number; stage: TimedStage; dueAt: number }
  release?: { version: string; scope: string }
  materialId?: string
  recordedBy?: string
  at: string
  action: string
  actor: string
  detail: string
  tier?: Tier
  flow?: {
    from: Responsibility
    to: Responsibility
    reason: string
    request?: Ticket['target']
  }
}
export interface Responsibility {
  stage: Stage
  tier: Tier
  team: string
  owner: string
}
export function responsibility(t: Ticket): Responsibility {
  return { stage: t.stage, tier: currentTier(t), team: t.team, owner: t.owner }
}
export function eventTime(timestamp = Date.now()) {
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
}
export const productTypes = ['待确认', '软件', '硬件', '软硬件联动'] as const
export const feedbackKinds = ['待判断', '缺陷（Bug）', '新增功能', '功能改进'] as const
export const productEnds = [
  { id: 'violoop-pc', label: '桌面端' },
  { id: 'device', label: '设备端' },
  { id: 'mobile', label: '移动端' }
] as const
export type ProductEnd = (typeof productEnds)[number]['id']
export interface EndEnvironment {
  id: ProductEnd
  system: string
  softwareVersion: string
  hardwareVersion: string
}
export interface EndOptions {
  systems: string[]
  softwareVersions: string[]
  hardwareVersions: string[]
}
export type ProductDirectory = Record<ProductEnd, EndOptions>
export function defaultDirectory(): ProductDirectory {
  const empty = (): EndOptions => ({ systems: [], softwareVersions: [], hardwareVersions: [] })
  return {
    'violoop-pc': { ...empty(), systems: ['Windows', 'macOS', 'Linux'] },
    device: empty(),
    mobile: { ...empty(), systems: ['iOS', 'Android'] }
  }
}
export function environmentSummary(e: EndEnvironment) {
  const parts = [e.id, (e.id === 'device' ? '固件 ' : '软件 ') + (e.softwareVersion || '待补充')]
  if (e.id === 'device') parts.push('硬件 ' + (e.hardwareVersion || '待补充'))
  parts.push('系统 ' + (e.system || '待补充'))
  return parts.join(' · ')
}
export interface ProductFeedback {
  targets?: EndEnvironment[]
  type: (typeof productTypes)[number]
  kind: (typeof feedbackKinds)[number]
  name: string
  softwareVersion: string
  model: string
  firmware: string
}
export function blankProduct(): ProductFeedback {
  return { type: '待确认', kind: '待判断', name: '', softwareVersion: '', model: '', firmware: '' }
}
export function isFeature(p?: ProductFeedback) {
  return p?.kind === '新增功能' || p?.kind === '功能改进'
}
export function productSummary(p?: ProductFeedback) {
  if (!p) return ''
  return [...(p.targets || []).map(environmentSummary), p.name, p.type !== '待确认' && p.type, p.kind !== '待判断' && p.kind,
    p.softwareVersion && '软件 ' + p.softwareVersion, p.model, p.firmware && '固件 ' + p.firmware]
    .filter(Boolean).join(' · ')
}
export interface Ticket {
  revision?: number
  summary?: boolean
  attachmentCount?: number
  feishuSource?: { kind?: 'base'; url: string; base: string; table: string; record: string; fingerprint: string }
    | { kind: 'docx'; url: string; document: string; revision: number; fingerprint: string }
  product?: ProductFeedback
  channelId?: string
  context?: FeedbackContext
  materials?: MaterialBatch[]
  id: string
  priority: '高' | '中' | '低'
  urgency: Urgency
  tags: TicketTag[]
  contactOwner: string
  deadline: number
  task?: { id: string; criteria: string; approvedBy: string }
  release?: { version: string; scope: string }
  awaitingInfo?: { question: string; collector: string; due: string }
  resolution?: {
    category: string
    evidence: string
    actor: string
    closedFrom?: '待确认发布结果' | '研发修改'
    stoppedAt?: DecisionStage
    duplicateOf?: string
  }
  title: string
  source: string
  quote: string
  stage: Stage
  owner: string
  team: string
  target?: {
    stage: Destination
    team: string
    job: string
    grade: string
    due: string
    expectedOutcome: string
    member?: string
  }
  returnPath: string[]
  returnStep: number
  logs: LogEntry[]
}
export interface Action {
  label: string
  next?: Stage
  prompt: string
  assignee?: string
}
export function validateTagName(name: string) {
  const display = name.normalize('NFKC').trim().replace(/\s+/gu, ' ')
  const key = tagKey(display)
  if (!key || display.length > 32) return '请输入 1 至 32 个字的标签'
  if (
    Object.values(urgencyNames).some((label) => label === display) ||
    Object.keys(urgencyNames).includes(key)
  )
    return '请用紧急程度字段记录这个等级'
}
export function markTag(ticket: Ticket, name: string, actor: string) {
  const error = validateTagName(name)
  if (error) return error
  const display = name.normalize('NFKC').trim().replace(/\s+/gu, ' ')
  const key = tagKey(display)
  let tag = ticket.tags.find((item) => item.key === key)
  if (tag?.authors.includes(actor)) return '你已经标记过这个标签'
  if (!tag) {
    tag = { name: display, key, authors: [] }
    ticket.tags.push(tag)
  }
  tag.authors.push(actor)
  ticket.logs.push({
    action: '添加分类标签',
    actor,
    at: eventTime(),
    tier: currentTier(ticket),
    detail: '标记为「' + tag.name + '」'
  })
}
export function withdrawTag(ticket: Ticket, key: string, actor: string) {
  const tag = ticket.tags.find((item) => item.key === key)
  if (!tag?.authors.includes(actor)) return
  tag.authors = tag.authors.filter((name) => name !== actor)
  if (!tag.authors.length) ticket.tags = ticket.tags.filter((item) => item.key !== key)
  ticket.logs.push({
    action: '撤回分类标签',
    actor,
    at: eventTime(),
    tier: currentTier(ticket),
    detail: '撤回自己对「' + tag.name + '」的标记'
  })
}
export function changeUrgency(ticket: Ticket, next: Urgency, actor: string, reason: string) {
  if (ticket.urgency === next || !reason.trim()) return
  const previous = ticket.urgency
  ticket.urgency = next
  ticket.logs.push({
    action: '调整紧急程度',
    actor,
    at: eventTime(),
    tier: currentTier(ticket),
    detail: urgencyNames[previous] + ' → ' + urgencyNames[next] + '。' + reason.trim()
  })
}
export function stageLabel(t: Ticket) {
  if (t.stage === '待评估') return '待产品评审'
  if (t.stage === '研发修改') return '研发处理中'
  if (t.resolution?.duplicateOf) return '重复登记'
  if (t.resolution?.category === '评审不通过') return '不进入研发'
  return t.resolution?.stoppedAt ? '已终止' : t.stage
}
const approve: Action = { label: '批准进入研发', next: '研发修改', assignee: '研发组', prompt: '处理需求与预期结果' }
const decline: Action = { label: '不进入研发', next: '已结案', prompt: '不进入研发的原因' }
const finish: Action = { label: '完成并关闭', next: '已结案', prompt: '处理结果' }

export function availableActions(ticket: Ticket): Action[] {
  if (ticket.stage === '待评估') return [approve, decline]
  if (ticket.stage === '研发修改') return [finish]
  return []
}

export function makeTicket(
  id: string,
  title: string,
  source: string,
  quote: string,
  channel: { id: string; owner: string } | undefined = intakeChannels.find((c) => c.name === source),
  policy = defaultWorkflow()
): Ticket {
  const owner = channel?.owner || '林悦'
  const deadline = deadlineFor(policy, '待评估')
  return {
    id,
    priority: '中',
    urgency: 'unassessed',
    tags: [],
    contactOwner: owner,
    channelId: channel?.id,
    deadline,
    title,
    source,
    quote,
    stage: '待评估',
    owner: '产品评估组值班',
    team: '产品评估组',
    returnPath: ['渠道组'],
    returnStep: 0,
    logs: [
      {
        at: eventTime(),
        tier: 1,
        action: '收件登记',
        timing: { version: policy.version, stage: '待评估', dueAt: deadline },
        actor: owner + ' · 渠道组',
        detail: source + ' · 建单后进入产品评审',
        flow: { from: { stage: '一线初筛', tier: 1, team: '渠道组', owner },
          to: { stage: '待评估', tier: 2, team: '产品评估组', owner: '产品评估组值班' }, reason: '客服建单，交产品评审' }
      }
    ]
  }
}

export function applyAction(ticket: Ticket, action: Action, actor: string, note: string, policy = defaultWorkflow()) {
  if (!availableActions(ticket).includes(action) || !action.next || !actor.trim() || !note.trim()) return false
  const from = responsibility(ticket)
  ticket.stage = action.next
  if (action === approve) {
    ticket.team = '研发组'
    ticket.owner = '研发组值班'
    ticket.deadline = deadlineFor(policy, '研发修改')
  } else {
    ticket.owner = actor
    ticket.resolution = action === decline
      ? { category: '评审不通过', evidence: note, actor, stoppedAt: '待评估' }
      : { category: '研发完成', evidence: note, actor, closedFrom: '研发修改' }
  }
  ticket.logs.push({
    at: eventTime(), tier: from.tier, actor, action: action.label, detail: note,
    flow: { from, to: responsibility(ticket), reason: note },
    ...(ticket.stage === '研发修改' && { timing: { version: policy.version, stage: ticket.stage, dueAt: ticket.deadline } })
  })
  return true
}
