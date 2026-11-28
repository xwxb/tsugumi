/**
 * Bangumi 排行榜 / 分类浏览 / 标签浏览 / 全站搜索 统一解析器 (`browserParser.ts`)
 *
 * 纯函数，零 UI 依赖，一次性覆盖五大同构列表场景：
 * 1. 频道排行与分类索引：`/{anime|book|music|game|real}/browser...` 与 `/{channel}/chart`
 * 2. 标签条目列表：`/{anime|book|music|game|real}/tag/:tag...`
 * 3. 频道标签云索引：`/{anime|book|music|game|real}/tag`
 * 4. 全站条目搜索：`/subject_search/:keyword?cat=...`
 * 5. 全站角色与人物搜索：`/mono_search/:keyword?cat=...`
 */

import type {
  BrowserFacetGroup,
  BrowserNavOption,
  BrowserPageData,
  BrowserPagination,
  BrowserSubjectItem,
  BrowserViewKind,
  MonoSearchItem,
  SubjectCategory,
  TagCloudEntry,
} from '~/types/bangumi'
import {
  parseSubjectIdFromHref,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

const CHANNEL_NAMES: Record<string, string> = {
  anime: '动画',
  book: '书籍',
  music: '音乐',
  game: '游戏',
  real: '三次元',
  all: '全站',
}

function resolveRelativeHref(rawHref: string | null | undefined, basePathAndQuery: string, attrParams?: string | null): string {
  if (!rawHref)
    return ''
  const trimmed = rawHref.trim()
  if (!trimmed || trimmed.startsWith('javascript:') || trimmed === '#')
    return ''

  let combined = trimmed
  if (attrParams && !combined.includes('?')) {
    combined = `${combined}${attrParams.trim()}`
  }

  try {
    const base = new URL(basePathAndQuery || '/', 'https://bgm.tv')
    const resolved = new URL(combined, base)
    return `${resolved.pathname}${resolved.search}`
  }
  catch {
    return combined
  }
}

function detectSubjectTypeFromIcon(el: Element | null, fallback: SubjectCategory): SubjectCategory {
  if (!el)
    return fallback === 'all' ? 'anime' : fallback
  const cls = el.className || ''
  if (cls.includes('subject_type_1'))
    return 'book'
  if (cls.includes('subject_type_2'))
    return 'anime'
  if (cls.includes('subject_type_3'))
    return 'music'
  if (cls.includes('subject_type_4'))
    return 'game'
  if (cls.includes('subject_type_6'))
    return 'real'
  return fallback === 'all' ? 'anime' : fallback
}

function decodeSafe(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '))
  }
  catch {
    return raw
  }
}

function detectRouteMeta(fullUrl: string): {
  kind: BrowserViewKind
  channel: SubjectCategory
  tagKeyword: string
  searchKeyword: string
  searchCat: string
} {
  let pathname = fullUrl
  let search = ''
  try {
    const u = new URL(fullUrl, 'https://bgm.tv')
    pathname = u.pathname
    search = u.search
  }
  catch {
    // ignore
  }
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(search)

  const subSearchM = cleanPath.match(/^\/subject_search(?:\/([^/]+))?/)
  if (subSearchM) {
    return {
      kind: 'search-subject',
      channel: 'all',
      tagKeyword: '',
      searchKeyword: subSearchM[1] ? decodeSafe(subSearchM[1]) : (params.get('search_text') || ''),
      searchCat: params.get('cat') || 'all',
    }
  }

  const monoSearchM = cleanPath.match(/^\/mono_search(?:\/([^/]+))?/)
  if (monoSearchM) {
    return {
      kind: 'search-mono',
      channel: 'all',
      tagKeyword: '',
      searchKeyword: monoSearchM[1] ? decodeSafe(monoSearchM[1]) : (params.get('search_text') || ''),
      searchCat: params.get('cat') || 'all',
    }
  }

  const tagM = cleanPath.match(/^\/(anime|book|music|game|real)\/tag(?:\/([^/]+))?/)
  if (tagM) {
    const channel = tagM[1] as SubjectCategory
    const tagKeyword = tagM[2] ? decodeSafe(tagM[2]) : ''
    return {
      kind: tagKeyword ? 'tag' : 'tag-index',
      channel,
      tagKeyword,
      searchKeyword: '',
      searchCat: '',
    }
  }

  const browserM = cleanPath.match(/^\/(anime|book|music|game|real)\/(?:browser|chart)/)
  const channel = (browserM?.[1] as SubjectCategory) || 'anime'
  return {
    kind: 'browser',
    channel,
    tagKeyword: '',
    searchKeyword: '',
    searchCat: '',
  }
}

