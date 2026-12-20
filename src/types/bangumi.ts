/**
 * Tsugumi 领域数据模型定义（纯数据结构层，与 UI 框架及主题样式完全解耦）
 *
 * 分层约定：
 * - `src/parsers/*` 将 Bangumi 原站 HTML Document（或公开 v0 API）转换为本文件定义的结构化数据；
 * - 任何自定义布局、分支 Fork 或未来多主题只需消费这些纯数据类型即可。
 */

export type EpStatus = 'watched' | 'queue' | 'drop' | 'air' | 'na'
export type SubjectCategory = 'all' | 'anime' | 'book' | 'real' | 'music' | 'game'
export type InterestType = '' | '1' | '2' | '3' | '4' | '5' // 1:想看 2:看过 3:在看 4:搁置 5:抛弃

export interface UserProfile {
  id: string
  name: string
  avatar: string
  url: string
  isLoggedIn: boolean
  gh: string
  notifyCount: number
}

export interface EpisodeItem {
  id: string
  sort: number
  code: string // '01', '12', 'SP1', etc.
  cat: string // '本篇' | 'SP' | 'OP' | 'ED' | ...
  titleJp: string
  titleCn: string
  airDate: string
  duration: string
  comments: number
  status: EpStatus
  url: string
}

export interface WatchingSubject {
  id: string
  title: string
  titleJp: string
  cover: string
  type: SubjectCategory
  watchedCount: number
  totalCount: number | null // null 表示未知(??)
  isOnAir: boolean
  nextEp?: {
    id: string
    code: string
    title: string
  }
  episodes: EpisodeItem[]
  volsWatched?: number
  volsTotal?: number | null
}

export interface CalendarSubject {
  id: string
  title: string
  titleJp: string
  cover: string
  score?: number
  following?: boolean
  weekday: number // 1=Mon ... 7=Sun
}

export interface TimelineEntry {
  id: string
  dateHeader?: string
  user: {
    id: string
    name: string
    avatar: string
    url: string
  }
  action: string
  targetText: string
  targetUrl: string
  extraTargets?: Array<{
    text: string
    url: string
  }>
  actionSuffix?: string
  comment: string
  stars?: number // 1..10 收藏打分（若有）
  time: string
  exactTime?: string
  source?: string
  deleteUrl?: string
  replyUrl?: string
  replyCount?: number
  thumbs?: Array<{
    url: string
    image: string
    title?: string
  }>
  likes?: TopicLikeReaction[]
  likeTarget?: TopicLikeTarget | null
  subject?: {
    id: string
    title: string
    subtitle: string
    url: string
    cover: string
    info: string
    score: string
    votes: string
  }
}

export interface TimelineReplyItem {
  id: string
  userId: string
  userName: string
  userUrl: string
  content: string
  time: string
}

export interface TimelineRepliesData {
  replies: TimelineReplyItem[]
  canReply: boolean
  formAction: string
  formhash: string
  inputName: string
}

export type TimelineFilterType = 'all' | 'progress' | 'subject' | 'say' | 'blog'

export interface UserTimelinePageData {
  userId: string
  userName: string
  avatar: string
  items: TimelineEntry[]
}

export interface TopicEntry {
  id: string
  title: string
  url: string
  replies: number
  sourceTitle: string
  sourceUrl: string
  kind: 'group' | 'subject'
  user: {
    name: string
    avatar: string
    url: string
  }
}

export interface FeaturedSubject {
  id: string
  title: string
  cover: string
  category: string
  watchers: string
}

export interface AnnouncementItem {
  date: string
  title: string
  url: string
}

export interface HomePageData {
  user: UserProfile
  watching: WatchingSubject[]
  calendar: Record<number, CalendarSubject[]> // 1..7
  todayWeekday: number
  timeline: TimelineEntry[]
  groupTopics: TopicEntry[]
  subjectTopics: TopicEntry[]
  featured: FeaturedSubject[]
  announcements: AnnouncementItem[]
}

export interface InfoboxField {
  label: string
  value: string
  links: Array<{ text: string, href: string }>
}

export interface StaffPersonEntry {
  name: string
  href: string
  note: string // 如集数标注 "1, 9" 或兼任说明
}

