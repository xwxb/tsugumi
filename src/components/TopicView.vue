<script setup lang="ts">
/**
 * P3 独立单集讨论楼、小组/条目话题帖与日志长评页 (`TopicView.vue`)
 *
 * 覆盖四大阅读与讨论独立路由：
 * 1. `/ep/:id`（及 `/subject/ep/:id`）：单集信息与简介 + 右侧同条目章节快速切换目录（一键跳上一话/下一话看吐槽）+ 单集吐槽楼；
 * 2. `/group/topic/:id`：小组面包屑 + 楼主主贴富文本 + 贴贴反应 + 楼中楼讨论；
 * 3. `/subject/topic/:id`：关联条目侧栏名片 + 考据主贴 + 楼中楼讨论；
 * 4. `/blog/:id`：专栏级长评排版 + 阅读时长/标签 + 关联条目卡片墙 + 读者评论楼。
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
import { computed } from 'vue'
import CommentThreadPanel from '~/components/CommentThreadPanel.vue'
import TopicLikeBar from '~/components/TopicLikeBar.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const data = computed(() => store.activeTopicPage)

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

function scrollToComposer() {
  const rootNode = document.getElementById('tsugumi')?.shadowRoot || document
  const box = rootNode.getElementById('tsu-main-reply-box')
  box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
</script>

<template>
  <section v-if="data" class="tsu-topic-page">
    <!-- 顶部面包屑导航栏 -->
    <div class="topic-crumb-bar">
      <div class="crumb-left">
        <a
          v-if="data.parentContext"
          :href="data.parentContext.url"
          class="back-parent-pill tsu-pressable"
        >
          <ArrowLeft :size="13" />
          <span>{{ data.parentContext.title }}</span>
        </a>
        <span class="kind-pill">{{ kindLabel }}</span>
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

    <div class="topic-grid">
      <!-- ==================== 左侧主阅读与讨论流 ==================== -->
      <div class="topic-main-col">
        <!-- 主贴 / 单集题头 / 日志正文卡片 -->
        <article class="lead-article-card" :class="`is-${data.kind}`">
          <header class="la-header">
            <h1 class="la-title">
              {{ data.title }}
            </h1>
            <p v-if="data.subtitle && data.kind === 'ep'" class="la-subtitle">
              {{ data.subtitle }}
            </p>

            <div v-if="data.publishedAt || data.readingMeta || data.tags.length > 0" class="la-meta-row">
              <span v-if="data.publishedAt" class="meta-chip tsu-tabular">
                <Clock :size="12" />
                {{ data.publishedAt }}
              </span>
              <span v-if="data.readingMeta" class="meta-chip">
                <BookOpen v-if="data.kind === 'blog'" :size="12" />
                <Film v-else :size="12" />
                {{ data.readingMeta }}
              </span>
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

            <!-- 楼主 / 日志作者抬头 -->
            <div v-if="data.author" class="op-author-bar">
              <a :href="data.author.url" class="op-avatar">
                <img v-if="data.author.avatar" :src="data.author.avatar" :alt="data.author.name">
                <div v-else class="op-avatar-fallback" />
              </a>
              <div class="op-info">
                <div class="op-name-line">
                  <a :href="data.author.url" class="op-name">{{ data.author.name }}</a>
                  <span class="op-role-tag">{{ opBadgeWord }}</span>
                </div>
                <small v-if="data.author.sign" class="op-sign">{{ data.author.sign }}</small>
              </div>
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
          <TopicLikeBar
            v-if="data.kind !== 'ep'"
            :likes="data.opLikes"
            :like-target="data.opLikeTarget"
            size="lg"
          />
        </article>

        <!-- 楼层讨论与楼中楼面板 -->
        <CommentThreadPanel
          scope="topic"
          :page-url="data.url"
          :floors="data.floors"
          :reply-form="data.replyForm"
          :op-label="opBadgeWord"
          :title="data.kind === 'ep' ? '单集吐槽楼' : data.kind === 'blog' ? '读者评论' : '全部回应'"
        />
      </div>

      <!-- ==================== 右侧 Sticky 上下文导航轨 ==================== -->
      <aside class="topic-side-rail">
        <!-- 1. 所属条目 / 小组 / 作者名片卡 -->
        <div v-if="data.parentContext" class="side-card context-card">
          <a :href="data.parentContext.url" class="ctx-hero">
            <img
              v-if="data.parentContext.cover"
              :src="data.parentContext.cover"
              :alt="data.parentContext.title"
              :class="{ 'is-poster': data.parentContext.kind === 'subject' }"
            >
            <div class="ctx-titles">
              <span class="ctx-kicker">
                {{ data.parentContext.kind === 'subject' ? '所属条目' : data.parentContext.kind === 'group' ? '所属小组' : '专栏作者' }}
              </span>
              <strong>{{ data.parentContext.title }}</strong>
              <small v-if="data.parentContext.subtitle">{{ data.parentContext.subtitle }}</small>
            </div>
          </a>

          <div v-if="data.parentContext.extraLinks.length > 0" class="ctx-links">
            <a
              v-for="lnk in data.parentContext.extraLinks"
              :key="lnk.href"
              :href="lnk.href"
              class="ctx-link-btn"
            >
              {{ lnk.label }}
            </a>
          </div>
        </div>

        <!-- 2. 单集讨论专属：同条目全章节秒切目录 (`sideEpisodes`) -->
        <div v-if="data.sideEpisodes.length > 0" class="side-card side-ep-card">
          <div class="sc-head">
            <span>本条目其他章节</span>
            <small class="tsu-tabular">共 {{ data.sideEpisodes.length }} 话</small>
          </div>

          <div class="side-ep-list tsu-scroll-thin">
            <a
              v-for="ep in data.sideEpisodes"
              :key="ep.id"
              :href="ep.url"
              class="side-ep-row"
              :class="[`st-${ep.status}`, { 'is-active': ep.active }]"
            >
              <i class="ep-dot" />
              <span class="ep-code tsu-tabular">{{ ep.code }}</span>
              <span class="ep-name">{{ ep.title }}</span>
            </a>
          </div>
        </div>

        <!-- 3. 日志长评专属：关联条目卡片墙 (`relatedSubjects`) -->
        <div v-if="data.relatedSubjects.length > 0" class="side-card">
          <div class="sc-head">
            <span>本文关联条目</span>
          </div>
          <div class="rel-sub-stack">
            <a
              v-for="rs in data.relatedSubjects"
              :key="rs.id"
              :href="rs.url"
              class="rel-sub-item"
            >
              <img v-if="rs.cover" :src="rs.cover" :alt="rs.title" loading="lazy">
              <div class="rsi-meta">
                <strong>{{ rs.title }}</strong>
                <small v-if="rs.subtitle">{{ rs.subtitle }}</small>
              </div>
            </a>
          </div>
        </div>

        <!-- 4. 讨论热度统计与快捷电梯 -->
        <div class="side-card nav-helper-card">
          <div class="stats-trio tsu-tabular">
            <div>
              <strong>{{ threadStats.floors }}</strong>
              <small>主楼层</small>
            </div>
            <div>
              <strong>{{ threadStats.total }}</strong>
              <small>总回应</small>
            </div>
            <div>
              <strong>{{ threadStats.participants }}</strong>
              <small><Users :size="11" /> 参与</small>
            </div>
          </div>

          <div class="elevator-btns">
            <button
              v-if="data.replyForm.canReply || store.isDevMock"
              type="button"
              class="elev-btn primary tsu-pressable"
              @click="scrollToComposer"
            >
              <MessageSquarePlus :size="13" />
              <span>写回复</span>
            </button>
            <button type="button" class="elev-btn tsu-pressable" @click="scrollToTop">
              <ArrowUp :size="13" />
              <span>回顶部</span>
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
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 680;
  color: var(--tsu-text-1);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.back-parent-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.kind-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 720;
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
  height: 30px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.step-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

/* 主网格：左侧阅读讨论流 + 右侧上下文轨 */
.topic-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 284px;
  gap: 24px;
  align-items: start;
}

