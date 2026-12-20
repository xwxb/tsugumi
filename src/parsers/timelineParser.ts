/**
 * Bangumi 个人时间线解析器 (`/user/{uid}/timeline`)
 *
 * 设计目的：
 * Bangumi 原站首页只提供「好友动态」，无法回顾自己的点格子、短评与目录/日志轨迹。
 * 注意个人时间线 DOM 与首页好友时间线存在关键差异：
 * 1. 每条 `li.tml_item` 使用 `<span class="info_full clearit">` 而非首页的 `.info`，且省略重复的用户名链接；
 * 2. 包含多种异构条目：单集进度（附 `.card_tiny`）、条目收藏（附 `.collectInfo` 星级与评价 + `.card`）、
 *    纯文字吐槽（`<p class="status">`）、新建目录/发表日志（附 `.info_sub .tip_j`）、加好友/人物收藏（附 `a.rr .cover img` 或 `.imgs`）；
 * 3. 完整对齐原站交互元数据：删除链接 (`a.tml_del` -> `/erase/tml/:id?gh=...`)、吐槽回复入口 (`a.tml_comment` -> `/user/:uid/timeline/status/:id`)、
 *    贴贴反应 (`div.likes_grid` + `data_likes_list`) 以及客户端来源标识 (`web` / `mobile` / `iOS` 等)。
 * 本模块以无状态纯函数统一提取，与 UI 层完全解耦。
 */

