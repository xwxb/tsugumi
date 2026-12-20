/**
 * Bangumi 同源写操作与数据拉取服务层（无 UI 耦合）
 *
 * 职责：
 * 1. 同源免配置鉴权写操作（单集看过/想看/抛弃/撤销、看到第 N 集、条目收藏评价、书籍卷话步进）；
 * 2. 同源 HTML 拉取与 DOMParser 解析（首页 `/`、条目页 `/subject/:id`、全集 `/subject/:id/ep`、个人时间线 `/user/:uid/timeline`）；
 * 3. 公开 API 协同服务（搜索建议、7日放送补全、以及原站条目页偶发 500 时的 `api.bgm.tv/v0` 容灾读取）。
 */

import { buildSubjectFromPublicApi } from '~/parsers/subjectParser'
import type {
  BangumiEditFormData,
  CalendarSubject,
  CollectionState,
  EpStatus,
  SubjectPageData,
  TimelineFilterType,
  TopicReplyFormState,
  TopicReplyTargetMeta,
  UserProfile,
  WatchingSubject,
} from '~/types/bangumi'
import { extractBgImageUrl, parseSubjectIdFromHref, toLocalBangumiPath, upgradeCoverUrl } from '~/utils/url'

const REQ_TIMEOUT = 12000

async function fetchWithTimeout(input: string, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), REQ_TIMEOUT)
  try {
    const res = await fetch(input, {
      credentials: 'include',
      ...init,
      signal: ctrl.signal,
    })
    if (!res.ok)
      throw new Error(`HTTP ${res.status}`)
    return res
  }
  finally {
    clearTimeout(timer)
  }
}

/**
 * Bangumi 搜索页 (`/subject_search` / `/mono_search`) 依赖时间戳 Cookie `chii_searchDateLine`：
 * - 若缺失会返回空壳跳转页；
 * - 若时间戳与服务端当前秒数过近（差值 < 3s），原站会拦截报错「您在 秒内只能进行一次搜索」；
 * 因此将时间戳回拨 10 秒写入，既通过防爬校验又避免触发同秒冷却误伤。
 */
export function ensureBangumiSearchCookie() {
  if (typeof document === 'undefined')
    return
  try {
    const ts = Math.floor(Date.now() / 1000) - 10
    document.cookie = `chii_searchDateLine=${ts}; path=/; max-age=3600`
  }
  catch {
    // ignore in non-browser test env
  }
}

/**
 * 拉取同源页面并同时返回原始 HTML 与解析后的 Document（供需提取脚本内 `data_likes_list` 的讨论页使用）
 */
export async function fetchSameOriginHtmlAndDocument(
  pathOrUrl: string,
): Promise<{ doc: Document, rawHtml: string }> {
  if (pathOrUrl.includes('/subject_search') || pathOrUrl.includes('/mono_search')) {
    ensureBangumiSearchCookie()
  }
  const res = await fetchWithTimeout(pathOrUrl, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
    },
  })
  const rawHtml = await res.text()
  return {
    doc: new DOMParser().parseFromString(rawHtml, 'text/html'),
    rawHtml,
  }
}

/**
 * 拉取同源页面并解析为 Document
 */
export async function fetchSameOriginDocument(pathOrUrl: string): Promise<Document> {
  const { doc } = await fetchSameOriginHtmlAndDocument(pathOrUrl)
  return doc
}

/**
 * 以不携带登录 Cookie 的方式拉取公开页面（用于在已登录态下静默读取原站访客首页的五大频道精选 `#featuredItems`）
 */
export async function fetchGuestDocument(pathOrUrl: string): Promise<Document> {
  const res = await fetchWithTimeout(pathOrUrl, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
    },
  })
  const html = await res.text()
  return new DOMParser().parseFromString(html, 'text/html')
}

/**
 * 拉取用户个人时间线页面 Document (`/user/:uid/timeline`)
 */
