import { createRoot } from 'react-dom/client'
import { App } from './app/App.js'
import { setupTheme } from './app/theme.js'
import { AccountCallback } from './components/account/AccountCallback.js'
import { ensureKatex } from './services/markdown/katex.js'
import './app/theme.css'
import './app/global.css'

ensureKatex()
setupTheme()

// 平台授权回调只渲染结果页，不初始化会话数据库
const callback = new URLSearchParams(window.location.search).has('oauth_callback')
createRoot(document.getElementById('root') as HTMLElement).render(
  callback ? <AccountCallback /> : <App />
)
