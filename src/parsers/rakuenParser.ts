/**
 * Bangumi 超展开 (`/rakuen` · `/rakuen/topiclist`) 纯函数 DOM 解析器 (`src/parsers/rakuenParser.ts`)
 *
 * 兼容两类输入文档：
 * 1. `/rakuen` 外层框架壳（不含 `#eden_tpc_list`，标记 `isShellOnly: true`，由状态层继续拉取 `/rakuen/topiclist`）；
 * 2. `/rakuen/topiclist[?type=...&filter=...]` 话题流文档，解析全部 6 种讨论源（小组帖 / 条目讨论 / 章节吐槽 / 虚拟角色 / 现实人物 / 日志）并映射至标准路由。
 */

import type {
  RakuenFilterState,
  RakuenItemKind,
  RakuenPageData,
  RakuenTopicItem,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

function parseFilterFromUrl(rawUrl: string): RakuenFilterState {
  try {
    const u = new URL(rawUrl, 'https://bgm.tv')
    const type = u.searchParams.get('type') || ''
    const filter = u.searchParams.get('filter') || ''
    const qs = u.search || ''
    return {
      type,
      filter,
      url: `/rakuen/topiclist${qs}`,
    }
  }
  catch {
    return { type: '', filter: '', url: '/rakuen/topiclist' }
  }
}

function mapRakuenItemKindAndCanonical(rawIdAttr: string, rawHref: string): {
  kind: RakuenItemKind
  id: string
  canonicalUrl: string
} | null {
  const idMatch = rawIdAttr.match(/^item_(group|subject|ep|crt|prsn|blog)_(\d+)$/)
  if (idMatch) {
    const prefix = idMatch[1] as RakuenItemKind
    const id = idMatch[2]
    const canonicalMap: Record<RakuenItemKind, string> = {
      group: `/group/topic/${id}`,
      subject: `/subject/topic/${id}`,
      ep: `/ep/${id}`,
      crt: `/character/${id}`,
      prsn: `/person/${id}`,
      blog: `/blog/${id}`,
    }
    return { kind: prefix, id, canonicalUrl: canonicalMap[prefix] }
  }

  const rkMatch = rawHref.match(/\/rakuen\/topic\/(group|subject|ep|crt|prsn)\/(\d+)/)
  if (rkMatch) {
    const prefix = rkMatch[1] as RakuenItemKind
    const id = rkMatch[2]
    const canonicalMap: Record<RakuenItemKind, string> = {
      group: `/group/topic/${id}`,
      subject: `/subject/topic/${id}`,
      ep: `/ep/${id}`,
      crt: `/character/${id}`,
      prsn: `/person/${id}`,
      blog: `/blog/${id}`,
    }
    return { kind: prefix, id, canonicalUrl: canonicalMap[prefix] }
  }

  const blogMatch = rawHref.match(/\/blog\/(\d+)/)
  if (blogMatch) {
    return { kind: 'blog', id: blogMatch[1], canonicalUrl: `/blog/${blogMatch[1]}` }
  }

  return null
}

export function parseRakuenPage(doc: Document, url = '/rakuen/topiclist'): RakuenPageData {
  const user = parseUserProfile(doc)
  const filterState = parseFilterFromUrl(url)
  const listEl = doc.querySelector('#eden_tpc_list')

  if (!listEl) {
    return {
      isShellOnly: true,
      filterState,
      items: [],
      user,
    }
  }

  const items: RakuenTopicItem[] = []
  listEl.querySelectorAll('li.item_list, :scope > ul > li, :scope > li').forEach((li) => {
    const titleAnchor = li.querySelector<HTMLAnchorElement>('.inner a.title, .inner .title a, a.title')
      || li.querySelector<HTMLAnchorElement>('.inner a[href*="/rakuen/topic/"], .inner a[href^="/blog/"]')
      || li.querySelector<HTMLAnchorElement>('a[href*="/rakuen/topic/"], a[href^="/blog/"]')
    if (!titleAnchor)
      return

    const rakuenHref = titleAnchor.getAttribute('href') || ''
    const mapped = mapRakuenItemKindAndCanonical(li.getAttribute('id') || '', rakuenHref)
    if (!mapped)
      return

    const title = (titleAnchor.textContent || titleAnchor.getAttribute('title') || '').trim()
    if (!title)
      return

    const avatarAnchor = li.querySelector<HTMLAnchorElement>('a.avatar')
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue, span[style*="background-image"]')
    const imgEl = li.querySelector<HTMLImageElement>('img')
    const rawImg = imgEl?.getAttribute('src') || extractBgImageUrl(avatarSpan?.getAttribute('style'))
    const avatar = rawImg.includes('/pic/cover/')
      ? upgradeCoverUrl(rawImg, 'c')
      : upgradeAvatarUrl(rawImg)

    const authorId = (
      li.getAttribute('data-item-user')
      || avatarSpan?.getAttribute('data-user')
      || ''
    ).trim()
    const authorName = (avatarAnchor?.getAttribute('title') || '').trim()

    const greyText = (li.querySelector('.inner > small.grey, small.grey')?.textContent || '').trim()
    const repMatch = greyText.match(/\(\+(\d+)\)/)
    const replies = repMatch ? Number.parseInt(repMatch[1], 10) || 0 : 0

    const rowEl = li.querySelector('.inner .row, .row')
    const infoEl = li.querySelector('.inner p.info, .inner .info, p.info')
    const sourceAnchor = rowEl?.querySelector<HTMLAnchorElement>('a')
    const sourceTitle = (sourceAnchor?.textContent || '').trim()
    const sourceUrl = (sourceAnchor?.getAttribute('href') || '').trim()

    const timeRaw = (
      rowEl?.querySelector('small.time, .time')?.textContent
      || infoEl?.querySelector('small.time, .time')?.textContent
      || ''
    ).trim()
    const time = timeRaw.replace(/^\.+/, '').replace(/\s+/g, ' ').trim()

    items.push({
      uidKey: `${mapped.kind}_${mapped.id}`,
      kind: mapped.kind,
      id: mapped.id,
      title,
      rakuenHref: rakuenHref || mapped.canonicalUrl,
      canonicalUrl: mapped.canonicalUrl,
      avatar,
      authorId,
      authorName,
      replies,
      sourceTitle,
      sourceUrl,
      time,
    })
  })

  return {
    isShellOnly: false,
    filterState,
    items,
    user,
  }
}
