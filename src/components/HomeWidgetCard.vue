<script setup lang="ts">
/**
 * 桌面插件化预设组件宿主卡片 (`HomeWidgetCard.vue`)
 *
 * 设计要点：
 * 1. 按组件实例各自的预设尺寸（`1/3` · `1/2` · `2/3` · `整行`）映射到 12 列网格；
 * 2. 所有非整行卡片统一固定舒适高度（`392px`），内容超出时在卡片内部平滑滚动（`.widget-scroll-body`），
 *    保证任意三个 `1/3` 或 `1/3 + 2/3` 组合并排时上下边缘自然齐平；
 * 3. 外置交互编排：
 *    - 日常浏览态：右上角常备拖拽手柄（悬停显现），随时可直接拖放调序；长按卡片空白/标题处 460ms 可唤醒「桌面编排模式」；
 *    - 桌面编排模式：整卡可拖放、左上角一键移除、底部悬浮实时切换 `1/3 · 1/2 · 2/3 · 整行` 跨度与前后微调；
 * 4. 内置纯前端本地存储组件「条目速达夹 (`pinFolder`)」，支持自定义分组快速归类与直达常逛条目。
 */
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dices,
  FolderPlus,
  GripVertical,
  Loader2,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Tv,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { type QuickRankChannel, useTsugumiStore } from '~/stores/tsugumiStore'
import type {
  FeaturedSubject,
  TimelineEntry,
  TimelineFilterType,
  UserCollectionItem,
} from '~/types/bangumi'
import {
  getWidgetManifest,
  type InstalledWidget,
  type PinnedSubjectEntry,
  WIDGET_SIZE_LABELS,
  type WidgetId,
} from '~/widgets/registry'

const props = defineProps<{
  widget: InstalledWidget
  index?: number
  total?: number
  draggingId?: WidgetId | null
  dropTargetId?: WidgetId | null
}>()

const emit = defineEmits<{
  dragStart: [id: WidgetId]
  dragEnterCard: [id: WidgetId]
  dragEnd: []
  dropOnCard: [targetId: WidgetId]
}>()

const store = useTsugumiStore()

const manifest = computed(() => getWidgetManifest(props.widget.id))

// 日常态仅按住右上角手柄时启用原生 draggable，避免干扰正文选字与内部滚动
const dragArmed = ref(false)

// 长按唤醒桌面编排模式计时器
let longPressTimer: ReturnType<typeof setTimeout> | null = null
let pressOrigin = { x: 0, y: 0 }

function clearLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer)
    longPressTimer = null
  }
}

onUnmounted(() => {
  stopWishTimer()
  clearLongPress()
})

function onCardPointerDown(e: PointerEvent) {
  if (store.widgetEditMode || e.button !== 0)
    return
  const target = e.target as HTMLElement | null
  if (target?.closest('a, button, input, textarea, select, .widget-drag-grip'))
    return
  pressOrigin = { x: e.clientX, y: e.clientY }
  clearLongPress()
  longPressTimer = setTimeout(() => {
    longPressTimer = null
    store.widgetEditMode = true
    store.pushToast('已进入桌面编排模式，拖拽卡片即可调序', 'info')
  }, 460)
}

function onCardPointerMove(e: PointerEvent) {
  if (!longPressTimer)
    return
  if (Math.hypot(e.clientX - pressOrigin.x, e.clientY - pressOrigin.y) > 6) {
    clearLongPress()
  }
}

function onGripMouseDown() {
  dragArmed.value = true
}

function onGripMouseUp() {
  dragArmed.value = false
}

function onNativeDragStart(e: DragEvent) {
  clearLongPress()
  if (!store.widgetEditMode && !dragArmed.value) {
    e.preventDefault()
    return
  }
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', props.widget.id)
  }
  emit('dragStart', props.widget.id)
}

function onNativeDragOver(e: DragEvent) {
  if (!props.draggingId || props.draggingId === props.widget.id)
    return
  e.preventDefault()
  if (e.dataTransfer)
    e.dataTransfer.dropEffect = 'move'
  emit('dragEnterCard', props.widget.id)
}

function onNativeDrop(e: DragEvent) {
  if (!props.draggingId)
    return
  e.preventDefault()
  dragArmed.value = false
  emit('dropOnCard', props.widget.id)
}

function onNativeDragEnd() {
  dragArmed.value = false
  emit('dragEnd')
}

// ── 条目速达夹 (`pinFolder`) 局部交互状态 ──
const pinAdderOpen = ref(false)
const pinGroupCreatorOpen = ref(false)
const newPinGroupName = ref('')
const manualSubjectInput = ref('')
const pinAddingBusy = ref(false)

const activePinGroup = computed(() => {
  return store.pinGroups.find(g => g.id === store.activePinGroupId) || store.pinGroups[0] || null
})

// 合并当前在看与最近浏览历史作为一键快选候选池
const quickPinCandidates = computed<PinnedSubjectEntry[]>(() => {
  const seen = new Set<string>()
  const out: PinnedSubjectEntry[] = []
  for (const h of store.subjectHistory) {
    if (!seen.has(h.id)) {
      seen.add(h.id)
      out.push({ id: h.id, title: h.title, cover: h.cover })
    }
  }
  for (const w of store.homeData?.watching || []) {
    if (!seen.has(w.id)) {
      seen.add(w.id)
      out.push({ id: w.id, title: w.title, cover: w.cover, subtitle: w.titleJp })
    }
  }
  return out.slice(0, 14)
})

function submitNewPinGroup() {
  const name = newPinGroupName.value.trim()
  if (!name)
    return
  store.addPinGroup(name)
  newPinGroupName.value = ''
  pinGroupCreatorOpen.value = false
}

async function submitManualPin() {
  if (!manualSubjectInput.value.trim() || pinAddingBusy.value)
    return
  pinAddingBusy.value = true
  try {
    const ok = await store.pinSubjectByInput(manualSubjectInput.value, activePinGroup.value?.id)
    if (ok)
      manualSubjectInput.value = ''
  }
  finally {
    pinAddingBusy.value = false
  }
}

// 每日放送选中星期 (1..7)
const selectedWeekday = ref(1)
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']
const FULL_WEEK_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

// 友邻动态本地筛选
const friendFilter = ref<'all' | 'progress' | 'comment'>('all')

// 频道精选当前分类
const featuredCat = ref('动画')
const FEATURED_ORDER = ['动画', '书籍', '游戏', '音乐', '三次元']
const FEATURED_TO_CHANNEL: Record<string, string> = {
  动画: 'anime',
  书籍: 'book',
  游戏: 'game',
  音乐: 'music',
  三次元: 'real',
}

const timelineFilters: Array<{ id: TimelineFilterType, label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'progress', label: '进度' },
  { id: 'subject', label: '收藏' },
  { id: 'say', label: '吐槽' },
]

const quickRankTabs: Array<{ id: QuickRankChannel, label: string }> = [
  { id: 'anime', label: '动画' },
  { id: 'book', label: '书籍' },
  { id: 'game', label: '游戏' },
  { id: 'music', label: '音乐' },
]

const todayWeekday = computed(() => {
  const d = store.homeData?.todayWeekday || (new Date().getDay() || 7)
  return d >= 1 && d <= 7 ? d : 1
})

const todayName = computed(() => FULL_WEEK_NAMES[(todayWeekday.value - 1) % 7])

watch(
  todayWeekday,
  (day) => {
    selectedWeekday.value = day
  },
  { immediate: true },
)

onMounted(() => {
  if (props.widget.id === 'myTimeline' && !store.activeMyTimeline.length) {
    store.loadPersonalTimeline(store.myTimelineFilter)
  }
  else if (props.widget.id === 'featured') {
    store.enrichHomeFeaturedIfNeeded()
  }
  else if (props.widget.id === 'onair') {
    store.enrichHomeCalendarIfNeeded()
  }
  else if (props.widget.id === 'rankQuick' && !store.activeQuickRankItems.length) {
    store.loadQuickRank(store.quickRankChannel)
  }
  else if (props.widget.id === 'wishSpotlight' && !store.activeWishList.length) {
    store.loadUserWishList(store.wishChannel)
  }
})

