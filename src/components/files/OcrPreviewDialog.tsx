import { useTranslate } from '../../i18n/index.js'
import { copyText } from '../../utils/clipboard.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import { showToast } from '../base/toastState.js'
import { closeOcrPreview, useOcrPreview } from './ocrPreviewState.js'
import styles from './OcrPreview.module.css'

/** 文档识别结果：只读预览，避免把识别文本塞进消息气泡 */
export const OcrPreviewDialog = () => {
  const t = useTranslate()
  const preview = useOcrPreview((state) => state.preview)
  if (!preview) {
    return null
  }
  return (
    <Modal
      title={preview.name}
      closable
      className={styles.dialog}
      mainClassName={styles.main}
      onClose={closeOcrPreview}
      footer={
        <div className={styles.actions}>
          <Button
            variant="outlined"
            size="m"
            onClick={async () => {
              if (await copyText(preview.text)) {
                showToast({ key: 'copied' })
              } else {
                showToast({ key: 'copyFailed' })
              }
            }}
          >
            {t('copy')}
          </Button>
          <Button size="m" onClick={closeOcrPreview}>
            {t('close')}
          </Button>
        </div>
      }
    >
      {preview.pages ? (
        <div className={styles.meta}>
          {t('ocrPreviewMeta', {
            count: preview.pages,
            chars: preview.text.length.toLocaleString(),
          })}
        </div>
      ) : null}
      <pre className={styles.text}>{preview.text || t('ocrPreviewEmpty')}</pre>
    </Modal>
  )
}
