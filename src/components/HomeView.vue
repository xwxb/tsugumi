<script setup lang="ts">
/**
 * Tsugumi 桌面视图 (`HomeView.vue`)
 *
 * 核心结构：
 * 1. 上半区追番舞台采用严格恒定高度 (`--watching-stage-h: 266px`)，无论在看条目是 2 部、10 部还是上百部，
 *    切换分类/搜索/切视图均不产生高度跳变，保证下半区社区组件始终稳定停驻首屏；
 * 2. 双视图模式：
 *    - 「海报」：单行不换行立式海报画廊；
 *    - 「紧凑」：参考 Bangumi 原版 `#prgSubjectList.full` 精简结构（方图 + 单行标题 + `[已看/总计]` + 进度细条 + 快捷签到），
 *      以固定 5 行 × 多列纵向优先流式排布，单屏容纳 20 部（4 列 × 5 行），支持横向平滑滚动与顶栏精确翻页，可承载理论无限在看条目；
 * 3. 「随心看」特殊条目固定置于首位（或隐藏），避免海量条目下沉没至末尾；
 * 4. 下半区接入 12 列插件化预设组件网格（`HomeWidgetCard`）。
 */
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  LayoutDashboard,
  LayoutGrid,
  MessageSquare,
  MonitorPlay,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Rows3,
  Search,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import HomeWidgetCard from '~/components/HomeWidgetCard.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { SubjectCategory, WatchingSubject } from '~/types/bangumi'
import {
  PRESET_WIDGET_REGISTRY,
  WIDGET_SIZE_LABELS,
  type WidgetId,
} from '~/widgets/registry'

const store = useTsugumiStore()

const COMPACT_ROWS = 4

const activeCat = ref<SubjectCategory>('all')
const quickFilter = ref('')
const lastPickedRandomId = ref('')

// 桌面组件拖拽排序与组件库状态
const draggingWidgetId = ref<WidgetId | null>(null)
const dropTargetWidgetId = ref<WidgetId | null>(null)

const availableWidgetCatalog = computed(() => {
  return PRESET_WIDGET_REGISTRY.filter(m => !store.isWidgetInstalled(m.id))
})

function toggleWidgetEditMode() {
  store.widgetEditMode = !store.widgetEditMode
  if (!store.widgetEditMode) {
    store.widgetCatalogOpen = false
  }
}

function exitWidgetEditMode() {
  store.widgetEditMode = false
  store.widgetCatalogOpen = false
}

function onWidgetDragStart(id: WidgetId) {
  draggingWidgetId.value = id
  dropTargetWidgetId.value = null
}

function onWidgetDragEnter(id: WidgetId) {
  if (draggingWidgetId.value && draggingWidgetId.value !== id) {
    dropTargetWidgetId.value = id
  }
}

function onWidgetDrop(targetId: WidgetId) {
  if (draggingWidgetId.value && draggingWidgetId.value !== targetId) {
    store.reorderWidgets(draggingWidgetId.value, targetId)
  }
  draggingWidgetId.value = null
  dropTargetWidgetId.value = null
}

function onWidgetDragEnd() {
  draggingWidgetId.value = null
  dropTargetWidgetId.value = null
}

// 追番舞台（海报/紧凑共用）横向滚动与翻页状态
const shelfEl = ref<HTMLElement | null>(null)
const compactCols = ref(3)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const shelfCurrentPage = ref(1)
const shelfTotalPages = ref(1)
let shelfResizeObserver: ResizeObserver | null = null

// 视图 C：「待机轮播」在看舞台状态与定时调度
const CAROUSEL_INTERVAL_MS = 7000
const carouselIndex = ref(0)
const carouselPaused = ref(false)
const carouselHovered = ref(false)
const carouselProgressKey = ref(0)
let carouselTimer: ReturnType<typeof setInterval> | null = null

const activeCarouselItem = computed<WatchingSubject | null>(() => {
  const list = filteredWatching.value
  if (list.length === 0)
    return null
  const idx = ((carouselIndex.value % list.length) + list.length) % list.length
  return list[idx] || list[0]
})

const carouselQueueItems = computed<Array<{ item: WatchingSubject, index: number }>>(() => {
  const list = filteredWatching.value
  if (list.length <= 1)
    return []
  const baseIdx = ((carouselIndex.value % list.length) + list.length) % list.length
  const count = Math.min(3, list.length - 1)
  const out: Array<{ item: WatchingSubject, index: number }> = []
  for (let offset = 1; offset <= count; offset++) {
    const idx = (baseIdx + offset) % list.length
    out.push({ item: list[idx], index: idx })
  }
  return out
})

const isCarouselTicking = computed(() => {
  return (
    store.settings.watchingLayout === 'carousel'
    && filteredWatching.value.length > 1
    && !carouselPaused.value
    && !carouselHovered.value
  )
})

function stopCarouselTimer() {
  if (carouselTimer) {
    clearInterval(carouselTimer)
    carouselTimer = null
  }
}

function restartCarouselTimer() {
  stopCarouselTimer()
  carouselProgressKey.value++
  if (!isCarouselTicking.value)
    return
  carouselTimer = setInterval(() => {
    const len = filteredWatching.value.length
    if (len <= 1)
      return
    carouselIndex.value = (carouselIndex.value + 1) % len
    carouselProgressKey.value++
  }, CAROUSEL_INTERVAL_MS)
}

function stepCarousel(delta: number) {
  const len = filteredWatching.value.length
  if (len <= 1)
    return
  carouselIndex.value = (carouselIndex.value + delta + len) % len
  restartCarouselTimer()
}

function selectCarouselIndex(idx: number) {
  const len = filteredWatching.value.length
  if (len === 0)
    return
  carouselIndex.value = ((idx % len) + len) % len
  restartCarouselTimer()
}

function pickRandomCarouselSlide() {
  const len = filteredWatching.value.length
  if (len <= 1)
    return
  let nextIdx = carouselIndex.value
  for (let tries = 0; tries < 6 && nextIdx === carouselIndex.value; tries++) {
    nextIdx = Math.floor(Math.random() * len)
  }
  selectCarouselIndex(nextIdx)
}

watch(
  [() => store.settings.watchingLayout, () => filteredWatching.value.length, carouselPaused, carouselHovered],
  ([layout, len]) => {
    if (len > 0 && carouselIndex.value >= len) {
      carouselIndex.value = 0
    }
    if (layout === 'carousel' && isCarouselTicking.value) {
      restartCarouselTimer()
    }
    else {
      stopCarouselTimer()
    }
  },
  { immediate: true },
)

const watchingList = computed(() => store.homeData?.watching || [])

const categoryTabs = computed(() => {
  const counts = new Map<SubjectCategory, number>()
  for (const item of watchingList.value) {
    counts.set(item.type, (counts.get(item.type) || 0) + 1)
  }
  const defs: Array<{ id: SubjectCategory, label: string, count: number }> = [
    { id: 'all', label: '在看', count: watchingList.value.length },
    { id: 'anime', label: '动画', count: counts.get('anime') || 0 },
    { id: 'book', label: '书籍', count: counts.get('book') || 0 },
    { id: 'game', label: '游戏', count: counts.get('game') || 0 },
    { id: 'music', label: '音乐', count: counts.get('music') || 0 },
    { id: 'real', label: '三次元', count: counts.get('real') || 0 },
  ]
  return defs.filter(d => d.id === 'all' || d.count > 0)
})

const CATEGORY_TINY_LABEL: Record<SubjectCategory, string> = {
  all: '',
  anime: '动画',
  book: '书',
  game: '游',
  music: '音',
  real: '三',
}

const filteredWatching = computed(() => {
  const kw = quickFilter.value.trim().toLowerCase()
  return watchingList.value.filter((it) => {
    if (activeCat.value !== 'all' && it.type !== activeCat.value)
      return false
    if (kw) {
      return it.title.toLowerCase().includes(kw) || it.titleJp.toLowerCase().includes(kw)
    }
    return true
  })
})