// =========================================================================
// 「想看漫游」待机随机组件：1–3 槽位错峰自动轮换 + 一键开坑
// =========================================================================
const WISH_ROTATE_INTERVAL_MS = 8000
const wishChannelTabs: Array<{ id: QuickRankChannel, label: string }> = [
  { id: 'anime', label: '动画' },
  { id: 'book', label: '书' },
  { id: 'game', label: '游' },
  { id: 'music', label: '音' },
  { id: 'real', label: '三' },
]

const wishCountOverride = ref<1 | 2 | 3 | null>(null)
const wishPaused = ref(false)
const wishHovered = ref(false)
const wishDisplayedIds = ref<string[]>([])
const wishNextSlotCursor = ref(0)
const wishProgressKey = ref(0)
const wishStartingId = ref('')
let wishTimer: ReturnType<typeof setInterval> | null = null

const wishSlotCount = computed<1 | 2 | 3>(() => {
  if (wishCountOverride.value)
    return wishCountOverride.value
  if (props.widget.size === 'third')
    return 1
  if (props.widget.size === 'half')
    return 2
  return 3
})

const wishDisplayedItems = computed<UserCollectionItem[]>(() => {
  const pool = store.activeWishList
  if (pool.length === 0)
    return []
  const byId = new Map(pool.map(it => [it.id, it]))
  const resolved: UserCollectionItem[] = []
  for (const id of wishDisplayedIds.value) {
    const found = byId.get(id)
    if (found)
      resolved.push(found)
  }
  const targetLen = Math.min(wishSlotCount.value, pool.length)
  if (resolved.length < targetLen) {
    const used = new Set(resolved.map(r => r.id))
    for (const it of pool) {
      if (resolved.length >= targetLen)
        break
      if (!used.has(it.id)) {
        used.add(it.id)
        resolved.push(it)
      }
    }
  }
  return resolved.slice(0, targetLen)
})

const isWishAutoRotating = computed(() => {
  return (
    props.widget.id === 'wishSpotlight'
    && store.activeWishList.length > wishSlotCount.value
    && !wishPaused.value
    && !wishHovered.value
  )
})

function shuffleWishAll() {
  const pool = store.activeWishList
  if (pool.length === 0) {
    wishDisplayedIds.value = []
    return
  }
  const targetLen = Math.min(wishSlotCount.value, pool.length)
  const copy = [...pool]
  // Fisher-Yates shuffle
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  // 尽量避开上一轮完全相同的首条
  const prevFirst = wishDisplayedIds.value[0]
  if (copy.length > targetLen && prevFirst && copy[0].id === prevFirst) {
    ;[copy[0], copy[targetLen]] = [copy[targetLen], copy[0]]
  }
  wishDisplayedIds.value = copy.slice(0, targetLen).map(it => it.id)
  wishNextSlotCursor.value = 0
  wishProgressKey.value++
}

function rotateOneWishSlot() {
  const pool = store.activeWishList
  const current = wishDisplayedItems.value.map(it => it.id)
  if (pool.length <= current.length || current.length === 0)
    return
  const slotIdx = wishNextSlotCursor.value % current.length
  const currentSet = new Set(current)
  const candidates = pool.filter(it => !currentSet.has(it.id))
  if (candidates.length === 0)
    return
  const picked = candidates[Math.floor(Math.random() * candidates.length)]
  const next = [...current]
  next[slotIdx] = picked.id
  wishDisplayedIds.value = next
  wishNextSlotCursor.value = (slotIdx + 1) % current.length
  wishProgressKey.value++
}

function stopWishTimer() {
  if (wishTimer) {
    clearInterval(wishTimer)
    wishTimer = null
  }
}

function restartWishTimer() {
  stopWishTimer()
  wishProgressKey.value++
  if (!isWishAutoRotating.value)
    return
  wishTimer = setInterval(() => {
    rotateOneWishSlot()
  }, WISH_ROTATE_INTERVAL_MS)
}

async function handleStartWatchingWish(item: UserCollectionItem) {
  if (wishStartingId.value)
    return
  wishStartingId.value = item.id
  try {
    const ok = await store.startWatchingFromWish(item)
    if (ok) {
      // 立即用想看池里的新条目补位
      const current = wishDisplayedIds.value.filter(id => id !== item.id)
      const used = new Set(current)
      const replacement = store.activeWishList.find(it => !used.has(it.id))
      if (replacement) {
        current.push(replacement.id)
      }
      wishDisplayedIds.value = current
      wishProgressKey.value++
    }
  }
  finally {
    wishStartingId.value = ''
  }
}

watch(
  [() => store.activeWishList, wishSlotCount],
  ([list]) => {
    if (props.widget.id !== 'wishSpotlight')
      return
    if (list.length === 0) {
      wishDisplayedIds.value = []
      return
    }
    const validIds = new Set(list.map(it => it.id))
    const kept = wishDisplayedIds.value.filter(id => validIds.has(id))
    const targetLen = Math.min(wishSlotCount.value, list.length)
    if (kept.length !== targetLen) {
      shuffleWishAll()
    }
  },
  { immediate: true },
)

watch(
  [isWishAutoRotating, () => store.wishChannel],
  ([rotating]) => {
    if (props.widget.id !== 'wishSpotlight')
      return
    if (rotating) {
      restartWishTimer()
    }
    else {
      stopWishTimer()
    }
  },
  { immediate: true },
)

const groupTopics = computed(() => store.homeData?.groupTopics || [])
const subjectTopics = computed(() => store.homeData?.subjectTopics || [])
const announcements = computed(() => store.homeData?.announcements || [])

const currentDayCalendar = computed(() => {
  return store.homeData?.calendar?.[selectedWeekday.value] || []
})

const filteredFriendTimeline = computed(() => {
  const raw = store.homeData?.timeline || []
  if (friendFilter.value === 'comment') {
    return raw.filter(it => Boolean(it.comment))
  }
  if (friendFilter.value === 'progress') {
    return raw.filter(it => /看过|在看|在读|玩过|在玩|听过|在听|完成了|读过|想看|想读|想玩|想听|搁置|抛弃/.test(it.action))
  }
  return raw
})

const featuredCategories = computed<string[]>(() => {
  const list = store.homeData?.featured || []
  const seen = new Set<string>()
  for (const item of list) {
    if (item.category)
      seen.add(item.category)
  }
  const ordered = FEATURED_ORDER.filter(c => seen.has(c))
  for (const c of seen) {
    if (!ordered.includes(c))
      ordered.push(c)
  }
  return ordered
})

watch(
  featuredCategories,
  (cats) => {
    if (cats.length > 0 && !cats.includes(featuredCat.value)) {
      featuredCat.value = cats[0]
    }
  },
  { immediate: true },
)

const activeFeaturedList = computed<FeaturedSubject[]>(() => {
  const list = store.homeData?.featured || []
  const filtered = featuredCat.value ? list.filter(x => x.category === featuredCat.value) : list
  return filtered.slice(0, props.widget.size === 'full' ? 8 : 10)
})

const activeFeaturedBrowserHref = computed(() => {
  const ch = FEATURED_TO_CHANNEL[featuredCat.value] || 'anime'
  return `/${ch}/browser?sort=rank`
})

const confirmDeleteHomeTmlId = ref('')
const deletingHomeTmlId = ref('')

async function confirmDeleteHomeTml(item: TimelineEntry) {
  if (deletingHomeTmlId.value)
    return
  deletingHomeTmlId.value = item.id
  try {
    const ok = await store.deleteUserTimelineEntry(item)
    if (ok && confirmDeleteHomeTmlId.value === item.id) {
      confirmDeleteHomeTmlId.value = ''
    }
  }
  finally {
    deletingHomeTmlId.value = ''
  }
}

function timelineTargetHref(item: TimelineEntry): string {
  return item.targetUrl || item.subject?.url || ''
}

function handleSmartLink(href: string, e?: MouseEvent) {
  if (!href || store.widgetEditMode)
    return
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey))
    return
  e?.preventDefault()
  store.navigateTo(href)
}
</script>