export async function fetchUserTimelineDocument(
  userId: string,
  filterType: TimelineFilterType = 'all',
): Promise<Document> {
  const query = filterType === 'all' ? '' : `?type=${encodeURIComponent(filterType)}`
  return fetchSameOriginDocument(`/user/${encodeURIComponent(userId)}/timeline${query}`)
}

/**
 * 同步更新隐藏的原站 DOM 格子，确保随时点「切回原版」时状态完全一致
 */
export function syncNativeDomEpisode(epId: string, status: EpStatus) {
  const btn = document.getElementById(`prg_${epId}`)
  if (!btn)
    return
  btn.classList.remove('epBtnWatched', 'epBtnQueue', 'epBtnDrop', 'epBtnDropped', 'epBtnAir', 'epBtnNA')
  if (status === 'watched')
    btn.classList.add('epBtnWatched')
  else if (status === 'queue')
    btn.classList.add('epBtnQueue')
  else if (status === 'drop')
    btn.classList.add('epBtnDrop')
  else if (status === 'na')
    btn.classList.add('epBtnNA')
  else
    btn.classList.add('epBtnAir')
}

export async function updateEpisodeStatus(
  epId: string,
  targetStatus: 'watched' | 'queue' | 'drop' | 'remove',
  gh: string,
): Promise<void> {
  if (!gh)
    throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
  const url = `/subject/ep/${epId}/status/${targetStatus}?gh=${encodeURIComponent(gh)}&ajax=1`
  await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
  syncNativeDomEpisode(epId, targetStatus === 'remove' ? 'air' : targetStatus)
}

export async function updateEpisodeWatchedTill(
  targetEpId: string,
  epIdsFromStart: string[],
  gh: string,
): Promise<void> {
  if (!gh)
    throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
  const url = `/subject/ep/${targetEpId}/status/watched?gh=${encodeURIComponent(gh)}&ajax=1`
  const body = `ep_id=${encodeURIComponent(epIdsFromStart.join(','))}`
  await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body,
  })
  epIdsFromStart.forEach(id => syncNativeDomEpisode(id, 'watched'))
}

