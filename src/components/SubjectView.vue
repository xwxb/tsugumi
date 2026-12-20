<script setup lang="ts">
/**
 * Tsugumi 条目沉浸画册工作台 (`SubjectView.vue`)
 *
 * 空间与信息密度设计：
 * 1. 左翼常驻锚点轨（Sticky Rail）：立式精装封面 + 私人追番/收藏控制台 + 全站五态收藏热度光谱 + 核心规格与原站子页直达；
 * 2. 右侧报头与双翼英雄区：大标题报头之下，左翼融合「故事简介 + 高频公共标签直出」，右翼呈现「全站/好友口碑直方图 + 灵魂主创席」；
 * 3. 全宽章节进度矩阵：支持分类切换、可视化进度条、单集检视与「看到这集」快捷打卡；
 * 4. 非对称双轨深潜区：左轨承载「角色声优 · 关联谱系 · 制作班底透视」，右轨直出「吐槽精选 · 长评与讨论 · 番友动态与推荐目录」；
 * 5. 适当折叠与防剧透：首屏直出核心信息告别单调手风琴条，仅对超长简介、次要配角、海量原画名单做渐进展开，同时完整兼容设置面板的展开/折叠/隐藏与静默模式。
 */
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  Pin,
  Play,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onUnmounted, reactive, ref, watch } from 'vue'
import { type SubjectSectionId, useTsugumiStore } from '~/stores/tsugumiStore'
import type { CollectionState, EpisodeItem, InterestType, ScoreBucket } from '~/types/bangumi'
import { getActionVerb } from '~/utils/url'

const store = useTsugumiStore()

const sub = computed(() => store.activeSubject)
const verb = computed(() => getActionVerb(sub.value?.category || 'anime'))

const interestLabels = computed<Record<InterestType, string>>(() => ({
  '': `+ 加入收藏`,
  '1': `想${verb.value}`,
  '3': `在${verb.value}`,
  '2': `${verb.value}过`,
  '4': '搁置',
  '5': '抛弃',
}))

const interestChoices = computed<Array<{ val: Exclude<InterestType, ''>, label: string }>>(() => [
  { val: '1', label: `想${verb.value}` },
  { val: '3', label: `在${verb.value}` },
  { val: '2', label: `${verb.value}过` },
  { val: '4', label: '搁置' },
  { val: '5', label: '抛弃' },
])

// 当页局部展开/收起覆盖与渐进展开开关
const localOpenMap = reactive<Partial<Record<SubjectSectionId, boolean>>>({})
const scoreRevealed = ref(false)
const summaryFull = ref(false)
const showAllTags = ref(false)
const showAllCharacters = ref(false)
const showAllRelations = ref(false)
const showAllStaffPeople = ref(false)
const loadingAllEps = ref(false)
const loadingMoreComments = ref(false)
const hoveredBucket = ref<ScoreBucket | null>(null)

// 章节分类与单集检视器
const activeEpCat = ref('本篇')
const selectedEp = ref<EpisodeItem | null>(null)
const confirmWatchedTill = ref(false)

// 制作人员透视状态
const hoveredDeptIdx = ref(0)
const pinnedDeptIdx = ref<number | null>(null)
const staffQuery = ref('')
const showRawSpecs = ref(false)

// 收藏评价编辑面板
const collectEditorOpen = ref(false)
const draftCollection = reactive<CollectionState>({
  interest: '3',
  rating: 0,
  tags: '',
  comment: '',
  privacy: false,
})

// 长评与讨论切换
const communityTab = ref<'reviews' | 'board'>('reviews')
const commentsSectionRef = ref<HTMLElement | null>(null)
const communityColumnRef = ref<HTMLElement | null>(null)
const commentsAnchorPulse = ref(false)
let anchorTimerA: ReturnType<typeof setTimeout> | null = null
let anchorTimerB: ReturnType<typeof setTimeout> | null = null

function clearAnchorTimers() {
  if (anchorTimerA) {
    clearTimeout(anchorTimerA)
    anchorTimerA = null
  }
  if (anchorTimerB) {
    clearTimeout(anchorTimerB)
    anchorTimerB = null
  }
}

onUnmounted(() => clearAnchorTimers())

const epCategories = computed(() => {
  const list = sub.value?.episodes || []
  const seen = new Set<string>()
  for (const e of list) seen.add(e.cat)
  return Array.from(seen)
})

watch(
  () => sub.value?.id,
  () => {
    for (const k of Object.keys(localOpenMap) as SubjectSectionId[]) {
      delete localOpenMap[k]
    }
    scoreRevealed.value = false
    summaryFull.value = false
    showAllTags.value = false
    showAllCharacters.value = false
    showAllRelations.value = false
    showAllStaffPeople.value = false
    selectedEp.value = null
    confirmWatchedTill.value = false
    hoveredBucket.value = null
    hoveredDeptIdx.value = 0
    pinnedDeptIdx.value = null
    staffQuery.value = ''
    showRawSpecs.value = false
    collectEditorOpen.value = false

    const cats = epCategories.value
    activeEpCat.value = cats.includes('本篇') ? '本篇' : (cats[0] || '本篇')
    if (sub.value && sub.value.reviews.length === 0 && sub.value.boardTopics.length > 0) {
      communityTab.value = 'board'
    }
    else {
      communityTab.value = 'reviews'
    }
  },
  { immediate: true },
)

function isSectionVisible(id: SubjectSectionId): boolean {
  if (localOpenMap[id] === true)
    return true
  if (store.settings.subjectSections[id] === 'hidden')
    return false
  if (store.settings.zenMute && (id === 'comments' || id === 'tags'))
    return false
  return true
}

function scrollToCommentsAnchor() {
  if (!sub.value || store.pendingSubjectAnchor !== 'comments')
    return
  localOpenMap.comments = true
  localOpenMap.reviews = true
  store.pendingSubjectAnchor = ''
  commentsAnchorPulse.value = true
  clearAnchorTimers()

  const performScroll = () => {
    const target = commentsSectionRef.value || communityColumnRef.value
    if (!target)
      return
    const rect = target.getBoundingClientRect()
    const targetTop = Math.max(0, window.scrollY + rect.top - 78)
    window.scrollTo({ top: targetTop, behavior: 'smooth' })
  }

  nextTick(() => {
    performScroll()
    // 兼容跨视图 <Transition mode="out-in"> 动画落位后再校准一次
    anchorTimerA = setTimeout(performScroll, 280)
    anchorTimerB = setTimeout(() => {
      commentsAnchorPulse.value = false
    }, 1800)
  })
}

watch(
  [() => sub.value?.id, () => store.pendingSubjectAnchor],
  ([id, anchor]) => {
    if (id && anchor === 'comments') {
      scrollToCommentsAnchor()
    }
  },
  { immediate: true, flush: 'post' },
)

function isSectionOpen(id: SubjectSectionId): boolean {
  if (typeof localOpenMap[id] === 'boolean')
    return localOpenMap[id]!
  return store.settings.subjectSections[id] === 'open'
}

function toggleSection(id: SubjectSectionId) {
  localOpenMap[id] = !isSectionOpen(id)
}

// 评分与英雄区布局计算
const showScoreCard = computed(() => {
  if (!sub.value || sub.value.rating.totalVotes === 0)
    return false
  if (store.settings.zenMute || store.settings.scoreMode === 'hidden')
    return false
  return true
})

const isScoreMasked = computed(() => {
  return store.settings.scoreMode === 'masked' && !scoreRevealed.value
})

const hasSynopsisPane = computed(() => {
  if (!sub.value)
    return false
  const hasSummary = Boolean(sub.value.summary) && isSectionVisible('summary')
  const hasTags = sub.value.tags.length > 0 && isSectionVisible('tags')
  return hasSummary || hasTags
})

const hasRightHeroPane = computed(() => {
  if (!sub.value)
    return false
  return showScoreCard.value || sub.value.structuredInfobox.coreCreators.length > 0
})

// 全站五态收藏热度光谱计算
const collectionPulse = computed(() => {
  const st = sub.value?.collectionStats
  if (!st)
    return null
  const total = st.doing + st.collect + st.wish + st.onHold + st.dropped
  if (total <= 0)
    return null
  const sid = sub.value!.id
  const items = [
    { key: 'doing', label: `在${verb.value}`, count: st.doing, href: `/subject/${sid}/doings`, tone: 'doing' },
    { key: 'collect', label: `${verb.value}过`, count: st.collect, href: `/subject/${sid}/collections`, tone: 'collect' },
    { key: 'wish', label: `想${verb.value}`, count: st.wish, href: `/subject/${sid}/wishes`, tone: 'wish' },
    { key: 'onHold', label: '搁置', count: st.onHold, href: `/subject/${sid}/on_hold`, tone: 'hold' },
    { key: 'dropped', label: '抛弃', count: st.dropped, href: `/subject/${sid}/dropped`, tone: 'drop' },
  ]
  return {
    total,
    items: items.map(it => ({
      ...it,
      pct: Math.max(it.count > 0 ? 2.5 : 0, Math.round((it.count / total) * 1000) / 10),
    })),
  }
})

function formatCompactCount(n: number): string {
  if (n >= 10000)
    return `${(n / 10000).toFixed(1)}w`
  return n.toLocaleString()
}

// 左轨精炼规格速览（最多取 4 项非别名的关键播出/发行信息）
const quickRailSpecs = computed(() => {
  const specs = sub.value?.structuredInfobox.metaSpecs || []
  const priority = ['放送开始', '发售日', '发行日期', '上映年度', '开始', '话数', '集数', '卷数', '页数', '放送星期', '播放电视台', '平台']
  const picked: Array<{ label: string, value: string }> = []
  for (const key of priority) {
    const hit = specs.find(s => s.label === key && s.value)
    if (hit && !picked.some(p => p.label === hit.label)) {
      picked.push({ label: hit.label, value: hit.value })
    }
    if (picked.length >= 4)
      break
  }
  return picked
})

// 渐进折叠切片：标签、角色、关联作品
const visibleTags = computed(() => {
  const list = sub.value?.tags || []
  return showAllTags.value ? list : list.slice(0, 12)
})

const visibleCharacters = computed(() => {
  const list = sub.value?.characters || []
  return showAllCharacters.value ? list : list.slice(0, 6)
})

const visibleRelations = computed(() => {
  const list = sub.value?.relations || []
  return showAllRelations.value ? list : list.slice(0, 6)
})

// 章节计算
const filteredEpisodes = computed(() => {
  return (sub.value?.episodes || []).filter(e => e.cat === activeEpCat.value)
})

const mainEpisodes = computed(() => {
  const list = sub.value?.episodes || []
  const main = list.filter(e => e.cat === '本篇')
  return main.length > 0 ? main : list
})

const watchedMainCount = computed(() => {
  return mainEpisodes.value.filter(e => e.status === 'watched').length
})

const progressPercent = computed(() => {
  const total = mainEpisodes.value.length
  if (!total)
    return 0
  return Math.min(100, Math.round((watchedMainCount.value / total) * 100))
})

