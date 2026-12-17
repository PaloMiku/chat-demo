import { useAccount } from './account.js'
import { useSettings } from './settings.js'

/**
 * 调用 DeepSeek 接口的凭据：账号授权 token 优先，其次才是手动填写的 API Key。
 * 两者走不同的请求头，由 api/client.ts 统一转换。
 */
export type Credential = { kind: 'apiKey' | 'account'; token: string }

export const getCredential = (): Credential | null => {
  const { token } = useAccount.getState()
  if (token) {
    return { kind: 'account', token }
  }
  const apiKey = useSettings.getState().apiKey
  return apiKey ? { kind: 'apiKey', token: apiKey } : null
}

export const hasCredential = () => getCredential() !== null
