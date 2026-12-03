import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import {
  currentTier,
  eventTime,
  intakeChannels,
  markTag,
  validateTagName,
  tagKey,
  type Ticket,
  type Urgency
} from './prototype'
import { seedTickets, staff, type DeskView } from './desk'

export interface IntakeChannel {
  id: string
  name: string
  owner: string
  members: string[]
  enabled: boolean
}
const initialChannels = (): IntakeChannel[] =>
  intakeChannels.map((c) => ({ ...c, members: ['林悦', '陈禾'], enabled: true }))
function validChannel(c: IntakeChannel) {
  return (
    !!c &&
    typeof c.id === 'string' &&
    !!c.id &&
    typeof c.name === 'string' &&
    !!c.name.trim() &&
    c.name.length <= 32 &&
    typeof c.enabled === 'boolean' &&
    Array.isArray(c.members) &&
    c.members.includes(c.owner) &&
    c.members.every((name) => staff.some((s) => s.name === name))
  )
}

export const useFeedbackSession = defineStore('feedback-prototype', () => {
  const tickets = ref(seedTickets())
  const channels = ref(initialChannels())
  const enabledChannels = computed(() => channels.value.filter((c) => c.enabled))
  let account = ''
  function loadChannels(id: string) {
    try {
      const raw = localStorage.getItem('feedback.channels.v1.' + id)
      const saved = raw && JSON.parse(raw)
      if (Array.isArray(saved) && saved.length && saved.every(validChannel))
        return saved as IntakeChannel[]
    } catch {
      /* Use the initial directory when local settings cannot be read. */
    }
    return initialChannels()
  }
  useEventListener(window, 'storage', (event) => {
    if (account && (event.key === 'feedback.channels.v1.' + account || event.key === null))
      channels.value = loadChannels(account)
    if (account && (event.key === tagStorageKey(account) || event.key === null))
      catalog.value = loadTags(account)
  })
  function saveChannel(candidate: IntakeChannel, previous?: IntakeChannel) {
    const clean = {
      ...candidate,
      name: candidate.name.trim(),
      members: [...new Set(candidate.members)]
    }
    if (!validChannel(clean)) return '请填写渠道名称，并从跟进人中指定一位默认跟进人'
    const latest = loadChannels(account)
    if (
      previous &&
      JSON.stringify(latest.find((c) => c.id === previous.id)) !== JSON.stringify(previous)
    )
      return '此渠道刚被修改，请取消编辑并重新打开'
    if (latest.some((c) => c.id !== clean.id && tagKey(c.name) === tagKey(clean.name)))
      return '渠道名称已存在'
    const next = latest.filter((c) => c.id !== clean.id)
    const index = latest.findIndex((c) => c.id === clean.id)
    next.splice(index < 0 ? next.length : index, 0, clean)
    try {
      localStorage.setItem('feedback.channels.v1.' + account, JSON.stringify(next))
    } catch {
      return '浏览器未能保存渠道设置，请重试'
    }
    channels.value = next
  }
  function channelFor(ticket: Ticket) {
    return channels.value.find((c) =>
      ticket.channelId ? c.id === ticket.channelId : c.name === ticket.source
    )
  }
  function reassignContact(ticket: Ticket, next: string, reason: string, actor: string) {
    if (ticket.stage === '已结案' || !channelFor(ticket)?.members.includes(next) || !reason.trim())
      return '请选择该渠道的跟进人并填写移交原因'
    const previous = ticket.contactOwner
    if (previous === next) return '请选择另一位跟进人'
    ticket.contactOwner = next
    if (ticket.team === '渠道组' && ticket.owner === previous) ticket.owner = next
    ticket.logs.push({
      action: '移交渠道跟进人',
      actor,
      at: eventTime(),
      tier: currentTier(ticket),
      detail: previous + ' → ' + next + '。' + reason.trim()
    })
  }
  const urgencyFilter = ref<Urgency | ''>(''),
    tagFilter = ref('')
  type CatalogTag = { key: string; name: string; enabled: boolean }
  const initialTags: CatalogTag[] = ['账单对账', '数据导出', '操作体验'].map((name) => ({
    key: tagKey(name),
    name,
    enabled: true
  }))
  const tagStorageKey = (id: string) => 'feedback.tags.v1.' + id
  function loadTags(id: string): CatalogTag[] {
    try {
      const raw = localStorage.getItem(tagStorageKey(id))
      if (raw) {
        const list = JSON.parse(raw)
        if (
          Array.isArray(list) &&
          list.every(
            (t) =>
              t &&
              typeof t.name === 'string' &&
              tagKey(t.name) === t.key &&
              !validateTagName(t.name) &&
              typeof t.enabled === 'boolean'
          )
        )
          return list
      }
    } catch {
      /* Fall back to the initial catalog. */
    }
    return [...initialTags]
  }
  const catalog = ref([...initialTags])
  const tagOptions = computed(() =>
    catalog.value.filter((t) => t.enabled).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  )
  function saveCatalogTag(name: string, enabled = true, existingKey?: string) {
    const error = validateTagName(name)
    if (error) return error
    const key = tagKey(name)
    const latest = loadTags(account)
    const existing = latest.find((t) => t.key === key)
    if (existing && !existingKey) return '词表中已有这个名称'
    if (existingKey && (!existing || existing.key !== existingKey)) return '请刷新词表后重试'
    const entry = {
      key,
      name: existing?.name || name.normalize('NFKC').trim().replace(/\s+/gu, ' '),
      enabled
    }
    const next = existing ? latest.map((t) => (t.key === key ? entry : t)) : [...latest, entry]
    try {
      localStorage.setItem(tagStorageKey(account), JSON.stringify(next))
    } catch {
      return '浏览器未能保存标签词表，请重试'
    }
    catalog.value = next
  }
  function addTicketTag(ticket: Ticket, name: string, actor: string) {
    const entry = tagOptions.value.find((tag) => tag.key === tagKey(name))
    if (!entry) return '请选择启用的分类标签'
    return markTag(ticket, entry.name, actor)
  }
  const view = ref<DeskView>('全部工单'),
    search = ref(''),
    priority = ref('全部优先级'),
    sort = ref('按处理时限')
  const pendingAction = ref<{ id: string; label: string; actor?: string }>()
  const timeScope = ref('全部时限'),
    workPerson = ref('林悦'),
    reviewFilter = ref('待决定'),
    reviewId = ref('')
  const groups = ref([{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }])
  function enter(id: string) {
    if (account !== id) {
      channels.value = loadChannels(id)
      catalog.value = loadTags(id)
    }
    if (account && account !== id) {
      tickets.value = seedTickets()
      view.value = '全部工单'
      search.value = ''
      priority.value = '全部优先级'
      urgencyFilter.value = ''
      tagFilter.value = ''
      sort.value = '按处理时限'
      pendingAction.value = undefined
      timeScope.value = '全部时限'
      workPerson.value = '林悦'
      reviewFilter.value = '待决定'
      reviewId.value = ''
      groups.value = [{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }]
    }
    account = id
  }
  return {
    tickets,
    channels,
    enabledChannels,
    saveChannel,
    channelFor,
    reassignContact,
    pendingAction,
    timeScope,
    workPerson,
    reviewFilter,
    reviewId,
    groups,
    enter,
    view,
    search,
    priority,
    urgencyFilter,
    tagFilter,
    catalog,
    saveCatalogTag,
    tagOptions,
    addTicketTag,
    sort
  }
})
