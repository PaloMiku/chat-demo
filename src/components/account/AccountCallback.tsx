import { useEffect, useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { finishAccountLogin, notifyAccountChanged } from '../../services/account.js'
import { IconCheckOutline16, IconLoadingOutline16, IconWarningOutline16 } from '../base/icons.js'
import styles from './AccountCallback.module.css'

type Phase = 'working' | 'success' | 'error'

/**
 * 平台授权完成后回到本机 /oauth/callback。
 * 在弹窗里兑换 token，然后通知主窗口并自动关闭；整页跳转时返回首页。
 */
export const AccountCallback = () => {
  const t = useTranslate()
  const [phase, setPhase] = useState<Phase>('working')
  const [detail, setDetail] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const code = params.get('code')
    const state = params.get('state')
    const error = params.get('error_description') || params.get('error')
    if (error || !code || !state) {
      setPhase('error')
      setDetail(error)
      return
    }

    let cancelled = false
    void finishAccountLogin(code, state)
      .then(() => {
        if (cancelled) {
          return
        }
        setPhase('success')
        notifyAccountChanged()
        if (window.opener) {
          window.opener.postMessage({ type: 'chat-demo:account' }, location.origin)
          window.setTimeout(() => window.close(), 900)
        } else {
          window.setTimeout(() => location.replace('/'), 900)
        }
      })
      .catch((reason: unknown) => {
        if (cancelled) {
          return
        }
        setPhase('error')
        setDetail(reason instanceof Error ? reason.message : String(reason))
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.icon} data-phase={phase}>
          {phase === 'working' ? (
            <span className={styles.spinner}>
              <IconLoadingOutline16 />
            </span>
          ) : phase === 'success' ? (
            <IconCheckOutline16 />
          ) : (
            <IconWarningOutline16 />
          )}
        </div>
        <div className={styles.title}>
          {phase === 'working'
            ? t('loginCallbackTitle')
            : phase === 'success'
              ? t('loginCallbackSuccess')
              : t('loginCallbackFailed')}
        </div>
        <div className={styles.description}>
          {phase === 'working'
            ? t('accountSigningIn')
            : phase === 'success'
              ? window.opener
                ? t('loginCallbackClosing')
                : t('loginCallbackSuccessDescription')
              : t('loginCallbackFailedDescription')}
        </div>
        {phase === 'error' ? (
          <>
            {detail ? <code className={styles.detail}>{detail}</code> : null}
            <a className={styles.back} href="/">
              {t('loginCallbackBack')}
            </a>
          </>
        ) : null}
      </div>
    </div>
  )
}
