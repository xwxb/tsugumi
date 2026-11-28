import type { UserProfile } from '~/types/bangumi'
import { extractBgImageUrl, upgradeAvatarUrl } from '~/utils/url'

/**
 * 从任意 Bangumi 页面 Document 提取当前登录用户信息与安全令牌 gh (formhash)
 */
export function parseUserProfile(doc: Document): UserProfile {
  // 1. 提取 formhash / gh
  let gh = ''
  const formInput = doc.querySelector<HTMLInputElement>('input[name="formhash"]')
  if (formInput?.value) {
    gh = formInput.value.trim()
  }
  if (!gh) {
    const logoutOrGh = doc.querySelector<HTMLAnchorElement>('a[href*="logout/"], a[href*="gh="]')
    const href = logoutOrGh?.getAttribute('href') || ''
    const mLogout = href.match(/\/logout\/([a-zA-Z0-9]+)/)
    const mGh = href.match(/[?&]gh=([a-zA-Z0-9]+)/)
    gh = mLogout?.[1] || mGh?.[1] || ''
  }
  if (!gh) {
    const html = doc.documentElement?.innerHTML || ''
    const m = html.match(/[?&]gh=([a-zA-Z0-9]{6,16})/) || html.match(/\/logout\/([a-zA-Z0-9]{6,16})/)
    if (m)
      gh = m[1]
  }

  // 2. 提取顶栏用户头像与链接 (.idBadgerNeue 或 #dock，兼容原站绝对链接 https://bgm.tv/user/:uid)
  const avatarLink = doc.querySelector<HTMLAnchorElement>(
    '.idBadgerNeue a.avatar, #badgeUserPanel li.single a[href*="/user/"]:not([href*="doujin."]), #dock li.first a[href*="/user/"], #dock a[href*="/user/"]',
  )
  const rawUserUrl = avatarLink?.getAttribute('href') || ''
  const userIdMatch = rawUserUrl.match(/\/user\/([^/?#]+)/)
  const id = userIdMatch ? decodeURIComponent(userIdMatch[1]) : ''

  const avatarSpan = doc.querySelector<HTMLElement>('.idBadgerNeue .avatarNeue')
  const avatarRaw = extractBgImageUrl(avatarSpan?.getAttribute('style'))
    || doc.querySelector<HTMLImageElement>('.idBadgerNeue img')?.getAttribute('src')
    || ''

  // 用户名优先取 #dock 首页链接文本（原站 .idBadgerNeue a.avatar 无昵称文本且无 title 属性）
  let name = ''
  const dockUser = doc.querySelector<HTMLElement>('#dock li.first a[href*="/user/"], #dock a[href*="/user/"]')
  if (dockUser?.textContent?.trim()) {
    name = dockUser.textContent.trim()
  }
  if (!name) {
    const titleAttr = avatarLink?.getAttribute('title') || avatarSpan?.getAttribute('title') || ''
    if (titleAttr && titleAttr !== '时光机' && titleAttr !== '我的时光机') {
      name = titleAttr.trim()
    }
  }
  if (!name) {
    name = id
  }

  const notifyEl = doc.querySelector<HTMLElement>('#notify_count, .notify_count')
  const notifyCount = Number.parseInt(notifyEl?.textContent?.trim() || '0', 10) || 0

  const isLoggedIn = Boolean(
    id
    || doc.querySelector('#prgManager, #badgeUserPanel, #dock a.logout, #dock a[href*="/logout/"]'),
  )

  return {
    id,
    name: name || (isLoggedIn ? 'Bangumi 用户' : '访客'),
    avatar: upgradeAvatarUrl(avatarRaw),
    url: id ? `/user/${encodeURIComponent(id)}` : '/login',
    isLoggedIn,
    gh,
    notifyCount,
  }
}
