<script setup lang="ts">
/**
 * 独立单集讨论楼、小组/条目话题帖与日志长评页 (`TopicView.vue`)
 *
 * 采用 Discourse 风格居中阅读流 + 随行右侧时间线进度轨：
 * - 居中主阅读栏（max-width: 820px），彻底消除长讨论串右侧大片留白；
 * - 顶部轻量上下文胶囊栏（所属小组/条目/作者、单集上一话/下一话、快捷链接）；
 * - 右侧 Sticky 时间线进度轨随滚动实时更新当前楼层进度，并提供「写回复（拉起底部抽屉）」与「回顶部」入口。
 */
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Hash,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Users,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import CommentThreadPanel from '~/components/CommentThreadPanel.vue'
import TopicLikeBar from '~/components/TopicLikeBar.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const data = computed(() => store.activeTopicPage)
const threadPanelRef = ref<InstanceType<typeof CommentThreadPanel> | null>(null)

const kindLabel = computed(() => {
  switch (data.value?.kind) {
    case 'ep':
      return '单集讨论'
    case 'subject-topic':
      return '条目讨论版'
    case 'blog':
      return '日志长评'
    default:
      return '小组话题'
  }
})

const opBadgeWord = computed(() => {
  return data.value?.kind === 'blog' ? '作者' : '楼主'
})

// 单集侧栏上一集/下一集计算
const activeEpIdx = computed(() => {
  const list = data.value?.sideEpisodes || []
  return list.findIndex(e => e.active)
})

const prevEp = computed(() => {
  const list = data.value?.sideEpisodes || []
  return activeEpIdx.value > 0 ? list[activeEpIdx.value - 1] : null
})

const nextEp = computed(() => {
  const list = data.value?.sideEpisodes || []
  return activeEpIdx.value >= 0 && activeEpIdx.value < list.length - 1
    ? list[activeEpIdx.value + 1]
    : null
})

// 讨论统计：楼层数、总回复数、独立参与人数
const threadStats = computed(() => {
  const floors = data.value?.floors || []
  const uids = new Set<string>()
  if (data.value?.author?.id)
    uids.add(data.value.author.id)
  let subCount = 0
  for (const f of floors) {
    if (f.user.id)
      uids.add(f.user.id)
    subCount += f.subReplies.length
    for (const s of f.subReplies) {
      if (s.user.id)
        uids.add(s.user.id)
    }
  }
  return {
    floors: floors.length,
    total: floors.length + subCount,
    participants: uids.size,
  }
})

// Discourse 随行时间线进度（当前可视楼层序号与百分比）
const currentFloorIndex = ref(0)
const scrollRatio = ref(0)
let scrollRaf = 0

function updateReadingProgress() {
  scrollRaf = 0
  if (typeof window === 'undefined')
    return
  const docEl = document.documentElement
  const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight)
  scrollRatio.value = Math.min(1, Math.max(0, window.scrollY / maxScroll))

  const totalFloors = data.value?.floors.length || 0
  if (totalFloors === 0) {
    currentFloorIndex.value = 0
    return
  }

  const rootNode = document.getElementById('tsugumi')?.shadowRoot || document
  const floorEls = rootNode.querySelectorAll<HTMLElement>('.tsu-thread-panel .floor-card')
  if (floorEls.length === 0) {
    currentFloorIndex.value = 0
    return
  }

  const probeY = Math.min(220, window.innerHeight * 0.34)
  let activeIdx = 0
  for (let i = 0; i < floorEls.length; i++) {
    const rect = floorEls[i].getBoundingClientRect()
    if (rect.top <= probeY) {
      activeIdx = i + 1
    }
    else {
      break
    }
  }
  currentFloorIndex.value = activeIdx
}

function onWindowScroll() {
  if (scrollRaf)
    return
  scrollRaf = requestAnimationFrame(updateReadingProgress)
}

onMounted(() => {
  window.addEventListener('scroll', onWindowScroll, { passive: true })
  updateReadingProgress()
})

onUnmounted(() => {
  window.removeEventListener('scroll', onWindowScroll)
  if (scrollRaf)
    cancelAnimationFrame(scrollRaf)
})

watch(
  () => [data.value?.url, data.value?.floors.length],
  () => {
    requestAnimationFrame(updateReadingProgress)
  },
)

function onBodyClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  const mask = target?.closest('.tsu-text-mask') as HTMLElement | null
  if (mask) {
    mask.classList.toggle('is-revealed')
  }
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function scrollToBottom() {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
}

function openReplyDrawer() {
  threadPanelRef.value?.openMainComposer()
}
</script>

