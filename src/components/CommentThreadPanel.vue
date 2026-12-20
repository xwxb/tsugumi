<script setup lang="ts">
/**
 * 通用 Bangumi 楼层讨论与楼中楼组件 (`CommentThreadPanel.vue`)
 *
 * 供 P3 四大讨论/日志页 (`TopicView`) 与 P2 角色/人物页 (`MonoView`) 共用：
 * - 支持「全部 / 只看楼主(作者)」过滤、正倒序切换、页内楼层关键词即时检索，以及 `#post_<id>` 提醒锚点直达高亮；
 * - 完整渲染 `楼主` 标识、`(bgm38)` 电视娘表情、`.tsu-text-mask` 点击/悬停防剧透黑幕、`贴贴` 反应胶囊；
 * - 楼中楼超过 5 条时自动折叠中部对话（「前 3 + 展开其余 N 条 + 末 1」），避免百层水楼刷屏；
 * - 支持任意楼层/楼中楼内联回复与底部快捷回帖（内置常用电视娘表情面板）。
 */
import {
  Bold,
  ChevronDown,
  Columns2,
  Code,
  EyeOff,
  Image,
  Italic,
  Link2,
  Loader2,
  MessageSquare,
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
const highlightedFloorId = ref('')
const expandedSubMap = reactive<Record<string, boolean>>({})
const revealedMaskSet = reactive<Record<string, boolean>>({})

// 主回帖与内联楼中楼回复状态
const mainDraft = ref('')
const mainTextareaRef = ref<HTMLTextAreaElement | null>(null)
const mainSubmitting = ref(false)
const showMainStickers = ref(false)
const showMainPreview = ref(true)

const activeSubTarget = ref<{ floorId: string, meta: TopicReplyTargetMeta } | null>(null)
const subDraft = ref('')
const subTextareaRef = ref<HTMLTextAreaElement | null>(null)
const subSubmitting = ref(false)
const showSubStickers = ref(false)

type StickerTabId = 'tv' | 'bgm' | 'vs' | 'tv500'
const stickerTab = ref<StickerTabId>('tv')

const GIF_SMILE_IDS = new Set([11, 23, 500, 501, 505, 515, 516, 517, 518, 519, 521, 522, 523])

function buildSmileRange(start: number, end: number) {
  return Array.from({ length: end - start + 1 }, (_, i) => {
    const num = start + i
    const code = `(bgm${num < 10 ? `0${num}` : num})`
    let path = ''
    if (num <= 23) {
      const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
      path = `/img/smiles/bgm/${String(num).padStart(2, '0')}.${ext}`
    }
    else if (num < 200) {
      path = `/img/smiles/tv/${String(num - 23).padStart(2, '0')}.gif`
    }
    else if (num < 500) {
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
    activeSubTarget.value = null
    subDraft.value = ''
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

function scrollElementToViewportReliably(el: HTMLElement, behavior: ScrollBehavior = 'auto') {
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

onMounted(() => {
  jumpToPostHashIfPresent()
  window.addEventListener('hashchange', jumpToPostHashIfPresent)
})

onUnmounted(() => {
  clearPostJumpTasks()
  if (postHighlightTimer)
    clearTimeout(postHighlightTimer)
  window.removeEventListener('hashchange', jumpToPostHashIfPresent)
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

const mainPreviewHtml = computed(() => renderBbcodePreview(mainDraft.value))

function insertBbcode(openTag: string, closeTag: string, isSub: boolean) {
  const el = isSub ? subTextareaRef.value : mainTextareaRef.value
  const current = isSub ? subDraft.value : mainDraft.value
  if (!el) {
    const nextVal = `${current}${openTag}${closeTag}`
    if (isSub)
      subDraft.value = nextVal
    else
      mainDraft.value = nextVal
    return
  }
  const start = el.selectionStart ?? current.length
  const end = el.selectionEnd ?? current.length
  const selected = current.slice(start, end)
  const inserted = `${openTag}${selected}${closeTag}`
  const nextVal = current.slice(0, start) + inserted + current.slice(end)
  if (isSub)
    subDraft.value = nextVal
  else
    mainDraft.value = nextVal
  nextTick(() => {
    el.focus()
    const cursorPos = selected
      ? start + inserted.length
      : start + openTag.length
    el.setSelectionRange(cursorPos, cursorPos)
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

  if (
    activeSubTarget.value?.floorId === floor.id
    && activeSubTarget.value.meta.authorName === meta.authorName
    && activeSubTarget.value.meta.subReplyId === meta.subReplyId
  ) {
    activeSubTarget.value = null
    return
  }

  activeSubTarget.value = { floorId: floor.id, meta }
  subDraft.value = ''
}

function appendSticker(code: string, isSub: boolean) {
  if (isSub)
    subDraft.value = `${subDraft.value}${code}`
  else
    mainDraft.value = `${mainDraft.value}${code}`
}

async function handleMainSubmit() {
  if (!mainDraft.value.trim() || mainSubmitting.value)
    return
  mainSubmitting.value = true
  try {
    await store.submitPageReply(props.scope, props.pageUrl, props.replyForm, mainDraft.value, null)
    mainDraft.value = ''
    showMainStickers.value = false
  }
  catch (err: any) {
    store.pushToast(`回帖失败：${err?.message || '请稍后重试'}`, 'error')
  }
  finally {
    mainSubmitting.value = false
  }
}

async function handleSubSubmit() {
  if (!activeSubTarget.value || !subDraft.value.trim() || subSubmitting.value)
    return
  subSubmitting.value = true
  try {
    const targetFloorId = activeSubTarget.value.floorId
    await store.submitPageReply(
      props.scope,
      props.pageUrl,
      props.replyForm,
      subDraft.value,
      activeSubTarget.value.meta,
    )
    expandedSubMap[targetFloorId] = true
    subDraft.value = ''
    activeSubTarget.value = null
    showSubStickers.value = false
  }
  catch (err: any) {
    store.pushToast(`回复失败：${err?.message || '请稍后重试'}`, 'error')
  }
  finally {
    subSubmitting.value = false
  }
}
</script>

<template>
  <div ref="panelEl" class="tsu-thread-panel">
    <!-- 1. 楼层筛选、排序与检索工具栏 -->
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
          <button v-if="keyword" type="button" @click="keyword = ''">
            <X :size="12" />
          </button>
        </label>

        <div v-if="floors.length > 1" class="tt-pills">
          <button
            v-for="opt in [
              { id: 'asc', label: '正序' },
              { id: 'desc', label: '最新' },
              { id: 'replies', label: '热议' },
              { id: 'likes', label: '贴贴' },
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

    <!-- 3. 楼层主体列表 -->
    <div v-if="displayedFloors.length === 0" class="thread-empty">
      {{ floors.length === 0 ? '暂无讨论回复，来抢下沙发吧' : '没有匹配当前筛选条件的楼层' }}
    </div>

    <div v-else class="floors-stack">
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
                  class="floor-reply-btn"
                  title="编辑回复"
                  @click="store.openEditModal({ editUrl: fl.editUrl, label: `编辑 ${fl.floor}`, scope, pageUrl })"
                >
                  <Pencil :size="12" />
                </button>
                <button
                  v-if="replyForm.canReply || store.isDevMock"
                  type="button"
                  class="floor-reply-btn"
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

              <!-- 楼中楼树（超过 5 条智能折叠中间层） -->
              <div v-if="fl.subReplies.length > 0" class="sub-replies-tree">
              <template v-for="sr in getSubSlice(fl).head" :key="sr.id">
                <div :id="`tsu-floor-${sr.id}`" class="sub-reply-item" :class="{ 'is-highlighted': highlightedFloorId === sr.id }">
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
              <div v-if="getSubSlice(fl).tail" :id="`tsu-floor-${getSubSlice(fl).tail!.id}`" class="sub-reply-item" :class="{ 'is-highlighted': highlightedFloorId === getSubSlice(fl).tail!.id }">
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

            <!-- 内联楼中楼回复框 -->
            <div v-if="activeSubTarget?.floorId === fl.id" class="inline-sub-composer">
              <div class="isc-head">
                <span>回复 <strong>@{{ activeSubTarget.meta.authorName }}</strong></span>
                <button type="button" @click="activeSubTarget = null">
                  <X :size="13" />
                </button>
              </div>
              <textarea
                ref="subTextareaRef"
                v-model="subDraft"
                name="tsugumi-sub-reply"
                rows="3"
                placeholder="回复..."
                @keydown.meta.enter.prevent="handleSubSubmit"
                @keydown.ctrl.enter.prevent="handleSubSubmit"
              />
              <div class="composer-foot">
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
                      @click="insertBbcode(tool.open, tool.close, true)"
                    >
                      <component :is="tool.icon" :size="14" :stroke-width="2" />
                    </button>
                  </template>
                  <span class="bb-sep" />
                  <div class="sticker-wrap">
                    <button
                      type="button"
                      class="bb-btn"
                      :class="{ 'is-active': showSubStickers }"
                      title="表情"
                      aria-label="表情"
                      @click="showSubStickers = !showSubStickers"
                    >
                      <Smile :size="15" :stroke-width="2" />
                    </button>
                    <div v-if="showSubStickers" class="sticker-tray is-multi">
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
                          @click="appendSticker(st.code, true)"
                        >
                          <img :src="smileAssetUrl(st.path)" :alt="st.code" loading="lazy">
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  class="send-btn tsu-pressable"
                  :disabled="!subDraft.trim() || subSubmitting"
                  @click="handleSubSubmit"
                >
                  <Loader2 v-if="subSubmitting" :size="13" class="spin" />
                  <Send v-else :size="13" />
                  <span>回复</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 4. 底部主回帖工作台（Discourse 双栏：左输入 + 右实时预览 + 底部一体化无背景控件栏） -->
    <div
      v-if="replyForm.canReply || store.isDevMock"
      id="tsu-main-reply-box"
      class="main-composer-card"
    >
      <div class="composer-split" :class="{ 'has-preview': showMainPreview }">
        <textarea
          ref="mainTextareaRef"
          v-model="mainDraft"
          name="tsugumi-main-reply"
          rows="4"
          placeholder="写点什么..."
          @keydown.meta.enter.prevent="handleMainSubmit"
          @keydown.ctrl.enter.prevent="handleMainSubmit"
        />

        <div v-if="showMainPreview" class="composer-preview">
          <div
            v-if="mainPreviewHtml"
            class="rich-body preview-body"
            @click="(e) => onRichBodyClick(e, '__preview__')"
            v-html="mainPreviewHtml"
          />
          <span v-else class="preview-placeholder">预览</span>
        </div>
      </div>

      <div class="composer-foot">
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
              @click="insertBbcode(tool.open, tool.close, false)"
            >
              <component :is="tool.icon" :size="14" :stroke-width="2" />
            </button>
          </template>
          <span class="bb-sep" />
          <div class="sticker-wrap">
            <button
              type="button"
              class="bb-btn"
              :class="{ 'is-active': showMainStickers }"
              title="表情"
              aria-label="表情"
              @click="showMainStickers = !showMainStickers"
            >
              <Smile :size="15" :stroke-width="2" />
            </button>

            <div v-if="showMainStickers" class="sticker-tray is-multi">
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
                  @click="appendSticker(st.code, false)"
                >
                  <img :src="smileAssetUrl(st.path)" :alt="st.code" loading="lazy">
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="composer-foot-right">
          <button
            type="button"
            class="bb-btn"
            :class="{ 'is-active': showMainPreview }"
            :title="showMainPreview ? '隐藏预览' : '显示预览'"
            aria-label="切换预览"
            @click="showMainPreview = !showMainPreview"
          >
            <Columns2 :size="14" :stroke-width="2" />
          </button>

          <button
            type="button"
            class="send-btn primary tsu-pressable"
            :disabled="!mainDraft.trim() || mainSubmitting"
            @click="handleMainSubmit"
          >
            <Loader2 v-if="mainSubmitting" :size="14" class="spin" />
            <Send v-else :size="14" />
            <span>加上去</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tsu-thread-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 1. 工具栏 */
.thread-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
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
  gap: 4px;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
}

.tt-pill {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 640;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tt-pill.is-active {
  background: var(--tsu-primary);
  color: #fff;
}

.tt-search {
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--tsu-text-3);
}

.tt-search input {
  width: 150px;
  border: none;
  background: transparent;
  outline: none;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.tt-sort-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  font-weight: 620;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

/* 3. 楼层卡片 */
.thread-empty {
  padding: 36px 20px;
  text-align: center;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 13px;
  color: var(--tsu-text-3);
}

.floors-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.floor-card {
  padding: 15px 18px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.floor-card.is-highlighted {
  animation: tsu-floor-anchor-wash 2.6s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

@keyframes tsu-floor-anchor-wash {
  0% {
    background: color-mix(in srgb, var(--tsu-primary) 13%, var(--tsu-surface));
    border-color: color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  }
  35% {
    background: color-mix(in srgb, var(--tsu-primary) 10%, var(--tsu-surface));
    border-color: color-mix(in srgb, var(--tsu-primary) 34%, var(--tsu-border));
  }
  100% {
    background: var(--tsu-surface);
    border-color: var(--tsu-border);
  }
}

.floor-main {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.floor-avatar-link {
  flex-shrink: 0;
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
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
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

.author-name:hover,
.sub-author:hover {
  color: var(--tsu-primary-ink);
}

.op-badge {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 720;
}

.op-badge.mini {
  padding: 0 5px;
  font-size: 10px;
}

.author-sign {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  max-width: 280px;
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
  font-weight: 680;
}

.floor-reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
}

.floor-reply-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 富文本排版（表情、引用、黑幕、配图） */
.rich-body {
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.rich-body.is-sub {
  font-size: 13px;
  line-height: 1.58;
}

.rich-body :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.rich-body :deep(.tsu-bgm-smile) {
  display: inline-block;
  vertical-align: text-bottom;
  max-height: 28px;
  margin: 0 2px;
}

.rich-body :deep(.tsu-rich-img) {
  display: block;
  max-width: min(100%, 540px);
  max-height: 420px;
  height: auto;
  margin: 8px 0;
  border-radius: var(--radius-md);
  border: 1px solid var(--tsu-border);
}

.rich-body :deep(.quote),
.rich-body :deep(blockquote) {
  margin: 6px 0;
  padding: 7px 12px;
  border-left: 3px solid var(--tsu-primary);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.rich-body :deep(.tsu-text-mask) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.rich-body :deep(.tsu-text-mask:hover),
.rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

/* 楼中楼缩进树 */
.sub-replies-tree {
  margin-top: 4px;
  padding: 10px 12px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  border-left: 2.5px solid color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sub-reply-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  border-radius: var(--radius-md);
  transition: background-color 0.25s ease, box-shadow 0.25s ease;
}

.sub-reply-item.is-highlighted {
  border-radius: 6px;
  animation: tsu-sub-anchor-wash 2.6s var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

@keyframes tsu-sub-anchor-wash {
  0% {
    background: color-mix(in srgb, var(--tsu-primary) 16%, transparent);
  }
  35% {
    background: color-mix(in srgb, var(--tsu-primary) 12%, transparent);
  }
  100% {
    background: transparent;
  }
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
  padding: 5px 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface);
  border: 1px dashed var(--tsu-border);
  font-size: 12px;
  font-weight: 650;
  color: var(--tsu-primary-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

/* 内联与主回复编辑器 */
.inline-sub-composer,
.main-composer-card {
  padding: 12px 14px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.inline-sub-composer {
  margin-top: 6px;
  background: var(--tsu-surface-subtle);
}

.isc-head,
.mc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
}

.mc-head small {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.inline-sub-composer textarea,
.main-composer-card textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: var(--radius-md);
  background: var(--tsu-bg);
  border: 1px solid var(--tsu-border);
  font-size: 13px;
  line-height: 1.55;
  color: var(--tsu-text-1);
  resize: vertical;
  outline: none;
}

.inline-sub-composer textarea:focus,
.main-composer-card textarea:focus {
  border-color: var(--tsu-primary);
}

.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sticker-wrap {
  position: relative;
}

.sticker-toggle.is-icon {
  width: 30px;
  padding: 0;
  justify-content: center;
}

.sticker-toggle {
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.sticker-tray {
  position: absolute;
  bottom: 36px;
  left: 0;
  z-index: 20;
  padding: 8px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: grid;
  grid-template-columns: repeat(6, 30px);
  gap: 4px;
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

.send-btn {
  height: 32px;
  padding: 0 15px;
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

.spin {
  animation: tsu-spin 0.9s linear infinite;
}

@keyframes tsu-spin {
  to {
    transform: rotate(360deg);
  }
}

.composer-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

.composer-split.has-preview {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

@media (max-width: 720px) {
  .composer-split.has-preview {
    grid-template-columns: 1fr;
  }
}

.composer-preview {
  min-height: 102px;
  max-height: 240px;
  overflow-y: auto;
  padding: 9px 11px;
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--tsu-surface-subtle) 55%, transparent);
  border: 1px dashed var(--tsu-border);
}

.preview-placeholder {
  font-size: 12px;
  color: var(--tsu-text-3);
  opacity: 0.65;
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
  max-height: 160px;
  border-radius: var(--radius-sm);
}

.composer-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
}

.composer-foot-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.bb-sep {
  width: 1px;
  height: 14px;
  margin: 0 5px;
  background: var(--tsu-border);
}

.bb-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--tsu-text-3);
  display: inline-grid;
  place-items: center;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.bb-btn:hover,
.bb-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.sticker-tray.is-multi {
  width: 316px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-lg);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
}

.sticker-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--tsu-border);
  padding-bottom: 6px;
}

.st-tab {
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  font-weight: 640;
  color: var(--tsu-text-2);
}

.st-tab.is-active {
  background: var(--tsu-primary);
  color: #fff;
}

.sticker-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 4px;
  max-height: 196px;
  overflow-y: auto;
}
</style>