function parseBrowserItems(doc: Document, defaultChannel: SubjectCategory): BrowserSubjectItem[] {
  const items: BrowserSubjectItem[] = []

  doc.querySelectorAll('#browserItemList > li.item').forEach((li) => {
    const titleA = li.querySelector<HTMLAnchorElement>('h3 > a.l')
    const coverA = li.querySelector<HTMLAnchorElement>('a.subjectCover')
    const id = parseSubjectIdFromHref(titleA?.getAttribute('href') || coverA?.getAttribute('href'))
      || (li.id || '').replace(/^item_/, '')
    if (!id)
      return

    const primaryTitle = (titleA?.textContent || '').trim()
    const subGrey = (li.querySelector('h3 > small.grey')?.textContent || '').trim()
    const titleCn = primaryTitle || subGrey || `#${id}`
    const titleJp = subGrey || ''

    const img = li.querySelector<HTMLImageElement>('a.subjectCover img.cover, img.cover')
    const cover = upgradeCoverUrl(img?.getAttribute('src'))

    const typeIcon = li.querySelector('h3 .ico_subject_type')
    const category = detectSubjectTypeFromIcon(typeIcon, defaultChannel)

    // 排名徽章
    let rank: number | null = null
    const rankEl = li.querySelector('span.rank')
    if (rankEl) {
      const rm = (rankEl.textContent || '').match(/(\d+)/)
      if (rm)
        rank = Number.parseInt(rm[1], 10)
    }

    // 制作/出版信息行
    const info = (li.querySelector('p.info.tip')?.textContent || '').replace(/\s+/g, ' ').trim()
    const infoParts = info
      ? info.split('/').map(s => s.trim()).filter(Boolean)
      : []

    // 评分与人数
    let score: number | null = null
    const fadeScore = li.querySelector('p.rateInfo .fade')?.textContent?.trim()
    if (fadeScore) {
      const n = Number.parseFloat(fadeScore)
      if (!Number.isNaN(n) && n > 0)
        score = n
    }
    let votes = 0
    const votesTxt = li.querySelector('p.rateInfo span.tip_j')?.textContent || ''
    const vm = votesTxt.match(/(\d+)/)
    if (vm)
      votes = Number.parseInt(vm[1], 10)

    // 登录用户本人收藏标记识别
    const collectBtnText = (li.querySelector('.collectBlock .collect_btn span')?.textContent || '').trim()
    const hasCollectInfo = Boolean(li.querySelector('p.collectInfo'))
    const hasModify = Boolean(li.querySelector('.collectModify'))
    const collected = hasCollectInfo || hasModify || Boolean(collectBtnText && collectBtnText !== '收藏')

    let myStars = 0
    const myStarEl = li.querySelector('p.collectInfo .starlight')
    const sm = (myStarEl?.className || '').match(/stars(\d+)/)
    if (sm)
      myStars = Number.parseInt(sm[1], 10)

    let collectTag = ''
    if (collected) {
      if (collectBtnText && collectBtnText !== '收藏' && collectBtnText !== '修改') {
        collectTag = collectBtnText
      }
      else {
        const tagSpan = (li.querySelector('p.collectInfo span.tip')?.textContent || '')
          .replace(/^标签:\s*/, '')
          .trim()
        collectTag = tagSpan ? tagSpan.split(/\s+/)[0] : '已收藏'
      }
    }

    items.push({
      id,
      titleCn,
      titleJp,
      cover,
      category,
      rank,
      info,
      infoParts,
      score,
      votes,
      collected,
      collectTag,
      myStars,
    })
  })

  return items
}

