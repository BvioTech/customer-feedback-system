import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { markTag, tagKey, type Ticket, type Urgency } from './prototype'
import { seedTickets, type DeskView } from './desk'

function initialChannels() {
  return [
    { name: '客服会话', owner: '林悦' },
    { name: '邮件', owner: '陈禾' },
    { name: '电话', owner: '林悦' },
    { name: '现场访谈', owner: '陈禾' }
  ]
}
export const useFeedbackSession = defineStore('feedback-prototype', () => {
  const tickets = ref(seedTickets())
  const urgencyFilter = ref<Urgency | ''>(''),
    tagFilter = ref('')
  const initialTags = ['账单对账', '数据导出', '操作体验'].map((name) => ({
    key: tagKey(name),
    name
  }))
  const catalog = ref([...initialTags])
  const tagOptions = computed(() =>
    [...catalog.value].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  )
  function addTicketTag(ticket: Ticket, name: string, actor: string) {
    const key = tagKey(name)
    const existing = catalog.value.find((tag) => tag.key === key)
    const error = markTag(ticket, existing?.name || name, actor)
    if (!error && !existing)
      catalog.value.push({ key, name: ticket.tags.find((tag) => tag.key === key)!.name })
    return error
  }
  const view = ref<DeskView>('全部工单'),
    search = ref(''),
    priority = ref('全部优先级'),
    sort = ref('按处理时限')
  const channels = ref(initialChannels())
  const channelHistory = ref<
    { channel: string; from: string; to: string; actor: string; at: string }[]
  >([])
  const pendingAction = ref<{ id: string; label: string; actor?: string }>()
  const timeScope = ref('全部时限'),
    workPerson = ref('林悦'),
    reviewFilter = ref('待决定'),
    reviewId = ref('')
  const groups = ref([{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }])
  let account = ''
  function enter(id: string) {
    if (account && account !== id) {
      tickets.value = seedTickets()
      view.value = '全部工单'
      search.value = ''
      priority.value = '全部优先级'
      urgencyFilter.value = ''
      tagFilter.value = ''
      catalog.value = [...initialTags]
      sort.value = '按处理时限'
      channels.value = initialChannels()
      channelHistory.value = []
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
    channelHistory,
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
    tagOptions,
    addTicketTag,
    sort
  }
})
