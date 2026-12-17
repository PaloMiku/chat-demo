import clsx from 'clsx'
import { useTranslate } from '../../i18n/index.js'
import { useAccount } from '../../services/account.js'
import { formatBalance, formatMoney, refreshBalance, useBalance } from '../../services/balance.js'
import { newChat, newTemporaryChat, useChatStore } from '../../services/chat/store.js'
import { TOP_UP_URL, USAGE_URL } from '../../services/deepseekUrls.js'
import { useSettings } from '../../services/settings.js'
import {
  IconLoadingOutline16,
  IconTemporaryChatOutline16,
  IconWalletOutline16,
} from '../base/icons.js'
import { Tooltip } from '../base/Tooltip.js'
import { openSettings } from '../settings/settingsDialogState.js'
import styles from './TopActions.module.css'

/**
 * 账户工具栏：余额与临时聊天合成一枚胶囊。
 * 桌面悬浮在内容右上角（overlay）；移动端放进顶栏右侧（inline），
 * 窄屏下收起文字只留图标与金额。
 */
export const TopActions = ({ placement = 'overlay' }: { placement?: 'overlay' | 'inline' }) => {
  const t = useTranslate()
  const temporary = useChatStore(
    (state) => state.activeId !== null && state.sessionCache[state.activeId]?.temporary === true
  )
  return (
    <div className={clsx(styles.toolbar, placement === 'inline' ? styles.inline : styles.overlay)}>
      <BalanceSection />
      <Tooltip
        content={temporary ? t('exitTemporaryChat') : t('temporaryChatDescription')}
        placement="bottom"
      >
        <button
          type="button"
          className={clsx(styles.temporary, temporary && styles.temporaryActive)}
          aria-pressed={temporary}
          aria-label={t(temporary ? 'exitTemporaryChat' : 'temporaryChatNew')}
          onClick={() => (temporary ? newChat() : newTemporaryChat())}
        >
          <IconTemporaryChatOutline16 />
          <span className={styles.temporaryLabel}>{t('temporaryChat')}</span>
        </button>
      </Tooltip>
    </div>
  )
}

/** 余额段：按凭据与请求状态给出三种形态，点击都有明确的去处 */
const BalanceSection = () => {
  const t = useTranslate()
  const apiKey = useSettings((state) => state.apiKey)
  const accountToken = useAccount((state) => state.token)
  const status = useBalance((state) => state.status)
  const balance = useBalance((state) => state.balance)
  const error = useBalance((state) => state.error)

  if (!apiKey && !accountToken) {
    return (
      <button type="button" className={styles.segment} onClick={() => openSettings('account')}>
        <IconWalletOutline16 />
        <span className={styles.balanceLabel}>{t('addApiKey')}</span>
      </button>
    )
  }

  if (!balance) {
    return (
      <button
        type="button"
        className={styles.segment}
        aria-label={t(
          error === 'unauthorized'
            ? 'balanceUnauthorized'
            : status === 'error'
              ? 'balanceError'
              : 'balanceLoading'
        )}
        onClick={() =>
          error === 'unauthorized' ? openSettings('account') : void refreshBalance(true)
        }
      >
        {status === 'loading' ? (
          <span className={styles.spinner}>
            <IconLoadingOutline16 />
          </span>
        ) : (
          <IconWalletOutline16 />
        )}
        <span className={styles.balanceLabel}>{t('balance')}</span>
        <span className={styles.balanceValue}>--</span>
      </button>
    )
  }

  const tooltip =
    error === 'unauthorized'
      ? t('balanceUnauthorized')
      : t('balanceBreakdown', {
          toppedUp: formatMoney(balance.currency, balance.toppedUp),
          granted: formatMoney(balance.currency, balance.granted),
        })

  return (
    <>
      <Tooltip content={tooltip} placement="bottom">
        <a
          className={styles.segment}
          href={USAGE_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={t('accountUsage')}
        >
          <IconWalletOutline16 />
          <span className={styles.balanceLabel}>{t('balance')}</span>
          <span className={styles.balanceValue}>{formatBalance(balance)}</span>
        </a>
      </Tooltip>
      <a
        className={clsx(styles.segment, styles.topUp)}
        href={TOP_UP_URL}
        target="_blank"
        rel="noreferrer"
      >
        {t('topUpShort')}
      </a>
    </>
  )
}
