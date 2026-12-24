/**
 * Tsugumi 桌面组件注册表 (`src/widgets/registry.ts`)
 *
 * 插件化演进基座：
 * - 每个桌面组件声明独立的数据解析源标识（`parserLabel`）、支持的预设尺寸档位（`supportedSizes`）与默认档位；
 * - 包含纯前端本地存储的「条目速达夹 (`pinFolder`)」，支持自定义分组归类常逛条目并一键跳转；
 * - 通过收束每个组件真正好看的尺寸集合，确保用户在桌面直接拖拽调序、增删、切换尺寸都不会破坏视觉比例。
 */

export type WidgetId =
  | 'pinFolder'
  | 'wishSpotlight'
  | 'groupTopics'
  | 'subjectTopics'
  | 'myTimeline'
  | 'friendTimeline'
  | 'onair'
  | 'featured'
  | 'rankQuick'
  | 'sumomo'

export type WidgetSize = 'third' | 'half' | 'two-thirds' | 'full'

export interface InstalledWidget {
  id: WidgetId
  size: WidgetSize
}

export interface PinnedSubjectEntry {
  id: string
  title: string
  cover: string
  subtitle?: string
}

export interface PinnedSubjectGroup {
  id: string
  name: string
  items: PinnedSubjectEntry[]
}

export interface WidgetManifest {
  id: WidgetId
  name: string
  desc: string
  parserLabel: string
  supportedSizes: WidgetSize[]
  defaultSize: WidgetSize
  defaultEnabled: boolean
}

export const WIDGET_SIZE_LABELS: Record<WidgetSize, string> = {
  'third': '1/3',
  'half': '1/2',
  'two-thirds': '2/3',
  'full': '整行',
}

export const PRESET_WIDGET_REGISTRY: WidgetManifest[] = [
  {
    id: 'groupTopics',
    name: '小组热门话题',
    desc: '聚合全站小组高热讨论帖，固定高度内部滚动浏览',
    parserLabel: '首页解析 · 小组话题',
    supportedSizes: ['third', 'half'],
    defaultSize: 'third',
    defaultEnabled: true,
  },
  {
    id: 'subjectTopics',
    name: '热门条目讨论',
    desc: '近期作品考据与单集讨论，点击作品名直达条目页',
    parserLabel: '首页解析 · 条目讨论',
    supportedSizes: ['third', 'half'],
    defaultSize: 'third',
    defaultEnabled: true,
  },
  {
    id: 'myTimeline',
    name: '时间胶囊',
    desc: '个人点格子、收藏评分与状态吐槽记录',
    parserLabel: '异步解析 · 时间胶囊',
    supportedSizes: ['third', 'half', 'full'],
    defaultSize: 'third',
    defaultEnabled: true,
  },
  {
    id: 'wishSpotlight',
    name: '想看漫游',
    desc: '待机态定时随机轮换 1–3 部你的「想看」囤货，支持随时换一批与一键开坑',
    parserLabel: '异步解析 · 个人想看',
    supportedSizes: ['third', 'half', 'two-thirds', 'full'],
    defaultSize: 'half',
    defaultEnabled: true,
  },
  {
    id: 'pinFolder',
    name: '条目速达夹',
    desc: '纯前端自定义分组收藏夹，归类常逛或待补条目并一键直达',
    parserLabel: '本地存储 · 纯前端分组',
    supportedSizes: ['third', 'half', 'two-thirds', 'full'],
    defaultSize: 'third',
    defaultEnabled: false,
  },
  {
    id: 'friendTimeline',
    name: '时空管理局',
    desc: '好友们的时间胶囊动态流',
    parserLabel: '首页解析 · 时空管理局',
    supportedSizes: ['third', 'half', 'full'],
    defaultSize: 'third',
    defaultEnabled: true,
  },
  {
    id: 'onair',
    name: '每日放送',
    desc: '按星期切换当季新番放送表，自动标记在看作品',
    parserLabel: '放送解析 · 七日历',
    supportedSizes: ['third', 'half', 'two-thirds', 'full'],
    defaultSize: 'two-thirds',
    defaultEnabled: true,
  },
  {
    id: 'featured',
    name: '频道精选',
    desc: '收敛动画、书籍、游戏、音乐、三次元五大频道近期瞩目榜',
    parserLabel: '公开页解析 · 五频道精选',
    supportedSizes: ['half', 'two-thirds', 'full'],
    defaultSize: 'full',
    defaultEnabled: true,
  },
  {
    id: 'rankQuick',
    name: '频道高分榜',
    desc: '跨页解析各频道高分排行榜前十速览，一键跳入完整榜单',
    parserLabel: '榜单解析 · /browser',
    supportedSizes: ['third', 'half'],
    defaultSize: 'third',
    defaultEnabled: false,
  },
  {
    id: 'sumomo',
    name: '站务公告',
    desc: 'Sumomo 站务公告与排行榜、标签快捷入口',
    parserLabel: '首页解析 · Sumomo',
    supportedSizes: ['third', 'half'],
    defaultSize: 'third',
    defaultEnabled: false,
  },
]

const MANIFEST_MAP = new Map<WidgetId, WidgetManifest>(
  PRESET_WIDGET_REGISTRY.map(item => [item.id, item]),
)

export function getWidgetManifest(id: string): WidgetManifest | undefined {
  return MANIFEST_MAP.get(id as WidgetId)
}

export function createDefaultInstalledWidgets(): InstalledWidget[] {
  return PRESET_WIDGET_REGISTRY
    .filter(w => w.defaultEnabled)
    .map(w => ({ id: w.id, size: w.defaultSize }))
}

/**
 * 校验并归一化持久化的组件配置（去重、过滤未知 ID、自动修正越界尺寸档位）
 */
export function normalizeInstalledWidgets(raw: unknown): InstalledWidget[] {
  if (!Array.isArray(raw)) {
    return createDefaultInstalledWidgets()
  }
  const seen = new Set<WidgetId>()
  const normalized: InstalledWidget[] = []

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object')
      continue
    const id = (entry as { id?: string }).id as WidgetId
    const manifest = MANIFEST_MAP.get(id)
    if (!manifest || seen.has(id))
      continue
    seen.add(id)
    const candidateSize = (entry as { size?: string }).size as WidgetSize
    const validSize = manifest.supportedSizes.includes(candidateSize)
      ? candidateSize
      : manifest.defaultSize
    normalized.push({ id, size: validSize })
  }

  return normalized
}
