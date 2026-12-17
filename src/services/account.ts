import { create } from 'zustand'
import { translate, type TranslationMessage } from '../i18n/index.js'
import { useSettings } from './settings.js'

/**
 * DeepSeek 账号授权：与 DeepSeek Harness 相同的浏览器授权流程。
 * 平台只接受本机 HTTP 回调，且授权接口没有 CORS，因此只在本地开发服务器
 * （rspack devServer 代理）下可用；静态构建里 __ACCOUNT_ORIGIN__ 为空。
 */
const AUTH_BASE = __ACCOUNT_ORIGIN__
const STORAGE_KEY = 'chat-demo:account'
const PENDING_KEY = 'chat-demo:account-pending'
/** 授权申请有效期 10 分钟，留一点余量给用户登录。 */
const PENDING_TTL = 10 * 60 * 1000

export type AccountUser = {
  name: string | null
  contact: string | null
  avatarUrl: string | null
}

type AccountPhase = 'signedOut' | 'signingIn' | 'signedIn'

type AccountState = {
  token: string | null
  user: AccountUser | null
  phase: AccountPhase
  error: TranslationMessage | null
}

type PendingLogin = {
  verifier: string
  state: string
  redirectUri: string
  createdAt: number
}

type StoredAccount = {
  token: string
  user: AccountUser | null
}

const readStorage = (): StoredAccount | null => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as StoredAccount).token === 'string' &&
      (value as StoredAccount).token.length > 0
    ) {
      const user = (value as StoredAccount).user
      return {
        token: (value as StoredAccount).token,
        user:
          user && typeof user === 'object'
            ? {
                name: typeof user.name === 'string' ? user.name : null,
                contact: typeof user.contact === 'string' ? user.contact : null,
                avatarUrl: typeof user.avatarUrl === 'string' ? user.avatarUrl : null,
              }
            : null,
      }
    }
  } catch {
    // 存储损坏时按未登录处理
  }
  return null
}

const saved = readStorage()

export const useAccount = create<AccountState>(() => ({
  token: saved?.token ?? null,
  user: saved?.user ?? null,
  phase: saved?.token ? 'signedIn' : 'signedOut',
  error: null,
}))

/** 本地开发才有的授权代理；静态构建为空字符串 */
export const accountLoginAvailable = AUTH_BASE !== ''

/** 授权回调必须落在本机，因此局域网地址也按不可用处理。 */
const isLoopback = () =>
  typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

export const canUseAccountLogin = accountLoginAvailable && isLoopback()

const writeAccount = (value: StoredAccount | null) => {
  try {
    if (value) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // 存储不可用时只保留本次页面的登录态
  }
}

export const syncAccountFromStorage = () => {
  const value = readStorage()
  const current = useAccount.getState()
  if (
    value?.token === current.token &&
    (value?.user?.name ?? null) === (current.user?.name ?? null)
  ) {
    return
  }
  useAccount.setState({
    token: value?.token ?? null,
    user: value?.user ?? null,
    phase: value?.token ? 'signedIn' : 'signedOut',
  })
}

const readPending = (): PendingLogin | null => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null')
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as PendingLogin).verifier === 'string' &&
      typeof (value as PendingLogin).state === 'string' &&
      typeof (value as PendingLogin).redirectUri === 'string' &&
      typeof (value as PendingLogin).createdAt === 'number'
    ) {
      return value as PendingLogin
    }
  } catch {
    // 忽略损坏的待办记录
  }
  return null
}

const clearPending = () => {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // 忽略
  }
}

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const randomToken = (length: number) => toBase64Url(crypto.getRandomValues(new Uint8Array(length)))

const pkceChallenge = async (verifier: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return toBase64Url(new Uint8Array(digest))
}

const wireLocale = () =>
  useSettings.getState().locale.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en_US'

/** 平台按这五个请求头识别调用界面（与 DSH 一致）。 */
export const accountClientHeaders = (): Record<string, string> => ({
  'x-client-bundle-id': '',
  'x-client-platform': 'web',
  'x-client-version': '0.2.3',
  'x-client-locale': wireLocale(),
  'x-client-timezone-offset': String(-new Date().getTimezoneOffset() * 60),
})

type Envelope<T> = {
  code?: number
  data?: { biz_code?: number; biz_data?: T }
}

const readEnvelope = async <T>(response: Response): Promise<T> => {
  const payload = (await response.json().catch(() => null)) as Envelope<T> | null
  if (
    !response.ok ||
    !payload ||
    payload.code !== 0 ||
    !payload.data ||
    payload.data.biz_code !== 0 ||
    payload.data.biz_data === undefined
  ) {
    throw new Error(`account request failed (${response.status})`)
  }
  return payload.data.biz_data
}

const projectUser = (value: unknown): AccountUser | null => {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const user = value as {
    email?: unknown
    mobile?: unknown
    mobile_number?: unknown
    id_profile?: { name?: unknown; picture?: unknown } | null
  }
  const name =
    typeof user.id_profile?.name === 'string'
      ? user.id_profile.name
      : typeof user.email === 'string'
        ? user.email
        : null
  const contact =
    typeof user.mobile === 'string'
      ? user.mobile
      : typeof user.mobile_number === 'string'
        ? user.mobile_number
        : typeof user.email === 'string'
          ? user.email
          : null
  const avatarUrl = typeof user.id_profile?.picture === 'string' ? user.id_profile.picture : null
  return name || contact || avatarUrl ? { name, contact, avatarUrl } : null
}

/**
 * 打开平台授权页。先同步打开弹窗，避免 await 之后被浏览器拦截；
 * 授权成功后回到带 oauth_callback 参数的首页兑换 token 并通知本窗口。
 */