<template>
  <section
    class="tsu-widget"
    :class="[
      `size-${widget.size}`,
      {
        'is-fixed-card': widget.size !== 'full',
        'is-edit-mode': store.widgetEditMode,
        'is-drag-source': draggingId === widget.id,
        'is-drop-target': dropTargetId === widget.id && draggingId && draggingId !== widget.id,
      },
    ]"
    :data-widget-id="widget.id"
    :draggable="store.widgetEditMode || dragArmed"
    @pointerdown="onCardPointerDown"
    @pointermove="onCardPointerMove"
    @pointerup="clearLongPress"
    @pointercancel="clearLongPress"
    @dragstart="onNativeDragStart"
    @dragover="onNativeDragOver"
    @drop="onNativeDrop"
    @dragend="onNativeDragEnd"
  >
    <!-- 桌面编排模式：左上角负号移除徽标 -->
    <button
      v-if="store.widgetEditMode"
      type="button"
      class="widget-remove-badge tsu-pressable"
      draggable="false"
      title="从桌面移除该组件"
      @mousedown.stop
      @click.stop="store.removeWidget(widget.id)"
    >
      <Minus :size="13" :stroke-width="2.8" />
    </button>

    <!-- 常驻右上角拖拽手柄（日常悬停半透显现，按住可直接拖动卡片调序） -->
    <button
      type="button"
      class="widget-drag-grip"
      title="按住拖动调整组件顺序（长按卡片可进入完整编排模式）"
      @mousedown="onGripMouseDown"
      @mouseup="onGripMouseUp"
      @mouseleave="onGripMouseUp"
    >
      <GripVertical :size="14" />
    </button>

    <!-- 0. 条目速达夹（纯前端自定义分组收藏夹） -->
    <template v-if="widget.id === 'pinFolder'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">条目速达夹</span>
          <span v-if="activePinGroup" class="count-chip tsu-tabular">{{ activePinGroup.items.length }}</span>
        </div>

        <div class="mini-pills">
          <button
            v-for="grp in store.pinGroups"
            :key="grp.id"
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': activePinGroup?.id === grp.id }"
            @click="store.activePinGroupId = grp.id"
          >
            {{ grp.name }}
          </button>
          <button
            type="button"
            class="tiny-icon-btn"
            :class="{ 'is-active-ico': pinGroupCreatorOpen }"
            title="新建速达分组"
            @click="pinGroupCreatorOpen = !pinGroupCreatorOpen; pinAdderOpen = false"
          >
            <FolderPlus :size="12" />
          </button>
          <button
            type="button"
            class="tiny-pill is-accent-pill"
            :class="{ 'is-active': pinAdderOpen }"
            title="往当前分组收录条目"
            @click="pinAdderOpen = !pinAdderOpen; pinGroupCreatorOpen = false"
          >
            <Plus :size="11" />
            <span>收录</span>
          </button>
        </div>
      </header>

      <!-- 新建分组内联栏 -->
      <div v-if="pinGroupCreatorOpen" class="pin-inline-sheet">
        <form class="pin-inline-form" @submit.prevent="submitNewPinGroup">
          <input
            v-model="newPinGroupName"
            type="text"
            maxlength="12"
            placeholder="输入新分组名称（如 本季重点 / 待补神作）"
          >
          <button type="submit" class="pin-submit-btn">
            新建
          </button>
          <button
            v-if="activePinGroup && store.pinGroups.length > 1"
            type="button"
            class="pin-del-grp-btn"
            :title="`删除当前分组「${activePinGroup.name}」`"
            @click="store.removePinGroup(activePinGroup.id); pinGroupCreatorOpen = false"
          >
            <Trash2 :size="12" />
          </button>
        </form>
      </div>

      <!-- 收录条目内联抽屉（支持输 ID/链接 + 在看/浏览历史一键快选） -->
      <div v-if="pinAdderOpen && activePinGroup" class="pin-inline-sheet">
        <form class="pin-inline-form" @submit.prevent="submitManualPin">
          <input
            v-model="manualSubjectInput"
            type="text"
            placeholder="输入条目号或粘贴链接 (如 400602)..."
          >
          <button type="submit" class="pin-submit-btn" :disabled="pinAddingBusy">
            {{ pinAddingBusy ? '读取中' : '添加' }}
          </button>
          <button type="button" class="pin-close-mini" title="收起" @click="pinAdderOpen = false">
            <X :size="13" />
          </button>
        </form>

        <div v-if="quickPinCandidates.length > 0" class="pin-cand-wrap">
          <span class="pin-cand-label">从在看 / 最近浏览快选：</span>
          <div class="pin-cand-chips tsu-scroll-thin">
            <button
              v-for="cand in quickPinCandidates"
              :key="cand.id"
              type="button"
              class="pin-cand-chip"
              :class="{ 'is-pinned': store.isSubjectPinned(cand.id, activePinGroup.id) }"
              @click="store.togglePinSubject(cand, activePinGroup.id)"
            >
              <Check v-if="store.isSubjectPinned(cand.id, activePinGroup.id)" :size="11" />
              <Plus v-else :size="11" />
              <span>{{ cand.title }}</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="!activePinGroup || activePinGroup.items.length === 0" class="widget-empty pin-empty">
        <p>「{{ activePinGroup?.name || '常逛' }}」暂无速达条目</p>
        <button
          v-if="!pinAdderOpen"
          type="button"
          class="pin-empty-cta tsu-pressable"
          @click="pinAdderOpen = true"
        >
          <Plus :size="13" />
          <span>添加常逛条目</span>
        </button>
      </div>

      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <div class="pin-grid">
          <article
            v-for="item in activePinGroup.items"
            :key="item.id"
            class="pin-card"
            @click="!store.widgetEditMode && store.navigateTo(`/subject/${item.id}`)"
          >
            <div class="pin-cover-wrap">
              <img v-if="item.cover" :src="item.cover" :alt="item.title" loading="lazy">
              <div v-else class="pin-cover-fallback">
                #{{ item.id }}
              </div>
              <button
                type="button"
                class="pin-item-cmt"
                title="直达吐槽与评论区"
                @click.stop="store.openSubjectComments(item.id)"
              >
                <MessageSquare :size="10" />
                <span>吐槽</span>
              </button>
              <button
                type="button"
                class="pin-item-remove"
                title="移出当前分组"
                @click.stop="store.togglePinSubject(item, activePinGroup.id)"
              >
                <X :size="11" />
              </button>
            </div>
            <span class="pin-name" :title="item.title">{{ item.title }}</span>
          </article>
        </div>
      </div>
    </template>

    <!-- 1. 小组热门话题 -->
    <template v-else-if="widget.id === 'groupTopics'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">小组热门话题</span>
          <span v-if="groupTopics.length > 0" class="count-chip tsu-tabular">{{ groupTopics.length }}</span>
        </div>
        <a href="/rakuen/topiclist?type=group" class="head-link" title="前往超展开 · 小组讨论">
          <span>小组讨论</span>
          <ArrowUpRight :size="12" />
        </a>
      </header>

      <div v-if="groupTopics.length === 0" class="widget-empty">
        暂无小组热门话题
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <ul class="topic-list">
          <li
            v-for="tpc in groupTopics"
            :key="tpc.id"
            class="topic-row"
          >
            <img
              v-if="tpc.user.avatar"
              :src="tpc.user.avatar"
              :alt="tpc.user.name"
              class="row-avatar"
              loading="lazy"
            >
            <div v-else class="row-avatar placeholder" />
            <div class="topic-body">
              <a :href="tpc.url" class="topic-title" :title="tpc.title" @click="handleSmartLink(tpc.url, $event)">{{ tpc.title }}</a>
              <div class="topic-meta">
                <span v-if="tpc.sourceTitle" class="meta-source">{{ tpc.sourceTitle }}</span>
                <a v-if="tpc.user.name && tpc.user.url" :href="tpc.user.url" class="meta-author" @click="handleSmartLink(tpc.user.url, $event)">{{ tpc.user.name }}</a>
                <span v-else-if="tpc.user.name" class="meta-author">{{ tpc.user.name }}</span>
              </div>
            </div>
            <span v-if="tpc.replies > 0" class="reply-pill tsu-tabular">+{{ tpc.replies }}</span>
          </li>
        </ul>
      </div>
    </template>

    <!-- 2. 热门条目讨论 -->
    <template v-else-if="widget.id === 'subjectTopics'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">热门条目讨论</span>
          <span v-if="subjectTopics.length > 0" class="count-chip tsu-tabular">{{ subjectTopics.length }}</span>
        </div>
        <a href="/rakuen/topiclist?type=subject" class="head-link" title="前往超展开 · 条目讨论">
          <span>条目讨论</span>
          <ArrowUpRight :size="12" />
        </a>
      </header>

      <div v-if="subjectTopics.length === 0" class="widget-empty">
        暂无热门条目讨论
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <ul class="topic-list">
          <li
            v-for="tpc in subjectTopics"
            :key="tpc.id"
            class="topic-row"
          >
            <img
              v-if="tpc.user.avatar"
              :src="tpc.user.avatar"
              :alt="tpc.user.name"
              class="row-avatar"
              loading="lazy"
            >
            <div v-else class="row-avatar placeholder" />
            <div class="topic-body">
              <a :href="tpc.url" class="topic-title" :title="tpc.title" @click="handleSmartLink(tpc.url, $event)">{{ tpc.title }}</a>
              <div class="topic-meta">
                <a
                  v-if="tpc.sourceTitle"
                  :href="tpc.sourceUrl"
                  class="meta-subject-link"
                  @click="handleSmartLink(tpc.sourceUrl, $event)"
                >
                  {{ tpc.sourceTitle }}
                </a>
                <a v-if="tpc.user.name && tpc.user.url" :href="tpc.user.url" class="meta-author" @click="handleSmartLink(tpc.user.url, $event)">{{ tpc.user.name }}</a>
                <span v-else-if="tpc.user.name" class="meta-author">{{ tpc.user.name }}</span>
              </div>
            </div>
            <span v-if="tpc.replies > 0" class="reply-pill tsu-tabular">+{{ tpc.replies }}</span>
          </li>
        </ul>
      </div>
    </template>

    <!-- 2.5 想看漫游（待机动态随机 1–3 部想看作品） -->
    <template v-else-if="widget.id === 'wishSpotlight'">
      <header class="widget-head has-grip-pad">
        <a
          v-if="store.activeUser.id || store.isDevMock"
          :href="`/${store.wishChannel}/list/${encodeURIComponent(store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : ''))}/wish`"
          class="widget-title wish-title-link"
          title="查看完整「想看」列表"
          @click="handleSmartLink(`/${store.wishChannel}/list/${encodeURIComponent(store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : ''))}/wish`, $event)"
        >
          <span class="wish-live-dot" :class="{ 'is-paused': !isWishAutoRotating }" />
          <span>想看漫游</span>
        </a>
        <span v-else class="widget-title">想看漫游</span>

        <div class="mini-pills wish-head-ctrls">
          <button
            v-for="ch in wishChannelTabs"
            :key="ch.id"
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': store.wishChannel === ch.id }"
            @click="store.loadUserWishList(ch.id)"
          >
            {{ ch.label }}
          </button>

          <div class="wish-count-seg" role="group" aria-label="随机展示数量">
            <button
              v-for="n in ([1, 2, 3] as const)"
              :key="n"
              type="button"
              class="wish-cnt-btn tsu-tabular"
              :class="{ 'is-active': wishSlotCount === n }"
              :title="`同时展示 ${n} 部随机想看`"
              @click="wishCountOverride = n"
            >
              {{ n }}
            </button>
          </div>

          <button
            type="button"
            class="tiny-icon-btn"
            :title="wishPaused ? '继续待机自动随机' : '暂停待机自动随机'"
            @click="wishPaused = !wishPaused"
          >
            <Play v-if="wishPaused" :size="11" />
            <Pause v-else :size="11" />
          </button>
          <button
            type="button"
            class="tiny-icon-btn"
            title="立即随机换一批"
            @click="shuffleWishAll(); restartWishTimer()"
          >
            <Loader2 v-if="store.wishLoading" :size="12" class="spin" />
            <Dices v-else :size="12" />
          </button>
        </div>
      </header>

      <div v-if="store.wishLoading && store.activeWishList.length === 0" class="widget-empty">
        正在翻找你的「想看」清单...
      </div>
      <div v-else-if="store.wishError && store.activeWishList.length === 0" class="widget-empty">
        {{ store.wishError }}
      </div>
      <div v-else-if="wishDisplayedItems.length === 0" class="widget-empty">
        当前频道暂无「想看」条目，去发现页囤几部吧
      </div>

      <div
        v-else
        class="wish-stage"
        :class="`is-slots-${wishDisplayedItems.length}`"
        @mouseenter="wishHovered = true"
        @mouseleave="wishHovered = false"
      >
        <div
          v-for="(item, slotIdx) in wishDisplayedItems"
          :key="`slot_${slotIdx}`"
          class="wish-slot"
          :class="{ 'is-next-swap': isWishAutoRotating && (wishNextSlotCursor % wishDisplayedItems.length) === slotIdx }"
        >
          <Transition name="wish-swap" mode="out-in">
            <article
              :key="item.id"
              class="wish-card"
              @click="!store.widgetEditMode && store.navigateTo(`/subject/${item.id}`)"
            >
              <!-- 单槽位聚焦时呈现柔和封面氛围光 -->
              <img
                v-if="wishDisplayedItems.length === 1 && item.cover"
                :src="item.cover"
                alt=""
                class="wish-card-ambient"
                aria-hidden="true"
              >

              <div class="wish-poster-box">
                <img v-if="item.cover" :src="item.cover" :alt="item.title" loading="lazy">
                <div v-else class="wish-poster-ph">
                  {{ item.title.slice(0, 1) }}
                </div>
              </div>

              <div class="wish-meta">
                <h4 class="wish-name" :title="item.title">
                  {{ item.title }}
                </h4>
                <p v-if="item.subtitle && item.subtitle !== item.title" class="wish-sub">
                  {{ item.subtitle }}
                </p>
                <p v-else-if="item.infoParts.length" class="wish-sub">
                  {{ item.infoParts.slice(0, 2).join(' · ') }}
                </p>

                <p v-if="item.comment" class="wish-note">
                  「{{ item.comment }}」
                </p>

                <div v-if="item.tags.length > 0" class="wish-tags">
                  <span v-for="t in item.tags.slice(0, 3)" :key="t" class="wish-tag">#{{ t }}</span>
                </div>

                <div class="wish-card-actions" @click.stop>
                  <button
                    type="button"
                    class="wish-start-btn tsu-pressable"
                    :disabled="wishStartingId === item.id"
                    title="移入「在看」立即开坑"
                    @click="handleStartWatchingWish(item)"
                  >
                    <Loader2 v-if="wishStartingId === item.id" :size="11" class="spin" />
                    <Play v-else :size="11" />
                    <span>{{ wishStartingId === item.id ? '处理中' : '开坑' }}</span>
                  </button>
                  <button
                    type="button"
                    class="wish-open-btn tsu-pressable"
                    @click="store.navigateTo(`/subject/${item.id}`)"
                  >
                    <span>详情</span>
                    <ArrowUpRight :size="11" />
                  </button>
                </div>
              </div>
            </article>
          </Transition>

          <!-- 下一个将要随机轮换的槽位底部呼吸进度细条 -->
          <div
            v-if="isWishAutoRotating && (wishNextSlotCursor % wishDisplayedItems.length) === slotIdx"
            class="wish-slot-timer"
            aria-hidden="true"
          >
            <i :key="wishProgressKey" />
          </div>
        </div>
      </div>
    </template>

    <!-- 3. 个人时间线 -->
    <template v-else-if="widget.id === 'myTimeline'">
      <header class="widget-head has-grip-pad">
        <a
          v-if="store.activeUser.id || store.isDevMock"
          :href="`/user/${encodeURIComponent(store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : ''))}/timeline`"
          class="widget-title"
          title="前往个人页时间胶囊"
          @click="handleSmartLink(`/user/${encodeURIComponent(store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : ''))}/timeline`, $event)"
        >
          时间胶囊
        </a>
        <span v-else class="widget-title">时间胶囊</span>
        <div class="mini-pills">
          <button
            v-for="tf in timelineFilters"
            :key="tf.id"
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': store.myTimelineFilter === tf.id }"
            @click="store.loadPersonalTimeline(tf.id)"
          >
            {{ tf.label }}
          </button>
          <button
            type="button"
            class="tiny-icon-btn"
            title="刷新个人时间线"
            @click="store.loadPersonalTimeline(store.myTimelineFilter, true)"
          >
            <Loader2 v-if="store.myTimelineLoading" :size="12" class="spin" />
            <RefreshCw v-else :size="12" />
          </button>
        </div>
      </header>

      <div v-if="store.myTimelineLoading && store.activeMyTimeline.length === 0" class="widget-empty">
        正在读取时间胶囊...
      </div>
      <div v-else-if="store.myTimelineError && store.activeMyTimeline.length === 0" class="widget-empty">
        {{ store.myTimelineError }}
      </div>
      <div v-else-if="store.activeMyTimeline.length === 0" class="widget-empty">
        暂无动态记录
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <ul class="feed-list" :class="{ 'is-two-col': widget.size === 'full' }">
          <li
            v-for="item in store.activeMyTimeline"
            :key="item.id"
            class="feed-row"
          >
            <img
              v-if="item.subject?.cover"
              :src="item.subject.cover"
              :alt="item.subject.title"
              class="feed-mini-cover"
              loading="lazy"
              @click="!store.widgetEditMode && store.navigateTo(`/subject/${item.subject.id}`)"
            >
            <div class="feed-main">
              <div class="feed-line">
                <span class="feed-action">{{ item.action }}</span>
                <a
                  v-if="item.targetText"
                  :href="timelineTargetHref(item)"
                  class="feed-target"
                  @click="handleSmartLink(timelineTargetHref(item), $event)"
                >
                  {{ item.targetText }}
                </a>
                <template v-for="(ext, eIdx) in item.extraTargets" :key="`${item.id}_ext_${eIdx}`">
                  <span class="feed-sep">、</span>
                  <a
                    :href="ext.url"
                    class="feed-target"
                    @click="handleSmartLink(ext.url, $event)"
                  >
                    {{ ext.text }}
                  </a>
                </template>
                <span v-if="item.actionSuffix" class="feed-action">{{ item.actionSuffix }}</span>
                <span v-if="item.stars" class="feed-stars tsu-tabular">★ {{ item.stars }}</span>
              </div>
              <div
                v-if="item.subject && item.subject.title && item.subject.title !== item.targetText"
                class="feed-sub-ref"
                @click="!store.widgetEditMode && store.navigateTo(`/subject/${item.subject.id}`)"
              >
                {{ item.subject.title }}
              </div>
              <p v-if="item.comment" class="feed-comment">
                {{ item.comment }}
              </p>
            </div>
            <div class="feed-tail">
              <span class="feed-time tsu-tabular" :title="item.exactTime">{{ item.time }}</span>
              <template v-if="item.deleteUrl || /^tml_\d+$/.test(item.id)">
                <div v-if="confirmDeleteHomeTmlId === item.id" class="feed-del-confirm" @click.stop>
                  <button
                    type="button"
                    class="feed-del-yes"
                    :disabled="deletingHomeTmlId === item.id"
                    @click="confirmDeleteHomeTml(item)"
                  >
                    {{ deletingHomeTmlId === item.id ? '删' : '删?' }}
                  </button>
                  <button
                    type="button"
                    class="feed-del-no"
                    @click="confirmDeleteHomeTmlId = ''"
                  >
                    ×
                  </button>
                </div>
                <button
                  v-else
                  type="button"
                  class="feed-del-btn"
                  title="删除这条时间线"
                  @click.stop="confirmDeleteHomeTmlId = item.id"
                >
                  <X :size="11" />
                </button>
              </template>
            </div>
          </li>
        </ul>
      </div>
    </template>

    <!-- 4. 时空管理局（好友时间胶囊） -->
    <template v-else-if="widget.id === 'friendTimeline'">
      <header class="widget-head has-grip-pad">
        <span class="widget-title">时空管理局</span>
        <div class="mini-pills">
          <button
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': friendFilter === 'all' }"
            @click="friendFilter = 'all'"
          >
            全部
          </button>
          <button
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': friendFilter === 'progress' }"
            @click="friendFilter = 'progress'"
          >
            进度
          </button>
          <button
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': friendFilter === 'comment' }"
            @click="friendFilter = 'comment'"
          >
            吐槽
          </button>
        </div>
      </header>

      <div v-if="filteredFriendTimeline.length === 0" class="widget-empty">
        暂无时空管理局动态
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <ul class="feed-list" :class="{ 'is-two-col': widget.size === 'full' }">
          <li
            v-for="ft in filteredFriendTimeline"
            :key="ft.id"
            class="feed-row"
          >
            <img
              v-if="ft.user.avatar"
              :src="ft.user.avatar"
              :alt="ft.user.name"
              class="row-avatar"
              loading="lazy"
            >
            <div v-else class="row-avatar placeholder" />
            <div class="feed-main">
              <div class="feed-line">
                <a :href="ft.user.url" class="friend-name" @click="handleSmartLink(ft.user.url, $event)">{{ ft.user.name }}</a>
                <span class="feed-action">{{ ft.action }}</span>
                <a
                  v-if="ft.targetText"
                  :href="timelineTargetHref(ft)"
                  class="feed-target"
                  @click="handleSmartLink(timelineTargetHref(ft), $event)"
                >
                  {{ ft.targetText }}
                </a>
                <template v-for="(ext, eIdx) in ft.extraTargets" :key="`${ft.id}_ext_${eIdx}`">
                  <span class="feed-sep">、</span>
                  <a
                    :href="ext.url"
                    class="feed-target"
                    @click="handleSmartLink(ext.url, $event)"
                  >
                    {{ ext.text }}
                  </a>
                </template>
                <span v-if="ft.actionSuffix" class="feed-action">{{ ft.actionSuffix }}</span>
                <span v-if="ft.stars" class="feed-stars tsu-tabular">★ {{ ft.stars }}</span>
              </div>
              <div
                v-if="ft.subject && ft.subject.title && ft.subject.title !== ft.targetText && !ft.extraTargets?.length"
                class="feed-sub-ref"
                @click="!store.widgetEditMode && store.navigateTo(`/subject/${ft.subject.id}`)"
              >
                {{ ft.subject.title }}
              </div>
              <p v-if="ft.comment" class="feed-comment">
                {{ ft.comment }}
              </p>
            </div>
            <span class="feed-time tsu-tabular">{{ ft.time }}</span>
          </li>
        </ul>
      </div>
    </template>

    <!-- 5. 每日放送 -->
    <template v-else-if="widget.id === 'onair'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">每日放送</span>
          <button
            type="button"
            class="today-badge"
            :class="{ 'is-away': selectedWeekday !== todayWeekday }"
            title="回到今天"
            @click="selectedWeekday = todayWeekday"
          >
            今天 · {{ todayName }}
          </button>
        </div>

        <div class="week-dots">
          <button
            v-for="(lbl, idx) in WEEK_LABELS"
            :key="lbl"
            type="button"
            class="week-dot"
            :class="{
              'is-active': selectedWeekday === idx + 1,
              'is-today': todayWeekday === idx + 1,
            }"
            @click="selectedWeekday = idx + 1"
          >
            {{ lbl }}
          </button>
        </div>
      </header>

      <div v-if="currentDayCalendar.length === 0" class="widget-empty">
        当日暂无放送数据
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <div class="onair-grid">
          <article
            v-for="cal in currentDayCalendar"
            :key="cal.id"
            class="onair-card"
            @click="!store.widgetEditMode && store.navigateTo(`/subject/${cal.id}`)"
          >
            <div class="onair-img-box">
              <img :src="cal.cover" :alt="cal.title" loading="lazy">
              <span v-if="cal.following" class="following-badge" title="在看中" />
              <button
                type="button"
                class="onair-cmt-btn"
                title="直达吐槽与评论区"
                @click.stop="store.openSubjectComments(cal.id)"
              >
                <MessageSquare :size="10" />
                <span>吐槽</span>
              </button>
            </div>
            <span class="onair-name" :title="cal.title">{{ cal.title }}</span>
          </article>
        </div>
      </div>
    </template>

    <!-- 6. 频道精选 -->
    <template v-else-if="widget.id === 'featured'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">频道精选</span>
          <a
            :href="activeFeaturedBrowserHref"
            class="head-link"
            @click="handleSmartLink(activeFeaturedBrowserHref, $event)"
          >
            <span>榜单</span>
            <ArrowUpRight :size="12" />
          </a>
        </div>
        <div v-if="featuredCategories.length > 0" class="mini-pills">
          <button
            v-for="cat in featuredCategories"
            :key="cat"
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': featuredCat === cat }"
            @click="featuredCat = cat"
          >
            {{ cat }}
          </button>
        </div>
      </header>

      <div v-if="activeFeaturedList.length === 0" class="widget-empty">
        正在同步各频道近期关注榜...
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <div class="featured-grid">
          <article
            v-for="ft in activeFeaturedList"
            :key="ft.id"
            class="ft-item"
            @click="!store.widgetEditMode && store.navigateTo(`/subject/${ft.id}`)"
          >
            <img :src="ft.cover" :alt="ft.title" class="ft-cover" loading="lazy">
            <div class="ft-meta">
              <div class="ft-title" :title="ft.title">
                {{ ft.title }}
              </div>
              <div v-if="ft.watchers" class="ft-sub">
                {{ ft.watchers }}
              </div>
            </div>
          </article>
        </div>
      </div>
    </template>

    <!-- 7. 频道高分榜（跨页解析器预设组件） -->
    <template v-else-if="widget.id === 'rankQuick'">
      <header class="widget-head has-grip-pad">
        <div class="head-left">
          <span class="widget-title">频道高分榜</span>
          <a
            :href="`/${store.quickRankChannel}/browser?sort=rank`"
            class="head-link"
            @click="handleSmartLink(`/${store.quickRankChannel}/browser?sort=rank`, $event)"
          >
            <span>完整</span>
            <ArrowUpRight :size="12" />
          </a>
        </div>
        <div class="mini-pills">
          <button
            v-for="rt in quickRankTabs"
            :key="rt.id"
            type="button"
            class="tiny-pill"
            :class="{ 'is-active': store.quickRankChannel === rt.id }"
            @click="store.loadQuickRank(rt.id)"
          >
            {{ rt.label }}
          </button>
        </div>
      </header>

      <div v-if="store.quickRankLoading && store.activeQuickRankItems.length === 0" class="widget-empty">
        正在解析频道排行榜...
      </div>
      <div v-else-if="store.activeQuickRankItems.length === 0" class="widget-empty">
        暂无榜单数据
      </div>
      <div v-else class="widget-scroll-body tsu-scroll-thin">
        <ul class="rank-quick-list">
          <li
            v-for="(rk, idx) in store.activeQuickRankItems.slice(0, 15)"
            :key="rk.id"
            class="rank-quick-row"
            @click="!store.widgetEditMode && store.navigateTo(`/subject/${rk.id}`)"
          >
            <span class="rk-num tsu-tabular" :class="{ 'is-top': (rk.rank || idx + 1) <= 3 }">
              {{ rk.rank || idx + 1 }}
            </span>
            <img :src="rk.cover" :alt="rk.titleCn || rk.titleJp" class="rk-cover" loading="lazy">
            <div class="rk-main">
              <div class="rk-title" :title="rk.titleCn || rk.titleJp">
                {{ rk.titleCn || rk.titleJp }}
              </div>
              <div class="rk-sub">
                {{ rk.infoParts.slice(0, 2).join(' · ') || rk.info }}
              </div>
            </div>
            <div class="rk-right tsu-tabular">
              <span v-if="rk.score" class="rk-score">★ {{ rk.score.toFixed(1) }}</span>
              <span v-if="rk.collectTag" class="rk-tag">{{ rk.collectTag }}</span>
            </div>
          </li>
        </ul>
      </div>
    </template>

    <!-- 8. 站务公告与快捷入口 -->
    <template v-else-if="widget.id === 'sumomo'">
      <header class="widget-head has-grip-pad">
        <span class="widget-title">站务公告</span>
      </header>

      <div class="widget-scroll-body tsu-scroll-thin sumomo-body">
        <div class="portal-grid">
          <a
            href="/anime/browser?sort=rank"
            class="portal-tile tsu-pressable"
            @click="handleSmartLink('/anime/browser?sort=rank', $event)"
          >
            <Tv :size="15" />
            <span>动画排行</span>
          </a>
          <a
            href="/book/browser?sort=rank"
            class="portal-tile tsu-pressable"
            @click="handleSmartLink('/book/browser?sort=rank', $event)"
          >
            <BookOpen :size="15" />
            <span>书籍排行</span>
          </a>
          <a
            href="/anime/tag"
            class="portal-tile tsu-pressable"
            @click="handleSmartLink('/anime/tag', $event)"
          >
            <Compass :size="15" />
            <span>热门标签</span>
          </a>
          <a href="/rakuen" class="portal-tile tsu-pressable">
            <Sparkles :size="15" />
            <span>超展开</span>
          </a>
        </div>

        <div class="sumomo-sec">
          <div class="sumomo-subhead">
            Sumomo 社区电波
          </div>
          <div v-if="announcements.length === 0" class="sumomo-empty">
            暂无近期站务公告
          </div>
          <ul v-else class="announce-list">
            <li
              v-for="(ann, i) in announcements"
              :key="i"
              class="announce-row"
            >
              <span v-if="ann.date" class="ann-date tsu-tabular">{{ ann.date }}</span>
              <a :href="ann.url" class="ann-title" :title="ann.title">{{ ann.title }}</a>
            </li>
          </ul>
        </div>
      </div>
    </template>

    <!-- 桌面编排模式：底部悬浮跨度档位与前后调序船坞 -->
    <div
      v-if="store.widgetEditMode && manifest"
      class="widget-edit-dock"
      draggable="false"
      @mousedown.stop
      @click.stop
    >
      <div class="edit-move-group">
        <button
          type="button"
          class="dock-arrow-btn"
          :disabled="(index ?? 0) <= 0"
          title="前移一位"
          @click="store.moveWidget(widget.id, -1)"
        >
          <ChevronLeft :size="13" />
        </button>
        <button
          type="button"
          class="dock-arrow-btn"
          :disabled="total != null && (index ?? 0) >= total - 1"
          title="后移一位"
          @click="store.moveWidget(widget.id, 1)"
        >
          <ChevronRight :size="13" />
        </button>
      </div>

      <div class="edit-size-pills">
        <button
          v-for="sz in manifest.supportedSizes"
          :key="sz"
          type="button"
          class="dock-sz-pill"
          :class="{ 'is-active': widget.size === sz }"
          @click="store.setWidgetSize(widget.id, sz)"
        >
          {{ WIDGET_SIZE_LABELS[sz] }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tsu-widget {
  position: relative;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  min-width: 0;
  transition:
    transform 0.24s var(--ease-out),
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    opacity 0.2s ease;
}

/* 桌面编排模式态：柔和呼吸框 + 整卡可拖拽手势 */
.tsu-widget.is-edit-mode {
  border: 1.5px dashed color-mix(in srgb, var(--tsu-primary) 52%, var(--tsu-border));
  box-shadow: var(--tsu-shadow-lg);
  cursor: grab;
  user-select: none;
}

.tsu-widget.is-edit-mode:active {
  cursor: grabbing;
}

.tsu-widget.is-edit-mode .widget-scroll-body,
.tsu-widget.is-edit-mode .widget-empty {
  pointer-events: none;
  opacity: 0.86;
}

.tsu-widget.is-drag-source {
  opacity: 0.42;
  transform: scale(0.98);
}

.tsu-widget.is-drop-target {
  border-style: solid;
  border-color: var(--tsu-primary);
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--tsu-primary) 22%, transparent),
    var(--tsu-shadow-lg);
  transform: translateY(-2px);
}

