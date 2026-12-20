<script setup lang="ts">
/**
 * 通用 Bangumi 楼层讨论与楼中楼组件 (`CommentThreadPanel.vue`)
 *
 * 供 P3 四大讨论/日志页 (`TopicView`)、P2 角色/人物页 (`MonoView`) 及超展开 (`RakuenView`) 共用：
 * - Discourse 风格轻盈讨论流：细横线分隔楼层、无多余嵌套边框的楼中楼竖线缩进；
 * - 支持「全部 / 只看楼主(作者)」过滤、正倒序切换、页内楼层关键词即时检索，以及 `#post_<id>` 平滑定位与无框淡出高亮；
 * - 底部拉起式 Discourse 全宽回帖抽屉：支持拖拽调高、最小化暂存草稿、主贴/楼中楼统一切换，提供宽敞的左右实时 BBCode 预览。
 */
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Code,
  Columns2,
  EyeOff,
  Image,
  Italic,
  Link2,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Pencil,
  Quote,
  Reply,
  Search,
  Send,
  Smile,
  Strikethrough,
  Underline,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import TopicLikeBar from '~/components/TopicLikeBar.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type {
  TopicCommentFloor,
  TopicReplyFormState,
  TopicReplyTargetMeta,
  TopicSubReply,
} from '~/types/bangumi'
import { normalizeBgmAssetUrl } from '~/utils/url'

const props = withDefaults(
  defineProps<{
    scope: 'topic' | 'mono'
    pageUrl: string
    floors: TopicCommentFloor[]
    replyForm: TopicReplyFormState
    opLabel?: string
    title?: string
  }>(),
  {
    opLabel: '楼主',
    title: '讨论楼层',
  },
)

const store = useTsugumiStore()
const panelEl = ref<HTMLElement | null>(null)

// 过滤、排序与楼层折叠状态
const filterMode = ref<'all' | 'op'>('all')
const sortMode = ref<'asc' | 'desc' | 'replies' | 'likes'>('asc')
const keyword = ref('')
const expandedSubMap = reactive<Record<string, boolean>>({})
const revealedMaskSet = reactive<Record<string, boolean>>({})
const highlightedFloorId = ref('')

// Discourse 底部抽屉编辑器状态（统一承接主贴回复与楼中楼回复）
const drawerOpen = ref(false)
const drawerMinimized = ref(false)
const drawerHeight = ref(360)
const isResizingDrawer = ref(false)
const showPreview = ref(true)
const showStickers = ref(false)
const draft = ref('')
const submitting = ref(false)
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const replyTarget = ref<{
  floorId: string
  floorLabel: string
  meta: TopicReplyTargetMeta
} | null>(null)

type StickerTabId = 'tv' | 'bgm' | 'vs' | 'tv500'
const stickerTab = ref<StickerTabId>('tv')

const GIF_SMILE_IDS = new Set([
  11, 23, 500, 501, 505, 515, 516, 517, 518, 519, 521, 522, 523,
])

function buildSmileRange(start: number, end: number): Array<{ code: string, path: string }> {
  return Array.from({ length: end - start + 1 }, (_, idx) => {
    const num = start + idx
    const code = `(bgm${num})`
    let path: string
    if (num <= 23) {
      const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
      path = `/img/smiles/bgm/${String(num).padStart(2, '0')}.${ext}`
    }
    else if (num <= 125) {
      path = `/img/smiles/tv/${String(num - 23).padStart(2, '0')}.gif`
    }
    else if (num <= 238) {
      path = `/img/smiles/tv_vs/bgm_${num}.png`
    }
    else {
      const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
      path = `/img/smiles/tv_500/bgm_${num}.${ext}`
    }
    return { code, path }
  })
}

const STICKER_GROUPS: Array<{ id: StickerTabId, label: string, items: Array<{ code: string, path: string }> }> = [
  { id: 'tv', label: 'TV娘', items: buildSmileRange(24, 125) },
  { id: 'bgm', label: '经典', items: buildSmileRange(1, 23) },
  { id: 'vs', label: 'VS', items: buildSmileRange(200, 238) },
  { id: 'tv500', label: '500系', items: buildSmileRange(500, 529) },
]

const activeStickerItems = computed(() => {
  return STICKER_GROUPS.find(g => g.id === stickerTab.value)?.items || STICKER_GROUPS[0].items
})

const BBCODE_GROUPS = [
  [
    { id: 'b', icon: Bold, title: '加粗 [b]', open: '[b]', close: '[/b]' },
    { id: 'i', icon: Italic, title: '斜体 [i]', open: '[i]', close: '[/i]' },
    { id: 'u', icon: Underline, title: '下划线 [u]', open: '[u]', close: '[/u]' },
    { id: 's', icon: Strikethrough, title: '删除线 [s]', open: '[s]', close: '[/s]' },
    { id: 'mask', icon: EyeOff, title: '黑幕 [mask]', open: '[mask]', close: '[/mask]' },
  ],
  [
    { id: 'quote', icon: Quote, title: '引用 [quote]', open: '[quote]', close: '[/quote]' },
    { id: 'url', icon: Link2, title: '链接 [url]', open: '[url=]', close: '[/url]' },
    { id: 'img', icon: Image, title: '图片 [img]', open: '[img]', close: '[/img]' },
    { id: 'code', icon: Code, title: '代码 [code]', open: '[code]', close: '[/code]' },
  ],
]

watch(
  () => props.pageUrl,
  () => {
    filterMode.value = 'all'
    sortMode.value = 'asc'
    keyword.value = ''
    highlightedFloorId.value = ''
    replyTarget.value = null
    drawerOpen.value = false
    drawerMinimized.value = false
    showStickers.value = false
    draft.value = ''
    for (const k of Object.keys(expandedSubMap)) delete expandedSubMap[k]
  },
)

const totalReplyCount = computed(() => {
  return props.floors.reduce((sum, f) => sum + 1 + f.subReplies.length, 0)
})

const hasOpFloors = computed(() => {
  return props.floors.some(f => f.isOp || f.subReplies.some(s => s.isOp))
})

