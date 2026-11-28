/**
 * Tsugumi MV3 Background Service Worker
 * 职责：
 * 1. 响应浏览器工具栏插件图标点击，向当前标签页发送「切回原版 / 开启 Tsugumi」瞬时切换指令；
 * 2. 代理跨域公开 API 请求（`api.bgm.tv` 每日放送、搜索建议、以及条目页容灾读取），规避镜像域名 CORS 限制。
 */

chrome.action.onClicked.addListener((tab) => {
  if (tab.id != null) {
    chrome.tabs.sendMessage(tab.id, { type: 'TSUGUMI_TOGGLE_UI' }).catch(() => {})
  }
})

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'TSUGUMI_FETCH_JSON' && typeof msg.url === 'string') {
    fetch(msg.url, {
      headers: {
        'Accept': 'application/json',
      },
    })
      .then(async (res) => {
        if (!res.ok)
          throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        sendResponse({ ok: true, data })
      })
      .catch((err) => {
        sendResponse({ ok: false, error: String(err?.message || err) })
      })
    return true
  }
  return false
})