/* 左上角移除按钮（类桌面负号角标） */
.widget-remove-badge {
  position: absolute;
  top: -8px;
  left: -8px;
  z-index: 8;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #dc4c4c;
  color: #ffffff;
  border: 2px solid var(--tsu-surface);
  box-shadow: 0 3px 8px rgba(220, 76, 76, 0.34);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.widget-remove-badge:hover {
  transform: scale(1.08);
  background: #c93b3b;
}

/* 常驻右上角拖拽手柄 */
.widget-drag-grip {
  position: absolute;
  top: 14px;
  right: 10px;
  z-index: 6;
  width: 24px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  opacity: 0;
  cursor: grab;
  transition: opacity 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.tsu-widget:hover .widget-drag-grip,
.tsu-widget.is-edit-mode .widget-drag-grip {
  opacity: 0.72;
}

.widget-drag-grip:hover {
  opacity: 1 !important;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.widget-drag-grip:active {
  cursor: grabbing;
}

/* 桌面编排模式底部悬浮跨度与调序条 */
.widget-edit-dock {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  z-index: 8;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 92%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid color-mix(in srgb, var(--tsu-primary) 36%, var(--tsu-border));
  box-shadow: 0 6px 20px -4px rgba(0, 0, 0, 0.22);
  cursor: default;
}

.edit-move-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding-right: 6px;
  border-right: 1px solid var(--tsu-border);
}

.dock-arrow-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
}

.dock-arrow-btn:hover:not(:disabled) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.dock-arrow-btn:disabled {
  opacity: 0.3;
  cursor: default;
}

.edit-size-pills {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.dock-sz-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  font-weight: 640;
  color: var(--tsu-text-2);
  white-space: nowrap;
}

.dock-sz-pill:hover {
  color: var(--tsu-text-1);
}

.dock-sz-pill.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 700;
}

