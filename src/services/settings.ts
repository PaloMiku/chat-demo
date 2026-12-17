import { create } from 'zustand'
import type { ChatModel, ThinkingEffort } from './api/types.js'
import type { TtsVoice } from './api/speech.js'
import { normalizeLocation, type UserLocation } from './location.js'

export type Locale = 'zh-CN' | 'en-US'

/** 主题偏好；默认跟随系统 */
export type ThemePreference = 'light' | 'dark' | 'system'

/** 本机设置，存 localStorage：API Key、模型、语言、主题、位置、朗读音色、思考强度、智能搜索开关、自定义提示词、侧边栏收起状态 */
type Settings = {
  apiKey: string | null
  model: ChatModel
  locale: Locale
  themePreference: ThemePreference
  location: UserLocation | null
  ttsVoice: TtsVoice
  effort: ThinkingEffort
  search: boolean
  /** 追加到系统提示词后的自定义指令，留空表示不附加 */
  customInstructions: string
  siderCollapsed: boolean
}

/** 自定义提示词的字数上限，避免把整份文档塞进每轮请求 */
export const MAX_CUSTOM_INSTRUCTIONS = 2000

const KEYS = {
  apiKey: 'chat-demo:api-key',
  model: 'chat-demo:model',
  locale: 'chat-demo:locale',
  location: 'chat-demo:location',
  themePreference: 'chat-demo:theme-preference',
  ttsVoice: 'chat-demo:tts-voice',
  effort: 'chat-demo:effort',
  /** 旧版开关，只在首次读取时用来迁移到 effort */
  legacyThinking: 'chat-demo:thinking',
  search: 'chat-demo:search',
  customInstructions: 'chat-demo:custom-instructions',
  siderCollapsed: 'chat-demo:sider-collapsed',
} as const

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // 存储不可用时只在内存中生效
  }
}

/** 位置选择模式跟随浏览器语言，与应用内选择的界面语言无关。 */
export const isChineseBrowser = (): boolean =>
  (typeof navigator === 'undefined' ? 'zh' : navigator.language).toLowerCase().startsWith('zh')

const initialLocale = (): Locale => {
  const saved = read(KEYS.locale)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return isChineseBrowser() ? 'zh-CN' : 'en-US'
}

const initialLocation = (): UserLocation | null => {
  try {
    const location = normalizeLocation(JSON.parse(read(KEYS.location) ?? 'null'))
    if (!location) {
      return null
    }
    return isChineseBrowser()
      ? location.region === 'CN' && location.province
        ? location
        : null
      : { region: location.region }
  } catch {
    return null
  }
}

/** 未保存过时跟随系统 */
const initialThemePreference = (): ThemePreference => {
  const saved = read(KEYS.themePreference)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** 未保存过时使用服务端默认音色 stella（海星） */
const initialTtsVoice = (): TtsVoice => (read(KEYS.ttsVoice) === 'tide' ? 'tide' : 'stella')

/** 未保存过时使用 deepseek-flash，同时支持深度思考与图片输入 */
const initialModel = (): ChatModel =>
  read(KEYS.model) === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'deepseek-flash'

/** 未保存过时沿用旧版开关（开→high、关→none），都没有则用服务端默认的 high */
const initialEffort = (): ThinkingEffort => {
  const saved = read(KEYS.effort)
  if (saved === 'none' || saved === 'low' || saved === 'high' || saved === 'max') {
    return saved
  }
  const legacy = read(KEYS.legacyThinking)
  if (legacy === 'true') {
    return 'high'
  }
  return legacy === 'false' ? 'none' : 'high'
}

export const useSettings = create<Settings>(() => ({
  apiKey: read(KEYS.apiKey),
  model: initialModel(),
  locale: initialLocale(),
  location: initialLocation(),
  themePreference: initialThemePreference(),
  ttsVoice: initialTtsVoice(),
  effort: initialEffort(),
  search: read(KEYS.search) === 'true',
  customInstructions: (read(KEYS.customInstructions) ?? '').slice(0, MAX_CUSTOM_INSTRUCTIONS),
  siderCollapsed: read(KEYS.siderCollapsed) === 'true',
}))

export const setLocale = (locale: Locale) => {
  write(KEYS.locale, locale)
  useSettings.setState({ locale })
}

export const setLocation = (value: UserLocation | null) => {
  const location = normalizeLocation(value)
  write(KEYS.location, location ? JSON.stringify(location) : null)
  useSettings.setState({ location })
}

export const setThemePreference = (themePreference: ThemePreference) => {
  write(KEYS.themePreference, themePreference)
  useSettings.setState({ themePreference })
}

export const setTtsVoice = (ttsVoice: TtsVoice) => {
  write(KEYS.ttsVoice, ttsVoice)
  useSettings.setState({ ttsVoice })
}

export const setApiKey = (apiKey: string | null) => {
  write(KEYS.apiKey, apiKey)
  useSettings.setState({ apiKey })
}

export const setModel = (model: ChatModel) => {
  write(KEYS.model, model)
  useSettings.setState({ model })
}

export const setEffort = (effort: ThinkingEffort) => {
  write(KEYS.effort, effort)
  useSettings.setState({ effort })
}

export const setSearch = (search: boolean) => {
  write(KEYS.search, String(search))
  useSettings.setState({ search })
}

/** 超长内容直接截断，输入框的 maxLength 也会拦住，防止绕过界面写入 */
export const setCustomInstructions = (customInstructions: string) => {
  const value = customInstructions.slice(0, MAX_CUSTOM_INSTRUCTIONS)
  write(KEYS.customInstructions, value)
  useSettings.setState({ customInstructions: value })
}

export const setSiderCollapsed = (siderCollapsed: boolean) => {
  write(KEYS.siderCollapsed, String(siderCollapsed))
  useSettings.setState({ siderCollapsed })
}
