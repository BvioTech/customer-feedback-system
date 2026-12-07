import type { Resp } from '@/plugin/request'

interface Config {
  enabled: boolean
  appId?: string
  redirectUri?: string
}

const storageKey = 'feedback.feishu.login'

async function api(path: string, data?: Record<string, string>) {
  const response = await fetch((import.meta.env.VITE_APP_BASE_API || '') + '/feishu/' + path, {
    method: data ? 'POST' : 'GET',
    headers: data && { 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data),
    cache: 'no-store'
  })
  const result: Resp = await response.json()
  if (!response.ok || result.code !== 200) throw new Error(result.message || '登录服务暂时不可用')
  return result.data
}

export async function loginConfig() {
  return await api('config') as Config
}

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function authorize(config: Config, returnTo: string) {
  if (!config.appId || !config.redirectUri) throw new Error('飞书登录尚未配置')
  const callback = new URL(config.redirectUri)
  if (callback.origin !== location.origin || callback.pathname !== location.pathname) {
    throw new Error('当前登录地址与飞书回调地址不一致，请从配置的工作台地址进入')
  }
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  sessionStorage.setItem(storageKey, JSON.stringify({ state, verifier, returnTo, at: Date.now() }))
  const url = new URL('https://accounts.feishu.cn/open-apis/authen/v1/authorize')
  url.search = new URLSearchParams({
    response_type: 'code', client_id: config.appId, redirect_uri: config.redirectUri,
    state, code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(digest))
  }).toString()
  location.assign(url.href)
}

export async function completeLogin(params: URLSearchParams) {
  const raw = sessionStorage.getItem(storageKey)
  const pending = raw && JSON.parse(raw)
  if (!pending) throw new Error('没有找到本次登录请求，请在当前标签页重新使用飞书登录')
  if (pending.state !== params.get('state')) {
    throw new Error('此授权与当前登录请求不匹配，请返回最近打开的授权页')
  }
  sessionStorage.removeItem(storageKey)
  if (Date.now() - pending.at > 30 * 60_000) {
    throw new Error('登录请求已超过 30 分钟，请重新使用飞书登录')
  }
  const code = params.get('code')
  if (params.has('error') || !code) throw new Error('飞书授权未完成，可以重新登录')
  const user = await api('session', { code, verifier: pending.verifier }) as Record<string, unknown>
  return { user, returnTo: pending.returnTo as string }
}