<template>
  <section v-if="data" class="tsu-topic-page">
    <div class="topic-stage">
      <!-- ==================== 居中阅读与讨论主流 ==================== -->
      <div class="topic-main-col">
        <!-- 顶部轻量面包屑与上下文导航 -->
        <div class="topic-crumb-bar">
          <div class="crumb-left">
            <a
              v-if="data.parentContext"
              :href="data.parentContext.url"
              class="back-parent-pill tsu-pressable"
            >
              <ArrowLeft :size="13" />
              <img
                v-if="data.parentContext.cover"
                :src="data.parentContext.cover"
                :alt="data.parentContext.title"
                class="parent-mini-ico"
              >
              <span>{{ data.parentContext.title }}</span>
            </a>
            <span class="kind-pill">{{ kindLabel }}</span>
            <a
              v-for="lnk in (data.parentContext?.extraLinks || []).slice(0, 2)"
              :key="lnk.href"
              :href="lnk.href"
              class="crumb-sub-link"
            >
              {{ lnk.label }}
            </a>
            <span v-if="store.topicLoading" class="inline-loading">
              <Loader2 :size="13" class="spin" /> 同步中...
            </span>
          </div>

          <div v-if="data.kind === 'ep' && (prevEp || nextEp)" class="ep-step-pills">
            <a v-if="prevEp" :href="prevEp.url" class="step-pill" :title="`${prevEp.code} ${prevEp.title}`">
              <ChevronLeft :size="14" />
              <span>{{ prevEp.code }}</span>
            </a>
            <a v-if="nextEp" :href="nextEp.url" class="step-pill" :title="`${nextEp.code} ${nextEp.title}`">
              <span>{{ nextEp.code }}</span>
              <ChevronRight :size="14" />
            </a>
          </div>
        </div>

        <!-- 主贴 / 单集题头 / 日志正文（编辑流排版，弱化重边框） -->
        <article class="lead-article" :class="`is-${data.kind}`">
          <header class="la-header">
            <h1 class="la-title">
              {{ data.title }}
            </h1>
            <p v-if="data.subtitle && data.kind === 'ep'" class="la-subtitle">
              {{ data.subtitle }}
            </p>

            <!-- 楼主 / 日志作者行 + 时间与标签 -->
            <div class="la-byline-row">
              <div v-if="data.author" class="op-author-bar">
                <a :href="data.author.url" class="op-avatar">
                  <img v-if="data.author.avatar" :src="data.author.avatar" :alt="data.author.name">
                  <div v-else class="op-avatar-fallback" />
                </a>
                <div class="op-info">
                  <div class="op-name-line">
                    <a :href="data.author.url" class="op-name">{{ data.author.name }}</a>
                    <span class="op-role-tag">{{ opBadgeWord }}</span>
                    <span v-if="data.publishedAt" class="op-time tsu-tabular">
                      · {{ data.publishedAt }}
                    </span>
                  </div>
                  <small v-if="data.author.sign" class="op-sign">{{ data.author.sign }}</small>
                </div>
              </div>

              <div class="la-byline-right">
                <span v-if="!data.author && data.publishedAt" class="meta-chip tsu-tabular">
                  <Clock :size="12" />
                  {{ data.publishedAt }}
                </span>
                <span v-if="data.readingMeta" class="meta-chip">
                  <BookOpen v-if="data.kind === 'blog'" :size="12" />
                  <Film v-else :size="12" />
                  {{ data.readingMeta }}
                </span>
                <button
                  v-if="data.editUrl"
                  type="button"
                  class="op-edit-btn tsu-pressable"
                  :title="data.kind === 'blog' ? '编辑日志' : '编辑主贴'"
                  @click="store.openEditModal({ editUrl: data.editUrl, label: data.kind === 'blog' ? '编辑日志' : '编辑主题', scope: 'topic', pageUrl: data.url })"
                >
                  <Pencil :size="13" />
                  <span>编辑</span>
                </button>
              </div>
            </div>

            <div v-if="data.tags.length > 0" class="la-tags-row">
              <a
                v-for="tg in data.tags"
                :key="tg.name"
                :href="tg.href || undefined"
                class="tag-chip"
              >
                <Hash :size="11" />
                {{ tg.name }}
              </a>
            </div>
          </header>

          <!-- 主贴或日志正文 -->
          <div
            v-if="data.bodyHtml"
            class="lead-rich-body"
            :class="{ 'is-blog-prose': data.kind === 'blog' }"
            @click="onBodyClick"
            v-html="data.bodyHtml"
          />

          <!-- 主贴贴贴反应胶囊 -->
          <div v-if="data.kind !== 'ep'" class="la-foot-actions">
            <TopicLikeBar
              :likes="data.opLikes"
              :like-target="data.opLikeTarget"
              size="lg"
            />
          </div>
        </article>

        <!-- 单集讨论专属：横向紧凑章节快速切换条 -->
        <div v-if="data.sideEpisodes.length > 0" class="inline-strip-bar">
          <div class="isb-head">
            <span>章节切换</span>
            <small class="tsu-tabular">共 {{ data.sideEpisodes.length }} 话</small>
          </div>
          <div class="ep-pill-scroller tsu-scroll-thin">
            <a
              v-for="ep in data.sideEpisodes"
              :key="ep.id"
              :href="ep.url"
              class="ep-inline-pill"
              :class="[`st-${ep.status}`, { 'is-active': ep.active }]"
              :title="`${ep.code} ${ep.title}`"
            >
              <i class="ep-dot" />
              <span class="tsu-tabular">{{ ep.code }}</span>
            </a>
          </div>
        </div>

        <!-- 日志长评专属：横向关联条目卡片带 -->
        <div v-if="data.relatedSubjects.length > 0" class="inline-strip-bar">
          <div class="isb-head">
            <span>本文关联条目</span>
          </div>
          <div class="rel-sub-row">
            <a
              v-for="rs in data.relatedSubjects"
              :key="rs.id"
              :href="rs.url"
              class="rel-sub-chip"
            >
              <img v-if="rs.cover" :src="rs.cover" :alt="rs.title" loading="lazy">
              <div class="rsi-meta">
                <strong>{{ rs.title }}</strong>
                <small v-if="rs.subtitle">{{ rs.subtitle }}</small>
              </div>
            </a>
          </div>
        </div>

        <!-- 楼层讨论与楼中楼面板 + Discourse 底部抽屉回复台 -->
        <CommentThreadPanel
          ref="threadPanelRef"
          scope="topic"
          :page-url="data.url"
          :floors="data.floors"
          :reply-form="data.replyForm"
          :op-label="opBadgeWord"
          :title="data.kind === 'ep' ? '单集吐槽' : data.kind === 'blog' ? '读者评论' : '全部回应'"
        />
      </div>

      <!-- ==================== 右侧 Discourse 随行时间线进度轨 ==================== -->
      <aside class="topic-timeline-rail" aria-label="讨论进度与快捷操作">
        <div class="timeline-sticky">
          <button type="button" class="tl-cap-btn" @click="scrollToTop">
            主贴
          </button>

          <div class="tl-track-wrap">
            <div class="tl-track">
              <div
                class="tl-thumb"
                :style="{ top: `${Math.round(scrollRatio * 100)}%` }"
              />
            </div>
            <div class="tl-counter tsu-tabular">
              <strong v-if="threadStats.floors > 0">
                {{ currentFloorIndex > 0 ? `#${currentFloorIndex}` : 'OP' }} / {{ threadStats.floors }}
              </strong>
              <strong v-else>OP</strong>
              <span>{{ threadStats.total }} 回应</span>
              <span class="tl-people"><Users :size="11" /> {{ threadStats.participants }}</span>
            </div>
          </div>

          <button
            v-if="threadStats.floors > 0"
            type="button"
            class="tl-cap-btn"
            @click="scrollToBottom"
          >
            最新
          </button>

          <div class="tl-actions">
            <button
              v-if="data.replyForm.canReply || store.isDevMock"
              type="button"
              class="tl-btn primary tsu-pressable"
              @click="openReplyDrawer"
            >
              <MessageSquarePlus :size="14" />
              <span>回复</span>
            </button>
            <button
              type="button"
              class="tl-btn tsu-pressable"
              title="回到顶部"
              @click="scrollToTop"
            >
              <ArrowUp :size="14" />
              <span>顶部</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  </section>

  <section v-else class="topic-loading-empty">
    <Loader2 :size="22" class="spin" />
    <span>正在展开讨论串...</span>
  </section>
