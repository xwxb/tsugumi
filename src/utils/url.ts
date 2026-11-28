/**
 * Bangumi URL、高清图源升级与接管路由匹配器
 */

export function normalizeUrl(raw: string | null | undefined): string {
  if (!raw)
    return ''
  const s = raw.trim()
  if (!s)
    return ''
  if (s.startsWith('//'))
    return `https:${s}`
  return s
}

export function upgradeCoverUrl(raw: string | null | undefined, size: 'c' | 'l' = 'l'): string {
  const url = normalizeUrl(raw)
  if (!url)
    return ''
  if (!url.includes('lain.bgm.tv'))
    return url
  return url
    .replace(/\/r\/\d+(?:x\d+)?\//, '/r/400/')
    .replace(/\/pic\/cover\/(?:s|m|g|c)\//, `/pic/cover/${size}/`)
}

export function upgradeAvatarUrl(raw: string | null | undefined): string {
  const url = normalizeUrl(raw)
  if (!url)
    return ''
  if (!url.includes('lain.bgm.tv'))
    return url
  return url
    .replace(/\/pic\/user\/(?:s|m)\//, '/pic/user/l/')
    .replace(/\/pic\/crt\/(?:s|g)\//, '/pic/crt/m/')
    .replace(/\/pic\/icon\/(?:s|m)\//, '/pic/icon/l/')
}

export function upgradePortraitUrl(raw: string | null | undefined): string {
  const url = normalizeUrl(raw)
  if (!url)
    return ''
  if (!url.includes('lain.bgm.tv'))
    return url
  return url
    .replace(/\/r\/\d+(?:x\d+)?\//, '/r/400/')
    .replace(/\/pic\/crt\/(?:s|g|m)\//, '/pic/crt/l/')
}

export function normalizeBgmAssetUrl(raw: string | null | undefined): string {
  const url = normalizeUrl(raw)
  if (!url)
    return ''
  if (url.startsWith('/img/')) {
    if (
      typeof window !== 'undefined'
      && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ) {
      return `https://bgm.tv${url}`
    }
    return url
  }
  return url
}

export function extractBgImageUrl(styleAttr: string | null | undefined): string {
  if (!styleAttr)
    return ''
  const m = styleAttr.match(/url\(['"]?(.*?)['"]?\)/i)
  return m ? m[1] : ''
}

export function parseSubjectIdFromHref(href: string | null | undefined): string {
  if (!href)
    return ''
  const m = href.match(/\/subject\/(\d+)(?:$|[/?#])/)
  return m ? m[1] : ''
}

/**
 * 判断主机名是否属于 Bangumi 三大主站镜像（排除 doujin / api / lain 等独立子站）
 */
export function isBangumiHost(hostname: string | null | undefined): boolean {
  if (!hostname)
    return false
  return /^(?:www\.)?(?:bgm\.tv|bangumi\.tv|chii\.in)$/i.test(hostname.trim())
}

/**
 * 将原站模板中硬编码的 `https://bgm.tv/...` 规范化为站内相对路径，
 * 避免用户在 `bangumi.tv` 或 `chii.in` 点击动态/底栏链接时跨站跳出导致掉登录。
 */
export function toLocalBangumiPath(rawHref: string | null | undefined): string {
  if (!rawHref)
    return ''
  const s = rawHref.trim()
  if (!s || s.startsWith('javascript:') || s.startsWith('#'))
    return s
  try {
    const u = new URL(s, 'https://bgm.tv')
    if (isBangumiHost(u.hostname)) {
      const cleanPath = u.pathname.replace(/^\/subject\/ep\/(\d+)(?=$|\/)/, '/ep/$1')
      return `${cleanPath}${u.search}${u.hash}`
    }
    return s
  }
  catch {
    return s
  }
}

export type MatchedTsugumiRoute =
  | { view: 'home' }
  | { view: 'subject', subjectId: string }
  | { view: 'channel', channel: 'anime' | 'book' | 'music' | 'game' | 'real', fullUrl: string }
  | { view: 'monoPortal', mode: 'overview' | 'character' | 'person', fullUrl: string }
  | { view: 'rakuen', fullUrl: string }
  | { view: 'browser', fullUrl: string }
  | { view: 'user', uid: string, fullUrl: string }
  | { view: 'mono', kind: 'character' | 'person', id: string, fullUrl: string }
  | { view: 'topic', kind: 'ep' | 'group-topic' | 'subject-topic' | 'blog', id: string, fullUrl: string }

/**
 * 判断某个路径是否属于当前 Tsugumi 接管的现代视图：
 * 1. 桌面 `/`
 * 2. 条目概览页 `/subject/:id`
 * 3. P1 排行榜 / 分类浏览 / 标签页 / 全站搜索页：
 *    - `/{anime|book|music|game|real}/browser...`
 *    - `/{anime|book|music|game|real}/chart`
 *    - `/{anime|book|music|game|real}/tag...`
 *    - `/subject_search/...` 与 `/mono_search/...`
 * 4. 个人主页（时光机）及全部一级子页面：
 *    - `/user/:uid`
 *    - `/{anime|book|music|game|real}/list/:uid[/{wish|collect|do|on_hold|dropped}]`
 *    - `/user/:uid/timeline`
 *    - `/user/:uid/mono[/{character|person}]`
 *    - `/user/:uid/blog[/tag/:tag]`
 *    - `/user/:uid/index[/collect]`
 *    - `/user/:uid/groups`
 *    - `/user/:uid/friends` · `/user/:uid/rev_friends`
 *    - `/user/:uid/wiki[/:sub]`
 */
export function matchTsugumiRoute(pathname: string, search = ''): MatchedTsugumiRoute | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/' || clean === '/index.html')
    return { view: 'home' }

  // P4a：五大频道门户首页 (`/anime` · `/book` · `/music` · `/game` · `/real`)
  const channelPortalMatch = clean.match(/^\/(anime|book|music|game|real)$/)
  if (channelPortalMatch) {
    return {
      view: 'channel',
      channel: channelPortalMatch[1] as 'anime' | 'book' | 'music' | 'game' | 'real',
      fullUrl: `${clean}${search || ''}`,
    }
  }

  // P4c：人物频道门户 (`/mono`) 与虚构角色/现实人物分类索引 (`/character` · `/person`)
  if (clean === '/mono') {
    return {
      view: 'monoPortal',
      mode: 'overview',
      fullUrl: `${clean}${search || ''}`,
    }
  }
  if (clean === '/character') {
    return {
      view: 'monoPortal',
      mode: 'character',
      fullUrl: `${clean}${search || ''}`,
    }
  }
  if (clean === '/person') {
    return {
      view: 'monoPortal',
      mode: 'person',
      fullUrl: `${clean}${search || ''}`,
    }
  }

  // P4b：超展开 (`/rakuen` · `/rakuen/topiclist`) 及超展开内嵌阅读旧链接归一化
  if (/^\/rakuen(?:\/topiclist)?$/.test(clean)) {
    return {
      view: 'rakuen',
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const rakuenTopicRedirect = clean.match(/^\/rakuen\/topic\/(group|subject|ep|crt|prsn)\/(\d+)$/)
  if (rakuenTopicRedirect) {
    const [, rkType, rkId] = rakuenTopicRedirect
    if (rkType === 'group')
      return { view: 'topic', kind: 'group-topic', id: rkId, fullUrl: `/group/topic/${rkId}` }
    if (rkType === 'subject')
      return { view: 'topic', kind: 'subject-topic', id: rkId, fullUrl: `/subject/topic/${rkId}` }
    if (rkType === 'ep')
      return { view: 'topic', kind: 'ep', id: rkId, fullUrl: `/ep/${rkId}` }
    if (rkType === 'crt')
      return { view: 'mono', kind: 'character', id: rkId, fullUrl: `/character/${rkId}` }
    if (rkType === 'prsn')
      return { view: 'mono', kind: 'person', id: rkId, fullUrl: `/person/${rkId}` }
  }

  const subMatch = clean.match(/^\/subject\/(\d+)$/)
  if (subMatch)
    return { view: 'subject', subjectId: subMatch[1] }

  if (
    /^\/(?:anime|book|music|game|real)\/(?:browser|chart|tag)(?:\/.*)?$/.test(clean)
    || /^\/(?:subject_search|mono_search)(?:\/.*)?$/.test(clean)
  ) {
    return {
      view: 'browser',
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const userListMatch = clean.match(
    /^\/(?:anime|book|music|game|real)\/list\/([^/?#]+)(?:\/(?:wish|collect|do|on_hold|dropped))?$/,
  )
  if (userListMatch) {
    return {
      view: 'user',
      uid: decodeURIComponent(userListMatch[1]),
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const userSpaceMatch = clean.match(
    /^\/user\/([^/?#]+)(?:\/(?:timeline|groups|friends|rev_friends|mono(?:\/(?:character|person))?|blog(?:\/tag\/[^/?#]+)?|index(?:\/collect)?|wiki(?:\/[^/?#]+)?))?$/,
  )
  if (userSpaceMatch) {
    return {
      view: 'user',
      uid: decodeURIComponent(userSpaceMatch[1]),
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  // P2：虚拟角色与现实人物及全部同源作品/声优/合作/相册/收藏子页
  const crtMatch = clean.match(/^\/character\/(\d+)(?:\/(?:album|collections))?$/)
  if (crtMatch) {
    return {
      view: 'mono',
      kind: 'character',
      id: crtMatch[1],
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const prsnMatch = clean.match(
    /^\/person\/(\d+)(?:\/(?:album|collabs|collections|works(?:\/voice(?:\/[a-z_]+)?|\/position\/\d+|\/[a-z_]+)?))?$/,
  )
  if (prsnMatch) {
    return {
      view: 'mono',
      kind: 'person',
      id: prsnMatch[1],
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  // P3：单集讨论楼、小组帖、条目讨论帖、日志长评独立页
  const epMatch = clean.match(/^\/(?:subject\/)?ep\/(\d+)$/)
  if (epMatch) {
    return {
      view: 'topic',
      kind: 'ep',
      id: epMatch[1],
      fullUrl: `/ep/${epMatch[1]}${search || ''}`,
    }
  }

  const grpTopicMatch = clean.match(/^\/group\/topic\/(\d+)$/)
  if (grpTopicMatch) {
    return {
      view: 'topic',
      kind: 'group-topic',
      id: grpTopicMatch[1],
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const subTopicMatch = clean.match(/^\/subject\/topic\/(\d+)$/)
  if (subTopicMatch) {
    return {
      view: 'topic',
      kind: 'subject-topic',
      id: subTopicMatch[1],
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  const blogMatch = clean.match(/^\/blog\/(\d+)$/)
  if (blogMatch) {
    return {
      view: 'topic',
      kind: 'blog',
      id: blogMatch[1],
      fullUrl: `${pathname || '/'}${search || ''}`,
    }
  }

  return null
}

/**
 * 根据收藏类别决定文案（动画=看 / 书籍=读 / 音乐=听 / 游戏=玩）
 */
export function getActionVerb(cat: string): string {
  if (cat === 'book')
    return '读'
  if (cat === 'music')
    return '听'
  if (cat === 'game')
    return '玩'
  return '看'
}