export async function updateSubjectCollection(
  subjectId: string,
  payload: CollectionState,
  gh: string,
): Promise<void> {
  if (!gh)
    throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
  if (!payload.interest)
    throw new Error('请选择收藏状态')

  const params = new URLSearchParams()
  params.set('referer', 'subject')
  params.set('interest', payload.interest)
  if (payload.rating >= 1 && payload.rating <= 10) {
    params.set('rating', String(payload.rating))
  }
  params.set('tags', payload.tags || '')
  params.set('comment', payload.comment || '')
  if (payload.privacy) {
    params.set('privacy', '1')
  }
  params.set('update', '保存')

  await fetchWithTimeout(`/subject/${subjectId}/interest/update?gh=${encodeURIComponent(gh)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: params.toString(),
  })
}

export async function removeSubjectCollection(subjectId: string, gh: string): Promise<void> {
  if (!gh)
    throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
  await fetchWithTimeout(`/subject/${subjectId}/remove?gh=${encodeURIComponent(gh)}`, {
    method: 'GET',
  })
}

/**
 * 在个人时间胶囊发布一条状态吐槽 (`/update/user/say`)
 */
export async function postTimelineSay(text: string, formhash: string): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed)
    throw new Error('请输入吐槽内容')
  if (!formhash)
    throw new Error('未检测到登录令牌，请先登录 Bangumi')

  const params = new URLSearchParams()
  params.set('say_input', trimmed)
  params.set('formhash', formhash)
  params.set('submit', '写好了')

  await fetchWithTimeout('/update/user/say', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body: params.toString(),
  })
}

/**
 * 删除单条个人时间线 (`/erase/tml/:id?gh=...&ajax=1`)
 */
export async function deleteTimelineItem(deleteUrlOrId: string, gh: string): Promise<void> {
  const raw = (deleteUrlOrId || '').trim()
  if (!raw)
    throw new Error('无效的时间线条目')

  let url = raw
  if (!raw.includes('/erase/tml/')) {
    const numId = raw.replace(/^tml_/, '')
    if (!/^\d+$/.test(numId))
      throw new Error('无法识别该时间线 ID')
    if (!gh)
      throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
    url = `/erase/tml/${numId}?gh=${encodeURIComponent(gh)}`
  }
  else if (!/[?&]gh=/.test(url)) {
    if (!gh)
      throw new Error('未检测到登录令牌 (gh)，请先登录 Bangumi')
    url = `${url}${url.includes('?') ? '&' : '?'}gh=${encodeURIComponent(gh)}`
  }

  if (!/[?&]ajax=1/.test(url)) {
    url = `${url}${url.includes('?') ? '&' : '?'}ajax=1`
  }

  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
  const rawText = await res.text()
  if (rawText.trim().startsWith('{')) {
    try {
      const json = JSON.parse(rawText) as { status?: string, message?: string }
      if (json.status && json.status !== 'ok') {
        throw new Error(json.message || '原站拒绝了本次删除请求')
      }
    }
    catch (err) {
      if (err instanceof Error && !err.message.includes('JSON'))
        throw err
    }
  }
}

/**
 * 回复单条时间线吐槽 (`/user/:uid/timeline/status/:id` 或 `/timeline/:id/ajax/reply`)
 */
export async function submitTimelineReply(
  formAction: string,
  formhash: string,
  content: string,
  inputName = 'content',
): Promise<void> {
  const trimmed = content.trim()
  if (!trimmed)
    throw new Error('请输入回复内容')
  if (!formAction || !formhash)
    throw new Error('未检测到回复表单或登录态，请先登录 Bangumi')

  const params = new URLSearchParams()
  params.set('formhash', formhash)
  params.set(inputName || 'content', trimmed)
  params.set('submit', '回复')

  const actionUrl = formAction.includes('ajax=1')
    ? formAction
    : `${formAction}${formAction.includes('?') ? '&' : '?'}ajax=1`

  const res = await fetchWithTimeout(actionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: params.toString(),
  })
  const rawText = await res.text()
  if (rawText.trim().startsWith('{')) {
    try {
      const json = JSON.parse(rawText) as { status?: string, message?: string }
      if (json.status && json.status !== 'ok') {
        throw new Error(json.message || '原站拒绝了本次回复请求')
      }
    }
    catch (err) {
      if (err instanceof Error && !err.message.includes('JSON'))
        throw err
    }
  }
}

/**
 * 发表讨论回帖或楼中楼子回复（兼容 `/ep`、`/group/topic`、`/subject/topic`、`/blog`、`/character`、`/person`）
 */
export async function submitBangumiReply(
  form: TopicReplyFormState,
  rawContent: string,
  target?: TopicReplyTargetMeta | null,
): Promise<void> {
  const text = rawContent.trim()
  if (!text)
    throw new Error('请输入回复内容')
  if (!form.canReply || !form.action || !form.formhash)
    throw new Error('未检测到回帖权限或登录态，请先登录 Bangumi')

  let finalContent = text
  if (target && target.subPostType === 1 && target.authorName) {
    const quoteSnippet = target.plainQuote ? ` 说: ${target.plainQuote}` : ''
    finalContent = `[quote][b]${target.authorName}[/b]${quoteSnippet}[/quote]\n${text}`
  }

  const params = new URLSearchParams()
  params.set('formhash', form.formhash)
  params.set('lastview', form.lastview || String(Math.floor(Date.now() / 1000)))
  params.set('content', finalContent)
  params.set('related_photo', '0')
  params.set('submit', 'submit')

  if (target) {
    params.set('topic_id', target.topicId)
    params.set('related', target.postId)
    params.set('sub_reply_uid', target.subReplyUid)
    params.set('post_uid', target.postUid)
  }

  const ajaxAction = `${form.action}${form.action.includes('?') ? '&' : '?'}ajax=1`
  const res = await fetchWithTimeout(ajaxAction, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: params.toString(),
  })

  // 原站 ajax=1 成功返回 {"status":"ok",...}，若频率限制或校验失败则返回 {"status":"error","message":...}
  const rawText = await res.text()
  if (rawText.trim().startsWith('{')) {
    try {
      const json = JSON.parse(rawText) as { status?: string, message?: string, timestamp?: number }
      if (json.status && json.status !== 'ok') {
        throw new Error(json.message || '原站拒绝了本次回复请求')
      }
      if (json.timestamp) {
        form.lastview = String(json.timestamp)
      }
    }
    catch (err) {
      if (err instanceof Error && err.message !== 'Unexpected token')
        throw err
    }
  }
}

/**
 * 切换楼层贴贴反应（对齐原站 `chiiLib.likes.req` 的 `&ajax=1` JSON 接口）
 * 原站成功时返回 `{ status: "ok", data: { [relatedId]: { ... } } }`，将其原样返回以便前端对齐互斥状态与人数
 */
export async function toggleBangumiLike(
  rawHref: string,
  fallbackGh = '',
): Promise<Record<string, unknown> | null> {
  if (!rawHref)
    throw new Error('无效的贴贴链接')
  let url = rawHref
  if (!/[?&]gh=/.test(url) && fallbackGh) {
    url = `${url}${url.includes('?') ? '&' : '?'}gh=${encodeURIComponent(fallbackGh)}`
  }
  if (!/[?&]ajax=1/.test(url)) {
    url = `${url}${url.includes('?') ? '&' : '?'}ajax=1`
  }
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
  const text = await res.text()
  if (text.trim().startsWith('{')) {
    const json = JSON.parse(text) as { status?: string, message?: string, data?: Record<string, unknown> }
    if (json.status && json.status !== 'ok') {
      throw new Error(json.message || '贴贴操作未生效')
    }
    return json.data && typeof json.data === 'object' ? json.data : null
  }
  return null
}

/**
 * 执行同源 GET 动作（如加为好友 `/connect/:id?gh=...` 或解除好友 `/disconnect/:id?gh=...`）
 */
export async function triggerSameOriginAction(href: string): Promise<void> {
  if (!href)
    throw new Error('无效的操作链接')
  await fetchWithTimeout(href, {
    method: 'GET',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
}

export async function updateSubjectBatchProgress(
  subjectId: string,
  watchedEps: number,
  watchedVols?: number,
): Promise<void> {
  const params = new URLSearchParams()
  params.set('watchedeps', String(watchedEps))
  if (watchedVols != null)
    params.set('watched_vols', String(watchedVols))

  await fetchWithTimeout(`/subject/set/watched/${subjectId}?ajax=1`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: params.toString(),
  })
}

async function fetchPublicJson<T>(url: string): Promise<T> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'TSUGUMI_FETCH_JSON', url })
      if (resp?.ok)
        return resp.data as T
    }
    catch {
      // fallback to direct fetch
    }
  }
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

/**
 * 当原站 `/subject/:id` 网页偶发 500 时，经由官方 `api.bgm.tv/v0` 组装条目页数据
 */
export async function fetchSubjectViaPublicApi(
  subjectId: string,
  fallbackUser: UserProfile,
  watchingTwin?: WatchingSubject,
): Promise<SubjectPageData> {
  const base = `https://api.bgm.tv/v0/subjects/${encodeURIComponent(subjectId)}`
  const [subject, persons, characters, relations, epResp] = await Promise.all([
    fetchPublicJson<any>(base),
    fetchPublicJson<any[]>(`${base}/persons`).catch(() => []),
    fetchPublicJson<any[]>(`${base}/characters`).catch(() => []),
    fetchPublicJson<any[]>(`${base}/subjects`).catch(() => []),
    fetchPublicJson<{ data?: any[] }>(
      `https://api.bgm.tv/v0/episodes?subject_id=${encodeURIComponent(subjectId)}&limit=100`,
    ).catch(() => ({ data: [] })),
  ])

  return buildSubjectFromPublicApi(
    subjectId,
    {
      subject,
      persons,
      characters,
      relations,
      episodes: epResp?.data || [],
    },
    fallbackUser,
    watchingTwin,
  )
}

export interface SearchResultItem {
  id: string
  title: string
  titleJp: string
  type: number
  typeLabel: string
  cover: string
  score?: number
}

const TYPE_LABELS: Record<number, string> = {
  1: '书籍',
  2: '动画',
  3: '音乐',
  4: '游戏',
  6: '三次元',
}

export async function searchBangumiSubjects(keyword: string, catType = ''): Promise<SearchResultItem[]> {
  const q = keyword.trim()
  if (!q)
    return []
  const typeQuery = catType ? `&type=${encodeURIComponent(catType)}` : ''
  const url = `https://api.bgm.tv/search/subject/${encodeURIComponent(q)}?responseGroup=small&max_results=10${typeQuery}`
  const data = await fetchPublicJson<{ list?: any[] }>(url)
  if (!Array.isArray(data?.list))
    return []
  return data.list.map(item => ({
    id: String(item.id),
    title: item.name_cn || item.name || `#${item.id}`,
    titleJp: item.name || '',
    type: Number(item.type) || 2,
    typeLabel: TYPE_LABELS[Number(item.type)] || '条目',
    cover: upgradeCoverUrl(item.images?.common || item.images?.large || item.images?.medium || ''),
    score: item.rating?.score,
  }))
}

const CALENDAR_WEEK_CLASSES: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
}