</template>

<style scoped>
.tsu-topic-page {
  width: 100%;
  padding-bottom: 48px;
}

/* 居中阅读舞台：主阅读列居中（820px），右侧仅留紧凑随行时间线轨（148px） */
.topic-stage {
  max-width: 1020px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 820px) 148px;
  justify-content: center;
  gap: 36px;
  align-items: start;
}

@media (max-width: 1060px) {
  .topic-stage {
    max-width: 820px;
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .topic-timeline-rail {
    display: none;
  }
}

.topic-main-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 顶部面包屑与单集切集栏 */
.topic-crumb-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.crumb-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.back-parent-pill {
  height: 30px;
  padding: 0 11px 0 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-text-1);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.back-parent-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.parent-mini-ico {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
}

.kind-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 700;
}

.crumb-sub-link {
  font-size: 12px;
  color: var(--tsu-text-3);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

.crumb-sub-link:hover {
  color: var(--tsu-primary-ink);
  background: var(--tsu-surface-subtle);
}

.inline-loading {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.ep-step-pills {
  display: flex;
  gap: 6px;
}

.step-pill {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 640;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.step-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

/* 主贴 / 日志正文（轻盈编辑流，去掉厚重外框） */
.lead-article {
  padding: 6px 0 24px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.la-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.la-title {
  font-size: 26px;
  font-weight: 820;
  line-height: 1.3;
  letter-spacing: -0.02em;
  color: var(--tsu-text-1);
}

@media (max-width: 640px) {
  .la-title {
    font-size: 21px;
  }
}

.la-subtitle {
  margin-top: -6px;
  font-family: var(--tsu-font-jp);
  font-size: 13.5px;
  color: var(--tsu-text-3);
}

.la-byline-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.op-author-bar {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.op-avatar img,
.op-avatar-fallback {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
  flex-shrink: 0;
}

.op-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.op-name-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.op-name {
  font-size: 14px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.op-name:hover {
  color: var(--tsu-primary-ink);
}

.op-role-tag {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 700;
}

.op-time {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.op-sign {
  font-size: 12px;
  color: var(--tsu-text-3);
  max-width: 440px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.la-byline-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.op-edit-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 640;
  color: var(--tsu-text-2);
}

.op-edit-btn:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.la-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.tag-chip:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 主贴与日志富文本正文排版 */
.lead-rich-body {
  font-size: 15px;
  line-height: 1.8;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.lead-rich-body.is-blog-prose {
  font-size: 15.5px;
  line-height: 1.9;
}

.lead-rich-body :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.lead-rich-body :deep(img.smile) {
  display: inline-block;
  vertical-align: middle;
  max-height: 22px;
  margin: 0 2px;
}

.lead-rich-body :deep(img:not(.smile)) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 12px 0;
  border-radius: var(--radius-md);
}

.lead-rich-body :deep(.quote),
.lead-rich-body :deep(blockquote) {
  margin: 10px 0;
  padding: 10px 14px;
  border-left: 3px solid var(--tsu-primary);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 13.5px;
}

.lead-rich-body :deep(.tsu-text-mask) {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.lead-rich-body :deep(.tsu-text-mask:hover),
.lead-rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.la-foot-actions {
  padding-top: 2px;
}

/* 章节切换条 / 关联条目条 */
.inline-strip-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--tsu-border);
}

.isb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-text-2);
}

.isb-head small {
  font-weight: 500;
  color: var(--tsu-text-3);
}

.ep-pill-scroller {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.ep-inline-pill {
  flex-shrink: 0;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.ep-inline-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.ep-inline-pill.is-active {
  background: var(--tsu-primary-soft);
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.ep-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tsu-text-3);
}

.ep-inline-pill.st-watched .ep-dot {
  background: var(--tsu-primary);
}

.ep-inline-pill.st-air .ep-dot {
  background: #3b82f6;
}

.rel-sub-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rel-sub-chip {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 6px 10px 6px 6px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  max-width: 260px;
}

.rel-sub-chip:hover {
  border-color: var(--tsu-primary);
}

.rel-sub-chip img {
  width: 32px;
  height: 44px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
}

.rsi-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rsi-meta strong {
  font-size: 12.5px;
  font-weight: 680;
  color: var(--tsu-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rsi-meta small {
  font-size: 11px;
  color: var(--tsu-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ==================== 右侧 Discourse 随行时间线进度轨 ==================== */
.topic-timeline-rail {
  position: relative;
  height: 100%;
}

.timeline-sticky {
  position: sticky;
  top: 92px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding-left: 6px;
}

.tl-cap-btn {
  font-size: 11.5px;
  font-weight: 640;
  color: var(--tsu-text-3);
  padding: 2px 0;
}

.tl-cap-btn:hover {
  color: var(--tsu-primary-ink);
}

.tl-track-wrap {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 148px;
}

.tl-track {
  position: relative;
  width: 2px;
  height: 100%;
  border-radius: 999px;
  background: color-mix(in srgb, var(--tsu-border) 90%, transparent);
}

.tl-thumb {
  position: absolute;
  left: -2px;
  width: 6px;
  height: 30px;
  border-radius: 999px;
  background: var(--tsu-primary);
  transform: translateY(-50%);
  transition: top 0.14s ease-out;
}

.tl-counter {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.tl-counter strong {
  font-size: 14px;
  font-weight: 760;
  color: var(--tsu-text-1);
}

.tl-people {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
}

.tl-actions {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 100%;
}

.tl-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12.5px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.tl-btn:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.tl-btn.primary {
  background: var(--tsu-primary);
  border-color: var(--tsu-primary);
  color: #fff;
}

.tl-btn.primary:hover {
  filter: brightness(1.05);
  color: #fff;
}

.topic-loading-empty {
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--tsu-text-3);
  font-size: 13.5px;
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