// 首位随机特殊条目抽选池（优先挑选尚有待看进度的作品，若都已追平则从当前分类全部在看中抽选）
const dicePool = computed(() => {
  const base = filteredWatching.value
  if (base.length === 0)
    return []
  const withRemaining = base.filter(w => w.nextEp || w.totalCount == null || w.watchedCount < w.totalCount)
  return withRemaining.length > 0 ? withRemaining : base
})

const showRandomCard = computed(() => {
  return (
    store.settings.randomEntryPos !== 'hidden'
    && !quickFilter.value.trim()
    && dicePool.value.length > 1
  )
})

const totalRenderedCount = computed(() => {
  return filteredWatching.value.length + (showRandomCard.value ? 1 : 0)
})

const isPagedCompact = computed(() => {
  return totalRenderedCount.value > compactCols.value * COMPACT_ROWS
})

// 单页模式按条目数自适应列数与卡片高度，消除少量在看时右侧大片留白并释放垂直信息空间
const effectiveCompactCols = computed(() => {
  const maxCols = compactCols.value
  if (isPagedCompact.value)
    return maxCols
  const n = totalRenderedCount.value
  if (n <= 1)
    return 1
  if (n === 2 || n === 4)
    return Math.min(2, maxCols)
  return Math.min(3, maxCols)
})

const compactDensityTier = computed<'showcase' | 'roomy' | 'cozy' | 'dense'>(() => {
  if (isPagedCompact.value)
    return 'dense'
  const rows = Math.ceil(Math.max(1, totalRenderedCount.value) / Math.max(1, effectiveCompactCols.value))
  if (rows <= 1)
    return 'showcase'
  if (rows === 2)
    return 'roomy'
  if (rows === 3)
    return 'cozy'
  return 'dense'
})

// 取最多 3 张真实封面构成首位特殊条目的层叠牌面视觉
const randomPreviewCovers = computed(() => {
  const covers = dicePool.value.map(w => w.cover).filter(Boolean)
  return covers.slice(0, 3)
})

function jumpToRandomWatching() {
  const pool = dicePool.value
  if (pool.length === 0)
    return
  let candidates = pool
  if (pool.length > 1 && lastPickedRandomId.value) {
    const filtered = pool.filter(w => w.id !== lastPickedRandomId.value)
    if (filtered.length > 0)
      candidates = filtered
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)]
  lastPickedRandomId.value = picked.id
  store.pushToast(`随机进入：《${picked.title}》`, 'info')
  store.navigateTo(`/subject/${picked.id}`)
}

function openLatestEpisodeOrComments(it: WatchingSubject) {
  const eps = it.episodes || []
  const targetEp = it.nextEp
    || [...eps].reverse().find(ep => ep.status === 'watched' || ep.status === 'air')
    || eps[eps.length - 1]
  if (targetEp?.id) {
    store.navigateTo(`/ep/${targetEp.id}`)
    return
  }
  store.openSubjectComments(it.id)
}

function resolveCompactCols(width: number): number {
  if (width >= 900)
    return 3
  if (width >= 560)
    return 2
  return 1
}

function updateShelfScrollState() {
  const el = shelfEl.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    shelfCurrentPage.value = 1
    shelfTotalPages.value = 1
    return
  }

  const width = el.clientWidth
  if (store.settings.watchingLayout === 'compact') {
    compactCols.value = resolveCompactCols(width)
  }

  canScrollLeft.value = el.scrollLeft > 6
  canScrollRight.value = el.scrollLeft + width < el.scrollWidth - 6

  if (store.settings.watchingLayout === 'compact') {
    const pageSize = compactCols.value * COMPACT_ROWS
    const pages = Math.max(1, Math.ceil(totalRenderedCount.value / pageSize))
    shelfTotalPages.value = pages
    if (pages <= 1 || el.scrollLeft <= 6) {
      shelfCurrentPage.value = 1
    }
    else if (!canScrollRight.value) {
      shelfCurrentPage.value = pages
    }
    else {
      // 按每页首元素真实 offsetLeft 定位当前页码，彻底避免多页累积浮点误差
      let cur = 1
      for (let p = 1; p < pages; p++) {
        const firstIdx = p * pageSize
        const child = el.children[firstIdx] as HTMLElement | undefined
        if (child && el.scrollLeft + width * 0.35 >= child.offsetLeft) {
          cur = p + 1
        }
      }
      shelfCurrentPage.value = cur
    }
  }
  else {
    const pages = Math.max(1, Math.ceil(el.scrollWidth / Math.max(1, width)))
    shelfTotalPages.value = pages
    if (pages <= 1 || el.scrollLeft <= 6) {
      shelfCurrentPage.value = 1
    }
    else if (!canScrollRight.value) {
      shelfCurrentPage.value = pages
    }
    else {
      const ratio = el.scrollLeft / Math.max(1, el.scrollWidth - width)
      shelfCurrentPage.value = Math.min(pages, Math.max(1, Math.round(ratio * (pages - 1)) + 1))
    }
  }
}

function scrollShelfByPage(dir: -1 | 1) {
  const el = shelfEl.value
  if (!el)
    return

  if (store.settings.watchingLayout === 'compact') {
    const pageSize = compactCols.value * COMPACT_ROWS
    const pages = Math.max(1, Math.ceil(totalRenderedCount.value / pageSize))
    const targetPage = Math.min(pages - 1, Math.max(0, (shelfCurrentPage.value - 1) + dir))
    const targetIdx = targetPage * pageSize
    const targetChild = el.children[targetIdx] as HTMLElement | undefined
    if (targetChild) {
      const baseOffset = (el.children[0] as HTMLElement | undefined)?.offsetLeft ?? 0
      el.scrollTo({ left: Math.max(0, targetChild.offsetLeft - baseOffset), behavior: 'smooth' })
      return
    }
  }

  const step = Math.max(320, Math.round(el.clientWidth * 0.82))
  el.scrollBy({ left: dir * step, behavior: 'smooth' })
}

function onPagerWheel(e: WheelEvent) {
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (Math.abs(delta) < 4)
    return
  scrollShelfByPage(delta > 0 ? 1 : -1)
}

function bindShelfObserver() {
  shelfResizeObserver?.disconnect()
  if (shelfEl.value && typeof ResizeObserver !== 'undefined') {
    shelfResizeObserver = new ResizeObserver(() => updateShelfScrollState())
    shelfResizeObserver.observe(shelfEl.value)
  }
  updateShelfScrollState()
}

watch(
  [activeCat, quickFilter, () => store.settings.watchingLayout],
  async () => {
    await nextTick()
    if (shelfEl.value) {
      shelfEl.value.scrollLeft = 0
    }
    bindShelfObserver()
  },
)

watch(
  [filteredWatching, () => store.settings.randomEntryPos],
  async () => {
    await nextTick()
    bindShelfObserver()
  },
)

onMounted(() => {
  store.syncEnabledWidgetsData()
  nextTick(() => bindShelfObserver())
})

onUnmounted(() => {
  stopCarouselTimer()
  shelfResizeObserver?.disconnect()
})

function compactTooltip(it: WatchingSubject): string {
  const parts = [it.title]
  if (it.titleJp && it.titleJp !== it.title)
    parts.push(it.titleJp)
  const prog = `[${it.watchedCount}/${it.totalCount ?? '??'}]`
  if (it.nextEp) {
    const epPart = it.nextEp.title ? `下一话 EP.${it.nextEp.code} ${it.nextEp.title}` : `待看 EP.${it.nextEp.code}`
    parts.push(`${prog} · ${epPart}`)
  }
  else {
    parts.push(prog)
  }
  return parts.join('\n')
}

function compactSubline(it: WatchingSubject): string {
  if (it.nextEp) {
    return it.nextEp.title
      ? `下一话 EP.${it.nextEp.code} · ${it.nextEp.title}`
      : `待看 EP.${it.nextEp.code}`
  }
  if (it.totalCount && it.watchedCount >= it.totalCount) {
    const suffix = it.titleJp && it.titleJp !== it.title ? ` · ${it.titleJp}` : ''
    return `已追完 ${it.totalCount} ${progressUnit(it)}${suffix}`
  }
  if (it.titleJp && it.titleJp !== it.title) {
    return it.titleJp
  }
  return `已看 ${it.watchedCount} ${progressUnit(it)}`
}

