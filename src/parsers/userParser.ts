/**
 * Bangumi 个人主页（时光机）及全部一级子页面纯函数解析器 (`userParser.ts`)
 *
 * 覆盖路由与模块职责：
 * 1. `/user/:uid`：时光机概览（个人签名与外站身份铭牌、全频道与分频道收藏统计直方图、五大分类在看/看过橱窗、时间胶囊速览、日志/目录/人物/好友/小组侧栏）；
 * 2. `/{anime|book|music|game|real}/list/:uid[/{wish|collect|do|on_hold|dropped}]`：频道收藏概览与五态片单（排序切换、个人星级/日期/标签/短评、右侧标签云 `#userTagList`、分页）；
 * 3. `/user/:uid/timeline`：时间胶囊全量流（10+ 筛选维度、本人发吐槽表单 `formhash`、分页）；
 * 4. `/user/:uid/mono[/{character|person}]`：人物收藏概览与角色/现实人物分页网格；
 * 5. `/user/:uid/blog[/tag/:tag]`：个人日志列表与右侧日志标签筛选；
 * 6. `/user/:uid/index[/collect]`：创建与收藏的目录列表及收录构成统计；
 * 7. `/user/:uid/groups`：参加的小组卡片网格；
 * 8. `/user/:uid/friends` · `/user/:uid/rev_friends`：双向好友网格；
 * 9. `/user/:uid/wiki[/:sub]`：全部 13 类维基修订记录流与分页。
 *
 * 本模块严格保持零副作用纯函数，不依赖任何 UI 状态或浏览器全局变量。
 */