export interface StaffRoleGroup {
  role: string
  people: StaffPersonEntry[]
}

export interface StructuredInfobox {
  metaLine: string // 精炼眉题，如 "TV · 2023年9月29日 · 28话 · MADHOUSE"
  metaSpecs: InfoboxField[] // 基础档案规格（话数、放送日、平台、出版社等）
  coreCreators: StaffRoleGroup[] // 核心主创席位（最多 6 席直出）
  departments: StaffRoleGroup[] // 职位透视芯片云（分镜、演出、作画监督、原画等）
}

export interface CharacterCard {
  id: string
  name: string
  nameCn: string
  role: string
  avatar: string
  cvName: string
  cvUrl: string
  commentCount: string
}

export interface RelationItem {
  id: string
  relation: string
  title: string
  titleCn: string
  cover: string
}

export interface ScoreBucket {
  score: number // 10..1
  count: number
  percent: number
}

export interface SubjectComment {
  id: string
  user: {
    id: string
    name: string
    avatar: string
    url: string
  }
  stars: number // 1..10 (0 if unrated)
  statusText: string
  time: string
  content: string
}

export interface SubjectReview {
  id: string
  title: string
  url: string
  excerpt: string
  authorName: string
  authorUrl: string
  avatar: string
  time: string
  replies: string
}

export interface SubjectTopicRow {
  title: string
  url: string
  authorName: string
  authorUrl: string
  replies: string
  date: string
}

export interface CollectionState {
  interest: InterestType // ''=未收藏, '1'=想看, '2'=看过, '3'=在看, '4'=搁置, '5'=抛弃
  rating: number // 0..10
  tags: string
  comment: string
  privacy: boolean
}

export interface SubjectCollectionStats {
  wish: number
  collect: number
  doing: number
  onHold: number
  dropped: number
}

export interface SubjectFriendRating {
  score: number
  label: string
  countText: string
  href: string
}

export interface SubjectRecommendedIndex {
  id: string
  title: string
  url: string
  authorName: string
  authorUrl: string
  avatar: string
}

export interface SubjectPageData {
  id: string
  titleCn: string
  titleJp: string
  typeTag: string // TV / WEB / 剧场版 / 漫画 / 游戏 ...
  category: SubjectCategory // anime / book / music / game / real
  cover: string
  summary: string
  infobox: InfoboxField[]
  structuredInfobox: StructuredInfobox
  tags: Array<{ name: string, count: number, url: string }>
  rating: {
    score: number
    totalVotes: number
    rank: number | null
    label: string
    buckets: ScoreBucket[]
  }
  friendRating: SubjectFriendRating | null
  collection: CollectionState
  collectionStats: SubjectCollectionStats
  episodes: EpisodeItem[]
  hasMoreEpsOnSubpage: boolean
  characters: CharacterCard[]
  relations: RelationItem[]
  comments: SubjectComment[]
  reviews: SubjectReview[]
  boardTopics: SubjectTopicRow[]
  whoWatches: Array<{ name: string, url: string, avatar: string, status: string, stars?: number }>
  recommendedIndices: SubjectRecommendedIndex[]
  subNavLinks: Array<{ label: string, href: string }>
  user: UserProfile
}

export interface HistorySubjectItem {
  id: string
  title: string
  titleJp: string
  cover: string
  typeTag: string
  hue?: number
  sat?: number
  visitedAt: number
}

// ============================================================================
// P1：排行榜 / 分类索引 / 标签浏览 / 全站搜索 统一数据模型
// ============================================================================

export type BrowserViewKind =
  | 'browser'
  | 'tag'
  | 'tag-index'
  | 'search-subject'
  | 'search-mono'

export interface BrowserNavOption {
  label: string
  href: string
  active: boolean
}

export interface BrowserFacetGroup {
  title: string
  options: BrowserNavOption[]
}

export interface BrowserSubjectItem {
  id: string
  titleCn: string
  titleJp: string
  cover: string
  category: SubjectCategory
  rank: number | null
  info: string
  infoParts: string[]
  score: number | null
  votes: number
  collected: boolean
  collectTag: string // 如 "在看" / "已收藏" / 个人标签摘要
  myStars: number
}