import type {
  TimelineEntry,
  TimelineRepliesData,
  TimelineReplyItem,
  TopicLikeReaction,
  TopicLikeTarget,
  UserProfile,
  UserTimelinePageData,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  parseSubjectIdFromHref,
  toLocalBangumiPath,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { extractTimelineInlineHeadline } from './homeParser'
import { parseLikesMapFromHtml } from './topicParser'

export interface ParseTimelineOptions {
  gh?: string
  viewerId?: string
  isSelf?: boolean
}

function extractInlineScriptText(doc: Document): string {
  const scripts = Array.from(doc.querySelectorAll('script'))
  if (scripts.length === 0)
    return ''
  return scripts.map(s => s.textContent || '').join('\n')
}

function extractTimelineSource(dateEl: Element | null): string {
  if (!dateEl)
    return ''
  const clone = dateEl.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.titleTip, a.tml_comment, a.tml_del, a.like_dropdown, a[href*="/erase/tml/"], a[href*="/timeline/status/"]').forEach(el => el.remove())
  const parts = (clone.textContent || '')
    .split(/[·•]/)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter(p => !/^\d*\s*条?回复$/.test(p) && p !== '删除' && p !== 'del')
  return parts[parts.length - 1] || ''
}

function resolveTimelineLikeTarget(
  li: Element,
  relatedId: string,
  existingLikes: TopicLikeReaction[],
  subjectId?: string,
): TopicLikeTarget | null {
  if (!relatedId)
    return null
  const dropEl = li.querySelector<HTMLElement>(
    `a.like_dropdown[data-like-related-id="${relatedId}"], a.like_dropdown`,
  )
  const attrType = dropEl?.getAttribute('data-like-type') || ''
  const attrMainId = dropEl?.getAttribute('data-like-main-id') || ''
  if (attrType && attrMainId) {
    return { type: attrType, mainId: attrMainId, relatedId }
  }
  if (existingLikes.length > 0 && existingLikes[0].href) {
    try {
      const u = new URL(existingLikes[0].href, 'https://bgm.tv')
      const t = u.searchParams.get('type') || ''
      const m = u.searchParams.get('main_id') || ''
      if (t && m)
        return { type: t, mainId: m, relatedId }
    }
    catch {
      // ignore
    }
  }
  if (subjectId) {
    return { type: '40', mainId: subjectId, relatedId }
  }
  return null
}

export function parseUserTimelinePage(
  doc: Document,
  fallbackUser?: Partial<Pick<UserProfile, 'id' | 'name' | 'avatar'>>,
  options?: ParseTimelineOptions,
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

  const gh = options?.gh || ''
  const viewerId = options?.viewerId || ''
  const isSelf = Boolean(options?.isSelf)
  const likesMap = parseLikesMapFromHtml(extractInlineScriptText(doc), gh, viewerId)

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

    // 提取非条目卡片的缩略图（如加好友头像 `a.rr .cover img`、人物收藏与批量 `.imgs` 封面墙）
    const thumbs: NonNullable<TimelineEntry['thumbs']> = []
    if (!subject) {
      const seenImages = new Set<string>()
      const pushThumb = (rawHref: string | null | undefined, rawSrc: string | null | undefined, title?: string) => {
        if (!rawSrc)
          return
        const isUserOrMono = Boolean(rawHref && /\/(?:user|character|person)\//.test(rawHref))
        const imgUrl = isUserOrMono ? upgradeAvatarUrl(rawSrc) : upgradeCoverUrl(rawSrc)
        if (!imgUrl || seenImages.has(imgUrl))
          return
        seenImages.add(imgUrl)
        thumbs.push({
          url: toLocalBangumiPath(rawHref || ''),
          image: imgUrl,
          title: title?.trim() || undefined,
        })
      }

      infoEl.querySelectorAll<HTMLAnchorElement>('.imgs a, a.rr').forEach((a) => {
        if (a.closest('.card'))
          return
        const img = a.querySelector<HTMLImageElement>('img')
        if (!img)
          return
        pushThumb(
          a.getAttribute('href'),
          img.getAttribute('src'),
          img.getAttribute('alt') || a.getAttribute('title') || '',
        )
      })
    }

    // 提取时间戳、来源客户端、回复入口与删除链接
    const dateEl = li.querySelector('.post_actions.date, .date')
    const tipSpan = dateEl?.querySelector<HTMLElement>('.titleTip')
    const exactTime = tipSpan?.getAttribute('title') || tipSpan?.getAttribute('data-original-title') || ''
    let timeText = (tipSpan?.textContent || '').trim()
    if (!timeText && dateEl) {
      timeText = (dateEl.textContent || '')
        .replace(/\d*\s*条?回复/g, '')
        .replace(/删除|del/gi, '')
        .split('·')[0]
        .trim()
    }
    const source = extractTimelineSource(dateEl)

    // 提取删除链接 (`a.tml_del` -> `/erase/tml/:id?gh=...`)
    const delAnchor = li.querySelector<HTMLAnchorElement>('a.tml_del, a[href*="/erase/tml/"]')
    let deleteUrl = delAnchor ? toLocalBangumiPath(delAnchor.getAttribute('href')) : ''
    if (!deleteUrl && isSelf && gh) {
      const numMatch = li.id.match(/^tml_(\d+)$/)
      if (numMatch) {
        deleteUrl = `/erase/tml/${numMatch[1]}?gh=${encodeURIComponent(gh)}`
      }
    }

    // 提取吐槽/状态回复入口 (`a.tml_comment` -> `/user/:uid/timeline/status/:id`)
    const replyAnchor = li.querySelector<HTMLAnchorElement>('a.tml_comment, a[href*="/timeline/status/"]')
    const replyUrl = replyAnchor ? toLocalBangumiPath(replyAnchor.getAttribute('href')) : ''
    let replyCount: number | undefined
    if (replyAnchor && replyUrl) {
      const replyText = (replyAnchor.textContent || '').trim()
      const cntMatch = replyText.match(/(\d+)/)
      replyCount = cntMatch ? Number.parseInt(cntMatch[1], 10) : 0
    }

    // 提取贴贴反应 (`div.likes_grid[id^="likes_grid_"]` + `data_likes_list`)
    const likesGrid = li.querySelector<HTMLElement>('.likes_grid[id^="likes_grid_"]')
    const likeDrop = li.querySelector<HTMLElement>('a.like_dropdown')
    const relatedLikeId = likesGrid?.id.replace(/^likes_grid_/, '')
      || likeDrop?.getAttribute('data-like-related-id')
      || ''
    const likes = relatedLikeId ? (likesMap[relatedLikeId] || []) : []
    const likeTarget = relatedLikeId
      ? resolveTimelineLikeTarget(li, relatedLikeId, likes, subject?.id)
      : null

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
      source: source || undefined,
      deleteUrl: deleteUrl || undefined,
      replyUrl: replyUrl || undefined,
      replyCount,
      thumbs: thumbs.length > 0 ? thumbs : undefined,
      likes: likes.length > 0 ? likes : undefined,
      likeTarget: likeTarget || undefined,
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

/**
 * 解析单条时间线状态回复页 (`/user/:uid/timeline/status/:id`) 的已有回复与提交表单
 */
export function parseTimelineStatusReplies(doc: Document, statusUrl: string): TimelineRepliesData {
  const replies: TimelineReplyItem[] = []
  const listNodes = doc.querySelectorAll(
    'ul.sub_reply_list > li, #comment_list > li, #comment_list .row_reply, .tml_comment_list > li',
  )

  listNodes.forEach((node, idx) => {
    const userA = node.querySelector<HTMLAnchorElement>('a.l[href*="/user/"], a[href*="/user/"]')
    const userUrl = toLocalBangumiPath(userA?.getAttribute('href') || '')
    const userIdMatch = userUrl.match(/\/user\/([^/?#]+)/)
    const userId = userIdMatch ? decodeURIComponent(userIdMatch[1]) : ''
    const userName = (userA?.textContent || '').trim() || userId || '匿名'

    const timeEl = node.querySelector('small.grey, .re_info small, .date, .tip_j')
    const time = (timeEl?.textContent || '').replace(/\s+/g, ' ').trim()

    let content = ''
    const explicitMsg = node.querySelector('.message, .reply_content, .comment')
    if (explicitMsg) {
      content = (explicitMsg.textContent || '').replace(/\s+/g, ' ').trim()
    }
    else {
      const clone = node.cloneNode(true) as HTMLElement
      clone.querySelectorAll('a[href*="/user/"], small, .re_info, .post_actions, .avatar').forEach(el => el.remove())
      content = (clone.textContent || '').replace(/^[\s:：-]+/, '').replace(/\s+/g, ' ').trim()
    }

    if (!content)
      return

    replies.push({
      id: node.id || `tr_${idx}`,
      userId,
      userName,
      userUrl,
      content,
      time,
    })
  })

  const form = doc.querySelector<HTMLFormElement>(
    'form[action*="/timeline/"], #ReplyForm, form[name="tml_reply"], form[method="post"]',
  )
  const rawAction = form?.getAttribute('action') || ''
  const formAction = rawAction ? toLocalBangumiPath(rawAction) : statusUrl
  const formhash = form?.querySelector<HTMLInputElement>('input[name="formhash"]')?.value || ''
  const contentInput = form?.querySelector<HTMLTextAreaElement | HTMLInputElement>(
    'textarea[name="content"], input[name="content"], textarea[name="comment"], input[name="comment"], textarea',
  )
  const inputName = contentInput?.getAttribute('name') || 'content'

  return {
    replies,
    canReply: Boolean(form && formAction && formhash),
    formAction,
    formhash,
    inputName,
  }
}
