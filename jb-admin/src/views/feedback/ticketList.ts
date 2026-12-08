import { workflowBuckets, type QueueName } from '../../../../shared/feedback/queue.ts'
import { ref, shallowRef, watch, type Ref } from 'vue'
import { feedbackJson } from './api'
import type { Ticket, Urgency } from './prototype'
import type { useFeedbackSession } from './session'

export { workflowBuckets, type QueueName }

export interface ListFilters {
  search: string
  priority: string
  sort: string
  timeScope: string
  tagFilter: string
  endFilter: string
  kindFilter: string
  urgencyFilter: Urgency | ''
  sourceFilter: string
  ownerFilter: string
  listPage: number
  listSize: number
}

export function initialQueue(name: QueueName) {
  return {
    bucket: String(workflowBuckets[name][0]), search: '', priority: '全部优先级',
    sort: name === 'inbox' ? '最新登记' : '按处理时限', timeScope: '全部时限',
    tagFilter: '', endFilter: '', kindFilter: '', urgencyFilter: '' as Urgency | '',
    sourceFilter: '', ownerFilter: '', listPage: 1, listSize: 20
  }
}

export function listParams(f: ListFilters) {
  return new URLSearchParams({
    page: String(f.listPage), size: String(f.listSize), q: f.search.trim(),
    priority: f.priority === '全部优先级' ? '' : f.priority, time: f.timeScope, sort: f.sort,
    end: f.endFilter, kind: f.kindFilter, urgency: f.urgencyFilter, tag: f.tagFilter,
    source: f.sourceFilter, owner: f.ownerFilter
  })
}

export function useTicketPage(query: Ref<string>, page: Ref<number>, now: Ref<number>, session: ReturnType<typeof useFeedbackSession>) {
  const rows = shallowRef<Ticket[]>([])
  const total = ref<number | null>(null), counts = ref<Record<string, number>>({})
  const loading = ref(false), error = ref(''), retry = ref(0)
  watch([query, () => session.tickets, now, retry], async ([params], previous, onCleanup) => {
    const request = new AbortController()
    onCleanup(() => request.abort())
    if (params !== previous?.[0]) rows.value = []
    loading.value = true
    error.value = ''
    try {
      const reply = await feedbackJson<{items: Ticket[]; total: number; page: number; revision: number; counts?: Record<string, number>}>(
        'tickets?' + params, { signal: request.signal }
      )
      if (request.signal.aborted) return
      if (reply.revision > session.getRevision()) {
        await session.load()
        if (request.signal.aborted) return
        if (session.error) throw new Error(session.error)
      }
      rows.value = reply.items
      total.value = reply.total
      counts.value = reply.counts || {}
      page.value = reply.page
    } catch (cause) {
      if (request.signal.aborted) return
      error.value = cause instanceof Error ? cause.message : '加载列表失败'
      rows.value = []
      total.value = null
      counts.value = {}
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }, { immediate: true })
  return { rows, total, counts, loading, error, retry }
}
