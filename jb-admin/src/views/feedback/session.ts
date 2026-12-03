import { defineStore } from 'pinia'
import { ref } from 'vue'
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
  const view = ref<DeskView>('全部工单'),
    search = ref(''),
    priority = ref('全部优先级'),
    sort = ref('按处理时限')
  const channels = ref(initialChannels())
  const groups = ref([{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }])
  let account = ''
  function enter(id: string) {
    if (account && account !== id) {
      tickets.value = seedTickets()
      view.value = '全部工单'
      search.value = ''
      priority.value = '全部优先级'
      sort.value = '按处理时限'
      channels.value = initialChannels()
      groups.value = [{ id: 'P-01', title: '跨账期退款核对', ids: ['FB-101', 'FB-102'] }]
    }
    account = id
  }
  return { tickets, channels, groups, enter, view, search, priority, sort }
})