export interface MonoSearchItem {
  id: string
  kind: 'character' | 'person'
  url: string
  name: string
  nameCn: string
  avatar: string
  info: string
  comments: string
}

export interface TagCloudEntry {
  name: string
  href: string
  count: number
}

export interface BrowserPagination {
  current: number
  totalText: string
  prevHref: string
  nextHref: string
  pages: Array<{ label: string, href: string, active: boolean }>
}

export interface BrowserPageData {
  kind: BrowserViewKind
  channel: SubjectCategory // 'anime' | 'book' | 'music' | 'game' | 'real' | 'all'
  url: string
  title: string
  tagKeyword: string
  searchKeyword: string
  searchCat: string
  sortOptions: BrowserNavOption[]
  facets: BrowserFacetGroup[]
  searchScopes: BrowserFacetGroup[]
  items: BrowserSubjectItem[]
  monoItems: MonoSearchItem[]
  tagCloud: TagCloudEntry[]
  pagination: BrowserPagination
  user: UserProfile
}

// ============================================================================
// P5（提前重点推进）：个人主页（时光机）及全部一级子页面统一数据模型
// ============================================================================

export type UserTabId =
  | 'overview'
  | 'collections'
  | 'timeline'
  | 'mono'
  | 'blog'
  | 'index'
  | 'groups'
  | 'friends'
  | 'wiki'

export type CollectionStatusSlug =
  | 'overview'
  | 'wish'
  | 'collect'
  | 'do'
  | 'on_hold'
  | 'dropped'

export interface UserNetworkBadge {
  service: string
  color: string
  value: string
  href: string
}

export interface UserProfileBanner {
  id: string
  name: string
  avatar: string
  joinDate: string
  bio: string
  bioHtml: string
  networkServices: UserNetworkBadge[]
  isSelf: boolean
  isFriend: boolean
  syncPercent: number | null
  syncCommonCount: number | null
  connectHref: string
  disconnectHref: string
  pmHref: string
}

export interface UserNavTab {
  id: UserTabId | 'doujin'
  label: string
  href: string
  active: boolean
  external?: boolean
}

export interface UserStatsSummary {
  channel: SubjectCategory
  label: string
  total: number
  completed: number
  completionRate: string
  meanScore: string
  stdDev: string
  ratedCount: number
  buckets: ScoreBucket[]
}

export interface UserShowcaseSubject {
  id: string
  title: string
  subtitle: string
  cover: string
}

export interface UserOverviewCategoryBlock {
  channel: Exclude<SubjectCategory, 'all'>
  label: string
  href: string
  counts: Array<{
    status: Exclude<CollectionStatusSlug, 'overview'>
    label: string
    count: number
    href: string
  }>
  groups: Array<{
    label: string
    items: UserShowcaseSubject[]
  }>
}

export interface UserCapsuleItem {
  id: string
  action: string
  targetText: string
  targetUrl: string
  plainText: string
  time: string
}

export interface UserBlogEntry {
  id: string
  title: string
  url: string
  cover: string
  excerpt: string
  time: string
  replies: string
  tags: Array<{ name: string, href: string }>
}

export interface UserIndexEntry {
  id: string
  title: string
  url: string
  desc: string
  createdAt: string
  updatedAt: string
  stats: Array<{ label: string, count: number }>
}

export interface UserMonoCard {
  id: string
  kind: 'character' | 'person'
  name: string
  subtitle: string
  avatar: string
  url: string
}

export interface UserFriendCard {
  id: string
  name: string
  avatar: string
  url: string
}

export interface UserGroupCard {
  id: string
  name: string
  icon: string
  members: string
  url: string
}

export interface UserWikiRecord {
  id: string
  targetTitle: string
  targetUrl: string
  comment: string
  isAlarm: boolean
  time: string
}

export interface UserCollectionItem {
  id: string
  title: string
  subtitle: string
  cover: string
  info: string
  infoParts: string[]
  myStars: number
  collectedAt: string
  tags: string[]
  comment: string
  canEdit: boolean
}

export interface UserTagFilterItem {
  name: string
  count: number
  href: string
  active: boolean
}