function parseMonoItems(doc: Document): MonoSearchItem[] {
  const list: MonoSearchItem[] = []
  doc.querySelectorAll('#columnSearchB > div.light_odd, #columnSearchB > div.light_even').forEach((div, idx) => {
    const titleA = div.querySelector<HTMLAnchorElement>('h2 > a.l')
    if (!titleA)
      return
    const rawHref = titleA.getAttribute('href') || ''
    const kind: 'character' | 'person' = rawHref.includes('/character/') ? 'character' : 'person'
    const idMatch = rawHref.match(/\/(?:character|person)\/(\d+)/)
    const id = idMatch ? idMatch[1] : `mono_${idx}`

    const tipCn = (titleA.querySelector('span.tip')?.textContent || '').trim()
    const fullText = (titleA.textContent || '').trim()
    const name = tipCn
      ? fullText.replace(/\/\s*.*$/, '').trim()
      : fullText
    const nameCn = tipCn || name

    const img = div.querySelector<HTMLImageElement>('a.avatar img')
    const avatar = upgradeAvatarUrl(img?.getAttribute('src'))
    const info = (div.querySelector('.prsn_info')?.textContent || '').replace(/\s+/g, ' ').trim()
    const comments = (div.querySelector('small.na')?.textContent || '').replace(/[()]/g, '').trim()

    list.push({
      id,
      kind,
      url: rawHref,
      name,
      nameCn,
      avatar,
      info,
      comments,
    })
  })
  return list
}

function parseTagCloud(doc: Document, baseUrl: string): TagCloudEntry[] {
  const cloud: TagCloudEntry[] = []
  doc.querySelectorAll('#tagList a[href*="/tag/"]').forEach((a) => {
    const name = (a.textContent || '').trim()
    const href = resolveRelativeHref(a.getAttribute('href'), baseUrl)
    if (!name || !href)
      return
    const nextSmall = a.nextElementSibling?.textContent || ''
    const cm = nextSmall.match(/(\d+)/)
    cloud.push({
      name,
      href,
      count: cm ? Number.parseInt(cm[1], 10) : 0,
    })
  })
  return cloud
}

function parseSortOptions(doc: Document, baseUrl: string): BrowserNavOption[] {
  const opts: BrowserNavOption[] = []
  doc.querySelectorAll('#browserTools .filters a, #browserTools a.chiiBtn').forEach((a) => {
    const label = (a.textContent || '').trim()
    const href = resolveRelativeHref(a.getAttribute('href'), baseUrl)
    if (!label || !href)
      return
    opts.push({
      label,
      href,
      active: a.classList.contains('focus') || a.classList.contains('active'),
    })
  })
  return opts
}

function parseFacets(doc: Document, baseUrl: string): BrowserFacetGroup[] {
  const groups: BrowserFacetGroup[] = []
  const sideInner = doc.querySelector('#columnSubjectBrowserB .sideInner')
  if (!sideInner)
    return groups

  let currentPathname = ''
  try {
    currentPathname = new URL(baseUrl, 'https://bgm.tv').pathname.replace(/\/+$/, '')
  }
  catch {
    // ignore
  }

  let currentTitle = ''
  Array.from(sideInner.children).forEach((child) => {
    if (child.tagName === 'H2') {
      currentTitle = (child.textContent || '').trim()
      return
    }
    if (child.tagName !== 'UL')
      return
    // 跳过底部「浏览全部标签」纯跳转组（我们在顶部单独提供标签直达框）
    if (currentTitle === '标签' || currentTitle === '更多')
      return

    const options: BrowserNavOption[] = []
    child.querySelectorAll<HTMLAnchorElement>(':scope > li > a').forEach((a) => {
      const label = (a.textContent || '').trim()
      const href = resolveRelativeHref(a.getAttribute('href'), baseUrl, a.getAttribute('attr-params'))
      if (!label || !href)
        return
      let optPath = ''
      try {
        optPath = new URL(href, 'https://bgm.tv').pathname.replace(/\/+$/, '')
      }
      catch {
        // ignore
      }
      const isYearActive = currentTitle === '时间'
        && optPath.includes('/airtime/')
        && currentPathname.endsWith(optPath.slice(optPath.indexOf('/airtime/')))

      options.push({
        label,
        href,
        active: a.classList.contains('focus') || a.classList.contains('selected') || isYearActive,
      })
    })

    if (options.length > 0) {
      groups.push({
        title: currentTitle || '筛选',
        options,
      })
    }
  })

  return groups
}

