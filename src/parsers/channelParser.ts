/**
 * Bangumi 五大频道门户页纯函数 DOM 解析器 (`src/parsers/channelParser.ts`)
 *
 * 统一覆盖 `/anime` · `/book` · `/music` · `/game` · `/real`：
 * 1. 近期注目焦点 (`#columnSubjectBrowserA ul.featuredItems .mainItem`)；
 * 2. 频道深度日志 (`#entry_list .item`)；
 * 3. 友邻近期关注 (`ul.coversSmall li`)；
 * 4. 频道最新条目讨论 (`table.topic_list tr`)；
 * 5. 右侧全维度分类/来源/题材/平台/受众/地区/年份导航索引 (`#columnSubjectBrowserB .sideInner`)。
 */

import type {
  ChannelBlogItem,
  ChannelFacetGroup,
  ChannelFeaturedItem,
  ChannelFriendItem,
  ChannelPageData,
  ChannelSlug,
  ChannelTopicItem,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  normalizeUrl,
  parseSubjectIdFromHref,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

const CHANNEL_TITLES: Record<ChannelSlug, string> = {
  anime: '动画',
  book: '书籍',
  music: '音乐',
  game: '游戏',
  real: '三次元',
}

function inferChannelFromUrl(url: string, doc: Document): ChannelSlug {
  const m = url.match(/^\/?(anime|book|music|game|real)(?:$|[/?#])/)
  if (m)
    return m[1] as ChannelSlug
  const moreHref = doc.querySelector<HTMLAnchorElement>('#columnSubjectBrowserA ul.featuredItems h2.title a')?.getAttribute('href') || ''
  const m2 = moreHref.match(/^\/(anime|book|music|game|real)\//)
  if (m2)
    return m2[1] as ChannelSlug
  return 'anime'
}

export function parseChannelPage(doc: Document, url = '/anime'): ChannelPageData {
  const channel = inferChannelFromUrl(url, doc)
  const user = parseUserProfile(doc)

  // 1. 近期注目焦点
  const featuredSection = doc.querySelector('#columnSubjectBrowserA ul.featuredItems')
  const featuredWrap = featuredSection?.closest('.section') || doc.querySelector('#columnSubjectBrowserA .section')
  const trendingMoreAnchor = featuredSection?.querySelector<HTMLAnchorElement>('h2.title a')
    || featuredWrap?.querySelector<HTMLAnchorElement>('h2.title a.more, h2.title a')
  const trendingMoreUrl = trendingMoreAnchor?.getAttribute('href') || `/${channel}/browser?sort=trends`
  const trendingSubtitle = (
    featuredSection?.querySelector('h2.title small')?.textContent
    || featuredWrap?.querySelector('h2.title small')?.textContent
    || '根据最近 30 日标记'
  ).trim()

  const trending: ChannelFeaturedItem[] = []
  const seenTrending = new Set<string>()
  featuredSection?.querySelectorAll('.mainItem').forEach((item) => {
    const link = item.querySelector<HTMLAnchorElement>('a[href*="/subject/"]')
    const id = parseSubjectIdFromHref(link?.getAttribute('href'))
    if (!id || seenTrending.has(id))
      return
    seenTrending.add(id)

    const titleAnchor = item.querySelector<HTMLAnchorElement>('p.title a, a.title') || link
    const title = (
      titleAnchor?.textContent
      || link?.getAttribute('title')
      || ''
    ).trim()
    const bgStyle = item.querySelector('.image, .grid, [style*="background-image"]')?.getAttribute('style')
    const imgSrc = item.querySelector<HTMLImageElement>('img')?.getAttribute('src')
    const cover = upgradeCoverUrl(imgSrc || extractBgImageUrl(bgStyle))

    const watchersText = (item.querySelector('small.grey')?.textContent || '').trim()
    const cntMatch = watchersText.replace(/,/g, '').match(/(\d+)/)
    const watcherCount = cntMatch ? Number.parseInt(cntMatch[1], 10) || 0 : 0

    trending.push({
      id,
      title: title || `Subject #${id}`,
      cover,
      watchersText,
      watcherCount,
      url: `/subject/${id}`,
    })
  })

  // 2. 频道日志与长评
  const entryList = doc.querySelector('#entry_list')
  const blogSection = entryList?.closest('.section')
  const blogsMoreUrl = blogSection?.querySelector<HTMLAnchorElement>('h2.title a')?.getAttribute('href') || `/${channel}/blog`
  const blogs: ChannelBlogItem[] = []

  entryList?.querySelectorAll('.item').forEach((el) => {
    const titleLink = el.querySelector<HTMLAnchorElement>('.entry h2.title a, h2.title a')
      || el.querySelector<HTMLAnchorElement>('.entry a[href*="/blog/"]')
      || el.querySelector<HTMLAnchorElement>('a[href*="/blog/"]')
    const rawHref = titleLink?.getAttribute('href') || ''
    const blogMatch = rawHref.match(/\/blog\/(\d+)/)
    if (!blogMatch)
      return
    const id = blogMatch[1]
    const title = (
      titleLink?.textContent
      || titleLink?.getAttribute('title')
      || el.querySelector<HTMLAnchorElement>('.cover a[title]')?.getAttribute('title')
      || ''
    ).trim()

    const imgEl = el.querySelector<HTMLImageElement>('.cover img, img')
    const rawImg = imgEl?.getAttribute('src') || ''
    const cover = rawImg.includes('/pic/cover/')
      ? upgradeCoverUrl(rawImg)
      : normalizeUrl(rawImg)

    const excerpt = (el.querySelector('.content')?.textContent || '')
      .replace(/\(more\)\s*$/i, '')
      .replace(/\(\+\d+\)\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim()

    const timeBox = el.querySelector('.tools .time, .time')
    const authorLink = timeBox?.querySelector<HTMLAnchorElement>('a[href*="/user/"]')
    const subLink = timeBox?.querySelector<HTMLAnchorElement>('a[href*="/subject/"]')
    const replyLink = Array.from(timeBox?.querySelectorAll<HTMLAnchorElement>('a[href*="/blog/"]') || []).pop()

    const rawTimeBoxText = `${replyLink?.textContent || ''} ${timeBox?.textContent || ''}`
    const replyMatch = rawTimeBoxText.match(/(\d+)\s*回复|\(\+(\d+)\)/)
    const replies = replyMatch ? Number.parseInt(replyMatch[1] || replyMatch[2], 10) || 0 : 0

    // 提取相对发布时间文本（去掉作者名、条目名和回复数）
    let timeText = ''
    if (timeBox) {
      const parts = (timeBox.textContent || '')
        .split('·')
        .map(s => s.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
      for (const p of parts) {
        if (/前|昨天|今天|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}:\d{2}/.test(p) && !/回复|评论/.test(p)) {
          timeText = p
          break
        }
      }
    }

    const subjectHref = subLink?.getAttribute('href') || ''
    const subjectId = parseSubjectIdFromHref(subjectHref)

    blogs.push({
      id,
      title,
      url: `/blog/${id}`,
      cover,
      excerpt,
      authorName: (authorLink?.textContent || '').trim(),
      authorUrl: authorLink?.getAttribute('href') || '',
      subjectId,
      subjectTitle: (subLink?.textContent || '').trim(),
      subjectUrl: subjectId ? `/subject/${subjectId}` : subjectHref,
      time: timeText,
      replies,
    })
  })

  // 3. 友邻近期关注
  const friendWatch: ChannelFriendItem[] = []
  doc.querySelectorAll('#columnSubjectBrowserA ul.coversSmall > li').forEach((li) => {
    const subLink = li.querySelector<HTMLAnchorElement>('a[href*="/subject/"]')
    const subjectId = parseSubjectIdFromHref(subLink?.getAttribute('href'))
    if (!subjectId)
      return
    const subjectTitle = (subLink?.getAttribute('title') || '').trim()
    const imgSrc = li.querySelector<HTMLImageElement>('img')?.getAttribute('src')
    const cover = upgradeCoverUrl(imgSrc)

    const infoEl = li.querySelector('p.info') || li
    const friendLink = infoEl.querySelector<HTMLAnchorElement>('a[href^="/user/"]')
    const friendName = (friendLink?.textContent || '').trim()
    const friendUrl = friendLink?.getAttribute('href') || ''
    const action = (infoEl.textContent || '')
      .replace(subjectTitle, '')
      .replace(friendName, '')
      .replace(/\s+/g, ' ')
      .trim()

    friendWatch.push({
      subjectId,
      subjectTitle: subjectTitle || `Subject #${subjectId}`,
      cover,
      url: `/subject/${subjectId}`,
      friendName,
      friendUrl,
      action,
    })
  })

  // 4. 最新条目讨论
  const topics: ChannelTopicItem[] = []
  doc.querySelectorAll('#columnSubjectBrowserA table.topic_list tr').forEach((tr) => {
    const topicLink = tr.querySelector<HTMLAnchorElement>('a[href*="/subject/topic/"], a[href*="/topic/"]')
    const rawHref = topicLink?.getAttribute('href') || ''
    const topicMatch = rawHref.match(/\/subject\/topic\/(\d+)/)
    if (!topicMatch)
      return
    const id = topicMatch[1]
    const title = (topicLink?.textContent || topicLink?.getAttribute('title') || '').trim()

    const tds = tr.querySelectorAll('td')
    const firstTd = tds[0]
    const lastTd = tds[tds.length - 1]

    const replyMatch = (firstTd?.querySelector('small.grey')?.textContent || tr.textContent || '').match(/\(\+(\d+)\)/)
    const replies = replyMatch ? Number.parseInt(replyMatch[1], 10) || 0 : 0

    const subLink = tr.querySelector<HTMLAnchorElement>('.feed a[href*="/subject/"], a[href^="/subject/"]:not([href*="/topic/"])')
    const subjectId = parseSubjectIdFromHref(subLink?.getAttribute('href'))
    const subjectTitle = (subLink?.textContent || '').replace(/^["「『]|["」』]$/g, '').trim()

    const authorLink = tr.querySelector<HTMLAnchorElement>('a[href^="/user/"]')
    const date = (lastTd?.querySelector('small.grey')?.textContent || '').trim()

    topics.push({
      id,
      title,
      url: `/subject/topic/${id}`,
      replies,
      subjectId,
      subjectTitle,
      subjectUrl: subjectId ? `/subject/${subjectId}` : (subLink?.getAttribute('href') || ''),
      authorName: (authorLink?.textContent || '').trim(),
      authorUrl: authorLink?.getAttribute('href') || '',
      date,
    })
  })

  // 5. 右侧全维度分类与标签索引 (`#columnSubjectBrowserB .sideInner`)
  const facetGroups: ChannelFacetGroup[] = []
  const sideInner = doc.querySelector('#columnSubjectBrowserB .sideInner')
  if (sideInner) {
    let currentLabel = ''
    Array.from(sideInner.children).forEach((child) => {
      if (child.matches('h2.subtitle')) {
        currentLabel = (child.textContent || '').trim()
        return
      }
      if (!currentLabel || !child.matches('ul.grouped'))
        return
      const items: Array<{ label: string, href: string }> = []
      child.querySelectorAll<HTMLAnchorElement>('li > a').forEach((a) => {
        const label = (a.textContent || '').replace(/\s+/g, ' ').trim()
        const href = (a.getAttribute('href') || '').trim()
        if (!label || !href || href.startsWith('javascript:'))
          return
        if (label === '全部' && items.length === 0) {
          // 跳过每组首个冗余「全部」，顶栏已提供完整入口
          return
        }
        items.push({ label, href })
      })
      if (items.length > 0) {
        facetGroups.push({ label: currentLabel, items })
      }
    })
  }

  return {
    channel,
    title: CHANNEL_TITLES[channel],
    trendingSubtitle,
    trendingMoreUrl,
    trending,
    blogsMoreUrl,
    blogs,
    friendWatch,
    topics,
    facetGroups,
    user,
  }
}