const displayedFloors = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  let list = props.floors.filter((f) => {
    if (filterMode.value === 'op') {
      if (!f.isOp && !f.subReplies.some(s => s.isOp))
        return false
    }
    if (!q)
      return true
    const inMain = f.plainText.toLowerCase().includes(q)
      || f.user.name.toLowerCase().includes(q)
      || f.floor.toLowerCase().includes(q)
    if (inMain)
      return true
    return f.subReplies.some(
      s => s.plainText.toLowerCase().includes(q) || s.user.name.toLowerCase().includes(q),
    )
  })

  const getFloorLikes = (f: TopicCommentFloor) =>
    f.likes.reduce((sum, item) => sum + item.total, 0)

  if (sortMode.value === 'desc') {
    list = [...list].reverse()
  }
  else if (sortMode.value === 'replies') {
    list = [...list].sort((a, b) => b.subReplies.length - a.subReplies.length)
  }
  else if (sortMode.value === 'likes') {
    list = [...list].sort((a, b) => getFloorLikes(b) - getFloorLikes(a))
  }
  return list
})

// 楼中楼智能折叠：超过 5 条且未手动展开时，展示前 3 条 + 折叠按钮 + 最后 1 条
function getSubSlice(floor: TopicCommentFloor): {
  head: TopicSubReply[]
  hiddenCount: number
  tail: TopicSubReply | null
} {
  const subs = floor.subReplies
  if (subs.length <= 5 || expandedSubMap[floor.id] || keyword.value.trim()) {
    return { head: subs, hiddenCount: 0, tail: null }
  }
  return {
    head: subs.slice(0, 3),
    hiddenCount: subs.length - 4,
    tail: subs[subs.length - 1],
  }
}

let postJumpTimers: Array<ReturnType<typeof setTimeout>> = []
let postHighlightTimer: ReturnType<typeof setTimeout> | null = null
let activeLoadListener: (() => void) | null = null
let activeUserScrollCleanup: (() => void) | null = null

function clearPostJumpTasks() {
  for (const t of postJumpTimers) clearTimeout(t)
  postJumpTimers = []
  if (activeLoadListener && typeof window !== 'undefined') {
    window.removeEventListener('load', activeLoadListener)
    activeLoadListener = null
  }
  if (activeUserScrollCleanup) {
    activeUserScrollCleanup()
    activeUserScrollCleanup = null
  }
}

function findScrollableAncestor(el: HTMLElement): HTMLElement | null {
  let cur = el.parentElement
  while (cur) {
    const style = window.getComputedStyle(cur)
    const oy = style.overflowY
    if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 4) {
      return cur
    }
    cur = cur.parentElement
  }
  return null
}

function scrollElementToViewportReliably(el: HTMLElement, behavior: ScrollBehavior = 'smooth') {
  const scrollParent = findScrollableAncestor(el)
  if (scrollParent) {
    const parentRect = scrollParent.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const targetTop = Math.max(
      0,
      scrollParent.scrollTop + (elRect.top - parentRect.top) - Math.min(180, scrollParent.clientHeight * 0.28),
    )
    scrollParent.scrollTo({ top: targetTop, behavior })
    return
  }
  const rect = el.getBoundingClientRect()
  const targetTop = Math.max(0, window.scrollY + rect.top - Math.min(180, window.innerHeight * 0.28))
  window.scrollTo({ top: targetTop, behavior })
}

function resolveFloorElement(postId: string, parentFloorId: string): HTMLElement | null {
  const localHit = panelEl.value?.querySelector<HTMLElement>(`#tsu-floor-${postId}`)
    || panelEl.value?.querySelector<HTMLElement>(`#tsu-floor-${parentFloorId}`)
  if (localHit)
    return localHit
  const rootNode = document.getElementById('tsugumi')?.shadowRoot || document
  return rootNode.getElementById(`tsu-floor-${postId}`)
    || rootNode.getElementById(`tsu-floor-${parentFloorId}`)
}

function jumpToPostHashIfPresent() {
  if (typeof window === 'undefined')
    return
  const hashMatch = (window.location.hash || '').match(/#?post_(\d+)/)
  const postId = store.pendingPostHash || (hashMatch ? hashMatch[1] : '')
  if (!postId)
    return
  const parentFloor = props.floors.find(
    f => f.id === postId || f.subReplies.some(s => s.id === postId),
  )
  if (!parentFloor)
    return

  clearPostJumpTasks()
  if (postHighlightTimer) {
    clearTimeout(postHighlightTimer)
    postHighlightTimer = null
  }

  if (parentFloor.id !== postId) {
    expandedSubMap[parentFloor.id] = true
  }
  filterMode.value = 'all'
  keyword.value = ''
  highlightedFloorId.value = postId
  if (store.pendingPostHash === postId) {
    store.pendingPostHash = ''
  }

  let userInteracted = false
  const onUserScrollIntent = () => {
    userInteracted = true
    clearPostJumpTasks()
  }
  window.addEventListener('wheel', onUserScrollIntent, { passive: true, once: true })
  window.addEventListener('touchstart', onUserScrollIntent, { passive: true, once: true })
  window.addEventListener('pointerdown', onUserScrollIntent, { passive: true, once: true })
  activeUserScrollCleanup = () => {
    window.removeEventListener('wheel', onUserScrollIntent)
    window.removeEventListener('touchstart', onUserScrollIntent)
    window.removeEventListener('pointerdown', onUserScrollIntent)
  }

  const isElementComfortablyVisible = (el: HTMLElement): boolean => {
    const scrollParent = findScrollableAncestor(el)
    const rect = el.getBoundingClientRect()
    if (scrollParent) {
      const pr = scrollParent.getBoundingClientRect()
      return rect.top >= pr.top + 32 && rect.top <= pr.top + scrollParent.clientHeight * 0.68
    }
    return rect.top >= 68 && rect.top <= window.innerHeight * 0.68
  }

  const alignTarget = (behavior: ScrollBehavior = 'smooth', onlyIfDrifted = false) => {
    if (userInteracted)
      return
    const el = resolveFloorElement(postId, parentFloor.id)
    if (!el)
      return
    if (onlyIfDrifted && isElementComfortablyVisible(el))
      return
    scrollElementToViewportReliably(el, behavior)
  }

  // 平滑滚向目标回复；仅在 window.load 或异步图片把目标顶出可视区时再柔和补位
  nextTick(() => {
    requestAnimationFrame(() => alignTarget('smooth', false))
    for (const delay of [420, 950]) {
      postJumpTimers.push(setTimeout(() => alignTarget('smooth', true), delay))
    }
    if (document.readyState !== 'complete') {
      activeLoadListener = () => {
        requestAnimationFrame(() => alignTarget('smooth', true))
      }
      window.addEventListener('load', activeLoadListener, { once: true })
    }
  })

  postHighlightTimer = setTimeout(() => {
    if (highlightedFloorId.value === postId)
      highlightedFloorId.value = ''
  }, 2800)
}

// 底部抽屉拖拽高度调整
let resizeStartY = 0
let resizeStartH = 360

function onDrawerResizeMove(e: PointerEvent) {
  if (!isResizingDrawer.value)
    return
  const delta = resizeStartY - e.clientY
  const maxH = Math.round(window.innerHeight * 0.74)
  drawerHeight.value = Math.min(maxH, Math.max(250, resizeStartH + delta))
}

function stopDrawerResize() {
  if (!isResizingDrawer.value)
    return
  isResizingDrawer.value = false
  window.removeEventListener('pointermove', onDrawerResizeMove)
  window.removeEventListener('pointerup', stopDrawerResize)
}

function startDrawerResize(e: PointerEvent) {
  e.preventDefault()
  isResizingDrawer.value = true
  resizeStartY = e.clientY
  resizeStartH = drawerHeight.value
  window.addEventListener('pointermove', onDrawerResizeMove)
  window.addEventListener('pointerup', stopDrawerResize)
}

function onDrawerKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && drawerOpen.value && !drawerMinimized.value) {
    if (draft.value.trim()) {
      drawerMinimized.value = true
    }
    else {
      drawerOpen.value = false
    }
    showStickers.value = false
  }
}