function progressPercent(it: WatchingSubject): number {
  if (!it.totalCount || it.totalCount <= 0)
    return it.watchedCount > 0 ? 36 : 0
  return Math.min(100, Math.round((it.watchedCount / it.totalCount) * 100))
}

function progressUnit(it: WatchingSubject): string {
  if (it.type === 'book')
    return '话'
  if (it.type === 'music')
    return '曲'
  return '话'
}

function onSearchEnter() {
  const kw = quickFilter.value.trim()
  if (!kw) {
    store.searchOpen = true
    return
  }
  if (filteredWatching.value.length === 1) {
    store.navigateTo(`/subject/${filteredWatching.value[0].id}`)
  }
  else {
    store.navigateTo(`/subject_search/${encodeURIComponent(kw)}?cat=all`)
  }
}
</script>

<template>
  <section class="tsu-home">
    <!-- 上半区：固定高度在看与检索舞台 -->
    <div class="tsu-watching">
      <header class="watching-topbar">
        <div class="bar-left">
          <div v-if="watchingList.length > 0" class="filter-tabs">
            <button
              v-for="tab in categoryTabs"
              :key="tab.id"
              type="button"
              class="mini-tab tsu-pressable"
              :class="{ 'is-active': activeCat === tab.id }"
              @click="activeCat = tab.id"
            >
              <span>{{ tab.label }}</span>
              <em v-if="activeCat === tab.id" class="tab-cnt tsu-tabular">{{ tab.count }}</em>
            </button>
          </div>
          <h1 v-else class="guest-title">
            番组桌面
          </h1>

          <a
            v-if="store.notifyBadgeCount > 0"
            href="/notify/all"
            class="notify-pill tsu-tabular"
            :title="store.notifyTooltip"
          >
            <Bell :size="12" />
            <span>{{ store.notifyBadgeCount > 99 ? '99+' : store.notifyBadgeCount }}</span>
          </a>
          <a
            v-if="!store.activeUser.isLoggedIn && !store.isDevMock"
            href="/login"
            class="login-pill"
          >
            登录
          </a>
        </div>

        <div class="bar-right">
          <label class="zen-search">
            <Search :size="14" class="s-icon" />
            <input
              v-model="quickFilter"
              type="text"
              :placeholder="watchingList.length > 0 ? '筛选在看，回车搜全站...' : '搜索番组、人物...'"
              @keydown.enter="onSearchEnter"
            >
            <button
              v-if="quickFilter"
              type="button"
              class="mini-global-btn"
              @click="onSearchEnter"
            >
              全站
            </button>
            <button
              v-else
              type="button"
              class="kbd-chip"
              title="打开即时搜索 (⌘K)"
              @click="store.searchOpen = true"
            >
              ⌘K
            </button>
          </label>

          <!-- 海报/紧凑统一顶栏翻页器（超出单屏时自动显现，支持滚轮在胶囊上快速翻页） -->
          <div
            v-if="store.settings.watchingLayout !== 'carousel' && watchingList.length > 0 && filteredWatching.length > 0 && (canScrollLeft || canScrollRight)"
            class="shelf-nav-group tsu-tabular"
            title="点击或在此滚动滚轮翻页"
            @wheel.prevent="onPagerWheel"
          >
            <button
              type="button"
              class="shelf-nav-btn tsu-pressable"
              :disabled="!canScrollLeft"
              title="上一页"
              @click="scrollShelfByPage(-1)"
            >
              <ChevronLeft :size="14" />
            </button>
            <span class="shelf-page-num">{{ shelfCurrentPage }} / {{ shelfTotalPages }}</span>
            <button
              type="button"
              class="shelf-nav-btn tsu-pressable"
              :disabled="!canScrollRight"
              title="下一页"
              @click="scrollShelfByPage(1)"
            >
              <ChevronRight :size="14" />
            </button>
          </div>

          <div v-if="watchingList.length > 0" class="layout-switch" role="group" aria-label="在看视图切换">
            <button
              type="button"
              class="lay-btn"
              :class="{ 'is-active': store.settings.watchingLayout === 'poster' }"
              title="单行立式海报画廊"
              @click="store.settings.watchingLayout = 'poster'"
            >
              <LayoutGrid :size="14" />
              <span>海报</span>
            </button>
            <button
              type="button"
              class="lay-btn"
              :class="{ 'is-active': store.settings.watchingLayout === 'compact' }"
              title="原版风紧凑矩阵（固定高度 · 支持海量在看）"
              @click="store.settings.watchingLayout = 'compact'"
            >
              <Rows3 :size="14" />
              <span>紧凑</span>
            </button>
            <button
              type="button"
              class="lay-btn"
              :class="{ 'is-active': store.settings.watchingLayout === 'carousel' }"
              title="待机轮播剧场（自动缓动轮换在看作品）"
              @click="store.settings.watchingLayout = 'carousel'"
            >
              <MonitorPlay :size="14" />
              <span>轮播</span>
            </button>
          </div>

          <button
            type="button"
            class="edit-desk-btn tsu-pressable"
            :class="{ 'is-editing': store.widgetEditMode }"
            :title="store.widgetEditMode ? '完成桌面组件编排' : '编排桌面组件（亦可长按任意组件卡片开启）'"
            @click="toggleWidgetEditMode"
          >
            <Check v-if="store.widgetEditMode" :size="14" :stroke-width="2.6" />
            <LayoutDashboard v-else :size="14" />
            <span>{{ store.widgetEditMode ? '完成' : '编排' }}</span>
          </button>
        </div>
      </header>

      <!-- 已登录：固定高度在看舞台 -->
      <template v-if="watchingList.length > 0">
        <div v-if="filteredWatching.length === 0" class="empty-filter-box">
          没有匹配「{{ quickFilter }}」的在看条目
        </div>

        <!-- 视图 C：待机轮播剧场（恒定高度 + 动态封面氛围光 + 缓动轮换 + 队列预告） -->
        <div
          v-else-if="store.settings.watchingLayout === 'carousel' && activeCarouselItem"
          class="standby-carousel"
          :class="{ 'is-paused': !isCarouselTicking }"
          @mouseenter="carouselHovered = true"
          @mouseleave="carouselHovered = false"
        >
          <!-- 动态模糊氛围底图 -->
          <Transition name="sc-bg-fade">
            <img
              v-if="activeCarouselItem.cover"
              :key="`bg_${activeCarouselItem.id}`"
              :src="activeCarouselItem.cover"
              alt=""
              class="sc-ambient-bg"
              aria-hidden="true"
            >
          </Transition>
          <div class="sc-scrim" aria-hidden="true" />

          <div class="sc-body">
            <!-- 左侧主聚焦作品 -->
            <Transition name="sc-slide" mode="out-in">
              <div :key="activeCarouselItem.id" class="sc-hero">
                <div
                  class="sc-poster-wrap tsu-pressable"
                  @click="store.navigateTo(`/subject/${activeCarouselItem.id}`)"
                >
                  <img
                    :src="activeCarouselItem.cover"
                    :alt="activeCarouselItem.title"
                    class="sc-poster-img"
                  >
                </div>

                <div class="sc-info">
                  <div class="sc-eyebrow">
                    <span class="sc-standby-pill">
                      <i class="sc-live-dot" />
                      <span>{{ carouselPaused ? '已暂停' : (carouselHovered ? '悬停驻留' : '待机轮播') }}</span>
                    </span>
                    <span v-if="CATEGORY_TINY_LABEL[activeCarouselItem.type]" class="sc-cat-tag">
                      {{ CATEGORY_TINY_LABEL[activeCarouselItem.type] }}
                    </span>
                    <span class="sc-counter tsu-tabular">
                      {{ (carouselIndex % filteredWatching.length) + 1 }} / {{ filteredWatching.length }}
                    </span>
                  </div>

                  <h3
                    class="sc-title"
                    @click="store.navigateTo(`/subject/${activeCarouselItem.id}`)"
                  >
                    {{ activeCarouselItem.title }}
                  </h3>
                  <p
                    v-if="activeCarouselItem.titleJp && activeCarouselItem.titleJp !== activeCarouselItem.title"
                    class="sc-subtitle"
                  >
                    {{ activeCarouselItem.titleJp }}
                  </p>

                  <div class="sc-progress-block">
                    <div class="sc-progress-meta tsu-tabular">
                      <span>已看 {{ activeCarouselItem.watchedCount }} / {{ activeCarouselItem.totalCount ?? '??' }}</span>
                      <span v-if="activeCarouselItem.nextEp" class="sc-next-ep-label">
                        下一话 EP.{{ activeCarouselItem.nextEp.code }}{{ activeCarouselItem.nextEp.title ? ` · ${activeCarouselItem.nextEp.title}` : '' }}
                      </span>
                    </div>
                    <div class="sc-progress-track">
                      <i :style="{ width: `${progressPercent(activeCarouselItem)}%` }" />
                    </div>
                  </div>

                  <div class="sc-cta-row">
                    <button
                      v-if="activeCarouselItem.nextEp || (activeCarouselItem.type === 'book' && activeCarouselItem.episodes.length === 0)"
                      type="button"
                      class="sc-primary-cta tsu-pressable tsu-tabular"
                      @click.stop="store.checkInNextEpisode(activeCarouselItem)"
                    >
                      <Check :size="13" :stroke-width="2.6" />
                      <span>{{ activeCarouselItem.nextEp ? `看完 EP.${activeCarouselItem.nextEp.code}` : '进度 +1' }}</span>
                    </button>
                    <button
                      type="button"
                      class="sc-ghost-cta tsu-pressable"
                      @click.stop="openLatestEpisodeOrComments(activeCarouselItem)"
                    >
                      <MessageSquare :size="13" />
                      <span>{{ activeCarouselItem.nextEp ? `EP.${activeCarouselItem.nextEp.code} 讨论` : '讨论' }}</span>
                    </button>
                    <button
                      type="button"
                      class="sc-ghost-cta tsu-pressable"
                      @click.stop="store.navigateTo(`/subject/${activeCarouselItem.id}`)"
                    >
                      <span>进入条目</span>
                    </button>
                  </div>
                </div>
              </div>
            </Transition>

            <!-- 右侧队列预告与播控 -->
            <aside v-if="filteredWatching.length > 1" class="sc-queue-rail">
              <div class="sc-queue-head">
                <span class="sc-queue-label">接下来轮播</span>
                <div class="sc-ctrl-group">
                  <button
                    type="button"
                    class="sc-ctrl-btn tsu-pressable"
                    title="上一部"
                    @click="stepCarousel(-1)"
                  >
                    <ChevronLeft :size="13" />
                  </button>
                  <button
                    type="button"
                    class="sc-ctrl-btn tsu-pressable"
                    :title="carouselPaused ? '继续自动轮播' : '暂停自动轮播'"
                    @click="carouselPaused = !carouselPaused"
                  >
                    <Play v-if="carouselPaused" :size="12" />
                    <Pause v-else :size="12" />
                  </button>
                  <button
                    type="button"
                    class="sc-ctrl-btn tsu-pressable"
                    title="下一部"
                    @click="stepCarousel(1)"
                  >
                    <ChevronRight :size="13" />
                  </button>
                  <button
                    type="button"
                    class="sc-ctrl-btn tsu-pressable"
                    title="随机切一部"
                    @click="pickRandomCarouselSlide"
                  >
                    <Dices :size="12" />
                  </button>
                </div>
              </div>

              <div class="sc-queue-list">
                <button
                  v-for="q in carouselQueueItems"
                  :key="q.item.id"
                  type="button"
                  class="sc-queue-item tsu-pressable"
                  @click="selectCarouselIndex(q.index)"
                >
                  <img :src="q.item.cover" :alt="q.item.title" loading="lazy">
                  <div class="sc-q-meta">
                    <span class="sc-q-title">{{ q.item.title }}</span>
                    <span class="sc-q-sub tsu-tabular">
                      {{ q.item.watchedCount }}/{{ q.item.totalCount ?? '??' }}
                      <template v-if="q.item.nextEp"> · EP.{{ q.item.nextEp.code }}</template>
                    </span>
                  </div>
                </button>
              </div>
            </aside>
          </div>

          <!-- 底部丝滑倒计时细条 -->
          <div v-if="filteredWatching.length > 1" class="sc-timer-track" aria-hidden="true">
            <div
              :key="carouselProgressKey"
              class="sc-timer-fill"
              :class="{ 'is-running': isCarouselTicking }"
            />
          </div>
        </div>

        <!-- 视图 A：单行不换行立式海报画廊 -->
        <div
          v-else-if="store.settings.watchingLayout === 'poster'"
          ref="shelfEl"
          class="poster-shelf"
          @scroll.passive="updateShelfScrollState"
        >
          <!-- 首位特殊随机条目 -->
          <article
            v-if="showRandomCard"
            class="poster-card is-random-card"
            title="从当前在看中随机跳入一部条目"
            @click="jumpToRandomWatching"
          >
            <div class="poster-art-wrap random-art-wrap">
              <div class="random-deck" aria-hidden="true">
                <img
                  v-for="(cov, idx) in randomPreviewCovers"
                  :key="idx"
                  :src="cov"
                  alt=""
                  class="deck-img"
                  :class="`deck-${idx}`"
                >
              </div>
              <span class="ep-quick-pill random-pill">
                <Dices :size="12" />
                <span>随机</span>
              </span>
            </div>
            <div class="poster-caption">
              <div class="poster-name">
                随心看
              </div>
              <div class="poster-sub tsu-tabular">
                1 / {{ dicePool.length }} 随机直达
              </div>
            </div>
          </article>

          <article
            v-for="it in filteredWatching"
            :key="it.id"
            class="poster-card"
            @click="store.navigateTo(`/subject/${it.id}`)"
          >
            <div class="poster-art-wrap">
              <img :src="it.cover" :alt="it.title" loading="lazy">
              <button
                type="button"
                class="poster-cmt-btn tsu-pressable"
                :title="it.nextEp ? `直达 EP.${it.nextEp.code} 讨论` : (it.episodes?.length ? '直达最新剧集讨论' : '直达吐槽与评论区')"
                @click.stop="openLatestEpisodeOrComments(it)"
              >
                <MessageSquare :size="12" />
                <span>{{ it.nextEp ? `EP.${it.nextEp.code}` : '讨论' }}</span>
              </button>
              <button
                v-if="it.nextEp || (it.type === 'book' && it.episodes.length === 0)"
                type="button"
                class="ep-quick-pill tsu-pressable tsu-tabular"
                :title="it.nextEp ? `标记 EP.${it.nextEp.code} 看过` : '进度 +1'"
                @click.stop="store.checkInNextEpisode(it)"
              >
                <Check :size="12" :stroke-width="2.6" />
                <span>{{ it.nextEp ? it.nextEp.code : '+1' }}</span>
              </button>
              <div class="poster-progress-line">
                <i :style="{ width: `${progressPercent(it)}%` }" />
              </div>
            </div>
            <div class="poster-caption">
              <div class="poster-name" :title="it.title">
                {{ it.title }}
              </div>
              <div class="poster-sub tsu-tabular">
                {{ it.watchedCount }} / {{ it.totalCount ?? '??' }} {{ progressUnit(it) }}
              </div>
            </div>
          </article>
        </div>

        <!-- 视图 B：固定高度自适应三列紧凑矩阵（单屏按行均分铺满，超量无缝切换横向多页） -->
        <div
          v-else
          ref="shelfEl"
          class="compact-shelf"
          :class="[
            isPagedCompact ? 'is-paged' : 'is-single-page',
            `tier-${compactDensityTier}`,
            { 'is-solo': !isPagedCompact && effectiveCompactCols === 1 },
          ]"
          :style="{
            '--compact-cols': compactCols,
            '--eff-cols': effectiveCompactCols,
          }"
          @scroll.passive="updateShelfScrollState"
        >
          <!-- 首位特殊随机条目 -->
          <article
            v-if="showRandomCard"
            class="compact-item is-random-item"
            title="从当前在看中随机跳入一部条目"
            @click="jumpToRandomWatching"
          >
            <div class="compact-thumb is-random-thumb">
              <img
                v-if="randomPreviewCovers[0]"
                :src="randomPreviewCovers[0]"
                alt=""
              >
              <span class="random-thumb-badge">
                <Dices :size="11" />
              </span>
            </div>

            <div class="compact-body">
              <div class="compact-top">
                <div class="compact-title-wrap">
                  <span class="compact-title">随心看</span>
                  <span class="compact-cat-tag is-special">随机</span>
                </div>
                <span class="compact-ratio tsu-tabular">
                  <strong>1</strong><i>/</i><span>{{ dicePool.length }}</span>
                </span>
              </div>
              <div class="compact-subline">
                从 {{ dicePool.length }} 部待看进度中随机挑一部开看
              </div>
              <div class="compact-bar is-dashed" aria-hidden="true" />
            </div>

            <div class="compact-actions">
              <span class="compact-check-btn is-random-btn">
                <Dices :size="11" />
                <span>抽选</span>
              </span>
            </div>
          </article>

          <article
            v-for="it in filteredWatching"
            :key="it.id"
            class="compact-item"
            :title="compactTooltip(it)"
            @click="store.navigateTo(`/subject/${it.id}`)"
          >
            <div class="compact-thumb">
              <img :src="it.cover" :alt="it.title" loading="lazy">
              <span v-if="it.isOnAir" class="compact-air-dot" />
            </div>

            <div class="compact-body">
              <div class="compact-top">
                <div class="compact-title-wrap">
                  <span class="compact-title">{{ it.title }}</span>
                  <span
                    v-if="activeCat === 'all' && it.type !== 'anime'"
                    class="compact-cat-tag"
                  >
                    {{ CATEGORY_TINY_LABEL[it.type] }}
                  </span>
                </div>
                <span class="compact-ratio tsu-tabular">
                  <strong>{{ it.watchedCount }}</strong><i>/</i><span>{{ it.totalCount ?? '??' }}</span>
                </span>
              </div>

              <div class="compact-subline" :class="{ 'has-next': Boolean(it.nextEp) }">
                {{ compactSubline(it) }}
              </div>

              <!-- 1-2 行舒展态额外展示原名或快捷话数胶囊，避免卡片加高后下方留空 -->
              <div
                v-if="(compactDensityTier === 'showcase' || compactDensityTier === 'roomy') && it.episodes.length > 0"
                class="compact-ep-strip tsu-tabular"
              >
                <button
                  v-for="ep in it.episodes.slice(Math.max(0, it.watchedCount - 1), Math.max(0, it.watchedCount - 1) + (effectiveCompactCols === 1 ? 8 : 5))"
                  :key="ep.id"
                  type="button"
                  class="compact-ep-chip"
                  :class="{
                    'is-done': ep.status === 'watched',
                    'is-next': it.nextEp?.id === ep.id,
                  }"
                  :title="`EP.${ep.code} ${ep.titleCn || ep.titleJp || ''}`"
                  @click.stop="store.markSingleEpisode(it.id, ep, ep.status === 'watched' ? 'remove' : 'watched')"
                >
                  {{ ep.code }}
                </button>
              </div>
              <div
                v-else-if="(compactDensityTier === 'showcase' || compactDensityTier === 'roomy') && it.titleJp && it.titleJp !== it.title && it.nextEp"
                class="compact-jp-extra"
              >
                {{ it.titleJp }}
              </div>

              <div class="compact-bar" aria-hidden="true">
                <i :style="{ width: `${progressPercent(it)}%` }" />
              </div>
            </div>

            <div class="compact-actions">
              <button
                type="button"
                class="compact-cmt-btn tsu-pressable"
                :title="it.nextEp ? `直达 EP.${it.nextEp.code} 讨论` : (it.episodes?.length ? '直达最新剧集讨论' : '直达吐槽与评论区')"
                @click.stop="openLatestEpisodeOrComments(it)"
              >
                <MessageSquare :size="12" />
              </button>
              <button
                v-if="it.nextEp || (it.type === 'book' && it.episodes.length === 0)"
                type="button"
                class="compact-check-btn tsu-pressable tsu-tabular"
                :title="it.nextEp ? `标记 EP.${it.nextEp.code} 看过` : '进度 +1'"
                @click.stop="store.checkInNextEpisode(it)"
              >
                <Check :size="11" :stroke-width="2.6" />
                <span>{{ it.nextEp ? it.nextEp.code : '+1' }}</span>
              </button>
            </div>
          </article>
        </div>
      </template>

      <!-- 未登录访客兜底单行精选画廊 -->
      <div v-else-if="store.homeData?.featured?.length" class="poster-shelf">
        <article
          v-for="ft in store.homeData.featured.slice(0, 12)"
          :key="ft.id"
          class="poster-card"
          @click="store.navigateTo(`/subject/${ft.id}`)"
        >
          <div class="poster-art-wrap">
            <img :src="ft.cover" :alt="ft.title" loading="lazy">
          </div>
          <div class="poster-caption">
            <div class="poster-name">
              {{ ft.title }}
            </div>
            <div class="poster-sub">
              {{ ft.category }} · {{ ft.watchers }}
            </div>
          </div>
        </article>
      </div>
    </div>

    <!-- 桌面组件外置编排栏与添加组件工坊（类浏览器新标签页 / 手机桌面编辑态） -->
    <div v-if="store.widgetEditMode || store.widgetCatalogOpen" class="desk-workshop">
      <div v-if="store.widgetEditMode" class="desk-edit-banner">
        <div class="edit-banner-left">
          <span class="edit-dot" />
          <strong>桌面编排模式</strong>
          <span class="edit-sub-tip">拖拽卡片调序 · 底部切换跨度 · 左上角移除</span>
        </div>

        <div class="edit-banner-actions">
          <button
            type="button"
            class="eb-btn"
            :class="{ 'is-open': store.widgetCatalogOpen }"
            @click="store.widgetCatalogOpen = !store.widgetCatalogOpen"
          >
            <Plus :size="13" />
            <span>添加组件 ({{ availableWidgetCatalog.length }})</span>
          </button>
          <button
            type="button"
            class="eb-btn is-ghost"
            title="恢复默认组件组合与尺寸"
            @click="store.resetDefaultWidgets()"
          >
            <RotateCcw :size="12" />
            <span>恢复默认</span>
          </button>
          <button
            type="button"
            class="eb-btn is-primary"
            @click="exitWidgetEditMode"
          >
            <Check :size="13" :stroke-width="2.6" />
            <span>完成</span>
          </button>
        </div>
      </div>

      <!-- 外置可选组件抽屉面板 -->
      <div v-if="store.widgetCatalogOpen" class="widget-picker-tray">
        <div class="picker-head">
          <div class="picker-title-group">
            <strong>添加桌面组件</strong>
            <span>点击即刻装入桌面，包含纯前端「条目速达夹」与跨页数据组件</span>
          </div>
          <button
            type="button"
            class="picker-close-btn"
            title="收起组件面板"
            @click="store.widgetCatalogOpen = false"
          >
            <X :size="15" />
          </button>
        </div>

        <div v-if="availableWidgetCatalog.length === 0" class="picker-all-installed">
          全部 {{ PRESET_WIDGET_REGISTRY.length }} 款桌面组件均已装入当前桌面
        </div>
        <div v-else class="picker-grid">
          <article
            v-for="pkg in availableWidgetCatalog"
            :key="pkg.id"
            class="picker-card"
          >
            <div class="pk-main">
              <div class="pk-top">
                <span class="pk-name">{{ pkg.name }}</span>
                <span class="pk-badge">{{ pkg.parserLabel }}</span>
              </div>
              <p class="pk-desc">
                {{ pkg.desc }}
              </p>
              <span class="pk-sizes">
                支持跨度：{{ pkg.supportedSizes.map(s => WIDGET_SIZE_LABELS[s]).join(' · ') }}
              </span>
            </div>
            <button
              type="button"
              class="pk-add-btn tsu-pressable"
              @click="store.addWidget(pkg.id)"
            >
              <Plus :size="13" />
              <span>添加</span>
            </button>
          </article>
        </div>
      </div>
    </div>

    <!-- 下半区：12 列插件化预设组件网格（支持右上角随时拖拽 + 编排态整卡拖放与平滑位移动画） -->
    <TransitionGroup
      v-if="store.settings.widgets.length > 0 || store.widgetEditMode"
      name="widget-flip"
      tag="div"
      class="tsu-widget-grid"
    >
      <HomeWidgetCard
        v-for="(inst, idx) in store.settings.widgets"
        :key="inst.id"
        :widget="inst"
        :index="idx"
        :total="store.settings.widgets.length"
        :dragging-id="draggingWidgetId"
        :drop-target-id="dropTargetWidgetId"
        @drag-start="onWidgetDragStart"
        @drag-enter-card="onWidgetDragEnter"
        @drop-on-card="onWidgetDrop"
        @drag-end="onWidgetDragEnd"
      />

      <!-- 编排模式下网格末尾直接提供添加槽位 -->
      <button
        v-if="store.widgetEditMode && availableWidgetCatalog.length > 0"
        key="__add_slot__"
        type="button"
        class="widget-add-slot tsu-pressable"
        @click="store.widgetCatalogOpen = true"
      >
        <div class="slot-plus-ring">
          <Plus :size="20" />
        </div>
        <strong>添加桌面组件</strong>
        <span>还有 {{ availableWidgetCatalog.length }} 款组件可选（含条目速达夹）</span>
      </button>
    </TransitionGroup>

    <!-- 桌面底部轻量新标签页风快捷操作栏 -->
    <div v-if="!store.widgetEditMode" class="desk-footer-actions">
      <button
        v-if="availableWidgetCatalog.length > 0"
        type="button"
        class="add-widget-ghost tsu-pressable"
        @click="store.widgetCatalogOpen = !store.widgetCatalogOpen"
      >
        <Plus :size="14" />
        <span>添加组件</span>
      </button>
      <button
        type="button"
        class="add-widget-ghost is-subtle tsu-pressable"
        @click="store.widgetEditMode = true"
      >
        <LayoutDashboard :size="13" />
        <span>编排桌面</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.tsu-home {
  display: flex;
  flex-direction: column;
  gap: 26px;
}