const isCollected = computed(() => Boolean(sub.value?.collection?.interest))

const nextAirEpisode = computed<EpisodeItem | null>(() => {
  if (sub.value?.collection?.interest !== '3')
    return null
  return mainEpisodes.value.find(e => e.status === 'air' || e.status === 'queue') || null
})

async function markNextFromHero() {
  if (!sub.value || !nextAirEpisode.value)
    return
  await store.markSingleEpisode(sub.value.id, nextAirEpisode.value, 'watched')
}

let epLeaveTimer: ReturnType<typeof setTimeout> | null = null

function onEpEnter(ep: EpisodeItem) {
  if (epLeaveTimer) {
    clearTimeout(epLeaveTimer)
    epLeaveTimer = null
  }
  if (selectedEp.value?.id !== ep.id) {
    selectedEp.value = ep
    confirmWatchedTill.value = false
  }
}

function onEpLeave(epId: string) {
  if (epLeaveTimer)
    clearTimeout(epLeaveTimer)
  epLeaveTimer = setTimeout(() => {
    if (selectedEp.value?.id === epId) {
      selectedEp.value = null
      confirmWatchedTill.value = false
    }
  }, 160)
}

async function handleEpAction(target: 'watched' | 'queue' | 'drop' | 'remove') {
  if (!sub.value || !selectedEp.value)
    return
  await store.markSingleEpisode(sub.value.id, selectedEp.value, target)
  selectedEp.value = null
}

async function handleWatchedTill() {
  if (!sub.value || !selectedEp.value)
    return
  if (!confirmWatchedTill.value) {
    confirmWatchedTill.value = true
    return
  }
  await store.markWatchedTill(sub.value.id, selectedEp.value)
  confirmWatchedTill.value = false
  selectedEp.value = null
}

async function triggerLoadAllEps() {
  if (!sub.value || loadingAllEps.value)
    return
  loadingAllEps.value = true
  try {
    await store.loadAllSubjectEpisodes(sub.value.id)
  }
  finally {
    loadingAllEps.value = false
  }
}

async function triggerLoadMoreComments() {
  if (!sub.value || loadingMoreComments.value)
    return
  loadingMoreComments.value = true
  try {
    await store.loadMoreSubjectComments(sub.value.id)
  }
  finally {
    loadingMoreComments.value = false
  }
}

// 收藏编辑器（居中模态框 + 一键快捷收藏）
const hoverRating = ref(0)
const savingCollection = ref(false)
const quickCollecting = ref<string>('')
const confirmUncollect = ref(false)

const RATING_LABELS: Record<number, string> = {
  1: '不忍直视',
  2: '很差',
  3: '差',
  4: '较差',
  5: '不过不失',
  6: '还行',
  7: '推荐',
  8: '力荐',
  9: '神作',
  10: '超神作',
}

const activeDisplayRating = computed(() => hoverRating.value || draftCollection.rating || 0)

const quickInterestChoices = computed<Array<{ val: Exclude<InterestType, ''>, label: string }>>(() => [
  { val: '1', label: `想${verb.value}` },
  { val: '3', label: `在${verb.value}` },
  { val: '2', label: `${verb.value}过` },
])

const suggestedTags = computed(() => {
  return (sub.value?.tags || []).slice(0, 8).map(t => t.name)
})

function splitTags(raw: string): string[] {
  return raw.trim().split(/\s+/).filter(Boolean)
}

function isTagSelected(tagName: string): boolean {
  return splitTags(draftCollection.tags).includes(tagName)
}

function toggleTagInDraft(tagName: string) {
  const list = splitTags(draftCollection.tags)
  const idx = list.indexOf(tagName)
  if (idx >= 0)
    list.splice(idx, 1)
  else
    list.push(tagName)
  draftCollection.tags = list.join(' ')
}

function openCollectionEditor(presetInterest?: Exclude<InterestType, ''>) {
  if (!sub.value)
    return
  const cur = sub.value.collection
  draftCollection.interest = presetInterest || cur.interest || '3'
  draftCollection.rating = cur.rating || 0
  draftCollection.tags = cur.tags || ''
  draftCollection.comment = cur.comment || ''
  draftCollection.privacy = cur.privacy || false
  hoverRating.value = 0
  confirmUncollect.value = false
  collectEditorOpen.value = true
}

function closeCollectionEditor() {
  collectEditorOpen.value = false
  confirmUncollect.value = false
  hoverRating.value = 0
}

async function quickCollect(interest: Exclude<InterestType, ''>) {
  if (!sub.value || quickCollecting.value)
    return
  quickCollecting.value = interest
  try {
    const cur = sub.value.collection
    await store.saveCollection(sub.value.id, {
      interest,
      rating: cur.rating || 0,
      tags: cur.tags || '',
      comment: cur.comment || '',
      privacy: cur.privacy || false,
    })
  }
  finally {
    quickCollecting.value = ''
  }
}

async function submitCollection() {
  if (!sub.value || savingCollection.value)
    return
  savingCollection.value = true
  try {
    await store.saveCollection(sub.value.id, { ...draftCollection })
    closeCollectionEditor()
  }
  finally {
    savingCollection.value = false
  }
}

async function handleUncollect() {
  if (!sub.value || savingCollection.value)
    return
  if (!confirmUncollect.value) {
    confirmUncollect.value = true
    return
  }
  savingCollection.value = true
  try {
    await store.uncollectSubject(sub.value.id)
    closeCollectionEditor()
  }
  finally {
    savingCollection.value = false
  }
}

// 制作人员过滤与渐进预览
const filteredDepartments = computed(() => {
  const depts = sub.value?.structuredInfobox.departments || []
  const q = staffQuery.value.trim().toLowerCase()
  if (!q)
    return depts
  return depts.filter(d =>
    d.role.toLowerCase().includes(q)
    || d.people.some(p => p.name.toLowerCase().includes(q) || p.note.toLowerCase().includes(q)),
  )
})

const activeDeptIndex = computed(() => {
  const max = Math.max(0, filteredDepartments.value.length - 1)
  if (pinnedDeptIdx.value != null && pinnedDeptIdx.value <= max)
    return pinnedDeptIdx.value
  return Math.min(hoveredDeptIdx.value, max)
})

const activeDepartment = computed(() => {
  return filteredDepartments.value[activeDeptIndex.value] || null
})

const visibleDeptPeople = computed(() => {
  const people = activeDepartment.value?.people || []
  if (showAllStaffPeople.value || staffQuery.value.trim() || pinnedDeptIdx.value != null)
    return people
  return people.slice(0, 14)
})

function onDeptHover(idx: number) {
  if (pinnedDeptIdx.value == null) {
    hoveredDeptIdx.value = idx
  }
}

function onDeptClick(idx: number) {
  if (pinnedDeptIdx.value === idx) {
    pinnedDeptIdx.value = null
  }
  else {
    pinnedDeptIdx.value = idx
    hoveredDeptIdx.value = idx
  }
}

function isPersonMatched(name: string): boolean {
  const q = staffQuery.value.trim().toLowerCase()
  return Boolean(q && name.toLowerCase().includes(q))
}

// 右轨社区列可见性（若社区卡片均为空或被隐藏，双轨自动退化为全宽单轨）
const hasSocialEcho = computed(() => {
  if (!sub.value || store.settings.zenMute)
    return false
  return sub.value.whoWatches.length > 0 || sub.value.recommendedIndices.length > 0
})

const hasCommunityColumn = computed(() => {
  if (!sub.value)
    return false
  const hasCmt = sub.value.comments.length > 0 && isSectionVisible('comments')
  const hasRev = (sub.value.reviews.length > 0 || sub.value.boardTopics.length > 0) && isSectionVisible('reviews')
  return hasCmt || hasRev || hasSocialEcho.value
})

const categoryBadgeLabel = computed(() => {
  const map: Record<string, string> = {
    anime: '动画',
    book: '书籍',
    music: '音乐',
    game: '游戏',
    real: '三次元',
  }
  return map[sub.value?.category || 'anime'] || '条目'
})
</script>

