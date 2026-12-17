import { memo, useEffect, useRef, useState } from 'react'
import { useTheme } from '../../app/theme.js'
import styles from './HtmlPreview.module.css'

/** 预览高度按内容自适应，超过上限后在 iframe 内滚动 */
const MIN_HEIGHT = 120
const MAX_HEIGHT = 520
const DEFAULT_HEIGHT = 220

/** 预览页把自己算好的高度发给父窗口；sandbox 没有 allow-same-origin，只能用 postMessage */
const HEIGHT_MESSAGE = 'chat-demo:preview-height'

const REPORTER = `<script>
(() => {
  const post = () => parent.postMessage(
    { type: '${HEIGHT_MESSAGE}', height: Math.ceil(document.documentElement.scrollHeight) },
    '*'
  )
  addEventListener('load', post)
  if ('ResizeObserver' in window) new ResizeObserver(post).observe(document.documentElement)
  setTimeout(post, 80)
})()
</script>`

const baseCss = (dark: boolean) => `
  :root { color-scheme: ${dark ? 'dark' : 'light'}; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    padding: 16px;
    background: ${dark ? '#1b1b1f' : '#ffffff'};
    color: ${dark ? '#e8e8e8' : '#1a1a1a'};
    font: 14px/1.6 -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
    overflow-wrap: break-word;
  }
  a { color: ${dark ? '#8ab4ff' : '#2f6fed'}; }
  img, svg, video, canvas { max-width: 100%; height: auto; }
  pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  pre { overflow: auto; }
`

/** 生成的 HTML 文档：整页 HTML 直接沿用，SVG 单独居中展示 */
const buildDocument = (code: string, kind: 'html' | 'svg', dark: boolean) => {
  const style = `<meta charset="utf-8"><meta name="color-scheme" content="${dark ? 'dark' : 'light'}"><style>${baseCss(dark)}</style>`
  if (kind === 'svg') {
    return `<!doctype html><html><head>${style}<style>body{display:grid;place-items:center;min-height:120px}</style></head><body>${code}${REPORTER}</body></html>`
  }
  return `<!doctype html><html><head>${style}<base target="_blank"></head><body>${code}${REPORTER}</body></html>`
}

/**
 * 代码块里的 HTML / SVG 预览。
 * iframe 只给脚本、表单、弹窗权限，不给 allow-same-origin：
 * 预览里的脚本拿不到父页面 DOM、Cookie 和 localStorage，出错也影响不到聊天界面。
 */
export const HtmlPreview = memo(function HtmlPreview({
  code,
  kind,
  title,
}: {
  code: string
  kind: 'html' | 'svg'
  title: string
}) {
  const dark = useTheme() === 'dark'
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(DEFAULT_HEIGHT)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) {
        return
      }
      const data = event.data as { type?: unknown; height?: unknown } | null
      if (data?.type !== HEIGHT_MESSAGE || typeof data.height !== 'number') {
        return
      }
      setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(data.height))))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return (
    <div className={styles.wrapper}>
      <iframe
        ref={frameRef}
        className={styles.frame}
        style={{ height }}
        title={title}
        sandbox="allow-scripts allow-forms allow-modals allow-popups"
        referrerPolicy="no-referrer"
        srcDoc={buildDocument(code, kind, dark)}
      />
    </div>
  )
})