/* 12 列网格跨度映射 */
.size-third {
  grid-column: span 4;
}

.size-half {
  grid-column: span 6;
}

.size-two-thirds {
  grid-column: span 8;
}

.size-full {
  grid-column: span 12;
  max-height: 420px;
}

/* 非整行组件统一固定高度，确保 1/3 · 1/2 · 2/3 并排时底边严丝合缝，内容超出走内部滚动 */
.tsu-widget.is-fixed-card {
  height: 392px;
}

@media (max-width: 1160px) {
  .size-third {
    grid-column: span 6;
  }
  .size-two-thirds {
    grid-column: span 12;
  }
}

@media (max-width: 820px) {
  .size-third,
  .size-half,
  .size-two-thirds,
  .size-full {
    grid-column: span 12;
  }
}

.widget-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.widget-head.has-grip-pad {
  padding-right: 18px;
}

.head-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.widget-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--tsu-text-1);
  white-space: nowrap;
}

.count-chip {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
  font-size: 11px;
  font-weight: 620;
}

.head-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  transition: color 0.16s ease;
}

.head-link:hover {
  color: var(--tsu-primary-ink);
}

.widget-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
  margin-right: -4px;
}

.widget-empty {
  flex: 1;
  display: grid;
  place-items: center;
  padding: 24px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

/* 迷你切换胶囊 */
.mini-pills {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
}

.tiny-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  color: var(--tsu-text-3);
  transition: all 0.15s ease;
}