<template>
  <section v-if="sub" class="tsu-subject">
    <!-- 顶部沉浸式封面微光氛围层 -->
    <div class="ambient-aura" aria-hidden="true">
      <div
        v-if="sub.cover"
        class="ambient-cover-blur"
        :style="{ backgroundImage: `url(${sub.cover})` }"
      />
    </div>

    <div class="subject-canvas">
      <!-- ==================== 左翼常驻锚点轨（封面 · 私人印记 · 收藏光谱 · 档案速览） ==================== -->
      <aside class="poster-rail">
        <div class="poster-frame">
          <img v-if="sub.cover" :src="sub.cover" :alt="sub.titleCn || sub.titleJp">
          <div v-else class="cover-fallback" />

          <div class="poster-badges">
            <span class="media-badge">{{ sub.typeTag || categoryBadgeLabel }}</span>
            <span
              v-if="showScoreCard && !isScoreMasked && sub.rating.rank"
              class="rank-badge tsu-tabular"
            >
              Rank #{{ sub.rating.rank }}
            </span>
          </div>
        </div>

        <!-- 私人印记与追番操作台 -->
        <div class="rail-card my-console-card">
          <!-- 未收藏态：主收藏按钮 + 三态一键直达 -->
          <template v-if="!isCollected">
            <button
              type="button"
              class="collect-primary-cta tsu-pressable"
              @click="openCollectionEditor()"
            >
              <Bookmark :size="14" />
              <span>收藏这部作品</span>
            </button>

            <div class="quick-collect-strip">
              <button
                v-for="ch in quickInterestChoices"
                :key="ch.val"
                type="button"
                class="qc-btn tsu-pressable"
                :disabled="Boolean(quickCollecting)"
                @click="quickCollect(ch.val)"
              >
                <Loader2 v-if="quickCollecting === ch.val" :size="12" class="spin" />
                <span v-else>{{ ch.label }}</span>
              </button>
            </div>
          </template>

          <!-- 已收藏态：一体化状态与评分卡（不再重复堆放想看+打分） -->
          <template v-else>
            <button
              type="button"
              class="collected-summary-btn tsu-pressable"
              title="点击编辑收藏状态、评分与短评"
              @click="openCollectionEditor()"
            >
              <div class="csb-left">
                <span class="csb-status-dot" />
                <strong>{{ interestLabels[sub.collection.interest] }}</strong>
                <Lock v-if="sub.collection.privacy" :size="11" class="csb-lock" title="仅自己可见" />
              </div>
              <div class="csb-right tsu-tabular">
                <span v-if="sub.collection.rating > 0" class="csb-score">
                  <Star :size="12" fill="currentColor" />
                  {{ sub.collection.rating }}
                </span>
                <span v-else class="csb-rate-hint">打分</span>
                <Pencil :size="12" class="csb-edit-ico" />
              </div>
            </button>

            <button
              v-if="nextAirEpisode"
              type="button"
              class="next-ep-cta tsu-pressable"
              :title="`标记 EP.${nextAirEpisode.code} ${nextAirEpisode.titleCn || nextAirEpisode.titleJp} 已${verb}`"
              @click="markNextFromHero"
            >
              <div class="cta-main tsu-tabular">
                <Play :size="13" fill="currentColor" />
                <span>{{ verb }}完 EP.{{ nextAirEpisode.code }}</span>
              </div>
              <small v-if="nextAirEpisode.titleCn || nextAirEpisode.titleJp" class="cta-ep-name">
                {{ nextAirEpisode.titleCn || nextAirEpisode.titleJp }}
              </small>
            </button>
          </template>

          <!-- 我的手帐便签 -->
          <div
            v-if="sub.collection.comment || sub.collection.tags"
            class="personal-note"
            title="点击修改我的私人短评"
            @click="openCollectionEditor()"
          >
            <p v-if="sub.collection.comment">
              {{ sub.collection.comment }}
            </p>
            <div v-if="sub.collection.tags" class="my-tags">
              # {{ sub.collection.tags }}
            </div>
          </div>

          <!-- 辅助工具行：钉入桌面 + 防剧透 -->
          <div class="console-util-row">
            <button
              type="button"
              class="console-util-btn tsu-pressable"
              :class="{ 'is-active': store.isSubjectPinned(sub.id) }"
              :title="store.isSubjectPinned(sub.id) ? '已钉入桌面条目速达夹（点击移出）' : '钉入桌面条目速达夹'"
              @click="store.togglePinSubject({ id: sub.id, title: sub.titleCn || sub.titleJp, cover: sub.cover, subtitle: sub.titleJp }, undefined, true)"
            >
              <Pin :size="13" />
              <span>{{ store.isSubjectPinned(sub.id) ? '已钉入' : '钉入桌面' }}</span>
            </button>

            <button
              type="button"
              class="console-util-btn tsu-pressable"
              :class="{ 'is-active': store.settings.zenMute }"
              :title="store.settings.zenMute ? '已开启无剧透静默（点击恢复）' : '一键隐藏评分与吐槽'"
              @click="store.settings.zenMute = !store.settings.zenMute"
            >
              <EyeOff v-if="store.settings.zenMute" :size="13" />
              <Eye v-else :size="13" />
              <span>{{ store.settings.zenMute ? '静默中' : '防剧透' }}</span>
            </button>
          </div>
        </div>

        <!-- 大家的收藏（五态分布） -->
        <div v-if="collectionPulse" class="rail-card pulse-card">
          <div class="rail-card-head">
            <span class="rc-title">
              <Users :size="13" />
              大家的收藏
            </span>
            <small class="tsu-tabular">{{ formatCompactCount(collectionPulse.total) }} 人</small>
          </div>

          <div class="pulse-spectrum" aria-label="收藏状态分布">
            <i
              v-for="seg in collectionPulse.items"
              :key="seg.key"
              :class="`tone-${seg.tone}`"
              :style="{ width: `${seg.pct}%` }"
              :title="`${seg.label}：${seg.count.toLocaleString()} 人 (${seg.pct}%)`"
            />
          </div>

          <div class="pulse-grid tsu-tabular">
            <a
              v-for="seg in collectionPulse.items"
              :key="seg.key"
              :href="seg.href"
              class="pulse-cell"
            >
              <span class="pulse-dot" :class="`tone-${seg.tone}`" />
              <span class="pulse-lbl">{{ seg.label }}</span>
              <strong>{{ formatCompactCount(seg.count) }}</strong>
            </a>
          </div>
        </div>

        <!-- 核心规格速览 -->
        <div v-if="quickRailSpecs.length > 0" class="rail-card specs-portal-card">
          <div class="quick-specs">
            <div v-for="sp in quickRailSpecs" :key="sp.label" class="qs-row">
              <span>{{ sp.label }}</span>
              <strong>{{ sp.value }}</strong>
            </div>
          </div>
        </div>
      </aside>

      <!-- ==================== 右侧主画布：报头 + 英雄双翼 + 章节台 + 双轨深潜 ==================== -->
      <div class="subject-stage">
        <!-- 1. 作品大标题报头 + 原站深度子栏目直达 -->
        <header class="subject-masthead">
          <div class="masthead-titles">
            <div class="masthead-eyebrow">
              <span class="cat-pill">{{ categoryBadgeLabel }}</span>
              <span v-if="sub.structuredInfobox.metaLine" class="meta-line">
                {{ sub.structuredInfobox.metaLine }}
              </span>
            </div>
            <h1 class="subject-h1">
              {{ sub.titleCn || sub.titleJp }}
            </h1>
            <p v-if="sub.titleJp && sub.titleJp !== sub.titleCn" class="subject-jp">
              {{ sub.titleJp }}
            </p>
          </div>

          <nav v-if="sub.subNavLinks.length > 0" class="masthead-subnav" aria-label="原站子栏目直达">
            <a
              v-for="lnk in sub.subNavLinks"
              :key="lnk.href"
              :href="lnk.href"
              class="subnav-a"
            >
              {{ lnk.label }}
            </a>
          </nav>
        </header>

        <!-- 2. 双翼英雄导览层：左「故事简介 + 公共标签」 | 右「口碑仪表盘 + 灵魂主创」 -->
        <div
          v-if="hasSynopsisPane || hasRightHeroPane"
          class="hero-bento"
          :class="{ 'is-single': !hasSynopsisPane || !hasRightHeroPane }"
        >
          <!-- 左翼：故事简介与高频标签直出 -->
          <article v-if="hasSynopsisPane" class="surface-card synopsis-tags-card">
            <template v-if="sub.summary && isSectionVisible('summary')">
              <div class="card-bar" @click="toggleSection('summary')">
                <span class="card-title">
                  <BookOpen :size="14" />
                  故事简介
                </span>
                <div class="card-bar-right">
                  <span v-if="!isSectionOpen('summary')" class="bar-hint">
                    {{ sub.summary.slice(0, 28) }}…
                  </span>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('summary') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('summary')" class="synopsis-wrap">
                <p
                  class="synopsis-text"
                  :class="{ 'is-clamped': sub.summary.length > 190 }"
                >
                  {{ sub.summary }}
                </p>
                <button
                  v-if="sub.summary.length > 190"
                  type="button"
                  class="fold-toggle-btn"
                  @click="summaryFull = !summaryFull"
                >
                  <span>{{ summaryFull ? '收起' : '完整简介' }}</span>
                  <ChevronDown :size="13" :class="{ rotated: summaryFull }" />
                </button>

                <Transition name="drawer-pop">
                  <div v-if="summaryFull" class="synopsis-popover">
                    <div class="sp-head">
                      <span>完整简介</span>
                      <button type="button" class="sp-close" @click="summaryFull = false">
                        <X :size="14" />
                      </button>
                    </div>
                    <p class="sp-body">
                      {{ sub.summary }}
                    </p>
                  </div>
                </Transition>
              </div>
            </template>

            <!-- 标签区：紧贴简介下方直出常用标签，超过 12 个按需展开 -->
            <div
              v-if="sub.tags.length > 0 && isSectionVisible('tags')"
              class="hero-tags-zone"
              :class="{ 'with-divider': Boolean(sub.summary) && isSectionVisible('summary') }"
            >
              <div v-if="!isSectionOpen('tags')" class="tags-collapsed-bar" @click="toggleSection('tags')">
                <span class="tags-kicker">
                  标签（{{ sub.tags.length }}）
                </span>
                <span class="tags-spoiler-tip">已折叠</span>
              </div>

              <template v-else>
                <div class="tags-head-inline">
                  <span class="tags-kicker">
                    标签
                  </span>
                  <button type="button" class="mini-fold-link" @click="toggleSection('tags')">
                    收起
                  </button>
                </div>

                <div class="tag-cloud">
                  <a
                    v-for="tg in visibleTags"
                    :key="tg.name"
                    :href="tg.url"
                    class="md-tag"
                    @click="(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); store.navigateTo(tg.url) } }"
                  >
                    <span>{{ tg.name }}</span>
                    <em v-if="tg.count" class="tsu-tabular">{{ tg.count }}</em>
                  </a>

                  <button
                    v-if="sub.tags.length > 12"
                    type="button"
                    class="md-tag more-tag-btn"
                    @click="showAllTags = !showAllTags"
                  >
                    {{ showAllTags ? '收起' : `+${sub.tags.length - 12}` }}
                  </button>
                </div>
              </template>
            </div>
          </article>

          <!-- 右翼：口碑评分分布 + 灵魂主创矩阵 -->
          <article v-if="hasRightHeroPane" class="surface-card score-creators-card">
            <div
              v-if="showScoreCard"
              class="score-dashboard"
              :class="{ masked: isScoreMasked }"
              @click="isScoreMasked && (scoreRevealed = true)"
            >
              <template v-if="isScoreMasked">
                <div class="score-mask-box" title="点击查看评分">
                  <Star :size="16" />
                  <strong>评分已隐藏</strong>
                </div>
              </template>

              <template v-else>
                <div class="score-headline">
                  <div class="score-big-box tsu-tabular">
                    <strong class="score-figure">{{ sub.rating.score.toFixed(1) }}</strong>
                    <div class="score-badges">
                      <span v-if="sub.rating.label" class="score-word">{{ sub.rating.label }}</span>
                      <span v-if="sub.rating.rank" class="score-rank">#{{ sub.rating.rank }}</span>
                    </div>
                    <span class="score-votes">{{ sub.rating.totalVotes.toLocaleString() }} 人评分</span>
                  </div>

                  <!-- 交互式 10→1 直方图 -->
                  <div v-if="sub.rating.buckets.length > 0" class="histogram-box">
                    <div class="hist-readout tsu-tabular">
                      <template v-if="hoveredBucket">
                        <strong>{{ hoveredBucket.score }} 分</strong>
                        <span>{{ hoveredBucket.count.toLocaleString() }} 人</span>
                      </template>
                      <template v-else>
                        <span>10 → 1 分分布</span>
                      </template>
                    </div>
                    <div class="score-bars" @mouseleave="hoveredBucket = null">
                      <div
                        v-for="b in sub.rating.buckets"
                        :key="b.score"
                        class="bar-col"
                        @mouseenter="hoveredBucket = b"
                      >
                        <div class="bar-track">
                          <i
                            :class="{ peak: b.percent >= 98 }"
                            :style="{ height: `${Math.max(6, Math.round(b.percent * 0.44))}px` }"
                          />
                        </div>
                        <small class="tsu-tabular">{{ b.score }}</small>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 登录态好友评分 -->
                <a
                  v-if="sub.friendRating"
                  :href="sub.friendRating.href"
                  class="friend-score-strip tsu-tabular"
                >
                  <span>好友评分 <strong>{{ sub.friendRating.score.toFixed(1) }}</strong></span>
                  <em v-if="sub.friendRating.label">{{ sub.friendRating.label }}</em>
                  <small>{{ sub.friendRating.countText }}</small>
                </a>
              </template>
            </div>

            <!-- 灵魂主创 6 宫格 -->
            <div
              v-if="sub.structuredInfobox.coreCreators.length > 0"
              class="creators-matrix"
              :class="{ 'with-divider': showScoreCard }"
            >
              <div
                v-for="cr in sub.structuredInfobox.coreCreators"
                :key="cr.role"
                class="creator-cell"
              >
                <small>{{ cr.role }}</small>
                <div class="creator-names">
                  <template v-for="(p, idx) in cr.people.slice(0, 2)" :key="p.name">
                    <span v-if="idx > 0" class="sep">/</span>
                    <a v-if="p.href" :href="p.href" class="person-link">{{ p.name }}</a>
                    <strong v-else>{{ p.name }}</strong>
                  </template>
                </div>
              </div>
            </div>
          </article>
        </div>

        <!-- 3. 全宽章节进度工作台 -->
        <section
          v-if="sub.episodes.length > 0 && isSectionVisible('episodes')"
          class="surface-card episodes-workbench"
        >
          <div class="card-bar" @click="toggleSection('episodes')">
            <div class="bar-left-cluster">
              <span class="card-title">
                <Layers :size="14" />
                章节进度
              </span>
              <div
                v-if="isSectionOpen('episodes') && epCategories.length > 1"
                class="seg-pills"
                @click.stop
              >
                <button
                  v-for="cat in epCategories"
                  :key="cat"
                  type="button"
                  class="seg-pill"
                  :class="{ 'is-active': activeEpCat === cat }"
                  @click="activeEpCat = cat; selectedEp = null"
                >
                  {{ cat }}
                </button>
              </div>
            </div>

            <div class="bar-right-cluster">
              <div v-if="isCollected" class="ep-progress-meter tsu-tabular">
                <span>已{{ verb }} {{ watchedMainCount }} / {{ mainEpisodes.length }}</span>
                <div class="meter-track">
                  <i :style="{ width: `${progressPercent}%` }" />
                </div>
              </div>
              <span v-else class="ep-total-count tsu-tabular">
                共 {{ mainEpisodes.length }} 话
              </span>
              <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('episodes') }" />
            </div>
          </div>

          <div v-show="isSectionOpen('episodes')" class="ep-body">
            <div class="ep-grid">
              <div
                v-for="ep in filteredEpisodes"
                :key="ep.id"
                class="ep-tile-wrap"
                @mouseenter="onEpEnter(ep)"
                @mouseleave="onEpLeave(ep.id)"
              >
                <a
                  :href="ep.url"
                  class="md-ep tsu-tabular tsu-pressable"
                  :class="[
                    `st-${ep.status}`,
                    {
                      'is-next': nextAirEpisode?.id === ep.id,
                      'is-selected': selectedEp?.id === ep.id,
                    },
                  ]"
                  :title="isCollected ? `点击进入 EP.${ep.code} 讨论 · 悬浮标记进度` : `点击进入 EP.${ep.code} 讨论`"
                >
                  <span>{{ ep.code }}</span>
                  <i v-if="ep.comments >= 80" class="ep-hot-dot" />
                </a>

                <Transition name="drawer-pop">
                  <div
                    v-if="selectedEp?.id === ep.id"
                    class="ep-hover-popover"
                    @click.stop
                  >
                    <div class="epi-info">
                      <div class="epi-title">
                        <span class="epi-code tsu-tabular">EP.{{ ep.code }}</span>
                        <strong>{{ ep.titleCn || ep.titleJp || `第 ${ep.code} 话` }}</strong>
                      </div>
                      <div class="epi-sub">
                        <span v-if="ep.titleJp && ep.titleCn">{{ ep.titleJp }}</span>
                        <span v-if="ep.airDate">· 首播 {{ ep.airDate }}</span>
                        <span v-if="ep.duration">· {{ ep.duration }}</span>
                        <a :href="ep.url" class="epi-discuss">
                          <MessageSquare :size="11" />
                          <span>讨论{{ ep.comments > 0 ? ` +${ep.comments}` : '' }}</span>
                        </a>
                      </div>
                    </div>

                    <div v-if="isCollected" class="epi-actions">
                      <button
                        type="button"
                        class="epi-btn primary"
                        @click="handleEpAction('watched')"
                      >
                        <Check :size="12" />
                        <span>{{ verb }}过</span>
                      </button>
                      <button
                        type="button"
                        class="epi-btn"
                        :class="{ warn: confirmWatchedTill }"
                        @click="handleWatchedTill"
                      >
                        {{ confirmWatchedTill ? `确认 1~${ep.code}？` : `${verb}到此集` }}
                      </button>
                      <button type="button" class="epi-btn" @click="handleEpAction('queue')">
                        想{{ verb }}
                      </button>
                      <button type="button" class="epi-btn" @click="handleEpAction('drop')">
                        抛弃
                      </button>
                      <button
                        v-if="ep.status !== 'air'"
                        type="button"
                        class="epi-btn"
                        @click="handleEpAction('remove')"
                      >
                        撤销
                      </button>
                    </div>
                  </div>
                </Transition>
              </div>

              <button
                v-if="sub.hasMoreEpsOnSubpage"
                type="button"
                class="load-more-ep-btn"
                @click="triggerLoadAllEps"
              >
                <Loader2 v-if="loadingAllEps" :size="13" class="spin" />
                <span>{{ loadingAllEps ? '加载中' : '展开全集' }}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- 4. 非对称双轨深潜舞台：左「作品世界档案」 | 右「社区口碑与讨论」 -->
        <div
          class="deep-dive-grid"
          :class="{ 'is-single': !hasCommunityColumn }"
        >
          <!-- 左轨：角色声优 · 关联作品 · 制作人员与规格档案 -->
          <div class="archive-column">
            <!-- 角色与声优画廊 -->
            <section
              v-if="sub.characters.length > 0 && isSectionVisible('characters')"
              class="surface-card"
            >
              <div class="card-bar" @click="toggleSection('characters')">
                <span class="card-title">角色介绍</span>
                <div class="card-bar-right">
                  <a
                    :href="`/subject/${sub.id}/characters`"
                    class="bar-sublink"
                    @click.stop
                  >
                    全部 {{ sub.characters.length }} 位 →
                  </a>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('characters') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('characters')" class="card-content">
                <div class="cast-grid">
                  <div
                    v-for="crt in visibleCharacters"
                    :key="crt.id"
                    class="cast-card"
                  >
                    <a :href="`/character/${crt.id}`" class="cast-avatar-wrap">
                      <img v-if="crt.avatar" :src="crt.avatar" :alt="crt.nameCn || crt.name" loading="lazy">
                    </a>
                    <div class="cast-meta">
                      <div class="cast-top">
                        <a :href="`/character/${crt.id}`" class="cast-name">{{ crt.nameCn || crt.name }}</a>
                        <span
                          v-if="crt.role"
                          class="cast-role"
                          :class="{ 'is-lead': crt.role.includes('主角') }"
                        >
                          {{ crt.role }}
                        </span>
                      </div>
                      <span v-if="crt.name && crt.name !== crt.nameCn" class="cast-jp">{{ crt.name }}</span>
                      <div class="cast-foot">
                        <a v-if="crt.cvName" :href="crt.cvUrl || undefined" class="cast-cv">
                          CV: {{ crt.cvName }}
                        </a>
                        <a v-if="crt.commentCount" :href="`/character/${crt.id}`" class="cast-heat tsu-tabular">
                          {{ crt.commentCount }}
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  v-if="sub.characters.length > 6"
                  type="button"
                  class="section-expand-bar"
                  @click="showAllCharacters = !showAllCharacters"
                >
                  <span>{{ showAllCharacters ? '收起次要角色' : `展开其余 ${sub.characters.length - 6} 位登场角色` }}</span>
                  <ChevronDown :size="13" :class="{ rotated: showAllCharacters }" />
                </button>
              </div>
            </section>

            <!-- 关联条目 -->
            <section
              v-if="sub.relations.length > 0 && isSectionVisible('relations')"
              class="surface-card"
            >
              <div class="card-bar" @click="toggleSection('relations')">
                <span class="card-title">关联条目</span>
                <div class="card-bar-right">
                  <span class="bar-hint tsu-tabular">{{ sub.relations.length }} 部关联</span>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('relations') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('relations')" class="card-content">
                <div class="relations-grid">
                  <a
                    v-for="rel in visibleRelations"
                    :key="`${rel.id}_${rel.relation}`"
                    :href="`/subject/${rel.id}`"
                    class="rel-item-card"
                    @click="(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); store.navigateTo(`/subject/${rel.id}`) } }"
                  >
                    <div class="rel-thumb">
                      <img v-if="rel.cover" :src="rel.cover" :alt="rel.titleCn || rel.title" loading="lazy">
                    </div>
                    <div class="rel-info">
                      <span class="rel-type-pill">{{ rel.relation }}</span>
                      <strong class="rel-cn">{{ rel.titleCn || rel.title }}</strong>
                      <small v-if="rel.title && rel.titleCn && rel.title !== rel.titleCn" class="rel-jp">
                        {{ rel.title }}
                      </small>
                    </div>
                  </a>
                </div>

                <button
                  v-if="sub.relations.length > 6"
                  type="button"
                  class="section-expand-bar"
                  @click="showAllRelations = !showAllRelations"
                >
                  <span>{{ showAllRelations ? '收起部分关联作' : `展开全部 ${sub.relations.length} 部关联作品` }}</span>
                  <ChevronDown :size="13" :class="{ rotated: showAllRelations }" />
                </button>
              </div>
            </section>

            <!-- 制作人员与完整信息 -->
            <section
              v-if="(sub.structuredInfobox.departments.length > 0 || sub.structuredInfobox.metaSpecs.length > 0) && isSectionVisible('staff')"
              class="surface-card"
            >
              <div class="card-bar" @click="toggleSection('staff')">
                <div class="bar-left-cluster">
                  <span class="card-title">制作人员</span>
                  <div
                    v-if="isSectionOpen('staff') && sub.structuredInfobox.departments.length > 0 && sub.structuredInfobox.metaSpecs.length > 0"
                    class="seg-pills"
                    @click.stop
                  >
                    <button
                      type="button"
                      class="seg-pill"
                      :class="{ 'is-active': !showRawSpecs }"
                      @click="showRawSpecs = false"
                    >
                      按职位
                    </button>
                    <button
                      type="button"
                      class="seg-pill"
                      :class="{ 'is-active': showRawSpecs }"
                      @click="showRawSpecs = true"
                    >
                      完整信息
                    </button>
                  </div>
                </div>

                <div class="card-bar-right">
                  <span v-if="!isSectionOpen('staff')" class="bar-hint">
                    {{ sub.structuredInfobox.departments.slice(0, 4).map(d => d.role).join(' · ') }}
                  </span>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('staff') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('staff')" class="card-content">
                <template v-if="!showRawSpecs && sub.structuredInfobox.departments.length > 0">
                  <div class="staff-toolbar">
                    <label class="staff-search">
                      <Search :size="13" />
                      <input v-model="staffQuery" name="tsugumi-staff-query" type="text" placeholder="筛选职员或集数...">
                      <button v-if="staffQuery" type="button" @click="staffQuery = ''">
                        <X :size="12" />
                      </button>
                    </label>
                    <span v-if="pinnedDeptIdx != null" class="pin-hint" @click="pinnedDeptIdx = null">
                      <Pin :size="11" /> 已固定职位，点击解除
                    </span>
                  </div>

                  <div v-if="filteredDepartments.length > 0" class="staff-xray">
                    <div class="role-cloud">
                      <button
                        v-for="(dept, idx) in filteredDepartments"
                        :key="dept.role"
                        type="button"
                        class="md-role-chip"
                        :class="{
                          'is-selected': idx === activeDeptIndex,
                          'is-pinned': pinnedDeptIdx === idx,
                        }"
                        @mouseenter="onDeptHover(idx)"
                        @click="onDeptClick(idx)"
                      >
                        <span>{{ dept.role }}</span>
                        <em class="tsu-tabular">{{ dept.people.length }}</em>
                      </button>
                    </div>

                    <div v-if="activeDepartment" class="role-people-sheet">
                      <div class="sheet-dept-caption">
                        <strong>{{ activeDepartment.role }}</strong>
                        <span class="tsu-tabular">共 {{ activeDepartment.people.length }} 人</span>
                      </div>
                      <div class="people-tags-flow">
                        <template v-for="p in visibleDeptPeople" :key="`${p.name}_${p.note}`">
                          <a
                            v-if="p.href"
                            :href="p.href"
                            class="person-tag"
                            :class="{ highlight: isPersonMatched(p.name) }"
                          >
                            <span>{{ p.name }}</span>
                            <small v-if="p.note">({{ p.note }})</small>
                          </a>
                          <span
                            v-else
                            class="person-tag"
                            :class="{ highlight: isPersonMatched(p.name) }"
                          >
                            <span>{{ p.name }}</span>
                            <small v-if="p.note">({{ p.note }})</small>
                          </span>
                        </template>
                      </div>

                      <button
                        v-if="activeDepartment.people.length > 14 && !staffQuery.trim() && pinnedDeptIdx == null"
                        type="button"
                        class="fold-toggle-btn"
                        @click="showAllStaffPeople = !showAllStaffPeople"
                      >
                        <span>
                          {{ showAllStaffPeople ? '收起名单' : `展开该职位全部 ${activeDepartment.people.length} 人` }}
                        </span>
                        <ChevronDown :size="13" :class="{ rotated: showAllStaffPeople }" />
                      </button>
                    </div>
                  </div>
                  <div v-else class="empty-staff">
                    未在职员表中找到「{{ staffQuery }}」
                  </div>
                </template>

                <div v-else class="specs-list">
                  <div
                    v-for="(sp, idx) in sub.structuredInfobox.metaSpecs"
                    :key="`${sp.label}_${idx}`"
                    class="spec-row"
                  >
                    <span class="spec-k">{{ sp.label }}</span>
                    <span class="spec-v">{{ sp.value }}</span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <!-- 右轨：社区共振（吐槽短评流 · 长评与讨论版 · 番友动态与推荐目录） -->
          <div v-if="hasCommunityColumn" ref="communityColumnRef" class="community-column">
            <!-- 吐槽箱精选流 -->
            <section
              v-if="sub.comments.length > 0 && isSectionVisible('comments')"
              id="tsu-subject-comments"
              ref="commentsSectionRef"
              class="surface-card"
              :class="{ 'is-anchor-focus': commentsAnchorPulse }"
            >
              <div class="card-bar" @click="toggleSection('comments')">
                <span class="card-title">
                  <MessageSquare :size="14" />
                  吐槽箱
                </span>
                <div class="card-bar-right">
                  <a :href="`/subject/${sub.id}/comments`" class="bar-sublink" @click.stop>
                    全部短评 →
                  </a>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('comments') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('comments')" class="card-content">
                <div class="comments-list">
                  <div v-for="cmt in sub.comments" :key="cmt.id" class="cmt-item">
                    <a :href="cmt.user.url" class="cmt-avatar-link">
                      <img v-if="cmt.user.avatar" :src="cmt.user.avatar" :alt="cmt.user.name" class="cmt-avatar" loading="lazy">
                      <div v-else class="cmt-avatar" />
                    </a>
                    <div class="cmt-body">
                      <div class="cmt-head">
                        <a :href="cmt.user.url" class="cmt-user">{{ cmt.user.name }}</a>
                        <span v-if="cmt.stars > 0" class="cmt-star tsu-tabular">★ {{ cmt.stars }}</span>
                        <span class="cmt-time">{{ cmt.statusText }} · {{ cmt.time }}</span>
                      </div>
                      <p class="cmt-text">
                        {{ cmt.content }}
                      </p>
                    </div>
                  </div>
                </div>

                <div v-if="!store.commentExhaustedMap[sub.id]" class="sec-more-foot">
                  <button
                    type="button"
                    class="section-expand-bar tsu-pressable"
                    @click="triggerLoadMoreComments"
                  >
                    <Loader2 v-if="loadingMoreComments" :size="13" class="spin" />
                    <span>{{ loadingMoreComments ? '正在读取更多吐槽...' : '加载更多吐槽' }}</span>
                  </button>
                </div>
              </div>
            </section>

            <!-- 长评精粹与条目讨论版 -->
            <section
              v-if="(sub.reviews.length > 0 || sub.boardTopics.length > 0) && isSectionVisible('reviews')"
              class="surface-card"
            >
              <div class="card-bar" @click="toggleSection('reviews')">
                <div class="bar-left-cluster">
                  <span class="card-title">长评与讨论</span>
                  <div
                    v-if="isSectionOpen('reviews') && sub.reviews.length > 0 && sub.boardTopics.length > 0"
                    class="seg-pills"
                    @click.stop
                  >
                    <button
                      type="button"
                      class="seg-pill"
                      :class="{ 'is-active': communityTab === 'reviews' }"
                      @click="communityTab = 'reviews'"
                    >
                      长评 {{ sub.reviews.length }}
                    </button>
                    <button
                      type="button"
                      class="seg-pill"
                      :class="{ 'is-active': communityTab === 'board' }"
                      @click="communityTab = 'board'"
                    >
                      讨论版 {{ sub.boardTopics.length }}
                    </button>
                  </div>
                </div>

                <div class="card-bar-right">
                  <a
                    :href="communityTab === 'reviews' && sub.reviews.length > 0 ? `/subject/${sub.id}/reviews` : `/subject/${sub.id}/board`"
                    class="bar-sublink"
                    @click.stop
                  >
                    更多 →
                  </a>
                  <ChevronRight :size="15" class="chevron" :class="{ open: isSectionOpen('reviews') }" />
                </div>
              </div>

              <div v-show="isSectionOpen('reviews')" class="card-content">
                <div v-if="communityTab === 'reviews' && sub.reviews.length > 0" class="reviews-list">
                  <article v-for="rv in sub.reviews" :key="rv.id" class="review-item">
                    <a :href="rv.url" class="rv-title">{{ rv.title }}</a>
                    <p class="rv-excerpt">
                      {{ rv.excerpt }}
                    </p>
                    <div class="rv-meta">
                      <a :href="rv.authorUrl" class="rv-author">
                        <img v-if="rv.avatar" :src="rv.avatar" :alt="rv.authorName">
                        <span>{{ rv.authorName }}</span>
                      </a>
                      <span v-if="rv.time">{{ rv.time }}</span>
                      <span v-if="rv.replies" class="rv-reply-pill">{{ rv.replies }}</span>
                    </div>
                  </article>
                </div>

                <div v-else class="board-list">
                  <a
                    v-for="bt in sub.boardTopics"
                    :key="bt.url"
                    :href="bt.url"
                    class="board-row"
                  >
                    <div class="bt-main">
                      <span class="bt-title">{{ bt.title }}</span>
                      <small class="bt-sub">{{ bt.authorName }} · {{ bt.date }}</small>
                    </div>
                    <span v-if="bt.replies" class="bt-reply-badge tsu-tabular">
                      {{ bt.replies.replace(/\s*replies$/i, '') }}
                    </span>
                  </a>
                </div>
              </div>
            </section>

            <!-- 谁在看 & 推荐目录（社区侧写卡） -->
            <section v-if="hasSocialEcho" class="surface-card social-echo-card">
              <div v-if="sub.whoWatches.length > 0" class="echo-block">
                <div class="echo-head">
                  <span class="echo-title">
                    <Users :size="13" />
                    最近谁在{{ verb }}
                  </span>
                </div>
                <div class="watchers-list">
                  <a
                    v-for="(w, idx) in sub.whoWatches.slice(0, 6)"
                    :key="`${w.url}_${idx}`"
                    :href="w.url"
                    class="watcher-chip"
                  >
                    <img v-if="w.avatar" :src="w.avatar" :alt="w.name" loading="lazy">
                    <div class="watcher-meta">
                      <div class="wm-top">
                        <strong>{{ w.name }}</strong>
                        <em v-if="w.stars" class="tsu-tabular">★{{ w.stars }}</em>
                      </div>
                      <small>{{ w.status }}</small>
                    </div>
                  </a>
                </div>
              </div>

              <div
                v-if="sub.recommendedIndices.length > 0"
                class="echo-block"
                :class="{ 'with-divider': sub.whoWatches.length > 0 }"
              >
                <div class="echo-head">
                  <span class="echo-title">收录本条目的目录</span>
                </div>
                <div class="indices-list">
                  <div
                    v-for="ix in sub.recommendedIndices"
                    :key="ix.id"
                    class="index-row"
                  >
                    <a :href="ix.url" class="ix-title">{{ ix.title }}</a>
                    <small v-if="ix.authorName">
                      by <a :href="ix.authorUrl">{{ ix.authorName }}</a>
                    </small>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
    <!-- 居中收藏与评分编辑模态框（评分居于视觉中心） -->
    <Transition name="collect-modal-fade">
      <div
        v-if="collectEditorOpen"
        class="collect-modal-backdrop"
        @click.self="closeCollectionEditor"
        @keydown.esc="closeCollectionEditor"
      >
        <div
          class="collect-modal"
          role="dialog"
          aria-modal="true"
          aria-label="编辑收藏与评分"
        >
          <header class="cm-head">
            <div class="cm-subject">
              <img v-if="sub.cover" :src="sub.cover" :alt="sub.titleCn || sub.titleJp" class="cm-thumb">
              <div class="cm-titles">
                <strong>{{ sub.titleCn || sub.titleJp }}</strong>
                <small v-if="sub.titleCn && sub.titleJp">{{ sub.titleJp }}</small>
              </div>
            </div>
            <button type="button" class="cm-close" title="关闭" @click="closeCollectionEditor">
              <X :size="16" />
            </button>
          </header>

          <div class="cm-body">
            <!-- 1. 五态分段器 -->
            <div class="cm-field">
              <div class="cm-status-grid">
                <button
                  v-for="ch in interestChoices"
                  :key="ch.val"
                  type="button"
                  class="cm-status-btn"
                  :class="{ 'is-active': draftCollection.interest === ch.val }"
                  @click="draftCollection.interest = ch.val"
                >
                  {{ ch.label }}
                </button>
              </div>
            </div>

            <!-- 2. 视觉中心：居中大字评分与 10 星交互条 -->
            <div class="cm-rating-hero">
              <div class="cm-rating-display tsu-tabular">
                <template v-if="activeDisplayRating > 0">
                  <strong class="cm-score-num">{{ activeDisplayRating }}</strong>
                  <span class="cm-score-tag">{{ RATING_LABELS[activeDisplayRating] }}</span>
                  <button
                    v-if="draftCollection.rating > 0"
                    type="button"
                    class="cm-clear-rating"
                    @click="draftCollection.rating = 0; hoverRating = 0"
                  >
                    清除
                  </button>
                </template>
                <span v-else class="cm-rating-empty">点选星星打分（可选）</span>
              </div>

              <div class="cm-stars-bar" @mouseleave="hoverRating = 0">
                <button
                  v-for="n in 10"
                  :key="n"
                  type="button"
                  class="cm-star-btn"
                  :class="{ 'is-lit': n <= activeDisplayRating }"
                  :title="`${n} 分 · ${RATING_LABELS[n]}`"
                  @mouseenter="hoverRating = n"
                  @click="draftCollection.rating = draftCollection.rating === n ? 0 : n"
                >
                  <Star :size="22" :fill="n <= activeDisplayRating ? 'currentColor' : 'none'" :stroke-width="1.75" />
                </button>
              </div>
            </div>

            <!-- 3. 个人标签 + 社区高频标签一键点选 -->
            <div class="cm-field">
              <span class="cm-label">个人标签</span>
              <input
                v-model="draftCollection.tags"
                name="tsugumi-collect-tags"
                type="text"
                class="cm-input"
                placeholder="空格分隔，也可点选下方高频标签"
              >
              <div v-if="suggestedTags.length > 0" class="cm-tag-suggestions">
                <button
                  v-for="tg in suggestedTags"
                  :key="tg"
                  type="button"
                  class="cm-tag-chip"
                  :class="{ 'is-selected': isTagSelected(tg) }"
                  @click="toggleTagInDraft(tg)"
                >
                  {{ tg }}
                </button>
              </div>
            </div>

            <!-- 4. 短评吐槽 -->
            <div class="cm-field">
              <div class="cm-label-row">
                <span class="cm-label">简评吐槽</span>
                <span
                  class="cm-char-count tsu-tabular"
                  :class="{ 'is-over': draftCollection.comment.length > 380 }"
                >
                  {{ draftCollection.comment.length }} / 380
                </span>
              </div>
              <textarea
                v-model="draftCollection.comment"
                name="tsugumi-collect-comment"
                rows="3"
                maxlength="380"
                class="cm-textarea"
                placeholder="写下你的简评或印象（Ctrl / ⌘ + Enter 保存）..."
                @keydown.meta.enter.prevent="submitCollection"
                @keydown.ctrl.enter.prevent="submitCollection"
              />
            </div>
          </div>

          <footer class="cm-foot">
            <div class="cm-foot-left">
              <label class="cm-privacy-toggle">
                <input v-model="draftCollection.privacy" type="checkbox">
                <Lock :size="12" />
                <span>仅自己可见</span>
              </label>

              <button
                v-if="isCollected"
                type="button"
                class="cm-uncollect-btn"
                :class="{ 'is-confirm': confirmUncollect }"
                :disabled="savingCollection"
                @click="handleUncollect"
              >
                <Trash2 :size="12" />
                <span>{{ confirmUncollect ? '确认取消收藏？' : '取消收藏' }}</span>
              </button>
            </div>

            <div class="cm-foot-right">
              <button type="button" class="cm-cancel-btn" @click="closeCollectionEditor">
                取消
              </button>
              <button
                type="button"
                class="cm-save-btn tsu-pressable"
                :disabled="savingCollection"
                @click="submitCollection"
              >
                <Loader2 v-if="savingCollection" :size="13" class="spin" />
                <Check v-else :size="13" />
                <span>保存收藏</span>
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Transition>
  </section>

  <section v-else class="subject-loading">
    <Loader2 :size="22" class="spin" />
    <span>正在加载条目...</span>
  </section>
