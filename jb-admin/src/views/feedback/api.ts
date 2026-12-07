import util from '@/libs/util'
import type { MaterialFile } from './materials'

export class FeedbackError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message)
  }
}
async function fetchFeedback(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  headers.set('Authorization', 'Bearer ' + (util.cookies.get('token') || ''))
  return fetch((import.meta.env.VITE_APP_BASE_API || '').replace(/\/$/, '') + '/feedback/' + path, {
    ...init,
    headers,
    cache: 'no-store'
  })
}
export async function feedbackJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchFeedback(path, init)
  const envelope = await res.json()
  if (!res.ok || envelope.code !== 200)
    throw new FeedbackError(envelope.message || '反馈请求失败', envelope.code || res.status)
  return envelope.data
}
export async function readMaterial(file: MaterialFile, signal?: AbortSignal): Promise<File> {
  if (file instanceof File) return file
  const res = await fetchFeedback('files/' + encodeURIComponent(file.id), { signal })
  if (!res.ok || res.headers.get('Content-Type')?.includes('application/json'))
    throw new Error('附件读取失败，请重新登录或重试')
  return new File([await res.blob()], file.name, { type: file.type })
}
