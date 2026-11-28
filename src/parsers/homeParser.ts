/**
 * Bangumi 首页 DOM 解析器（纯函数，支持直接传入 live document 或 DOMParser 产物）
 * 同时兼容：
 * - 已登录态（含 #prgManager 追番工作台、#timeline 好友抓抓动态、小组/条目双讨论流、每日放送）
 * - 未登录态（含 #featuredItems 分类精选、#home_calendar 每日放送、#home_tml 实时全站动态、Sumomo 公告）
 */

import type {
  AnnouncementItem,
  CalendarSubject,
  EpisodeItem,
  EpStatus,
  FeaturedSubject,
  HomePageData,
  SubjectCategory,
  TimelineEntry,
  TopicEntry,
  WatchingSubject,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  normalizeUrl,
  parseSubjectIdFromHref,
  toLocalBangumiPath,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

const WEEK_CLASSES: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
}

function mapSubjectTypeAttr(val: string | null, el: Element): SubjectCategory {
  const code = val || ''
  if (code === '2' || el.classList.contains('subject_type_2'))
    return 'anime'
  if (code === '1' || el.classList.contains('subject_type_1'))
    return 'book'
  if (code === '6' || el.classList.contains('subject_type_6'))
    return 'real'
  if (code === '3' || el.classList.contains('subject_type_3'))
    return 'music'
  if (code === '4' || el.classList.contains('subject_type_4'))
    return 'game'
  return 'anime'
}

function parseEpisodeAnchor(a: Element, doc: Document): EpisodeItem {
  const id = (a.getAttribute('id') || '').replace(/^prg_/, '')
  const code = (a.textContent || '').trim()
  const sortMatch = code.match(/(\d+(?:\.\d+)?)/)
  const sort = sortMatch ? Number.parseFloat(sortMatch[1]) : 0

  let status: EpStatus = 'air'
  if (a.classList.contains('epBtnWatched'))
    status = 'watched'
  else if (a.classList.contains('epBtnQueue'))
    status = 'queue'
  else if (a.classList.contains('epBtnDrop') || a.classList.contains('epBtnDropped'))
    status = 'drop'
  else if (a.classList.contains('epBtnNA'))
    status = 'na'

  const rawTitle = (a.getAttribute('title') || '').trim()
  const jpClean = rawTitle.replace(/^ep\.\S+\s*/i, '').trim()

  // 从隐藏的 #prginfo_{id} 浮层提取中文标题、首播日期与讨论数
  let titleCn = ''
  let airDate = ''
  let duration = ''
  let comments = 0
  const popup = id ? doc.getElementById(`prginfo_${id}`) : null
  if (popup) {
    const html = popup.innerHTML
    const cnMatch = html.match(/中文标题:\s*([^<\n]+)/)
    if (cnMatch)
      titleCn = cnMatch[1].trim()
    const airMatch = html.match(/首播:\s*([^<\n]+)/)
    if (airMatch)
      airDate = airMatch[1].trim()
    const durMatch = html.match(/时长:\s*([^<\n]+)/)
    if (durMatch)
      duration = durMatch[1].trim()
    const cmtMatch = popup.textContent?.match(/\(\+(\d+)\)/)
    if (cmtMatch)
      comments = Number.parseInt(cmtMatch[1], 10) || 0
  }

  return {
    id,
    sort,
    code,
    cat: '本篇',
    titleJp: jpClean || rawTitle,
    titleCn,
    airDate,
    duration,
    comments,
    status,
    url: a.getAttribute('href') || `/ep/${id}`,
  }
}