onMounted(() => {
  jumpToPostHashIfPresent()
  window.addEventListener('hashchange', jumpToPostHashIfPresent)
  window.addEventListener('keydown', onDrawerKeyDown)
})

onUnmounted(() => {
  clearPostJumpTasks()
  stopDrawerResize()
  if (postHighlightTimer)
    clearTimeout(postHighlightTimer)
  window.removeEventListener('hashchange', jumpToPostHashIfPresent)
  window.removeEventListener('keydown', onDrawerKeyDown)
})

watch(
  () => [totalReplyCount.value, props.pageUrl, store.pendingPostHash] as const,
  () => {
    jumpToPostHashIfPresent()
  },
  { flush: 'post' },
)

function smileAssetUrl(path: string): string {
  return normalizeBgmAssetUrl(path)
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function resolveSmilePathByNum(num: number): string | null {
  if (num >= 1 && num <= 23) {
    const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
    return `/img/smiles/bgm/${String(num).padStart(2, '0')}.${ext}`
  }
  if (num >= 24 && num <= 125) {
    return `/img/smiles/tv/${String(num - 23).padStart(2, '0')}.gif`
  }
  if (num >= 200 && num <= 238) {
    return `/img/smiles/tv_vs/bgm_${num}.png`
  }
  if (num >= 500 && num <= 529) {
    const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
    return `/img/smiles/tv_500/bgm_${num}.${ext}`
  }
  return null
}

function renderBbcodePreview(raw: string): string {
  if (!raw.trim())
    return ''
  let html = escapeHtml(raw)
  html = html.replace(/\[code\]([\s\S]*?)\[\/code\]/gi, (_, c) => `<pre class="pv-code"><code>${c}</code></pre>`)
  html = html.replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, '<blockquote class="quote">$1</blockquote>')
  html = html.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
  html = html.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
  html = html.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<span style="text-decoration:underline">$1</span>')
  html = html.replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<del>$1</del>')
  html = html.replace(/\[mask\]([\s\S]*?)\[\/mask\]/gi, '<span class="tsu-text-mask">$1</span>')
  html = html.replace(/\[color=([#a-z0-9(),.%\s-]+)\]([\s\S]*?)\[\/color\]/gi, '<span style="color:$1">$2</span>')
  html = html.replace(/\[size=(\d{1,2})\]([\s\S]*?)\[\/size\]/gi, (_, sz, body) => {
    const px = Math.min(42, Math.max(11, Number.parseInt(sz, 10)))
    return `<span style="font-size:${px}px">${body}</span>`
  })
  html = html.replace(/\[align=(left|center|right)\]([\s\S]*?)\[\/align\]/gi, '<div style="text-align:$1">$2</div>')
  html = html.replace(/\[(left|center|right)\]([\s\S]*?)\[\/\1\]/gi, '<div style="text-align:$1">$2</div>')
  html = html.replace(/\[hr\]/gi, '<hr>')
  html = html.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, href, label) => {
    const safeHref = /^https?:\/\//i.test(href) ? href : '#'
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`
  })
  html = html.replace(/\[url\](https?:\/\/[^\[]+)\[\/url\]/gi, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
  html = html.replace(/\[img\](https?:\/\/[^\[]+)\[\/img\]/gi, '<img src="$1" alt="" class="pv-img" loading="lazy">')
  html = html.replace(/\(bgm(\d{1,3})\)/g, (full, n) => {
    const path = resolveSmilePathByNum(Number.parseInt(n, 10))
    return path ? `<img src="${smileAssetUrl(path)}" alt="${full}" class="smile">` : full
  })
  return html.replace(/\r?\n/g, '<br>')
}

const previewHtml = computed(() => renderBbcodePreview(draft.value))

function insertBbcode(openTag: string, closeTag: string) {
  const el = textareaRef.value
  const current = draft.value
  if (!el) {
    draft.value = `${current}${openTag}${closeTag}`
    return
  }
  const start = el.selectionStart ?? current.length
  const end = el.selectionEnd ?? current.length
  const selected = current.slice(start, end)
  const inserted = `${openTag}${selected}${closeTag}`
  draft.value = current.slice(0, start) + inserted + current.slice(end)
  nextTick(() => {
    el.focus()
    const cursorPos = selected
      ? start + inserted.length
      : start + openTag.length
    el.setSelectionRange(cursorPos, cursorPos)
  })
}

function appendSticker(code: string) {
  const el = textareaRef.value
  if (!el) {
    draft.value = `${draft.value}${code}`
    return
  }
  const start = el.selectionStart ?? draft.value.length
  const end = el.selectionEnd ?? draft.value.length
  draft.value = draft.value.slice(0, start) + code + draft.value.slice(end)
  nextTick(() => {
    el.focus()
    const pos = start + code.length
    el.setSelectionRange(pos, pos)
  })
}

function onRichBodyClick(e: MouseEvent, key: string) {
  const target = e.target as HTMLElement | null
  const mask = target?.closest('.tsu-text-mask') as HTMLElement | null
  if (mask) {
    mask.classList.toggle('is-revealed')
    revealedMaskSet[key] = !revealedMaskSet[key]
  }
}

function focusComposerTextarea() {
  nextTick(() => {
    textareaRef.value?.focus()
  })
}

function openMainComposer() {
  replyTarget.value = null
  drawerOpen.value = true
  drawerMinimized.value = false
  showStickers.value = false
  focusComposerTextarea()
}

function openSubReplyBox(floor: TopicCommentFloor, target?: TopicSubReply) {
  const meta: TopicReplyTargetMeta = target?.replyMeta
    || floor.replyMeta
    || {
      type: props.scope === 'mono' ? 'crt' : 'topic',
      topicId: '0',
      postId: floor.id,
      subReplyId: target ? target.id : '0',
      subReplyUid: '0',
      postUid: '0',
      subPostType: target ? 1 : 0,
      authorName: target ? target.user.name : floor.user.name,
      plainQuote: (target ? target.plainText : floor.plainText).slice(0, 80),
    }

  replyTarget.value = {
    floorId: floor.id,
    floorLabel: target ? target.floor : floor.floor,
    meta,
  }
  drawerOpen.value = true
  drawerMinimized.value = false
  showStickers.value = false
  focusComposerTextarea()
}

function closeDrawer() {
  drawerOpen.value = false
  drawerMinimized.value = false
  showStickers.value = false
  replyTarget.value = null
  draft.value = ''
}

function minimizeDrawer() {
  drawerMinimized.value = true
  showStickers.value = false
}

function restoreDrawer() {
  drawerOpen.value = true
  drawerMinimized.value = false
  focusComposerTextarea()
}

async function handleDrawerSubmit() {
  if (!draft.value.trim() || submitting.value)
    return
  submitting.value = true
  try {
    const target = replyTarget.value
    await store.submitPageReply(
      props.scope,
      props.pageUrl,
      props.replyForm,
      draft.value,
      target ? target.meta : null,
    )
    if (target) {
      expandedSubMap[target.floorId] = true
    }
    draft.value = ''
    replyTarget.value = null
    showStickers.value = false
    drawerOpen.value = false
    drawerMinimized.value = false
  }
  catch (err: any) {
    store.pushToast(`发送失败：${err?.message || '请稍后重试'}`, 'error')
  }
  finally {
    submitting.value = false
  }
}

defineExpose({
  openMainComposer,
})
</script>

<template>
  <div ref="panelEl" class="tsu-thread-panel" :class="{ 'has-open-drawer': drawerOpen && !drawerMinimized }">
    <!-- 1. 轻盈工具栏（无厚重卡片边框） -->
    <div class="thread-toolbar">
      <div class="tt-left">
        <h2 class="tt-heading">
          <MessageSquare :size="15" />
          <span>{{ title }}</span>
          <em class="tsu-tabular">{{ totalReplyCount }}</em>
        </h2>

        <div class="tt-pills">
          <button
            type="button"
            class="tt-pill"
            :class="{ 'is-active': filterMode === 'all' }"
            @click="filterMode = 'all'"
          >
            全部
          </button>
          <button
            v-if="hasOpFloors"
            type="button"
            class="tt-pill"
            :class="{ 'is-active': filterMode === 'op' }"
            @click="filterMode = 'op'"
          >
            只看{{ opLabel }}
          </button>
        </div>
      </div>

      <div class="tt-right">
        <label v-if="floors.length > 2" class="tt-search">
          <Search :size="13" />
          <input
            v-model="keyword"
            name="tsugumi-thread-filter"
            type="text"
            placeholder="搜索楼层..."
          >
          <button v-if="keyword" type="button" class="clear-btn" @click="keyword = ''">
            <X :size="12" />
          </button>
        </label>

        <div v-if="floors.length > 1" class="tt-pills">
          <button
            v-for="opt in [
              { id: 'asc', label: '正序' },
              { id: 'desc', label: '倒序' },
              { id: 'replies', label: '最多互动' },
              { id: 'likes', label: '最多贴贴' },
            ] as const"
            :key="opt.id"
            type="button"
            class="tt-pill"
            :class="{ 'is-active': sortMode === opt.id }"
            @click="sortMode = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- 2. Discourse 风格细线分隔讨论流 -->
    <div v-if="displayedFloors.length === 0" class="thread-empty">
      {{ floors.length === 0 ? '暂无讨论回复，来抢下沙发吧' : '没有匹配当前筛选条件的楼层' }}
    </div>

    <div v-else class="floors-stream">
      <article
        v-for="fl in displayedFloors"
        :id="`tsu-floor-${fl.id}`"
        :key="fl.id"
        class="floor-card"
        :class="{ 'is-highlighted': highlightedFloorId === fl.id }"
      >
        <div class="floor-main">
          <a :href="fl.user.url" class="floor-avatar-link">
            <img v-if="fl.user.avatar" :src="fl.user.avatar" :alt="fl.user.name" loading="lazy">
            <div v-else class="avatar-placeholder" />
          </a>

          <div class="floor-body">
            <div class="floor-head">
              <div class="fh-author">
                <a :href="fl.user.url" class="author-name">{{ fl.user.name }}</a>
                <span v-if="fl.isOp" class="op-badge">{{ opLabel }}</span>
                <span v-if="fl.user.sign" class="author-sign">{{ fl.user.sign }}</span>
              </div>

              <div class="fh-meta tsu-tabular">
                <span class="floor-num">{{ fl.floor }}</span>
                <span v-if="fl.time" class="floor-time">{{ fl.time }}</span>
                <button
                  v-if="fl.editUrl"
                  type="button"
                  class="floor-action-btn"
                  title="编辑回复"
                  @click="store.openEditModal({ editUrl: fl.editUrl, label: `编辑 ${fl.floor}`, scope, pageUrl })"
                >
                  <Pencil :size="12" />
                </button>
                <button
                  v-if="replyForm.canReply || store.isDevMock"
                  type="button"
                  class="floor-action-btn"
                  title="回复"
                  @click="openSubReplyBox(fl)"
                >
                  <Reply :size="13" />
                </button>
              </div>
            </div>

            <!-- 楼层富文本正文 -->
            <div
              class="rich-body"
              @click="(e) => onRichBodyClick(e, fl.id)"
              v-html="fl.contentHtml"
            />

            <!-- 贴贴反应胶囊条 -->
            <TopicLikeBar
              :likes="fl.likes"
              :like-target="fl.likeTarget"
              :allow-add="scope === 'topic'"
            />

            <!-- 楼中楼树（极简细竖线缩进，无多余嵌套卡片框） -->
            <div v-if="fl.subReplies.length > 0" class="sub-replies-tree">
              <template v-for="sr in getSubSlice(fl).head" :key="sr.id">
                <div
                  :id="`tsu-floor-${sr.id}`"
                  class="sub-reply-item"
                  :class="{ 'is-highlighted': highlightedFloorId === sr.id }"
                >
                  <a :href="sr.user.url" class="sub-avatar-link">
                    <img v-if="sr.user.avatar" :src="sr.user.avatar" :alt="sr.user.name" loading="lazy">
                    <div v-else class="avatar-placeholder mini" />
                  </a>
                  <div class="sub-content-wrap">
                    <div class="sub-head">
                      <a :href="sr.user.url" class="sub-author">{{ sr.user.name }}</a>
                      <span v-if="sr.isOp" class="op-badge mini">{{ opLabel }}</span>
                      <span class="sub-time tsu-tabular">{{ sr.floor }} · {{ sr.time }}</span>
                      <div class="sub-head-actions">
                        <button
                          v-if="sr.editUrl"
                          type="button"
                          class="sub-edit-trigger"
                          title="编辑回复"
                          @click="store.openEditModal({ editUrl: sr.editUrl, label: `编辑 ${sr.floor}`, scope, pageUrl })"
                        >
                          <Pencil :size="11" />
                        </button>
                        <button
                          v-if="replyForm.canReply || store.isDevMock"
                          type="button"
                          class="sub-reply-trigger"
                          @click="openSubReplyBox(fl, sr)"
                        >
                          回复
                        </button>
                      </div>
                    </div>
                    <div
                      class="rich-body is-sub"
                      @click="(e) => onRichBodyClick(e, sr.id)"
                      v-html="sr.contentHtml"
                    />
                    <TopicLikeBar
                      :likes="sr.likes"
                      :like-target="sr.likeTarget"
                      size="sm"
                      :allow-add="scope === 'topic'"
                    />
                  </div>
                </div>
              </template>

              <!-- 折叠展开横条 -->
              <button
                v-if="getSubSlice(fl).hiddenCount > 0"
                type="button"
                class="expand-sub-btn"
                @click="expandedSubMap[fl.id] = true"
              >
                <ChevronDown :size="13" />
                <span>展开中间 {{ getSubSlice(fl).hiddenCount }} 条楼中楼对话</span>
              </button>

              <!-- 尾部最新一条楼中楼 -->
              <div
                v-if="getSubSlice(fl).tail"
                :id="`tsu-floor-${getSubSlice(fl).tail!.id}`"
                class="sub-reply-item"
                :class="{ 'is-highlighted': highlightedFloorId === getSubSlice(fl).tail!.id }"
              >
                <a :href="getSubSlice(fl).tail!.user.url" class="sub-avatar-link">
                  <img
                    v-if="getSubSlice(fl).tail!.user.avatar"
                    :src="getSubSlice(fl).tail!.user.avatar"
                    :alt="getSubSlice(fl).tail!.user.name"
                    loading="lazy"
                  >
                  <div v-else class="avatar-placeholder mini" />
                </a>
                <div class="sub-content-wrap">
                  <div class="sub-head">
                    <a :href="getSubSlice(fl).tail!.user.url" class="sub-author">
                      {{ getSubSlice(fl).tail!.user.name }}
                    </a>
                    <span v-if="getSubSlice(fl).tail!.isOp" class="op-badge mini">{{ opLabel }}</span>
                    <span class="sub-time tsu-tabular">
                      {{ getSubSlice(fl).tail!.floor }} · {{ getSubSlice(fl).tail!.time }}
                    </span>
                    <div class="sub-head-actions">
                      <button
                        v-if="getSubSlice(fl).tail!.editUrl"
                        type="button"
                        class="sub-edit-trigger"
                        title="编辑回复"
                        @click="store.openEditModal({ editUrl: getSubSlice(fl).tail!.editUrl!, label: `编辑 ${getSubSlice(fl).tail!.floor}`, scope, pageUrl })"
                      >
                        <Pencil :size="11" />
                      </button>
                      <button
                        v-if="replyForm.canReply || store.isDevMock"
                        type="button"
                        class="sub-reply-trigger"
                        @click="openSubReplyBox(fl, getSubSlice(fl).tail!)"
                      >
                        回复
                      </button>
                    </div>
                  </div>
                  <div
                    class="rich-body is-sub"
                    @click="(e) => onRichBodyClick(e, getSubSlice(fl).tail!.id)"
                    v-html="getSubSlice(fl).tail!.contentHtml"
                  />
                  <TopicLikeBar
                    :likes="getSubSlice(fl).tail!.likes"
                    :like-target="getSubSlice(fl).tail!.likeTarget"
                    size="sm"
                    :allow-add="scope === 'topic'"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 3. 讨论底部触发条（点击即拉起 Discourse 全宽底部回帖抽屉） -->
    <div
      v-if="replyForm.canReply || store.isDevMock"
      id="tsu-main-reply-box"
      class="thread-reply-footer"
    >
      <button
        type="button"
        class="open-drawer-cta tsu-pressable"
        @click="openMainComposer"
      >
        <MessageSquarePlus :size="15" />
        <span>写回复</span>
      </button>
    </div>

    <!-- 4. 最小化草稿悬浮胶囊 -->
    <Transition name="tsu-dock-fade">
      <div
        v-if="drawerOpen && drawerMinimized"
        class="composer-min-dock"
      >
        <button type="button" class="min-dock-main" @click="restoreDrawer">
          <ChevronUp :size="15" />
          <span v-if="replyTarget">正在回复 {{ replyTarget.floorLabel }} @{{ replyTarget.meta.authorName }}</span>
          <span v-else>继续编辑回复</span>
          <small v-if="draft.trim()" class="tsu-tabular">({{ draft.trim().length }} 字)</small>
        </button>
        <button type="button" class="min-dock-close" title="放弃草稿" @click="closeDrawer">
          <X :size="14" />
        </button>
      </div>
    </Transition>

    <!-- 5. Discourse 风格全宽底部滑出回帖抽屉 -->
    <Transition name="tsu-drawer-slide">
      <section
        v-if="drawerOpen && !drawerMinimized"
        class="discourse-drawer"
        :style="{ height: `${drawerHeight}px` }"
        aria-label="回复编辑器"
      >
        <!-- 顶部拖拽调高把柄 -->
        <div
          class="drawer-grip"
          title="上下拖拽调整编辑器高度"
          @pointerdown="startDrawerResize"
        >
          <span class="grip-bar" />
        </div>

        <!-- 抽屉顶栏：回复对象 + 预览切换 + 最小化/关闭 -->
        <div class="drawer-head">
          <div class="dh-target">
            <Reply v-if="replyTarget" :size="14" class="dh-ico" />
            <MessageSquarePlus v-else :size="14" class="dh-ico" />
            <template v-if="replyTarget">
              <span>回复 <strong>{{ replyTarget.floorLabel }} @{{ replyTarget.meta.authorName }}</strong></span>
              <span v-if="replyTarget.meta.plainQuote" class="dh-quote">
                「{{ replyTarget.meta.plainQuote }}」
              </span>
              <button
                type="button"
                class="dh-switch-btn"
                @click="replyTarget = null"
              >
                改为主贴回复
              </button>
            </template>
            <span v-else>回复主题</span>
          </div>

          <div class="dh-controls">
            <button
              type="button"
              class="dh-ctrl-btn"
              :class="{ 'is-active': showPreview }"
              :title="showPreview ? '隐藏右侧实时预览' : '显示右侧实时预览'"
              @click="showPreview = !showPreview"
            >
              <Columns2 :size="14" />
              <span>{{ showPreview ? '隐藏预览' : '实时预览' }}</span>
            </button>
            <button
              type="button"
              class="dh-icon-btn"
              title="收起到右下角（保留草稿）"
              @click="minimizeDrawer"
            >
              <ChevronDown :size="16" />
            </button>
            <button
              type="button"
              class="dh-icon-btn"
              title="关闭"
              @click="closeDrawer"
            >
              <X :size="15" />
            </button>
          </div>
        </div>

        <!-- BBCode 图标工具条 -->
        <div class="drawer-toolbar">
          <div class="composer-tools">
            <template v-for="(grp, gIdx) in BBCODE_GROUPS" :key="gIdx">
              <span v-if="gIdx > 0" class="bb-sep" />
              <button
                v-for="tool in grp"
                :key="tool.id"
                type="button"
                class="bb-btn"
                :title="tool.title"
                :aria-label="tool.title"
                @click="insertBbcode(tool.open, tool.close)"
              >
                <component :is="tool.icon" :size="14" :stroke-width="2" />
              </button>
            </template>
            <span class="bb-sep" />
            <div class="sticker-wrap">
              <button
                type="button"
                class="bb-btn"
                :class="{ 'is-active': showStickers }"
                title="插入表情"
                aria-label="插入表情"
                @click="showStickers = !showStickers"
              >
                <Smile :size="15" :stroke-width="2" />
              </button>

              <div v-if="showStickers" class="sticker-tray is-multi">
                <div class="sticker-tabs">
                  <button
                    v-for="g in STICKER_GROUPS"
                    :key="g.id"
                    type="button"
                    class="st-tab"
                    :class="{ 'is-active': stickerTab === g.id }"
                    @click="stickerTab = g.id"
                  >
                    {{ g.label }}
                  </button>
                </div>
                <div class="sticker-grid">
                  <button
                    v-for="st in activeStickerItems"
                    :key="st.code"
                    type="button"
                    class="sticker-cell"
                    :title="st.code"
                    @click="appendSticker(st.code)"
                  >
                    <img :src="smileAssetUrl(st.path)" :alt="st.code" loading="lazy">
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 宽敞双栏编辑区：左 BBCode 原文 + 右实时渲染预览 -->
        <div class="drawer-workspace" :class="{ 'has-preview': showPreview }">
          <textarea
            ref="textareaRef"
            v-model="draft"
            name="tsugumi-drawer-reply"
            class="drawer-textarea tsu-scroll-thin"
            :placeholder="replyTarget ? `回复 @${replyTarget.meta.authorName}...` : '写下你的想法，支持 Bangumi BBCode 与 (bgm38) 表情...'"
            @keydown.meta.enter.prevent="handleDrawerSubmit"
            @keydown.ctrl.enter.prevent="handleDrawerSubmit"
          />

          <div v-if="showPreview" class="drawer-preview tsu-scroll-thin">
            <div
              v-if="previewHtml"
              class="rich-body preview-body"
              @click="(e) => onRichBodyClick(e, '__preview__')"
              v-html="previewHtml"
            />
            <span v-else class="preview-placeholder">实时预览区 · 输入内容后将同步渲染效果</span>
          </div>
        </div>

        <!-- 抽屉底部操作栏 -->
        <div class="drawer-foot">
          <span class="df-hint tsu-tabular">
            Ctrl / ⌘ + Enter 发送
            <template v-if="draft.trim().length > 0"> · {{ draft.trim().length }} 字</template>
          </span>

          <div class="df-actions">
            <button type="button" class="df-cancel-btn" @click="closeDrawer">
              取消
            </button>
            <button
              type="button"
              class="send-btn tsu-pressable"
              :disabled="!draft.trim() || submitting"
              @click="handleDrawerSubmit"
            >
              <Loader2 v-if="submitting" :size="13" class="spin" />
              <Send v-else :size="13" />
              <span>{{ replyTarget ? '发送回复' : '发表回应' }}</span>
            </button>
          </div>
        </div>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.tsu-thread-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tsu-thread-panel.has-open-drawer {
  padding-bottom: 380px;
}

/* 1. 轻盈工具栏 */
.thread-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 6px 0 12px;
  border-bottom: 1px solid var(--tsu-border);
}

.tt-left,
.tt-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.tt-heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.tt-heading em {
  font-style: normal;
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.tt-pills {
  display: inline-flex;
  gap: 3px;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
}

.tt-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  font-weight: 620;
  color: var(--tsu-text-2);
  transition: background-color 0.16s ease, color 0.16s ease;
}

.tt-pill.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}

.tt-search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
}

.tt-search input {
  width: 118px;
  background: transparent;
  border: none;
  outline: none;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.clear-btn {
  display: inline-flex;
  color: var(--tsu-text-3);
}

/* 2. 细线分隔的 Discourse 讨论流 */
.thread-empty {
  padding: 40px 16px;
  text-align: center;
  font-size: 13.5px;
  color: var(--tsu-text-3);
}

.floors-stream {
  display: flex;
  flex-direction: column;
}

.floor-card {
  padding: 18px 8px;
  margin: 0 -8px;
  border-bottom: 1px solid color-mix(in srgb, var(--tsu-border) 82%, transparent);
  border-radius: 6px;
}

.floor-card.is-highlighted {
  animation: tsu-floor-anchor-wash 2.6s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

@keyframes tsu-floor-anchor-wash {
  0% {
    background: color-mix(in srgb, var(--tsu-primary) 13%, transparent);
  }
  35% {
    background: color-mix(in srgb, var(--tsu-primary) 9%, transparent);
  }
  100% {
    background: transparent;
  }
}

.floor-main {
  display: flex;
  align-items: flex-start;
  gap: 13px;
}

.floor-avatar-link {
  flex-shrink: 0;
  padding-top: 2px;
}

.floor-avatar-link img,
.avatar-placeholder {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
}

.avatar-placeholder.mini {
  width: 24px;
  height: 24px;
}

.floor-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.floor-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.fh-author {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.author-name {
  font-size: 13.5px;
  font-weight: 720;
  color: var(--tsu-text-1);
}

.author-name:hover {
  color: var(--tsu-primary-ink);
}

.op-badge {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 700;
}

.op-badge.mini {
  padding: 0 5px;
  font-size: 10px;
}

.author-sign {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  max-width: 300px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fh-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.floor-num {
  font-weight: 660;
}

.floor-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
  color: var(--tsu-text-3);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.floor-action-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

/* 富文本排版 */
.rich-body {
  font-size: 14.5px;
  line-height: 1.72;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.rich-body.is-sub {
  font-size: 13.5px;
  line-height: 1.62;
}

.rich-body :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.rich-body :deep(img.smile) {
  display: inline-block;
  vertical-align: middle;
  max-height: 22px;
  margin: 0 2px;
}

.rich-body :deep(img:not(.smile)) {
  display: block;
  max-width: min(100%, 480px);
  max-height: 360px;
  object-fit: contain;
  margin: 8px 0;
  border-radius: var(--radius-md);
}

.rich-body :deep(.quote),
.rich-body :deep(blockquote) {
  margin: 6px 0;
  padding: 6px 11px;
  border-left: 2.5px solid var(--tsu-primary);
  border-radius: 0 6px 6px 0;
  background: color-mix(in srgb, var(--tsu-surface-subtle) 75%, transparent);
  color: var(--tsu-text-2);
  font-size: 12.5px;
}

.rich-body :deep(.tsu-text-mask) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.rich-body :deep(.tsu-text-mask:hover),
.rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

/* 楼中楼缩进树（无外层背景盒子，仅保留极简左竖线） */
.sub-replies-tree {
  margin-top: 6px;
  padding: 2px 0 2px 14px;
  border-left: 2px solid color-mix(in srgb, var(--tsu-border) 95%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sub-reply-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 3px 6px;
  margin: -3px -6px;
  border-radius: 6px;
}

.sub-reply-item.is-highlighted {
  animation: tsu-sub-anchor-wash 2.6s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

@keyframes tsu-sub-anchor-wash {
  0% {
    background: color-mix(in srgb, var(--tsu-primary) 16%, transparent);
  }
  35% {
    background: color-mix(in srgb, var(--tsu-primary) 11%, transparent);
  }
  100% {
    background: transparent;
  }
}

.sub-avatar-link {
  flex-shrink: 0;
  padding-top: 2px;
}

.sub-avatar-link img {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  object-fit: cover;
}

.sub-content-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sub-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
}

.sub-author {
  font-weight: 700;
  color: var(--tsu-text-1);
}

.sub-author:hover {
  color: var(--tsu-primary-ink);
}

.sub-time {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.sub-head-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.sub-edit-trigger,
.sub-reply-trigger {
  font-size: 11px;
  color: var(--tsu-text-3);
  display: inline-flex;
  align-items: center;
}

.sub-edit-trigger:hover,
.sub-reply-trigger:hover {
  color: var(--tsu-primary-ink);
}

.expand-sub-btn {
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  font-weight: 620;
  color: var(--tsu-primary-ink);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.expand-sub-btn:hover {
  background: var(--tsu-primary-soft);
}

/* 3. 底部写回复入口 */
.thread-reply-footer {
  padding-top: 18px;
  display: flex;
  justify-content: flex-start;
}

.open-drawer-cta {
  height: 36px;
  padding: 0 18px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #fff;
  font-size: 13px;
  font-weight: 680;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  box-shadow: 0 4px 14px -4px color-mix(in srgb, var(--tsu-primary) 55%, transparent);
}

.open-drawer-cta:hover {
  filter: brightness(1.05);
}

/* 4. 最小化草稿胶囊 */
.composer-min-dock {
  position: fixed;
  right: 24px;
  bottom: 20px;
  z-index: 920;
  display: inline-flex;
  align-items: center;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: 0 12px 32px -8px rgba(0, 0, 0, 0.22);
  overflow: hidden;
}

.min-dock-main {
  height: 38px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 660;
  color: var(--tsu-text-1);
}

.min-dock-main:hover {
  color: var(--tsu-primary-ink);
}

.min-dock-main small {
  color: var(--tsu-text-3);
  font-weight: 500;
}

.min-dock-close {
  width: 34px;
  height: 38px;
  display: inline-grid;
  place-items: center;
  color: var(--tsu-text-3);
  border-left: 1px solid var(--tsu-border);
}

.min-dock-close:hover {
  color: var(--tsu-text-1);
  background: var(--tsu-surface-subtle);
}

/* 5. Discourse 风格全宽底部滑出回帖抽屉 */
.discourse-drawer {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: min(1120px, calc(100vw - 24px));
  z-index: 920;
  display: flex;
  flex-direction: column;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-bottom: none;
  border-radius: 14px 14px 0 0;
  box-shadow: 0 -14px 40px -10px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.drawer-grip {
  height: 14px;
  display: grid;
  place-items: center;
  cursor: ns-resize;
  flex-shrink: 0;
}

.grip-bar {
  width: 42px;
  height: 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--tsu-text-3) 34%, transparent);
  transition: background-color 0.16s ease;
}

.drawer-grip:hover .grip-bar {
  background: var(--tsu-primary);
}

.drawer-head {
  padding: 2px 18px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--tsu-border);
  flex-shrink: 0;
}

.dh-target {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--tsu-text-1);
}

.dh-ico {
  color: var(--tsu-primary);
  flex-shrink: 0;
}

.dh-quote {
  max-width: 360px;
  font-size: 12px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dh-switch-btn {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11px;
  color: var(--tsu-text-2);
  flex-shrink: 0;
}

.dh-switch-btn:hover {
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

.dh-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.dh-ctrl-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-md);
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dh-ctrl-btn:hover,
.dh-ctrl-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.dh-icon-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--tsu-text-3);
  display: inline-grid;
  place-items: center;
}

.dh-icon-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.drawer-toolbar {
  padding: 6px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--tsu-border) 75%, transparent);
  flex-shrink: 0;
}

.composer-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
}

.bb-sep {
  width: 1px;
  height: 14px;
  margin: 0 6px;
  background: var(--tsu-border);
}

.bb-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--tsu-text-2);
  display: inline-grid;
  place-items: center;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.bb-btn:hover,
.bb-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.sticker-wrap {
  position: relative;
}

.sticker-tray.is-multi {
  position: absolute;
  top: 34px;
  left: 0;
  z-index: 30;
  width: 320px;
  padding: 8px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sticker-tabs {
  display: flex;
  gap: 4px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--tsu-border);
}

.st-tab {
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  font-weight: 620;
  color: var(--tsu-text-2);
}

.st-tab.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.sticker-grid {
  display: grid;
  grid-template-columns: repeat(9, 1fr);
  gap: 3px;
  max-height: 170px;
  overflow-y: auto;
}

.sticker-cell {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  display: grid;
  place-items: center;
}

.sticker-cell:hover {
  background: var(--tsu-surface-subtle);
}

.sticker-cell img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

/* 宽敞左右双栏编辑与预览区 */
.drawer-workspace {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr;
}

.drawer-workspace.has-preview {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

@media (max-width: 760px) {
  .drawer-workspace.has-preview {
    grid-template-columns: 1fr;
  }

  .drawer-preview {
    display: none;
  }
}

.drawer-textarea {
  width: 100%;
  height: 100%;
  padding: 14px 18px;
  background: transparent;
  border: none;
  outline: none;
  resize: none;
  font-size: 14px;
  line-height: 1.68;
  color: var(--tsu-text-1);
  overflow-y: auto;
}

.drawer-preview {
  height: 100%;
  padding: 14px 18px;
  border-left: 1px solid var(--tsu-border);
  background: color-mix(in srgb, var(--tsu-surface-subtle) 42%, transparent);
  overflow-y: auto;
}

.preview-placeholder {
  font-size: 13px;
  color: var(--tsu-text-3);
  opacity: 0.7;
  user-select: none;
}

.preview-body :deep(.pv-code) {
  margin: 6px 0;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--tsu-surface-subtle);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  overflow-x: auto;
}

.preview-body :deep(.pv-img) {
  max-width: 100%;
  max-height: 220px;
  border-radius: var(--radius-sm);
}

.drawer-foot {
  padding: 10px 18px;
  border-top: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.df-hint {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.df-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.df-cancel-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.df-cancel-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.send-btn {
  height: 32px;
  padding: 0 16px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #fff;
  font-size: 12.5px;
  font-weight: 680;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* 抽屉与胶囊动效 */
.tsu-drawer-slide-enter-active,
.tsu-drawer-slide-leave-active {
  transition: transform 0.24s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.2s ease;
}

.tsu-drawer-slide-enter-from,
.tsu-drawer-slide-leave-to {
  transform: translate(-50%, 100%);
  opacity: 0.6;
}

.tsu-dock-fade-enter-active,
.tsu-dock-fade-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.tsu-dock-fade-enter-from,
.tsu-dock-fade-leave-to {
  transform: translateY(12px);
  opacity: 0;
}

.spin {
  animation: tsu-spin 0.9s linear infinite;
}

@keyframes tsu-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