@media (max-width: 1024px) {
  .topic-grid {
    grid-template-columns: 1fr;
  }
}

.topic-main-col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 主贴 / 日志正文卡片 */
.lead-article-card {
  padding: 22px 26px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

@media (max-width: 640px) {
  .lead-article-card {
    padding: 16px 18px;
  }
}

.la-title {
  font-size: 24px;
  font-weight: 820;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--tsu-text-1);
}

.la-subtitle {
  margin-top: 4px;
  font-family: var(--tsu-font-jp);
  font-size: 13.5px;
  color: var(--tsu-text-3);
}

.la-meta-row {
  margin-top: 10px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-chip,
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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

.op-author-bar {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 11px;
}

.op-avatar img,
.op-avatar-fallback {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
}

.op-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.op-name-line {
  display: flex;
  align-items: center;
  gap: 7px;
}

.op-name {
  font-size: 14px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.op-role-tag {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 720;
}

.op-sign {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.op-edit-btn {
  margin-left: auto;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.op-edit-btn:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

/* 主贴与日志富文本排版 */
.lead-rich-body {
  font-size: 14.5px;
  line-height: 1.78;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.lead-rich-body.is-blog-prose {
  font-size: 15px;
  line-height: 1.86;
}

.lead-rich-body :deep(p) {
  margin-bottom: 12px;
}

.lead-rich-body :deep(p:last-child) {
  margin-bottom: 0;
}

.lead-rich-body :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.lead-rich-body :deep(.tsu-bgm-smile) {
  display: inline-block;
  vertical-align: text-bottom;
  max-height: 28px;
  margin: 0 2px;
}

.lead-rich-body :deep(.tsu-rich-img) {
  display: block;
  max-width: 100%;
  max-height: 560px;
  height: auto;
  margin: 12px 0;
  border-radius: var(--radius-lg);
  border: 1px solid var(--tsu-border);
}

.lead-rich-body :deep(.quote),
.lead-rich-body :deep(blockquote) {
  margin: 12px 0;
  padding: 10px 15px;
  border-left: 3.5px solid var(--tsu-primary);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: var(--tsu-surface-subtle);
  font-size: 13.5px;
  color: var(--tsu-text-2);
}

.lead-rich-body :deep(.tsu-text-mask) {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.lead-rich-body :deep(q::before),
.lead-rich-body :deep(q::after) {
  content: none;
}

.lead-rich-body :deep(.tsu-text-mask *) {
  color: inherit !important;
}

.lead-rich-body :deep(.tsu-text-mask:hover),
.lead-rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

/* ==================== 右侧上下文侧栏 ==================== */
.topic-side-rail {
  position: sticky;
  top: 22px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (max-width: 1024px) {
  .topic-side-rail {
    position: static;
  }
}

.side-card {
  padding: 14px 15px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.ctx-hero {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ctx-hero img {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.ctx-hero img.is-poster {
  width: 54px;
  height: 74px;
  border-radius: 9px;
}

.ctx-titles {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ctx-kicker {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--tsu-primary-ink);
}

.ctx-titles strong {
  font-size: 14px;
  line-height: 1.3;
  color: var(--tsu-text-1);
}

.ctx-titles small {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ctx-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ctx-link-btn {
  flex: 1;
  min-width: 100px;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11.5px;
  font-weight: 650;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ctx-link-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 同条目章节列表 */
.sc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 740;
}

.sc-head small {
  font-size: 11px;
  font-weight: 500;
  color: var(--tsu-text-3);
}

.side-ep-list {
  max-height: 340px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.side-ep-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: var(--radius-md);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.side-ep-row:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.side-ep-row.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 720;
}

.ep-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--tsu-border);
}

.side-ep-row.st-watched .ep-dot {
  background: var(--tsu-primary);
}

.side-ep-row.st-na {
  opacity: 0.5;
}

.ep-code {
  flex-shrink: 0;
  font-weight: 660;
}

.ep-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 日志关联条目 */
.rel-sub-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rel-sub-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
}

.rel-sub-item img {
  width: 40px;
  height: 54px;
  border-radius: 6px;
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
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rsi-meta small {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 讨论统计与电梯按钮 */
.stats-trio {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  text-align: center;
}

.stats-trio div {
  padding: 7px 4px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stats-trio strong {
  font-size: 15px;
  font-weight: 780;
  color: var(--tsu-text-1);
}

.stats-trio small {
  font-size: 11px;
  color: var(--tsu-text-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
}

.elevator-btns {
  display: flex;
  gap: 7px;
}

.elev-btn {
  flex: 1;
  height: 32px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.elev-btn.primary {
  background: var(--tsu-primary);
  color: #fff;
}

.topic-loading-empty {
  min-height: 48vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--tsu-text-3);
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
