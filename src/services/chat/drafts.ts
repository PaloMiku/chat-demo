import { create } from 'zustand'
import type { TranslationMessage } from '../../i18n/index.js'
import { createId } from '../../utils/id.js'
import {
  cancelUpload,
  isImage,
  resolveMimeType,
  uploadAttachment,
  validateFiles,
  type UploadTask,
} from '../attachments.js'
import {
  describeOcrError,
  isRetryableOcrError,
  pagesToText,
  recognizeDocument,
  validateOcrFiles,
} from '../ocr.js'
import type { Credential } from '../credential.js'
import type { FileAttachment } from './types.js'

/** 文档 OCR 的识别状态；缺省表示普通附件，走 Files API 上传 */
export type OcrState = {
  status: 'processing' | 'done' | 'error'
  /** 识别出的全文，多页时带页码标记 */
  text?: string
  pages?: number
  /** 有页面输出达到上限，文本不完整 */
  truncated?: boolean
  error?: TranslationMessage
  retryable?: boolean
}

export type DraftAttachment = {
  /** 本地标识，也是 IndexedDB 原件与上传任务的 key */
  id: string
  file: File
  isImage: boolean
  ocr?: OcrState
}

type Draft = { text: string; attachments: DraftAttachment[] }

export const EMPTY_DRAFT: Draft = { text: '', attachments: [] }

/** 草稿只保存在本次页面的内存中，独立于会话详情缓存；null 是新对话的草稿。 */
export const useDrafts = create<{ drafts: Map<string | null, Draft> }>(() => ({
  drafts: new Map(),
}))

export const getDraft = (sessionId: string | null): Draft =>
  useDrafts.getState().drafts.get(sessionId) ?? EMPTY_DRAFT

const updateDraft = (sessionId: string | null, update: (draft: Draft) => Draft) =>
  useDrafts.setState((state) => {
    const draft = update(state.drafts.get(sessionId) ?? EMPTY_DRAFT)
    const drafts = new Map(state.drafts)
    if (draft.text || draft.attachments.length > 0) {
      drafts.set(sessionId, draft)
    } else {
      drafts.delete(sessionId)
    }
    return { drafts }
  })

export const setDraftText = (sessionId: string | null, text: string) =>
  updateDraft(sessionId, (draft) => ({ ...draft, text }))

const updateAttachment = (
  sessionId: string | null,
  attachmentId: string,
  update: (attachment: DraftAttachment) => DraftAttachment
) =>
  updateDraft(sessionId, (draft) => ({
    ...draft,
    attachments: draft.attachments.map((item) => (item.id === attachmentId ? update(item) : item)),
  }))

const upload = (attachment: DraftAttachment, credential: Credential) => {
  // 上传任务负责记录错误，输入框的附件卡片展示失败及重试入口。
  void uploadAttachment(
    credential,
    attachment.id,
    attachment.file,
    attachment.file.name,
    attachment.isImage
  ).catch(() => {})
}

/** 识别任务的取消入口；删除附件或清空草稿时中止请求 */
const ocrControllers = new Map<string, AbortController>()

const cancelOcr = (id: string) => {
  ocrControllers.get(id)?.abort()
  ocrControllers.delete(id)
}

/** 开始（或重新开始）文档识别，结果写回草稿附件 */
const runOcr = (sessionId: string | null, attachment: DraftAttachment, credential: Credential) => {
  cancelOcr(attachment.id)
  const controller = new AbortController()
  ocrControllers.set(attachment.id, controller)
  void recognizeDocument(credential, attachment.file, controller.signal)
    .then((document) => {
      if (controller.signal.aborted) {
        return
      }
      const text = pagesToText(document.pages).trim()
      updateAttachment(sessionId, attachment.id, (item) => ({
        ...item,
        ocr: text
          ? {
              status: 'done',
              text,
              pages: document.pageCount,
              truncated: document.truncated,
            }
          : { status: 'error', error: { key: 'ocrNoText' }, retryable: false },
      }))
    })
    .catch((error: unknown) => {
      if (controller.signal.aborted) {
        return
      }
      updateAttachment(sessionId, attachment.id, (item) => ({
        ...item,
        ocr: {
          status: 'error',
          error: describeOcrError(error),
          retryable: isRetryableOcrError(error),
        },
      }))
    })
    .finally(() => {
      if (ocrControllers.get(attachment.id) === controller) {
        ocrControllers.delete(attachment.id)
      }
    })
}