.tiny-pill:hover {
  color: var(--tsu-text-1);
}

.tiny-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 650;
}

.tiny-pill.is-accent-pill {
  border: 1px dashed color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  color: var(--tsu-primary-ink);
}

.tiny-icon-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.tiny-icon-btn:hover,
.tiny-icon-btn.is-active-ico {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 条目速达夹 (`pinFolder`) 样式 */
.pin-inline-sheet {
  margin-bottom: 10px;
  padding: 9px 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.pin-inline-form {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pin-inline-form input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 9px;
  border-radius: var(--radius-sm);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  color: var(--tsu-text-1);
}

.pin-inline-form input:focus {
  border-color: var(--tsu-primary);
}

.pin-submit-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 650;
  flex-shrink: 0;
}

.pin-del-grp-btn,
.pin-close-mini {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.pin-del-grp-btn:hover {
  color: #dc4c4c;
  background: rgba(220, 76, 76, 0.1);
}

.pin-close-mini:hover {
  color: var(--tsu-text-1);
  background: var(--tsu-surface);
}

.pin-cand-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.pin-cand-label {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.pin-cand-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-height: 68px;
  overflow-y: auto;
}

.pin-cand-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: 148px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 11px;
  color: var(--tsu-text-2);
}

.pin-cand-chip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pin-cand-chip:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-text-1);
}

