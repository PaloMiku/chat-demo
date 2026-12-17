import { create } from 'zustand'
import { hasCredential } from '../../services/credential.js'

/** 设置弹窗的分组：账户与额度 / 通用设置 / 数据管理 */
export type SettingsSection = 'account' | 'general' | 'data'

/** 设置弹窗：侧边栏底部、没有 API Key 时的操作与 401 提示都可以打开；section 为打开时选中的分组 */
export const useSettingsDialog = create(() => ({
  open: false,
  section: 'general' as SettingsSection,
}))

export const openSettings = (section: SettingsSection) =>
  useSettingsDialog.setState({ open: true, section })

export const closeSettings = () => useSettingsDialog.setState({ open: false })

/** 没有可用凭据时打开设置并选中登录与 API Key 所在的「账户」，返回是否已登录 */
export const ensureApiKey = () => {
  if (hasCredential()) {
    return true
  }
  openSettings('account')
  return false
}