function parseSearchScopes(doc: Document, baseUrl: string): BrowserFacetGroup[] {
  const groups: BrowserFacetGroup[] = []
  const ul = doc.querySelector('#columnSearchA ul')
  if (!ul)
    return groups

  let curGroup: BrowserFacetGroup | null = null
  Array.from(ul.children).forEach((li) => {
    if (li.classList.contains('root')) {
      curGroup = {
        title: (li.textContent || '').trim(),
        options: [],
      }
      groups.push(curGroup)
      return
    }
    const a = li.querySelector<HTMLAnchorElement>('a')
    if (!a)
      return
    const label = (a.textContent || '').trim()
    const href = resolveRelativeHref(a.getAttribute('href'), baseUrl)
    if (!label || !href)
      return
    if (!curGroup) {
      curGroup = { title: '范围', options: [] }
      groups.push(curGroup)
    }
    curGroup.options.push({
      label,
      href,
      active: a.classList.contains('selected') || a.classList.contains('focus'),
    })
  })

  return groups.filter(g => g.options.length > 0)
}

function parsePagination(doc: Document, baseUrl: string): BrowserPagination {
  const pagerRoot = doc.querySelector('.page_inner')
  const result: BrowserPagination = {
    current: 1,
    totalText: '',
    prevHref: '',
    nextHref: '',
    pages: [],
  }
  if (!pagerRoot)
    return result

  const curText = pagerRoot.querySelector('strong.p_cur')?.textContent?.trim()
  if (curText) {
    result.current = Number.parseInt(curText, 10) || 1
  }
  const edgeText = (pagerRoot.querySelector('span.p_edge')?.textContent || '')
    .replace(/[()\u00A0\s]+/g, ' ')
    .trim()
  result.totalText = edgeText

  Array.from(pagerRoot.children).forEach((el) => {
    const txt = (el.textContent || '').trim()
    if (el.tagName === 'STRONG' && el.classList.contains('p_cur')) {
      result.pages.push({ label: txt, href: '', active: true })
      return
    }
    if (el.tagName !== 'A')
      return
    const href = resolveRelativeHref(el.getAttribute('href'), baseUrl)
    if (!href)
      return
    if (txt === '‹‹') {
      result.prevHref = href
    }
    else if (txt === '››') {
      result.nextHref = href
    }
    else if (/^\d+$/.test(txt)) {
      result.pages.push({ label: txt, href, active: false })
    }
  })

  return result
}

export function parseBrowserPage(doc: Document, fullUrl: string): BrowserPageData {
  const user = parseUserProfile(doc)
  const meta = detectRouteMeta(fullUrl)

  const rawH1 = (doc.querySelector('#header h1')?.textContent || '').trim()
  let searchKeyword = meta.searchKeyword
  if (!searchKeyword) {
    const inputVal = doc.querySelector<HTMLInputElement>('#search_text, input[name="search_text"]')?.value?.trim()
    if (inputVal)
      searchKeyword = inputVal
  }

  let title = rawH1
  if (meta.kind === 'search-subject') {
    title = searchKeyword ? `搜索「${searchKeyword}」` : '全站条目搜索'
  }
  else if (meta.kind === 'search-mono') {
    title = searchKeyword ? `人物搜索「${searchKeyword}」` : '角色与人物搜索'
  }
  else if (meta.kind === 'tag' && meta.tagKeyword) {
    title = `${CHANNEL_NAMES[meta.channel] || ''}标签 · ${meta.tagKeyword}`
  }
  else if (meta.kind === 'tag-index') {
    title = `${CHANNEL_NAMES[meta.channel] || ''}热门标签`
  }
  else if (!title) {
    title = `${CHANNEL_NAMES[meta.channel] || '动画'}排行与索引`
  }

  const items = meta.kind === 'search-mono' || meta.kind === 'tag-index'
    ? []
    : parseBrowserItems(doc, meta.channel)
  const monoItems = meta.kind === 'search-mono' ? parseMonoItems(doc) : []
  const tagCloud = meta.kind === 'tag-index' ? parseTagCloud(doc, fullUrl) : []
  const sortOptions = parseSortOptions(doc, fullUrl)
  const facets = parseFacets(doc, fullUrl)
  const searchScopes = (meta.kind === 'search-subject' || meta.kind === 'search-mono')
    ? parseSearchScopes(doc, fullUrl)
    : []
  const pagination = parsePagination(doc, fullUrl)

  return {
    kind: meta.kind,
    channel: meta.channel,
    url: fullUrl,
    title,
    tagKeyword: meta.tagKeyword,
    searchKeyword,
    searchCat: meta.searchCat,
    sortOptions,
    facets,
    searchScopes,
    items,
    monoItems,
    tagCloud,
    pagination,
    user,
  }
}