export const startAccountLogin = async (): Promise<void> => {
  if (!canUseAccountLogin) {
    useAccount.setState({ error: { key: 'accountLoginUnavailable' } })
    return
  }
  const popup = window.open('', 'deepseek-account-login', 'popup,width=520,height=720')
  try {
    popup?.document.write(
      '<!doctype html><meta charset="utf-8"><title>DeepSeek</title><p style="font-family:system-ui;padding:24px;color:#444">正在打开 DeepSeek 授权页…</p>'
    )
  } catch {
    // 复用了已停在平台域的旧弹窗，直接导航即可
  }
  // 用户直接关掉弹窗时回到可重试状态
  const closeWatch = popup
    ? window.setInterval(() => {
        if (!popup.closed) {
          return
        }
        window.clearInterval(closeWatch)
        if (useAccount.getState().phase === 'signingIn') {
          clearPending()
          useAccount.setState({ phase: 'signedOut' })
        }
      }, 1200)
    : undefined
  useAccount.setState({ phase: 'signingIn', error: null })
  // 用户关掉弹窗不会触发回调；过期后回到可重试状态
  window.setTimeout(() => {
    if (useAccount.getState().phase === 'signingIn') {
      clearPending()
      useAccount.setState({ phase: 'signedOut' })
    }
  }, PENDING_TTL)
  try {
    const verifier = randomToken(48)
    const state = randomToken(24)
    // 用根路径的查询参数接回调：静态资源是相对路径，放到 /oauth/callback 会解析错
    const redirectUri = `${location.origin}/?oauth_callback=1`
    const pending: PendingLogin = { verifier, state, redirectUri, createdAt: Date.now() }
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending))

    const response = await fetch(`${AUTH_BASE}/auth-api/v0/dsh/auth_init`, {
      method: 'POST',
      headers: { ...accountClientHeaders(), 'content-type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        code_challenge: await pkceChallenge(verifier),
        code_challenge_method: 'S256',
        state,
        redirect_uri: redirectUri,
        locale: wireLocale(),
        login_source: 'web',
      }),
    })
    const data = await readEnvelope<{ authorize_url?: string }>(response)
    if (!data.authorize_url) {
      throw new Error('missing authorize url')
    }
    if (popup) {
      popup.location.replace(data.authorize_url)
    } else {
      // 弹窗被拦截时退回整页跳转，回调页兑换成功后会回到首页。
      location.assign(data.authorize_url)
    }
  } catch {
    clearPending()
    if (closeWatch !== undefined) {
      window.clearInterval(closeWatch)
    }
    popup?.close()
    useAccount.setState({ phase: 'signedOut', error: { key: 'accountLoginFailed' } })
  }
}

/** 回调页兑换授权码；成功后 token 写入 localStorage。 */
export const finishAccountLogin = async (code: string, state: string): Promise<void> => {
  const pending = readPending()
  if (!pending || pending.state !== state || Date.now() - pending.createdAt > PENDING_TTL) {
    clearPending()
    throw new Error('invalid authorization state')
  }
  const response = await fetch(`${AUTH_BASE}/auth-api/v0/dsh/auth_exchange`, {
    method: 'POST',
    headers: { ...accountClientHeaders(), 'content-type': 'application/json' },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      code,
      code_verifier: pending.verifier,
      redirect_uri: pending.redirectUri,
    }),
  })
  const data = await readEnvelope<{ token?: string; user?: unknown }>(response)
  if (!data.token) {
    throw new Error('missing account token')
  }
  const account: StoredAccount = { token: data.token, user: projectUser(data.user) }
  writeAccount(account)
  clearPending()
  useAccount.setState({
    token: account.token,
    user: account.user,
    phase: 'signedIn',
    error: null,
  })
  // 兑换响应里的 user 可能只有 id，补一次资料拿昵称和头像；失败不影响登录
  await refreshAccountProfile()
}

/** 读取账号资料并写回本地缓存；token 失效时保留登录态，等用户手动退出。 */
export const refreshAccountProfile = async (): Promise<void> => {
  const token = useAccount.getState().token
  if (!token || !AUTH_BASE) {
    return
  }
  try {
    const response = await fetch(`${AUTH_BASE}/auth-api/v0/users/current`, {
      headers: { ...accountClientHeaders(), 'x-dsh-auth-token': token },
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) {
      return
    }
    const user = projectUser(await readEnvelope<unknown>(response))
    if (user) {
      writeAccount({ token, user })
      useAccount.setState({ user })
    }
  } catch {
    // 资料只是展示信息，失败时保留兑换响应里的字段
  }
}

/** 退出登录：先尽力通知平台注销，再清掉本地凭据。 */
export const signOutAccount = async (): Promise<void> => {
  const token = useAccount.getState().token
  writeAccount(null)
  useAccount.setState({ token: null, user: null, phase: 'signedOut', error: null })
  if (!token || !AUTH_BASE) {
    return
  }
  try {
    await fetch(`${AUTH_BASE}/auth-api/v0/users/logout`, {
      method: 'POST',
      headers: { ...accountClientHeaders(), 'x-dsh-auth-token': token },
      keepalive: true,
    })
  } catch {
    // 本地已经退出，远端失败不影响使用
  }
}

/** 授权成功后通知其他窗口（主窗口通过 storage / message 事件同步）。 */
export const notifyAccountChanged = () => {
  window.dispatchEvent(new CustomEvent('chat-demo:account-changed'))
}

export const accountErrorMessage = (error: TranslationMessage | null) =>
  error ? translate(error.key, error.params) : null