.pin-cand-chip.is-pinned {
  background: var(--tsu-primary-soft);
  border-color: color-mix(in srgb, var(--tsu-primary) 40%, transparent);
  color: var(--tsu-primary-ink);
  font-weight: 620;
}

.pin-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.pin-empty-cta {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 620;
}

.pin-empty-cta:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

.pin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 12px 10px;
}

.pin-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  cursor: pointer;
  min-width: 0;
}

.pin-cover-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 2.75;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
}

.pin-cover-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.24s var(--ease-out);
}

.pin-card:hover .pin-cover-wrap img {
  transform: scale(1.05);
}

.pin-cover-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 11px;
  color: var(--tsu-text-3);
}

.pin-item-cmt,
.onair-cmt-btn {
  position: absolute;
  left: 4px;
  bottom: 4px;
  height: 21px;
  padding: 0 6.5px;
  border-radius: var(--radius-pill);
  background: rgba(16, 18, 16, 0.78);
  backdrop-filter: blur(6px);
  color: #ffffff;
  font-size: 10px;
  font-weight: 640;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  opacity: 0;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

.pin-card:hover .pin-item-cmt,
.onair-card:hover .onair-cmt-btn,
.pin-item-cmt:focus-visible,
.onair-cmt-btn:focus-visible {
  opacity: 1;
}

.pin-item-cmt:hover,
.onair-cmt-btn:hover {
  background: var(--tsu-primary);
}

.pin-item-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(16, 18, 16, 0.72);
  color: #ffffff;
  display: grid;
  place-items: center;
  opacity: 0;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

.pin-card:hover .pin-item-remove {
  opacity: 1;
}

.pin-item-remove:hover {
  background: #dc4c4c;
}

.pin-name {
  font-size: 11.5px;
  font-weight: 580;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 热门话题 / 条目讨论流 */
.topic-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.topic-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 6px 8px;
  margin: 0 -6px;
  border-radius: var(--radius-md);
  transition: background-color 0.15s ease;
}

.topic-row:hover {
  background: var(--tsu-surface-subtle);
}

.row-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
  margin-top: 2px;
}

.topic-body {
  flex: 1;
  min-width: 0;
}

