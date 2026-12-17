import { useTranslate } from '../../i18n/index.js'
import {
  MAX_CUSTOM_INSTRUCTIONS,
  setCustomInstructions,
  useSettings,
} from '../../services/settings.js'
import styles from './Settings.module.css'

/**
 * 自定义提示词：内容会追加到系统提示词后随每条消息发送。
 * 输入即保存，与主题、语言这类设置一致；字数上限同时由 maxLength 和服务层兜底。
 */
export const CustomPromptSetting = () => {
  const t = useTranslate()
  const value = useSettings((state) => state.customInstructions)
  return (
    <div className={styles.prompt}>
      <div className={styles.promptHead}>
        <div className={styles.label}>{t('settingsCustomPrompt')}</div>
        <span className={styles.promptCount} aria-hidden>
          {value.length} / {MAX_CUSTOM_INSTRUCTIONS}
        </span>
      </div>
      <div className={styles.description}>{t('settingsCustomPromptDescription')}</div>
      <textarea
        className={styles.promptInput}
        value={value}
        rows={4}
        maxLength={MAX_CUSTOM_INSTRUCTIONS}
        aria-label={t('settingsCustomPrompt')}
        placeholder={t('settingsCustomPromptPlaceholder')}
        onChange={(event) => setCustomInstructions(event.target.value)}
      />
      <div className={styles.promptFooter}>
        <span className={styles.description}>{t('settingsCustomPromptHint')}</span>
        {value ? (
          <button
            type="button"
            className={styles.promptClear}
            onClick={() => setCustomInstructions('')}
          >
            {t('settingsCustomPromptClear')}
          </button>
        ) : null}
      </div>
    </div>
  )
}