</template>

<style scoped>
.tsu-subject {
  position: relative;
}

/* 顶部柔和封面漫射氛围场 */
.ambient-aura {
  position: absolute;
  top: -36px;
  left: -48px;
  right: -48px;
  height: 360px;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0.25) 58%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0.25) 58%, transparent 100%);
}

.ambient-cover-blur {
  width: 100%;
  height: 100%;
  background-size: cover;
  background-position: center 22%;
  filter: blur(68px) saturate(1.25);
  opacity: 0.16;
  transform: scale(1.18);
}

/* 主画布：左翼常驻锚点轨 + 右侧多维流 */
.subject-canvas {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

@media (max-width: 980px) {
  .subject-canvas {
    grid-template-columns: 1fr;
    gap: 22px;
  }
}

/* ==================== 左翼常驻锚点轨 ==================== */
.poster-rail {
  position: sticky;
  top: 20px;
  max-height: calc(100vh - 36px);
  overflow-y: auto;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.poster-rail::-webkit-scrollbar {
  display: none;
}

@media (max-width: 980px) {
  .poster-rail {
    position: static;
    max-height: none;
    overflow: visible;
    display: grid;
    grid-template-columns: 180px minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }
}

@media (max-width: 640px) {
  .poster-rail {
    grid-template-columns: 1fr;
  }
}

.poster-frame {
  position: relative;
  width: 100%;
  flex-shrink: 0;
  aspect-ratio: 2 / 2.82;
  border-radius: var(--radius-xl);
  overflow: hidden;
  background: var(--md-surface-low);
  box-shadow: 0 24px 48px -14px var(--md-poster-glow);
  border: 1px solid var(--md-outline);
}

.poster-frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-fallback {
  width: 100%;
  height: 100%;
  background: linear-gradient(145deg, var(--md-surface-high), var(--md-surface-low));
}

.poster-badges {
  position: absolute;
  top: 10px;
  left: 10px;
  right: 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}

.media-badge,
.rank-badge {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  font-weight: 720;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.media-badge {
  background: rgba(18, 22, 20, 0.72);
  color: #f4f7f2;
}

.rank-badge {
  background: var(--md-primary);
  color: var(--md-on-primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
}

.rail-card {
  flex-shrink: 0;
  border-radius: var(--radius-lg);
  background: var(--md-surface-bright);
  border: 1px solid var(--md-outline);
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 追番与个人收藏操作台 */
.next-ep-cta {
  width: 100%;
  padding: 9px 13px;
  border-radius: var(--radius-md);
  background: var(--md-primary);
  color: var(--md-on-primary);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
}

.cta-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 740;
}

.cta-ep-name {
  font-size: 11.5px;
  opacity: 0.86;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.console-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.console-pill {
  flex: 1;
  height: 34px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-low);
  color: var(--md-on-surface);
  font-size: 12px;
  font-weight: 660;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  white-space: nowrap;
}

.console-pill:hover {
  background: var(--md-surface-high);
}

.console-pill.is-collected {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
}

.console-icon-btn {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--md-surface-low);
  color: var(--md-on-surface-variant);
  display: grid;
  place-items: center;
}

.console-icon-btn:hover {
  background: var(--md-surface-high);
  color: var(--md-on-surface);
}

.console-icon-btn.is-active {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

/* 重构后的收藏操作台按钮与状态卡 */
.collect-primary-cta {
  width: 100%;
  height: 38px;
  border-radius: var(--radius-md);
  background: var(--md-primary);
  color: var(--md-on-primary);
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  box-shadow: 0 4px 12px -4px color-mix(in srgb, var(--md-primary) 55%, transparent);
}

.collect-primary-cta:hover {
  filter: brightness(1.06);
}

.quick-collect-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.qc-btn {
  height: 30px;
  border-radius: var(--radius-sm);
  background: var(--md-surface-low);
  border: 1px solid var(--md-outline);
  font-size: 12px;
  font-weight: 620;
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.qc-btn:hover:not(:disabled) {
  border-color: var(--md-primary);
  color: var(--md-primary);
  background: color-mix(in srgb, var(--md-primary) 8%, var(--md-surface-low));
}

.collected-summary-btn {
  width: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.collected-summary-btn:hover {
  filter: brightness(0.97);
}

.csb-left {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
}

.csb-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--md-primary);
}

.csb-lock {
  opacity: 0.7;
}

.csb-right {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 700;
}

.csb-score {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #d97706;
}

.csb-rate-hint {
  font-size: 11.5px;
  font-weight: 560;
  opacity: 0.72;
}

.csb-edit-ico {
  opacity: 0.58;
}

.console-util-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.console-util-btn {
  height: 30px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  background: var(--md-surface-low);
  color: var(--md-on-surface-variant);
  font-size: 11.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.console-util-btn:hover {
  background: var(--md-surface-high);
  color: var(--md-on-surface);
}

.console-util-btn.is-active {
  background: color-mix(in srgb, var(--md-primary) 16%, var(--md-surface-low));
  color: var(--md-primary);
}

/* 居中收藏与评分编辑模态框 */
.collect-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 950;
  background: rgba(12, 16, 12, 0.46);
  backdrop-filter: blur(5px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.collect-modal {
  width: min(520px, 100%);
  max-height: calc(100vh - 40px);
  border-radius: 16px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: 0 24px 60px -16px rgba(0, 0, 0, 0.34);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.cm-head {
  padding: 15px 18px 13px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cm-subject {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.cm-thumb {
  width: 36px;
  height: 48px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}

.cm-titles {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cm-titles strong {
  font-size: 14.5px;
  font-weight: 760;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cm-titles small {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cm-close {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  color: var(--tsu-text-3);
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
}

.cm-close:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.cm-body {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  overflow-y: auto;
}

.cm-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.cm-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cm-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-text-2);
}

.cm-status-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
  padding: 4px;
  border-radius: 10px;
  background: var(--tsu-surface-subtle);
}

.cm-status-btn {
  height: 34px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 640;
  color: var(--tsu-text-2);
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.cm-status-btn:hover {
  color: var(--tsu-text-1);
}

.cm-status-btn.is-active {
  background: var(--tsu-primary);
  color: #fff;
  box-shadow: 0 2px 8px -2px color-mix(in srgb, var(--tsu-primary) 55%, transparent);
}

/* 居中评分视觉焦点区 */
.cm-rating-hero {
  padding: 14px 12px 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--tsu-surface-subtle) 78%, transparent);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.cm-rating-display {
  min-height: 28px;
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
}

.cm-score-num {
  font-size: 24px;
  font-weight: 840;
  line-height: 1;
  color: #d97706;
}

.cm-score-tag {
  font-size: 13px;
  font-weight: 680;
  color: var(--tsu-text-1);
}

.cm-rating-empty {
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

.cm-clear-rating {
  margin-left: 4px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  text-decoration: underline;
}

.cm-clear-rating:hover {
  color: var(--tsu-text-1);
}

.cm-stars-bar {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 2px;
}

.cm-star-btn {
  height: 36px;
  border-radius: 6px;
  color: color-mix(in srgb, var(--tsu-text-3) 50%, transparent);
  display: grid;
  place-items: center;
  transition: transform 0.12s ease, color 0.12s ease;
}

.cm-star-btn:hover {
  transform: scale(1.16);
}

.cm-star-btn.is-lit {
  color: #f59e0b;
}

.cm-input,
.cm-textarea {
  width: 100%;
  padding: 9px 12px;
  border-radius: 9px;
  background: var(--tsu-bg);
  border: 1px solid var(--tsu-border);
  font-size: 13px;
  line-height: 1.55;
  color: var(--tsu-text-1);
  outline: none;
}

.cm-input:focus,
.cm-textarea:focus {
  border-color: var(--tsu-primary);
}

.cm-textarea {
  resize: vertical;
  min-height: 76px;
}

.cm-tag-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cm-tag-chip {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  font-size: 11.5px;
  color: var(--tsu-text-2);
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.cm-tag-chip:hover {
  color: var(--tsu-primary-ink);
  border-color: color-mix(in srgb, var(--tsu-primary) 40%, transparent);
}

.cm-tag-chip.is-selected {
  background: var(--tsu-primary-soft);
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
  font-weight: 660;
}

.cm-char-count {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.cm-char-count.is-over {
  color: #dc2626;
}

.cm-foot {
  padding: 12px 18px;
  border-top: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.cm-foot-left,
.cm-foot-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.cm-privacy-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--tsu-text-2);
  cursor: pointer;
  user-select: none;
}

.cm-privacy-toggle input {
  accent-color: var(--tsu-primary);
}

.cm-uncollect-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.cm-uncollect-btn:hover,
.cm-uncollect-btn.is-confirm {
  color: #dc2626;
  font-weight: 660;
}

.cm-cancel-btn {
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.cm-cancel-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.cm-save-btn {
  height: 34px;
  padding: 0 18px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cm-save-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.collect-modal-fade-enter-active,
.collect-modal-fade-leave-active {
  transition: opacity 0.18s ease;
}

.collect-modal-fade-enter-active .collect-modal,
.collect-modal-fade-leave-active .collect-modal {
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
}

.collect-modal-fade-enter-from,
.collect-modal-fade-leave-to {
  opacity: 0;
}

.collect-modal-fade-enter-from .collect-modal,
.collect-modal-fade-leave-to .collect-modal {
  transform: translateY(10px) scale(0.98);
  opacity: 0;
}

.personal-note {
  padding: 9px 11px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  font-size: 12px;
  line-height: 1.52;
  color: var(--md-on-surface-variant);
  cursor: pointer;
  border-left: 2.5px solid var(--md-primary);
}

.my-tags {
  margin-top: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--md-primary);
}

/* 全站五态收藏热度光谱卡 */
.rail-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rc-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: var(--md-on-surface);
}

.rail-card-head small {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.pulse-spectrum {
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  gap: 2px;
  background: var(--md-surface-low);
}

.pulse-spectrum i {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.tone-doing {
  background: var(--md-primary);
}

.tone-collect {
  background: #5ca37d;
}

.tone-wish {
  background: #d89b48;
}

.tone-hold {
  background: #7f8c9a;
}

.tone-drop {
  background: #c76b6b;
}

.pulse-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 8px;
}

.pulse-cell {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  padding: 3px 5px;
  border-radius: 6px;
  color: var(--md-on-surface-variant);
  transition: background-color 0.16s ease;
}

.pulse-cell:hover {
  background: var(--md-surface-low);
  color: var(--md-on-surface);
}

.pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.pulse-lbl {
  flex: 1;
}

.pulse-cell strong {
  font-weight: 680;
  color: var(--md-on-surface);
}

/* 核心规格速查 & 子页直达 */
.quick-specs {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.qs-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
}

.qs-row span {
  color: var(--md-on-surface-variant);
  flex-shrink: 0;
}

.qs-row strong {
  font-weight: 620;
  color: var(--md-on-surface);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subnav-portal {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 8px;
  border-top: 1px solid var(--md-outline);
}

.quick-specs:empty + .subnav-portal {
  padding-top: 0;
  border-top: none;
}

.portal-kicker {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 650;
  color: var(--md-on-surface-variant);
}

.subnav-links {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.subnav-a {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-low);
  font-size: 11.5px;
  color: var(--md-on-surface-variant);
  transition: background-color 0.16s ease, color 0.16s ease;
}

.subnav-a:hover {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
}

/* ==================== 右侧主画布 ==================== */
.subject-stage {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

/* 1. 顶部作品报头 */
.subject-masthead {
  padding: 2px 2px 4px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 20px;
}

.masthead-subnav {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.masthead-eyebrow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}

.cat-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 11px;
  font-weight: 720;
}

.meta-line {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--md-on-surface-variant);
}

.subject-h1 {
  font-size: 28px;
  font-weight: 820;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--md-on-surface);
}

.subject-jp {
  margin-top: 4px;
  font-family: var(--tsu-font-jp);
  font-size: 13.5px;
  color: var(--md-on-surface-variant);
}

/* 通用表面卡片与顶栏 */
.surface-card {
  border-radius: var(--radius-xl);
  background: var(--md-surface-bright);
  border: 1px solid var(--md-outline);
  overflow: hidden;
}

.card-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 18px;
  cursor: pointer;
  user-select: none;
}

.card-bar:hover {
  background: var(--md-surface-low);
}

.bar-left-cluster,
.bar-right-cluster,
.card-bar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.card-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 740;
  color: var(--md-on-surface);
}

.bar-hint {
  font-size: 12px;
  color: var(--md-on-surface-variant);
}

.bar-sublink {
  font-size: 11.5px;
  font-weight: 620;
  color: var(--md-on-surface-variant);
}

.bar-sublink:hover {
  color: var(--md-primary);
}

.chevron {
  color: var(--md-on-surface-variant);
  transition: transform 0.2s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.card-content {
  padding: 2px 18px 16px;
}

/* 分段小胶囊 */
.seg-pills {
  display: inline-flex;
  gap: 3px;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-low);
}

.seg-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  font-weight: 640;
  color: var(--md-on-surface-variant);
}

.seg-pill.is-active {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

/* ==================== 2. 双翼英雄导览层 ==================== */
.hero-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(300px, 1fr);
  gap: 14px;
  align-items: stretch;
}

.hero-bento.is-single {
  grid-template-columns: 1fr;
}

@media (max-width: 1140px) {
  .hero-bento {
    grid-template-columns: 1fr;
  }
}

.synopsis-tags-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: visible;
}

.episodes-workbench {
  overflow: visible;
}

.synopsis-wrap {
  position: relative;
  padding: 0 18px 14px;
}

.synopsis-popover {
  position: absolute;
  top: 0;
  left: 12px;
  right: 12px;
  z-index: 45;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--md-surface);
  border: 1px solid var(--md-outline);
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16);
  max-height: 340px;
  overflow-y: auto;
}

.sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12.5px;
  font-weight: 720;
  color: var(--md-on-surface);
}

.sp-close {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--md-on-surface-variant);
  background: var(--md-surface-low);
}

.sp-close:hover {
  color: var(--md-on-surface);
  background: var(--md-surface-high);
}

.sp-body {
  font-size: 13.5px;
  line-height: 1.74;
  color: var(--md-on-surface);
  white-space: pre-line;
}

.synopsis-text {
  font-size: 13.5px;
  line-height: 1.74;
  color: var(--md-on-surface);
  white-space: pre-line;
}

.synopsis-text.is-clamped {
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.fold-toggle-btn {
  margin-top: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 660;
  color: var(--md-primary);
}

.fold-toggle-btn .rotated,
.section-expand-bar .rotated {
  transform: rotate(180deg);
}

/* 融合公共标签区 */
.hero-tags-zone {
  padding: 12px 18px 15px;
}

.hero-tags-zone.with-divider {
  border-top: 1px solid var(--md-outline);
  background: var(--md-surface-low);
}

.tags-head-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.tags-kicker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--md-on-surface-variant);
}

.mini-fold-link {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.mini-fold-link:hover {
  color: var(--md-primary);
}

.tags-collapsed-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.tags-spoiler-tip {
  font-size: 11.5px;
  color: var(--md-primary);
  font-weight: 620;
}

.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.md-tag {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-bright);
  border: 1px solid var(--md-outline);
  font-size: 12px;
  color: var(--md-on-surface);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}

.md-tag:hover {
  background: var(--md-secondary-container);
  border-color: transparent;
  color: var(--md-on-secondary);
}

.md-tag em {
  font-style: normal;
  font-size: 10.5px;
  color: var(--md-on-surface-variant);
}

.more-tag-btn {
  color: var(--md-primary);
  font-weight: 660;
  border-style: dashed;
}

/* 右翼：评分仪表盘 + 灵魂主创 */
.score-creators-card {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
}

.score-dashboard {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.score-dashboard.masked {
  cursor: pointer;
  padding: 14px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
}

.score-mask-box {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--md-on-surface-variant);
}

.score-mask-box strong {
  display: block;
  font-size: 13px;
  color: var(--md-on-surface);
}

.score-mask-box small {
  font-size: 11.5px;
}

.score-headline {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}

.score-big-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.score-figure {
  font-size: 36px;
  font-weight: 860;
  line-height: 0.95;
  letter-spacing: -0.03em;
  color: var(--md-primary);
}

.score-badges {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
}

.score-word {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 11px;
  font-weight: 700;
}

.score-rank {
  font-size: 11.5px;
  font-weight: 740;
  color: var(--md-on-surface);
}

.score-votes {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

/* 10→1 直方图 */
.histogram-box {
  flex: 1;
  max-width: 210px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hist-readout {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  font-size: 11px;
  color: var(--md-on-surface-variant);
  min-height: 16px;
}

.hist-readout strong {
  color: var(--md-primary);
}

.score-bars {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 4px;
  align-items: end;
}

.bar-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: default;
}

.bar-track {
  width: 100%;
  height: 46px;
  border-radius: 4px;
  background: var(--md-surface-low);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.bar-track i {
  display: block;
  width: 100%;
  border-radius: 4px;
  background: var(--md-secondary-container);
  transition: height 0.24s ease, background-color 0.16s ease;
}

.bar-col:hover .bar-track i,
.bar-track i.peak {
  background: var(--md-primary);
}

.bar-col small {
  font-size: 9.5px;
  color: var(--md-on-surface-variant);
  line-height: 1;
}

.friend-score-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 11px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  font-size: 11.5px;
  color: var(--md-on-surface-variant);
}

.friend-score-strip strong {
  color: var(--md-primary);
  font-weight: 760;
}

.friend-score-strip em {
  font-style: normal;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-high);
  font-size: 10.5px;
  color: var(--md-on-surface);
}

.friend-score-strip small {
  margin-left: auto;
}

.creators-matrix {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 14px;
}

.creators-matrix.with-divider {
  padding-top: 13px;
  border-top: 1px solid var(--md-outline);
}

.creator-cell {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.creator-cell small {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.creator-names {
  font-size: 12.5px;
  font-weight: 660;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.creator-names .sep {
  margin: 0 4px;
  color: var(--md-on-surface-variant);
  font-weight: 400;
}

.person-link:hover {
  color: var(--md-primary);
}

/* ==================== 3. 章节进度工作台 ==================== */
.ep-total-count {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.ep-progress-meter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--md-on-surface-variant);
}

.meter-track {
  width: 68px;
  height: 5px;
  border-radius: 999px;
  background: var(--md-surface-low);
  overflow: hidden;
}

.meter-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--md-primary);
  transition: width 0.26s ease;
}

.ep-body {
  padding: 2px 18px 16px;
}

.ep-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(42px, 1fr));
  gap: 6px;
}

