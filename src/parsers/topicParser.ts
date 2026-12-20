/**
 * P3 独立讨论与长文解析层 (`src/parsers/topicParser.ts`)
 *
 * 覆盖四大高频阅读/讨论独立页面（及人物/角色页复用的楼层讨论引擎）：
 * 1. `/ep/:id`（及 `/subject/ep/:id`）单集讨论楼 + 同条目章节侧栏切换
 * 2. `/group/topic/:id` 小组讨论帖
 * 3. `/subject/topic/:id` 条目讨论版帖子
 * 4. `/blog/:id` 日志长评与关联条目
 *
 * 纯函数实现，零框架耦合。内置严格白名单富文本净化器，完整保留 `(bgm38)` 表情包、
 * `.text_mask` 黑幕防剧透、`.quote` 引用块、`data_likes_list` 贴贴反应与楼中楼回复元数据。
 */

import type {
  TopicCommentFloor,
  TopicLikeReaction,
  TopicLikeTarget,
  TopicLikeUser,
  TopicPageData,
  TopicRelatedSubject,
  TopicReplyFormState,
  TopicReplyTargetMeta,
  TopicSideEpItem,
  TopicSubReply,
  TopicViewKind,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  normalizeBgmAssetUrl,
  normalizeUrl,
  parseSubjectIdFromHref,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

const UNSAFE_SELECTOR = 'script, style, iframe, object, embed, form, input, button, textarea, select, template'

function isSameBgmSite(href: string): boolean {
  if (!href)
    return false
  if (href.startsWith('/') && !href.startsWith('//'))
    return true
  return /^https?:\/\/(?:bgm\.tv|bangumi\.tv|chii\.in)(?:\/|$)/i.test(href)
}

function toRelativeIfBgm(href: string): string {
  return href.replace(/^https?:\/\/(?:bgm\.tv|bangumi\.tv|chii\.in)(?=\/)/i, '')
}

const SAFE_COLOR_RE = /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.,%\s/+-]+\)|[a-z]{3,24})$/i
const SAFE_FONT_WEIGHT_RE = /^(?:bold|bolder|normal|lighter|[1-9]00)$/i
const SAFE_FONT_STYLE_RE = /^(?:italic|oblique|normal)$/i
const SAFE_TEXT_ALIGN_RE = /^(?:left|center|right|justify)$/i
const SAFE_TEXT_DECORATION_RE = /^(?:none|underline|line-through|overline)(?:\s+(?:underline|line-through|overline))*$/i

function sanitizeInlineStyle(rawStyle: string | null | undefined): string {
  if (!rawStyle)
    return ''
  const kept: string[] = []
  for (const part of rawStyle.split(';')) {
    const idx = part.indexOf(':')
    if (idx <= 0)
      continue
    const prop = part.slice(0, idx).trim().toLowerCase()
    const val = part.slice(idx + 1).trim()
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val))
      continue

    if (prop === 'color' || prop === 'background-color') {
      if (SAFE_COLOR_RE.test(val))
        kept.push(`${prop}: ${val}`)
    }
    else if (prop === 'font-size') {
      const pxMatch = val.match(/^(\d+(?:\.\d+)?)px$/i)
      if (pxMatch) {
        const clamped = Math.min(42, Math.max(11, Number.parseFloat(pxMatch[1])))
        kept.push(`font-size: ${clamped}px`)
      }
      else if (/^(?:\d+(?:\.\d+)?(?:em|rem|%)|small|medium|large|x-large|xx-large)$/i.test(val)) {
        kept.push(`font-size: ${val}`)
      }
    }
    else if (prop === 'font-weight' && SAFE_FONT_WEIGHT_RE.test(val)) {
      kept.push(`font-weight: ${val}`)
    }
    else if (prop === 'font-style' && SAFE_FONT_STYLE_RE.test(val)) {
      kept.push(`font-style: ${val}`)
    }
    else if (prop === 'text-decoration' && SAFE_TEXT_DECORATION_RE.test(val)) {
      kept.push(`text-decoration: ${val}`)
    }
    else if (prop === 'text-align' && SAFE_TEXT_ALIGN_RE.test(val)) {
      kept.push(`text-align: ${val}`)
    }
  }
  return kept.join('; ')
}

/**
 * 净化 Bangumi 帖子/日志/回复富文本 HTML：
 * - 剥离全部脚本、表单与内联事件处理器；
 * - 补全表情包与外链图片协议，为黑幕与表情附加稳定类名；
 * - 将站内绝对链接归一为站内路径，无缝接入全局 SPA 路由拦截。
 */
