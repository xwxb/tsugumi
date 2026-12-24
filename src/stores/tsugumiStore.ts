/**
 * Tsugumi 核心状态与个性化配置仓库 (`tsugumiStore.ts`)
 *
 * 管理范围：
 * 1. 路由与混合无感导航（首页 `/` ↔ 条目页 `/subject/:id` 秒切，原站偶发 500 自动启用 v0 API 容灾）；
 * 2. 双轨色彩协调引擎（若叶绿等预设 / 自定义取色 × 余韵联动 / 仅条目动态 / 全局固定）；
 * 3. 最近浏览条目足迹（`localStorage` 持久化最多 10 条，服务左侧悬浮轨历史面板）；
 * 4. 首页定制（在看「海报墙 / 紧凑胶片」切换、结构化网格密度、内置预设组件与个人时间线开关）；
 * 5. 条目页定制（全站评分显示/遮罩/隐藏、各区块默认展开/默认折叠/彻底隐藏）；
 * 6. Cherry Studio 式自定义 CSS 实时注入与原站同源免配置写操作同步。
 */

import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import {
  BANGUMI_LIKE_REACTIONS,
  buildBangumiLikeHref,
  normalizeLikeReactionsForPost,
  parseBrowserPage,
  parseChannelPage,
  parseFeatured,
  parseFullEpisodeListPage,
  parseHomePage,
  parseMonoPage,
  parseMonoPortalPage,
  parseRakuenPage,
  parseSubjectComments,
  parseSubjectPage,
  parseTopicPage,
  parseUserPage,
  parseUserProfile,
  parseTimelineStatusReplies,
  parseUserTimelinePage,
} from '~/parsers'
import {
  deleteTimelineItem,
  fetchFullCalendar,
  fetchGuestDocument,
  fetchNotifySummary,
  fetchSameOriginDocument,
  fetchSameOriginHtmlAndDocument,
  fetchSubjectViaPublicApi,
  fetchUserTimelineDocument,
  postTimelineSay,
  removeSubjectCollection,
  submitBangumiReply,
  submitTimelineReply,
  toggleBangumiLike,
  triggerSameOriginAction,
  updateEpisodeStatus,
  updateEpisodeWatchedTill,
  updateSubjectBatchProgress,
  updateSubjectCollection,
} from '~/services/bangumiApi'
import type {
  BrowserPageData,
  BrowserSubjectItem,
  ChannelPageData,
  ChannelSlug,
  CollectionState,
  CollectionStatusSlug,
  EpisodeItem,
  EpStatus,
  HistorySubjectItem,
  HomePageData,
  InterestType,
  MonoPageData,
  MonoPortalPageData,
  RakuenPageData,
  RakuenTopicItem,
  SubjectCategory,
  SubjectPageData,
  TimelineEntry,
  TimelineFilterType,
  TimelineRepliesData,
  TopicLikeReaction,
  TopicLikeTarget,
  TopicPageData,
  TopicReplyFormState,
  TopicReplyTargetMeta,
  UserCollectionItem,
  UserPageData,
  UserProfile,
  UserProfileBanner,
  WatchingSubject,
} from '~/types/bangumi'
import {
  buildThemeCssVars,
  type ColorHarmonyMode,
  type ColorSeed,
  extractCoverColorSeed,
  hexToColorSeed,
  PALETTE_PRESETS,
  type PresetPaletteId,
} from '~/utils/color'
import { getActionVerb, isBangumiHost, matchTsugumiRoute } from '~/utils/url'
import {
  createDefaultInstalledWidgets,
  getWidgetManifest,
  type InstalledWidget,
  normalizeInstalledWidgets,
  type PinnedSubjectEntry,
  type PinnedSubjectGroup,
  type WidgetId,
  type WidgetSize,
} from '~/widgets/registry'

const THEME_STORAGE_KEY = 'tsugumi:theme'
const DISABLED_STORAGE_KEY = 'tsugumi:use-native'
const NOTIFY_MODE_STORAGE_KEY = 'tsugumi:notify-mode'
const SETTINGS_STORAGE_KEY = 'tsugumi:settings:v2_4'
const PREV_SETTINGS_KEYS = ['tsugumi:settings:v2_3', 'tsugumi:settings:v2_2', 'tsugumi:settings:v2_1', 'tsugumi:settings:v2']
const HISTORY_STORAGE_KEY = 'tsugumi:history:v2'
const PIN_GROUPS_STORAGE_KEY = 'tsugumi:pin-groups:v1'
const MAX_HISTORY_ITEMS = 10

export type WatchingLayoutMode = 'poster' | 'compact' | 'carousel'
export type RandomEntryPosition = 'first' | 'hidden'
export type BrowserLayoutMode = 'cards' | 'rows' | 'grid' | 'compact'
export type UserCollectionLayoutMode = 'list' | 'grid' | 'compact'
export type UserOverviewSectionId = 'bio' | 'stats' | 'capsule' | 'blogsAndIndex' | 'social'
export type QuickRankChannel = 'anime' | 'book' | 'game' | 'music' | 'real'
export type SectionDisplayMode = 'open' | 'collapsed' | 'hidden'
export type ScoreDisplayMode = 'visible' | 'masked' | 'hidden'
export type NotifyDisplayMode = 'both' | 'bell' | 'ukagaka'
export type SubjectSectionId =
  | 'episodes'
  | 'summary'
  | 'tags'
  | 'staff'
  | 'characters'
  | 'relations'
  | 'comments'
  | 'reviews'

export interface PersistedSettings {
  paletteId: PresetPaletteId
  customHex: string
  harmonyMode: ColorHarmonyMode
  lastLinger: {
    id: string
    title: string
    seed: ColorSeed
  } | null
  watchingLayout: WatchingLayoutMode
  randomEntryPos: RandomEntryPosition
  browserLayout: BrowserLayoutMode
  userCollectionLayout: UserCollectionLayoutMode
  userOverviewSections: Record<UserOverviewSectionId, boolean>
  widgets: InstalledWidget[]
  scoreMode: ScoreDisplayMode
  zenMute: boolean
  notifyDisplayMode: NotifyDisplayMode
  subjectSections: Record<SubjectSectionId, SectionDisplayMode>
  customCss: string
}

export interface ToastMessage {
  id: number
  text: string
  kind: 'info' | 'success' | 'error'
}

function createDefaultSettings(): PersistedSettings {
  return {
    paletteId: 'wakaba',
    customHex: '#78A355',
    harmonyMode: 'linger',
    lastLinger: null,
    watchingLayout: 'poster',
    randomEntryPos: 'first',
    browserLayout: 'cards',
    userCollectionLayout: 'list',
    userOverviewSections: {
      bio: true,
      stats: true,
      capsule: true,
      blogsAndIndex: true,
      social: true,
    },
    widgets: createDefaultInstalledWidgets(),
    scoreMode: 'visible',
    zenMute: false,
    notifyDisplayMode: 'both',
    subjectSections: {
      episodes: 'open',
      summary: 'open',
      tags: 'open',
      staff: 'open',
      characters: 'open',
      relations: 'open',
      comments: 'open',
      reviews: 'open',
    },
    customCss: '',
  }
}

function loadPersistedSettings(): PersistedSettings {
  const defaults = createDefaultSettings()
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) {
      // 平滑继承旧版配色、在看视图与条目页偏好，同时应用新版 1/3 预设插件桌面布局
      for (const prevKey of PREV_SETTINGS_KEYS) {
        const legacyRaw = localStorage.getItem(prevKey)
        if (!legacyRaw)
          continue
        const legacy = JSON.parse(legacyRaw)
        const migratedSections = { ...defaults.subjectSections }
        if (legacy.subjectSections && typeof legacy.subjectSections === 'object') {
          for (const k of Object.keys(migratedSections) as SubjectSectionId[]) {
            if (legacy.subjectSections[k] === 'hidden') {
              migratedSections[k] = 'hidden'
            }
          }
        }
        return {
          ...defaults,
          paletteId: legacy.paletteId || defaults.paletteId,
          customHex: legacy.customHex || defaults.customHex,
          harmonyMode: legacy.harmonyMode || defaults.harmonyMode,
          lastLinger: legacy.lastLinger || null,
          watchingLayout: legacy.watchingLayout === 'compact' ? 'compact' : (legacy.watchingLayout === 'carousel' ? 'carousel' : 'poster'),
          randomEntryPos: legacy.randomEntryPos === 'hidden' ? 'hidden' : 'first',
          browserLayout: (legacy.browserLayout === 'grid' || legacy.browserLayout === 'compact')
            ? legacy.browserLayout
            : 'cards',
          userCollectionLayout: legacy.userCollectionLayout || defaults.userCollectionLayout,
          userOverviewSections: {
            ...defaults.userOverviewSections,
            ...(legacy.userOverviewSections || {}),
          },
          widgets: legacy.widgets ? normalizeInstalledWidgets(legacy.widgets) : defaults.widgets,
          scoreMode: legacy.scoreMode || defaults.scoreMode,
          zenMute: Boolean(legacy.zenMute),
          subjectSections: migratedSections,
          customCss: legacy.customCss || '',
        }
      }
      return defaults
    }
    const parsed = JSON.parse(raw)
    const validPos: RandomEntryPosition = parsed.randomEntryPos === 'hidden'
      ? 'hidden'
      : 'first'
    const validUserColLayout: UserCollectionLayoutMode = (
      parsed.userCollectionLayout === 'grid' || parsed.userCollectionLayout === 'compact' || parsed.userCollectionLayout === 'list'
    )
      ? parsed.userCollectionLayout
      : defaults.userCollectionLayout
    const validBrowserLayout: BrowserLayoutMode = (
      parsed.browserLayout === 'cards'
      || parsed.browserLayout === 'rows'
      || parsed.browserLayout === 'grid'
      || parsed.browserLayout === 'compact'
    )
      ? parsed.browserLayout
      : 'cards'
    return {
      ...defaults,
      ...parsed,
      randomEntryPos: validPos,
      notifyDisplayMode: (parsed.notifyDisplayMode === 'bell' || parsed.notifyDisplayMode === 'ukagaka' || parsed.notifyDisplayMode === 'both')
        ? parsed.notifyDisplayMode
        : defaults.notifyDisplayMode,
      browserLayout: validBrowserLayout,
      userCollectionLayout: validUserColLayout,
      userOverviewSections: {
        ...defaults.userOverviewSections,
        ...(parsed.userOverviewSections || {}),
      },
      widgets: normalizeInstalledWidgets(parsed.widgets),
      subjectSections: {
        ...defaults.subjectSections,
        ...(parsed.subjectSections || {}),
      },
    }
  }
  catch {
    return defaults
  }
}

function loadHistory(): HistorySubjectItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!raw)
      return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.slice(0, MAX_HISTORY_ITEMS) : []
  }
  catch {
    return []
  }
}

function createDefaultPinGroups(): PinnedSubjectGroup[] {
  return [
    { id: 'often', name: '常逛', items: [] },
    { id: 'backlog', name: '待补', items: [] },
  ]
}

function loadPinGroups(): PinnedSubjectGroup[] {
  try {
    const raw = localStorage.getItem(PIN_GROUPS_STORAGE_KEY)
    if (!raw)
      return createDefaultPinGroups()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0)
      return createDefaultPinGroups()
    const cleaned: PinnedSubjectGroup[] = []
    for (const g of parsed) {
      if (!g || typeof g !== 'object' || !g.id || !g.name)
        continue
      const items: PinnedSubjectEntry[] = Array.isArray(g.items)
        ? g.items
            .filter((it: any) => it && typeof it.id === 'string' && typeof it.title === 'string')
            .map((it: any) => ({
              id: String(it.id),
              title: String(it.title),
              cover: typeof it.cover === 'string' ? it.cover : '',
              subtitle: typeof it.subtitle === 'string' ? it.subtitle : undefined,
            }))
        : []
      cleaned.push({ id: String(g.id), name: String(g.name).slice(0, 14), items })
    }
    return cleaned.length > 0 ? cleaned : createDefaultPinGroups()
  }
  catch {
    return createDefaultPinGroups()
  }
}

