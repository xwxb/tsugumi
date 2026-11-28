/**
 * Bangumi 人物频道门户与角色/人物索引纯函数解析器 (`src/parsers/monoPortalParser.ts`)
 *
 * 完整覆盖：
 * 1. `/mono` 人物频道首页：
 *    - 主栏四组橱窗：`近期注目角色` · `近期注目人物` · `最受欢迎角色` · `最受欢迎人物` (`div.section > ul.coversSmall > li`)；
 *    - 侧栏四组速览：`今日生日角色` · `今日生日人物` · `新入虚构角色` · `新入现实人物` (`.sideInner h2.subtitle + div.side dl.side_port`)；
 * 2. `/character[?...]` 与 `/person[?...]` 角色/人物分类索引页：
 *    - 左侧多维筛选 (`#columnCrtBrowserA h3 + ul`)：类型/职业、血型、性别、出生月份；
 *    - 顶栏排序选项 (`.crtTools a`)：按收藏 / 按评论 / 按日期 / 按名称；
 *    - 主列表 (`.browserCrtList > div[id^="item_"]`) 与分页器 (`.page_inner`)。
 */

import type {
  BrowserPagination,
  MonoPortalCardItem,
  MonoPortalDirectoryItem,
  MonoPortalFacetGroup,
  MonoPortalMode,
  MonoPortalPageData,
  MonoPortalSection,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  normalizeBgmAssetUrl,
  upgradePortraitUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

function cleanText(raw: string | null | undefined): string {
  return (raw || '').replace(/\s+/g, ' ').trim()
}

function parseMonoHref(rawHref: string | null | undefined): { kind: 'character' | 'person', id: string, url: string } | null {
  if (!rawHref)
    return null
  const m = rawHref.match(/\/(character|person)\/(\d+)(?:$|[/?#])/)
  if (!m)
    return null
  return {
    kind: m[1] as 'character' | 'person',
    id: m[2],
    url: `/${m[1]}/${m[2]}`,
  }
}

function resolvePortraitSrc(raw: string | null | undefined): string {
  const s = (raw || '').trim()
  if (!s || s.includes('info_only'))
    return ''
  if (s.startsWith('/img/'))
    return normalizeBgmAssetUrl(s)
  return upgradePortraitUrl(s)
}

function resolveRelativeMonoHref(rawHref: string | null | undefined, baseUrl: string): string {
  const raw = (rawHref || '').trim()
  if (!raw)
    return ''
  try {
    const resolved = new URL(raw, `https://bgm.tv${baseUrl.startsWith('/') ? baseUrl : `/${baseUrl}`}`)
    return `${resolved.pathname}${resolved.search}`
  }
  catch {
    return raw.startsWith('/') ? raw : `/${raw}`
  }
}

function inferModeFromUrl(url: string): MonoPortalMode {
  try {
    const parsed = new URL(url, 'https://bgm.tv')
    if (parsed.pathname === '/character')
      return 'character'
    if (parsed.pathname === '/person')
      return 'person'
  }
  catch {
    // ignore
  }
  return 'overview'
}

function parsePagination(doc: Document, baseUrl: string): BrowserPagination {
  const box = doc.querySelector('.page_inner')
  if (!box) {
    return {
      current: 1,
      totalText: '',
      prevHref: '',
      nextHref: '',
      pages: [],
    }
  }

  const curEl = box.querySelector('strong.p_cur')
  const current = Number.parseInt(cleanText(curEl?.textContent), 10) || 1
  const edgeText = cleanText(box.querySelector('span.p_edge')?.textContent)
  const edgeMatch = edgeText.match(/\/\s*(\d+)/)
  const totalText = edgeMatch ? edgeMatch[1] : ''

  let prevHref = ''
  let nextHref = ''
  const pages: Array<{ label: string, href: string, active: boolean }> = []

  Array.from(box.children).forEach((el) => {
    if (el.matches('strong.p_cur')) {
      const p = Number.parseInt(cleanText(el.textContent), 10) || current
      pages.push({ label: String(p), href: '', active: true })
    }
    else if (el.matches('a.p')) {
      const lbl = cleanText(el.textContent)
      const href = resolveRelativeMonoHref(el.getAttribute('href'), baseUrl)
      if (!href)
        return
      if (lbl === '‹‹') {
        prevHref = href
      }
      else if (lbl === '››') {
        nextHref = href
      }
      else if (/^\d+$/.test(lbl)) {
        pages.push({ label: lbl, href, active: false })
      }
    }
  })

  return {
    current,
    totalText,
    prevHref,
    nextHref,
    pages,
  }
}

export function parseMonoPortalPage(doc: Document, url = '/mono'): MonoPortalPageData {
  const mode = inferModeFromUrl(url)
  const user = parseUserProfile(doc)

  const mainSections: MonoPortalSection[] = []
  const sideSections: MonoPortalSection[] = []

  if (mode === 'overview') {
    doc.querySelectorAll('.section').forEach((sec) => {
      const h2 = sec.querySelector('h2.title')
      const ul = sec.querySelector('ul.coversSmall')
      if (!h2 || !ul)
        return
      const title = cleanText(h2.textContent)
      const moreAnchor = sec.querySelector<HTMLAnchorElement>('a.rr.l, h2.title a')
      const moreUrl = resolveRelativeMonoHref(moreAnchor?.getAttribute('href'), url)
      const items: MonoPortalCardItem[] = []
      const seen = new Set<string>()

      ul.querySelectorAll('li').forEach((li) => {
        const mainLink = li.querySelector<HTMLAnchorElement>('a.l[href*="/character/"], a.l[href*="/person/"]')
          || li.querySelector<HTMLAnchorElement>('a[href*="/character/"], a[href*="/person/"]')
        const parsed = parseMonoHref(mainLink?.getAttribute('href'))
        if (!parsed || seen.has(`${parsed.kind}_${parsed.id}`))
          return
        seen.add(`${parsed.kind}_${parsed.id}`)

        const name = cleanText(mainLink?.textContent) || cleanText(mainLink?.getAttribute('title')) || `#${parsed.id}`
        const nameCn = cleanText(li.querySelector('p.info small.grey, small.grey')?.textContent)
        const imgSrc = li.querySelector<HTMLImageElement>('img')?.getAttribute('src')
        const bgStyle = li.querySelector('[style*="background-image"]')?.getAttribute('style')
        const avatar = resolvePortraitSrc(imgSrc || extractBgImageUrl(bgStyle))

        items.push({
          id: parsed.id,
          kind: parsed.kind,
          name,
          nameCn: nameCn && nameCn !== name ? nameCn : '',
          avatar,
          url: parsed.url,
        })
      })

      if (items.length > 0) {
        const kind: 'character' | 'person' = moreUrl.startsWith('/person') || items[0]?.kind === 'person'
          ? 'person'
          : 'character'
        mainSections.push({
          title,
          countText: '',
          moreUrl: moreUrl || (kind === 'person' ? '/person' : '/character'),
          kind,
          items,
        })
      }
    })

    const sideInner = doc.querySelector('.sideInner')
    if (sideInner) {
      const children = Array.from(sideInner.children)
      for (let i = 0; i < children.length; i++) {
        const el = children[i]
        if (!el.matches('h2.subtitle'))
          continue
        const h2Clone = el.cloneNode(true) as HTMLElement
        const smallA = el.querySelector<HTMLAnchorElement>('small a, a')
        const rawSubText = cleanText(smallA?.textContent)
        const moreUrl = resolveRelativeMonoHref(smallA?.getAttribute('href'), url)
        h2Clone.querySelectorAll('small, a').forEach(n => n.remove())
        const title = cleanText(h2Clone.textContent)
        const countText = /^\(x\d+\)$/i.test(rawSubText) ? rawSubText.replace(/[()]/g, '') : ''

        const nextDiv = children[i + 1]
        if (!nextDiv || !nextDiv.matches('div.side, ul'))
          continue

        const items: MonoPortalCardItem[] = []
        const seen = new Set<string>()
        nextDiv.querySelectorAll('dl.side_port, li').forEach((node) => {
          const link = node.querySelector<HTMLAnchorElement>('dd a[href], a.l[href], a[href]')
          const parsed = parseMonoHref(link?.getAttribute('href'))
          if (!parsed || seen.has(`${parsed.kind}_${parsed.id}`))
            return
          seen.add(`${parsed.kind}_${parsed.id}`)

          const name = cleanText(link?.textContent) || cleanText(link?.getAttribute('title')) || `#${parsed.id}`
          const bgStyle = node.querySelector('[style*="background-image"]')?.getAttribute('style')
          const imgSrc = node.querySelector<HTMLImageElement>('img')?.getAttribute('src')
          const avatar = resolvePortraitSrc(imgSrc || extractBgImageUrl(bgStyle))

          items.push({
            id: parsed.id,
            kind: parsed.kind,
            name,
            nameCn: '',
            avatar,
            url: parsed.url,
          })
        })

        if (items.length > 0) {
          const kind: 'character' | 'person' = moreUrl.startsWith('/person') || items[0]?.kind === 'person'
            ? 'person'
            : 'character'
          sideSections.push({
            title,
            countText,
            moreUrl: moreUrl || (kind === 'person' ? '/person' : '/character'),
            kind,
            items,
          })
        }
      }
    }

    return {
      mode: 'overview',
      url,
      title: '人物频道',
      mainSections,
      sideSections,
      sortOptions: [],
      facets: [],
      directoryItems: [],
      pagination: { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
      user,
    }
  }

  // `/character` 或 `/person` 分类索引页
  const parsedCurrentUrl = new URL(url, 'https://bgm.tv')
  const currentOrderBy = parsedCurrentUrl.searchParams.get('orderby') || ''

  const sortOptions: MonoPortalPageData['sortOptions'] = []
  doc.querySelectorAll('.crtTools a[href]').forEach((a) => {
    const label = cleanText(a.textContent)
    if (!label)
      return
    const rawHref = a.getAttribute('href') || ''
    // 保留当前筛选条件并切换 orderby
    const nextUrl = new URL(parsedCurrentUrl.toString())
    nextUrl.searchParams.delete('page')
    try {
      const sortTarget = new URL(rawHref, parsedCurrentUrl.toString())
      const ob = sortTarget.searchParams.get('orderby') || ''
      if (ob)
        nextUrl.searchParams.set('orderby', ob)
      else
        nextUrl.searchParams.delete('orderby')
      sortOptions.push({
        label,
        href: `${nextUrl.pathname}${nextUrl.search}`,
        active: (currentOrderBy || 'dateline') === ob || a.classList.contains('focus') || a.classList.contains('active'),
      })
    }
    catch {
      // ignore
    }
  })

  const facets: MonoPortalFacetGroup[] = []
  const facetRoot = doc.querySelector('#columnCrtBrowserA, #columnA')
  if (facetRoot) {
    const kids = Array.from(facetRoot.children)
    for (let i = 0; i < kids.length; i++) {
      const h3 = kids[i]
      if (!h3.matches('h3'))
        continue
      const groupTitle = cleanText(h3.textContent)
      const ul = kids[i + 1]
      if (!ul || !ul.matches('ul'))
        continue

      const options: MonoPortalFacetGroup['options'] = []
      ul.querySelectorAll<HTMLAnchorElement>('li a[href]').forEach((a) => {
        const label = cleanText(a.textContent)
        const href = resolveRelativeMonoHref(a.getAttribute('href'), url)
        if (!label || !href)
          return
        let active = a.classList.contains('focus') || a.classList.contains('active')
        try {
          const optUrl = new URL(href, 'https://bgm.tv')
          const entries = Array.from(optUrl.searchParams.entries())
          if (entries.length > 0 && entries.every(([k, v]) => parsedCurrentUrl.searchParams.get(k) === v)) {
            active = true
          }
        }
        catch {
          // ignore
        }
        options.push({ label, href, active })
      })

      if (options.length > 0) {
        facets.push({ title: groupTitle, options })
      }
    }
  }

  const directoryItems: MonoPortalDirectoryItem[] = []
  doc.querySelectorAll('.browserCrtList > div[id^="item_"], .browserCrtList > div.clearit').forEach((row) => {
    const titleLink = row.querySelector<HTMLAnchorElement>('h3 a[href]')
      || row.querySelector<HTMLAnchorElement>('a.l[href*="/character/"], a.l[href*="/person/"]')
      || row.querySelector<HTMLAnchorElement>('a[href*="/character/"], a[href*="/person/"]')
    const parsed = parseMonoHref(titleLink?.getAttribute('href'))
    if (!parsed)
      return

    const name = cleanText(titleLink?.textContent) || `#${parsed.id}`
    const nameCnRaw = cleanText(row.querySelector('h3 span.tip, h3 small.grey')?.textContent).replace(/^\/\s*/, '')
    const imgSrc = row.querySelector<HTMLImageElement>('a.avatar img, img')?.getAttribute('src')
    const avatar = resolvePortraitSrc(imgSrc)

    const jobs: string[] = []
    row.querySelectorAll('.prsn_info span.badge_job').forEach((b) => {
      const j = cleanText(b.textContent)
      if (j)
        jobs.push(j)
    })

    const info = cleanText(row.querySelector('.prsn_info span.tip')?.textContent).replace(/^\/\s*/, '')
    const cmtText = cleanText(row.querySelector('.rr small.na')?.textContent)
    const cmtMatch = cmtText.match(/\+(\d+)/)
    const comments = cmtMatch ? Number.parseInt(cmtMatch[1], 10) || 0 : 0

    directoryItems.push({
      id: parsed.id,
      kind: parsed.kind,
      name,
      nameCn: nameCnRaw && nameCnRaw !== name ? nameCnRaw : '',
      avatar,
      jobs,
      info,
      comments,
      url: parsed.url,
    })
  })

  return {
    mode,
    url,
    title: mode === 'character' ? '虚构角色索引' : '现实人物索引',
    mainSections: [],
    sideSections: [],
    sortOptions,
    facets,
    directoryItems,
    pagination: parsePagination(doc, url),
    user,
  }
}