export interface UserPageData {
  tab: UserTabId
  url: string
  owner: UserProfileBanner
  navTabs: UserNavTab[]
  subTabs: BrowserNavOption[]
  statsByChannel: Partial<Record<SubjectCategory, UserStatsSummary>>
  overview: {
    categories: UserOverviewCategoryBlock[]
    capsule: UserCapsuleItem[]
    blogs: UserBlogEntry[]
    indices: UserIndexEntry[]
    mono: UserMonoCard[]
    friends: UserFriendCard[]
    groups: UserGroupCard[]
    totalGroupsCount: number
  }
  collection: {
    channel: Exclude<SubjectCategory, 'all'>
    status: CollectionStatusSlug
    activeTag: string
    sortOptions: BrowserNavOption[]
    items: UserCollectionItem[]
    overviewGroups: Array<{
      label: string
      count: number
      href: string
      items: UserShowcaseSubject[]
    }>
    tags: UserTagFilterItem[]
  }
  timeline: {
    activeFilter: string
    filterOptions: BrowserNavOption[]
    canPostSay: boolean
    sayFormhash: string
    rssUrl?: string
    items: TimelineEntry[]
  }
  mono: {
    subKind: 'overview' | 'character' | 'person'
    characters: UserMonoCard[]
    persons: UserMonoCard[]
    items: UserMonoCard[]
  }
  blog: {
    activeTag: string
    items: UserBlogEntry[]
    tags: Array<{ name: string, href: string, active: boolean }>
  }
  index: {
    subKind: 'created' | 'collected'
    items: UserIndexEntry[]
  }
  groups: {
    items: UserGroupCard[]
  }
  friends: {
    subKind: 'friends' | 'rev_friends'
    items: UserFriendCard[]
  }
  wiki: {
    subKind: string
    items: UserWikiRecord[]
  }
  pagination: BrowserPagination
  user: UserProfile
}

// ============================================================================
// P3：通用楼层讨论流（单集讨论 / 小组帖 / 条目讨论帖 / 日志长评 / 人物讨论共用）
// ============================================================================

export type TopicViewKind = 'ep' | 'group-topic' | 'subject-topic' | 'blog'

export interface TopicLikeTarget {
  type: string // 8=小组帖, 10=条目讨论, 11=章节讨论, 20=日志主文, 21=日志评论
  mainId: string
  relatedId: string
}

export interface TopicLikeUser {
  id: string
  name: string
  url: string
}

export interface TopicLikeReaction {
  value: string
  emoji: string // 如 "41" -> /img/smiles/tv/41.gif
  total: number
  usersText: string
  users?: TopicLikeUser[]
  selected: boolean
  liveSelected?: boolean // 刚由用户点击触发贴上时置为 true，驱动粒子绽放与果冻弹跳特效
  href: string
}

export interface TopicReplyTargetMeta {
  type: string
  topicId: string
  postId: string
  subReplyId: string
  subReplyUid: string
  postUid: string
  subPostType: number // 0 = 回复主楼层, 1 = 回复楼中楼
  authorName: string
  plainQuote: string
}

export interface TopicSubReply {
  id: string
  floor: string // 如 "#2-1"
  time: string
  user: {
    id: string
    name: string
    avatar: string
    url: string
    sign: string
  }
  isOp: boolean
  contentHtml: string
  plainText: string
  likes: TopicLikeReaction[]
  likeTarget?: TopicLikeTarget | null
  replyMeta: TopicReplyTargetMeta | null
  editUrl?: string
}

export interface TopicCommentFloor {
  id: string
  floor: string // 如 "#2"
  numericFloor: number
  time: string
  user: {
    id: string
    name: string
    avatar: string
    url: string
    sign: string
  }
  isOp: boolean
  contentHtml: string
  plainText: string
  likes: TopicLikeReaction[]
  likeTotal: number
  likeTarget?: TopicLikeTarget | null
  subReplies: TopicSubReply[]
  replyMeta: TopicReplyTargetMeta | null
  editUrl?: string
}

export interface TopicReplyFormState {
  canReply: boolean
  action: string
  formhash: string
  lastview: string
}