/* 追番与检索舞台：严格锁定高度，切换视图/分类/百部列表零高度抖动 */
.tsu-watching {
  --watching-stage-h: 266px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.watching-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.bar-left,
.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.guest-title {
  font-size: 21px;
  font-weight: 740;
  letter-spacing: -0.02em;
}

.filter-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 72%, transparent);
  border: 1px solid var(--tsu-border);
}

.mini-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 13px;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 560;
  color: var(--tsu-text-2);
}

.mini-tab:hover {
  color: var(--tsu-text-1);
}

.mini-tab.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 660;
}

.tab-cnt {
  font-style: normal;
  font-size: 11px;
  font-weight: 640;
  opacity: 0.86;
}

.notify-pill,
.login-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12px;
  font-weight: 650;
}

.zen-search {
  width: 244px;
  height: 36px;
  padding: 0 9px 0 13px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--tsu-text-3);
  transition: width 0.24s var(--ease-out), border-color 0.2s ease;
}

.zen-search:focus-within {
  width: 292px;
  border-color: var(--tsu-primary);
  color: var(--tsu-text-1);
}

.s-icon {
  flex-shrink: 0;
}

.zen-search input {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--tsu-text-1);
}

.kbd-chip,
.mini-global-btn {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.mini-global-btn {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 顶栏统一翻页胶囊 */
.shelf-nav-group {
  height: 36px;
  padding: 0 4px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.shelf-page-num {
  padding: 0 5px;
  font-size: 11.5px;
  font-weight: 640;
  color: var(--tsu-text-2);
  user-select: none;
}

.shelf-nav-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: var(--tsu-text-2);
  display: grid;
  place-items: center;
}

.shelf-nav-btn:hover:not(:disabled) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.shelf-nav-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.layout-switch {
  display: inline-flex;
  height: 36px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  gap: 2px;
}

.lay-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-3);
}