.md-ep {
  position: relative;
  height: 36px;
  border-radius: var(--radius-sm);
  background: var(--md-surface-low);
  color: var(--md-on-surface);
  font-size: 12.5px;
  font-weight: 680;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
}

.md-ep:hover {
  background: var(--md-surface-high);
}

.md-ep.st-watched {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
}

.md-ep.st-queue {
  border-color: var(--md-primary);
  color: var(--md-primary);
}

.md-ep.st-drop {
  opacity: 0.42;
  text-decoration: line-through;
}

.md-ep.st-na {
  opacity: 0.38;
  border: 1px dashed var(--md-outline);
  background: transparent;
}

.md-ep.is-next {
  border-color: var(--md-primary);
  box-shadow: 0 0 0 1px var(--md-primary) inset;
}

.md-ep.is-selected {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

.ep-hot-dot {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--md-primary);
}

.load-more-ep-btn {
  grid-column: span 2;
  height: 36px;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--md-outline);
  font-size: 12px;
  font-weight: 640;
  color: var(--md-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.ep-tile-wrap {
  position: relative;
}

.ep-hover-popover {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 45;
  width: max-content;
  min-width: 256px;
  max-width: 320px;
  padding: 11px 12px;
  border-radius: var(--radius-lg);
  background: var(--md-surface);
  border: 1px solid var(--md-outline);
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.ep-hover-popover::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -10px;
  height: 10px;
}

.epi-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
}

