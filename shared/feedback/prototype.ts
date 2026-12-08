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
export const tierNames: Record<Tier, string> = { 1: '一级初筛', 2: '二级分析评估', 3: '三级研发' }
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
    closedFrom?: '待确认发布结果'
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
const askInfo: Action = { label: '请求补充', prompt: '需要补充什么材料' }
const receiveInfo: Action = { label: '登记补充结果', prompt: '收到的材料或答复' }
const duplicate: Action = {
  label: '标记重复登记',
  next: '已结案',
  prompt: '判定为同一次反馈的依据'
}
export function duplicateCandidates(ticket: Ticket, tickets: Ticket[]) {
  if (tickets.some((t) => t.resolution?.duplicateOf === ticket.id)) return []
  return tickets.filter((t) => t.id !== ticket.id && !t.resolution?.duplicateOf)
}
const stopAction: Action = { label: '终止并关闭', next: '已结案', prompt: '终止原因' }
function isDecisionStage(stage: Stage): stage is DecisionStage {
  return stage === '一线初筛' || stage === '业务分流' || stage === '专项核实' || stage === '待评估'
}
export function stageLabel(t: Ticket) {
  if (t.awaitingInfo) return '待补充'
  if (t.resolution?.duplicateOf) return '重复登记'
  return t.resolution?.stoppedAt ? '已终止' : t.stage
}
const actions: Record<Stage, Action[]> = {
  一线初筛: [
    { label: '提交产品评估', next: '待评估', assignee: '产品评估组', prompt: '初筛结论：已确认的问题或需求、影响和依据' },
    { label: '升级到业务组', next: '待接单', prompt: '分析依据与升级原因' },
    { label: '登记处理办法', next: '渠道回访', prompt: '给客户的操作办法' }
  ],
  待接单: [{ label: '接单', next: '业务分流', prompt: '接单后的排查计划' }],
  业务分流: [
    { label: '提交评估', next: '待评估', prompt: '影响范围与待评事项', assignee: '产品评估组' },
    { label: '请二级专项协查', next: '待接单', prompt: '需要同级协查的证据及原因' }
  ],
  专项核实: [
    { label: '提交评估', next: '待评估', prompt: '复现条件与核实结论', assignee: '产品评估组' }
  ],
  待评估: [
    { label: '批准进入研发', next: '研发修改', prompt: '批准理由与验收标准', assignee: '研发组' },
    { label: '退回补证', next: '业务分流', prompt: '缺少什么证据，需要谁补充' },
    { label: '转业务处置', next: '结果回传', prompt: '决定依据与业务处理建议' }
  ],
  研发修改: [
    { label: '交付已验证修复', next: '待确认发布结果', prompt: '修复内容、验证结果与交付说明' },
    { label: '提交复验', next: '测试复验', prompt: '修改内容与复验方法', assignee: '测试组' }
  ],
  测试复验: [
    { label: '复验通过', next: '待发布', prompt: '环境、步骤与测试结果', assignee: '发布组' },
    { label: '退回研发', next: '研发修改', prompt: '仍然失败的场景', assignee: '研发组' }
  ],
  待发布: [{ label: '登记发布', next: '待确认发布结果', prompt: '实际版本、适用范围与验证步骤' }],
  待确认发布结果: [
    { label: '确认并关闭', next: '已结案', prompt: '发布结果与确认依据' },
    { label: '退回研发', next: '研发修改', prompt: '发布后仍存在的问题', assignee: '研发组' }
  ],
  结果回传: [{ label: '回传下一节点', next: '结果回传', prompt: '本节点的验收结论与交接说明' }],
  渠道回访: [
    { label: '确认解决', next: '已结案', prompt: '原渠道回访情况与确认依据' },
    { label: '仍有问题', next: '业务分流', prompt: '复测环境、失败现象与下一步' }
  ],
  已结案: []
}
const returnToEngineering: Action = {
  label: '原范围退回研发',
  next: '研发修改',
  prompt: '对照已批准的验收标准，哪些场景仍然失败？',
  assignee: '研发组'
}
export function availableActions(ticket: Ticket, person?: string, policy = defaultWorkflow()) {
  if (ticket.awaitingInfo) {
    const options: Action[] = []
    if (!person || ticket.awaitingInfo.collector === person) options.push(receiveInfo)
    if (!person || ticket.owner === person) options.push(duplicate, stopAction)
    return options
  }
  const options = [...actions[ticket.stage]]
  if (ticket.task && (ticket.stage === '结果回传' || ticket.stage === '业务分流'))
    options.push(returnToEngineering)
  if (isDecisionStage(ticket.stage)) options.push(askInfo, duplicate, stopAction)
  return options.filter(option => !policy.disabledBranches.includes(option.label))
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
  const deadline = deadlineFor(policy, '一线初筛')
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
    stage: '一线初筛',
    owner,
    team: '渠道组',
    returnPath: ['渠道组'],
    returnStep: 0,
    logs: [
      {
        at: eventTime(),
        tier: 1,
        action: '收件登记',
        timing: { version: policy.version, stage: '一线初筛', dueAt: deadline },
        actor: owner + ' · 渠道组',
        detail: source + ' · 已登记原始反馈'
      }
    ]
  }
}