.lay-btn.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 660;
}

.edit-desk-btn {
  height: 36px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.edit-desk-btn:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-text-1);
}

.edit-desk-btn.is-editing {
  background: var(--tsu-primary);
  border-color: var(--tsu-primary);
  color: #ffffff;
  font-weight: 680;
}

/* 视图 A：固定高度单行立式海报画廊 */
.poster-shelf {
  height: var(--watching-stage-h);
  box-sizing: border-box;
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-start;
  gap: 18px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 4px 2px;
  scroll-behavior: smooth;
  scrollbar-width: none;
}

.poster-shelf::-webkit-scrollbar {
  height: 0;
}

.poster-card {
  flex: 0 0 150px;
  width: 150px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  cursor: pointer;
}

.poster-art-wrap {
  position: relative;
  width: 150px;
  height: 212px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  box-shadow: var(--tsu-shadow-sm);
  transition: transform 0.26s var(--ease-out), box-shadow 0.26s var(--ease-out), border-color 0.22s ease;
}

.poster-card:hover .poster-art-wrap {
  transform: translateY(-3px);
  box-shadow: var(--tsu-shadow-lg);
}

.poster-art-wrap > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.4s var(--ease-out);
}

.poster-card:hover .poster-art-wrap > img {
  transform: scale(1.035);
}