.epi-code {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 11.5px;
  font-weight: 740;
}

.epi-sub {
  margin-top: 4px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--md-on-surface-variant);
}

.epi-discuss {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--md-primary);
  font-weight: 650;
}

.epi-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.epi-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-bright);
  border: 1px solid var(--md-outline);
  font-size: 12px;
  font-weight: 640;
  color: var(--md-on-surface);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.epi-btn.primary {
  background: var(--md-primary);
  border-color: transparent;
  color: var(--md-on-primary);
}

.epi-btn.warn {
  background: #c97a3d;
  border-color: transparent;
  color: #fff;
}

/* ==================== 4. 非对称双轨深潜舞台 ==================== */
.deep-dive-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.deep-dive-grid.is-single {
  grid-template-columns: 1fr;
}

@media (max-width: 1180px) {
  .deep-dive-grid {
    grid-template-columns: 1fr;
  }
}

.archive-column,
.community-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

/* 角色与声优画廊 */
.cast-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 960px) {
  .cast-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .cast-grid {
    grid-template-columns: 1fr;
  }
}

.cast-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
  transition: background-color 0.16s ease;
}

.cast-card:hover {
  background: var(--md-surface-high);
}

.cast-avatar-wrap {
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  border-radius: 11px;
  overflow: hidden;
  background: var(--md-surface-high);
}

