import { useTranslate } from '../../i18n/index.js'
import { memo, useEffect, useMemo, useReducer, useState } from 'react'
import Prism from 'prismjs'
import {
  getHighlightLang,
  isHighlightLoaded,
  loadHighlight,
} from '../../services/markdown/highlight.js'
import { IconCheckOutline16, IconCopyOutline16 } from '../base/icons.js'
import { showToast } from '../base/toastState.js'
import { copyText } from '../../utils/clipboard.js'
import { HtmlPreview } from './HtmlPreview.js'
import { MermaidDiagram } from './MermaidDiagram.js'
import styles from './CodeBlock.module.css'

type PreviewKind = 'html' | 'svg'

/** 可以渲染预览的语言；语言标记后面可能带标题等参数，只取第一个词 */
const getPreviewKind = (infostring: string): PreviewKind | null => {
  switch (infostring.trim().split(/\s+/)[0]?.toLowerCase()) {
    case 'html':
    case 'htm':
    case 'xhtml':
      return 'html'
    case 'svg':
      return 'svg'
    default:
      return null
  }
}

/** 分段切换：预览 / 源码、图表 / 代码共用同一套样式 */
const Switch = ({
  label,
  items,
}: {
  label: string
  items: { key: string; text: string; active: boolean; onSelect: () => void }[]
}) => (
  <div className="md-code-block-switch" aria-label={label}>
    {items.map((item) => (
      <button
        key={item.key}
        type="button"
        className={styles.button}
        aria-pressed={item.active}
        onClick={item.onSelect}
      >
        {item.text}
      </button>
    ))}
  </div>
)

/** 代码块标题栏：左侧语言名或切换，右侧复制 */
const CodeInfoRow = ({
  code,
  infostring,
  switchLabel,
  switchItems,
}: {
  code: string
  infostring: string
  switchLabel?: string
  switchItems?: { key: string; text: string; active: boolean; onSelect: () => void }[]
}) => {
  const t = useTranslate()
  const [copied, setCopied] = useState(false)
  return (
    <div className={styles.container}>
      {switchLabel && switchItems ? (
        <Switch label={switchLabel} items={switchItems} />
      ) : (
        <span className={styles.name}>{infostring}</span>
      )}
      <button
        type="button"
        className={styles.button}
        onClick={async () => {
          if (!(await copyText(code))) {
            showToast({ key: 'copyFailed' })
            return
          }
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? <IconCheckOutline16 /> : <IconCopyOutline16 />}
        <span>{t(copied ? 'copied' : 'copy')}</span>
      </button>
    </div>
  )
}

/** 代码块：语言包按需加载，不支持或尚未加载的语言按纯文本显示 */
export const CodeBlock = memo(function CodeBlock({
  code,
  infostring,
  loading = false,
}: {
  code: string
  infostring: string
  loading?: boolean
}) {
  const t = useTranslate()
  const isMermaid = infostring.toLowerCase() === 'mermaid'
  const previewKind = getPreviewKind(infostring)
  const [showDiagram, setShowDiagram] = useState(true)
  // HTML / SVG 默认渲染结果，可切回源码；流式期间保持源码，避免每来一段就重载 iframe
  const [showPreview, setShowPreview] = useState(true)
  // 语言包注册在全局 Prism 上，每次渲染直接判断；加载完成后触发一次重渲染
  const rerender = useReducer((n: number) => n + 1, 0)[1]
  const lang = getHighlightLang(infostring)
  const loaded = lang !== null && isHighlightLoaded(lang)
  useEffect(() => {
    if (lang === null || loaded) {
      return
    }
    let unmounted = false
    loadHighlight(lang).then(() => {
      if (!unmounted) {
        rerender()
      }
    })
    return () => {
      unmounted = true
    }
  }, [lang, loaded, rerender])
  const renderedHtml = useMemo(() => {
    const name = lang !== null && loaded ? lang : 'plaintext'
    return Prism.highlight(code, Prism.languages[name], name)
  }, [code, lang, loaded])
  const previewing = previewKind !== null && showPreview && !loading
  const switchItems = isMermaid
    ? [
        {
          key: 'diagram',
          text: t('mermaidDiagram'),
          active: showDiagram,
          onSelect: () => setShowDiagram(true),
        },
        {
          key: 'code',
          text: t('mermaidCode'),
          active: !showDiagram,
          onSelect: () => setShowDiagram(false),
        },
      ]
    : previewKind !== null && !loading
      ? [
          {
            key: 'preview',
            text: t('codePreview'),
            active: showPreview,
            onSelect: () => setShowPreview(true),
          },
          {
            key: 'source',
            text: t('codeSource'),
            active: !showPreview,
            onSelect: () => setShowPreview(false),
          },
        ]
      : undefined
  return (
    <div className="md-code-block">
      <div className="md-code-block-banner">
        <CodeInfoRow
          code={code}
          infostring={infostring}
          switchLabel={
            isMermaid
              ? t('mermaidSwitchLabel')
              : previewKind !== null && !loading
                ? t('codeSwitchLabel')
                : undefined
          }
          switchItems={switchItems}
        />
      </div>
      {isMermaid && showDiagram ? (
        <MermaidDiagram code={code} loading={loading} />
      ) : previewing && previewKind ? (
        <HtmlPreview code={code} kind={previewKind} title={t('codePreview')} />
      ) : (
        <pre dangerouslySetInnerHTML={{ __html: renderedHtml }}></pre>
      )}
    </div>
  )
})