/* 首位特殊随机条目卡（海报形态） */
.random-art-wrap {
  background:
    radial-gradient(circle at 50% 34%, color-mix(in srgb, var(--tsu-primary) 16%, transparent), transparent 72%),
    color-mix(in srgb, var(--tsu-primary) 6%, var(--tsu-surface));
  border: 1.5px dashed color-mix(in srgb, var(--tsu-primary) 38%, var(--tsu-border));
  display: grid;
  place-items: center;
}

.poster-card.is-random-card:hover .random-art-wrap {
  border-style: solid;
  border-color: var(--tsu-primary);
}

.random-deck {
  position: relative;
  width: 76px;
  height: 106px;
  margin-bottom: 10px;
}

.deck-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 9px;
  box-shadow: 0 8px 18px -6px rgba(0, 0, 0, 0.28);
  border: 1.5px solid var(--tsu-surface);
  transition: transform 0.3s var(--ease-out);
}

.deck-0 {
  z-index: 3;
  transform: translateY(0) rotate(0deg);
}

.deck-1 {
  z-index: 2;
  opacity: 0.88;
  transform: translate(-11px, 4px) rotate(-9deg) scale(0.94);
}

.deck-2 {
  z-index: 1;
  opacity: 0.8;
  transform: translate(11px, 5px) rotate(9deg) scale(0.94);
}

.poster-card.is-random-card:hover .deck-0 {
  transform: translateY(-4px) scale(1.03);
}

.poster-card.is-random-card:hover .deck-1 {
  transform: translate(-17px, 3px) rotate(-14deg) scale(0.95);
}

.poster-card.is-random-card:hover .deck-2 {
  transform: translate(17px, 4px) rotate(14deg) scale(0.95);
}

.ep-quick-pill {
  position: absolute;
  right: 9px;
  bottom: 9px;
  z-index: 4;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: rgba(20, 22, 20, 0.78);
  backdrop-filter: blur(10px);
  color: #ffffff;
  font-size: 12px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ep-quick-pill:hover,
.poster-card.is-random-card:hover .random-pill {
  background: var(--tsu-primary);
}

.poster-cmt-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  height: 26px;
  padding: 0 8.5px;
  border-radius: var(--radius-pill);
  background: rgba(20, 22, 20, 0.72);
  backdrop-filter: blur(10px);
  color: rgba(255, 255, 255, 0.94);
  font-size: 11.5px;
  font-weight: 640;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  opacity: 0;
  transform: translateY(-2px);
  transition: opacity 0.16s ease, transform 0.16s ease, background-color 0.16s ease;
}