.topic-title {
  font-size: 13px;
  font-weight: 560;
  line-height: 1.42;
  color: var(--tsu-text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.topic-row:hover .topic-title {
  color: var(--tsu-primary);
}

.topic-meta {
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta-source {
  color: var(--tsu-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta-subject-link {
  color: var(--tsu-primary-ink);
  font-weight: 560;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta-subject-link:hover {
  text-decoration: underline;
}

.meta-author {
  flex-shrink: 0;
}

.reply-pill {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
  font-weight: 650;
  flex-shrink: 0;
  margin-top: 1px;
}

/* 时间线流（个人 / 友邻） */
.feed-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.feed-list.is-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 22px;
}

@media (max-width: 760px) {
  .feed-list.is-two-col {
    grid-template-columns: 1fr;
  }
}

.feed-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding-bottom: 9px;
  border-bottom: 1px solid var(--tsu-border);
}

.feed-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.feed-mini-cover {
  width: 30px;
  height: 42px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  cursor: pointer;
  background: var(--tsu-surface-subtle);
}

.feed-main {
  flex: 1;
  min-width: 0;
}

.feed-line {
  font-size: 12.5px;
  line-height: 1.42;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
}

.friend-name {
  font-weight: 650;
  color: var(--tsu-text-1);
}

.feed-action {
  color: var(--tsu-text-3);
  font-size: 12px;
}

.feed-sep {
  color: var(--tsu-text-3);
  font-size: 12px;
  margin: 0 -2px;
}

.feed-target {
  font-weight: 620;
  color: var(--tsu-text-1);
}

.feed-target:hover {
  color: var(--tsu-primary);
}

.feed-stars {
  font-size: 11px;
  font-weight: 680;
  color: var(--tsu-star-gold);
}

.feed-sub-ref {
  font-size: 11px;
  color: var(--tsu-text-3);
  margin-top: 2px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.feed-sub-ref:hover {
  color: var(--tsu-primary);
}

.feed-comment {
  margin-top: 3px;
  font-size: 12px;
  color: var(--tsu-text-2);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.feed-tail {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.feed-del-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  color: var(--tsu-text-3);
  opacity: 0;
  transition: opacity 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.feed-row:hover .feed-del-btn,
.feed-del-btn:focus-visible {
  opacity: 1;
}

.feed-del-btn:hover {
  color: var(--tsu-rose, #e11d48);
  background: rgba(225, 29, 72, 0.1);
}

.feed-del-confirm {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.feed-del-yes {
  height: 18px;
  padding: 0 5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-rose, #e11d48);
  color: #ffffff;
  font-size: 10px;
  font-weight: 660;
}

.feed-del-no {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
}

.feed-time {
  font-size: 11px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
  white-space: nowrap;
}

/* 每日放送 */
.today-badge {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 650;
}

.today-badge.is-away {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
}

.today-badge.is-away:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.week-dots {
  display: flex;
  gap: 2px;
}

.week-dot {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  display: grid;
  place-items: center;
}

.week-dot:hover {
  background: var(--tsu-surface-subtle);
}

.week-dot.is-today::after {
  content: '';
  position: absolute;
  bottom: 2px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--tsu-primary);
}

.week-dot.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.onair-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 12px 10px;
}

.onair-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  cursor: pointer;
  min-width: 0;
}

.onair-img-box {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 2.75;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
}

.onair-img-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.24s var(--ease-out);
}

.onair-card:hover .onair-img-box img {
  transform: scale(1.05);
}

.following-badge {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tsu-primary);
  box-shadow: 0 0 0 2px #ffffff;
}

.onair-name {
  font-size: 11.5px;
  font-weight: 560;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 频道精选 */
.featured-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}

.size-two-thirds .featured-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.size-full .featured-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

@media (max-width: 720px) {
  .featured-grid,
  .size-two-thirds .featured-grid,
  .size-full .featured-grid {
    grid-column: span 1;
    grid-template-columns: 1fr;
  }
}

.ft-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 9px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  cursor: pointer;
  transition: background-color 0.16s ease, transform 0.16s ease;
}

.ft-item:hover {
  background: var(--tsu-primary-soft);
  transform: translateY(-1px);
}

.ft-cover {
  width: 40px;
  height: 54px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface);
}

.ft-meta {
  flex: 1;
  min-width: 0;
}

.ft-title {
  font-size: 13px;
  font-weight: 620;
  color: var(--tsu-text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.35;
}

.ft-sub {
  margin-top: 3px;
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 频道高分榜 */
.rank-quick-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.rank-quick-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 7px;
  margin: 0 -5px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.rank-quick-row:hover {
  background: var(--tsu-surface-subtle);
}

.rk-num {
  width: 20px;
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.rk-num.is-top {
  color: var(--tsu-primary-ink);
}

.rk-cover {
  width: 32px;
  height: 44px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.rk-main {
  flex: 1;
  min-width: 0;
}

.rk-title {
  font-size: 13px;
  font-weight: 620;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-quick-row:hover .rk-title {
  color: var(--tsu-primary);
}

.rk-sub {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 1px;
}

.rk-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
}

.rk-score {
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-star-gold);
}

.rk-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 620;
}

/* 站务与探索传送门 */
.sumomo-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.portal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.portal-tile {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tsu-text-2);
}

.portal-tile:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.sumomo-sec {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sumomo-subhead {
  font-size: 11.5px;
  font-weight: 660;
  color: var(--tsu-text-3);
}

.sumomo-empty {
  font-size: 12px;
  color: var(--tsu-text-3);
  padding: 8px 0;
}

.announce-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.announce-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 12.5px;
}

.ann-date {
  font-size: 11px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.ann-title {
  color: var(--tsu-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ann-title:hover {
  color: var(--tsu-primary);
}

/* ===================================================================== */
/* 「想看漫游」待机动态随机组件 (wishSpotlight)                           */
/* ===================================================================== */
.wish-title-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.wish-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tsu-primary);
  box-shadow: 0 0 0 3px var(--tsu-primary-soft);
  animation: wish-breathe 2.4s ease-in-out infinite;
  flex-shrink: 0;
}

.wish-live-dot.is-paused {
  animation: none;
  opacity: 0.4;
  box-shadow: none;
}

@keyframes wish-breathe {
  0%, 100% {
    opacity: 0.5;
    transform: scale(0.88);
  }
  50% {
    opacity: 1;
    transform: scale(1.14);
  }
}

.wish-head-ctrls {
  flex-wrap: wrap;
}

.wish-count-seg {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  gap: 1px;
}

.wish-cnt-btn {
  width: 20px;
  height: 18px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  font-weight: 640;
  color: var(--tsu-text-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.14s ease, color 0.14s ease;
}

.wish-cnt-btn.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
}

.wish-stage {
  flex: 1;
  min-height: 0;
  display: grid;
  gap: 10px;
  padding-top: 2px;
  overflow: hidden;
}

.wish-stage.is-slots-1 {
  grid-template-columns: minmax(0, 1fr);
}

.wish-stage.is-slots-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.wish-stage.is-slots-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.wish-slot {
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  overflow: hidden;
  transition: border-color 0.2s ease;
}

.wish-slot:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, var(--tsu-border));
}

.wish-card {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  cursor: pointer;
  overflow: hidden;
}

.wish-stage.is-slots-1 .wish-card {
  flex-direction: row;
  align-items: center;
  gap: 16px;
  padding: 16px;
}

.wish-card-ambient {
  position: absolute;
  inset: -18px;
  width: calc(100% + 36px);
  height: calc(100% + 36px);
  object-fit: cover;
  filter: blur(36px) saturate(1.4);
  opacity: 0.16;
  pointer-events: none;
}

.wish-poster-box {
  position: relative;
  z-index: 1;
  width: 100%;
  max-height: 152px;
  aspect-ratio: 2 / 2.82;
  align-self: center;
  border-radius: 9px;
  overflow: hidden;
  background: var(--tsu-surface);
  border: 1px solid color-mix(in srgb, var(--tsu-border) 75%, transparent);
  flex-shrink: 0;
}

.wish-stage.is-slots-1 .wish-poster-box {
  width: auto;
  height: 224px;
  max-height: 100%;
  box-shadow: 0 12px 26px -10px rgba(0, 0, 0, 0.32);
}

.wish-poster-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.wish-poster-ph {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
  color: var(--tsu-text-3);
}

.wish-meta {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.wish-name {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.32;
  color: var(--tsu-text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.wish-stage.is-slots-1 .wish-name {
  font-size: 16.5px;
}

.wish-sub {
  margin: 0;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wish-note {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.wish-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
}

.wish-tag {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 85%, transparent);
  color: var(--tsu-text-3);
  font-size: 10.5px;
}

.wish-card-actions {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.wish-start-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 660;
}

.wish-start-btn:disabled {
  opacity: 0.6;
}

.wish-open-btn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 88%, transparent);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-2);
  font-size: 11px;
}

.wish-open-btn:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
}

.wish-slot-timer {
  height: 2px;
  background: color-mix(in srgb, var(--tsu-border) 50%, transparent);
  overflow: hidden;
}

.wish-slot-timer i {
  display: block;
  height: 100%;
  width: 0;
  background: var(--tsu-primary);
  opacity: 0.72;
  animation: wish-slot-fill 8000ms linear forwards;
}

@keyframes wish-slot-fill {
  from {
    width: 0%;
  }
  to {
    width: 100%;
  }
}

.wish-swap-enter-active,
.wish-swap-leave-active {
  transition: opacity 0.36s var(--ease-out), transform 0.4s var(--ease-out), filter 0.36s ease;
}

.wish-swap-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.97);
  filter: blur(3px);
}

.wish-swap-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.97);
  filter: blur(2px);
}

@media (max-width: 720px) {
  .wish-stage.is-slots-2,
  .wish-stage.is-slots-3 {
    grid-template-columns: minmax(0, 1fr);
    overflow-y: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wish-live-dot {
    animation: none;
  }
}

</style>
