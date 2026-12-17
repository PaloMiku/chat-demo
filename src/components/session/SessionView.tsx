import clsx from 'clsx'
import { useIsMobile } from '../../app/viewport.js'
import { useTranslate } from '../../i18n/index.js'
import type { Session } from '../../services/chat/types.js'
import { newChat } from '../../services/chat/store.js'
import { IconTemporaryChatOutline16 } from '../base/icons.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { MessageList } from '../messages/MessageList.js'
import { MobileHeader } from './MobileHeader.js'
import styles from './SessionView.module.css'

/** 会话页：标题栏（移动端为顶栏）+ 消息列表，输入框吸底 */
export const SessionView = ({
  session,
  streaming,
  siderCollapsed,
}: {
  session: Session
  streaming: boolean
  siderCollapsed: boolean
}) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const title = session.temporary ? t('temporaryChat') : session.title || t('untitledChat')
  return (
    <div className={styles.view}>
      {isMobile ? (
        <MobileHeader title={title} />
      ) : (
        <div className={styles.header}>
          <div className={clsx(styles.title, siderCollapsed && styles.withCollapsedSider)}>
            {title}
          </div>
        </div>
      )}
      {session.temporary ? (
        <div className={styles.temporaryBar}>
          <IconTemporaryChatOutline16 />
          <span>{t('temporaryChatNotice')}</span>
          <button type="button" className={styles.temporaryExit} onClick={newChat}>
            {t('exitTemporaryChat')}
          </button>
        </div>
      ) : null}
      {session.temporary && session.messages.length === 0 ? (
        <div className={styles.temporaryIntro}>
          <div className={styles.temporaryIntroIcon}>
            <IconTemporaryChatOutline16 />
          </div>
          <div className={styles.temporaryIntroTitle}>{t('temporaryChat')}</div>
          <div className={styles.temporaryIntroText}>{t('temporaryChatDescription')}</div>
        </div>
      ) : null}
      <MessageList
        session={session}
        streaming={streaming}
        footer={
          <div className={styles.inputContainer}>
            <ChatInput sessionId={session.id} />
            <div className={styles.caveat}>{t('contentCaveat')}</div>
          </div>
        }
      />
    </div>
  )
}