function parseWatchingList(doc: Document): WatchingSubject[] {
  const results: WatchingSubject[] = []
  const items = doc.querySelectorAll('#prgSubjectList > li')

  items.forEach((li) => {
    if (li.classList.contains('sep'))
      return
    const titleEl = li.querySelector<HTMLAnchorElement>('a.subjectItem.title')
    const anySubLink = titleEl || li.querySelector<HTMLAnchorElement>('a[subject_id], a[href^="/subject/"]')
    if (!anySubLink)
      return

    const id = titleEl?.getAttribute('data-subject-id')
      || anySubLink.getAttribute('subject_id')
      || parseSubjectIdFromHref(anySubLink.getAttribute('href'))
    if (!id)
      return

    const nameCn = (titleEl?.getAttribute('data-subject-name-cn') || '').trim()
    const nameJp = (
      titleEl?.getAttribute('data-subject-name')
      || titleEl?.querySelector('span')?.textContent
      || ''
    ).trim()
    const title = nameCn || nameJp || `Subject #${id}`

    const imgEl = li.querySelector<HTMLImageElement>('img')
    const cover = upgradeCoverUrl(imgEl?.getAttribute('src') || extractBgImageUrl(li.querySelector('.image')?.getAttribute('style')))

    const type = mapSubjectTypeAttr(li.getAttribute('subject_type'), li)

    // 进度文本如 [18/24] 或 [118/??]
    const pText = li.querySelector('.progress_percent_text')?.textContent || ''
    const pMatch = pText.match(/\[(\d+)\s*\/\s*(\d+|\?+)\]/)
    let watchedCount = 0
    let totalCount: number | null = null
    if (pMatch) {
      watchedCount = Number.parseInt(pMatch[1], 10) || 0
      totalCount = pMatch[2].includes('?') ? null : (Number.parseInt(pMatch[2], 10) || null)
    }

    // 关联的详情面板 #subjectPanel_{id} 中带有完整格子与书籍卷话表单
    const panel = doc.getElementById(`subjectPanel_${id}`)
    const episodes: EpisodeItem[] = []
    let currentCat = '本篇'
    if (panel) {
      panel.querySelectorAll('.prg_list > li').forEach((epLi) => {
        if (epLi.classList.contains('subtitle')) {
          currentCat = (epLi.textContent || '').trim() || 'SP'
          return
        }
        const a = epLi.querySelector('a[id^="prg_"]')
        if (a) {
          const ep = parseEpisodeAnchor(a, doc)
          ep.cat = currentCat
          episodes.push(ep)
        }
      })

      // 如果列表里没解析到数字，从表单或格子反推
      if (!pMatch && episodes.length > 0) {
        const mainEps = episodes.filter(e => e.cat === '本篇')
        watchedCount = mainEps.filter(e => e.status === 'watched').length
        totalCount = mainEps.length || null
      }
    }

    // 提取书籍卷进度（若有）
    let volsWatched: number | undefined
    let volsTotal: number | null | undefined
    if (type === 'book' && panel) {
      const epInput = panel.querySelector<HTMLInputElement>('input[name="watchedeps"]')
      const volInput = panel.querySelector<HTMLInputElement>('input[name="watched_vols"]')
      if (epInput && !pMatch)
        watchedCount = Number.parseInt(epInput.value, 10) || watchedCount
      if (volInput) {
        volsWatched = Number.parseInt(volInput.value, 10) || 0
        volsTotal = null
      }
    }

    // 提取原站快捷签到按钮 a.prgCheckIn 指向的下一集，或从 episodes 自动计算第一个 air 集
    let nextEp: WatchingSubject['nextEp']
    const checkIn = li.querySelector<HTMLAnchorElement>('a.prgCheckIn')
    if (checkIn) {
      const epId = checkIn.getAttribute('ep_id') || ''
      const checkText = (checkIn.textContent || '').replace(/看过/g, '').replace(/^ep\./i, '').trim()
      if (epId) {
        const matched = episodes.find(e => e.id === epId)
        nextEp = {
          id: epId,
          code: matched?.code || checkText || String(watchedCount + 1),
          title: matched?.titleCn || matched?.titleJp || '',
        }
      }
    }
    if (!nextEp && episodes.length > 0) {
      const candidate = episodes.find(e => e.cat === '本篇' && e.status === 'air')
      if (candidate) {
        nextEp = {
          id: candidate.id,
          code: candidate.code,
          title: candidate.titleCn || candidate.titleJp,
        }
      }
    }

    results.push({
      id,
      title,
      titleJp: nameJp,
      cover,
      type,
      watchedCount,
      totalCount,
      isOnAir: Boolean(li.querySelector('.onAir')),
      nextEp,
      episodes,
      volsWatched,
      volsTotal,
    })
  })

  return results
}

