/**
 * Tsugumi Content Script Entry (Manifest V3, run_at: "document_start")
 *
 * 零闪烁接管流程：
 * 1. `document_start` 阶段同步检查路由是否命中 `/` 或 `/subject/:id`，
 *    命中则 0ms 写入 `html.tsugumi-takeover` 与 `data-tsu-theme`，配合 `early-guard.css` 瞬间锁死底色并隐藏原站节点；
 * 2. `DOMContentLoaded` 就绪后提取原站 DOM 数据，挂载 `#tsugumi` Shadow DOM 宿主实现完全样式隔离。
 */

import 'uno.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '~/App.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import MAIN_CSS from '~/styles/main.css?inline'
import RESET_CSS from '~/styles/reset.css?inline'
import VARS_CSS from '~/styles/variables.css?inline'
import { matchTsugumiRoute } from '~/utils/url'

const DISABLED_STORAGE_KEY = 'tsugumi:use-native'
const THEME_STORAGE_KEY = 'tsugumi:theme'
const NOTIFY_MODE_STORAGE_KEY = 'tsugumi:notify-mode'

function isTopWindow(): boolean {
  try {
    return window.self === window.top
  }
  catch {
    return false
  }
}

/**
 * 判断原站是否返回了服务端报错页 / 网关异常页（如 HTTP 500、502/504、空响应壳），
 * 遇到此类残页时不应强行挂载半残的桌面，而应解除接管还原原站错误提示（唯独条目页允许走 v0 API 容灾）。
 */
function isBrokenServerDocument(): boolean {
  const hasBangumiChrome = Boolean(
    document.querySelector('#headerNeue2, #header, #dock, #main, #wrapperNeue, .wrapperNeue, #prgManager, #columnHomeA, #columnSubjectHomeA, #columnSubjectBrowserA, #rakuenHeader, #eden_tpc_list'),
  )
  if (hasBangumiChrome)
    return false

  const title = (document.title || '').trim()
  const bodyText = (document.body?.innerText || '').trim()
  if (/^(?:50\d\b|Error\b|This page isn|站点维护|cloudflare)/i.test(title))
    return true
  if (!bodyText || (bodyText.length < 240 && /\b(?:HTTP ERROR 5\d\d|502 Bad Gateway|504 Gateway|Internal Server Error)\b/i.test(bodyText)))
    return true
  return false
}

function applyImmediateDocumentStartGuard() {
  if (!isTopWindow())
    return
  const route = matchTsugumiRoute(window.location.pathname, window.location.search)
  const useNative = localStorage.getItem(DISABLED_STORAGE_KEY) === '1'
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY)
  const prefersDark = savedTheme === 'dark'

  document.documentElement.setAttribute('data-tsu-theme', prefersDark ? 'dark' : 'light')
  if (route && !useNative) {
    document.documentElement.classList.add('tsugumi-takeover')
    const savedNotifyMode = localStorage.getItem(NOTIFY_MODE_STORAGE_KEY) || 'both'
    if (savedNotifyMode === 'both' || savedNotifyMode === 'ukagaka') {
      document.documentElement.classList.add('tsugumi-show-ukagaka')
    }
  }
}

function mountTsugumiApp() {
  if (!isTopWindow())
    return
  if (document.getElementById('tsugumi'))
    return

  const currentRoute = matchTsugumiRoute(window.location.pathname, window.location.search)
  if (isBrokenServerDocument() && currentRoute?.view !== 'subject') {
    document.documentElement.classList.remove('tsugumi-takeover')
    return
  }

  const host = document.createElement('div')
  host.id = 'tsugumi'
  const shadow = host.attachShadow({ mode: 'open' })

  const baseStyle = document.createElement('style')
  const bundledComponentCss = (globalThis as { __TSUGUMI_BUNDLED_CSS__?: string }).__TSUGUMI_BUNDLED_CSS__ || ''
  baseStyle.textContent = `${RESET_CSS}\n${VARS_CSS}\n${MAIN_CSS}\n${bundledComponentCss}`
  shadow.appendChild(baseStyle)

  if (!bundledComponentCss && typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    const linkEl = document.createElement('link')
    linkEl.rel = 'stylesheet'
    linkEl.href = chrome.runtime.getURL('dist/contentScripts/style.css')
    shadow.appendChild(linkEl)
  }

  const mountRoot = document.createElement('div')
  shadow.appendChild(mountRoot)
  document.body.appendChild(host)

  try {
    const pinia = createPinia()
    const app = createApp(App)
    app.use(pinia)

    const store = useTsugumiStore(pinia)
    store.bootstrapFromCurrentDocument()

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg?.type === 'TSUGUMI_TOGGLE_UI') {
          store.setUseNativeUI(!store.useNativeUI)
        }
      })
    }

    app.mount(mountRoot)
  }
  catch (err) {
    console.error('[Tsugumi] Failed to mount extension UI, falling back to native Bangumi page:', err)
    document.documentElement.classList.remove('tsugumi-takeover')
  }
}

if (isTopWindow()) {
  applyImmediateDocumentStartGuard()
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountTsugumiApp, { once: true })
  }
  else {
    mountTsugumiApp()
  }
}