.poster-card:hover .poster-cmt-btn,
.poster-cmt-btn:focus-visible {
  opacity: 1;
  transform: translateY(0);
}

.poster-cmt-btn:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

.random-pill {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.poster-card.is-random-card:hover .random-pill {
  color: #ffffff;
}

.poster-progress-line {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.25);
}

.poster-progress-line i {
  display: block;
  height: 100%;
  background: var(--tsu-primary);
  transition: width 0.28s var(--ease-out);
}

.poster-caption {
  padding: 0 2px;
}

.poster-name {
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.poster-sub {
  font-size: 12px;
  line-height: 1.35;
  color: var(--tsu-text-3);
  margin-top: 1px;
}

/* 视图 B：固定高度自适应三列紧凑矩阵（单屏按行均分铺满，超量无缝切换横向多页） */
.compact-shelf {
  --col-gap: 12px;
  --card-h: 58px;
  --row-gap: 8px;
  --thumb-w: 36px;
  --thumb-h: 48px;
  height: var(--watching-stage-h);
  box-sizing: border-box;
  padding: 4px 2px;
  display: grid;
  row-gap: var(--row-gap);
  column-gap: var(--col-gap);
  overflow-x: auto;
  overflow-y: hidden;
  scroll-behavior: smooth;
  scrollbar-width: none;
}

.compact-shelf.tier-cozy {
  --card-h: 76px;
  --row-gap: 10px;
  --thumb-w: 44px;
  --thumb-h: 60px;
}

.compact-shelf.tier-roomy {
  --card-h: 118px;
  --row-gap: 12px;
  --thumb-w: 66px;
  --thumb-h: 92px;
}

.compact-shelf.tier-showcase {
  --card-h: 156px;
  --row-gap: 12px;
  --thumb-w: 88px;
  --thumb-h: 124px;
}

.compact-shelf.is-single-page {
  grid-template-columns: repeat(var(--eff-cols, 3), minmax(0, 1fr));
  grid-auto-rows: var(--card-h);
  grid-auto-flow: row;
  align-content: start;
}

.compact-shelf.is-single-page.tier-showcase {
  align-content: center;
}

.compact-shelf.is-single-page.is-solo {
  grid-template-columns: minmax(0, 1fr);
}

.compact-shelf.is-paged {
  grid-template-rows: repeat(4, var(--card-h));
  grid-auto-flow: column;
  grid-auto-columns: calc((100% - (var(--compact-cols, 3) - 1) * var(--col-gap)) / var(--compact-cols, 3));
}

.compact-shelf::-webkit-scrollbar {
  height: 0;
}

.compact-item {
  height: var(--card-h);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px 6px 7px;
  border-radius: 12px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.16s var(--ease-out);
}

.compact-shelf.tier-cozy .compact-item,
.compact-shelf.tier-roomy .compact-item,
.compact-shelf.tier-showcase .compact-item {
  padding: 10px 14px 10px 11px;
  gap: 13px;
  border-radius: 14px;
}

.compact-shelf.tier-showcase .compact-item {
  padding: 14px 18px 14px 14px;
  gap: 16px;
}

.compact-item:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 48%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 4%, var(--tsu-surface));
}

.compact-item.is-random-item {
  background: color-mix(in srgb, var(--tsu-primary) 5.5%, var(--tsu-surface));
  border-style: dashed;
  border-color: color-mix(in srgb, var(--tsu-primary) 40%, var(--tsu-border));
}

.compact-item.is-random-item:hover {
  border-style: solid;
  border-color: var(--tsu-primary);
}

.compact-thumb {
  position: relative;
  width: var(--thumb-w);
  height: var(--thumb-h);
  flex-shrink: 0;
}

.compact-thumb img {
  width: 100%;
  height: 100%;
  border-radius: 7px;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
}

.compact-thumb.is-random-thumb img {
  opacity: 0.82;
  filter: saturate(0.88);
}

.random-thumb-badge {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: var(--tsu-primary);
  color: #ffffff;
  display: grid;
  place-items: center;
  box-shadow: 0 0 0 1.5px var(--tsu-surface);
}

.compact-air-dot {
  position: absolute;
  right: -2px;
  top: -2px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tsu-primary);
  box-shadow: 0 0 0 1.5px var(--tsu-surface);
}

.compact-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3.5px;
}

.compact-shelf.tier-cozy .compact-body,
.compact-shelf.tier-roomy .compact-body {
  gap: 5px;
}

.compact-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  line-height: 1.22;
}

