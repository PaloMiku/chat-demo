import { create } from 'zustand'
import { API_ORIGIN } from './api/client.js'
import { accountClientHeaders } from './account.js'
import { getCredential } from './credential.js'

const AUTH_BASE = __ACCOUNT_ORIGIN__
/** 自动刷新最短间隔；手动刷新不受限制。 */
const REFRESH_INTERVAL = 60_000

export type Balance = {
  currency: 'CNY' | 'USD'
  /** 总余额 = 充值余额 + 赠金 */
  total: number
  /** 充值余额 */
  toppedUp: number
  /** 未过期赠金 */
  granted: number
  /** 服务端是否允许继续调用（余额不足时为 false） */
  available: boolean
  /** 数据来自账号授权还是 API Key */
  source: 'account' | 'apiKey'
}

type BalanceState = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  balance: Balance | null
  fetchedAt: number
  error: 'unauthorized' | 'network' | null
}

export const useBalance = create<BalanceState>(() => ({
  status: 'idle',
  balance: null,
  fetchedAt: 0,
  error: null,
}))

const number = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const pickWallet = <T extends { currency?: string }>(wallets: T[]): T | undefined =>
  wallets.find((wallet) => wallet.currency === 'CNY') ??
  wallets.find((wallet) => wallet.currency === 'USD') ??
  wallets[0]

const fromApiKey = async (token: string): Promise<Balance> => {
  const response = await fetch(`${API_ORIGIN}/user/balance`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 401) {
    throw Object.assign(new Error('unauthorized'), { kind: 'unauthorized' as const })
  }
  if (!response.ok) {
    throw new Error(`balance request failed (${response.status})`)
  }
  const payload = (await response.json()) as {
    is_available?: boolean
    balance_infos?: {
      currency?: string
      total_balance?: string
      granted_balance?: string
      topped_up_balance?: string
    }[]
  }
  const wallet = pickWallet(payload.balance_infos ?? [])
  return {
    currency: wallet?.currency === 'USD' ? 'USD' : 'CNY',
    total: number(wallet?.total_balance),
    toppedUp: number(wallet?.topped_up_balance),
    granted: number(wallet?.granted_balance),
    available: payload.is_available !== false,
    source: 'apiKey',
  }
}

const fromAccount = async (token: string): Promise<Balance> => {
  const response = await fetch(`${AUTH_BASE}/api/v0/users/get_user_summary`, {
    headers: { ...accountClientHeaders(), 'x-dsh-auth-token': token },
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 401) {
    throw Object.assign(new Error('unauthorized'), { kind: 'unauthorized' as const })
  }
  const payload = (await response.json().catch(() => null)) as {
    code?: number
    data?: {
      biz_code?: number
      biz_data?: {
        normal_wallets?: { currency?: string; balance?: string }[]
        bonus_wallets?: { currency?: string; balance?: string }[]
      }
    }
  } | null
  if (!response.ok || !payload || payload.code !== 0 || payload.data?.biz_code !== 0) {
    throw new Error(`balance request failed (${response.status})`)
  }
  const normal = payload.data?.biz_data?.normal_wallets ?? []
  const bonus = payload.data?.biz_data?.bonus_wallets ?? []
  const picked = pickWallet(normal) ?? pickWallet(bonus)
  const currency = picked?.currency === 'USD' ? 'USD' : 'CNY'
  const sum = (wallets: { currency?: string; balance?: string }[]) =>
    wallets
      .filter((wallet) => wallet.currency === currency)
      .reduce((total, wallet) => total + number(wallet.balance), 0)
  const toppedUp = sum(normal)
  const granted = sum(bonus)
  return {
    currency,
    total: toppedUp + granted,
    toppedUp,
    granted,
    available: true,
    source: 'account',
  }
}

let inflight: Promise<void> | null = null
let requestSeq = 0

/**
 * 拉取余额。没有凭据时回到 idle；默认 60 秒内复用上次结果，
 * 手动刷新和登录态变化可以传 force 跳过节流。
 */
export const refreshBalance = (force = false): Promise<void> => {
  if (inflight && !force) {
    return inflight
  }
  const credential = getCredential()
  if (!credential) {
    requestSeq += 1
    inflight = null
    useBalance.setState({ status: 'idle', balance: null, fetchedAt: 0, error: null })
    return Promise.resolve()
  }
  const state = useBalance.getState()
  if (!force && state.balance && Date.now() - state.fetchedAt < REFRESH_INTERVAL) {
    return Promise.resolve()
  }
  const token = credential.token
  const seq = ++requestSeq
  useBalance.setState({ status: 'loading', error: null })
  const task = (async () => {
    try {
      const balance =
        credential.kind === 'account' ? await fromAccount(token) : await fromApiKey(token)
      // 请求期间切换了账号或 Key，丢弃旧结果
      if (seq !== requestSeq || getCredential()?.token !== token) {
        return
      }
      useBalance.setState({ status: 'ready', balance, fetchedAt: Date.now(), error: null })
    } catch (error) {
      if (seq !== requestSeq || getCredential()?.token !== token) {
        return
      }
      useBalance.setState({
        status: 'error',
        error: (error as { kind?: string }).kind === 'unauthorized' ? 'unauthorized' : 'network',
      })
    } finally {
      if (seq === requestSeq) {
        inflight = null
      }
    }
  })()
  inflight = task
  return task
}

export const formatMoney = (currency: Balance['currency'], value: number) =>
  `${currency === 'USD' ? '$' : '¥'}${value.toFixed(2)}`

export const formatBalance = (balance: Balance) => formatMoney(balance.currency, balance.total)