export function parseCalendarPageDocument(
  doc: Document,
  watchingIds: Set<string>,
): Record<number, CalendarSubject[]> {
  const map: Record<number, CalendarSubject[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
  doc.querySelectorAll('dl.week, li.week').forEach((block) => {
    let day = 0
    for (const [cls, num] of Object.entries(CALENDAR_WEEK_CLASSES)) {
      if (block.classList.contains(cls) || block.querySelector(`.${cls}`)) {
        day = num
        break
      }
    }
    if (!day)
      return

    block.querySelectorAll('ul.coverList > li').forEach((li) => {
      const link = li.querySelector<HTMLAnchorElement>('a[href^="/subject/"]')
      const id = parseSubjectIdFromHref(link?.getAttribute('href'))
      if (!id || map[day].some(item => item.id === id))
        return

      const cnTitle = (li.querySelector('.info p:first-child a, .nav')?.textContent || '').trim()
      const jpTitle = (li.querySelector('.info small a, .info p:nth-child(2) a')?.textContent || '').trim()
      const rawTitle = link?.getAttribute('title') || link?.getAttribute('data-original-title') || ''
      const fallbackParts = rawTitle.split(/<br\s*\/?>/i).map(x => x.replace(/<[^>]+>/g, '').trim())

      const bgCover = extractBgImageUrl((li as HTMLElement).getAttribute('style'))
        || extractBgImageUrl(li.querySelector<HTMLElement>('[style*="background"]')?.getAttribute('style'))
      const imgCover = li.querySelector<HTMLImageElement>('img')?.getAttribute('src') || ''

      map[day].push({
        id,
        title: cnTitle || fallbackParts[1] || jpTitle || fallbackParts[0] || `#${id}`,
        titleJp: jpTitle || fallbackParts[0] || '',
        cover: upgradeCoverUrl(bgCover || imgCover),
        following: watchingIds.has(id),
        weekday: day,
      })
    })
  })
  return map
}

export async function fetchFullCalendar(watchingIds: Set<string>): Promise<Record<number, CalendarSubject[]>> {
  const map: Record<number, CalendarSubject[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
  try {
    const raw = await fetchPublicJson<Array<{ weekday?: { id?: number }, items?: any[] }>>('https://api.bgm.tv/calendar')
    if (Array.isArray(raw)) {
      for (const dayBlock of raw) {
        const day = Number(dayBlock?.weekday?.id) || 0
        if (day < 1 || day > 7 || !Array.isArray(dayBlock.items))
          continue
        map[day] = dayBlock.items.map(it => ({
          id: String(it.id),
          title: it.name_cn || it.name || `#${it.id}`,
          titleJp: it.name || '',
          cover: upgradeCoverUrl(it.images?.common || it.images?.large || ''),
          score: typeof it.rating?.score === 'number' ? it.rating.score : undefined,
          following: watchingIds.has(String(it.id)),
          weekday: day,
        }))
      }
    }
  }
  catch {
    // 公开 API 不可达时降级到同源 /calendar 页面解析
  }

  const populatedDays = Object.values(map).filter(arr => arr.length > 0).length
  if (populatedDays >= 7)
    return map

  try {
    const calDoc = await fetchSameOriginDocument('/calendar')
    const htmlMap = parseCalendarPageDocument(calDoc, watchingIds)
    for (let d = 1; d <= 7; d++) {
      if (map[d].length === 0 && htmlMap[d].length > 0) {
        map[d] = htmlMap[d]
      }
    }
  }
  catch {
    // keep whatever we already got
  }
  return map
}

export interface NotifySummary {
  notifyCount: number
  pmCount: number
  totalCount: number
  ignoreAllUrl: string
}

/**
 * 拉取 Bangumi 原站实时电波提醒与站内短信未读数 (`/json/notify`)
 */
export async function fetchNotifySummary(): Promise<NotifySummary> {
  const res = await fetchWithTimeout('/json/notify', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
  const json = await res.json() as {
    count?: number | string
    notify_count?: number | string
    pm_count?: number | string
    notify_ignore_url?: string
  }
  const notifyCount = Number.parseInt(String(json?.notify_count ?? json?.count ?? 0), 10) || 0
  const pmCount = Number.parseInt(String(json?.pm_count ?? 0), 10) || 0
  return {
    notifyCount: Math.max(0, notifyCount),
    pmCount: Math.max(0, pmCount),
    totalCount: Math.max(0, notifyCount) + Math.max(0, pmCount),
    ignoreAllUrl: typeof json?.notify_ignore_url === 'string' && json.notify_ignore_url
      ? json.notify_ignore_url
      : '/erase/notify/all',
  }
}

/**
 * 解析 Bangumi 原站编辑页 (`/group/topic/:id/edit`、`/subject/topic/:id/edit`、`/blog/:id/edit`、`/xxx/reply/:id/edit`) 表单
 */
export function parseEditFormDocument(doc: Document, editUrl: string): BangumiEditFormData {
  const textarea = doc.querySelector<HTMLTextAreaElement>('form textarea[name="content"], form textarea[name="tpc_content"], form textarea')
  const form = textarea?.closest('form')
    || doc.querySelector<HTMLFormElement>('form[action*="/edit"], form[name="new_post"], form[name="new_comment"]')

  if (!form || !textarea) {
    const notice = (doc.querySelector('#colunmNotice .text, .message')?.textContent || '').replace(/\s+/g, ' ').trim()
    throw new Error(notice || '无法加载编辑表单，可能没有编辑权限或登录已过期')
  }

  const rawAction = (form.getAttribute('action') || '').trim()
  const action = rawAction ? toLocalBangumiPath(rawAction) : editUrl
  const contentFieldName = textarea.getAttribute('name') || 'content'
  const content = textarea.value || textarea.textContent || ''

  const titleInput = form.querySelector<HTMLInputElement>('input[name="title"]')
  const hasTitle = Boolean(titleInput)
  const title = titleInput?.value || ''

  const tagsInput = form.querySelector<HTMLInputElement>('input[name="tags"]')
  const hasTags = Boolean(tagsInput)
  const tags = tagsInput?.value || ''

  const publicRadios = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="public"][type="radio"]'))
  const publicSelect = form.querySelector<HTMLSelectElement>('select[name="public"]')
  let hasPublic = false
  let publicValue = '1'
  const publicOptions: Array<{ value: string, label: string }> = []

  if (publicRadios.length > 0) {
    hasPublic = true
    for (const r of publicRadios) {
      const val = r.value
      const labelEl = r.id ? form.querySelector<HTMLLabelElement>(`label[for="${r.id}"]`) : null
      const lbl = (labelEl?.textContent || r.nextSibling?.textContent || (val === '1' ? '公开' : '仅好友可见')).trim()
      publicOptions.push({ value: val, label: lbl })
      if (r.checked)
        publicValue = val
    }
  }
  else if (publicSelect) {
    hasPublic = true
    publicValue = publicSelect.value
    for (const opt of Array.from(publicSelect.options)) {
      publicOptions.push({ value: opt.value, label: (opt.textContent || opt.value).trim() })
    }
  }

  const submitBtn = form.querySelector<HTMLInputElement | HTMLButtonElement>('input[type="submit"][name], button[type="submit"][name]')
  const submitField = {
    name: submitBtn?.getAttribute('name') || 'submit',
    value: submitBtn?.getAttribute('value') || (submitBtn?.textContent || '').trim() || '修改',
  }

  const handledNames = new Set([contentFieldName, 'title', 'tags', 'public', submitField.name])
  const extraFields: Array<[string, string]> = []

  form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input[name], select[name], textarea[name]').forEach((el) => {
    const name = el.getAttribute('name') || ''
    if (!name || handledNames.has(name))
      return
    if (el instanceof HTMLInputElement) {
      const t = (el.type || 'text').toLowerCase()
      if (t === 'submit' || t === 'button' || t === 'reset' || t === 'file' || t === 'image')
        return
      if ((t === 'checkbox' || t === 'radio') && !el.checked)
        return
      extraFields.push([name, el.value])
    }
    else if (el instanceof HTMLSelectElement) {
      if (el.multiple) {
        Array.from(el.selectedOptions).forEach(o => extraFields.push([name, o.value]))
      }
      else {
        extraFields.push([name, el.value])
      }
    }
    else {
      extraFields.push([name, el.value])
    }
  })

  return {
    editUrl,
    action,
    hasTitle,
    title,
    contentFieldName,
    content,
    hasTags,
    tags,
    hasPublic,
    publicValue,
    publicOptions,
    submitField,
    extraFields,
  }
}