/** 整批校验通过后才加入草稿并开始上传。 */
export const addDraftFiles = (
  sessionId: string | null,
  files: File[],
  credential: Credential
): TranslationMessage | null => {
  if (files.length === 0) {
    return null
  }
  const error = validateFiles(files, getDraft(sessionId).attachments.length)
  if (error) {
    return error
  }
  const added = files.map(
    (file): DraftAttachment => ({
      id: createId(),
      file,
      isImage: isImage(resolveMimeType(file)),
    })
  )
  updateDraft(sessionId, (draft) => ({ ...draft, attachments: [...draft.attachments, ...added] }))
  added.forEach((attachment) => upload(attachment, credential))
  return null
}

/** 文档识别：不走 Files API，直接把 OCR 文本随消息发送 */
export const addDraftDocuments = (
  sessionId: string | null,
  files: File[],
  credential: Credential
): TranslationMessage | null => {
  if (files.length === 0) {
    return null
  }
  const error = validateOcrFiles(files, getDraft(sessionId).attachments.length)
  if (error) {
    return error
  }
  const added = files.map(
    (file): DraftAttachment => ({
      id: createId(),
      file,
      // 识别结果以文件卡片展示，不按图片处理，也不会作为图片进入请求
      isImage: false,
      ocr: { status: 'processing' },
    })
  )
  updateDraft(sessionId, (draft) => ({ ...draft, attachments: [...draft.attachments, ...added] }))
  added.forEach((attachment) => runOcr(sessionId, attachment, credential))
  return null
}

export const retryDraftAttachment = (
  sessionId: string | null,
  attachmentId: string,
  credential: Credential
) => {
  const attachment = getDraft(sessionId).attachments.find((item) => item.id === attachmentId)
  if (!attachment) {
    return
  }
  if (attachment.ocr) {
    updateAttachment(sessionId, attachmentId, (item) => ({
      ...item,
      ocr: { status: 'processing' },
    }))
    runOcr(sessionId, attachment, credential)
    return
  }
  upload(attachment, credential)
}

/** 发送按钮和实际提交共用规则：有内容，且全部附件已就绪。 */
export const prepareDraftMessage = (draft: Draft, tasks: Record<string, UploadTask>) => {
  const text = draft.text.trim()
  if (!text && draft.attachments.length === 0) {
    return null
  }
  const files: (FileAttachment & { blob?: Blob })[] = []
  for (const attachment of draft.attachments) {
    if (attachment.ocr) {
      // 识别失败或仍在识别中都拦住发送，避免把空文档带进请求
      if (attachment.ocr.status !== 'done' || !attachment.ocr.text) {
        return null
      }
      files.push({
        id: attachment.id,
        serverId: null,
        name: attachment.file.name,
        size: attachment.file.size,
        isImage: false,
        mimeType: resolveMimeType(attachment.file),
        text: attachment.ocr.text,
        pages: attachment.ocr.pages,
      })
      continue
    }
    const task = tasks[attachment.id]
    if (task?.status !== 'done' || !task.serverId) {
      return null
    }
    files.push({
      id: attachment.id,
      serverId: task.serverId,
      name: attachment.file.name,
      size: attachment.file.size,
      isImage: attachment.isImage,
      mimeType: resolveMimeType(attachment.file),
      blob: attachment.file,
    })
  }
  return { text, files }
}

export const removeDraftAttachment = (sessionId: string | null, attachmentId: string) => {
  const attachment = getDraft(sessionId).attachments.find((item) => item.id === attachmentId)
  if (!attachment) {
    return
  }
  if (attachment.ocr) {
    cancelOcr(attachmentId)
  } else {
    cancelUpload(attachment.id)
  }
  updateDraft(sessionId, (draft) => ({
    ...draft,
    attachments: draft.attachments.filter((item) => item.id !== attachmentId),
  }))
}

/** 发送成功后原件与 serverId 已交给会话，保留上传完成态。 */
export const clearSentDraft = (sessionId: string | null) => {
  updateDraft(sessionId, () => EMPTY_DRAFT)
}

/** 删除会话或替换历史成功后，释放尚未发送的草稿及上传任务。 */
export const clearDraft = (sessionId: string | null) => {
  getDraft(sessionId).attachments.forEach((attachment) => {
    if (attachment.ocr) {
      cancelOcr(attachment.id)
    } else {
      cancelUpload(attachment.id)
    }
  })
  updateDraft(sessionId, () => EMPTY_DRAFT)
}

export const clearAllDrafts = () => {
  for (const draft of useDrafts.getState().drafts.values()) {
    draft.attachments.forEach((attachment) => {
      if (attachment.ocr) {
        cancelOcr(attachment.id)
      } else {
        cancelUpload(attachment.id)
      }
    })
  }
  useDrafts.setState({ drafts: new Map() })
}