export interface TopicSideEpItem {
  id: string
  code: string
  title: string
  url: string
  status: 'watched' | 'queue' | 'drop' | 'air' | 'na'
  active: boolean
}

export interface TopicRelatedSubject {
  id: string
  title: string
  subtitle: string
  cover: string
  url: string
}

export interface TopicPageData {
  kind: TopicViewKind
  id: string
  url: string
  title: string
  subtitle: string
  publishedAt: string
  readingMeta: string // 如 "3 分钟阅读" 或 "时长: 24:00 / 首播: 2023-09-29"
  tags: Array<{ name: string, href: string }>
  parentContext: {
    kind: 'subject' | 'group' | 'user'
    id: string
    title: string
    subtitle: string
    cover: string
    url: string
    extraLinks: Array<{ label: string, href: string }>
  } | null
  author: {
    id: string
    name: string
    avatar: string
    url: string
    sign: string
  } | null
  bodyHtml: string
  opPostId: string
  opLikes: TopicLikeReaction[]
  opLikeTarget?: TopicLikeTarget | null
  sideEpisodes: TopicSideEpItem[]
  relatedSubjects: TopicRelatedSubject[]
  floors: TopicCommentFloor[]
  replyForm: TopicReplyFormState
  user: UserProfile
  editUrl?: string
}

export interface BangumiEditFormData {
  editUrl: string
  action: string
  hasTitle: boolean
  title: string
  contentFieldName: string
  content: string
  hasTags: boolean
  tags: string
  hasPublic: boolean
  publicValue: string
  publicOptions: Array<{ value: string, label: string }>
  submitField: { name: string, value: string }
  extraFields: Array<[string, string]>
}

// ============================================================================
// P2：现实人物 (`/person/:id`) 与虚拟角色 (`/character/:id`) 独立页面模型
// ============================================================================

export type MonoKind = 'character' | 'person'
export type MonoTabId = 'overview' | 'works' | 'voice' | 'collabs' | 'album' | 'collections'

export interface MonoWorkItem {
  subjectId: string
  title: string
  subtitle: string
  cover: string
  category: SubjectCategory
  roles: string[] // 如 ["主角"] 或 ["导演", "分镜", "演出"]
  info: string
  score: number | null
  votes: number
  rank: number | null
  collectedStatus: string // 如 "看过" / "在看" / "已收藏" / ""
  actors: Array<{ id: string, name: string, avatar: string, url: string, tag: string }>
  spoiler: boolean
}

export interface MonoVoicePairItem {
  character: {
    id: string
    name: string
    nameCn: string
    avatar: string
    url: string
  }
  subjects: Array<{
    id: string
    title: string
    subtitle: string
    cover: string
    role: string
    collectedStatus: string
  }>
}

export interface MonoRelationItem {
  id: string
  kind: MonoKind
  relation: string // 如 "老师" / "同伴" / "声优"
  name: string
  avatar: string
  url: string
  countNote: string // 如 "(x77)"
  spoiler: boolean
}

export interface MonoCollabItem {
  id: string
  name: string
  avatar: string
  url: string
  countText: string // 如 "x25"
  jobs: string[]
}

export interface MonoPhotoItem {
  id: string
  src: string
  href: string
  caption: string
}

export interface MonoCollectorItem {
  id: string
  name: string
  avatar: string
  url: string
  time: string
}

export interface MonoPageData {
  kind: MonoKind
  id: string
  tab: MonoTabId
  url: string
  name: string
  nameCn: string
  portrait: string
  jobs: string[] // 如 ["声优", "歌手"] 或 ["虚拟角色"]
  summary: string
  infobox: Array<{ label: string, value: string }>
  isCollected: boolean
  collectActionUrl: string // collect?gh=... 或 erase_collect?gh=...
  totalCollectors: number
  navTabs: Array<{ id: MonoTabId, label: string, href: string, active: boolean }>
  facets: BrowserFacetGroup[]
  sortOptions: BrowserNavOption[]
  works: MonoWorkItem[]
  voicePairs: MonoVoicePairItem[]
  relations: MonoRelationItem[]
  collabs: MonoCollabItem[]
  photos: MonoPhotoItem[]
  collectors: MonoCollectorItem[]
  recentCollectors: MonoCollectorItem[]
  recommendedIndices: SubjectRecommendedIndex[]
  floors: TopicCommentFloor[]
  replyForm: TopicReplyFormState
  pagination: BrowserPagination
  user: UserProfile
}

