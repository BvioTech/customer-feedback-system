import { defaultWorkflow, type WorkflowPolicy } from '../../../../shared/feedback/workflow.ts'
import { defaultStaff, type StaffMember } from '../../../../shared/feedback/staff.ts'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { FeedbackError, feedbackJson } from './api'
import { defaultDirectory, type ProductDirectory, availableActions, type Ticket, type Urgency } from './prototype'
import { initialQueue, type QueueName } from './ticketList'
import { operators } from './desk'
import type { DeskView } from './desk'

export interface IntakeChannel {
  id: string
  name: string
  owner: string
  members: string[]
  enabled: boolean
}
export type FeishuSource = {
  name: string
  url: string
  type: 'docx' | 'base'
  enabled: boolean
  sync?: 'off' | 'in' | 'both'
}
type Tag = { key: string; name: string; enabled: boolean }
type Group = { id: string; title: string; ids: string[] }
type Workspace = {
  feishuSources?: FeishuSource[]
  staff?: StaffMember[]
  partial?: boolean
  workflow?: WorkflowPolicy
  productDirectory: ProductDirectory
  revision: number
  tickets: Ticket[]
  groups?: Group[]
  catalog?: Tag[]
  channels?: IntakeChannel[]
  notify?: NotifySettings
}
type Viewer = { username: string; staffName: string; admin: boolean }
export type NotifySettings = {
  assign: boolean
  mention: boolean
  due: boolean
  inapp: boolean
  feishu: boolean
  dueMinutes: number
}
export const useFeedbackSession = defineStore('feedback', () => {
  const workflow = ref(defaultWorkflow())
  const productDirectory = ref(defaultDirectory())
  const feishuSources = ref<FeishuSource[]>([])
  const notify = ref<NotifySettings>({
    assign: true, mention: true, due: true, inapp: true, feishu: true, dueMinutes: 120
  })
  const activeStaff = ref<string[]>([])
  const roster = ref<StaffMember[]>(defaultStaff())
  const tickets = ref<Ticket[]>([]),
    groups = ref<Group[]>([]),
    channels = ref<IntakeChannel[]>([]),
    catalog = ref<Tag[]>([])
  const ready = ref(false),
    error = ref(''),
    busy = ref(false),
    viewer = ref<Viewer>()
  const view = ref<DeskView>('全部工单'),
    search = ref(''),
    priority = ref('全部优先级'),
    sort = ref('按处理时限')
  const timeScope = ref('全部时限'),
    workPerson = ref('')
  const urgencyFilter = ref<Urgency | ''>(''),
    tagFilter = ref(''),
    kindFilter = ref(''), endFilter = ref('')
  const sourceFilter = ref(''), ownerFilter = ref('')
  const queues = ref({
    inbox: initialQueue('inbox'), reviews: initialQueue('reviews'),
    tasks: initialQueue('tasks'), work: initialQueue('work')
  })
  for (const key of Object.keys(queues.value) as QueueName[]) {
    watch(() => {
      const f = queues.value[key]
      return [f.bucket, f.search, f.priority, f.sort, f.timeScope, f.tagFilter, f.endFilter,
        f.kindFilter, f.urgencyFilter, f.sourceFilter, f.ownerFilter, f.listSize]
    }, () => { queues.value[key].listPage = 1 }, { flush: 'sync' })
  }
  watch(workPerson, () => { queues.value.work.listPage = 1 }, { flush: 'sync' })
  const listPage = ref(1), listSize = ref(20)
  watch([view, search, priority, sort, timeScope, tagFilter, endFilter, kindFilter, urgencyFilter, sourceFilter, ownerFilter, listSize],
    () => { listPage.value = 1 }, { flush: 'sync' })
  const enabledChannels = computed(() => channels.value.filter((c) => c.enabled).map(c => {
    const members = c.members.filter(name => activeStaff.value.includes(name))
    return { ...c, members, owner: members.includes(c.owner) ? c.owner : '' }
  }).filter(c => c.members.length))
  const tagOptions = computed(() =>
    catalog.value.filter((t) => t.enabled).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  )
  const detailRequests = new Map<string, Promise<Ticket | undefined>>()
  function loadTicket(id: string) {
    const current = tickets.value.find(t => t.id === id)
    if (!current || !current.summary) return Promise.resolve(current)
    const generation = epoch, key = generation + '/' + id + '/' + current.revision
    let request = detailRequests.get(key)
    if (!request) {
      request = feedbackJson<{ticket:Ticket}>('tickets/' + encodeURIComponent(id)).then(({ticket}) => {
        if (generation !== epoch) return
        const known = tickets.value.find(t => t.id === id)
        if ((known?.revision || 0) > (ticket.revision || 0)) return
        tickets.value = tickets.value.map(t => t.id === id ? ticket : t)
        return ticket
      }).catch((error: Error) => { if (generation === epoch) ElMessage.error(error.message); return undefined })
        .finally(() => detailRequests.delete(key))
      detailRequests.set(key, request)
    }
    return request
  }
  let revision = -1,
    epoch = 0
  let opening: Promise<void> | undefined
  let retry: { key: string; id: string; files: File[]; revision: number } | undefined
  function reset() {
    epoch++
    opening = undefined
    retry = undefined
    revision = -1
    ready.value = false
    busy.value = false
    error.value = ''
    viewer.value = undefined
    activeStaff.value = []
    roster.value = defaultStaff()
    feishuSources.value = []
    notify.value = { assign: true, mention: true, due: true, inapp: true, feishu: true, dueMinutes: 120 }
    workflow.value = defaultWorkflow()
    productDirectory.value = defaultDirectory()
    tickets.value = []
    groups.value = []
    channels.value = []
    catalog.value = []
    view.value = '全部工单'
    listPage.value = 1
    listSize.value = 20
    search.value = ''
    sourceFilter.value = ''
    ownerFilter.value = ''
    for (const key of Object.keys(queues.value) as QueueName[]) queues.value[key] = initialQueue(key)
    priority.value = '全部优先级'
    sort.value = '按处理时限'
    timeScope.value = '全部时限'
    tagFilter.value = ''
    kindFilter.value = ''
    endFilter.value = ''
    urgencyFilter.value = ''
  }
  function apply(state: Workspace) {
    if (state.revision <= revision) return
    if (state.partial) {
      const merged = new Map(tickets.value.map(t => [t.id,t]))
      for (const t of state.tickets) if (!merged.has(t.id) || (merged.get(t.id)?.revision || 0) < (t.revision || 0)) merged.set(t.id,t)
      tickets.value = [...merged.values()].sort((a,b) => Number(b.id.slice(3)) - Number(a.id.slice(3)))
    } else tickets.value = state.tickets
    if (state.feishuSources) feishuSources.value = state.feishuSources
    if (Array.isArray(state.staff) && state.staff.length) roster.value = state.staff
    if (state.groups) groups.value = state.groups
    if (state.channels) channels.value = state.channels
    if (state.catalog) catalog.value = state.catalog
    if (state.workflow) workflow.value = state.workflow
    if (state.notify) notify.value = state.notify
    if (state.productDirectory) productDirectory.value = state.productDirectory
    revision = state.revision
  }
  function load() {
    if (opening) return opening
    const generation = epoch
    opening = feedbackJson<{ state: Workspace | null; viewer: Viewer; activeStaff: string[] }>(
      'workspace?format=summary&since=' + revision
    )
      .then((reply) => {
        if (epoch !== generation) return
        if (!viewer.value) workPerson.value = reply.viewer.staffName
        viewer.value = reply.viewer
        activeStaff.value = reply.activeStaff
        if (reply.state) apply(reply.state)
        ready.value = true
        error.value = ''
      })
      .catch((e) => {
        if (epoch === generation) error.value = e.message || '加载反馈数据失败'
      })
      .finally(() => {
        if (epoch === generation) opening = undefined
      })
    return opening
  }
  async function perform(kind: string, data: Record<string, unknown>, files: File[] = [], onError?: (message: string) => void) {
    if (!ready.value || busy.value) return
    const generation = epoch,
      key = JSON.stringify([kind, data])
    const same =
      retry?.key === key &&
      files.length === retry.files.length &&
      files.every((f, i) => f === retry!.files[i])
    if (!same) retry = { key, id: crypto.randomUUID(), files: [...files], revision }
    const command = JSON.stringify({ kind, data, requestId: retry!.id, revision: retry!.revision })
    const init: RequestInit = { method: 'POST' }
    if (files.length) {
      const form = new FormData()
      form.append('command', command)
      for (const f of files) form.append('files', f)
      init.body = form
    } else {
      init.headers = { 'Content-Type': 'application/json' }
      init.body = command
    }
    busy.value = true
    try {
      const result = await feedbackJson<{ state: Workspace; id?: string }>('commands?format=summary', init)
      if (epoch !== generation) return
      apply(result.state)
      retry = undefined
      return { id: result.id }
    } catch (e) {
      if (epoch !== generation) return
      if (e instanceof FeedbackError && e.status < 500) {
        retry = undefined
        if (e.status === 409) await load()
      }
      const message = e instanceof Error ? e.message : '保存失败，请重试'
      if (onError) onError(message)
      else ElMessage.error(message)
    } finally {
      if (epoch === generation) busy.value = false
    }
  }
  async function saveChannel(c: IntakeChannel, previous?: IntakeChannel) {
    if (
      previous &&
      JSON.stringify(previous) !== JSON.stringify(channels.value.find((x) => x.id === previous.id))
    )
      return '渠道已变更，请重新打开'
    return (await perform('channel', { ...c })) ? '' : '渠道尚未保存'
  }
  async function saveCatalogTag(name: string, enabled = true, existingKey?: string) {
    return (await perform('catalog', { name, enabled, existingKey })) ? '' : '词表尚未保存'
  }
  function actionsFor(t: Ticket) {
    const account = viewer.value
    if (!account) return []
    const actions = availableActions(t)
    if (account.admin) return actions
    return actions.filter(a => operators(t, a.label).some(s => s.name === account.staffName))
  }
  function canAssign(t: Ticket) {
    const who = viewer.value?.staffName
    return (
      !!viewer.value?.admin ||
      t.owner === who ||
      operators(t).some((s) => s.name === who)
    )
  }
  function channelFor(t: Ticket) {
    return channels.value.find((c) => (t.channelId ? c.id === t.channelId : c.name === t.source))
  }
  return {
    workflow,
    productDirectory,
    activeStaff,
    roster,
    feishuSources,
    notify,
    tickets,
    groups,
    channels,
    catalog,
    ready,
    error,
    busy,
    viewer,
    getRevision: () => revision,
    load,
    loadTicket,
    reset,
    perform,
    enabledChannels,
    tagOptions,
    saveChannel,
    saveCatalogTag,
    channelFor,
    actionsFor,
    canAssign,
    view,
    listPage,
    listSize,
    search,
    priority,
    sort,
    timeScope,
    workPerson,
    urgencyFilter,
    queues,
    sourceFilter,
    ownerFilter,
    kindFilter,
    endFilter,
    tagFilter
  }
})
