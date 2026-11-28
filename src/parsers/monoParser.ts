/**
 * P2 独立现实人物 (`/person/:id`) 与虚拟角色 (`/character/:id`) 解析层 (`src/parsers/monoParser.ts`)
 *
 * 覆盖人物与角色全部同源子栏目：
 * - `/character/:id`（概览：立绘、基础档案、出演条目与声优、角色关系网、相册精选、讨论楼）
 * - `/character/:id/album` · `/character/:id/collections`
 * - `/person/:id`（概览：肖像、职业与档案、最近配音角色、最近参与制作、常合作搭档、讨论楼）
 * - `/person/:id/works[...]`（支持类型/职位多维筛选、日期/排名排序、分页及本人已收藏识别）
 * - `/person/:id/works/voice[...]`（声优配音角色×出演作品对照矩阵）
 * - `/person/:id/collabs` · `/person/:id/album` · `/person/:id/collections`
 */

import type {
  BrowserFacetGroup,
  BrowserNavOption,
  BrowserPagination,
  MonoCollabItem,
  MonoCollectorItem,
  MonoKind,
  MonoPageData,
  MonoPhotoItem,
  MonoRelationItem,
  MonoTabId,
  MonoVoicePairItem,
  MonoWorkItem,
  SubjectCategory,
  SubjectRecommendedIndex,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  parseSubjectIdFromHref,
  upgradeAvatarUrl,
  upgradeCoverUrl,
  upgradePortraitUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'
import { parseCommentFloors } from './topicParser'

function detectMonoRoute(currentUrl: string): { kind: MonoKind, id: string, tab: MonoTabId, basePath: string } {
  const clean = currentUrl.split(/[?#]/)[0].replace(/\/+$/, '')
  const crtMatch = clean.match(/^\/character\/(\d+)(?:\/(album|collections))?$/)
  if (crtMatch) {
    const sub = crtMatch[2]
    const tab: MonoTabId = sub === 'album'
      ? 'album'
      : sub === 'collections'
        ? 'collections'
        : 'overview'
    return { kind: 'character', id: crtMatch[1], tab, basePath: clean }
  }

  const prsnMatch = clean.match(/^\/person\/(\d+)(?:\/(.*))?$/)
  const id = prsnMatch?.[1] || ''
  const rest = prsnMatch?.[2] || ''
  let tab: MonoTabId = 'overview'
  if (rest.startsWith('works/voice'))
    tab = 'voice'
  else if (rest.startsWith('works'))
    tab = 'works'
  else if (rest.startsWith('collabs'))
    tab = 'collabs'
  else if (rest.startsWith('album'))
    tab = 'album'
  else if (rest.startsWith('collections'))
    tab = 'collections'

  return { kind: 'person', id, tab, basePath: clean }
}

function resolveHref(rawHref: string | null | undefined, basePath: string): string {
  const h = (rawHref || '').trim()
  if (!h || h.startsWith('javascript:'))
    return ''
  if (h.startsWith('?'))
    return `${basePath}${h}`
  return h
}

function parseCategoryFromTypeIcon(el: Element | null): SubjectCategory {
  const ico = el?.querySelector('.ico_subject_type')
  const cls = ico?.className || ''
  if (cls.includes('subject_type_1'))
    return 'book'
  if (cls.includes('subject_type_3'))
    return 'music'
  if (cls.includes('subject_type_4'))
    return 'game'
  if (cls.includes('subject_type_6'))
    return 'real'
  return 'anime'
}

function detectCollectedStatus(itemEl: Element, verb = '看'): string {
  // 1. 声优配音条目常见属性 data-collect-type="1..5"
  const collectType = itemEl.getAttribute('data-collect-type') || ''
  if (collectType === '1')
    return `想${verb}`
  if (collectType === '2')
    return `${verb}过`
  if (collectType === '3')
    return `在${verb}`
  if (collectType === '4')
    return '搁置'
  if (collectType === '5')
    return '抛弃'

  // 2. `#browserItemList` 已收藏块会包含 `.collectModify`（而非未收藏的 `.collect_btn`）
  const collectBlock = itemEl.querySelector('.collectBlock')
  if (collectBlock) {
    if (collectBlock.querySelector('.collectModify')) {
      const tagText = (collectBlock.textContent || '').replace(/\s+/g, ' ').trim()
      if (tagText.includes('在看') || tagText.includes('在读') || tagText.includes('在玩') || tagText.includes('在听'))
        return `在${verb}`
      if (tagText.includes('看过') || tagText.includes('读过') || tagText.includes('玩过') || tagText.includes('听过'))
        return `${verb}过`
      if (tagText.includes('想看') || tagText.includes('想读') || tagText.includes('想玩') || tagText.includes('想听'))
        return `想${verb}`
      return '已收藏'
    }
  }
  return ''
}

function parsePagination(doc: Document, basePath: string): BrowserPagination {
  const container = doc.querySelector('.page_inner')
  if (!container) {
    return { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] }
  }
  const curEl = container.querySelector('strong.p_cur')
  const current = Number.parseInt((curEl?.textContent || '1').trim(), 10) || 1
  const totalText = (container.querySelector('.p_edge')?.textContent || '').replace(/[()\s]/g, '').trim()

  let prevHref = ''
  let nextHref = ''
  const pages: BrowserPagination['pages'] = []

  container.querySelectorAll('a.p, strong.p_cur').forEach((node) => {
    const label = (node.textContent || '').trim()
    if (!label)
      return
    if (node.tagName.toLowerCase() === 'strong') {
      pages.push({ label, href: '', active: true })
      return
    }
    const href = resolveHref(node.getAttribute('href'), basePath)
    if (label === '‹‹') {
      prevHref = href
    }
    else if (label === '››') {
      nextHref = href
    }
    else if (/^\d+$/.test(label)) {
      pages.push({ label, href, active: false })
    }
  })

  return { current, totalText, prevHref, nextHref, pages }
}

function parseInfoboxFields(doc: Document): Array<{ label: string, value: string }> {
  const fields: Array<{ label: string, value: string }> = []
  const items = doc.querySelectorAll<HTMLLIElement>('#infobox > li:not(.sub_container), #infobox > li.sub_container li')
  items.forEach((li) => {
    const tipEl = li.querySelector('span.tip')
    if (!tipEl)
      return
    const label = (tipEl.textContent || '').replace(/[:：\s]+$/, '').trim()
    const clone = li.cloneNode(true) as HTMLElement
    clone.querySelector('span.tip')?.remove()
    const value = (clone.textContent || '').replace(/\s+/g, ' ').trim()
    if (label && value) {
      fields.push({ label, value })
    }
  })
  return fields
}

export function parseMonoPage(doc: Document, currentUrl: string, rawHtml = ''): MonoPageData {
  const user = parseUserProfile(doc)
  const { kind, id, tab, basePath } = detectMonoRoute(currentUrl)
  const prefix = `/${kind}/${id}`

  // 1. 标题与双语姓名
  const h1Link = doc.querySelector<HTMLAnchorElement>('#headerSubject h1.nameSingle > a, h1.nameSingle > a')
  const smallGrey = doc.querySelector('#headerSubject h1.nameSingle small.grey, h1.nameSingle small.grey')
  const name = (h1Link?.textContent || '').trim() || `#${id}`
  const nameCn = ((smallGrey?.textContent || h1Link?.getAttribute('title') || '').trim())

  // 2. 立绘/肖像与基础属性
  const portraitAnchor = doc.querySelector<HTMLAnchorElement>('#columnCrtA .infobox a.cover')
  const portraitImg = doc.querySelector<HTMLImageElement>('#columnCrtA .infobox img.cover')
  const portrait = upgradePortraitUrl(portraitAnchor?.getAttribute('href') || portraitImg?.getAttribute('src'))
  const infobox = parseInfoboxFields(doc)

  // 职业徽章（兼容 `/collabs` 的 `.badge_job`、概览页 `#columnCrtB h2.subtitle` 的「职业: 声优」以及左侧信息框）
  const jobs: string[] = []
  doc.querySelectorAll('#columnCrtB .prsn_info span.badge_job, .prsn_info span.badge_job').forEach((sp) => {
    const t = (sp.textContent || '').trim()
    if (t && !jobs.includes(t))
      jobs.push(t)
  })
  if (jobs.length === 0) {
    doc.querySelectorAll('#columnCrtB h2.subtitle, h2.subtitle').forEach((h2) => {
      const m = (h2.textContent || '').match(/^\s*职业\s*[:：]\s*(.+)$/)
      if (m) {
        m[1].split(/[、,/／·\s]+/).map(s => s.trim()).filter(Boolean).forEach((j) => {
          if (!jobs.includes(j))
            jobs.push(j)
        })
      }
    })
  }
  if (jobs.length === 0) {
    const jobField = infobox.find(f => f.label === '职业')
    if (jobField) {
      jobField.value.split(/[、,/／\s]+/).map(s => s.trim()).filter(Boolean).forEach(j => jobs.push(j))
    }
    else if (kind === 'character') {
      jobs.push('虚拟角色')
    }
  }

  const summary = (doc.querySelector('#columnCrtB .detail')?.textContent || '').replace(/\r\n/g, '\n').trim()

  // 3. 顶部导航与收藏/取消收藏动作提取
  let isCollected = false
  let collectActionUrl = ''
  const rawTabMap = new Map<MonoTabId, { label: string, href: string }>()

  doc.querySelectorAll<HTMLAnchorElement>('#headerSubject .navTabs li a, .subjectNav .navTabs li a').forEach((a) => {
    const href = a.getAttribute('href') || ''
    const text = (a.textContent || '').trim()
    if (!href)
      return
    if (href.includes('/erase_collect')) {
      isCollected = true
      collectActionUrl = href
      return
    }
    if (href.includes('/collect?')) {
      isCollected = false
      collectActionUrl = href
      return
    }
    if (href.includes('TB_iframe'))
      return

    const cleanH = href.split(/[?#]/)[0].replace(/\/+$/, '')
    if (cleanH === prefix)
      rawTabMap.set('overview', { label: '概览', href: prefix })
    else if (cleanH === `${prefix}/works/voice`)
      rawTabMap.set('voice', { label: '配音角色', href: `${prefix}/works/voice` })
    else if (cleanH === `${prefix}/works`)
      rawTabMap.set('works', { label: '参与作品', href: `${prefix}/works` })
    else if (cleanH === `${prefix}/collabs`)
      rawTabMap.set('collabs', { label: '合作搭档', href: `${prefix}/collabs` })
    else if (cleanH === `${prefix}/album`)
      rawTabMap.set('album', { label: '相册', href: `${prefix}/album` })
    else if (cleanH === `${prefix}/collections`)
      rawTabMap.set('collections', { label: '收藏用户', href: `${prefix}/collections` })
  })

  if (!rawTabMap.has('overview')) {
    rawTabMap.set('overview', { label: '概览', href: prefix })
  }
  const tabOrder: MonoTabId[] = kind === 'person'
    ? ['overview', 'works', 'voice', 'collabs', 'album', 'collections']
    : ['overview', 'album', 'collections']

  const navTabs = tabOrder
    .filter(tid => rawTabMap.has(tid) || tid === tab)
    .map((tid) => {
      const info = rawTabMap.get(tid) || {
        label: tid === 'works' ? '参与作品' : tid === 'voice' ? '配音角色' : tid === 'collabs' ? '合作搭档' : tid === 'album' ? '相册' : tid === 'collections' ? '收藏用户' : '概览',
        href: tid === 'overview' ? prefix : tid === 'voice' ? `${prefix}/works/voice` : `${prefix}/${tid}`,
      }
      return {
        id: tid,
        label: info.label,
        href: info.href,
        active: tid === tab,
      }
    })

  // 4. 筛选组与排序项（`/works` 与 `/works/voice`）
  const facets: BrowserFacetGroup[] = []
  doc.querySelectorAll('.subjectFilter ul.grouped').forEach((ul) => {
    const title = (ul.querySelector('li.title')?.textContent || '').trim()
    const options: BrowserNavOption[] = []
    ul.querySelectorAll<HTMLAnchorElement>('li:not(.title) a').forEach((a) => {
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim()
      const href = resolveHref(a.getAttribute('href'), basePath)
      const active = a.classList.contains('focus') || a.parentElement?.classList.contains('focus') || false
      if (label && href) {
        options.push({ label, href, active })
      }
    })
    if (options.length > 0) {
      facets.push({ title: title || '筛选', options })
    }
  })

  const sortOptions: BrowserNavOption[] = []
  doc.querySelectorAll<HTMLAnchorElement>('#browserTools .filters a, .filters a.l, #browserTools a.l').forEach((a) => {
    const label = (a.textContent || '').trim()
    const href = resolveHref(a.getAttribute('href'), basePath)
    if (!label || !href || (!href.includes('sort=') && !href.includes('/works')))
      return
    sortOptions.push({
      label,
      href,
      active: a.classList.contains('focus') || a.classList.contains('active') || currentUrl.includes(a.getAttribute('href') || '__none__'),
    })
  })

  // 5. 解析出演作品矩阵 (`works`) 与 声优配音对 (`voicePairs`)
  const works: MonoWorkItem[] = []
  const voicePairs: MonoVoicePairItem[] = []

  // 5A. `ul.browserList > li`（概览页出演/参与 + `/works/voice` 页）
  doc.querySelectorAll<HTMLLIElement>('ul.browserList > li').forEach((li) => {
    const leftCrtA = li.querySelector<HTMLAnchorElement>('.innerLeftItem a[href^="/character/"]')
    if (leftCrtA) {
      // 声优左侧角色 × 右侧多条目结构
      const crtHref = leftCrtA.getAttribute('href') || ''
      const crtId = crtHref.match(/\/character\/(\d+)/)?.[1] || ''
      const crtImg = li.querySelector<HTMLImageElement>('.innerLeftItem img')
      const crtName = (li.querySelector('.innerLeftItem h3 a.l')?.textContent || leftCrtA.getAttribute('title') || '').trim()
      const crtNameCn = (li.querySelector('.innerLeftItem p.tip, .innerLeftItem small.grey')?.textContent || '').trim()

      const subjects: MonoVoicePairItem['subjects'] = []
      li.querySelectorAll<HTMLLIElement>('ul.innerRightList > li').forEach((subLi) => {
        const subA = subLi.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
        const sid = subLi.getAttribute('data-subject-id') || parseSubjectIdFromHref(subA?.getAttribute('href'))
        if (!sid)
          return
        const subImg = subLi.querySelector<HTMLImageElement>('img')
        const h3A = subLi.querySelector<HTMLAnchorElement>('h3 a.l') || subA
        const rawTitle = (h3A?.textContent || '').trim()
        const subCn = (subLi.querySelector('small.grey, .inner small')?.textContent || '').trim()
        const roleBadge = (subLi.querySelector('.badge_job, .badge_job_tip')?.textContent || '').trim()

        subjects.push({
          id: sid,
          title: subCn || rawTitle,
          subtitle: subCn && rawTitle !== subCn ? rawTitle : '',
          cover: upgradeCoverUrl(subImg?.getAttribute('src')),
          role: roleBadge,
          collectedStatus: detectCollectedStatus(subLi),
        })
      })

      if (crtId) {
        voicePairs.push({
          character: {
            id: crtId,
            name: crtName,
            nameCn: crtNameCn,
            avatar: upgradeAvatarUrl(crtImg?.getAttribute('src')),
            url: `/character/${crtId}`,
          },
          subjects,
        })
      }
      return
    }

    // 左侧为条目（角色出演作品 或 人物最近参与作品）
    const subA = li.querySelector<HTMLAnchorElement>('.innerLeftItem h3 a[href^="/subject/"], .innerLeftItem a[href^="/subject/"]')
    const sid = parseSubjectIdFromHref(subA?.getAttribute('href'))
    if (!sid)
      return

    const img = li.querySelector<HTMLImageElement>('.innerLeftItem img.cover')
    const h3Title = (li.querySelector('.innerLeftItem h3 a.l')?.textContent || '').trim()
    const subGrey = (li.querySelector('.innerLeftItem small.grey')?.textContent || '').trim()
    const roles: string[] = []
    li.querySelectorAll('.innerLeftItem .badge_job, .innerLeftItem .badge_job_tip').forEach((b) => {
      const r = (b.textContent || '').trim()
      if (r && !roles.includes(r))
        roles.push(r)
    })

    const actors: MonoWorkItem['actors'] = []
    li.querySelectorAll<HTMLLIElement>('ul.innerRightList > li').forEach((actLi) => {
      const pA = actLi.querySelector<HTMLAnchorElement>('a[href^="/person/"]')
      if (!pA)
        return
      const pHref = pA.getAttribute('href') || ''
      const pid = pHref.match(/\/person\/(\d+)/)?.[1] || ''
      const pImg = actLi.querySelector<HTMLImageElement>('img')
      const pName = (actLi.querySelector('h3 a.l')?.textContent || pA.getAttribute('title') || '').trim()
      const tag = (actLi.querySelector('.tip_j')?.textContent || 'CV').trim()
      if (pid && pName) {
        actors.push({
          id: pid,
          name: pName,
          avatar: upgradeAvatarUrl(pImg?.getAttribute('src')),
          url: `/person/${pid}`,
          tag,
        })
      }
    })

    const cat = parseCategoryFromTypeIcon(li)
    works.push({
      subjectId: sid,
      title: subGrey || h3Title,
      subtitle: subGrey && h3Title !== subGrey ? h3Title : '',
      cover: upgradeCoverUrl(img?.getAttribute('src')),
      category: cat,
      roles,
      info: '',
      score: null,
      votes: 0,
      rank: null,
      collectedStatus: detectCollectedStatus(li),
      actors,
      spoiler: Boolean(li.querySelector('.spoilerable')),
    })
  })

  // 5B. `#browserItemList > li`（`/person/:id/works` 全量参与作品列表）
  doc.querySelectorAll<HTMLLIElement>('#browserItemList > li').forEach((li) => {
    const h3A = li.querySelector<HTMLAnchorElement>('h3 a.l, h3 a[href^="/subject/"]')
    const sid = parseSubjectIdFromHref(h3A?.getAttribute('href'))
    if (!sid)
      return

    const img = li.querySelector<HTMLImageElement>('a.subjectCover img')
    const titleCn = (h3A?.textContent || '').trim()
    const titleJp = (li.querySelector('h3 small.grey')?.textContent || '').trim()
    const roles: string[] = []
    li.querySelectorAll('.badge_job, .badge_job_tip').forEach((b) => {
      const r = (b.textContent || '').trim()
      if (r && !roles.includes(r))
        roles.push(r)
    })

    const info = (li.querySelector('p.info.tip, p.info')?.textContent || '').replace(/\s+/g, ' ').trim()
    const scoreRaw = Number.parseFloat(li.querySelector('.rateInfo small.fade')?.textContent || '')
    const score = Number.isFinite(scoreRaw) ? scoreRaw : null
    const votesMatch = (li.querySelector('.rateInfo .tip_j')?.textContent || '').match(/(\d+)/)
    const votes = votesMatch ? Number.parseInt(votesMatch[1], 10) : 0
    const rankMatch = (li.querySelector('span.rank')?.textContent || '').match(/(\d+)/)
    const rank = rankMatch ? Number.parseInt(rankMatch[1], 10) : null
    const cat = parseCategoryFromTypeIcon(li)

    works.push({
      subjectId: sid,
      title: titleCn,
      subtitle: titleJp,
      cover: upgradeCoverUrl(img?.getAttribute('src')),
      category: cat,
      roles,
      info,
      score,
      votes,
      rank,
      collectedStatus: detectCollectedStatus(li),
      actors: [],
      spoiler: false,
    })
  })

  // 6. 角色关系网 (`.crt_relations`) 与 人物概览常合作搭档 (`ul.coversSmall`)
  const relations: MonoRelationItem[] = []
  let lastRelLabel = '关联'
  doc.querySelectorAll<HTMLLIElement>('.crt_relations li').forEach((li) => {
    const subLabel = (li.querySelector('p.sub')?.textContent || '').trim()
    if (subLabel)
      lastRelLabel = subLabel
    const a = li.querySelector<HTMLAnchorElement>('p.info a, a[href^="/character/"], a[href^="/person/"]')
    const href = a?.getAttribute('href') || ''
    const m = href.match(/^\/(character|person)\/(\d+)/)
    if (!m)
      return
    const avatarSpan = li.querySelector<HTMLElement>('.coverNeue, .avatarNeue')
    const img = li.querySelector<HTMLImageElement>('img')
    relations.push({
      id: m[2],
      kind: m[1] as MonoKind,
      relation: lastRelLabel,
      name: (li.querySelector('p.info a')?.textContent || a?.getAttribute('title') || '').trim(),
      avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style')) || img?.getAttribute('src')),
      url: `/${m[1]}/${m[2]}`,
      countNote: (li.querySelector('small.fade')?.textContent || '').trim(),
      spoiler: Boolean(li.querySelector('.spoilerable')),
    })
  })

  const collabs: MonoCollabItem[] = []
  // 6A. 人物概览页的合作搭档缩略带
  doc.querySelectorAll<HTMLLIElement>('#columnCrtB ul.coversSmall > li').forEach((li) => {
    const a = li.querySelector<HTMLAnchorElement>('a[href^="/person/"]')
    const href = a?.getAttribute('href') || ''
    const pid = href.match(/\/person\/(\d+)/)?.[1] || ''
    if (!pid)
      return
    const span = li.querySelector<HTMLElement>('.coverNeue, .avatarNeue')
    const nameText = (li.querySelector('p.info a')?.textContent || a?.getAttribute('title') || '').trim()
    const countText = (li.querySelector('small.fade')?.textContent || '').replace(/[()]/g, '').trim()
    collabs.push({
      id: pid,
      name: nameText,
      avatar: upgradeAvatarUrl(extractBgImageUrl(span?.getAttribute('style'))),
      url: `/person/${pid}`,
      countText,
      jobs: [],
    })
  })

  // 6B. `/person/:id/collabs` 专页完整合作人物列表
  doc.querySelectorAll<HTMLElement>('.browserCrtList > div[id^="item_person"]').forEach((div) => {
    const a = div.querySelector<HTMLAnchorElement>('h3 a[href^="/person/"], a.avatar[href^="/person/"]')
    const href = a?.getAttribute('href') || ''
    const pid = href.match(/\/person\/(\d+)/)?.[1] || ''
    if (!pid || collabs.some(c => c.id === pid))
      return
    const img = div.querySelector<HTMLImageElement>('img.avatar')
    const cName = (div.querySelector('h3 a.l')?.textContent || '').trim()
    const countText = (div.querySelector('h3 small.fade')?.textContent || '').replace(/[()]/g, '').trim()
    const cJobs: string[] = []
    div.querySelectorAll('.prsn_info span.badge_job').forEach((sp) => {
      const t = (sp.textContent || '').trim()
      if (t)
        cJobs.push(t)
    })
    collabs.push({
      id: pid,
      name: cName,
      avatar: upgradeAvatarUrl(img?.getAttribute('src')),
      url: `/person/${pid}`,
      countText,
      jobs: cJobs,
    })
  })

  // 7. 相册 (`ul.photoList > li`)
  const photos: MonoPhotoItem[] = []
  doc.querySelectorAll<HTMLLIElement>('ul.photoList > li').forEach((li, idx) => {
    const a = li.querySelector<HTMLAnchorElement>('a.grid, a')
    const img = li.querySelector<HTMLImageElement>('img')
    const src = upgradePortraitUrl(img?.getAttribute('src'))
    if (!src)
      return
    photos.push({
      id: `ph_${idx}`,
      src,
      href: a?.getAttribute('href') || src,
      caption: (li.querySelector('.info .tip, .info')?.textContent || '').replace(/\s+/g, ' ').trim(),
    })
  })

  // 8. 收藏用户列表（侧边栏 `#crtPanelCollect` + `/collections` 专页 `#memberUserList`）
  let totalCollectors = 0
  const sideColMore = doc.querySelector('#crtPanelCollect small a, #crtPanelCollect .tip_i a')
  const totalMatch = (sideColMore?.textContent || '').match(/(\d+)/)
  if (totalMatch) {
    totalCollectors = Number.parseInt(totalMatch[1], 10)
  }

  const recentCollectors: MonoCollectorItem[] = []
  doc.querySelectorAll<HTMLLIElement>('#crtPanelCollect ul.groupsLine > li').forEach((li) => {
    const a = li.querySelector<HTMLAnchorElement>('.innerWithAvatar a[href^="/user/"], a.avatar[href^="/user/"]')
    const href = a?.getAttribute('href') || ''
    const uid = href.match(/\/user\/([^/?#]+)/)?.[1] || ''
    if (!uid)
      return
    const span = li.querySelector<HTMLElement>('.avatarNeue')
    recentCollectors.push({
      id: uid,
      name: (li.querySelector('.innerWithAvatar a')?.textContent || uid).trim(),
      avatar: upgradeAvatarUrl(extractBgImageUrl(span?.getAttribute('style'))),
      url: `/user/${uid}`,
      time: (li.querySelector('small.grey')?.textContent || '').trim(),
    })
  })

  const collectors: MonoCollectorItem[] = []
  doc.querySelectorAll<HTMLLIElement>('#memberUserList > li.user, ul.usersLarge > li').forEach((li) => {
    const a = li.querySelector<HTMLAnchorElement>('a[href^="/user/"]')
    const href = a?.getAttribute('href') || ''
    const uid = href.match(/\/user\/([^/?#]+)/)?.[1] || ''
    if (!uid)
      return
    const img = li.querySelector<HTMLImageElement>('img')
    const span = li.querySelector<HTMLElement>('.avatarNeue')
    collectors.push({
      id: uid,
      name: (a?.textContent || uid).replace(/\s+/g, ' ').trim(),
      avatar: upgradeAvatarUrl(img?.getAttribute('src') || extractBgImageUrl(span?.getAttribute('style'))),
      url: `/user/${uid}`,
      time: (li.querySelector('p.info, small.grey')?.textContent || '').trim(),
    })
  })
  if (!totalCollectors && collectors.length > 0) {
    totalCollectors = collectors.length
  }

  // 9. 推荐本角色/人物的目录 (`#subjectPanelIndex`)
  const recommendedIndices: SubjectRecommendedIndex[] = []
  doc.querySelectorAll('#subjectPanelIndex ul.groupsLine > li').forEach((li, idx) => {
    const indexA = li.querySelector<HTMLAnchorElement>('.innerWithAvatar > a[href^="/index/"]')
    if (!indexA)
      return
    const authorA = li.querySelector<HTMLAnchorElement>('small.grey a[href^="/user/"]')
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const href = indexA.getAttribute('href') || ''
    recommendedIndices.push({
      id: href.match(/\/index\/(\d+)/)?.[1] || `idx_${idx}`,
      title: (indexA.textContent || '').trim(),
      url: href,
      authorName: (authorA?.textContent || '').trim(),
      authorUrl: authorA?.getAttribute('href') || '',
      avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
    })
  })

  // 10. 讨论楼层与回帖表单
  const { floors, replyForm } = parseCommentFloors(doc, rawHtml, '', user.gh, user.id)
  const pagination = parsePagination(doc, basePath)

  return {
    kind,
    id,
    tab,
    url: currentUrl,
    name,
    nameCn,
    portrait,
    jobs,
    summary,
    infobox,
    isCollected,
    collectActionUrl,
    totalCollectors,
    navTabs,
    facets,
    sortOptions,
    works,
    voicePairs,
    relations,
    collabs,
    photos,
    collectors,
    recentCollectors,
    recommendedIndices,
    floors,
    replyForm,
    pagination,
    user,
  }
}