export function sanitizeRichHtml(root: Element | null | undefined): string {
  if (!root)
    return ''
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll(UNSAFE_SELECTOR).forEach(n => n.remove())

  // 移除正文内嵌的子回复容器与贴贴容器（由结构化字段独立渲染）
  clone.querySelectorAll('.topic_sub_reply, .likes_grid, .post_actions, .re_info').forEach(n => n.remove())

  const all = clone.querySelectorAll('*')
  all.forEach((el) => {
    const attrs = Array.from(el.attributes)
    for (const attr of attrs) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name)
      }
      else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) {
        el.removeAttribute(attr.name)
      }
    }

    const tag = el.tagName.toLowerCase()
    if (tag === 'img') {
      const rawSrc = el.getAttribute('data-cfsrc') || el.getAttribute('src') || ''
      const cleanSrc = normalizeBgmAssetUrl(rawSrc)
      if (!cleanSrc) {
        el.remove()
        return
      }
      el.setAttribute('src', cleanSrc)
      el.removeAttribute('data-cfsrc')
      el.removeAttribute('style')
      const isSmile = cleanSrc.includes('/img/smiles/') || el.classList.contains('smile')
      if (isSmile) {
        el.className = 'tsu-bgm-smile'
      }
      else {
        el.className = 'tsu-rich-img'
        el.setAttribute('loading', 'lazy')
        el.setAttribute('referrerpolicy', 'no-referrer')
      }
    }
    else if (tag === 'a') {
      const rawHref = (el.getAttribute('href') || '').trim()
      if (!rawHref)
        return
      if (isSameBgmSite(rawHref)) {
        el.setAttribute('href', toRelativeIfBgm(rawHref))
        el.removeAttribute('target')
      }
      else if (/^https?:\/\//i.test(rawHref)) {
        el.setAttribute('target', '_blank')
        el.setAttribute('rel', 'noopener noreferrer nofollow')
      }
    }
    else if (tag === 'span' && el.classList.contains('text_mask')) {
      el.removeAttribute('style')
      el.className = 'tsu-text-mask'
    }
    else if (el.hasAttribute('style')) {
      const cleanStyle = sanitizeInlineStyle(el.getAttribute('style'))
      if (cleanStyle)
        el.setAttribute('style', cleanStyle)
      else
        el.removeAttribute('style')
    }
  })

  return clone.innerHTML.trim()
}

function extractPlainQuote(el: Element | null | undefined): string {
  if (!el)
    return ''
  const clone = el.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.quote, .text_mask, .topic_sub_reply, .likes_grid, script, style').forEach(n => n.remove())
  return (clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100)
}

function cleanSignText(raw: string | null | undefined): string {
  if (!raw)
    return ''
  return raw.trim().replace(/^\(+|\)+$/g, '').trim()
}