function parseCalendar(doc: Document, watchingIds: Set<string>): { calendar: Record<number, CalendarSubject[]>, todayWeekday: number } {
  const calendar: Record<number, CalendarSubject[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
  const jsDay = new Date().getDay()
  let todayWeekday = jsDay === 0 ? 7 : jsDay

  const weekItems = doc.querySelectorAll('ul.calendarMini > li.week')
  weekItems.forEach((li, idx) => {
    let day = 0
    for (const [cls, num] of Object.entries(WEEK_CLASSES)) {
      if (li.classList.contains(cls)) {
        day = num
        break
      }
    }
    if (!day)
      day = ((todayWeekday - 1 + idx) % 7) + 1
    if (idx === 0 && (li.querySelector('h3')?.textContent || '').includes('今天')) {
      todayWeekday = day
    }

    li.querySelectorAll<HTMLAnchorElement>('.coverList a[href^="/subject/"]').forEach((a) => {
      const id = parseSubjectIdFromHref(a.getAttribute('href'))
      if (!id)
        return
      const rawTitle = a.getAttribute('title') || a.getAttribute('data-original-title') || ''
      // title 格式通常为 "ONE PIECE<br /><small>航海王</small>"
      const parts = rawTitle.split(/<br\s*\/?>/i)
      const jp = (parts[0] || '').replace(/<[^>]+>/g, '').trim()
      const cn = (parts[1] || '').replace(/<[^>]+>/g, '').trim()
      const img = a.querySelector('img')
      const cover = upgradeCoverUrl(img?.getAttribute('src'))

      if (!calendar[day].some(item => item.id === id)) {
        calendar[day].push({
          id,
          title: cn || jp || `#${id}`,
          titleJp: jp,
          cover,
          following: watchingIds.has(id),
          weekday: day,
        })
      }
    })
  })

  return { calendar, todayWeekday }
}

/**
 * 解析时间线单条 `.info` / `.info_full` 内联动作与目标结构：
 * - 自动剥离右侧浮动缩略图锚点（如加好友时的 `a.rr` 头像、收藏角色/小组时的图片链接）与发起人自身链接；
 * - 兼容加好友（`将 B 加为了好友` / `将 B、C 2位成员加为了好友`）、批量追番（`在看 A、B 3 部番组`）、
 *   章节进度（`读过 A 第8话`）、纯状态吐槽（`<p class="status">`）、注册成员等全量异构动态；
 * - 对目标用户已注销（`<a href="/user/"></a>`）的残留空节点做降噪兜底。
 */
export function extractTimelineInlineHeadline(
  infoEl: Element | null,
  actorUid: string,
  hasActorPrefixLink: boolean,
): {
  action: string
  targetText: string
  targetUrl: string
  extraTargets?: Array<{ text: string, url: string }>
  actionSuffix?: string
  statusText: string
} {
  if (!infoEl) {
    return { action: '', targetText: '', targetUrl: '', statusText: '' }
  }

  const statusP = infoEl.querySelector('p.status')
  const statusText = statusP ? (statusP.textContent || '').replace(/\s+/g, ' ').trim() : ''

  const actorLower = (actorUid || '').trim().toLowerCase()
  let actorConsumed = !hasActorPrefixLink

  const beforeFirstTarget: string[] = []
  const targets: Array<{ text: string, url: string }> = []
  const afterTargets: string[] = []
  let hasMalformedUserSlot = false

  for (const node of Array.from(infoEl.childNodes)) {
    if (node.nodeType === 3) {
      const txt = (node.textContent || '').replace(/\s+/g, ' ').trim()
      if (!txt)
        continue
      // 多个目标之间的顿号分隔符不计入后缀
      if (/^[、,，]+$/.test(txt) && targets.length > 0)
        continue
      if (targets.length === 0 && !hasMalformedUserSlot) {
        beforeFirstTarget.push(txt)
      }
      else {
        afterTargets.push(txt)
      }
      continue
    }

    if (node.nodeType !== 1)
      continue
    const el = node as HTMLElement
    const tag = el.tagName.toUpperCase()

    // 遇到块级附属区（卡片、收藏短评、多图墙、底栏时间）即停止主句扫描
    if (
      tag === 'DIV'
      || tag === 'P'
      || el.classList.contains('card')
      || el.classList.contains('collectInfo')
      || el.classList.contains('info_sub')
      || el.classList.contains('imgs')
      || el.classList.contains('likes_grid')
      || el.classList.contains('post_actions')
      || el.classList.contains('date')
    ) {
      break
    }

    if (tag === 'A') {
      const rawHref = (el.getAttribute('href') || '').trim()
      // 排除右侧浮动装饰缩略图链接（如加好友的 `<a class="l rr"><span class="cover"><img/></span></a>` 或小组/人物右侧图标）
      const isRightFloatThumb = el.classList.contains('rr')
        || Boolean(el.querySelector('img, .cover') && !(el.textContent || '').replace(/\s+/g, '').trim())
      if (isRightFloatThumb)
        continue
      if (!rawHref || rawHref.startsWith('javascript:') || rawHref.includes('/timeline/status/'))
        continue

      const localUrl = toLocalBangumiPath(rawHref)
      const uidMatch = localUrl.match(/^\/user\/([^/?#]*)$/)

      // 消费掉句首的发起人自身链接（注意不能用模糊 includes('/user/')，否则会把被加好友的目标用户一并误删）
      if (!actorConsumed && uidMatch) {
        const linkUid = (uidMatch[1] || '').trim().toLowerCase()
        if (!actorLower || linkUid === actorLower) {
          actorConsumed = true
          continue
        }
      }

      const label = (
        el.getAttribute('data-subject-name-cn')
        || el.textContent
        || ''
      ).replace(/\s+/g, ' ').trim()

      // 原站对已注销账号会输出 `<a href="https://bgm.tv/user/" class="l"></a>` 空锚点
      if (!label) {
        if (uidMatch)
          hasMalformedUserSlot = true
        continue
      }

      targets.push({ text: label, url: localUrl })
    }
  }

  let action = beforeFirstTarget.join(' ').replace(/[:：]\s*$/, '').trim()
  let actionSuffix = afterTargets.join(' ').replace(/^[、,，\s]+/, '').trim()

  // 纯状态吐槽（如 `<a user>Alice</a> <p class="status">今天天气真好</p>`）：原站 `.info` 内没有文本动词节点
  if (!action && targets.length === 0 && !actionSuffix && statusText) {
    return {
      action: '说',
      targetText: '',
      targetUrl: '',
      statusText,
    }
  }

  // 目标账号已注销导致链接全空的加好友动态（如 `将 <a href="/user/"></a> 加为了好友` 或 `将 <a></a> 2位成员加为了好友`）
  if (targets.length === 0 && hasMalformedUserSlot) {
    if (action === '将' && actionSuffix) {
      action = /\d+\s*位成员/.test(actionSuffix)
        ? `将 ${actionSuffix}`
        : `将已注销成员${actionSuffix}`
      actionSuffix = ''
    }
  }
  else if (targets.length === 0 && !action && actionSuffix) {
    action = actionSuffix
    actionSuffix = ''
  }

  const primary = targets[0]
  const extras = targets.length > 1 ? targets.slice(1) : undefined

  return {
    action,
    targetText: primary?.text || '',
    targetUrl: primary?.url || '',
    extraTargets: extras,
    actionSuffix: actionSuffix || undefined,
    statusText,
  }
}

function parseTimeline(doc: Document): TimelineEntry[] {
  const list: TimelineEntry[] = []

  // 登录态 #timeline 列表（支持分组 Header 与连续同用户省略头像状态机）
  const tmlRoot = doc.querySelector('#timeline')
  if (tmlRoot) {
    let currentHeader = ''
    let lastUser = { id: '', name: 'Bangumi 用户', avatar: '', url: '' }

    Array.from(tmlRoot.children).forEach((child) => {
      if (child.tagName === 'H4' && child.classList.contains('Header')) {
        currentHeader = (child.textContent || '').trim()
        return
      }
      if (child.tagName !== 'UL')
        return

      child.querySelectorAll(':scope > li.tml_item').forEach((li) => {
        const avatarSpan = li.querySelector<HTMLElement>(':scope > .avatar .avatarNeue, .avatar .avatarNeue')
        const avatarAnchor = li.querySelector<HTMLAnchorElement>(':scope > .avatar a[href*="/user/"], .avatar a[href*="/user/"]')
        // 注意排除加好友条目句首右侧浮动的 `<a class="l rr" href="/user/target">` 缩略图链接，避免把发起人误识别为目标好友
        const infoActorAnchor = Array.from(
          li.querySelectorAll<HTMLAnchorElement>('.info > a.l[href*="/user/"]'),
        ).find(a => !a.classList.contains('rr') && !a.querySelector('img, .cover'))

        const uidFromAttr = (li.getAttribute('data-item-user') || '').trim()
        if (avatarSpan || avatarAnchor || infoActorAnchor || uidFromAttr) {
          const rawUrl = avatarAnchor?.getAttribute('href') || infoActorAnchor?.getAttribute('href') || ''
          const uidMatch = rawUrl.match(/\/user\/([^/?#]+)/)
          const uid = uidFromAttr || uidMatch?.[1] || lastUser.id
          const nameFromInfo = infoActorAnchor?.textContent?.trim()
          const avatarBg = extractBgImageUrl(avatarSpan?.getAttribute('style'))
          const isSameUser = Boolean(uid && uid === lastUser.id)
          lastUser = {
            id: uid,
            name: nameFromInfo || (isSameUser ? lastUser.name : uid || 'Bangumi 用户'),
            avatar: avatarBg ? upgradeAvatarUrl(avatarBg) : (isSameUser ? lastUser.avatar : ''),
            url: toLocalBangumiPath(rawUrl) || (uid ? `/user/${uid}` : lastUser.url),
          }
        }

        const infoEl = li.querySelector('.info')
        const headline = extractTimelineInlineHeadline(infoEl, lastUser.id, Boolean(infoActorAnchor))

        const collectOrSubComment = (
          li.querySelector('.collectInfo .comment, p.comment, .comment, .info_sub .tip_j')?.textContent || ''
        ).replace(/\s+/g, ' ').trim()
        const comment = headline.statusText || collectOrSubComment

        // 提取个人收藏打分星级（排除嵌套在 .card .rateInfo 里的全站均分星级）
        let stars: number | undefined
        if (infoEl) {
          const personalStar = Array.from(infoEl.querySelectorAll('.starlight')).find(el => !el.closest('.card'))
          const starMatch = personalStar?.className.match(/stars(\d+)/)
          if (starMatch)
            stars = Number.parseInt(starMatch[1], 10) || undefined
        }

        // 关联条目小卡片 .card
        let subject: TimelineEntry['subject']
        const card = li.querySelector('.card')
        if (card) {
          const titleA = card.querySelector<HTMLAnchorElement>('.title a')
          const subSmall = card.querySelector('.title small.subtitle')?.textContent?.trim() || ''
          const fullTitleText = (titleA?.textContent || '').trim()
          const cleanMainTitle = subSmall ? fullTitleText.replace(subSmall, '').trim() : fullTitleText
          const subUrl = toLocalBangumiPath(titleA?.getAttribute('href'))
          const sid = parseSubjectIdFromHref(subUrl)
          const cardImg = card.querySelector<HTMLImageElement>('img')
          subject = {
            id: sid,
            title: cleanMainTitle,
            subtitle: subSmall,
            url: subUrl,
            cover: upgradeCoverUrl(cardImg?.getAttribute('src')),
            info: (card.querySelector('.info.tip')?.textContent || '').replace(/\s+/g, ' ').trim(),
            score: (card.querySelector('.rateInfo .fade')?.textContent || '').trim(),
            votes: (card.querySelector('.rateInfo .rate_total')?.textContent || '').trim(),
          }
        }

        const dateEl = li.querySelector('.date')
        const timeText = (
          dateEl?.querySelector('.titleTip')?.textContent
          || dateEl?.childNodes[0]?.textContent
          || ''
        ).replace(/·.*$/, '').trim()

        // 彻底空白的异常节点不入列，避免渲染无意义空行
        if (!headline.action && !headline.targetText && !comment && !subject)
          return

        list.push({
          id: li.id || `tml_${list.length}`,
          dateHeader: currentHeader,
          user: { ...lastUser },
          action: headline.action || (headline.targetText ? '关注了' : '更新了动态'),
          targetText: headline.targetText,
          targetUrl: headline.targetUrl,
          extraTargets: headline.extraTargets,
          actionSuffix: headline.actionSuffix,
          comment,
          stars,
          time: timeText,
          subject,
        })
        currentHeader = '' // 仅每组首条显示日期分组头
      })
    })

    if (list.length > 0)
      return list
  }

  // 未登录态回退：#home_tml ul.timeline_img
  doc.querySelectorAll('#home_tml ul.timeline_img > li').forEach((li, idx) => {
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const userA = li.querySelector<HTMLAnchorElement>('.info a.l[href*="/user/"]')
    const links = Array.from(li.querySelectorAll<HTMLAnchorElement>('.info a'))
    const targetA = links.find(a => !(a.getAttribute('href') || '').includes('/user/'))
    const subSmallA = li.querySelector<HTMLAnchorElement>('.info small a[href*="/subject/"]')
    const infoNode = li.querySelector('.info')
    let action = ''
    if (infoNode) {
      for (const n of Array.from(infoNode.childNodes)) {
        if (n.nodeType === 3 && n.textContent?.trim()) {
          action = n.textContent.trim()
          break
        }
      }
    }

    list.push({
      id: `guest_tml_${idx}`,
      user: {
        id: userA?.getAttribute('href')?.split('/').pop() || '',
        name: userA?.textContent?.trim() || '用户',
        avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
        url: toLocalBangumiPath(userA?.getAttribute('href')),
      },
      action: action || '看过',
      targetText: targetA?.textContent?.trim() || '',
      targetUrl: toLocalBangumiPath(targetA?.getAttribute('href')),
      comment: subSmallA && subSmallA !== targetA ? (subSmallA.textContent?.trim() || '') : '',
      time: '刚刚',
    })
  })

  return list
}

function parseTopicPanel(root: Element | null, kind: 'group' | 'subject'): TopicEntry[] {
  if (!root)
    return []
  const items: TopicEntry[] = []
  root.querySelectorAll('ul.sideTpcList > li.row, ul.sideTpcList > li').forEach((li, idx) => {
    if (li.classList.contains('tools'))
      return
    const titleA = li.querySelector<HTMLAnchorElement>('.inner a.title, a.title')
    if (!titleA)
      return
    const url = titleA.getAttribute('href') || ''
    const repliesMatch = (li.querySelector('.inner small.grey, small.grey')?.textContent || '').match(/\+?(\d+)/)
    const replies = repliesMatch ? Number.parseInt(repliesMatch[1], 10) : 0
    const sourceA = li.querySelector<HTMLAnchorElement>('.info a.tip, p.info a')
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const userUid = li.getAttribute('data-item-user') || avatarSpan?.getAttribute('data-user') || ''

    items.push({
      id: `${kind}_${idx}_${url}`,
      title: (titleA.textContent || '').trim(),
      url,
      replies,
      sourceTitle: (sourceA?.textContent || '').trim(),
      sourceUrl: sourceA?.getAttribute('href') || '',
      kind,
      user: {
        name: avatarSpan?.getAttribute('title') || userUid || '匿名',
        avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
        url: userUid ? `/user/${userUid}` : '',
      },
    })
  })
  return items
}

export function parseFeatured(doc: Document): FeaturedSubject[] {
  const items: FeaturedSubject[] = []
  doc.querySelectorAll('#featuredItems > li').forEach((catLi) => {
    const category = (catLi.querySelector('h2.title')?.textContent || '').trim() || '精选'
    catLi.querySelectorAll('.mainItem, .subitem').forEach((box) => {
      const a = box.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
      if (!a)
        return
      const id = parseSubjectIdFromHref(a.getAttribute('href'))
      if (!id || items.some(x => x.id === id))
        return
      const title = (
        a.getAttribute('title')
        || box.querySelector('.title')?.textContent
        || ''
      ).trim()
      const bg = extractBgImageUrl(box.querySelector('.image, .grid')?.getAttribute('style'))
        || box.querySelector('img')?.getAttribute('src')
        || ''
      const watchers = (box.querySelector('p.info small, small.grey')?.textContent || '').trim()
      items.push({
        id,
        title,
        cover: upgradeCoverUrl(bg),
        category,
        watchers,
      })
    })
  })
  return items
}

function parseAnnouncements(doc: Document): AnnouncementItem[] {
  const items: AnnouncementItem[] = []
  doc.querySelectorAll('#home_announcement ul > li').forEach((li) => {
    const a = li.querySelector<HTMLAnchorElement>('a')
    if (!a)
      return
    const raw = (li.textContent || '').trim()
    const dateMatch = raw.match(/^(\d{4}\.\d{1,2}\.\d{1,2})/)
    items.push({
      date: dateMatch ? dateMatch[1] : '',
      title: (a.textContent || '').trim(),
      url: normalizeUrl(a.getAttribute('href')),
    })
  })
  return items
}

export function parseHomePage(doc: Document = document): HomePageData {
  const user = parseUserProfile(doc)
  const watching = parseWatchingList(doc)
  const watchingIds = new Set(watching.map(s => s.id))
  const { calendar, todayWeekday } = parseCalendar(doc, watchingIds)
  const timeline = parseTimeline(doc)
  const groupTopics = parseTopicPanel(doc.querySelector('#home_grp_tpc'), 'group')
  const subjectTopics = parseTopicPanel(doc.querySelector('#home_subject_tpc'), 'subject')
  const featured = parseFeatured(doc)
  const announcements = parseAnnouncements(doc)

  return {
    user,
    watching,
    calendar,
    todayWeekday,
    timeline,
    groupTopics,
    subjectTopics,
    featured,
    announcements,
  }
}