// ─────────────────────────────────────────────────────────────────────────────
// P4a：五大频道门户独立页 (`/anime` · `/book` · `/music` · `/game` · `/real`)
// ─────────────────────────────────────────────────────────────────────────────

export type ChannelSlug = 'anime' | 'book' | 'music' | 'game' | 'real'

export interface ChannelFeaturedItem {
  id: string
  title: string
  cover: string
  watchersText: string
  watcherCount: number
  url: string
}

export interface ChannelBlogItem {
  id: string
  title: string
  url: string
  cover: string
  excerpt: string
  authorName: string
  authorUrl: string
  subjectId: string
  subjectTitle: string
  subjectUrl: string
  time: string
  replies: number
}

export interface ChannelFriendItem {
  subjectId: string
  subjectTitle: string
  cover: string
  url: string
  friendName: string
  friendUrl: string
  action: string
}

export interface ChannelTopicItem {
  id: string
  title: string
  url: string
  replies: number
  subjectId: string
  subjectTitle: string
  subjectUrl: string
  authorName: string
  authorUrl: string
  date: string
}

export interface ChannelFacetGroup {
  label: string
  items: Array<{ label: string, href: string }>
}

export interface ChannelPageData {
  channel: ChannelSlug
  title: string
  trendingSubtitle: string
  trendingMoreUrl: string
  trending: ChannelFeaturedItem[]
  blogsMoreUrl: string
  blogs: ChannelBlogItem[]
  friendWatch: ChannelFriendItem[]
  topics: ChannelTopicItem[]
  facetGroups: ChannelFacetGroup[]
  user: UserProfile
}

// ─────────────────────────────────────────────────────────────────────────────
// P4b：超展开独立页 (`/rakuen` · `/rakuen/topiclist`)
// ─────────────────────────────────────────────────────────────────────────────

export type RakuenItemKind = 'group' | 'subject' | 'ep' | 'crt' | 'prsn' | 'blog'

export interface RakuenTopicItem {
  uidKey: string
  kind: RakuenItemKind
  id: string
  title: string
  rakuenHref: string
  canonicalUrl: string
  avatar: string
  authorId: string
  authorName: string
  replies: number
  sourceTitle: string
  sourceUrl: string
  time: string
}

export interface RakuenFilterState {
  type: string
  filter: string
  url: string
}

export interface RakuenPageData {
  isShellOnly: boolean
  filterState: RakuenFilterState
  items: RakuenTopicItem[]
  user: UserProfile
}

// ─────────────────────────────────────────────────────────────────────────────
// P4c：人物频道门户与角色/人物分类索引 (`/mono` · `/character` · `/person`)
// ─────────────────────────────────────────────────────────────────────────────

export type MonoPortalMode = 'overview' | 'character' | 'person'

export interface MonoPortalCardItem {
  id: string
  kind: 'character' | 'person'
  name: string
  nameCn: string
  avatar: string
  url: string
}

export interface MonoPortalSection {
  title: string
  countText: string
  moreUrl: string
  kind: 'character' | 'person'
  items: MonoPortalCardItem[]
}

export interface MonoPortalDirectoryItem {
  id: string
  kind: 'character' | 'person'
  name: string
  nameCn: string
  avatar: string
  jobs: string[]
  info: string
  comments: number
  url: string
}

export interface MonoPortalFacetGroup {
  title: string
  options: Array<{
    label: string
    href: string
    active: boolean
  }>
}

export interface MonoPortalPageData {
  mode: MonoPortalMode
  url: string
  title: string
  mainSections: MonoPortalSection[]
  sideSections: MonoPortalSection[]
  sortOptions: Array<{
    label: string
    href: string
    active: boolean
  }>
  facets: MonoPortalFacetGroup[]
  directoryItems: MonoPortalDirectoryItem[]
  pagination: BrowserPagination
  user: UserProfile
}