function parseSubReplyOnclick(
  onclickRaw: string | null | undefined,
  authorName: string,
  plainQuote: string,
): TopicReplyTargetMeta | null {
  if (!onclickRaw)
    return null
  const m = onclickRaw.match(
    /subReply\(\s*['"]([^'"]+)['"]\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/,
  )
  if (!m)
    return null
  return {
    type: m[1],
    topicId: m[2],
    postId: m[3],
    subReplyId: m[4],
    subReplyUid: m[5],
    postUid: m[6],
    subPostType: Number.parseInt(m[7], 10) || 0,
    authorName,
    plainQuote,
  }
}

/**
 * Bangumi 原站讨论帖与日志标准 12 枚贴贴电视娘表情映射表
 * `value` 为请求 `/like?...&value=` 的反应 ID，`emoji` 对应 `/img/smiles/tv/{emoji}.gif`
 */
export const BANGUMI_LIKE_REACTIONS: ReadonlyArray<{ value: string, emoji: string }> = [
  { value: '0', emoji: '44' },
  { value: '79', emoji: '40' },
  { value: '54', emoji: '15' },
  { value: '140', emoji: '101' },
  { value: '62', emoji: '23' },
  { value: '122', emoji: '83' },
  { value: '104', emoji: '65' },
  { value: '80', emoji: '41' },
  { value: '141', emoji: '102' },
  { value: '88', emoji: '49' },
  { value: '85', emoji: '46' },
  { value: '90', emoji: '51' },
]

export function buildBangumiLikeHref(target: TopicLikeTarget, value: string, gh = ''): string {
  if (!target.type || !target.mainId || !target.relatedId || !value)
    return ''
  return `/like?type=${encodeURIComponent(target.type)}&main_id=${encodeURIComponent(target.mainId)}&id=${encodeURIComponent(target.relatedId)}&value=${encodeURIComponent(value)}${gh ? `&gh=${encodeURIComponent(gh)}` : ''}`
}

/**
 * 将单个帖文/楼层关联 ID 下的原始反应数据（支持对象或数组形态）归一化为有序 `TopicLikeReaction[]`
 */
export function normalizeLikeReactionsForPost(
  rawPostReactions: unknown,
  relatedId: string,
  gh = '',
  currentUserId = '',
  liveSelectedValue = '',
): TopicLikeReaction[] {
  if (!rawPostReactions || typeof rawPostReactions !== 'object')
    return []
  const items = Array.isArray(rawPostReactions)
    ? rawPostReactions
    : Object.values(rawPostReactions as Record<string, any>)

  const list: TopicLikeReaction[] = []
  for (const item of items) {
    if (!item)
      continue
    const rawUsers = Array.isArray(item.users)
      ? item.users.filter((u: any) => u && u.username)
      : []
    const seenUserIds = new Set<string>()
    const likeUsers: TopicLikeUser[] = []
    for (const u of rawUsers) {
      const uid = String(u.username || '').trim()
      if (!uid || seenUserIds.has(uid))
        continue
      seenUserIds.add(uid)
      const name = String(u.nickname || uid).trim() || uid
      likeUsers.push({
        id: uid,
        name,
        url: `/user/${encodeURIComponent(uid)}`,
      })
    }
    const total = Number(item.total || likeUsers.length || 0)
    if (total <= 0)
      continue
    const usersText = likeUsers
      .slice(0, 10)
      .map(u => u.name)
      .filter(Boolean)
      .join('、')
    const val = String(item.value ?? '')
    const selected = Boolean(item.selected)
      || Boolean(currentUserId && likeUsers.some(u => u.id === currentUserId))
    const type = String(item.type ?? '')
    const mainId = String(item.main_id ?? '')
    const href = buildBangumiLikeHref({ type, mainId, relatedId }, val, gh)

    list.push({
      value: val,
      emoji: String(item.emoji || BANGUMI_LIKE_REACTIONS.find(r => r.value === val)?.emoji || val),
      total,
      usersText: likeUsers.length > 10 ? `${usersText} 等 ${total} 人` : usersText,
      users: likeUsers,
      selected,
      liveSelected: Boolean(selected && liveSelectedValue && val === liveSelectedValue),
      href,
    })
  }
  list.sort((a, b) => b.total - a.total)
  return list
}

function extractLikeTargetFromRow(
  row: Element,
  relatedId: string,
  existingLikes: TopicLikeReaction[],
  fallback?: { type: string, mainId: string } | null,
): TopicLikeTarget | null {
  if (!relatedId)
    return null
  const dropEl = row.querySelector<HTMLElement>(
    `:scope > .post_actions a.like_dropdown, :scope > .re_info a.like_dropdown, a.like_dropdown[data-like-related-id="${relatedId}"]`,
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
  if (fallback?.type && fallback?.mainId) {
    return { type: fallback.type, mainId: fallback.mainId, relatedId }
  }
  return null
}

export function parseLikesMapFromHtml(
  rawHtml: string,
  gh: string,
  currentUserId: string,
): Record<string, TopicLikeReaction[]> {
  const result: Record<string, TopicLikeReaction[]> = {}
  if (!rawHtml)
    return result

  const m = rawHtml.match(/data_likes_list\s*=\s*(\{[\s\S]*?\});/)
  if (!m || !m[1])
    return result

  try {
    const parsed = JSON.parse(m[1]) as Record<string, unknown>
    for (const [postId, reactionsObj] of Object.entries(parsed)) {
      const list = normalizeLikeReactionsForPost(reactionsObj, postId, gh, currentUserId)
      if (list.length > 0) {
        result[postId] = list
      }
    }
  }
  catch {
    // 忽略格式异常的内联贴贴脚本
  }

  return result
}

export function parseReplyFormState(doc: Document): TopicReplyFormState {
  const form = doc.querySelector<HTMLFormElement>('#ReplyForm')
  if (!form) {
    return {
      canReply: false,
      action: '',
      formhash: '',
      lastview: '',
    }
  }
  const action = form.getAttribute('action') || ''
  const formhash = form.querySelector<HTMLInputElement>('input[name="formhash"]')?.value || ''
  const lastview = form.querySelector<HTMLInputElement>('input[name="lastview"]')?.value || ''
  return {
    canReply: Boolean(action && formhash),
    action,
    formhash,
    lastview,
  }
}

function parseActionFloorAndTime(row: Element): { floor: string, numericFloor: number, time: string } {
  const smallText = (row.querySelector('.re_info small, .post_actions small')?.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
  const anchorText = (row.querySelector('a.floor-anchor')?.textContent || '').trim()
  let floor = anchorText
  let time = smallText

  const parts = smallText.split(/\s+-\s+/)
  if (parts.length >= 2) {
    if (!floor)
      floor = parts[0].trim()
    time = parts.slice(1).join(' - ').trim()
  }
  else if (floor && smallText.startsWith(floor)) {
    time = smallText.slice(floor.length).replace(/^[\s-]+/, '').trim()
  }

  const numMatch = floor.match(/#(\d+)/)
  return {
    floor: floor || '#',
    numericFloor: numMatch ? Number.parseInt(numMatch[1], 10) : 0,
    time,
  }
}

function extractEditUrlFromContainer(container: ParentNode | null, excludeSubReplies = false): string {
  if (!container)
    return ''
  const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href$="/edit"]'))
  for (const a of links) {
    if (excludeSubReplies && a.closest('.topic_sub_reply'))
      continue
    const href = toRelativeIfBgm((a.getAttribute('href') || '').trim())
    if (href && /^\/(?:group|subject|ep|blog|character|person)\/(?:topic|reply)?\/?\d+\/edit$|^\/blog\/\d+\/edit$/i.test(href)) {
      return href
    }
  }
  return ''
}

function extractFloorAvatar(row: Element): string {
  const span = row.querySelector<HTMLElement>(':scope > a.avatar .avatarNeue, .avatar .avatarNeue')
  if (span) {
    const bg = extractBgImageUrl(span.getAttribute('style'))
    if (bg)
      return upgradeAvatarUrl(bg)
  }
  const img = row.querySelector<HTMLImageElement>(':scope > a.avatar img, a.avatar img.avatar')
  return upgradeAvatarUrl(img?.getAttribute('src'))
}

/**
 * 解析通用 `#comment_list` 楼层与嵌套 `.topic_sub_reply` 楼中楼（供 P3 四类讨论页及 P2 角色/人物页共享）
 */
export function parseCommentFloors(
  doc: Document,
  rawHtml = '',
  opUserId = '',
  gh = '',
  currentUserId = '',
  fallbackLikeContext?: { type: string, mainId: string } | null,
): {
  floors: TopicCommentFloor[]
  likesMap: Record<string, TopicLikeReaction[]>
  replyForm: TopicReplyFormState
} {
  const htmlSource = rawHtml || doc.documentElement?.innerHTML || ''
  const likesMap = parseLikesMapFromHtml(htmlSource, gh, currentUserId)
  const replyForm = parseReplyFormState(doc)
  const floors: TopicCommentFloor[] = []

  const rows = doc.querySelectorAll<HTMLElement>('#comment_list > div[id^="post_"], .commentList > div[id^="post_"]')
  rows.forEach((row, index) => {
    const postId = (row.getAttribute('id') || '').replace(/^post_/, '')
    if (!postId)
      return

    const { floor, numericFloor, time } = parseActionFloorAndTime(row)
    const userLink = row.querySelector<HTMLAnchorElement>(
      '.inner > .userInfo a[href^="/user/"], .inner > strong a[href^="/user/"], :scope > a.avatar[href^="/user/"]',
    )
    const userUrl = userLink?.getAttribute('href') || ''
    const uidFromData = row.getAttribute('data-item-user') || ''
    const uidMatch = userUrl.match(/\/user\/([^/?#]+)/)
    const uid = uidFromData || (uidMatch ? uidMatch[1] : '')
    const userName = (
      row.querySelector('.inner > .userInfo strong a, .inner > strong a')?.textContent
      || userLink?.getAttribute('title')
      || uid
      || '匿名用户'
    ).trim()
    const sign = cleanSignText(row.querySelector('.inner > .userInfo .sign, .inner > .sign')?.textContent)

    const msgEl = row.querySelector(
      ':scope > .inner > .reply_content > .message, :scope > .inner > .cmt_sub_content, :scope > .inner > .message',
    )
    const contentHtml = sanitizeRichHtml(msgEl)
    const plainText = (msgEl?.textContent || '').replace(/\s+/g, ' ').trim()
    const replyBtn = row.querySelector<HTMLAnchorElement>(':scope > .post_actions a[onclick*="subReply"], :scope > .re_info a[onclick*="subReply"]')
    const replyMeta = parseSubReplyOnclick(replyBtn?.getAttribute('onclick'), userName, extractPlainQuote(msgEl))

    const subReplies: TopicSubReply[] = []
    const seenSubIds = new Set<string>()
    row.querySelectorAll<HTMLElement>('.topic_sub_reply div[id^="post_"]').forEach((subEl, subIdx) => {
      const subId = (subEl.getAttribute('id') || '').replace(/^post_/, '')
      if (!subId || seenSubIds.has(subId))
        return
      seenSubIds.add(subId)
      const subFT = parseActionFloorAndTime(subEl)
      const subUserA = subEl.querySelector<HTMLAnchorElement>(
        '.inner strong a[href^="/user/"], .userInfo a[href^="/user/"], a.avatar[href^="/user/"]',
      )
      const subUserUrl = subUserA?.getAttribute('href') || ''
      const subUid = subEl.getAttribute('data-item-user')
        || (subUserUrl.match(/\/user\/([^/?#]+)/)?.[1] || '')
      const subName = (
        subEl.querySelector('.inner strong a, .userInfo strong a')?.textContent
        || subUserA?.textContent
        || subUid
      ).trim()
      const subSign = cleanSignText(subEl.querySelector('.sign')?.textContent)
      const subMsgEl = subEl.querySelector('.cmt_sub_content, .message')
      const subReplyBtn = subEl.querySelector<HTMLAnchorElement>('a[onclick*="subReply"]')

      const subLikes = likesMap[subId] || []
      subReplies.push({
        id: subId,
        floor: subFT.floor !== '#' ? subFT.floor : `${floor}-${subIdx + 1}`,
        time: subFT.time,
        user: {
          id: subUid,
          name: subName,
          avatar: extractFloorAvatar(subEl),
          url: subUserUrl || (subUid ? `/user/${subUid}` : ''),
          sign: subSign,
        },
        isOp: Boolean(opUserId && subUid && subUid === opUserId),
        contentHtml: sanitizeRichHtml(subMsgEl),
        plainText: (subMsgEl?.textContent || '').replace(/\s+/g, ' ').trim(),
        likes: subLikes,
        likeTarget: extractLikeTargetFromRow(subEl, subId, subLikes, fallbackLikeContext),
        replyMeta: parseSubReplyOnclick(subReplyBtn?.getAttribute('onclick'), subName, extractPlainQuote(subMsgEl)),
        editUrl: extractEditUrlFromContainer(subEl, false),
      })
    })

    const floorLikes = likesMap[postId] || []
    const likeTotal = floorLikes.reduce((acc, item) => acc + item.total, 0)

    floors.push({
      id: postId,
      floor: floor !== '#' ? floor : `#${index + 1}`,
      numericFloor: numericFloor || index + 1,
      time,
      user: {
        id: uid,
        name: userName,
        avatar: extractFloorAvatar(row),
        url: userUrl || (uid ? `/user/${uid}` : ''),
        sign,
      },
      isOp: Boolean(opUserId && uid && uid === opUserId),
      contentHtml,
      plainText,
      likes: floorLikes,
      likeTotal,
      likeTarget: extractLikeTargetFromRow(row, postId, floorLikes, fallbackLikeContext),
      subReplies,
      replyMeta,
      editUrl: extractEditUrlFromContainer(row, true),
    })
  })

  return {
    floors,
    likesMap,
    replyForm,
  }
}

function detectTopicRoute(currentUrl: string): { kind: TopicViewKind, id: string } {
  const clean = currentUrl.split(/[?#]/)[0].replace(/\/+$/, '')
  const epM = clean.match(/^\/(?:subject\/)?ep\/(\d+)$/)
  if (epM)
    return { kind: 'ep', id: epM[1] }
  const grpM = clean.match(/^\/group\/topic\/(\d+)$/)
  if (grpM)
    return { kind: 'group-topic', id: grpM[1] }
  const subM = clean.match(/^\/subject\/topic\/(\d+)$/)
  if (subM)
    return { kind: 'subject-topic', id: subM[1] }
  const blogM = clean.match(/^\/blog\/(\d+)$/)
  if (blogM)
    return { kind: 'blog', id: blogM[1] }
  return { kind: 'group-topic', id: '' }
}

function parseOpBlock(doc: Document): {
  postId: string
  publishedAt: string
  author: TopicPageData['author']
  bodyHtml: string
} {
  const opEl = doc.querySelector<HTMLElement>('.postTopic')
  if (!opEl) {
    return {
      postId: '',
      publishedAt: '',
      author: null,
      bodyHtml: '',
    }
  }
  const postId = (opEl.getAttribute('id') || '').replace(/^post_/, '')
  const { time } = parseActionFloorAndTime(opEl)
  const authorA = opEl.querySelector<HTMLAnchorElement>('.inner strong a[href^="/user/"], a.avatar[href^="/user/"]')
  const authorUrl = authorA?.getAttribute('href') || ''
  const uid = opEl.getAttribute('data-item-user') || (authorUrl.match(/\/user\/([^/?#]+)/)?.[1] || '')
  const name = (opEl.querySelector('.inner strong a')?.textContent || authorA?.getAttribute('title') || uid).trim()
  const sign = cleanSignText(opEl.querySelector('.inner .sign')?.textContent)
  const contentEl = opEl.querySelector('.topic_content, .message')

  return {
    postId,
    publishedAt: time,
    author: uid || name
      ? {
          id: uid,
          name,
          avatar: extractFloorAvatar(opEl),
          url: authorUrl || (uid ? `/user/${uid}` : ''),
          sign,
        }
      : null,
    bodyHtml: sanitizeRichHtml(contentEl),
  }
}

export function parseTopicPage(doc: Document, currentUrl: string, rawHtml = ''): TopicPageData {
  const user = parseUserProfile(doc)
  const { kind, id } = detectTopicRoute(currentUrl)

  // 1. 单集讨论页 (`/ep/:id`)
  if (kind === 'ep') {
    const subA = doc.querySelector<HTMLAnchorElement>(
      '#headerSubject h1 a[href^="/subject/"], #subject_inner_info a[href^="/subject/"]',
    )
    const subjectHref = subA?.getAttribute('href') || ''
    const subjectId = parseSubjectIdFromHref(subjectHref)
    const subjectTitleJp = (subA?.textContent || '').trim()
    const subjectTitleCn = (subA?.getAttribute('title') || '').trim()
    const sideCoverImg = doc.querySelector<HTMLImageElement>('#subject_inner_info img.avatar')
    const cover = upgradeCoverUrl(sideCoverImg?.getAttribute('src'))

    const h2Clone = doc.querySelector('#columnEpA h2.title')?.cloneNode(true) as HTMLElement | undefined
    h2Clone?.querySelectorAll('small').forEach(s => s.remove())
    const epTitle = (h2Clone?.textContent || '').replace(/\s+/g, ' ').trim() || `EP.${id}`

    const epDescEl = doc.querySelector<HTMLElement>('#columnEpA .epDesc')
    let readingMeta = ''
    let bodyHtml = ''
    if (epDescEl) {
      const descClone = epDescEl.cloneNode(true) as HTMLElement
      const tipSpan = descClone.querySelector('span.tip')
      if (tipSpan) {
        readingMeta = (tipSpan.textContent || '').replace(/\s+/g, ' ').trim()
        tipSpan.remove()
      }
      bodyHtml = sanitizeRichHtml(descClone).replace(/^(?:<br\s*\/?>|\s)+/i, '').trim()
    }

    const sideEpisodes: TopicSideEpItem[] = []
    doc.querySelectorAll<HTMLLIElement>('ul.sideEpList > li').forEach((li) => {
      const a = li.querySelector<HTMLAnchorElement>('a[href*="/ep/"]')
      if (!a)
        return
      const href = a.getAttribute('href') || ''
      const epIdMatch = href.match(/\/ep\/(\d+)/)
      const code = (a.querySelector('small')?.textContent || '').trim()
      const aClone = a.cloneNode(true) as HTMLElement
      aClone.querySelectorAll('small').forEach(s => s.remove())
      const title = (aClone.textContent || '').trim()
      const stSpan = li.querySelector('.epAirStatus span')
      const cls = stSpan?.className || ''
      let status: TopicSideEpItem['status'] = 'air'
      if (cls.includes('Watched'))
        status = 'watched'
      else if (cls.includes('Queue'))
        status = 'queue'
      else if (cls.includes('Drop'))
        status = 'drop'
      else if (cls.includes('NA'))
        status = 'na'

      sideEpisodes.push({
        id: epIdMatch ? epIdMatch[1] : href,
        code,
        title,
        url: href.startsWith('/subject/ep/') ? href.replace('/subject/ep/', '/ep/') : href,
        status,
        active: li.classList.contains('cur') || (epIdMatch ? epIdMatch[1] === id : false),
      })
    })

    const { floors, replyForm } = parseCommentFloors(
      doc,
      rawHtml,
      '',
      user.gh,
      user.id,
      id ? { type: '11', mainId: id } : null,
    )

    return {
      kind,
      id,
      url: currentUrl,
      title: epTitle,
      subtitle: subjectTitleCn || subjectTitleJp,
      publishedAt: '',
      readingMeta,
      tags: [],
      parentContext: subjectId
        ? {
            kind: 'subject',
            id: subjectId,
            title: subjectTitleCn || subjectTitleJp,
            subtitle: subjectTitleCn && subjectTitleJp !== subjectTitleCn ? subjectTitleJp : '',
            cover,
            url: `/subject/${subjectId}`,
            extraLinks: [
              { label: '返回条目概览', href: `/subject/${subjectId}` },
              { label: '全部章节列表', href: `/subject/${subjectId}/ep` },
            ],
          }
        : null,
      author: null,
      bodyHtml,
      opPostId: '',
      opLikes: [],
      sideEpisodes,
      relatedSubjects: [],
      floors,
      replyForm,
      user,
    }
  }

  // 2. 日志长评页 (`/blog/:id`)
  if (kind === 'blog') {
    const title = (
      doc.querySelector('#viewEntry .header h1.title')?.textContent
      || doc.querySelector('#pageHeader h1')?.textContent
      || ''
    ).replace(/\s+/g, ' ').trim()

    const authorA = doc.querySelector<HTMLAnchorElement>('#viewEntry .author .title a[href*="/user/"], #pageHeader a.l[href*="/user/"]')
      || doc.querySelector<HTMLAnchorElement>('#viewEntry .author a[href*="/user/"]:not(.avatar), #pageHeader a[href*="/user/"]:not(.avatar)')
      || doc.querySelector<HTMLAnchorElement>('#viewEntry .author a[href*="/user/"], #pageHeader a[href*="/user/"]')
    const authorImg = doc.querySelector<HTMLImageElement>('#viewEntry .author img.avatar, #pageHeader img.avatar')
    const authorSpan = doc.querySelector<HTMLElement>('#viewEntry .author .avatarNeue, #pageHeader .avatarNeue')
    const authorUrl = authorA?.getAttribute('href') || ''
    const authorId = authorUrl.match(/\/user\/([^/?#]+)/)?.[1] || ''
    const authorName = (
      authorA?.textContent
      || authorA?.getAttribute('title')
      || authorId
    ).trim()

    const rawTimeLine = (
      doc.querySelector('#viewEntry .header .time')?.textContent
      || doc.querySelector('.re_info')?.textContent
      || ''
    ).replace(/\s+/g, ' ').trim()
    const timeParts = rawTimeLine.split('·').map(s => s.trim()).filter(Boolean)
    const publishedAt = timeParts[0] || ''
    const readingMeta = timeParts.slice(1).join(' · ')

    const tags: Array<{ name: string, href: string }> = []
    doc.querySelectorAll<HTMLAnchorElement>('#viewEntry .tags a, .entry-tags a').forEach((a) => {
      const name = (a.textContent || '').trim()
      const href = a.getAttribute('href') || ''
      if (name)
        tags.push({ name, href })
    })

    const entryEl = doc.querySelector<HTMLElement>('#entry_content, .blog_entry')
    const bodyHtml = sanitizeRichHtml(entryEl)

    const relatedSubjects: TopicRelatedSubject[] = []
    doc.querySelectorAll<HTMLElement>('.entry-related-subjects .subject-card, #related_subject_list > li').forEach((card) => {
      const subA = card.querySelector<HTMLAnchorElement>('.title a[href^="/subject/"], a[href^="/subject/"]')
      const sid = parseSubjectIdFromHref(subA?.getAttribute('href'))
      if (!sid)
        return
      const img = card.querySelector<HTMLImageElement>('img')
      const rawTitle = (card.querySelector('.title a')?.textContent || subA?.textContent || '').replace(/\s+/g, ' ').trim()
      const cnInfo = (card.querySelector('.info.tip, p.info')?.textContent || '').replace(/\s+/g, ' ').trim()
      relatedSubjects.push({
        id: sid,
        title: cnInfo || rawTitle,
        subtitle: cnInfo && rawTitle !== cnInfo ? rawTitle : '',
        cover: upgradeCoverUrl(img?.getAttribute('src')),
        url: `/subject/${sid}`,
      })
    })

    const { floors, likesMap, replyForm } = parseCommentFloors(
      doc,
      rawHtml,
      authorId,
      user.gh,
      user.id,
      id ? { type: '21', mainId: id } : null,
    )
    const blogOpLikes = id ? (likesMap[id] || []) : []
    const entryActionsEl = doc.querySelector('.entry-actions') || doc.querySelector('#viewEntry') || doc.body
    const blogOpLikeTarget = id
      ? extractLikeTargetFromRow(
          entryActionsEl,
          id,
          blogOpLikes,
          authorId && /^\d+$/.test(authorId) ? { type: '20', mainId: authorId } : null,
        )
      : null

    const authorAvatar = upgradeAvatarUrl(
      authorImg?.getAttribute('src') || extractBgImageUrl(authorSpan?.getAttribute('style')),
    )

    return {
      kind,
      id,
      url: currentUrl,
      title,
      subtitle: '',
      publishedAt,
      readingMeta,
      tags,
      parentContext: authorId
        ? {
            kind: 'user',
            id: authorId,
            title: `${authorName} 的日志`,
            subtitle: `@${authorId}`,
            cover: authorAvatar,
            url: `/user/${authorId}/blog`,
            extraLinks: [
              { label: '作者时光机', href: `/user/${authorId}` },
              { label: '作者全部日志', href: `/user/${authorId}/blog` },
            ],
          }
        : null,
      author: authorId || authorName
        ? {
            id: authorId,
            name: authorName,
            avatar: authorAvatar,
            url: authorUrl || `/user/${authorId}`,
            sign: '',
          }
        : null,
      bodyHtml,
      opPostId: id,
      opLikes: blogOpLikes,
      opLikeTarget: blogOpLikeTarget,
      sideEpisodes: [],
      relatedSubjects,
      floors,
      replyForm,
      user,
      editUrl: extractEditUrlFromContainer(doc.querySelector('#viewEntry') || doc.body, true)
        || (user.isLoggedIn && user.id && authorId && user.id === authorId && id ? `/blog/${id}/edit` : ''),
    }
  }

  // 3. 小组讨论帖 (`/group/topic/:id`) 与 条目讨论版 (`/subject/topic/:id`)
  const op = parseOpBlock(doc)
  const fallbackTopicLikeCtx = id
    ? { type: kind === 'subject-topic' ? '10' : '8', mainId: id }
    : null
  const { floors, likesMap, replyForm } = parseCommentFloors(
    doc,
    rawHtml,
    op.author?.id || '',
    user.gh,
    user.id,
    fallbackTopicLikeCtx,
  )
  const opEl = doc.querySelector('.postTopic') || doc.body
  const opLikes = op.postId ? (likesMap[op.postId] || []) : []
  const opLikeTarget = op.postId
    ? extractLikeTargetFromRow(opEl, op.postId, opLikes, fallbackTopicLikeCtx)
    : null

  if (kind === 'subject-topic') {
    const subA = doc.querySelector<HTMLAnchorElement>(
      '#headerSubject h1 a[href^="/subject/"], #subject_inner_info a[href^="/subject/"]',
    )
    const subjectId = parseSubjectIdFromHref(subA?.getAttribute('href'))
    const subjectJp = (subA?.textContent || '').trim()
    const subjectCn = (subA?.getAttribute('title') || '').trim()
    const sideImg = doc.querySelector<HTMLImageElement>('#subject_inner_info img.avatar')

    const topicTitle = (
      doc.querySelector('#columnInSubjectA h1.title, #pageHeader h1.title, h2.title')?.textContent
      || ''
    ).replace(/\s+/g, ' ').trim()

    return {
      kind,
      id,
      url: currentUrl,
      title: topicTitle || `${subjectCn || subjectJp} 讨论`,
      subtitle: subjectCn || subjectJp,
      publishedAt: op.publishedAt,
      readingMeta: '',
      tags: [],
      parentContext: subjectId
        ? {
            kind: 'subject',
            id: subjectId,
            title: subjectCn || subjectJp,
            subtitle: subjectCn && subjectJp !== subjectCn ? subjectJp : '',
            cover: upgradeCoverUrl(sideImg?.getAttribute('src')),
            url: `/subject/${subjectId}`,
            extraLinks: [
              { label: '返回条目主页', href: `/subject/${subjectId}` },
              { label: '条目讨论版', href: `/subject/${subjectId}/board` },
            ],
          }
        : null,
      author: op.author,
      bodyHtml: op.bodyHtml,
      opPostId: op.postId,
      opLikes,
      opLikeTarget,
      sideEpisodes: [],
      relatedSubjects: [],
      floors,
      replyForm,
      user,
      editUrl: extractEditUrlFromContainer(opEl, true)
        || (user.isLoggedIn && user.id && op.author?.id === user.id && id ? `/subject/topic/${id}/edit` : ''),
    }
  }

  // 默认：`group-topic` (`/group/topic/:id`)
  const headerH1 = doc.querySelector<HTMLElement>('#pageHeader h1')
  const grpA = headerH1?.querySelector<HTMLAnchorElement>('span a[href^="/group/"]')
  const grpImg = grpA?.querySelector<HTMLImageElement>('img')
  const grpHref = grpA?.getAttribute('href') || ''
  const grpSlug = grpHref.match(/\/group\/([^/?#]+)/)?.[1] || ''
  const grpName = (grpA?.textContent || '').trim()

  let groupTopicTitle = ''
  if (headerH1) {
    const h1Clone = headerH1.cloneNode(true) as HTMLElement
    h1Clone.querySelectorAll('span').forEach(s => s.remove())
    groupTopicTitle = (h1Clone.textContent || '').replace(/\s+/g, ' ').trim()
  }

  return {
    kind: 'group-topic',
    id,
    url: currentUrl,
    title: groupTopicTitle || '小组讨论',
    subtitle: grpName,
    publishedAt: op.publishedAt,
    readingMeta: '',
    tags: [],
    parentContext: grpSlug
      ? {
          kind: 'group',
          id: grpSlug,
          title: grpName || grpSlug,
          subtitle: 'Bangumi 小组',
          cover: normalizeUrl(grpImg?.getAttribute('src')),
          url: `/group/${grpSlug}`,
          extraLinks: [
            { label: '进入小组主页', href: `/group/${grpSlug}` },
            { label: '讨论列表', href: `/group/${grpSlug}/forum` },
          ],
        }
      : null,
    author: op.author,
    bodyHtml: op.bodyHtml,
    opPostId: op.postId,
    opLikes,
    opLikeTarget,
    sideEpisodes: [],
    relatedSubjects: [],
    floors,
    replyForm,
    user,
    editUrl: extractEditUrlFromContainer(opEl, true)
      || (user.isLoggedIn && user.id && op.author?.id === user.id && id ? `/group/topic/${id}/edit` : ''),
  }
}
