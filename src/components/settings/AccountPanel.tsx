import { useState } from 'react'
import { useIsMobile } from '../../app/viewport.js'
import { useTranslate } from '../../i18n/index.js'
import {
  accountErrorMessage,
  canUseAccountLogin,
  signOutAccount,
  startAccountLogin,
  useAccount,
} from '../../services/account.js'
import { formatBalance, formatMoney, refreshBalance, useBalance } from '../../services/balance.js'
import { TOP_UP_URL, USAGE_URL } from '../../services/deepseekUrls.js'
import { IconLoadingOutline16, IconRefreshOutline16, IconUserOutline16 } from '../base/icons.js'
import { IconButton } from '../base/IconButton.js'
import { ApiKeyConfirm, ApiKeyField, useApiKeyEditor } from './ApiKeyField.js'
import styles from './AccountPanel.module.css'

type ApiKeyEditor = ReturnType<typeof useApiKeyEditor>

/**
 * 「账户与额度」：DeepSeek 账号一键登录、余额与充值，以及手动 API Key。
 * 账号登录优先于 API Key；退出登录后自动回到 API Key。
 */
export const AccountPanel = ({ apiKeyEditor }: { apiKeyEditor: ApiKeyEditor }) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const token = useAccount((state) => state.token)
  const user = useAccount((state) => state.user)
  const phase = useAccount((state) => state.phase)
  const error = useAccount((state) => state.error)
  const [signingOut, setSigningOut] = useState(false)

  return (
    <div className={styles.panel}>
      <section className={styles.account}>
        <div className={styles.avatar} aria-hidden>
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            <IconUserOutline16 />
          )}
        </div>
        <div className={styles.identity}>
          <div className={styles.title}>
            {token ? user?.name || t('accountTitle') : t('accountTitle')}
          </div>
          <div className={styles.description}>
            {token
              ? user?.contact || t('accountSignedInDescription')
              : canUseAccountLogin
                ? t('accountSignedOutDescription')
                : t('accountLoginUnavailable')}
          </div>
          {error ? <div className={styles.error}>{accountErrorMessage(error)}</div> : null}
        </div>
        {token ? (
          <button
            type="button"
            className={styles.textButton}
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true)
              try {
                await signOutAccount()
                void refreshBalance(true)
              } finally {
                setSigningOut(false)
              }
            }}
          >
            {t('accountSignOut')}
          </button>
        ) : canUseAccountLogin ? (
          <button
            type="button"
            className={styles.signIn}
            disabled={phase === 'signingIn'}
            onClick={() => void startAccountLogin()}
          >
            {phase === 'signingIn' ? (
              <>
                <span className={styles.spinner}>
                  <IconLoadingOutline16 />
                </span>
                {t('accountSigningIn')}
              </>
            ) : (
              t('accountSignIn')
            )}
          </button>
        ) : null}
      </section>
      {!token && canUseAccountLogin ? (
        <div className={styles.hint}>{t('accountLoginExperimental')}</div>
      ) : null}
      {token ? <div className={styles.hint}>{t('accountSignedInDescription')}</div> : null}

      <BalanceCard />

      <div className={styles.divider}>
        <span>{t('accountApiKeyAlternative')}</span>
      </div>
      {token ? <div className={styles.hint}>{t('accountApiKeyHint')}</div> : null}
      <ApiKeyField editor={apiKeyEditor} />
      {isMobile ? <ApiKeyConfirm editor={apiKeyEditor} /> : null}
      <div className={styles.notice}>
        {token ? t('accountTokenNotice') : t('apiKeySavedLocally')}
      </div>
    </div>
  )
}

const BalanceCard = () => {
  const t = useTranslate()
  const status = useBalance((state) => state.status)
  const balance = useBalance((state) => state.balance)
  const error = useBalance((state) => state.error)
  const [refreshing, setRefreshing] = useState(false)

  const refresh = async () => {
    if (refreshing) {
      return
    }
    setRefreshing(true)
    try {
      await refreshBalance(true)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <section className={styles.balanceCard}>
      <div className={styles.balanceHead}>
        <span>{t('accountBalanceTitle')}</span>
        <IconButton
          icon={<IconRefreshOutline16 />}
          tooltip={t('accountRefresh')}
          disabled={refreshing || status === 'loading'}
          onClick={() => void refresh()}
        />
      </div>
      <div className={styles.balanceAmount}>
        {balance ? (
          formatBalance(balance)
        ) : status === 'loading' ? (
          <span className={styles.loadingValue} />
        ) : (
          '--'
        )}
      </div>
      <div className={styles.balanceMeta}>
        {balance
          ? t('balanceBreakdown', {
              toppedUp: formatMoney(balance.currency, balance.toppedUp),
              granted: formatMoney(balance.currency, balance.granted),
            })
          : status === 'error'
            ? error === 'unauthorized'
              ? t('balanceUnauthorized')
              : t('balanceError')
            : status === 'loading'
              ? t('balanceLoading')
              : t('balanceEmpty')}
      </div>
      <div className={styles.balanceActions}>
        <a className={styles.primaryLink} href={TOP_UP_URL} target="_blank" rel="noreferrer">
          {t('topUp')}
        </a>
        <a className={styles.secondaryLink} href={USAGE_URL} target="_blank" rel="noreferrer">
          {t('accountUsage')}
        </a>
      </div>
    </section>
  )
}
