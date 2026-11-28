/**
 * Bangumi 个人时间线解析器 (`/user/{uid}/timeline`)
 *
 * 设计目的：
 * Bangumi 原站首页只提供「好友动态」，无法回顾自己的点格子、短评与目录/日志轨迹。
 * 注意个人时间线 DOM 与首页好友时间线存在关键差异：
 * 1. 每条 `li.tml_item` 使用 `<span class="info_full clearit">` 而非首页的 `.info`，且省略重复的用户名链接；
 * 2. 包含多种异构条目：单集进度（附 `.card_tiny`）、条目收藏（附 `.collectInfo` 星级与评价 + `.card`）、
 *    纯文字吐槽（`<p class="status">`）、新建目录/发表日志（附 `.info_sub .tip_j`）。
 * 本模块以无状态纯函数统一提取，与 UI 层完全解耦。
 */

import type { TimelineEntry, UserProfile, UserTimelinePageData } from '~/types/bangumi'
import {
  extractBgImageUrl,
  parseSubjectIdFromHref,
  toLocalBangumiPath,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { extractTimelineInlineHeadline } from './homeParser'

export function parseUserTimelinePage(
  doc: Document,
  fallbackUser?: Partial<Pick<UserProfile, 'id' | 'name' | 'avatar'>>,
): UserTimelinePageData {
  // 提取时间线所属用户信息（兼容完整个人页与 AJAX 片段）
  const headerNameA = doc.querySelector<HTMLAnchorElement>('#headerProfile .nameSingle a, .headerAvatar + .inner a')
  const headerAvatarSpan = doc.querySelector<HTMLElement>('#headerProfile .avatarNeue, .headerAvatar .avatarNeue')
  const filterA = doc.querySelector<HTMLAnchorElement>('#timelineTabs a[href*="/user/"], a[id^="filter_"][href*="/user/"]')
  const uidFromHref = (headerNameA?.getAttribute('href') || filterA?.getAttribute('href') || '').match(/\/user\/([^/?#]+)/)?.[1] || ''

  const userId = uidFromHref || fallbackUser?.id || ''
  const userName = (headerNameA?.textContent || '').trim() || fallbackUser?.name || userId || '我'
  const avatarRaw = extractBgImageUrl(headerAvatarSpan?.getAttribute('style'))
  const avatar = avatarRaw ? upgradeAvatarUrl(avatarRaw) : (fallbackUser?.avatar || '')

  const items: TimelineEntry[] = []
  const tmlRoot = doc.querySelector('#timeline') || doc.querySelector('#tmlContent') || doc.body
  if (!tmlRoot) {
    return { userId, userName, avatar, items }
  }

  let currentHeader = ''

  const parseSingleItem = (li: Element) => {
    const infoEl = li.querySelector('.info_full, .info')
    if (!infoEl)
      return

    const hasFullClass = infoEl.classList.contains('info_full')
    const infoActorAnchor = !hasFullClass
      ? Array.from(infoEl.querySelectorAll<HTMLAnchorElement>(':scope > a.l[href*="/user/"]'))
          .find(a => !a.classList.contains('rr') && !a.querySelector('img, .cover'))
      : undefined

    const headline = extractTimelineInlineHeadline(infoEl, userId, Boolean(infoActorAnchor))

    // 提取收藏附言 (.collectInfo / .comment / .info_sub) 或纯状态吐槽
    const collectComment = infoEl.querySelector('.collectInfo .comment, p.comment, .comment')
    const subTip = infoEl.querySelector('.info_sub .tip_j, .info_sub')

    let comment = headline.statusText
    if (!comment && collectComment) {
      comment = (collectComment.textContent || '').replace(/\s+/g, ' ').trim()
    }
    else if (!comment && subTip) {
      comment = (subTip.textContent || '').replace(/\s+/g, ' ').trim()
    }

    // 提取个人打分星级（注意排除嵌套在 .card .rateInfo 里的全站均分星级）
    let stars: number | undefined
    const starCandidates = Array.from(infoEl.querySelectorAll('.starlight'))
    const personalStar = starCandidates.find(el => !el.closest('.card'))
    if (personalStar) {
      const m = personalStar.className.match(/stars(\d+)/)
      if (m)
        stars = Number.parseInt(m[1], 10) || undefined
    }

    // 提取关联条目卡片 (.card / .card_tiny)
    let subject: TimelineEntry['subject']
    const card = infoEl.querySelector('.card')
    if (card) {
      const titleA = card.querySelector<HTMLAnchorElement>('.title a')
      const subSmall = card.querySelector('.title small.subtitle')?.textContent?.trim() || ''
      const fullTitleText = (titleA?.textContent || '').replace(/\s+/g, ' ').trim()
      const cleanMainTitle = subSmall ? fullTitleText.replace(subSmall, '').trim() : fullTitleText
      const rawSubUrl = titleA?.getAttribute('href') || card.querySelector<HTMLAnchorElement>('a[href*="/subject/"]')?.getAttribute('href') || ''
      const localSubUrl = toLocalBangumiPath(rawSubUrl)
      const sid = parseSubjectIdFromHref(localSubUrl)
      const cardImg = card.querySelector<HTMLImageElement>('img')

      if (sid || cleanMainTitle) {
        subject = {
          id: sid,
          title: cleanMainTitle,
          subtitle: subSmall,
          url: localSubUrl || (sid ? `/subject/${sid}` : ''),
          cover: upgradeCoverUrl(cardImg?.getAttribute('src')),
          info: (card.querySelector('.info.tip')?.textContent || '').replace(/\s+/g, ' ').trim(),
          score: (card.querySelector('.rateInfo .fade')?.textContent || '').trim(),
          votes: (card.querySelector('.rateInfo .rate_total')?.textContent || '').trim(),
        }
      }
    }

    // 提取时间戳（兼容 title 与 Bootstrap tooltip data-original-title）
    const dateEl = li.querySelector('.post_actions.date, .date')
    const tipSpan = dateEl?.querySelector<HTMLElement>('.titleTip')
    const exactTime = tipSpan?.getAttribute('title') || tipSpan?.getAttribute('data-original-title') || ''
    let timeText = (tipSpan?.textContent || '').trim()
    if (!timeText && dateEl) {
      timeText = (dateEl.textContent || '')
        .replace(/\d*\s*回复/g, '')
        .replace(/删除/g, '')
        .split('·')[0]
        .trim()
    }

    if (!headline.action && !headline.targetText && !comment && !subject)
      return

    items.push({
      id: li.id || `utml_${items.length}`,
      dateHeader: currentHeader || undefined,
      user: {
        id: userId,
        name: userName,
        avatar,
        url: userId ? `/user/${userId}` : '',
      },
      action: headline.action || '更新',
      targetText: headline.targetText,
      targetUrl: headline.targetUrl,
      extraTargets: headline.extraTargets,
      actionSuffix: headline.actionSuffix,
      comment,
      stars,
      time: timeText,
      exactTime: exactTime || undefined,
      subject,
    })
    currentHeader = ''
  }

  // 按 `#timeline` 下的 `<h4 class="Header">` + `<ul>` 顺序遍历
  const container = doc.querySelector('#timeline') || tmlRoot
  const children = Array.from(container.children)
  if (children.some(c => c.tagName === 'UL' || c.tagName === 'H4')) {
    children.forEach((child) => {
      if (child.tagName === 'H4' && child.classList.contains('Header')) {
        currentHeader = (child.textContent || '').trim()
        return
      }
      if (child.tagName === 'UL') {
        child.querySelectorAll(':scope > li.tml_item').forEach(parseSingleItem)
      }
    })
  }
  else {
    container.querySelectorAll('li.tml_item').forEach(parseSingleItem)
  }

  return {
    userId,
    userName,
    avatar,
    items,
  }
}