.cast-avatar-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 18%;
}

.cast-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.cast-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cast-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--md-on-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cast-role {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-bright);
  font-size: 10.5px;
  color: var(--md-on-surface-variant);
}

.cast-role.is-lead {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-weight: 680;
}

.cast-jp {
  font-size: 11px;
  color: var(--md-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cast-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 2px;
}

.cast-cv {
  font-size: 11.5px;
  color: var(--md-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cast-cv:hover {
  color: var(--md-primary);
}

.cast-heat {
  font-size: 10.5px;
  color: var(--md-primary);
  font-weight: 650;
}

/* 关联作品卡片墙 */
.relations-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

@media (max-width: 600px) {
  .relations-grid {
    grid-template-columns: 1fr;
  }
}

.rel-item-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
  transition: background-color 0.16s ease, transform 0.16s ease;
}

.rel-item-card:hover {
  background: var(--md-surface-high);
  transform: translateY(-1px);
}

.rel-thumb {
  width: 44px;
  height: 60px;
  flex-shrink: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--md-surface-high);
}

.rel-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rel-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.rel-type-pill {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 10.5px;
  font-weight: 680;
}

.rel-cn {
  width: 100%;
  font-size: 12.5px;
  font-weight: 680;
  color: var(--md-on-surface);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.32;
}

.rel-jp {
  width: 100%;
  font-size: 11px;
  color: var(--md-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 渐进展开底栏按钮 */
.section-expand-bar {
  margin-top: 10px;
  width: 100%;
  height: 32px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  font-size: 12px;
  font-weight: 650;
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.section-expand-bar:hover {
  background: var(--md-surface-high);
  color: var(--md-primary);
}

/* 制作人员透视索引 */
.staff-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.staff-search {
  flex: 1;
  min-width: 200px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-low);
  border: 1px solid var(--md-outline);
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--md-on-surface-variant);
}

.staff-search input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 12px;
  color: var(--md-on-surface);
}

.pin-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--md-primary);
  cursor: pointer;
}