export async function fetchBangumiEditForm(editUrl: string): Promise<BangumiEditFormData> {
  const doc = await fetchSameOriginDocument(editUrl)
  return parseEditFormDocument(doc, editUrl)
}

export async function submitBangumiEditForm(
  form: BangumiEditFormData,
  updates: { title?: string, content: string, tags?: string, publicValue?: string },
): Promise<void> {
  const body = new URLSearchParams()
  for (const [k, v] of form.extraFields) {
    body.append(k, v)
  }
  if (form.hasTitle) {
    body.set('title', (updates.title ?? form.title).trim())
  }
  body.set(form.contentFieldName, updates.content)
  if (form.hasTags) {
    body.set('tags', (updates.tags ?? form.tags).trim())
  }
  if (form.hasPublic) {
    body.set('public', updates.publicValue ?? form.publicValue)
  }
  body.set(form.submitField.name, form.submitField.value)

  const res = await fetchWithTimeout(form.action, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Accept': 'text/html,application/xhtml+xml,*/*',
    },
    body: body.toString(),
  })
  const html = await res.text()
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const notice = (doc.querySelector('#colunmNotice .text')?.textContent || '').replace(/\s+/g, ' ').trim()
  if (notice && !/成功|完成|已修改|已保存|跳转/.test(notice)) {
    throw new Error(notice)
  }
}