export function applyAction(
  ticket: Ticket,
  action: Action,
  actor: string,
  note: string,
  input?: HandoffInput & { admin?: boolean; collector?: string; originalId?: string; tickets?: Ticket[]; activeStaff?: string[] },
  policy = defaultWorkflow()
) {
  if (!availableActions(ticket, input?.admin ? undefined : actor.trim(), policy).includes(action) || !actor.trim() || !note.trim()) return false
  const previousTeam = ticket.team
  const from = responsibility(ticket)
  if (action === askInfo || action === receiveInfo) {
    const waiting = ticket.awaitingInfo
    let detail: string
    if (action === askInfo) {
      if (!input?.collector?.trim() || !(Date.parse(input.due) > Date.now())) return false
      ticket.owner = actor.trim()
      ticket.awaitingInfo = {
        question: note.trim(),
        collector: input.collector.trim(),
        due: input.due
      }
      detail =
        '待补材料：' +
        note.trim() +
        '。跟进人：' +
        input.collector +
        '。下次跟进：' +
        eventTime(Date.parse(input.due))
    } else {
      if (!waiting) return false
      detail =
        '针对「' +
        waiting.question +
        '」收到：' +
        note.trim() +
        '。交回' +
        ticket.owner +
        '继续' +
        ticket.stage
      delete ticket.awaitingInfo
    }
    ticket.logs.push({
      action: action.label,
      actor: actor.trim(),
      tier: from.tier,
      at: eventTime(),
      detail,
      ...(action === askInfo && ticket.awaitingInfo && { timing: { version: policy.version, stage: '待补充' as const, dueAt: Date.parse(ticket.awaitingInfo.due) } }),
      flow: { from, to: responsibility(ticket), reason: detail }
    })
    return true
  }
  let original: Ticket | undefined
  if (action === duplicate) {
    original = duplicateCandidates(ticket, input?.tickets || []).find(
      (t) => t.id === input?.originalId
    )
    if (!original) return false
  }
  let request = ticket.stage === '待接单' ? ticket.target : undefined
  const fromTier = currentTier(ticket)
  if (!action.next) return false
  let destination = action.next
  let nextTeam = action.assignee || previousTeam
  let detail = note.trim()
  if (destination === '待接单') {
    const route = handoffRoute(ticket.stage, policy)
    if (!route || !input?.due) return false
    const target = {
      ...route,
      member: input.member,
      due: input.due,
      expectedOutcome: input.expectedOutcome?.trim() || route.expectedOutcome
    }
    ticket.target = target
    request = target
    detail +=
      ' ｜ ' +
      previousTeam +
      ' → ' +
      target.team +
      ' · ' +
      target.job +
      ' · ' +
      target.grade +
      ' ｜ 接单期限 ' +
      eventTime(Date.parse(target.due)) +
      ' ｜ 期望产出 ' +
      target.expectedOutcome
  } else if (ticket.stage === '待接单') {
    if (!ticket.target || (!input?.admin && ticket.target.member && ticket.target.member !== actor.trim()))
      return false
    destination = ticket.target.stage
    nextTeam = ticket.target.team
    detail +=
      ' ｜ 实际接单 ' +
      actor +
      ' · ' +
      nextTeam +
      ' ｜ 目标岗位 ' +
      ticket.target.job +
      ' / ' +
      ticket.target.grade
    ticket.returnPath.push(nextTeam)
    ticket.target = undefined
  } else if (destination === '待评估') {
    ticket.returnPath.push(nextTeam)
  } else if (destination === '业务分流' && ticket.returnPath[1] === '产品评估组') {
    // On the direct route the original channel supplies evidence and product handles reevaluation.
    if (ticket.stage === '待评估') {
      ticket.returnPath.pop()
      destination = '一线初筛'
      nextTeam = ticket.returnPath[0]
    } else {
      destination = '待评估'
      nextTeam = '产品评估组'
    }
  } else if (destination === '业务分流') {
    if (ticket.stage === '待评估') ticket.returnPath.pop()
    if (ticket.stage === '渠道回访')
      ticket.returnPath = [ticket.returnPath[0], ticket.returnPath[1] || policy.handoffs['一线初筛'].team]
    nextTeam = ticket.returnPath[ticket.returnPath.length - 1] || policy.handoffs['一线初筛'].team
    if (ticket.returnPath.length > 2) destination = '专项核实'
  } else if (destination === '结果回传') {
    ticket.returnStep =
      action.label === '转业务处置'
        ? Math.max(ticket.returnPath.length - 2, 0)
        : ticket.stage === '结果回传'
          ? Math.max(ticket.returnStep - 1, 0)
          : ticket.returnPath.length - 1
    nextTeam = ticket.returnPath[ticket.returnStep]
    if (ticket.returnStep === 0) destination = '渠道回访'
  }
  if ((action === stopAction || original) && isDecisionStage(ticket.stage)) {
    delete ticket.awaitingInfo
    ticket.resolution = {
      category: original ? '重复登记' : '终止关闭',
      evidence: note.trim(),
      actor: actor.trim(),
      stoppedAt: ticket.stage,
      duplicateOf: original?.id
    }
  }
  if (action.label === '确认并关闭' && ticket.stage === '待确认发布结果')
    ticket.resolution = { category: '版本修复', evidence: note.trim(), actor: actor.trim(), closedFrom: '待确认发布结果' }
  const event: LogEntry = {
    at: eventTime(),
    action: action.label,
    actor: actor.trim() + ' · ' + (ticket.stage === '待接单' ? nextTeam : previousTeam),
    detail:
      detail +
      ' ｜ ' +
      ticket.stage +
      ' → ' +
      destination +
      (nextTeam !== previousTeam ? ' · ' + nextTeam : '') +
      ' ｜ ' +
      tierNames[fromTier] +
      ' → ' +
      tierNames[
        (ticket.resolution?.stoppedAt || ticket.resolution?.closedFrom)
          ? fromTier
          : destination === '待接单'
            ? 2
            : stageTier[destination]
      ]
  }
  if (destination !== '待接单')
    ticket.owner =
      nextTeam === previousTeam || ticket.stage === '待接单' ? actor.trim() : nextTeam + '值班'
  if (action.label === '转业务处置' && destination === '结果回传') {
    const submission = [...ticket.logs].reverse().find(e => e.flow?.from.team === nextTeam && e.flow.to.stage === '待评估')
    const handler = submission?.actor.split(' · ')[0]
    if (handler && (!input?.activeStaff || input.activeStaff.includes(handler))) ticket.owner = handler
  }
  if (destination === '渠道回访' || destination === '一线初筛') ticket.owner = ticket.contactOwner
  ticket.team = nextTeam
  ticket.stage = destination
  const to = responsibility(ticket)
  event.tier = from.stage === '待接单' ? to.tier : from.tier
  event.flow = { from, to, reason: note.trim(), request: request ? { ...request } : undefined }
  if (original) {
    event.flow.reason = note.trim() + '。原单 ' + original.id
    original.logs.push({
      action: '关联重复登记',
      actor: event.actor,
      tier: currentTier(original),
      at: event.at,
      detail: ticket.id + ' · ' + note.trim()
    })
  }
  if (destination !== '已结案') {
    ticket.deadline = destination === '待接单' && ticket.target
      ? Date.parse(ticket.target.due) : deadlineFor(policy, destination)
    event.timing = { version: policy.version, stage: destination, dueAt: ticket.deadline }
  }
  ticket.logs.push(event)
  return true
}