.compact-title-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.compact-title {
  font-size: 13.5px;
  font-weight: 660;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compact-shelf.tier-roomy .compact-title {
  font-size: 14.5px;
}

.compact-shelf.tier-showcase .compact-title {
  font-size: 15.5px;
}

.compact-ep-strip {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow: hidden;
  margin-top: 2px;
}

.compact-ep-chip {
  height: 20px;
  min-width: 24px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 640;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  border: 1px solid transparent;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.compact-ep-chip.is-done {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.compact-ep-chip.is-next {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.compact-ep-chip:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

.compact-jp-extra {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compact-subline {
  font-size: 11.5px;
  line-height: 1.25;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compact-subline.has-next {
  color: var(--tsu-text-2);
}

.compact-cat-tag {
  font-size: 10px;
  font-weight: 620;
  padding: 0 5px;
  line-height: 16px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.compact-cat-tag.is-special {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.compact-ratio {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.compact-ratio strong {
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.compact-ratio i {
  font-style: normal;
  margin: 0 1.5px;
  opacity: 0.45;
}

.compact-bar {
  height: 3.5px;
  border-radius: 99px;
  background: color-mix(in srgb, var(--tsu-text-3) 15%, transparent);
  overflow: hidden;
  margin-top: 1px;
}

.compact-bar i {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: var(--tsu-primary);
  transition: width 0.22s var(--ease-out);
}

.compact-item:hover .compact-bar i {
  filter: brightness(1.05);
}

.compact-bar.is-dashed {
  background: repeating-linear-gradient(
    90deg,
    color-mix(in srgb, var(--tsu-primary) 48%, transparent) 0 8px,
    transparent 8px 13px
  );
}

.compact-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.compact-cmt-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  background: transparent;
  opacity: 0;
  transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.compact-item:hover .compact-cmt-btn,
.compact-cmt-btn:focus-visible {
  opacity: 1;
}

.compact-cmt-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.compact-check-btn {
  height: 26px;
  padding: 0 8.5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 680;
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  flex-shrink: 0;
}

.compact-check-btn:hover,
.compact-item.is-random-item:hover .is-random-btn {
  background: var(--tsu-primary);
  color: #ffffff;
}

.empty-filter-box {
  height: var(--watching-stage-h);
  box-sizing: border-box;
  display: grid;
  place-items: center;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 13px;
  color: var(--tsu-text-3);
}

/* 桌面组件外置编排栏与添加组件工坊 */
.desk-workshop {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.desk-edit-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--tsu-primary) 7%, var(--tsu-surface));
  border: 1px solid color-mix(in srgb, var(--tsu-primary) 34%, var(--tsu-border));
  flex-wrap: wrap;
}

.edit-banner-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.edit-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tsu-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--tsu-primary) 22%, transparent);
}

.edit-banner-left strong {
  font-size: 13px;
  font-weight: 700;
  color: var(--tsu-text-1);
}

.edit-sub-tip {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.edit-banner-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.eb-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-1);
  font-size: 12px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.eb-btn:hover,
.eb-btn.is-open {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.eb-btn.is-ghost {
  background: transparent;
  color: var(--tsu-text-2);
}

.eb-btn.is-primary {
  background: var(--tsu-primary);
  border-color: var(--tsu-primary);
  color: #ffffff;
  font-weight: 680;
}

/* 外置添加组件面板 */
.widget-picker-tray {
  padding: 16px 18px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.picker-title-group {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.picker-title-group strong {
  font-size: 14px;
  font-weight: 720;
}

.picker-title-group span {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.picker-close-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  display: grid;
  place-items: center;
}

.picker-close-btn:hover {
  color: var(--tsu-text-1);
}

.picker-all-installed {
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  text-align: center;
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 10px;
}

.picker-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.picker-card:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 4%, var(--tsu-surface-subtle));
}

.pk-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pk-top {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pk-name {
  font-size: 13.5px;
  font-weight: 680;
  color: var(--tsu-text-1);
}

.pk-badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-3);
}

.pk-desc {
  font-size: 12px;
  color: var(--tsu-text-2);
  line-height: 1.4;
}

.pk-sizes {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.pk-add-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12px;
  font-weight: 660;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.pk-add-btn:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

/* 下半区 12 列插件化组件网格 */
.tsu-widget-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 18px;
  align-items: start;
}

.widget-flip-move {
  transition: transform 0.28s var(--ease-out);
}

/* 编排态末尾虚线添加槽位 */
.widget-add-slot {
  grid-column: span 4;
  height: 392px;
  border-radius: var(--radius-xl);
  border: 1.5px dashed color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 4%, var(--tsu-surface));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
  color: var(--tsu-text-2);
  transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.2s var(--ease-out);
}

@media (max-width: 1160px) {
  .widget-add-slot {
    grid-column: span 6;
  }
}

@media (max-width: 820px) {
  .widget-add-slot {
    grid-column: span 12;
    height: 180px;
  }
}

.widget-add-slot:hover {
  border-style: solid;
  border-color: var(--tsu-primary);
  background: color-mix(in srgb, var(--tsu-primary) 8%, var(--tsu-surface));
  transform: translateY(-2px);
}

.slot-plus-ring {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.widget-add-slot strong {
  font-size: 14px;
  font-weight: 680;
  color: var(--tsu-text-1);
}

.widget-add-slot span {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.desk-footer-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 4px 0 6px;
}

.add-widget-ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 15px;
  border-radius: var(--radius-pill);
  border: 1px dashed var(--tsu-border);
  background: color-mix(in srgb, var(--tsu-surface) 60%, transparent);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 580;
}

.add-widget-ghost.is-subtle {
  border-style: solid;
  color: var(--tsu-text-3);
}

.add-widget-ghost:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

/* ===================================================================== */
/* 视图 C：待机轮播剧场 (Standby Ambient Carousel)                        */
/* ===================================================================== */
.standby-carousel {
  position: relative;
  height: var(--watching-stage-h);
  border-radius: var(--radius-xl);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.sc-ambient-bg {
  position: absolute;
  inset: -24px;
  width: calc(100% + 48px);
  height: calc(100% + 48px);
  object-fit: cover;
  filter: blur(44px) saturate(1.45);
  opacity: 0.28;
  transform-origin: center;
  animation: sc-ambient-drift 14s ease-in-out infinite alternate;
  pointer-events: none;
}

.standby-carousel.is-paused .sc-ambient-bg {
  animation-play-state: paused;
}

@keyframes sc-ambient-drift {
  0% {
    transform: scale(1.06) translate3d(-1.5%, -1%, 0);
  }
  100% {
    transform: scale(1.16) translate3d(1.5%, 1.2%, 0);
  }
}

.sc-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    105deg,
    color-mix(in srgb, var(--tsu-surface) 78%, transparent) 0%,
    color-mix(in srgb, var(--tsu-surface) 88%, transparent) 55%,
    color-mix(in srgb, var(--tsu-surface) 95%, transparent) 100%
  );
  pointer-events: none;
}

.sc-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 248px;
  gap: 20px;
  padding: 20px 22px 18px;
  align-items: center;
}

.sc-hero {
  display: flex;
  align-items: center;
  gap: 20px;
  min-width: 0;
}

.sc-poster-wrap {
  height: 214px;
  aspect-ratio: 2 / 2.82;
  flex-shrink: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--tsu-border) 80%, transparent);
  box-shadow: 0 14px 32px -12px rgba(0, 0, 0, 0.36);
  cursor: pointer;
}

.sc-poster-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sc-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sc-eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.sc-standby-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 660;
  font-size: 11px;
}

.sc-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tsu-primary);
  animation: sc-dot-breathe 2.2s ease-in-out infinite;
}

.standby-carousel.is-paused .sc-live-dot {
  animation: none;
  opacity: 0.45;
}

@keyframes sc-dot-breathe {
  0%, 100% {
    opacity: 0.45;
    transform: scale(0.88);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

.sc-cat-tag {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
}

.sc-counter {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.sc-title {
  margin: 0;
  font-size: 20px;
  font-weight: 760;
  line-height: 1.28;
  color: var(--tsu-text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  cursor: pointer;
  transition: color 0.15s ease;
}

.sc-title:hover {
  color: var(--tsu-primary-ink);
}

.sc-subtitle {
  margin: -3px 0 0;
  font-size: 12.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-progress-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 2px;
}

.sc-progress-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--tsu-text-2);
}

.sc-next-ep-label {
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-progress-track {
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--tsu-text-3) 18%, transparent);
  overflow: hidden;
}

.sc-progress-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--tsu-primary);
  transition: width 0.35s var(--ease-out);
}

.sc-cta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.sc-primary-cta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 660;
}

.sc-ghost-cta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: color-mix(in srgb, var(--tsu-surface) 80%, transparent);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 580;
}

.sc-ghost-cta:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

/* 右侧队列预告轨 */
.sc-queue-rail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 16px;
  border-left: 1px solid color-mix(in srgb, var(--tsu-border) 75%, transparent);
  min-width: 0;
}

.sc-queue-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sc-queue-label {
  font-size: 11.5px;
  font-weight: 680;
  color: var(--tsu-text-3);
}

.sc-ctrl-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.sc-ctrl-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--tsu-border);
  background: color-mix(in srgb, var(--tsu-surface) 85%, transparent);
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.sc-ctrl-btn:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

.sc-queue-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sc-queue-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 7px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--tsu-surface-subtle) 75%, transparent);
  border: 1px solid transparent;
  text-align: left;
  min-width: 0;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.sc-queue-item:hover {
  background: var(--tsu-surface);
  border-color: var(--tsu-border);
}

.sc-queue-item img {
  width: 30px;
  height: 42px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
}

.sc-q-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sc-q-title {
  font-size: 12px;
  font-weight: 640;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-q-sub {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 底部倒计时细条 */
.sc-timer-track {
  position: relative;
  z-index: 2;
  height: 2.5px;
  background: color-mix(in srgb, var(--tsu-border) 50%, transparent);
  overflow: hidden;
}

.sc-timer-fill {
  height: 100%;
  width: 0;
  background: var(--tsu-primary);
  opacity: 0.78;
}

.sc-timer-fill.is-running {
  animation: sc-progress-fill 7000ms linear forwards;
}

@keyframes sc-progress-fill {
  from {
    width: 0%;
  }
  to {
    width: 100%;
  }
}

/* 轮播切换动效 */
.sc-slide-enter-active,
.sc-slide-leave-active {
  transition: opacity 0.34s var(--ease-out), transform 0.38s var(--ease-out);
}

.sc-slide-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.99);
}

.sc-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.99);
}

.sc-bg-fade-enter-active,
.sc-bg-fade-leave-active {
  transition: opacity 0.7s ease;
}

.sc-bg-fade-enter-from,
.sc-bg-fade-leave-to {
  opacity: 0;
}

@media (max-width: 860px) {
  .sc-body {
    grid-template-columns: minmax(0, 1fr);
    padding: 16px;
  }

  .sc-queue-rail {
    display: none;
  }

  .sc-poster-wrap {
    height: 186px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sc-ambient-bg,
  .sc-live-dot {
    animation: none;
  }
}

</style>