import type {
  BrowserNavOption,
  BrowserPagination,
  CollectionStatusSlug,
  ScoreBucket,
  SubjectCategory,
  UserBlogEntry,
  UserCapsuleItem,
  UserCollectionItem,
  UserFriendCard,
  UserGroupCard,
  UserIndexEntry,
  UserMonoCard,
  UserNavTab,
  UserNetworkBadge,
  UserOverviewCategoryBlock,
  UserPageData,
  UserProfileBanner,
  UserShowcaseSubject,
  UserStatsSummary,
  UserTabId,
  UserTagFilterItem,
  UserWikiRecord,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  getActionVerb,
  normalizeUrl,
  parseSubjectIdFromHref,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'
import { parseUserTimelinePage } from './timelineParser'
import { sanitizeRichHtml } from './topicParser'

const CHANNEL_LABELS: Record<Exclude<SubjectCategory, 'all'>, string> = {
  anime: '动画',
  book: '书籍',
  music: '音乐',
  game: '游戏',
  real: '三次元',
}

const STATS_BLOCK_MAP: Array<{ domId: string, channel: SubjectCategory, label: string }> = [
  { domId: 'userStats_all', channel: 'all', label: '全部' },
  { domId: 'userStats_2', channel: 'anime', label: '动画' },
  { domId: 'userStats_1', channel: 'book', label: '书籍' },
  { domId: 'userStats_3', channel: 'music', label: '音乐' },
  { domId: 'userStats_4', channel: 'game', label: '游戏' },
  { domId: 'userStats_6', channel: 'real', label: '三次元' },
]

const INDEX_STAT_TYPE_LABELS: Record<string, string> = {
  subject_type_1: '书籍',
  subject_type_2: '动画',
  subject_type_3: '音乐',
  subject_type_4: '游戏',
  subject_type_6: '三次元',
  subject_type_ep: '章节',
  subject_type_crt: '角色',
  subject_type_prsn: '人物',
  subject_type_blog: '日志',
  subject_type_group_topic: '小组话题',
  subject_type_subject_topic: '条目讨论',
}

function cleanSpaces(raw: string | null | undefined): string {
  return (raw || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim()
}

function resolveLocalHref(rawHref: string | null | undefined, baseUrl: URL): string {
  if (!rawHref)
    return ''
  const s = rawHref.trim()
  if (!s || s.startsWith('javascript:') || s === '#' || s === '#;')
    return ''
  try {
    const resolved = new URL(s, baseUrl.href)
    if (/^(?:bgm\.tv|bangumi\.tv|chii\.in)$/i.test(resolved.hostname)) {
      return `${resolved.pathname}${resolved.search}`
    }
    return resolved.href
  }
  catch {
    return s
  }
}

function parsePagination(doc: Document, baseUrl: URL): BrowserPagination {
  const pager = doc.querySelector('.page_inner')
  if (!pager) {
    return { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] }
  }

  const curEl = pager.querySelector('strong.p_cur')
  const current = Number.parseInt(cleanSpaces(curEl?.textContent), 10) || (
    Number.parseInt(baseUrl.searchParams.get('page') || '1', 10) || 1
  )
  const edgeText = cleanSpaces(pager.querySelector('.p_edge')?.textContent).replace(/^\(\s*|\s*\)$/g, '')

  let prevHref = ''
  let nextHref = ''
  const pages: Array<{ label: string, href: string, active: boolean }> = []

  for (const child of Array.from(pager.children)) {
    const txt = cleanSpaces(child.textContent)
    if (!txt)
      continue
    if (child.tagName === 'STRONG' && child.classList.contains('p_cur')) {
      pages.push({ label: txt, href: `${baseUrl.pathname}${baseUrl.search}`, active: true })
      continue
    }
    if (child.tagName === 'A') {
      const href = resolveLocalHref(child.getAttribute('href'), baseUrl)
      if (!href)
        continue
      if (txt === '‹‹' || txt.includes('上一页')) {
        prevHref = href
      }
      else if (txt === '››' || txt.includes('下一页')) {
        nextHref = href
      }
      else if (/^\d+$/.test(txt)) {
        pages.push({ label: txt, href, active: false })
      }
    }
  }

  return {
    current,
    totalText: edgeText,
    prevHref,
    nextHref,
    pages,
  }
}

function extractUidFromUrl(parsedUrl: URL): {
  uid: string
  tab: UserTabId
  listChannel: Exclude<SubjectCategory, 'all'>
  listStatus: CollectionStatusSlug
  monoSub: 'overview' | 'character' | 'person'
  blogTag: string
  indexSub: 'created' | 'collected'
  friendsSub: 'friends' | 'rev_friends'
  wikiSub: string
} {
  const clean = parsedUrl.pathname.replace(/\/+$/, '') || '/'

  const listMatch = clean.match(
    /^\/(anime|book|music|game|real)\/list\/([^/?#]+)(?:\/(wish|collect|do|on_hold|dropped))?$/,
  )
  if (listMatch) {
    return {
      uid: decodeURIComponent(listMatch[2]),
      tab: 'collections',
      listChannel: listMatch[1] as Exclude<SubjectCategory, 'all'>,
      listStatus: (listMatch[3] as CollectionStatusSlug) || 'overview',
      monoSub: 'overview',
      blogTag: '',
      indexSub: 'created',
      friendsSub: 'friends',
      wikiSub: 'subject',
    }
  }

  const userMatch = clean.match(/^\/user\/([^/?#]+)(?:\/(.*))?$/)
  const uid = userMatch ? decodeURIComponent(userMatch[1]) : ''
  const rest = userMatch?.[2] || ''

  let tab: UserTabId = 'overview'
  let monoSub: 'overview' | 'character' | 'person' = 'overview'
  let blogTag = ''
  let indexSub: 'created' | 'collected' = 'created'
  let friendsSub: 'friends' | 'rev_friends' = 'friends'
  let wikiSub = 'subject'

  if (rest === 'timeline') {
    tab = 'timeline'
  }
  else if (rest === 'mono' || rest.startsWith('mono/')) {
    tab = 'mono'
    if (rest === 'mono/character')
      monoSub = 'character'
    else if (rest === 'mono/person')
      monoSub = 'person'
  }
  else if (rest === 'blog' || rest.startsWith('blog/')) {
    tab = 'blog'
    const tagMatch = rest.match(/^blog\/tag\/([^/?#]+)/)
    if (tagMatch)
      blogTag = decodeURIComponent(tagMatch[1])
  }
  else if (rest === 'index' || rest === 'index/collect') {
    tab = 'index'
    if (rest === 'index/collect')
      indexSub = 'collected'
  }
  else if (rest === 'groups') {
    tab = 'groups'
  }
  else if (rest === 'friends' || rest === 'rev_friends') {
    tab = 'friends'
    if (rest === 'rev_friends')
      friendsSub = 'rev_friends'
  }
  else if (rest === 'wiki' || rest.startsWith('wiki/')) {
    tab = 'wiki'
    wikiSub = rest === 'wiki' ? 'subject' : rest.slice('wiki/'.length)
  }

  return {
    uid,
    tab,
    listChannel: 'anime',
    listStatus: 'collect',
    monoSub,
    blogTag,
    indexSub,
    friendsSub,
    wikiSub,
  }
}

function parseBioText(bioEl: Element | null): string {
  if (!bioEl)
    return ''
  const clone = bioEl.cloneNode(true) as HTMLElement
  clone.querySelectorAll('br').forEach((br) => {
    br.replaceWith('\n')
  })
  return (clone.textContent || '')
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseProfileBanner(
  doc: Document,
  fallbackUid: string,
  viewerId: string,
  baseUrl: URL,
): UserProfileBanner {
  const hp = doc.querySelector('#headerProfile')
  const avatarSpan = hp?.querySelector<HTMLElement>('.headerAvatar .avatarNeue, .avatarNeue')
  const avatarImg = hp?.querySelector<HTMLImageElement>('.headerAvatar img')
  const rawAvatar = extractBgImageUrl(avatarSpan?.getAttribute('style')) || avatarImg?.getAttribute('src') || ''
  const avatar = upgradeAvatarUrl(rawAvatar)

  const nameAnchor = hp?.querySelector<HTMLAnchorElement>('.name a[href^="/user/"], .inner a[href^="/user/"]')
  const uidSmall = cleanSpaces(hp?.querySelector('.name small.grey')?.textContent).replace(/^@/, '')
  const hrefUid = (nameAnchor?.getAttribute('href') || '').match(/\/user\/([^/?#]+)/)?.[1] || ''
  const id = uidSmall || (hrefUid ? decodeURIComponent(hrefUid) : '') || fallbackUid
  const name = cleanSpaces(nameAnchor?.textContent) || id || '用户'

  const settingsBtn = hp?.querySelector('.actions a[href="/settings"]')
  const isSelf = Boolean(settingsBtn) || Boolean(viewerId && id && viewerId === id)

  const connectA = hp?.querySelector<HTMLAnchorElement>('#connectFrd, .actions a[href*="/connect/"]')
  const disconnectA = hp?.querySelector<HTMLAnchorElement>('#disconnectFrd, .actions a[href*="/disconnect/"]')
  const pmA = hp?.querySelector<HTMLAnchorElement>('.actions a[href^="/pm/compose/"]')
  const friendFlagText = cleanSpaces(hp?.querySelector('#friend_flag')?.textContent)

  const connectHref = resolveLocalHref(connectA?.getAttribute('href'), baseUrl)
  const disconnectHref = resolveLocalHref(disconnectA?.getAttribute('href'), baseUrl)
  const pmHref = resolveLocalHref(pmA?.getAttribute('href'), baseUrl)
  const isFriend = Boolean(disconnectHref) || Boolean(friendFlagText)

  // 电波同步率（登录态访问他人主页时存在）
  let syncPercent: number | null = null
  let syncCommonCount: number | null = null
  const syncEl = doc.querySelector('.userSynchronize')
  if (syncEl) {
    const pctRaw = cleanSpaces(syncEl.querySelector('.percent_text')?.textContent).replace('%', '')
    const pctVal = Number.parseFloat(pctRaw)
    if (!Number.isNaN(pctVal))
      syncPercent = pctVal
    const hotText = cleanSpaces(syncEl.querySelector('small.hot')?.textContent)
    const commonMatch = hotText.match(/(\d+)\s*个共同喜好/)
    if (commonMatch)
      syncCommonCount = Number.parseInt(commonMatch[1], 10)
  }

  // 个人签名与外站服务铭牌（仅在时光机概览 `/user/:uid` 存在）
  const bioEl = doc.querySelector('#user_home .bio, .user_box .bio')
  const bio = parseBioText(bioEl)
  const bioHtml = sanitizeRichHtml(bioEl)
  let joinDate = ''
  const networkServices: UserNetworkBadge[] = []

  doc.querySelectorAll('#user_home ul.network_service > li, .user_box ul.network_service > li').forEach((li) => {
    const srvEl = li.querySelector<HTMLElement>('.service')
    const tipEl = li.querySelector<HTMLElement>('.tip')
    const service = cleanSpaces(srvEl?.textContent)
    const value = cleanSpaces(tipEl?.textContent)
    if (!service || !value)
      return

    const styleAttr = srvEl?.getAttribute('style') || ''
    const colorMatch = styleAttr.match(/background-color:\s*([^;]+)/i)
    const color = colorMatch ? colorMatch[1].trim() : ''
    const linkEl = tipEl?.querySelector<HTMLAnchorElement>('a[href]')
    const href = normalizeUrl(linkEl?.getAttribute('href'))

    if (service.toLowerCase() === 'bangumi' && value.includes('加入')) {
      joinDate = value.replace(/\s*加入$/, '').trim()
      return
    }

    networkServices.push({
      service,
      color,
      value,
      href,
    })
  })

  return {
    id,
    name,
    avatar,
    joinDate,
    bio,
    bioHtml,
    networkServices,
    isSelf,
    isFriend,
    syncPercent,
    syncCommonCount,
    connectHref,
    disconnectHref,
    pmHref,
  }
}

function buildNavTabs(
  doc: Document,
  uid: string,
  activeTab: UserTabId,
  activeCollectionChannel: Exclude<SubjectCategory, 'all'>,
): UserNavTab[] {
  const encUid = encodeURIComponent(uid)
  const hasDoujin = Boolean(doc.querySelector('#headerProfile .navTabs a[href$="/doujin"]'))

  const tabs: UserNavTab[] = [
    { id: 'overview', label: '时光机', href: `/user/${encUid}`, active: activeTab === 'overview' },
    { id: 'collections', label: '收藏', href: `/${activeCollectionChannel}/list/${encUid}/collect`, active: activeTab === 'collections' },
    { id: 'timeline', label: '时间胶囊', href: `/user/${encUid}/timeline`, active: activeTab === 'timeline' },
    { id: 'mono', label: '人物', href: `/user/${encUid}/mono`, active: activeTab === 'mono' },
    { id: 'blog', label: '日志', href: `/user/${encUid}/blog`, active: activeTab === 'blog' },
    { id: 'index', label: '目录', href: `/user/${encUid}/index`, active: activeTab === 'index' },
    { id: 'groups', label: '小组', href: `/user/${encUid}/groups`, active: activeTab === 'groups' },
    { id: 'friends', label: '好友', href: `/user/${encUid}/friends`, active: activeTab === 'friends' },
    { id: 'wiki', label: '维基', href: `/user/${encUid}/wiki`, active: activeTab === 'wiki' },
  ]

  if (hasDoujin) {
    tabs.push({
      id: 'doujin',
      label: '天窗',
      href: `https://doujin.bgm.tv/user/${encUid}`,
      active: false,
      external: true,
    })
  }

  return tabs
}

function parseNavSubTabs(doc: Document, baseUrl: URL): BrowserNavOption[] {
  const list: BrowserNavOption[] = []
  doc.querySelectorAll<HTMLAnchorElement>('#headerProfile ul.navSubTabs > li > a').forEach((a) => {
    const label = cleanSpaces(a.textContent)
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    if (!label || !href)
      return
    list.push({
      label,
      href,
      active: a.classList.contains('focus'),
    })
  })
  return list
}

function parseUserStats(doc: Document): Partial<Record<SubjectCategory, UserStatsSummary>> {
  const map: Partial<Record<SubjectCategory, UserStatsSummary>> = {}

  for (const def of STATS_BLOCK_MAP) {
    const block = doc.getElementById(def.domId)
    if (!block)
      continue

    let total = 0
    let completed = 0
    let completionRate = '0%'
    let meanScore = '-'
    let stdDev = '-'
    let ratedCount = 0

    block.querySelectorAll('.gridStats .item').forEach((item) => {
      const numText = cleanSpaces(item.querySelector('.num')?.textContent)
      const desc = cleanSpaces(item.querySelector('.desc')?.textContent)
      if (desc === '收藏')
        total = Number.parseInt(numText, 10) || 0
      else if (desc === '完成')
        completed = Number.parseInt(numText, 10) || 0
      else if (desc === '完成率')
        completionRate = numText || '0%'
      else if (desc === '平均分')
        meanScore = numText || '-'
      else if (desc === '标准差')
        stdDev = numText || '-'
      else if (desc === '评分数')
        ratedCount = Number.parseInt(numText, 10) || 0
    })

    const rawBuckets: Array<{ score: number, count: number }> = []
    block.querySelectorAll('ul.horizontalChart > li').forEach((li) => {
      const score = Number.parseInt(cleanSpaces(li.querySelector('.label')?.textContent), 10)
      if (!score || score < 1 || score > 10)
        return
      const countSource = cleanSpaces(li.querySelector('.count')?.textContent)
        || li.querySelector('a.textTip')?.getAttribute('title')
        || ''
      const m = countSource.match(/\((\d+)\)/)
      const count = m ? Number.parseInt(m[1], 10) : 0
      rawBuckets.push({ score, count })
    })

    const maxCount = Math.max(1, ...rawBuckets.map(b => b.count))
    const buckets: ScoreBucket[] = rawBuckets.map(b => ({
      score: b.score,
      count: b.count,
      percent: b.count > 0 ? Math.max(2, Math.round((b.count / maxCount) * 1000) / 10) : 0,
    }))

    map[def.channel] = {
      channel: def.channel,
      label: def.label,
      total,
      completed,
      completionRate,
      meanScore,
      stdDev,
      ratedCount,
      buckets,
    }
  }

  return map
}

function parseCoverShowcaseList(ul: Element | null): UserShowcaseSubject[] {
  if (!ul)
    return []
  const items: UserShowcaseSubject[] = []
  ul.querySelectorAll(':scope > li.item, :scope > li').forEach((li) => {
    const coverA = li.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
    if (!coverA)
      return
    const id = parseSubjectIdFromHref(coverA.getAttribute('href'))
    if (!id)
      return

    const img = li.querySelector<HTMLImageElement>('img')
    const cover = upgradeCoverUrl(img?.getAttribute('src'))
    const nameText = cleanSpaces(li.querySelector('.name')?.textContent || coverA.textContent)
    const tipTitle = cleanSpaces(coverA.getAttribute('title'))

    // Bangumi 原站 `title` 形如 `攻殻機動隊 S.A.C. 2nd GIG/ 攻壳机动队 S.A.C. 2nd GIG`
    let title = nameText
    let subtitle = ''
    if (tipTitle.includes('/ ')) {
      const parts = tipTitle.split('/ ').map(p => p.trim()).filter(Boolean)
      if (parts.length >= 2) {
        title = parts[parts.length - 1]
        subtitle = parts[0] !== title ? parts[0] : ''
      }
    }

    items.push({
      id,
      title: title || `#${id}`,
      subtitle,
      cover,
    })
  })
  return items
}

function parseBlogEntries(container: ParentNode | null, baseUrl: URL): UserBlogEntry[] {
  if (!container)
    return []
  const blogs: UserBlogEntry[] = []
  container.querySelectorAll('#entry_list > .item, .entry-list > .item').forEach((div, idx) => {
    const titleA = div.querySelector<HTMLAnchorElement>('.entry h2.title a, h2.title a')
    const title = cleanSpaces(titleA?.textContent)
    const url = resolveLocalHref(titleA?.getAttribute('href'), baseUrl)
    if (!title || !url)
      return

    const idMatch = url.match(/\/blog\/(\d+)/)
    const id = idMatch ? idMatch[1] : `blog_${idx}`
    const img = div.querySelector<HTMLImageElement>('.cover img, img.avatarCover')
    const cover = normalizeUrl(img?.getAttribute('src'))
    const excerpt = cleanSpaces(div.querySelector('.entry .content, .content')?.textContent)
      .replace(/\s*\.\.\.$/, '…')

    const timeBlock = cleanSpaces(div.querySelector('.tools .time, .time')?.textContent)
    const replyA = div.querySelector<HTMLAnchorElement>('.tools .time a, .time a')
    const replies = cleanSpaces(replyA?.textContent)
    const time = cleanSpaces(timeBlock.replace(replies, '').replace(/·\s*$/, ''))

    const tags: Array<{ name: string, href: string }> = []
    div.querySelectorAll<HTMLAnchorElement>('.tools .tags a, .tags a').forEach((ta) => {
      const name = cleanSpaces(ta.textContent)
      const href = resolveLocalHref(ta.getAttribute('href'), baseUrl)
      if (name && href)
        tags.push({ name, href })
    })

    blogs.push({
      id,
      title,
      url,
      cover,
      excerpt,
      time,
      replies,
      tags,
    })
  })
  return blogs
}

function parseOverviewData(doc: Document, uid: string, baseUrl: URL): UserPageData['overview'] {
  const categories: UserOverviewCategoryBlock[] = []
  const channelOrder: Array<Exclude<SubjectCategory, 'all'>> = ['anime', 'book', 'game', 'music', 'real']

  for (const ch of channelOrder) {
    const sec = doc.getElementById(ch)
    if (!sec)
      continue

    const counts: UserOverviewCategoryBlock['counts'] = []
    sec.querySelectorAll<HTMLAnchorElement>('.horizontalOptions li a[href*="/list/"]').forEach((a) => {
      const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
      const stMatch = href.match(/\/(wish|collect|do|on_hold|dropped)(?:$|\?)/)
      if (!stMatch)
        return
      const status = stMatch[1] as Exclude<CollectionStatusSlug, 'overview'>
      const label = cleanSpaces(a.querySelector('.type')?.textContent) || cleanSpaces(a.textContent)
      const count = Number.parseInt(cleanSpaces(a.querySelector('.num')?.textContent), 10) || 0
      counts.push({ status, label, count, href })
    })

    const groups: UserOverviewCategoryBlock['groups'] = []
    // 常规图片橱窗 (.listContainer)
    sec.querySelectorAll('.listContainer').forEach((lc) => {
      const label = cleanSpaces(lc.querySelector('.tip_j')?.textContent) || '最近'
      const items = parseCoverShowcaseList(lc.querySelector('ul.coverList'))
      if (items.length > 0) {
        groups.push({ label, items })
      }
    })

    // 侧边栏纯文字收藏（如 `#music ul.collect`）
    if (groups.length === 0) {
      const collectUl = sec.querySelector('ul.collect')
      if (collectUl) {
        let curLabel = '收藏'
        let curItems: UserShowcaseSubject[] = []
        const flush = () => {
          if (curItems.length > 0) {
            groups.push({ label: curLabel, items: curItems })
            curItems = []
          }
        }
        Array.from(collectUl.children).forEach((li) => {
          if (li.classList.contains('cat')) {
            flush()
            curLabel = cleanSpaces(li.textContent) || '收藏'
            return
          }
          const a = li.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
          const sid = parseSubjectIdFromHref(a?.getAttribute('href'))
          const title = cleanSpaces(a?.textContent)
          if (sid && title) {
            curItems.push({ id: sid, title, subtitle: '', cover: '' })
          }
        })
        flush()
      }
    }

    if (counts.length > 0 || groups.length > 0) {
      categories.push({
        channel: ch,
        label: CHANNEL_LABELS[ch],
        href: `/${ch}/list/${encodeURIComponent(uid)}/collect`,
        counts,
        groups,
      })
    }
  }

  // 时间胶囊侧边速览
  const capsule: UserCapsuleItem[] = []
  doc.querySelectorAll('#pinnedLayout ul.timeline > li').forEach((li, idx) => {
    const time = cleanSpaces(li.querySelector('small.time')?.textContent)
    const link = li.querySelector<HTMLAnchorElement>('a.l')
    if (link) {
      let action = ''
      for (const node of Array.from(li.childNodes)) {
        if (node.nodeType === 3) {
          const t = cleanSpaces(node.textContent)
          if (t) {
            action = t
            break
          }
        }
      }
      const targetText = cleanSpaces(link.getAttribute('data-subject-name-cn') || link.textContent)
      const targetUrl = resolveLocalHref(link.getAttribute('href'), baseUrl)
      capsule.push({
        id: `cap_${idx}`,
        action: action || '动态',
        targetText,
        targetUrl,
        plainText: '',
        time,
      })
    }
    else {
      const clone = li.cloneNode(true) as HTMLElement
      clone.querySelectorAll('small.time').forEach(el => el.remove())
      const plainText = cleanSpaces(clone.textContent)
      if (plainText) {
        capsule.push({
          id: `cap_${idx}`,
          action: '说',
          targetText: '',
          targetUrl: '',
          plainText,
          time,
        })
      }
    }
  })

  // 日志预览
  const blogs = parseBlogEntries(doc.querySelector('#blog') || doc.querySelector('#user_home'), baseUrl)

  // 目录预览
  const indices: UserIndexEntry[] = []
  doc.querySelectorAll<HTMLAnchorElement>('#index ul.collect > li.item a[href^="/index/"]').forEach((a, idx) => {
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    const idMatch = href.match(/\/index\/(\d+)/)
    const title = cleanSpaces(a.textContent)
    if (title && href) {
      indices.push({
        id: idMatch ? idMatch[1] : `idx_${idx}`,
        title,
        url: href,
        desc: '',
        createdAt: '',
        updatedAt: '',
        stats: [],
      })
    }
  })

  // 收藏人物预览
  const mono: UserMonoCard[] = []
  doc.querySelectorAll('#mono dl.side_port').forEach((dl, idx) => {
    const a = dl.querySelector<HTMLAnchorElement>('dd a, dt a')
    const href = resolveLocalHref(a?.getAttribute('href'), baseUrl)
    const img = dl.querySelector<HTMLImageElement>('img')
    const span = dl.querySelector<HTMLElement>('.avatarNeue')
    const avatar = upgradeAvatarUrl(img?.getAttribute('src') || extractBgImageUrl(span?.getAttribute('style')))
    const name = cleanSpaces(dl.querySelector('dd a')?.textContent || a?.getAttribute('title'))
    if (!href || !name)
      return
    const kind: 'character' | 'person' = href.startsWith('/person/') ? 'person' : 'character'
    const idMatch = href.match(/\/(?:character|person)\/(\d+)/)
    mono.push({
      id: idMatch ? idMatch[1] : `mono_${idx}`,
      kind,
      name,
      subtitle: kind === 'person' ? '现实人物' : '虚构角色',
      avatar,
      url: href,
    })
  })

  // 好友预览
  const friends: UserFriendCard[] = []
  doc.querySelectorAll('#friend dl.side_port').forEach((dl, idx) => {
    const nameA = dl.querySelector<HTMLAnchorElement>('dd a[href^="/user/"]')
    const href = resolveLocalHref(nameA?.getAttribute('href'), baseUrl)
    const name = cleanSpaces(nameA?.textContent)
    const span = dl.querySelector<HTMLElement>('.avatarNeue')
    const img = dl.querySelector<HTMLImageElement>('img')
    const avatar = upgradeAvatarUrl(extractBgImageUrl(span?.getAttribute('style')) || img?.getAttribute('src'))
    const uMatch = href.match(/\/user\/([^/?#]+)/)
    if (href && name) {
      friends.push({
        id: uMatch ? decodeURIComponent(uMatch[1]) : `fr_${idx}`,
        name,
        avatar,
        url: href,
      })
    }
  })

  // 参加的小组预览
  const groups: UserGroupCard[] = []
  const groupCountText = cleanSpaces(doc.querySelector('#group h2 a[href$="/groups"]')?.textContent)
  const totalGroupsCount = Number.parseInt(groupCountText.replace(/\D+/g, ''), 10) || 0

  doc.querySelectorAll('#group ul.groupsLine > li').forEach((li, idx) => {
    const nameA = li.querySelector<HTMLAnchorElement>('.ll a.l, a.l[href^="/group/"]')
    const href = resolveLocalHref(nameA?.getAttribute('href'), baseUrl)
    const name = cleanSpaces(nameA?.textContent)
    const img = li.querySelector<HTMLImageElement>('img')
    const icon = upgradeAvatarUrl(img?.getAttribute('src'))
    const members = cleanSpaces(li.querySelector('small.feed')?.textContent)
    const gMatch = href.match(/\/group\/([^/?#]+)/)
    if (href && name) {
      groups.push({
        id: gMatch ? decodeURIComponent(gMatch[1]) : `grp_${idx}`,
        name,
        icon,
        members,
        url: href,
      })
    }
  })

  return {
    categories,
    capsule,
    blogs,
    indices,
    mono,
    friends,
    groups,
    totalGroupsCount: totalGroupsCount || groups.length,
  }
}

function parseCollectionData(
  doc: Document,
  channel: Exclude<SubjectCategory, 'all'>,
  status: CollectionStatusSlug,
  isSelf: boolean,
  baseUrl: URL,
): UserPageData['collection'] {
  const activeTag = baseUrl.searchParams.get('tag') || ''
  const activeOrder = baseUrl.searchParams.get('orderby') || ''

  // 频道收藏「概览」子页（如 `/anime/list/sai`）
  const overviewGroups: UserPageData['collection']['overviewGroups'] = []
  if (status === 'overview') {
    doc.querySelectorAll('#columnA > div').forEach((sec) => {
      const headA = sec.querySelector<HTMLAnchorElement>('.horizontalOptions h2 a')
      const ul = sec.querySelector('ul.coverList')
      if (!headA || !ul)
        return
      const rawHead = cleanSpaces(headA.textContent)
      const countMatch = rawHead.match(/\((\d+)\)/)
      const count = countMatch ? Number.parseInt(countMatch[1], 10) : 0
      const label = rawHead.replace(/\(\d+\)/, '').trim()
      const href = resolveLocalHref(headA.getAttribute('href'), baseUrl)
      const items = parseCoverShowcaseList(ul)
      if (items.length > 0) {
        overviewGroups.push({ label, count, href, items })
      }
    })
  }

  // 排序项
  const sortOptions: BrowserNavOption[] = []
  doc.querySelectorAll<HTMLAnchorElement>('#browserTools .filters a').forEach((a) => {
    const label = cleanSpaces(a.textContent)
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    if (!label || !href)
      return
    let linkOrder = ''
    try {
      linkOrder = new URL(href, 'https://bgm.tv').searchParams.get('orderby') || ''
    }
    catch {
      // ignore
    }
    sortOptions.push({
      label,
      href,
      active: linkOrder === activeOrder,
    })
  })

  // 收藏条目列表
  const items: UserCollectionItem[] = []
  doc.querySelectorAll('#browserItemList > li.item').forEach((li) => {
    const titleA = li.querySelector<HTMLAnchorElement>('h3 a.l, h3 a')
      || li.querySelector<HTMLAnchorElement>('.inner a[href^="/subject/"]')
    const coverA = li.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
    const id = li.id.replace(/^item_/, '') || parseSubjectIdFromHref(titleA?.getAttribute('href') || coverA?.getAttribute('href'))
    if (!id)
      return

    const title = cleanSpaces(titleA?.textContent) || `#${id}`
    const subtitle = cleanSpaces(li.querySelector('h3 small.grey')?.textContent)
    const img = li.querySelector<HTMLImageElement>('img.cover, a.subjectCover img')
    const cover = upgradeCoverUrl(img?.getAttribute('src'))
    const info = cleanSpaces(li.querySelector('p.info.tip, .info.tip')?.textContent)
    const infoParts = info.split('/').map(p => p.trim()).filter(Boolean)

    let myStars = 0
    const starEl = li.querySelector('.collectInfo .starlight')
    if (starEl) {
      const m = starEl.className.match(/stars(\d+)/)
      if (m)
        myStars = Number.parseInt(m[1], 10) || 0
    }

    const collectedAt = cleanSpaces(li.querySelector('.collectInfo .tip_j')?.textContent)
    const rawTagTip = cleanSpaces(li.querySelector('.collectInfo span.tip')?.textContent)
      .replace(/^标签[:：]\s*/, '')
    const tags = rawTagTip ? rawTagTip.split(/\s+/).filter(Boolean) : []

    const comment = cleanSpaces(li.querySelector('#comment_box .text, .comment-box .text')?.textContent)
    const canEdit = isSelf || Boolean(li.querySelector('.collectModify a[href^="/update/"]'))

    items.push({
      id,
      title,
      subtitle,
      cover,
      info,
      infoParts,
      myStars,
      collectedAt,
      tags,
      comment,
      canEdit,
    })
  })

  // 右侧个人标签筛选列表 (`#userTagList li > a` 内含 `<small>332</small>漫改`)
  const tags: UserTagFilterItem[] = []
  doc.querySelectorAll<HTMLAnchorElement>('#userTagList > li > a').forEach((a) => {
    const smallEl = a.querySelector('small')
    const count = Number.parseInt(cleanSpaces(smallEl?.textContent), 10) || 0
    const clone = a.cloneNode(true) as HTMLElement
    clone.querySelectorAll('small').forEach(el => el.remove())
    const name = cleanSpaces(clone.textContent)
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    if (!name || !href)
      return
    tags.push({
      name,
      count,
      href,
      active: activeTag === name || a.classList.contains('focus'),
    })
  })

  return {
    channel,
    status,
    activeTag,
    sortOptions,
    items,
    overviewGroups,
    tags,
  }
}

function buildFallbackCollectionSubTabs(
  uid: string,
  channel: Exclude<SubjectCategory, 'all'>,
  activeStatus: CollectionStatusSlug,
): BrowserNavOption[] {
  const verb = getActionVerb(channel)
  const enc = encodeURIComponent(uid)
  const defs: Array<{ slug: CollectionStatusSlug, label: string, path: string }> = [
    { slug: 'overview', label: '概览', path: `/${channel}/list/${enc}` },
    { slug: 'do', label: `在${verb}`, path: `/${channel}/list/${enc}/do` },
    { slug: 'collect', label: `${verb}过`, path: `/${channel}/list/${enc}/collect` },
    { slug: 'wish', label: `想${verb}`, path: `/${channel}/list/${enc}/wish` },
    { slug: 'on_hold', label: '搁置', path: `/${channel}/list/${enc}/on_hold` },
    { slug: 'dropped', label: '抛弃', path: `/${channel}/list/${enc}/dropped` },
  ]
  return defs.map(d => ({
    label: d.label,
    href: d.path,
    active: d.slug === activeStatus,
  }))
}

function parseTimelineSubpage(
  doc: Document,
  owner: UserProfileBanner,
  viewerGh: string,
  viewerId: string,
  baseUrl: URL,
): UserPageData['timeline'] {
  const activeFilter = baseUrl.searchParams.get('type') || 'all'
  const filterOptions: BrowserNavOption[] = []

  doc.querySelectorAll<HTMLAnchorElement>('#timelineTabs a[href*="/timeline"]').forEach((a) => {
    const label = cleanSpaces(a.textContent)
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    if (!label || !href)
      return
    let fType = 'all'
    try {
      fType = new URL(href, 'https://bgm.tv').searchParams.get('type') || 'all'
    }
    catch {
      // ignore
    }
    filterOptions.push({
      label,
      href,
      active: fType === activeFilter || a.classList.contains('focus'),
    })
  })

  const sayForm = doc.querySelector<HTMLFormElement>('#SayFrom, form[action*="/update/user/say"]')
  const formhashInput = sayForm?.querySelector<HTMLInputElement>('input[name="formhash"]')
  const sayFormhash = formhashInput?.value || (owner.isSelf ? viewerGh : '')

  const parsedTml = parseUserTimelinePage(
    doc,
    {
      id: owner.id,
      name: owner.name,
      avatar: owner.avatar,
    },
    {
      gh: sayFormhash || viewerGh,
      viewerId,
      isSelf: owner.isSelf,
    },
  )

  const rssAnchor = doc.querySelector<HTMLAnchorElement>('#columnTimelineB a[href*="/feed/user/"], a[href*="/feed/user/"][href*="/timeline"]')
  const rssUrl = resolveLocalHref(rssAnchor?.getAttribute('href'), baseUrl)
    || (owner.id ? `/feed/user/${encodeURIComponent(owner.id)}/timeline` : '')

  return {
    activeFilter,
    filterOptions,
    canPostSay: Boolean(sayForm) || Boolean(owner.isSelf && sayFormhash),
    sayFormhash,
    rssUrl,
    items: parsedTml.items,
  }
}

function parseMonoUl(ul: Element | null, fallbackKind: 'character' | 'person', baseUrl: URL): UserMonoCard[] {
  if (!ul)
    return []
  const list: UserMonoCard[] = []
  ul.querySelectorAll(':scope > li').forEach((li, idx) => {
    const a = li.querySelector<HTMLAnchorElement>('a.title, a[href^="/character/"], a[href^="/person/"]')
    const href = resolveLocalHref(a?.getAttribute('href'), baseUrl)
    if (!href)
      return
    const kind: 'character' | 'person' = href.startsWith('/person/')
      ? 'person'
      : href.startsWith('/character/')
        ? 'character'
        : fallbackKind
    const img = li.querySelector<HTMLImageElement>('img')
    const avatar = upgradeAvatarUrl(img?.getAttribute('src'))
    const titleEl = li.querySelector('a.title')
    const name = cleanSpaces(titleEl?.textContent || a?.getAttribute('title') || a?.textContent)
    const subtitle = cleanSpaces(li.querySelector('p.info, .tip')?.textContent)
    const idMatch = href.match(/\/(?:character|person)\/(\d+)/)
    if (name) {
      list.push({
        id: idMatch ? idMatch[1] : `m_${idx}`,
        kind,
        name,
        subtitle,
        avatar,
        url: href,
      })
    }
  })
  return list
}

function parseMonoSubpage(
  doc: Document,
  subKind: 'overview' | 'character' | 'person',
  baseUrl: URL,
): UserPageData['mono'] {
  if (subKind === 'overview') {
    let characters: UserMonoCard[] = []
    let persons: UserMonoCard[] = []
    doc.querySelectorAll('#columnA .section').forEach((sec) => {
      const heading = cleanSpaces(sec.querySelector('h2.title, h2')?.textContent)
      const ul = sec.querySelector('ul.coverList')
      if (heading.includes('现实') || sec.querySelector('a[href$="/mono/person"]')) {
        persons = parseMonoUl(ul, 'person', baseUrl)
      }
      else {
        characters = parseMonoUl(ul, 'character', baseUrl)
      }
    })
    return { subKind, characters, persons, items: [] }
  }

  const ul = doc.querySelector('#columnA ul.coverList, ul.coverList')
  const items = parseMonoUl(ul, subKind, baseUrl)
  return { subKind, characters: [], persons: [], items }
}

function parseBlogSubpage(doc: Document, activeTag: string, baseUrl: URL): UserPageData['blog'] {
  const items = parseBlogEntries(doc, baseUrl)
  const tags: Array<{ name: string, href: string, active: boolean }> = []

  doc.querySelectorAll<HTMLAnchorElement>('.entry-tags a[href*="/blog/tag/"]').forEach((a) => {
    const name = cleanSpaces(a.textContent)
    const href = resolveLocalHref(a.getAttribute('href'), baseUrl)
    if (name && href) {
      tags.push({
        name,
        href,
        active: activeTag === name,
      })
    }
  })

  return { activeTag, items, tags }
}

function parseIndexSubpage(
  doc: Document,
  subKind: 'created' | 'collected',
  baseUrl: URL,
): UserPageData['index'] {
  const items: UserIndexEntry[] = []

  doc.querySelectorAll('.index-list li.index-item, #timeline li.tml_item').forEach((li, idx) => {
    const linkA = li.querySelector<HTMLAnchorElement>('a[href^="/index/"]')
    const href = resolveLocalHref(linkA?.getAttribute('href'), baseUrl)
    const title = cleanSpaces(li.querySelector('h3')?.textContent || linkA?.textContent)
    if (!href || !title)
      return

    const idMatch = href.match(/\/index\/(\d+)/)
    const desc = cleanSpaces(li.querySelector('.desc')?.textContent)
    const timeSpans = Array.from(li.querySelectorAll('.time .tip_j')).map(el => cleanSpaces(el.textContent))
    const createdAt = timeSpans[0] || ''
    const updatedAt = timeSpans[1] || ''

    const stats: Array<{ label: string, count: number }> = []
    li.querySelectorAll('.stats .ico_subject_type').forEach((badge) => {
      const count = Number.parseInt(cleanSpaces(badge.querySelector('.num')?.textContent), 10) || 0
      if (!count)
        return
      const matchedKey = Object.keys(INDEX_STAT_TYPE_LABELS).find(k => badge.classList.contains(k))
      const label = matchedKey ? INDEX_STAT_TYPE_LABELS[matchedKey] : '条目'
      stats.push({ label, count })
    })

    items.push({
      id: idMatch ? idMatch[1] : `idx_${idx}`,
      title,
      url: href,
      desc,
      createdAt,
      updatedAt,
      stats,
    })
  })

  return { subKind, items }
}

function parseGroupsSubpage(doc: Document, baseUrl: URL): UserPageData['groups'] {
  const items: UserGroupCard[] = []
  doc.querySelectorAll('#memberGroupList > li.user, ul.browserMedium > li.user').forEach((li, idx) => {
    const a = li.querySelector<HTMLAnchorElement>('a[href^="/group/"]')
    const href = resolveLocalHref(a?.getAttribute('href'), baseUrl)
    if (!href || !a)
      return
    const img = a.querySelector<HTMLImageElement>('img')
    const icon = upgradeAvatarUrl(img?.getAttribute('src'))
    const clone = a.cloneNode(true) as HTMLElement
    clone.querySelectorAll('.userImage, img').forEach(el => el.remove())
    const name = cleanSpaces(clone.textContent)
    const members = cleanSpaces(li.querySelector('small.feed')?.textContent)
    const gMatch = href.match(/\/group\/([^/?#]+)/)
    if (name) {
      items.push({
        id: gMatch ? decodeURIComponent(gMatch[1]) : `grp_${idx}`,
        name,
        icon,
        members,
        url: href,
      })
    }
  })
  return { items }
}

function parseFriendsSubpage(
  doc: Document,
  subKind: 'friends' | 'rev_friends',
  baseUrl: URL,
): UserPageData['friends'] {
  const items: UserFriendCard[] = []
  doc.querySelectorAll('#memberUserList > li.user, ul.usersMedium > li.user').forEach((li, idx) => {
    const a = li.querySelector<HTMLAnchorElement>('a[href^="/user/"]')
    const href = resolveLocalHref(a?.getAttribute('href'), baseUrl)
    if (!href || !a)
      return
    const span = a.querySelector<HTMLElement>('.avatarNeue')
    const img = a.querySelector<HTMLImageElement>('img')
    const avatar = upgradeAvatarUrl(extractBgImageUrl(span?.getAttribute('style')) || img?.getAttribute('src'))
    const clone = a.cloneNode(true) as HTMLElement
    clone.querySelectorAll('.userImage, .avatarNeue, img').forEach(el => el.remove())
    const name = cleanSpaces(clone.textContent)
    const uMatch = href.match(/\/user\/([^/?#]+)/)
    if (name) {
      items.push({
        id: uMatch ? decodeURIComponent(uMatch[1]) : `u_${idx}`,
        name,
        avatar,
        url: href,
      })
    }
  })
  return { subKind, items }
}

function parseWikiSubpage(doc: Document, subKind: string, baseUrl: URL): UserPageData['wiki'] {
  const items: UserWikiRecord[] = []
  doc.querySelectorAll('#columnA ul.line_list > li, .line_detail ul.line_list > li').forEach((li, idx) => {
    const time = cleanSpaces(li.querySelector('cite small')?.textContent)
    const a = li.querySelector<HTMLAnchorElement>('h6 a')
    const targetTitle = cleanSpaces(a?.textContent)
    const targetUrl = resolveLocalHref(a?.getAttribute('href'), baseUrl)
    if (!targetTitle)
      return
    const tipEl = li.querySelector<HTMLElement>('h6 .tip_j')
    const comment = cleanSpaces(tipEl?.textContent).replace(/^\(|\)$/g, '')
    const isAlarm = Boolean(tipEl?.classList.contains('alarm'))
    items.push({
      id: `wk_${idx}`,
      targetTitle,
      targetUrl,
      comment,
      isAlarm,
      time,
    })
  })
  return { subKind, items }
}

export function parseUserPage(doc: Document, currentUrl: string): UserPageData {
  const baseUrl = new URL(currentUrl || '/user/sai', 'https://bgm.tv')
  const routeMeta = extractUidFromUrl(baseUrl)
  const viewer = parseUserProfile(doc)
  const owner = parseProfileBanner(doc, routeMeta.uid, viewer.id, baseUrl)
  const effectiveUid = owner.id || routeMeta.uid

  const navTabs = buildNavTabs(doc, effectiveUid, routeMeta.tab, routeMeta.listChannel)
  let subTabs = parseNavSubTabs(doc, baseUrl)
  const statsByChannel = parseUserStats(doc)
  const pagination = parsePagination(doc, baseUrl)

  // 为收藏页与双向好友页补齐稳健的二级切换项
  if (routeMeta.tab === 'collections' && subTabs.length === 0) {
    subTabs = buildFallbackCollectionSubTabs(effectiveUid, routeMeta.listChannel, routeMeta.listStatus)
  }
  else if (routeMeta.tab === 'friends' && subTabs.length === 0) {
    const enc = encodeURIComponent(effectiveUid)
    const pronoun = owner.isSelf ? '我' : 'TA '
    subTabs = [
      {
        label: `${pronoun}关注的好友`,
        href: `/user/${enc}/friends`,
        active: routeMeta.friendsSub === 'friends',
      },
      {
        label: `关注${pronoun.trim()}的人`,
        href: `/user/${enc}/rev_friends`,
        active: routeMeta.friendsSub === 'rev_friends',
      },
    ]
  }

  const emptyOverview: UserPageData['overview'] = {
    categories: [],
    capsule: [],
    blogs: [],
    indices: [],
    mono: [],
    friends: [],
    groups: [],
    totalGroupsCount: 0,
  }

  const emptyCollection: UserPageData['collection'] = {
    channel: routeMeta.listChannel,
    status: routeMeta.listStatus,
    activeTag: '',
    sortOptions: [],
    items: [],
    overviewGroups: [],
    tags: [],
  }

  const emptyTimeline: UserPageData['timeline'] = {
    activeFilter: 'all',
    filterOptions: [],
    canPostSay: false,
    sayFormhash: '',
    items: [],
  }

  const emptyMono: UserPageData['mono'] = {
    subKind: routeMeta.monoSub,
    characters: [],
    persons: [],
    items: [],
  }

  const emptyBlog: UserPageData['blog'] = {
    activeTag: routeMeta.blogTag,
    items: [],
    tags: [],
  }

  const emptyIndex: UserPageData['index'] = {
    subKind: routeMeta.indexSub,
    items: [],
  }

  return {
    tab: routeMeta.tab,
    url: `${baseUrl.pathname}${baseUrl.search}`,
    owner,
    navTabs,
    subTabs,
    statsByChannel,
    overview: routeMeta.tab === 'overview' ? parseOverviewData(doc, effectiveUid, baseUrl) : emptyOverview,
    collection: routeMeta.tab === 'collections'
      ? parseCollectionData(doc, routeMeta.listChannel, routeMeta.listStatus, owner.isSelf, baseUrl)
      : emptyCollection,
    timeline: routeMeta.tab === 'timeline'
      ? parseTimelineSubpage(doc, owner, viewer.gh, viewer.id, baseUrl)
      : emptyTimeline,
    mono: routeMeta.tab === 'mono' ? parseMonoSubpage(doc, routeMeta.monoSub, baseUrl) : emptyMono,
    blog: routeMeta.tab === 'blog' ? parseBlogSubpage(doc, routeMeta.blogTag, baseUrl) : emptyBlog,
    index: routeMeta.tab === 'index' ? parseIndexSubpage(doc, routeMeta.indexSub, baseUrl) : emptyIndex,
    groups: routeMeta.tab === 'groups' ? parseGroupsSubpage(doc, baseUrl) : { items: [] },
    friends: routeMeta.tab === 'friends'
      ? parseFriendsSubpage(doc, routeMeta.friendsSub, baseUrl)
      : { subKind: routeMeta.friendsSub, items: [] },
    wiki: routeMeta.tab === 'wiki' ? parseWikiSubpage(doc, routeMeta.wikiSub, baseUrl) : { subKind: routeMeta.wikiSub, items: [] },
    pagination,
    user: viewer,
  }
}