export const useTsugumiStore = defineStore('tsugumi', () => {
  const isDevMock = ref(false)
  const devBrowserResolver = ref<((url: string) => BrowserPageData) | null>(null)
  const devUserResolver = ref<((url: string) => UserPageData) | null>(null)
  const devMonoResolver = ref<((url: string) => MonoPageData) | null>(null)
  const devTopicResolver = ref<((url: string) => TopicPageData) | null>(null)
  const devChannelResolver = ref<((channel: ChannelSlug) => ChannelPageData) | null>(null)
  const devMonoPortalResolver = ref<((url: string) => MonoPortalPageData) | null>(null)
  const devRakuenResolver = ref<((url: string) => RakuenPageData) | null>(null)
  const useNativeUI = ref(localStorage.getItem(DISABLED_STORAGE_KEY) === '1')
  const initialDocumentPath = typeof window !== 'undefined'
    ? `${window.location.pathname}${window.location.search}`
    : ''
  const isDark = ref(resolveInitialDark())

  const currentView = ref<'home' | 'subject' | 'channel' | 'monoPortal' | 'rakuen' | 'browser' | 'user' | 'mono' | 'topic'>('home')
  const currentSubjectId = ref('')
  const pendingSubjectAnchor = ref<'comments' | ''>('')
  const pendingPostHash = ref<string>('')
  const currentChannel = ref<ChannelSlug>('anime')
  const currentMonoPortalUrl = ref('/mono')
  const currentRakuenUrl = ref('/rakuen/topiclist')
  const currentBrowserUrl = ref('')
  const currentUserUrl = ref('')
  const currentUserUid = ref('')
  const currentMonoUrl = ref('')
  const currentTopicUrl = ref('')
  const isNavigating = ref(false)
  const channelLoading = ref(false)
  const monoPortalLoading = ref(false)
  const rakuenLoading = ref(false)
  const browserLoading = ref(false)
  const userLoading = ref(false)
  const monoLoading = ref(false)
  const topicLoading = ref(false)
  const searchOpen = ref(false)
  const settingsOpen = ref(false)
  const editModal = ref<{
    open: boolean
    label: string
    editUrl: string
    scope: 'topic' | 'mono'
    pageUrl: string
  }>({
    open: false,
    label: '',
    editUrl: '',
    scope: 'topic',
    pageUrl: '',
  })
  const historyOpen = ref(false)
  const widgetEditMode = ref(false)
  const widgetCatalogOpen = ref(false)

  const settings = reactive<PersistedSettings>(loadPersistedSettings())
  const subjectHistory = ref<HistorySubjectItem[]>(loadHistory())
  const pinGroups = ref<PinnedSubjectGroup[]>(loadPinGroups())
  const activePinGroupId = ref<string>(pinGroups.value[0]?.id || 'often')

  const homeData = ref<HomePageData | null>(null)
  const sessionUser = ref<UserProfile | null>(null)
  const subjectCache = ref<Record<string, SubjectPageData>>({})
  const channelCache = ref<Partial<Record<ChannelSlug, ChannelPageData>>>({})
  const monoPortalCache = ref<Record<string, MonoPortalPageData>>({})
  const rakuenCache = ref<Record<string, RakuenPageData>>({})
  const browserCache = ref<Record<string, BrowserPageData>>({})
  const userCache = ref<Record<string, UserPageData>>({})
  const monoCache = ref<Record<string, MonoPageData>>({})
  const topicCache = ref<Record<string, TopicPageData>>({})
  const userBannerMetaCache = ref<Record<string, Partial<UserProfileBanner>>>({})
  const activeCoverSeed = ref<ColorSeed>({ hue: 95, sat: 35 })

  // 个人时间线状态（按筛选维度缓存）
  const myTimelineFilter = ref<TimelineFilterType>('all')
  const myTimelineCache = ref<Partial<Record<TimelineFilterType, TimelineEntry[]>>>({})
  const myTimelineLoading = ref(false)
  const myTimelineError = ref('')

  // 频道高分榜预设组件状态（复用 browserCache）
  const quickRankChannel = ref<QuickRankChannel>('anime')
  const quickRankLoading = ref(false)

  // 「想看漫游」待机随机组件数据缓存（按频道缓存用户 `/list/:uid/wish` 条目）
  const wishChannel = ref<QuickRankChannel>('anime')
  const wishCache = ref<Partial<Record<QuickRankChannel, UserCollectionItem[]>>>({})
  const wishLoading = ref(false)
  const wishError = ref('')

  const toasts = ref<ToastMessage[]>([])
  let toastSeq = 1

  const liveNotifyCount = ref<number | null>(null)
  const livePmCount = ref<number>(0)
  let notifyPollTimer: ReturnType<typeof setInterval> | null = null
  let notifyVisibilityBound = false

  watch(
    settings,
    (val) => {
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(val))
        localStorage.setItem(NOTIFY_MODE_STORAGE_KEY, val.notifyDisplayMode)
      }
      catch {
        // ignore quota errors
      }
    },
    { deep: true },
  )

  watch(
    () => settings.notifyDisplayMode,
    () => {
      syncDocumentFlags()
    },
  )

  watch(
    pinGroups,
    (val) => {
      try {
        localStorage.setItem(PIN_GROUPS_STORAGE_KEY, JSON.stringify(val))
      }
      catch {
        // ignore quota errors
      }
    },
    { deep: true },
  )

  watch(
    currentView,
    (view) => {
      if (view !== 'home') {
        widgetEditMode.value = false
        widgetCatalogOpen.value = false
      }
    },
  )

  const activeSubject = computed<SubjectPageData | null>(() => {
    if (!currentSubjectId.value)
      return null
    return subjectCache.value[currentSubjectId.value] || null
  })

  const activeBrowser = computed<BrowserPageData | null>(() => {
    if (!currentBrowserUrl.value)
      return null
    return browserCache.value[currentBrowserUrl.value] || null
  })

  const activeUserPage = computed<UserPageData | null>(() => {
    if (!currentUserUrl.value)
      return null
    return userCache.value[currentUserUrl.value] || null
  })

  const activeMonoPage = computed<MonoPageData | null>(() => {
    if (!currentMonoUrl.value)
      return null
    return monoCache.value[currentMonoUrl.value] || null
  })

  const activeTopicPage = computed<TopicPageData | null>(() => {
    if (!currentTopicUrl.value)
      return null
    return topicCache.value[currentTopicUrl.value] || null
  })

  const activeChannelPage = computed<ChannelPageData | null>(() => {
    return channelCache.value[currentChannel.value] || null
  })

  const activeMonoPortalPage = computed<MonoPortalPageData | null>(() => {
    return monoPortalCache.value[currentMonoPortalUrl.value] || null
  })

  const activeRakuenPage = computed<RakuenPageData | null>(() => {
    return rakuenCache.value[currentRakuenUrl.value] || null
  })

  function rememberSessionUser(candidate?: UserProfile | null): UserProfile | null {
    if (!candidate || (!candidate.id && !candidate.gh))
      return sessionUser.value
    const prev = sessionUser.value
    const mergedId = candidate.id || prev?.id || ''
    const mergedName = (candidate.name && candidate.name !== '访客' && candidate.name !== mergedId)
      ? candidate.name
      : (prev?.name && prev.name !== '访客' ? prev.name : (candidate.name || mergedId || 'Bangumi 用户'))
    sessionUser.value = {
      id: mergedId,
      name: mergedName,
      avatar: candidate.avatar || prev?.avatar || '',
      url: mergedId ? `/user/${encodeURIComponent(mergedId)}` : (candidate.url || prev?.url || '/login'),
      isLoggedIn: Boolean(candidate.isLoggedIn || prev?.isLoggedIn || mergedId),
      gh: candidate.gh || prev?.gh || '',
      notifyCount: candidate.notifyCount || prev?.notifyCount || 0,
    }
    return sessionUser.value
  }

  const activeUser = computed<UserProfile>(() => {
    const viewCandidate = currentView.value === 'home'
      ? homeData.value?.user
      : currentView.value === 'subject'
        ? activeSubject.value?.user
        : currentView.value === 'channel'
          ? activeChannelPage.value?.user
          : currentView.value === 'monoPortal'
            ? activeMonoPortalPage.value?.user
            : currentView.value === 'rakuen'
              ? activeRakuenPage.value?.user
              : currentView.value === 'browser'
                ? activeBrowser.value?.user
                : currentView.value === 'user'
                  ? activeUserPage.value?.user
                  : currentView.value === 'mono'
                    ? activeMonoPage.value?.user
                    : activeTopicPage.value?.user

    const fallback = sessionUser.value
      || [
        homeData.value?.user,
        activeSubject.value?.user,
        activeChannelPage.value?.user,
        activeMonoPortalPage.value?.user,
        activeRakuenPage.value?.user,
        activeBrowser.value?.user,
        activeUserPage.value?.user,
        activeMonoPage.value?.user,
        activeTopicPage.value?.user,
      ].find(u => u?.id || u?.isLoggedIn)

    if (viewCandidate?.id) {
      return {
        ...viewCandidate,
        name: (viewCandidate.name && viewCandidate.name !== viewCandidate.id)
          ? viewCandidate.name
          : (fallback?.name && fallback.name !== '访客' ? fallback.name : viewCandidate.name),
        avatar: viewCandidate.avatar || fallback?.avatar || '',
        gh: viewCandidate.gh || fallback?.gh || '',
      }
    }

    if (fallback?.id || fallback?.isLoggedIn) {
      return {
        ...fallback,
        gh: viewCandidate?.gh || fallback.gh || '',
      }
    }

    return viewCandidate || {
      id: '',
      name: '访客',
      avatar: '',
      url: '/login',
      isLoggedIn: false,
      gh: '',
      notifyCount: 0,
    }
  })

  // 用户选定的基准色种（预设若叶绿等 / 自定义 Hex）
  const baseSeed = computed<ColorSeed>(() => {
    if (settings.paletteId === 'custom') {
      return hexToColorSeed(settings.customHex)
    }
    const found = PALETTE_PRESETS.find(p => p.id === settings.paletteId)
    return found ? found.seed : PALETTE_PRESETS[0].seed
  })

  // 主页生效色种：余韵联动模式下，若浏览过条目则延续上一条目的柔和色相，否则取基准色
  const effectiveHomeSeed = computed<ColorSeed>(() => {
    if (settings.harmonyMode === 'linger' && settings.lastLinger?.seed) {
      return settings.lastLinger.seed
    }
    return baseSeed.value
  })

  // 条目页生效色种：全局固定模式下跟随主页基准色，其余模式跟随当前条目封面提取色
  const effectiveSubjectSeed = computed<ColorSeed>(() => {
    if (settings.harmonyMode === 'fixed') {
      return baseSeed.value
    }
    return activeCoverSeed.value
  })

  const themeStyleVars = computed<Record<string, string>>(() => {
    return buildThemeCssVars(effectiveHomeSeed.value, effectiveSubjectSeed.value, isDark.value)
  })

  const activeMyTimeline = computed<TimelineEntry[]>(() => {
    return myTimelineCache.value[myTimelineFilter.value] || []
  })

  const activeQuickRankItems = computed<BrowserSubjectItem[]>(() => {
    const url = `/${quickRankChannel.value}/browser?sort=rank`
    return browserCache.value[url]?.items || []
  })

  const activeWishList = computed<UserCollectionItem[]>(() => {
    return wishCache.value[wishChannel.value] || []
  })

  function isWidgetInstalled(id: WidgetId): boolean {
    return settings.widgets.some(w => w.id === id)
  }

  function resolveInitialDark(): boolean {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark')
      return true
    return false
  }

  const notifyBadgeCount = computed(() => {
    const baseNotify = liveNotifyCount.value !== null ? liveNotifyCount.value : activeUser.value.notifyCount
    return Math.max(0, baseNotify) + Math.max(0, livePmCount.value)
  })

  const showNotifyBell = computed(() => {
    return settings.notifyDisplayMode === 'both' || settings.notifyDisplayMode === 'bell'
  })

  const notifyTooltip = computed(() => {
    const nCount = liveNotifyCount.value !== null ? liveNotifyCount.value : activeUser.value.notifyCount
    const pCount = livePmCount.value
    if (nCount <= 0 && pCount <= 0)
      return '电波提醒'
    const parts: string[] = []
    if (nCount > 0)
      parts.push(`${nCount} 条电波提醒`)
    if (pCount > 0)
      parts.push(`${pCount} 条站内短信`)
    return parts.join(' · ')
  })

  async function refreshNotifyStatus() {
    if (isDevMock.value || useNativeUI.value || !activeUser.value.isLoggedIn)
      return
    try {
      const summary = await fetchNotifySummary()
      liveNotifyCount.value = summary.notifyCount
      livePmCount.value = summary.pmCount
      if (sessionUser.value) {
        sessionUser.value = {
          ...sessionUser.value,
          notifyCount: summary.notifyCount,
        }
      }
    }
    catch {
      // ignore transient network errors
    }
  }

  function startNotifyPolling() {
    if (isDevMock.value || useNativeUI.value)
      return
    refreshNotifyStatus()
    if (!notifyPollTimer && typeof window !== 'undefined') {
      notifyPollTimer = setInterval(() => {
        if (document.visibilityState === 'visible')
          refreshNotifyStatus()
      }, 90_000)
    }
    if (!notifyVisibilityBound && typeof document !== 'undefined') {
      notifyVisibilityBound = true
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible')
          refreshNotifyStatus()
      })
    }
  }

  function syncDocumentFlags() {
    const root = document.documentElement
    root.setAttribute('data-tsu-theme', isDark.value ? 'dark' : 'light')
    const route = matchTsugumiRoute(window.location.pathname, window.location.search)
    const shouldTakeover = isDevMock.value || (Boolean(route) && !useNativeUI.value)
    root.classList.toggle('tsugumi-takeover', shouldTakeover)
    const showUkagaka = shouldTakeover && (settings.notifyDisplayMode === 'both' || settings.notifyDisplayMode === 'ukagaka')
    root.classList.toggle('tsugumi-show-ukagaka', showUkagaka)
  }

  function toggleTheme() {
    isDark.value = !isDark.value
    localStorage.setItem(THEME_STORAGE_KEY, isDark.value ? 'dark' : 'light')
    syncDocumentFlags()
  }

  function setDark(val: boolean) {
    isDark.value = val
    localStorage.setItem(THEME_STORAGE_KEY, val ? 'dark' : 'light')
    syncDocumentFlags()
  }

  function clearLingerAccent() {
    settings.lastLinger = null
    pushToast('已恢复基准主题色', 'info')
  }

  function setUseNativeUI(val: boolean) {
    useNativeUI.value = val
    if (val) {
      localStorage.setItem(DISABLED_STORAGE_KEY, '1')
      if (!isDevMock.value && typeof window !== 'undefined') {
        const currentPath = `${window.location.pathname}${window.location.search}`
        if (currentPath !== initialDocumentPath) {
          window.location.reload()
          return
        }
      }
      syncDocumentFlags()
      return
    }
    localStorage.removeItem(DISABLED_STORAGE_KEY)
    syncDocumentFlags()
    hydrateFromLocation(`${window.location.pathname}${window.location.search}${window.location.hash || ''}`, false)
  }

  function pushToast(text: string, kind: ToastMessage['kind'] = 'info') {
    const id = toastSeq++
    toasts.value.push({ id, text, kind })
    setTimeout(() => {
      toasts.value = toasts.value.filter(t => t.id !== id)
    }, 2600)
  }

  /**
   * 记录条目浏览历史（最多保留 10 条）并实时提炼封面色种同步给余韵联动
   */
  async function syncSubjectCoverAndHistory(sub: SubjectPageData) {
    const title = sub.titleCn || sub.titleJp || `#${sub.id}`
    // 先立即写入历史列表保证交互零延迟
    const upsertHistory = (seed?: ColorSeed) => {
      const item: HistorySubjectItem = {
        id: sub.id,
        title,
        titleJp: sub.titleJp,
        cover: sub.cover,
        typeTag: sub.typeTag || sub.category.toUpperCase(),
        hue: seed?.hue,
        sat: seed?.sat,
        visitedAt: Date.now(),
      }
      const next = [item, ...subjectHistory.value.filter(h => h.id !== sub.id)].slice(0, MAX_HISTORY_ITEMS)
      subjectHistory.value = next
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next))
      }
      catch {
        // ignore
      }
    }

    upsertHistory()
    const seed = await extractCoverColorSeed(sub.cover, sub.id)
    if (currentSubjectId.value === sub.id) {
      activeCoverSeed.value = seed
    }
    settings.lastLinger = { id: sub.id, title, seed }
    upsertHistory(seed)
  }

  function removeHistoryItem(id: string) {
    subjectHistory.value = subjectHistory.value.filter(h => h.id !== id)
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(subjectHistory.value))
    }
    catch {
      // ignore
    }
  }

  function clearSubjectHistory() {
    subjectHistory.value = []
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY)
    }
    catch {
      // ignore
    }
    pushToast('已清空浏览历史', 'info')
  }

  /**
   * 异步拉取当前登录用户的个人时间线 (`/user/:uid/timeline`)
   */
  async function loadPersonalTimeline(filter: TimelineFilterType = myTimelineFilter.value, force = false) {
    myTimelineFilter.value = filter
    if (isDevMock.value)
      return

    const uid = activeUser.value.id || homeData.value?.user.id
    if (!uid) {
      myTimelineError.value = '登录后即可查看个人时间线'
      return
    }

    if (!force && myTimelineCache.value[filter]?.length) {
      return
    }

    myTimelineLoading.value = true
    myTimelineError.value = ''
    try {
      const doc = await fetchUserTimelineDocument(uid, filter)
      const parsed = parseUserTimelinePage(doc, activeUser.value, {
        gh: activeUser.value.gh,
        viewerId: activeUser.value.id,
        isSelf: true,
      })
      myTimelineCache.value = {
        ...myTimelineCache.value,
        [filter]: parsed.items,
      }
    }
    catch (err: any) {
      myTimelineError.value = `时间线加载失败 (${err?.message || 'network'})`
    }
    finally {
      myTimelineLoading.value = false
    }
  }

  let calendarEnriching = false

  async function enrichHomeCalendarIfNeeded() {
    if (!homeData.value || isDevMock.value || calendarEnriching)
      return
    // 原站首页 ul.calendarMini 仅渲染今明两天，周末两天合计常超过 35 部；
    // 必须按「7 天是否都已有数据」而非总条目数判断是否需要补全整周放送表。
    const populatedDays = Object.values(homeData.value.calendar).filter(arr => arr.length > 0).length
    if (populatedDays >= 7)
      return
    calendarEnriching = true
    try {
      const watchingIds = new Set(homeData.value.watching.map(w => w.id))
      const fullCal = await fetchFullCalendar(watchingIds)
      const fetchedTotal = Object.values(fullCal).reduce((acc, arr) => acc + arr.length, 0)
      if (fetchedTotal > 0 && homeData.value) {
        const merged: Record<number, typeof homeData.value.calendar[number]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
        for (let d = 1; d <= 7; d++) {
          merged[d] = fullCal[d]?.length ? fullCal[d] : (homeData.value.calendar[d] || [])
        }
        homeData.value.calendar = merged
      }
    }
    catch {
      // keep DOM calendar
    }
    finally {
      calendarEnriching = false
    }
  }

  /**
   * 登录态原站首页 DOM 不含 `#featuredItems`，按需静默拉取公开首页提取五大频道（动画/书籍/游戏/音乐/三次元）精选
   */
  async function enrichHomeFeaturedIfNeeded() {
    if (!homeData.value || isDevMock.value || useNativeUI.value)
      return
    if (homeData.value.featured.length > 0)
      return
    if (!isWidgetInstalled('featured'))
      return
    try {
      const guestDoc = await fetchGuestDocument('/?tsugumi_featured=1')
      const items = parseFeatured(guestDoc)
      if (items.length > 0 && homeData.value) {
        homeData.value.featured = items
      }
    }
    catch {
      // ignore
    }
  }

  /**
   * 跨页解析预设组件：拉取并缓存指定频道排行榜 (`/anime/browser?sort=rank` 等)
   */
  async function loadQuickRank(channel: QuickRankChannel = quickRankChannel.value, force = false) {
    quickRankChannel.value = channel
    const targetUrl = `/${channel}/browser?sort=rank`
    if (!force && browserCache.value[targetUrl]?.items?.length) {
      return
    }
    if (isDevMock.value) {
      if (devBrowserResolver.value) {
        browserCache.value[targetUrl] = enrichBrowserWithWatching(devBrowserResolver.value(targetUrl))
      }
      return
    }
    quickRankLoading.value = true
    try {
      const doc = await fetchSameOriginDocument(targetUrl)
      browserCache.value[targetUrl] = enrichBrowserWithWatching(parseBrowserPage(doc, targetUrl))
    }
    catch {
      // ignore
    }
    finally {
      quickRankLoading.value = false
    }
  }

  const DEV_MOCK_WISH_ITEMS: UserCollectionItem[] = [
    {
      id: '328609',
      title: '孤独摇滚！',
      subtitle: 'ぼっち・ざ・ろっく！',
      cover: 'https://lain.bgm.tv/pic/cover/l/e2/e7/328609_2E222.jpg',
      info: '12话 / 2022年10月8日 / 斎藤圭一郎',
      infoParts: ['12话', '2022年10月8日', '斎藤圭一郎'],
      myStars: 0,
      collectedAt: '2026-08-12',
      tags: ['音乐', 'CloverWorks', '芳文社'],
      comment: '听说演出非常有创意，找个周末一口气补完',
      canEdit: true,
    },
    {
      id: '364450',
      title: '迷宫饭',
      subtitle: 'ダンジョン飯',
      cover: 'https://lain.bgm.tv/pic/cover/l/89/5d/364450_c9d99.jpg',
      info: '24话 / 2024年1月4日 / 宮島善博',
      infoParts: ['24话', '2024年1月4日', '宮島善博'],
      myStars: 0,
      collectedAt: '2026-07-03',
      tags: ['奇幻', 'TRIGGER', '美食'],
      comment: '扳机社+九井谅子，先囤着配饭看',
      canEdit: true,
    },
    {
      id: '253',
      title: '星际牛仔',
      subtitle: 'カウボーイビバップ',
      cover: 'https://lain.bgm.tv/pic/cover/l/c2/4c/253_t3XWb.jpg',
      info: '26话 / 1998年4月3日 / 渡辺信一郎',
      infoParts: ['26话', '1998年4月3日', '渡辺信一郎'],
      myStars: 0,
      collectedAt: '2026-05-18',
      tags: ['科幻', '爵士', '经典'],
      comment: '补番清单常驻嘉宾',
      canEdit: true,
    },
    {
      id: '211567',
      title: '少女终末旅行',
      subtitle: '少女終末旅行',
      cover: 'https://lain.bgm.tv/pic/cover/l/00/57/211567_81811.jpg',
      info: '12话 / 2017年10月6日 / 尾崎隆晴',
      infoParts: ['12话', '2017年10月6日', '尾崎隆晴'],
      myStars: 0,
      collectedAt: '2026-04-21',
      tags: ['末世', '公路片', '治愈'],
      comment: '适合雨天晚上静静看',
      canEdit: true,
    },
    {
      id: '10380',
      title: '命运石之门',
      subtitle: 'STEINS;GATE',
      cover: 'https://lain.bgm.tv/pic/cover/l/a9/79/10380_YwP4R.jpg',
      info: '24话 / 2011年4月5日 / 佐藤卓哉',
      infoParts: ['24话', '2011年4月5日', '佐藤卓哉'],
      myStars: 0,
      collectedAt: '2026-03-09',
      tags: ['悬疑', '科幻'],
      comment: '',
      canEdit: true,
    },
  ]

  /**
   * 异步拉取并缓存当前登录用户的「想看」清单 (`/{channel}/list/:uid/wish`)，供「想看漫游」待机随机组件消费
   */
  async function loadUserWishList(channel: QuickRankChannel = wishChannel.value, force = false) {
    wishChannel.value = channel
    if (isDevMock.value) {
      wishCache.value = {
        ...wishCache.value,
        [channel]: [...DEV_MOCK_WISH_ITEMS],
      }
      wishError.value = ''
      return
    }
    const uid = activeUser.value.id
    if (!uid) {
      wishError.value = '登录后即可漫游你的「想看」清单'
      return
    }
    if (!force && (wishCache.value[channel]?.length || 0) > 0) {
      wishError.value = ''
      return
    }
    wishLoading.value = true
    wishError.value = ''
    try {
      const url1 = `/${channel}/list/${encodeURIComponent(uid)}/wish`
      const doc1 = await fetchSameOriginDocument(url1)
      const parsed1 = parseUserPage(doc1, url1)
      const collected = [...parsed1.collection.items]

      // 若存在第二页，静默补拉一页以丰富随机抽选池（上限约 48 部）
      if (parsed1.pagination.nextHref && collected.length > 0 && collected.length <= 24) {
        try {
          const doc2 = await fetchSameOriginDocument(parsed1.pagination.nextHref)
          const parsed2 = parseUserPage(doc2, parsed1.pagination.nextHref)
          const seen = new Set(collected.map(it => it.id))
          for (const it of parsed2.collection.items) {
            if (!seen.has(it.id)) {
              seen.add(it.id)
              collected.push(it)
            }
          }
        }
        catch {
          // 忽略第二页拉取失败，保留第一页结果
        }
      }

      wishCache.value = {
        ...wishCache.value,
        [channel]: collected,
      }
    }
    catch (err: any) {
      wishError.value = `想看列表读取失败 (${err?.message || 'network'})`
    }
    finally {
      wishLoading.value = false
    }
  }

  /**
   * 一键从「想看漫游」开坑：将条目状态切换为「在看」(`interest = '3'`)
   */
  async function startWatchingFromWish(item: UserCollectionItem): Promise<boolean> {
    const ch = wishChannel.value
    const list = wishCache.value[ch]
    const idx = list ? list.findIndex(it => it.id === item.id) : -1
    if (list && idx >= 0) {
      list.splice(idx, 1)
    }

    if (isDevMock.value) {
      pushToast(`已开坑《${item.title}》，移入「在看」`, 'success')
      return true
    }

    try {
      await updateSubjectCollection(
        item.id,
        {
          interest: '3',
          rating: item.myStars || 0,
          tags: item.tags.join(' '),
          comment: item.comment || '',
          privacy: false,
        },
        activeUser.value.gh,
      )
      pushToast(`已开坑《${item.title}》，移入「在看」`, 'success')
      return true
    }
    catch (err: any) {
      if (list && idx >= 0) {
        list.splice(idx, 0, item)
      }
      pushToast(`开坑失败：${err?.message || '未知错误'}`, 'error')
      return false
    }
  }

  function activateWidgetData(id: WidgetId) {
    if (id === 'myTimeline' && (activeUser.value.id || isDevMock.value)) {
      if (!myTimelineCache.value[myTimelineFilter.value]?.length) {
        loadPersonalTimeline(myTimelineFilter.value)
      }
    }
    else if (id === 'featured') {
      enrichHomeFeaturedIfNeeded()
    }
    else if (id === 'rankQuick') {
      loadQuickRank(quickRankChannel.value)
    }
    else if (id === 'wishSpotlight' && (activeUser.value.id || isDevMock.value)) {
      if (!wishCache.value[wishChannel.value]?.length) {
        loadUserWishList(wishChannel.value)
      }
    }
  }

  function syncEnabledWidgetsData() {
    if (useNativeUI.value && !isDevMock.value)
      return
    for (const inst of settings.widgets) {
      activateWidgetData(inst.id)
    }
  }

  function addWidget(id: WidgetId, size?: WidgetSize) {
    if (isWidgetInstalled(id))
      return
    const manifest = getWidgetManifest(id)
    if (!manifest)
      return
    const chosenSize = size && manifest.supportedSizes.includes(size) ? size : manifest.defaultSize
    settings.widgets.push({ id, size: chosenSize })
    activateWidgetData(id)
    pushToast(`已添加「${manifest.name}」`, 'success')
  }

  function removeWidget(id: WidgetId) {
    const manifest = getWidgetManifest(id)
    const idx = settings.widgets.findIndex(w => w.id === id)
    if (idx < 0)
      return
    settings.widgets.splice(idx, 1)
    if (manifest)
      pushToast(`已移除「${manifest.name}」`, 'info')
  }

  function setWidgetSize(id: WidgetId, size: WidgetSize) {
    const manifest = getWidgetManifest(id)
    const inst = settings.widgets.find(w => w.id === id)
    if (!manifest || !inst || !manifest.supportedSizes.includes(size))
      return
    inst.size = size
  }

  function moveWidget(id: WidgetId, delta: -1 | 1) {
    const idx = settings.widgets.findIndex(w => w.id === id)
    if (idx < 0)
      return
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= settings.widgets.length)
      return
    const [item] = settings.widgets.splice(idx, 1)
    settings.widgets.splice(targetIdx, 0, item)
  }

  function reorderWidgets(fromId: WidgetId, toId: WidgetId) {
    if (fromId === toId)
      return
    const fromIdx = settings.widgets.findIndex(w => w.id === fromId)
    const toIdx = settings.widgets.findIndex(w => w.id === toId)
    if (fromIdx < 0 || toIdx < 0)
      return
    const [moved] = settings.widgets.splice(fromIdx, 1)
    settings.widgets.splice(toIdx, 0, moved)
  }

  function resetDefaultWidgets() {
    settings.widgets = createDefaultInstalledWidgets()
    syncEnabledWidgetsData()
    pushToast('已恢复默认桌面组件布局', 'info')
  }

  function ensureActivePinGroup(): PinnedSubjectGroup {
    if (pinGroups.value.length === 0) {
      pinGroups.value = createDefaultPinGroups()
    }
    const found = pinGroups.value.find(g => g.id === activePinGroupId.value)
    if (found)
      return found
    activePinGroupId.value = pinGroups.value[0].id
    return pinGroups.value[0]
  }

  function addPinGroup(rawName: string): string {
    const name = rawName.trim().slice(0, 14)
    if (!name)
      return activePinGroupId.value
    const id = `grp_${Date.now().toString(36)}`
    pinGroups.value.push({ id, name, items: [] })
    activePinGroupId.value = id
    pushToast(`已新建分组「${name}」`, 'success')
    return id
  }

  function removePinGroup(groupId: string) {
    if (pinGroups.value.length <= 1) {
      pushToast('至少保留一个速达分组', 'info')
      return
    }
    const idx = pinGroups.value.findIndex(g => g.id === groupId)
    if (idx < 0)
      return
    const removed = pinGroups.value[idx]
    pinGroups.value.splice(idx, 1)
    if (activePinGroupId.value === groupId) {
      activePinGroupId.value = pinGroups.value[0].id
    }
    pushToast(`已删除分组「${removed.name}」`, 'info')
  }

  function isSubjectPinned(subjectId: string, groupId?: string): boolean {
    if (groupId) {
      const grp = pinGroups.value.find(g => g.id === groupId)
      return Boolean(grp?.items.some(it => it.id === subjectId))
    }
    return pinGroups.value.some(g => g.items.some(it => it.id === subjectId))
  }

  function togglePinSubject(entry: PinnedSubjectEntry, groupId?: string, autoInstallWidget = false) {
    ensureActivePinGroup()
    const targetGrp = (groupId ? pinGroups.value.find(g => g.id === groupId) : null) || ensureActivePinGroup()
    const existIdx = targetGrp.items.findIndex(it => it.id === entry.id)
    if (existIdx >= 0) {
      targetGrp.items.splice(existIdx, 1)
      pushToast(`已从「${targetGrp.name}」移除《${entry.title}》`, 'info')
      return
    }
    targetGrp.items.unshift({
      id: entry.id,
      title: entry.title,
      cover: entry.cover,
      subtitle: entry.subtitle,
    })
    if (autoInstallWidget && !isWidgetInstalled('pinFolder')) {
      settings.widgets.unshift({ id: 'pinFolder', size: 'third' })
      pushToast(`已钉入「${targetGrp.name}」并启用桌面条目速达夹`, 'success')
    }
    else {
      pushToast(`已收入「${targetGrp.name}」：《${entry.title}》`, 'success')
    }
  }

  async function pinSubjectByInput(rawInput: string, groupId?: string): Promise<boolean> {
    const trimmed = rawInput.trim()
    if (!trimmed)
      return false
    const match = trimmed.match(/(?:subject\/|^)(\d+)(?:$|[/?#])/)
    if (!match) {
      pushToast('请输入有效的条目号或条目链接（如 400602）', 'error')
      return false
    }
    const sid = match[1]
    const targetGrp = (groupId ? pinGroups.value.find(g => g.id === groupId) : null) || ensureActivePinGroup()
    if (targetGrp.items.some(it => it.id === sid)) {
      pushToast('该条目已在当前分组中', 'info')
      return true
    }

    const fromWatching = homeData.value?.watching.find(w => w.id === sid)
    if (fromWatching) {
      togglePinSubject({ id: sid, title: fromWatching.title, cover: fromWatching.cover, subtitle: fromWatching.titleJp }, targetGrp.id)
      return true
    }

    const fromHistory = subjectHistory.value.find(h => h.id === sid)
    if (fromHistory) {
      togglePinSubject({ id: sid, title: fromHistory.title, cover: fromHistory.cover }, targetGrp.id)
      return true
    }

    const cached = subjectCache.value[sid]
    if (cached) {
      togglePinSubject({ id: sid, title: cached.titleCn || cached.titleJp, cover: cached.cover, subtitle: cached.titleJp }, targetGrp.id)
      return true
    }

    if (isDevMock.value) {
      togglePinSubject({ id: sid, title: `条目 #${sid}`, cover: '/covers/frieren.jpg' }, targetGrp.id)
      return true
    }

    try {
      const sub = await fetchSubjectResilient(sid)
      subjectCache.value[sid] = sub
      togglePinSubject({
        id: sid,
        title: sub.titleCn || sub.titleJp || `Subject #${sid}`,
        cover: sub.cover,
        subtitle: sub.titleJp,
      }, targetGrp.id)
      return true
    }
    catch {
      pushToast(`未能读取条目 #${sid} 信息`, 'error')
      return false
    }
  }

  async function fetchSubjectResilient(sid: string): Promise<SubjectPageData> {
    try {
      const doc = await fetchSameOriginDocument(`/subject/${sid}`)
      const parsed = parseSubjectPage(doc, sid)
      if (parsed.titleCn || parsed.titleJp || parsed.infobox.length > 0) {
        return parsed
      }
      throw new Error('Empty subject document')
    }
    catch {
      const twin = homeData.value?.watching.find(w => w.id === sid)
      return fetchSubjectViaPublicApi(sid, activeUser.value, twin)
    }
  }

  function enrichBrowserWithWatching(data: BrowserPageData): BrowserPageData {
    const watchingIds = new Set((homeData.value?.watching || []).map(w => w.id))
    if (watchingIds.size > 0) {
      for (const item of data.items) {
        if (watchingIds.has(item.id)) {
          item.collected = true
          item.collectTag = '在看'
        }
      }
    }
    return data
  }

  function enrichMonoWithWatching(data: MonoPageData): MonoPageData {
    const watchingMap = new Map<string, WatchingSubject>()
    for (const w of homeData.value?.watching || []) {
      watchingMap.set(w.id, w)
    }
    for (const wk of data.works) {
      if (!wk.collectedStatus) {
        const wHit = watchingMap.get(wk.subjectId)
        if (wHit) {
          wk.collectedStatus = `在${getActionVerb(wk.category)}`
          continue
        }
        const subHit = subjectCache.value[wk.subjectId]
        if (subHit?.collection?.interest) {
          const v = getActionVerb(subHit.category)
          const st = subHit.collection.interest
          wk.collectedStatus = st === '3' ? `在${v}` : st === '2' ? `${v}过` : st === '1' ? `想${v}` : st === '4' ? '搁置' : '抛弃'
        }
      }
    }
    for (const vp of data.voicePairs) {
      for (const sub of vp.subjects) {
        if (!sub.collectedStatus && watchingMap.has(sub.id)) {
          sub.collectedStatus = '在看'
        }
      }
    }
    return data
  }

  function mergeOwnerBannerCache(data: UserPageData): UserPageData {
    const uid = data.owner.id
    if (!uid)
      return data
    if (data.tab === 'overview') {
      userBannerMetaCache.value[uid] = {
        joinDate: data.owner.joinDate,
        bio: data.owner.bio,
        bioHtml: data.owner.bioHtml,
        networkServices: data.owner.networkServices,
        syncPercent: data.owner.syncPercent,
        syncCommonCount: data.owner.syncCommonCount,
      }
      return data
    }
    const cached = userBannerMetaCache.value[uid]
    if (cached) {
      if (!data.owner.joinDate && cached.joinDate)
        data.owner.joinDate = cached.joinDate
      if (!data.owner.bio && cached.bio)
        data.owner.bio = cached.bio
      if (!data.owner.bioHtml && cached.bioHtml)
        data.owner.bioHtml = cached.bioHtml
      if (data.owner.networkServices.length === 0 && cached.networkServices?.length)
        data.owner.networkServices = cached.networkServices
      if (data.owner.syncPercent == null && cached.syncPercent != null)
        data.owner.syncPercent = cached.syncPercent
      if (data.owner.syncCommonCount == null && cached.syncCommonCount != null)
        data.owner.syncCommonCount = cached.syncCommonCount
    }
    else if (!isDevMock.value) {
      // 直达子页面时静默补拉一次概览页以补齐加入日期与电波同步率信息
      const overviewPath = `/user/${encodeURIComponent(uid)}`
      userBannerMetaCache.value[uid] = {}
      fetchSameOriginDocument(overviewPath).then((ovDoc) => {
        const ovData = mergeOwnerBannerCache(parseUserPage(ovDoc, overviewPath))
        userCache.value[overviewPath] = ovData
        const cur = activeUserPage.value
        if (cur && cur.owner.id === uid) {
          mergeOwnerBannerCache(cur)
        }
      }).catch(() => {})
    }
    return data
  }

  function normalizeRakuenListUrl(rawUrl: string): string {
    try {
      const u = new URL(rawUrl, 'https://bgm.tv')
      return `/rakuen/topiclist${u.search || ''}`
    }
    catch {
      return '/rakuen/topiclist'
    }
  }

  async function loadChannelRankPreview(url: string): Promise<BrowserSubjectItem[]> {
    if (browserCache.value[url]?.items?.length) {
      return browserCache.value[url].items
    }
    if (isDevMock.value && devBrowserResolver.value) {
      const mock = enrichBrowserWithWatching(devBrowserResolver.value(url))
      browserCache.value[url] = mock
      return mock.items
    }
    try {
      const doc = await fetchSameOriginDocument(url)
      const parsed = enrichBrowserWithWatching(parseBrowserPage(doc, url))
      browserCache.value[url] = parsed
      return parsed.items
    }
    catch {
      return []
    }
  }

  async function loadRakuenStream(rawUrl: string, force = false): Promise<RakuenPageData | null> {
    const normUrl = normalizeRakuenListUrl(rawUrl)
    currentRakuenUrl.value = normUrl
    if (!force && rakuenCache.value[normUrl] && !rakuenCache.value[normUrl].isShellOnly) {
      return rakuenCache.value[normUrl]
    }
    if (isDevMock.value && devRakuenResolver.value) {
      const mock = devRakuenResolver.value(normUrl)
      rakuenCache.value[normUrl] = mock
      return mock
    }
    rakuenLoading.value = true
    try {
      const doc = await fetchSameOriginDocument(normUrl)
      const parsed = parseRakuenPage(doc, normUrl)
      rememberSessionUser(parsed.user)
      if (!parsed.user.id && sessionUser.value?.id) {
        parsed.user = { ...sessionUser.value }
      }
      rakuenCache.value[normUrl] = parsed
      return parsed
    }
    catch (err: any) {
      pushToast(`读取超展开列表失败：${err?.message || '网络异常'}`, 'error')
      return null
    }
    finally {
      rakuenLoading.value = false
    }
  }

  async function loadRakuenReaderTarget(
    item: RakuenTopicItem,
  ): Promise<
    | { kind: 'mono', pageUrl: string, data: MonoPageData }
    | { kind: 'topic', pageUrl: string, data: TopicPageData }
  > {
    const targetUrl = item.canonicalUrl
    if (item.kind === 'crt' || item.kind === 'prsn') {
      if (!monoCache.value[targetUrl]) {
        if (isDevMock.value && devMonoResolver.value) {
          monoCache.value[targetUrl] = enrichMonoWithWatching(devMonoResolver.value(targetUrl))
        }
        else {
          const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(targetUrl)
          const parsedMono = enrichMonoWithWatching(parseMonoPage(doc, targetUrl, rawHtml))
          rememberSessionUser(parsedMono.user)
          if (activeRakuenPage.value && !activeRakuenPage.value.user.isLoggedIn && sessionUser.value?.isLoggedIn) {
            activeRakuenPage.value.user = { ...sessionUser.value }
          }
          monoCache.value[targetUrl] = parsedMono
        }
      }
      return { kind: 'mono', pageUrl: targetUrl, data: monoCache.value[targetUrl] }
    }

    if (!topicCache.value[targetUrl]) {
      if (isDevMock.value && devTopicResolver.value) {
        topicCache.value[targetUrl] = devTopicResolver.value(targetUrl)
      }
      else {
        const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(targetUrl)
        const parsedTopic = parseTopicPage(doc, targetUrl, rawHtml)
        rememberSessionUser(parsedTopic.user)
        if (activeRakuenPage.value && !activeRakuenPage.value.user.isLoggedIn && sessionUser.value?.isLoggedIn) {
          activeRakuenPage.value.user = { ...sessionUser.value }
        }
        topicCache.value[targetUrl] = parsedTopic
      }
    }
    return { kind: 'topic', pageUrl: targetUrl, data: topicCache.value[targetUrl] }
  }

  function bootstrapFromCurrentDocument() {
    if (useNativeUI.value && !isDevMock.value) {
      syncDocumentFlags()
      return
    }
    rememberSessionUser(parseUserProfile(document))
    const initPostM = (window.location.hash || '').match(/#post_(\d+)/)
    if (initPostM)
      pendingPostHash.value = initPostM[1]
    startNotifyPolling()
    const route = matchTsugumiRoute(window.location.pathname, window.location.search)
    if (!route) {
      syncDocumentFlags()
      return
    }
    // 若用户直接从地址栏打开 `/rakuen/topic/...` 框架残页或 `/subject/ep/...` 旧路径，自动归一化并补拉完整规范页
    if (
      /^\/rakuen\/topic\/(?:group|subject|ep|crt|prsn)\/\d+/.test(window.location.pathname)
      && (route.view === 'mono' || route.view === 'topic')
    ) {
      const bootPostM = (window.location.hash || '').match(/#post_(\d+)/)
      if (bootPostM)
        pendingPostHash.value = bootPostM[1]
      const targetWithHash = `${route.fullUrl}${window.location.hash || ''}`
      try {
        window.history.replaceState({ tsugumi: true }, '', targetWithHash)
      }
      catch {
        // ignore
      }
      syncDocumentFlags()
      hydrateFromLocation(targetWithHash, false)
      return
    }
    if (route.view === 'home') {
      currentView.value = 'home'
      const parsedHome = parseHomePage(document)
      homeData.value = parsedHome
      rememberSessionUser(parsedHome.user)
      syncDocumentFlags()
      enrichHomeCalendarIfNeeded()
      syncEnabledWidgetsData()

      // 异常自愈：若原站首页偶发返回空壳/500残页（无用户信息、无在看、无小组/条目话题），自动静默重拉一次 `/` 补齐数据
      const looksEmptyShell = !parsedHome.user.id
        && parsedHome.watching.length === 0
        && parsedHome.groupTopics.length === 0
        && parsedHome.subjectTopics.length === 0
      if (looksEmptyShell && !isDevMock.value) {
        fetchSameOriginDocument('/').then((freshDoc) => {
          const recovered = parseHomePage(freshDoc)
          if (
            recovered.user.id
            || recovered.watching.length > 0
            || recovered.groupTopics.length > 0
            || recovered.subjectTopics.length > 0
          ) {
            homeData.value = recovered
            rememberSessionUser(recovered.user)
            enrichHomeCalendarIfNeeded()
            syncEnabledWidgetsData()
          }
        }).catch(() => {})
      }
    }
    else if (route.view === 'subject') {
      currentView.value = 'subject'
      currentSubjectId.value = route.subjectId
      if (window.location.hash === '#comments' || window.location.hash === '#tsu-subject-comments') {
        pendingSubjectAnchor.value = 'comments'
      }
      const parsed = parseSubjectPage(document, route.subjectId)
      rememberSessionUser(parsed.user)
      if (parsed.titleCn || parsed.titleJp || parsed.infobox.length > 0) {
        subjectCache.value[route.subjectId] = parsed
        syncSubjectCoverAndHistory(parsed)
      }
      else {
        fetchSubjectViaPublicApi(route.subjectId, activeUser.value).then((fallback) => {
          subjectCache.value[route.subjectId] = fallback
          syncSubjectCoverAndHistory(fallback)
        }).catch(() => {})
      }
      syncDocumentFlags()
    }
    else if (route.view === 'channel') {
      currentView.value = 'channel'
      currentChannel.value = route.channel
      const parsed = parseChannelPage(document, route.fullUrl)
      rememberSessionUser(parsed.user)
      channelCache.value[route.channel] = parsed
      syncDocumentFlags()
    }
    else if (route.view === 'monoPortal') {
      currentView.value = 'monoPortal'
      currentMonoPortalUrl.value = route.fullUrl
      const parsed = parseMonoPortalPage(document, route.fullUrl)
      rememberSessionUser(parsed.user)
      monoPortalCache.value[route.fullUrl] = parsed
      syncDocumentFlags()
    }
    else if (route.view === 'rakuen') {
      currentView.value = 'rakuen'
      const normUrl = normalizeRakuenListUrl(route.fullUrl)
      currentRakuenUrl.value = normUrl
      const parsed = parseRakuenPage(document, normUrl)
      rememberSessionUser(parsed.user)
      rakuenCache.value[normUrl] = parsed
      syncDocumentFlags()
      if (parsed.isShellOnly) {
        loadRakuenStream(normUrl, true)
      }
    }
    else if (route.view === 'user') {
      currentView.value = 'user'
      currentUserUid.value = route.uid
      currentUserUrl.value = route.fullUrl
      const parsed = mergeOwnerBannerCache(parseUserPage(document, route.fullUrl))
      rememberSessionUser(parsed.user)
      userCache.value[route.fullUrl] = parsed
      syncDocumentFlags()
    }
    else if (route.view === 'mono') {
      currentView.value = 'mono'
      currentMonoUrl.value = route.fullUrl
      const rawHtml = document.documentElement?.innerHTML || ''
      const parsed = enrichMonoWithWatching(parseMonoPage(document, route.fullUrl, rawHtml))
      rememberSessionUser(parsed.user)
      monoCache.value[route.fullUrl] = parsed
      syncDocumentFlags()
    }
    else if (route.view === 'topic') {
      currentView.value = 'topic'
      currentTopicUrl.value = route.fullUrl
      const rawHtml = document.documentElement?.innerHTML || ''
      const parsed = parseTopicPage(document, route.fullUrl, rawHtml)
      rememberSessionUser(parsed.user)
      topicCache.value[route.fullUrl] = parsed
      syncDocumentFlags()
    }
    else {
      currentView.value = 'browser'
      currentBrowserUrl.value = route.fullUrl
      const parsed = enrichBrowserWithWatching(parseBrowserPage(document, route.fullUrl))
      rememberSessionUser(parsed.user)
      browserCache.value[route.fullUrl] = parsed
      syncDocumentFlags()

      // 若直连打开搜索页时首次命中了 Bangumi 时间戳防爬空壳，写入 Cookie 后立即静默补拉真实结果
      if (
        (parsed.kind === 'search-subject' || parsed.kind === 'search-mono')
        && parsed.items.length === 0
        && parsed.monoItems.length === 0
        && parsed.searchScopes.length === 0
      ) {
        browserLoading.value = true
        fetchSameOriginDocument(route.fullUrl).then((doc) => {
          browserCache.value[route.fullUrl] = enrichBrowserWithWatching(parseBrowserPage(doc, route.fullUrl))
        }).catch(() => {}).finally(() => {
          browserLoading.value = false
        })
      }
    }
  }

  async function navigateTo(href: string, pushHistory = true): Promise<boolean> {
    if (!href || href.startsWith('javascript:'))
      return false

    historyOpen.value = false
    searchOpen.value = false

    let targetUrl: URL
    try {
      targetUrl = new URL(href, window.location.origin)
    }
    catch {
      return false
    }

    const isSameOrMirrorSite = targetUrl.origin === window.location.origin
      || (isBangumiHost(targetUrl.hostname) && (isBangumiHost(window.location.hostname) || isDevMock.value))

    if (!isSameOrMirrorSite && !isDevMock.value) {
      window.location.href = targetUrl.href
      return true
    }

    const matched = matchTsugumiRoute(targetUrl.pathname, targetUrl.search)
    if (!matched) {
      const localFallback = isBangumiHost(window.location.hostname)
        ? `${window.location.origin}${targetUrl.pathname}${targetUrl.search}${targetUrl.hash || ''}`
        : targetUrl.href
      window.location.href = localFallback
      return true
    }

    if (matched.view === 'subject' && (targetUrl.hash === '#comments' || targetUrl.hash === '#tsu-subject-comments')) {
      pendingSubjectAnchor.value = 'comments'
    }

    const canonicalTarget = (matched.view === 'mono' || matched.view === 'topic')
      ? `${matched.fullUrl}${targetUrl.hash || ''}`
      : `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash || ''}`

    await hydrateFromLocation(canonicalTarget, pushHistory)
    return true
  }

  async function openSubjectComments(subjectId: string): Promise<void> {
    if (!subjectId)
      return
    pendingSubjectAnchor.value = 'comments'
    if (currentView.value === 'subject' && currentSubjectId.value === subjectId) {
      try {
        window.history.replaceState({ tsugumi: true }, '', `/subject/${subjectId}#comments`)
      }
      catch {
        // ignore
      }
      return
    }
    await navigateTo(`/subject/${subjectId}#comments`)
  }

  async function hydrateFromLocation(pathWithQuery: string, pushHistory: boolean) {
    let parsedUrl: URL
    try {
      parsedUrl = new URL(pathWithQuery, window.location.origin)
    }
    catch {
      return
    }

    const matched = matchTsugumiRoute(parsedUrl.pathname, parsedUrl.search)
    if (!matched) {
      syncDocumentFlags()
      return
    }

    const fullPath = `${parsedUrl.pathname}${parsedUrl.search}`
    const fullPathWithHash = `${fullPath}${parsedUrl.hash || ''}`
    if (matched.view === 'subject' && (parsedUrl.hash === '#comments' || parsedUrl.hash === '#tsu-subject-comments')) {
      pendingSubjectAnchor.value = 'comments'
    }
    const earlyPostHashM = (parsedUrl.hash || '').match(/#post_(\d+)/)
    if (earlyPostHashM) {
      pendingPostHash.value = earlyPostHashM[1]
    }

    if (isDevMock.value) {
      if (matched.view === 'home') {
        currentView.value = 'home'
      }
      else if (matched.view === 'subject') {
        currentView.value = 'subject'
        currentSubjectId.value = matched.subjectId
        const sub = subjectCache.value[matched.subjectId]
        if (sub) {
          syncSubjectCoverAndHistory(sub)
        }
      }
      else if (matched.view === 'channel') {
        currentView.value = 'channel'
        currentChannel.value = matched.channel
        if (!channelCache.value[matched.channel] && devChannelResolver.value) {
          channelCache.value[matched.channel] = devChannelResolver.value(matched.channel)
        }
      }
      else if (matched.view === 'monoPortal') {
        currentView.value = 'monoPortal'
        currentMonoPortalUrl.value = matched.fullUrl
        if (!monoPortalCache.value[matched.fullUrl] && devMonoPortalResolver.value) {
          monoPortalCache.value[matched.fullUrl] = devMonoPortalResolver.value(matched.fullUrl)
        }
      }
      else if (matched.view === 'rakuen') {
        currentView.value = 'rakuen'
        const normUrl = normalizeRakuenListUrl(matched.fullUrl)
        currentRakuenUrl.value = normUrl
        if (!rakuenCache.value[normUrl] && devRakuenResolver.value) {
          rakuenCache.value[normUrl] = devRakuenResolver.value(normUrl)
        }
      }
      else if (matched.view === 'user') {
        currentView.value = 'user'
        currentUserUid.value = matched.uid
        currentUserUrl.value = matched.fullUrl
        if (!userCache.value[matched.fullUrl] && devUserResolver.value) {
          userCache.value[matched.fullUrl] = mergeOwnerBannerCache(devUserResolver.value(matched.fullUrl))
        }
      }
      else if (matched.view === 'mono') {
        currentView.value = 'mono'
        currentMonoUrl.value = matched.fullUrl
        if (!monoCache.value[matched.fullUrl] && devMonoResolver.value) {
          monoCache.value[matched.fullUrl] = enrichMonoWithWatching(devMonoResolver.value(matched.fullUrl))
        }
      }
      else if (matched.view === 'topic') {
        currentView.value = 'topic'
        currentTopicUrl.value = matched.fullUrl
        if (!topicCache.value[matched.fullUrl] && devTopicResolver.value) {
          topicCache.value[matched.fullUrl] = devTopicResolver.value(matched.fullUrl)
        }
      }
      else {
        currentView.value = 'browser'
        currentBrowserUrl.value = matched.fullUrl
        if (!browserCache.value[matched.fullUrl] && devBrowserResolver.value) {
          browserCache.value[matched.fullUrl] = enrichBrowserWithWatching(devBrowserResolver.value(matched.fullUrl))
        }
      }
      if (pushHistory)
        window.history.pushState({ tsugumi: true }, '', fullPathWithHash)
      if (!pendingSubjectAnchor.value && !pendingPostHash.value) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
      }
      return
    }

    isNavigating.value = true
    try {
      if (matched.view === 'home') {
        const knownLoggedIn = Boolean(sessionUser.value?.isLoggedIn || homeData.value?.user.isLoggedIn)
        if (!homeData.value) {
          const doc = await fetchSameOriginDocument('/')
          const parsedHome = parseHomePage(doc)
          if (knownLoggedIn && !parsedHome.user.isLoggedIn && parsedHome.watching.length === 0) {
            window.location.assign('/')
            return
          }
          homeData.value = parsedHome
          rememberSessionUser(homeData.value.user)
          enrichHomeCalendarIfNeeded()
          enrichHomeFeaturedIfNeeded()
        }
        else {
          const prevFeatured = homeData.value.featured
          fetchSameOriginDocument('/').then((doc) => {
            const nextHome = parseHomePage(doc)
            if (knownLoggedIn && !nextHome.user.isLoggedIn && nextHome.watching.length === 0) {
              return
            }
            rememberSessionUser(nextHome.user)
            if (nextHome.featured.length === 0 && prevFeatured.length > 0) {
              nextHome.featured = prevFeatured
            }
            homeData.value = nextHome
            enrichHomeCalendarIfNeeded()
            enrichHomeFeaturedIfNeeded()
          }).catch(() => {})
        }
        currentView.value = 'home'
        document.title = 'Bangumi 番组计划'
        syncEnabledWidgetsData()
      }
      else if (matched.view === 'subject') {
        const sid = matched.subjectId
        currentSubjectId.value = sid
        const histHit = subjectHistory.value.find(h => h.id === sid)
        if (histHit?.hue != null && histHit.sat != null) {
          activeCoverSeed.value = { hue: histHit.hue, sat: histHit.sat }
        }

        if (!subjectCache.value[sid]) {
          const sub = await fetchSubjectResilient(sid)
          rememberSessionUser(sub.user)
          subjectCache.value[sid] = sub
          syncSubjectCoverAndHistory(sub)
        }
        else {
          syncSubjectCoverAndHistory(subjectCache.value[sid])
          fetchSubjectResilient(sid).then((sub) => {
            rememberSessionUser(sub.user)
            subjectCache.value[sid] = sub
          }).catch(() => {})
        }
        currentView.value = 'subject'
        const sub = subjectCache.value[sid]
        if (sub)
          document.title = `${sub.titleCn || sub.titleJp} | Bangumi 番组计划`
      }
      else if (matched.view === 'channel') {
        const ch = matched.channel
        currentChannel.value = ch
        currentView.value = 'channel'
        if (!channelCache.value[ch]) {
          channelLoading.value = true
          try {
            const doc = await fetchSameOriginDocument(`/${ch}`)
            const parsed = parseChannelPage(doc, `/${ch}`)
            rememberSessionUser(parsed.user)
            channelCache.value[ch] = parsed
          }
          finally {
            channelLoading.value = false
          }
        }
        else {
          fetchSameOriginDocument(`/${ch}`).then((doc) => {
            const parsed = parseChannelPage(doc, `/${ch}`)
            rememberSessionUser(parsed.user)
            channelCache.value[ch] = parsed
          }).catch(() => {})
        }
        const chData = channelCache.value[ch]
        if (chData?.title) {
          document.title = `${chData.title} | Bangumi 番组计划`
        }
      }
      else if (matched.view === 'monoPortal') {
        const mpUrl = matched.fullUrl
        currentMonoPortalUrl.value = mpUrl
        currentView.value = 'monoPortal'
        if (!monoPortalCache.value[mpUrl]) {
          monoPortalLoading.value = true
          try {
            const doc = await fetchSameOriginDocument(mpUrl)
            const parsed = parseMonoPortalPage(doc, mpUrl)
            rememberSessionUser(parsed.user)
            monoPortalCache.value[mpUrl] = parsed
          }
          finally {
            monoPortalLoading.value = false
          }
        }
        else {
          fetchSameOriginDocument(mpUrl).then((doc) => {
            const parsed = parseMonoPortalPage(doc, mpUrl)
            rememberSessionUser(parsed.user)
            monoPortalCache.value[mpUrl] = parsed
          }).catch(() => {})
        }
        document.title = `${monoPortalCache.value[mpUrl]?.title || '人物频道'} | Bangumi 番组计划`
      }
      else if (matched.view === 'rakuen') {
        currentView.value = 'rakuen'
        await loadRakuenStream(matched.fullUrl)
        document.title = '乐园 [+超展开] | Bangumi 番组计划'
      }
      else if (matched.view === 'user') {
        const uUrl = matched.fullUrl
        currentUserUid.value = matched.uid
        currentUserUrl.value = uUrl
        currentView.value = 'user'
        if (!userCache.value[uUrl]) {
          userLoading.value = true
          try {
            const doc = await fetchSameOriginDocument(uUrl)
            const parsed = mergeOwnerBannerCache(parseUserPage(doc, uUrl))
            rememberSessionUser(parsed.user)
            userCache.value[uUrl] = parsed
          }
          finally {
            userLoading.value = false
          }
        }
        else {
          fetchSameOriginDocument(uUrl).then((doc) => {
            const parsed = mergeOwnerBannerCache(parseUserPage(doc, uUrl))
            rememberSessionUser(parsed.user)
            userCache.value[uUrl] = parsed
          }).catch(() => {})
        }
        const uData = userCache.value[uUrl]
        if (uData?.owner?.name) {
          document.title = `${uData.owner.name} 的时光机 | Bangumi 番组计划`
        }
      }
      else if (matched.view === 'mono') {
        const mUrl = matched.fullUrl
        currentMonoUrl.value = mUrl
        currentView.value = 'mono'
        if (!monoCache.value[mUrl]) {
          monoLoading.value = true
          try {
            const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(mUrl)
            const parsed = enrichMonoWithWatching(parseMonoPage(doc, mUrl, rawHtml))
            rememberSessionUser(parsed.user)
            monoCache.value[mUrl] = parsed
          }
          finally {
            monoLoading.value = false
          }
        }
        else {
          fetchSameOriginHtmlAndDocument(mUrl).then(({ doc, rawHtml }) => {
            const parsed = enrichMonoWithWatching(parseMonoPage(doc, mUrl, rawHtml))
            rememberSessionUser(parsed.user)
            monoCache.value[mUrl] = parsed
          }).catch(() => {})
        }
        const mData = monoCache.value[mUrl]
        if (mData?.name) {
          document.title = `${mData.nameCn || mData.name} | Bangumi 番组计划`
        }
      }
      else if (matched.view === 'topic') {
        const tUrl = matched.fullUrl
        currentTopicUrl.value = tUrl
        currentView.value = 'topic'
        if (!topicCache.value[tUrl]) {
          topicLoading.value = true
          try {
            const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(tUrl)
            const parsed = parseTopicPage(doc, tUrl, rawHtml)
            rememberSessionUser(parsed.user)
            topicCache.value[tUrl] = parsed
          }
          finally {
            topicLoading.value = false
          }
        }
        else {
          fetchSameOriginHtmlAndDocument(tUrl).then(({ doc, rawHtml }) => {
            const parsed = parseTopicPage(doc, tUrl, rawHtml)
            rememberSessionUser(parsed.user)
            topicCache.value[tUrl] = parsed
          }).catch(() => {})
        }
        const tData = topicCache.value[tUrl]
        if (tData?.title) {
          document.title = `${tData.title} | Bangumi 番组计划`
        }
      }
      else {
        const bUrl = matched.fullUrl
        currentBrowserUrl.value = bUrl
        currentView.value = 'browser'
        if (!browserCache.value[bUrl]) {
          browserLoading.value = true
          try {
            const doc = await fetchSameOriginDocument(bUrl)
            const parsed = enrichBrowserWithWatching(parseBrowserPage(doc, bUrl))
            rememberSessionUser(parsed.user)
            browserCache.value[bUrl] = parsed
          }
          finally {
            browserLoading.value = false
          }
        }
        else {
          fetchSameOriginDocument(bUrl).then((doc) => {
            const parsed = enrichBrowserWithWatching(parseBrowserPage(doc, bUrl))
            rememberSessionUser(parsed.user)
            browserCache.value[bUrl] = parsed
          }).catch(() => {})
        }
        const bData = browserCache.value[bUrl]
        if (bData?.title) {
          document.title = `${bData.title} | Bangumi 番组计划`
        }
      }

      const navHashM = fullPathWithHash.match(/#post_(\d+)/)
      if (navHashM) {
        pendingPostHash.value = navHashM[1]
      }
      const curFullPath = `${window.location.pathname}${window.location.search}${window.location.hash || ''}`
      if (pushHistory && curFullPath !== fullPathWithHash) {
        window.history.pushState({ tsugumi: true }, '', fullPathWithHash)
      }
      syncDocumentFlags()
      if (!pendingSubjectAnchor.value && !pendingPostHash.value) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
      }
    }
    catch (err: any) {
      pushToast(`加载失败，正在打开原网页 (${err?.message || 'error'})`, 'error')
      window.location.href = fullPath
    }
    finally {
      isNavigating.value = false
    }
  }

  function recomputeWatchingSubject(sub: WatchingSubject) {
    const mainEps = sub.episodes.filter(e => e.cat === '本篇')
    if (mainEps.length > 0) {
      sub.watchedCount = mainEps.filter(e => e.status === 'watched').length
      const nextAir = mainEps.find(e => e.status === 'air')
      sub.nextEp = nextAir
        ? { id: nextAir.id, code: nextAir.code, title: nextAir.titleCn || nextAir.titleJp }
        : undefined
    }
  }

  async function markSingleEpisode(
    subjectId: string,
    ep: EpisodeItem,
    target: 'watched' | 'queue' | 'drop' | 'remove',
  ) {
    const prevStatus: EpStatus = ep.status
    const nextStatus: EpStatus = target === 'remove' ? 'air' : target
    ep.status = nextStatus

    const homeSub = homeData.value?.watching.find(w => w.id === subjectId)
    if (homeSub) {
      const twin = homeSub.episodes.find(e => e.id === ep.id)
      if (twin)
        twin.status = nextStatus
      recomputeWatchingSubject(homeSub)
    }
    const cachedSub = subjectCache.value[subjectId]
    if (cachedSub) {
      const twin = cachedSub.episodes.find(e => e.id === ep.id)
      if (twin)
        twin.status = nextStatus
    }

    if (isDevMock.value) {
      pushToast(`EP.${ep.code} · ${target === 'remove' ? '未看' : target === 'watched' ? '看过' : target === 'queue' ? '想看' : '抛弃'}`, 'success')
      return
    }

    try {
      await updateEpisodeStatus(ep.id, target, activeUser.value.gh)
      pushToast(`EP.${ep.code} 已同步`, 'success')
    }
    catch (err: any) {
      ep.status = prevStatus
      if (homeSub) {
        const twin = homeSub.episodes.find(e => e.id === ep.id)
        if (twin)
          twin.status = prevStatus
        recomputeWatchingSubject(homeSub)
      }
      if (cachedSub) {
        const twin = cachedSub.episodes.find(e => e.id === ep.id)
        if (twin)
          twin.status = prevStatus
      }
      pushToast(`同步失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function checkInNextEpisode(sub: WatchingSubject) {
    if (sub.type === 'book' && sub.episodes.length === 0) {
      const prev = sub.watchedCount
      sub.watchedCount = prev + 1
      if (isDevMock.value) {
        pushToast(`《${sub.title}》进度 +1`, 'success')
        return
      }
      try {
        await updateSubjectBatchProgress(sub.id, sub.watchedCount, sub.volsWatched)
        pushToast(`《${sub.title}》已读至 ${sub.watchedCount} 话`, 'success')
      }
      catch (err: any) {
        sub.watchedCount = prev
        pushToast(`更新失败：${err?.message || '未知错误'}`, 'error')
      }
      return
    }

    if (!sub.nextEp)
      return
    const epObj = sub.episodes.find(e => e.id === sub.nextEp?.id)
    if (epObj) {
      await markSingleEpisode(sub.id, epObj, 'watched')
      return
    }

    const targetEpId = sub.nextEp.id
    const targetCode = sub.nextEp.code
    const prevWatched = sub.watchedCount
    sub.watchedCount = prevWatched + 1
    sub.nextEp = undefined

    if (isDevMock.value) {
      pushToast(`EP.${targetCode} 看过`, 'success')
      return
    }

    try {
      await updateEpisodeStatus(targetEpId, 'watched', activeUser.value.gh)
      pushToast(`EP.${targetCode} 看过`, 'success')
      fetchSameOriginDocument('/').then((doc) => {
        const nextHome = parseHomePage(doc)
        if (!nextHome.user.isLoggedIn && nextHome.watching.length === 0 && homeData.value?.user.isLoggedIn)
          return
        homeData.value = nextHome
      }).catch(() => {})
    }
    catch (err: any) {
      sub.watchedCount = prevWatched
      pushToast(`打卡失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function markWatchedTill(subjectId: string, targetEp: EpisodeItem) {
    const sub = subjectCache.value[subjectId]
    if (!sub)
      return
    const sameCatEps = sub.episodes.filter(e => e.cat === targetEp.cat)
    const idx = sameCatEps.findIndex(e => e.id === targetEp.id)
    if (idx < 0)
      return

    const slice = sameCatEps.slice(0, idx + 1).filter(e => e.status !== 'drop')
    const snapshot = slice.map(e => ({ ep: e, prev: e.status }))
    slice.forEach((e) => { e.status = 'watched' })

    if (isDevMock.value) {
      pushToast(`已看到 EP.${targetEp.code}`, 'success')
      return
    }

    try {
      await updateEpisodeWatchedTill(targetEp.id, slice.map(e => e.id), activeUser.value.gh)
      pushToast(`已将 1 ~ ${targetEp.code} 标为看过`, 'success')
    }
    catch (err: any) {
      snapshot.forEach(({ ep, prev }) => { ep.status = prev })
      pushToast(`批量标记失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  const commentPageMap = ref<Record<string, number>>({})
  const commentExhaustedMap = ref<Record<string, boolean>>({})

  async function loadMoreSubjectComments(subjectId: string) {
    const sub = subjectCache.value[subjectId]
    if (!sub)
      return
    if (isDevMock.value) {
      commentExhaustedMap.value[subjectId] = true
      pushToast('演示模式已展示全部短评', 'info')
      return
    }
    const nextPage = (commentPageMap.value[subjectId] || 0) + 1
    try {
      const doc = await fetchSameOriginDocument(`/subject/${subjectId}/comments?page=${nextPage}`)
      const incoming = parseSubjectComments(doc, `cmtp${nextPage}`)
      if (incoming.length === 0) {
        commentExhaustedMap.value[subjectId] = true
        pushToast('已没有更多吐槽', 'info')
        return
      }
      const existingKeys = new Set(sub.comments.map(c => `${c.user.id || c.user.name}::${c.content}`))
      let added = 0
      for (const item of incoming) {
        const key = `${item.user.id || item.user.name}::${item.content}`
        if (!existingKeys.has(key)) {
          existingKeys.add(key)
          sub.comments.push(item)
          added++
        }
      }
      commentPageMap.value[subjectId] = nextPage
      if (incoming.length < 15) {
        commentExhaustedMap.value[subjectId] = true
      }
      else if (added === 0 && nextPage === 1) {
        // 第 1 页可能与条目页默认 10 条重合，自动继续拉第 2 页
        await loadMoreSubjectComments(subjectId)
      }
    }
    catch (err: any) {
      pushToast(`加载更多吐槽失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function loadAllSubjectEpisodes(subjectId: string) {
    const sub = subjectCache.value[subjectId]
    if (!sub || isDevMock.value)
      return
    try {
      const doc = await fetchSameOriginDocument(`/subject/${subjectId}/ep`)
      const fullList = parseFullEpisodeListPage(doc)
      if (fullList.length > 0) {
        sub.episodes = fullList
        sub.hasMoreEpsOnSubpage = false
        pushToast(`已展开全部 ${fullList.length} 话`, 'success')
      }
    }
    catch (err: any) {
      pushToast(`加载全集失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function saveCollection(subjectId: string, nextState: CollectionState) {
    const sub = subjectCache.value[subjectId]
    if (!sub)
      return
    const prev = { ...sub.collection }
    sub.collection = { ...nextState }

    if (isDevMock.value) {
      pushToast('收藏与评价已保存', 'success')
      return
    }

    try {
      await updateSubjectCollection(subjectId, nextState, activeUser.value.gh)
      pushToast('收藏与评价已保存', 'success')
    }
    catch (err: any) {
      sub.collection = prev
      pushToast(`保存失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function uncollectSubject(subjectId: string) {
    const sub = subjectCache.value[subjectId]
    if (!sub)
      return
    const prev = { ...sub.collection }
    sub.collection = { interest: '', rating: 0, tags: '', comment: '', privacy: false }

    if (isDevMock.value) {
      pushToast('已取消收藏', 'info')
      return
    }

    try {
      await removeSubjectCollection(subjectId, activeUser.value.gh)
      pushToast('已取消收藏', 'info')
    }
    catch (err: any) {
      sub.collection = prev
      pushToast(`取消收藏失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  const STATUS_SLUG_TO_INTEREST: Partial<Record<CollectionStatusSlug, InterestType>> = {
    wish: '1',
    collect: '2',
    do: '3',
    on_hold: '4',
    dropped: '5',
  }

  function purgeUserCollectionCaches(uid: string, keepUrl?: string) {
    const enc = encodeURIComponent(uid)
    for (const key of Object.keys(userCache.value)) {
      if (key === keepUrl)
        continue
      if (key.includes(`/list/${enc}`) || key === `/user/${enc}`) {
        delete userCache.value[key]
      }
    }
  }

  /**
   * 在本人个人收藏列表页内直接修改条目收藏状态、评分、标签或短评
   */
  async function saveUserListCollection(
    item: UserCollectionItem,
    nextState: CollectionState,
  ) {
    const page = activeUserPage.value
    if (!page)
      return

    const curExpectedInterest = STATUS_SLUG_TO_INTEREST[page.collection.status]
    const prevSnapshot = {
      myStars: item.myStars,
      tags: [...item.tags],
      comment: item.comment,
    }
    const listRef = page.collection.items
    const idx = listRef.findIndex(x => x.id === item.id)

    item.myStars = nextState.rating
    item.tags = nextState.tags.split(/\s+/).map(s => s.trim()).filter(Boolean)
    item.comment = nextState.comment

    let removedFromCurrentList = false
    if (curExpectedInterest && nextState.interest !== curExpectedInterest && idx >= 0) {
      listRef.splice(idx, 1)
      removedFromCurrentList = true
    }

    if (subjectCache.value[item.id]) {
      subjectCache.value[item.id].collection = { ...nextState }
    }

    if (isDevMock.value) {
      pushToast('片单评价已更新', 'success')
      return
    }

    try {
      await updateSubjectCollection(item.id, nextState, activeUser.value.gh)
      purgeUserCollectionCaches(page.owner.id, page.url)
      pushToast(removedFromCurrentList ? '已转移至对应收藏分组' : '片单评价已保存', 'success')
    }
    catch (err: any) {
      item.myStars = prevSnapshot.myStars
      item.tags = prevSnapshot.tags
      item.comment = prevSnapshot.comment
      if (removedFromCurrentList && idx >= 0) {
        listRef.splice(idx, 0, item)
      }
      pushToast(`保存失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function removeUserListCollection(item: UserCollectionItem) {
    const page = activeUserPage.value
    if (!page)
      return
    const listRef = page.collection.items
    const idx = listRef.findIndex(x => x.id === item.id)
    if (idx >= 0)
      listRef.splice(idx, 1)

    if (isDevMock.value) {
      pushToast(`已从收藏移除《${item.title}》`, 'info')
      return
    }

    try {
      await removeSubjectCollection(item.id, activeUser.value.gh)
      purgeUserCollectionCaches(page.owner.id, page.url)
      pushToast(`已从收藏移除《${item.title}》`, 'info')
    }
    catch (err: any) {
      if (idx >= 0)
        listRef.splice(idx, 0, item)
      pushToast(`取消收藏失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function submitUserTimelineSay(text: string) {
    const page = activeUserPage.value
    const trimmed = text.trim()
    if (!trimmed)
      return

    if (isDevMock.value) {
      if (page?.tab === 'timeline') {
        page.timeline.items.unshift({
          id: `say_${Date.now()}`,
          dateHeader: '刚刚',
          user: {
            id: page.owner.id,
            name: page.owner.name,
            avatar: page.owner.avatar,
            url: `/user/${page.owner.id}`,
          },
          action: '说',
          targetText: '',
          targetUrl: '',
          comment: trimmed,
          time: '刚刚',
        })
      }
      pushToast('状态吐槽已发布', 'success')
      return
    }

    const formhash = page?.timeline.sayFormhash || activeUser.value.gh
    await postTimelineSay(trimmed, formhash)
    pushToast('状态吐槽已发布', 'success')

    if (page) {
      const freshDoc = await fetchSameOriginDocument(page.url)
      userCache.value[page.url] = mergeOwnerBannerCache(parseUserPage(freshDoc, page.url))
    }
    myTimelineCache.value = {}
  }

  async function deleteUserTimelineEntry(item: TimelineEntry): Promise<boolean> {
    const page = activeUserPage.value
    const pageItems = page?.tab === 'timeline' ? page.timeline.items : null
    const pageIdx = pageItems ? pageItems.findIndex(it => it.id === item.id) : -1
    const savedHeader = item.dateHeader
    let transferredHeader = false

    // 1. 乐观移除（若被删项带有日期分组标题，则顺延给紧邻的下一条未带标题的记录）
    if (pageItems && pageIdx >= 0) {
      pageItems.splice(pageIdx, 1)
      if (savedHeader && pageItems[pageIdx] && !pageItems[pageIdx].dateHeader) {
        pageItems[pageIdx].dateHeader = savedHeader
        transferredHeader = true
      }
    }

    // 同步乐观移除首页「我的动态」缓存中的对应记录
    const cacheBackup: Array<{ key: TimelineFilterType, idx: number, entry: TimelineEntry }> = []
    for (const key of Object.keys(myTimelineCache.value) as TimelineFilterType[]) {
      const list = myTimelineCache.value[key]
      if (!list)
        continue
      const idx = list.findIndex(it => it.id === item.id)
      if (idx >= 0) {
        cacheBackup.push({ key, idx, entry: list[idx] })
        list.splice(idx, 1)
      }
    }

    if (isDevMock.value) {
      pushToast('已删除该条时间线', 'info')
      return true
    }

    try {
      const gh = page?.timeline.sayFormhash || activeUser.value.gh
      await deleteTimelineItem(item.deleteUrl || item.id, gh)
      // 清除同一用户其它筛选标签页的旧缓存，避免切换后残留
      const ownerId = page?.owner.id || activeUser.value.id
      if (ownerId) {
        const prefix = `/user/${encodeURIComponent(ownerId)}/timeline`
        for (const k of Object.keys(userCache.value)) {
          if (k !== page?.url && k.startsWith(prefix)) {
            delete userCache.value[k]
          }
        }
      }
      pushToast('已删除该条时间线', 'info')
      return true
    }
    catch (err: any) {
      // 失败回滚
      if (pageItems && pageIdx >= 0) {
        if (transferredHeader && pageItems[pageIdx]) {
          pageItems[pageIdx].dateHeader = undefined
        }
        pageItems.splice(pageIdx, 0, item)
      }
      for (const b of cacheBackup) {
        const list = myTimelineCache.value[b.key]
        if (list)
          list.splice(b.idx, 0, b.entry)
      }
      pushToast(`删除时间线失败：${err?.message || '未知错误'}`, 'error')
      return false
    }
  }

  async function loadTimelineReplies(replyUrl: string): Promise<TimelineRepliesData> {
    if (isDevMock.value) {
      return {
        replies: [],
        canReply: true,
        formAction: replyUrl,
        formhash: 'mock-gh',
        inputName: 'content',
      }
    }
    const doc = await fetchSameOriginDocument(replyUrl)
    return parseTimelineStatusReplies(doc, replyUrl)
  }

  async function replyToTimelineEntry(
    item: TimelineEntry,
    form: TimelineRepliesData,
    text: string,
  ): Promise<TimelineRepliesData> {
    const trimmed = text.trim()
    if (!trimmed)
      throw new Error('请输入回复内容')

    if (isDevMock.value) {
      const next: TimelineRepliesData = {
        ...form,
        replies: [
          ...form.replies,
          {
            id: `tr_${Date.now()}`,
            userId: activeUser.value.id || 'me',
            userName: activeUser.value.name || '我',
            userUrl: activeUser.value.url || '/user/me',
            content: trimmed,
            time: '刚刚',
          },
        ],
      }
      item.replyCount = next.replies.length
      pushToast('回复已发送', 'success')
      return next
    }

    const fh = form.formhash || activeUser.value.gh
    await submitTimelineReply(form.formAction, fh, trimmed, form.inputName)
    pushToast('回复已发送', 'success')
    const freshDoc = await fetchSameOriginDocument(item.replyUrl || form.formAction)
    const freshData = parseTimelineStatusReplies(freshDoc, item.replyUrl || form.formAction)
    item.replyCount = freshData.replies.length
    return freshData
  }

  async function toggleUserFriendRelation(page: UserPageData) {
    const targetHref = page.owner.isFriend ? page.owner.disconnectHref : page.owner.connectHref
    if (!targetHref && !isDevMock.value)
      return

    const nextFriend = !page.owner.isFriend
    page.owner.isFriend = nextFriend

    if (isDevMock.value) {
      pushToast(nextFriend ? `已添加 ${page.owner.name} 为好友` : `已解除与 ${page.owner.name} 的好友关系`, 'success')
      return
    }

    try {
      await triggerSameOriginAction(targetHref)
      pushToast(nextFriend ? `已添加 ${page.owner.name} 为好友` : '已解除好友关系', 'success')
      const ovUrl = `/user/${encodeURIComponent(page.owner.id)}`
      fetchSameOriginDocument(ovUrl).then((doc) => {
        const refreshed = mergeOwnerBannerCache(parseUserPage(doc, ovUrl))
        userCache.value[ovUrl] = refreshed
        page.owner.isFriend = refreshed.owner.isFriend
        page.owner.connectHref = refreshed.owner.connectHref
        page.owner.disconnectHref = refreshed.owner.disconnectHref
      }).catch(() => {})
    }
    catch (err: any) {
      page.owner.isFriend = !nextFriend
      pushToast(`操作失败：${err?.message || '未知错误'}`, 'error')
    }
  }

  async function toggleMonoCollect(page: MonoPageData) {
    if (!page.collectActionUrl && !isDevMock.value) {
      pushToast('请先登录 Bangumi 后收藏人物', 'info')
      return
    }
    const prev = page.isCollected
    const next = !prev
    page.isCollected = next
    page.totalCollectors = Math.max(0, page.totalCollectors + (next ? 1 : -1))

    if (isDevMock.value) {
      pushToast(next ? `已收藏「${page.nameCn || page.name}」` : '已取消收藏', 'success')
      return
    }

    try {
      await triggerSameOriginAction(page.collectActionUrl)
      pushToast(next ? `已收藏「${page.nameCn || page.name}」` : '已取消收藏', 'success')
      const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(page.url)
      monoCache.value[page.url] = enrichMonoWithWatching(parseMonoPage(doc, page.url, rawHtml))
    }
    catch (err: any) {
      page.isCollected = prev
      page.totalCollectors = Math.max(0, page.totalCollectors + (prev ? 1 : -1))
      pushToast(`收藏操作失败：${err?.message || '网络异常'}`, 'error')
    }
  }

  async function submitPageReply(
    scope: 'topic' | 'mono',
    pageUrl: string,
    form: TopicReplyFormState,
    rawContent: string,
    target?: TopicReplyTargetMeta | null,
  ) {
    const trimmed = rawContent.trim()
    if (!trimmed)
      return

    if (isDevMock.value) {
      const container = scope === 'topic' ? topicCache.value[pageUrl] : monoCache.value[pageUrl]
      if (container) {
        const viewer = activeUser.value
        const safeHtml = trimmed
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\n/g, '<br>')
        if (target) {
          const hitFloor = container.floors.find(f => f.id === target.postId)
          if (hitFloor) {
            const subNum = hitFloor.subReplies.length + 1
            hitFloor.subReplies.push({
              id: `mock_sub_${Date.now()}`,
              floor: `${hitFloor.floor}-${subNum}`,
              time: '刚刚',
              user: {
                id: viewer.id || 'tsugumi_dev',
                name: viewer.name || '冴えない彼女',
                avatar: viewer.avatar || '/covers/c02.jpg',
                url: viewer.url || '/user/tsugumi_dev',
                sign: '',
              },
              isOp: false,
              contentHtml: target.subPostType === 1 && target.authorName
                ? `<div class="quote"><q><strong>${target.authorName}</strong>：${target.plainQuote}</q></div>${safeHtml}`
                : safeHtml,
              plainText: trimmed,
              likes: [],
              replyMeta: null,
            })
          }
        }
        else {
          const nextNum = (container.floors[container.floors.length - 1]?.numericFloor || 1) + 1
          container.floors.push({
            id: `mock_fl_${Date.now()}`,
            floor: `#${nextNum}`,
            numericFloor: nextNum,
            time: '刚刚',
            user: {
              id: viewer.id || 'tsugumi_dev',
              name: viewer.name || '冴えない彼女',
              avatar: viewer.avatar || '/covers/c02.jpg',
              url: viewer.url || '/user/tsugumi_dev',
              sign: '',
            },
            isOp: false,
            contentHtml: safeHtml,
            plainText: trimmed,
            likes: [],
            likeTotal: 0,
            subReplies: [],
            replyMeta: null,
          })
        }
      }
      pushToast('回复已发表', 'success')
      return
    }

    await submitBangumiReply(form, trimmed, target)
    pushToast('回复已发表', 'success')
    const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(pageUrl)
    if (scope === 'topic') {
      topicCache.value[pageUrl] = parseTopicPage(doc, pageUrl, rawHtml)
    }
    else {
      monoCache.value[pageUrl] = enrichMonoWithWatching(parseMonoPage(doc, pageUrl, rawHtml))
    }
  }

  function openEditModal(opts: { editUrl: string, label: string, scope: 'topic' | 'mono', pageUrl: string }) {
    if (!opts.editUrl)
      return
    editModal.value = {
      open: true,
      label: opts.label,
      editUrl: opts.editUrl,
      scope: opts.scope,
      pageUrl: opts.pageUrl,
    }
  }

  function closeEditModal() {
    editModal.value.open = false
  }

  async function refreshAfterEdit(scope: 'topic' | 'mono', pageUrl: string) {
    if (!pageUrl || isDevMock.value)
      return
    const { doc, rawHtml } = await fetchSameOriginHtmlAndDocument(pageUrl)
    if (scope === 'topic') {
      topicCache.value[pageUrl] = parseTopicPage(doc, pageUrl, rawHtml)
    }
    else {
      monoCache.value[pageUrl] = enrichMonoWithWatching(parseMonoPage(doc, pageUrl, rawHtml))
    }
  }

  /**
   * 切换或新增楼层/主楼贴贴反应：
   * - 遵循 Bangumi 单楼层单人互斥规则：点新表情时自动撤销同楼层原先选中的旧表情（若旧表情归零则移除）；
   * - 新贴上时标记 `liveSelected = true` 以触发原版同款果冻弹跳 + 粒子绽放动画；
   * - 请求成功后用原站返回的最新 `json.data` 权威对齐全楼层反应列表与人数，失败时完整回滚快照。
   */
  async function toggleFloorLike(
    reactionsList: TopicLikeReaction[],
    valueOrReaction: TopicLikeReaction | string,
    likeTarget?: TopicLikeTarget | null,
  ) {
    const targetVal = typeof valueOrReaction === 'string'
      ? valueOrReaction
      : valueOrReaction.value
    if (!targetVal)
      return

    let hit = reactionsList.find(r => r.value === targetVal)
    const gh = activeUser.value.gh
    const href = hit?.href || (likeTarget ? buildBangumiLikeHref(likeTarget, targetVal, gh) : '')
    if (!href && !isDevMock.value)
      return

    // 保留操作前深拷贝快照以便异常回滚
    const snapshot: TopicLikeReaction[] = reactionsList.map(r => ({
      ...r,
      users: r.users ? r.users.map(u => ({ ...u })) : undefined,
    }))
    const wasSelected = Boolean(hit?.selected)
    const myId = activeUser.value.id || ''
    const myName = activeUser.value.name || myId || '我'
    const myUserEntry = myId
      ? { id: myId, name: myName, url: `/user/${encodeURIComponent(myId)}` }
      : null

    const removeSelfFromReaction = (item: TopicLikeReaction) => {
      if (!myId || !item.users)
        return
      item.users = item.users.filter(u => u.id !== myId)
      const head = item.users.slice(0, 10).map(u => u.name).join('、')
      item.usersText = item.users.length > 10 ? `${head} 等 ${item.total} 人` : head
    }

    const addSelfToReaction = (item: TopicLikeReaction) => {
      if (!myUserEntry)
        return
      const nextUsers = item.users ? [...item.users] : []
      if (!nextUsers.some(u => u.id === myUserEntry.id)) {
        nextUsers.unshift(myUserEntry)
      }
      item.users = nextUsers
      const head = nextUsers.slice(0, 10).map(u => u.name).join('、')
      item.usersText = nextUsers.length > 10 ? `${head} 等 ${item.total} 人` : head
    }

    // 清理同楼层所有旧的 liveSelected 动画标记，并按单人互斥规则撤销此前已选的其他表情
    for (let i = reactionsList.length - 1; i >= 0; i--) {
      const item = reactionsList[i]
      item.liveSelected = false
      if (item.value !== targetVal && item.selected) {
        item.selected = false
        item.total = Math.max(0, item.total - 1)
        removeSelfFromReaction(item)
        if (item.total === 0) {
          reactionsList.splice(i, 1)
        }
      }
    }

    // 重新定位目标表情（因上方 splice 可能改变索引）
    hit = reactionsList.find(r => r.value === targetVal)
    const willSelect = !wasSelected

    if (willSelect) {
      if (hit) {
        hit.selected = true
        hit.liveSelected = true
        hit.total += 1
        addSelfToReaction(hit)
      }
      else {
        const preset = BANGUMI_LIKE_REACTIONS.find(r => r.value === targetVal)
        reactionsList.push({
          value: targetVal,
          emoji: preset?.emoji || targetVal,
          total: 1,
          usersText: myName,
          users: myUserEntry ? [myUserEntry] : [],
          selected: true,
          liveSelected: true,
          href,
        })
      }
    }
    else if (hit) {
      hit.selected = false
      hit.liveSelected = false
      hit.total = Math.max(0, hit.total - 1)
      removeSelfFromReaction(hit)
      if (hit.total === 0) {
        const idx = reactionsList.indexOf(hit)
        if (idx !== -1)
          reactionsList.splice(idx, 1)
      }
    }

    if (isDevMock.value)
      return

    try {
      const serverData = await toggleBangumiLike(href, gh)
      const relatedId = likeTarget?.relatedId || (() => {
        try {
          return new URL(href, 'https://bgm.tv').searchParams.get('id') || ''
        }
        catch {
          return ''
        }
      })()

      if (serverData && relatedId && Object.prototype.hasOwnProperty.call(serverData, relatedId)) {
        const synced = normalizeLikeReactionsForPost(
          serverData[relatedId],
          relatedId,
          gh,
          activeUser.value.id,
          willSelect ? targetVal : '',
        )
        reactionsList.splice(0, reactionsList.length, ...synced)
      }
    }
    catch (err: any) {
      reactionsList.splice(0, reactionsList.length, ...snapshot)
      pushToast(`贴贴失败：${err?.message || '请确认已登录'}`, 'error')
    }
  }

  return {
    isDevMock,
    devBrowserResolver,
    devUserResolver,
    devMonoResolver,
    devTopicResolver,
    devChannelResolver,
    devMonoPortalResolver,
    devRakuenResolver,
    useNativeUI,
    isDark,
    currentView,
    currentSubjectId,
    pendingSubjectAnchor,
    pendingPostHash,
    currentChannel,
    currentMonoPortalUrl,
    currentRakuenUrl,
    currentBrowserUrl,
    currentUserUrl,
    currentUserUid,
    currentMonoUrl,
    currentTopicUrl,
    isNavigating,
    channelLoading,
    monoPortalLoading,
    rakuenLoading,
    browserLoading,
    userLoading,
    monoLoading,
    topicLoading,
    searchOpen,
    settingsOpen,
    editModal,
    openEditModal,
    closeEditModal,
    refreshAfterEdit,
    historyOpen,
    widgetEditMode,
    widgetCatalogOpen,
    settings,
    subjectHistory,
    pinGroups,
    activePinGroupId,
    homeData,
    subjectCache,
    channelCache,
    monoPortalCache,
    rakuenCache,
    browserCache,
    userCache,
    monoCache,
    topicCache,
    activeSubject,
    activeChannelPage,
    activeMonoPortalPage,
    activeRakuenPage,
    activeBrowser,
    activeUserPage,
    activeMonoPage,
    activeTopicPage,
    activeUser,
    baseSeed,
    effectiveHomeSeed,
    effectiveSubjectSeed,
    themeStyleVars,
    myTimelineFilter,
    myTimelineCache,
    myTimelineLoading,
    myTimelineError,
    activeMyTimeline,
    quickRankChannel,
    quickRankLoading,
    activeQuickRankItems,
    wishChannel,
    wishCache,
    wishLoading,
    wishError,
    activeWishList,
    commentExhaustedMap,
    toasts,
    syncDocumentFlags,
    notifyBadgeCount,
    notifyTooltip,
    showNotifyBell,
    refreshNotifyStatus,
    toggleTheme,
    setDark,
    clearLingerAccent,
    setUseNativeUI,
    pushToast,
    syncSubjectCoverAndHistory,
    removeHistoryItem,
    clearSubjectHistory,
    loadPersonalTimeline,
    enrichHomeCalendarIfNeeded,
    enrichHomeFeaturedIfNeeded,
    loadQuickRank,
    loadUserWishList,
    startWatchingFromWish,
    loadChannelRankPreview,
    loadRakuenStream,
    loadRakuenReaderTarget,
    isWidgetInstalled,
    syncEnabledWidgetsData,
    addWidget,
    removeWidget,
    setWidgetSize,
    moveWidget,
    reorderWidgets,
    resetDefaultWidgets,
    addPinGroup,
    removePinGroup,
    isSubjectPinned,
    togglePinSubject,
    pinSubjectByInput,
    bootstrapFromCurrentDocument,
    navigateTo,
    openSubjectComments,
    hydrateFromLocation,
    markSingleEpisode,
    checkInNextEpisode,
    markWatchedTill,
    loadMoreSubjectComments,
    loadAllSubjectEpisodes,
    saveCollection,
    uncollectSubject,
    saveUserListCollection,
    removeUserListCollection,
    submitUserTimelineSay,
    deleteUserTimelineEntry,
    loadTimelineReplies,
    replyToTimelineEntry,
    toggleUserFriendRelation,
    toggleMonoCollect,
    submitPageReply,
    toggleFloorLike,
  }
})