.role-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 10px;
}

.md-role-chip {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-low);
  font-size: 12px;
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.md-role-chip em {
  font-style: normal;
  font-size: 10.5px;
  opacity: 0.78;
}

.md-role-chip.is-selected {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-weight: 660;
}

.md-role-chip.is-pinned {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

.role-people-sheet {
  padding: 11px 13px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
}

.sheet-dept-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
}

.sheet-dept-caption span {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.people-tags-flow {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.person-tag {
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--md-surface-bright);
  border: 1px solid var(--md-outline);
  font-size: 12px;
  color: var(--md-on-surface);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

a.person-tag:hover,
.person-tag.highlight {
  border-color: var(--md-primary);
  color: var(--md-primary);
}

.person-tag small {
  font-size: 10.5px;
  color: var(--md-on-surface-variant);
}

.empty-staff {
  padding: 18px;
  text-align: center;
  font-size: 12.5px;
  color: var(--md-on-surface-variant);
}

.specs-list {
  display: flex;
  flex-direction: column;
}

.spec-row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--md-outline);
  font-size: 12.5px;
}

.spec-row:last-child {
  border-bottom: none;
}

.spec-k {
  color: var(--md-on-surface-variant);
}

.spec-v {
  color: var(--md-on-surface);
  word-break: break-word;
}

/* ==================== 右轨：社区共振列 ==================== */
.comments-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cmt-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
}

.cmt-avatar-link {
  flex-shrink: 0;
}

.cmt-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--md-surface-high);
}

.cmt-body {
  flex: 1;
  min-width: 0;
}

.cmt-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 3px;
}

.cmt-user {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--md-on-surface);
}

.cmt-user:hover {
  color: var(--md-primary);
}

.cmt-star {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 10.5px;
  font-weight: 720;
}

.cmt-time {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.cmt-text {
  font-size: 12.5px;
  line-height: 1.56;
  color: var(--md-on-surface);
  word-break: break-word;
}

/* 长评与讨论版 */
.reviews-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.review-item {
  padding: 11px 12px;
  border-radius: var(--radius-lg);
  background: var(--md-surface-low);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rv-title {
  font-size: 13.5px;
  font-weight: 720;
  line-height: 1.38;
  color: var(--md-on-surface);
}

.rv-title:hover {
  color: var(--md-primary);
}

.rv-excerpt {
  font-size: 12px;
  line-height: 1.58;
  color: var(--md-on-surface-variant);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.rv-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--md-on-surface-variant);
}

.rv-author {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 650;
  color: var(--md-on-surface);
}

.rv-author img {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  object-fit: cover;
}

.rv-reply-pill {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--md-surface-bright);
  font-size: 10.5px;
}

.board-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.board-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  transition: background-color 0.16s ease;
}

.board-row:hover {
  background: var(--md-surface-high);
}

.bt-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bt-title {
  font-size: 12.5px;
  font-weight: 660;
  color: var(--md-on-surface);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.bt-sub {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.bt-reply-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--md-secondary-container);
  color: var(--md-on-secondary);
  font-size: 11px;
  font-weight: 700;
}

/* 番友动态与推荐目录侧写卡 */
.social-echo-card {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.echo-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.echo-block.with-divider {
  padding-top: 12px;
  border-top: 1px solid var(--md-outline);
}

.echo-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 720;
  color: var(--md-on-surface);
}

.watchers-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.watcher-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  min-width: 0;
}

.watcher-chip:hover {
  background: var(--md-surface-high);
}

.watcher-chip img {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.watcher-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.wm-top {
  display: flex;
  align-items: center;
  gap: 4px;
}

.wm-top strong {
  font-size: 11.5px;
  font-weight: 680;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wm-top em {
  font-style: normal;
  font-size: 10.5px;
  color: var(--md-primary);
  font-weight: 700;
}

.watcher-meta small {
  font-size: 10.5px;
  color: var(--md-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.indices-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.index-row {
  padding: 7px 10px;
  border-radius: var(--radius-md);
  background: var(--md-surface-low);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ix-title {
  font-size: 12.5px;
  font-weight: 660;
  color: var(--md-on-surface);
}

.ix-title:hover {
  color: var(--md-primary);
}

.index-row small {
  font-size: 11px;
  color: var(--md-on-surface-variant);
}

.index-row small a:hover {
  color: var(--md-primary);
}

/* 加载态与动效 */
.subject-loading {
  min-height: 52vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--md-on-surface-variant);
}

.spin {
  animation: tsu-spin 0.9s linear infinite;
}

@keyframes tsu-spin {
  to {
    transform: rotate(360deg);
  }
}

.drawer-pop-enter-active,
.drawer-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.drawer-pop-enter-from,
.drawer-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.surface-card.is-anchor-focus {
  border-color: var(--md-primary);
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--md-primary) 22%, transparent),
    var(--shadow-card);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}
</style>
