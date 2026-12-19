<script setup lang="ts">
/**
 * 超展开双栏阅读工作台 (`RakuenView.vue`)
 *
 * 覆盖路由：`/rakuen` · `/rakuen/topiclist`（含 `?type=group|my_group|subject|ep|mono&filter=...`）
 *
 * 交互与空间结构：
 * - 顶栏过滤器：主分类（全部 / 小组 / 条目 / 章节 / 人物）+ 上下文二级胶囊（全部小组·已加入·我发表·我回复 / 虚拟角色·现实人物）+ 页内即时关键词搜索 + 热议过滤 (`+10`) + 手动刷新；
 * - 左侧实时电波流：独立滚动窗口（首屏渲染 60 条，支持一键展开全部 300 条），彩色语义角标区分小组/章节/条目/角色/人物/日志；
 * - 右侧沉浸阅读与回帖台：点选左侧任意讨论即刻在右侧展开主楼正文/人物摘要与完整 `CommentThreadPanel`（只看楼主、防剧透黑幕、贴贴、电视娘表情回帖），并提供「独立页面打开 ↗」直达链接。
 */
import {
  ArrowUpRight,
  Flame,
  Loader2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import CommentThreadPanel from '~/components/CommentThreadPanel.vue'
import TopicLikeBar from '~/components/TopicLikeBar.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type {
  MonoPageData,
  RakuenItemKind,
  RakuenTopicItem,
  TopicPageData,
} from '~/types/bangumi'

const store = useTsugumiStore()

const keyword = ref('')
const hotOnly = ref(false)
const visibleLimit = ref(60)
const selectedKey = ref('')
const readerLoading = ref(false)
const readerError = ref('')
const readerTargetKind = ref<'topic' | 'mono' | ''>('')
const readerPageUrl = ref('')
const revealedOpMasks = reactive<Record<string, boolean>>({})

const pageData = computed(() => store.activeRakuenPage)
const activeType = computed(() => pageData.value?.filterState.type || 'all')
const activeSubFilter = computed(() => pageData.value?.filterState.filter || '')

const readerTopic = computed<TopicPageData | null>(() => {
  if (readerTargetKind.value !== 'topic' || !readerPageUrl.value)
    return null
  return store.topicCache[readerPageUrl.value] || null
})

const readerMono = computed<MonoPageData | null>(() => {
  if (readerTargetKind.value !== 'mono' || !readerPageUrl.value)
    return null
  return store.monoCache[readerPageUrl.value] || null
})

const isGroupStream = computed(() => activeType.value === 'group' || activeType.value === 'my_group')
const isMonoStream = computed(() => activeType.value === 'mono')

const primaryTabs = [
  { id: 'all', label: '全部动态', href: '/rakuen/topiclist' },
  { id: 'group', label: '小组讨论', href: '/rakuen/topiclist?type=group' },
  { id: 'subject', label: '条目讨论', href: '/rakuen/topiclist?type=subject' },
  { id: 'ep', label: '章节剧集', href: '/rakuen/topiclist?type=ep' },
  { id: 'mono', label: '角色人物', href: '/rakuen/topiclist?type=mono' },
] as const

const groupSubTabs = [
  { id: 'group:', label: '全部小组', href: '/rakuen/topiclist?type=group' },
  { id: 'my_group:', label: '已加入小组', href: '/rakuen/topiclist?type=my_group' },
  { id: 'my_group:topic', label: '我发表的', href: '/rakuen/topiclist?type=my_group&filter=topic' },
  { id: 'my_group:reply', label: '我回复的', href: '/rakuen/topiclist?type=my_group&filter=reply' },
] as const

const monoSubTabs = [
  { id: 'mono:', label: '全部人物', href: '/rakuen/topiclist?type=mono' },
  { id: 'mono:character', label: '虚拟角色', href: '/rakuen/topiclist?type=mono&filter=character' },
  { id: 'mono:person', label: '现实人物', href: '/rakuen/topiclist?type=mono&filter=person' },
] as const

const KIND_BADGE: Record<RakuenItemKind, { label: string, tone: string }> = {
  group: { label: '小组', tone: 'group' },
  ep: { label: '章节', tone: 'ep' },
  subject: { label: '条目', tone: 'subject' },
  crt: { label: '角色', tone: 'mono' },
  prsn: { label: '人物', tone: 'mono' },
  blog: { label: '日志', tone: 'blog' },
}

const filteredItems = computed(() => {
  const list = pageData.value?.items || []
  const kw = keyword.value.trim().toLowerCase()
  return list.filter((it) => {
    if (hotOnly.value && it.replies < 10)
      return false
    if (kw) {
      const hay = `${it.title} ${it.sourceTitle}`.toLowerCase()
      if (!hay.includes(kw))
        return false
    }
    return true
  })
})

const displayedItems = computed(() => {
  return filteredItems.value.slice(0, visibleLimit.value)
})

const remainingCount = computed(() => {
  return Math.max(0, filteredItems.value.length - visibleLimit.value)
})

const selectedItem = computed<RakuenTopicItem | null>(() => {
  const all = pageData.value?.items || []
  return all.find(it => it.uidKey === selectedKey.value) || null
})

function switchStream(href: string) {
  visibleLimit.value = 60
  store.navigateTo(href)
}

async function refreshCurrentStream() {
  await store.loadRakuenStream(store.currentRakuenUrl || '/rakuen/topiclist', true)
}

async function selectTopicItem(item: RakuenTopicItem) {
  selectedKey.value = item.uidKey
  readerError.value = ''
  readerLoading.value = true
  const reqKey = item.uidKey
  try {
    const res = await store.loadRakuenReaderTarget(item)
    if (selectedKey.value !== reqKey)
      return
    readerTargetKind.value = res.kind
    readerPageUrl.value = res.pageUrl
  }
  catch (err: any) {
    if (selectedKey.value === reqKey) {
      readerError.value = err?.message || '读取讨论内容失败，可点击右上角在独立页打开'
    }
  }
  finally {
    if (selectedKey.value === reqKey) {
      readerLoading.value = false
    }
  }
}

// 列表就绪或切换频道过滤后，若当前未选中有效项则自动选中首条
watch(
  filteredItems,
  (list) => {
    if (list.length === 0)
      return
    const stillVisible = list.some(it => it.uidKey === selectedKey.value)
    if (!selectedKey.value || !stillVisible) {
      selectTopicItem(list[0])
    }
  },
  { immediate: true },
)

function onOpBodyClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target)
    return
  const mask = target.closest('.tsu-text-mask') as HTMLElement | null
  if (mask) {
    mask.classList.toggle('is-revealed')
    revealedOpMasks[selectedKey.value] = true
  }
}

function handleFeedScroll(e: Event) {
  const el = e.target as HTMLElement | null
  if (!el || remainingCount.value <= 0)
    return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 180) {
    visibleLimit.value += 80
  }
}
</script>

<template>
  <section class="tsu-rakuen">
    <!-- 顶部超展开单行控制栏 -->
    <header class="rk-toolbar">
      <div class="rk-bar-left">
        <div class="rk-brand">
          <Sparkles :size="14" class="rk-ico" />
          <h1>超展开</h1>
        </div>

        <nav class="rk-primary-tabs" aria-label="超展开主分类">
          <button
            v-for="tab in primaryTabs"
            :key="tab.id"
            type="button"
            class="rk-tab-btn"
            :class="{
              'is-active': tab.id === 'group' ? isGroupStream : activeType === tab.id,
            }"
            @click="switchStream(tab.href)"
          >
            {{ tab.label }}
          </button>
        </nav>
      </div>

      <div class="rk-bar-right">
        <div class="rk-search-input">
          <Search :size="13" class="s-ico" />
          <input
            v-model="keyword"
            type="text"
            placeholder="搜索讨论..."
          >
          <button v-if="keyword" type="button" class="clear-btn" @click="keyword = ''">
            <X :size="12" />
          </button>
        </div>

        <button
          type="button"
          class="rk-hot-toggle tsu-pressable"
          :class="{ 'is-active': hotOnly }"
          title="仅看热议（10+ 回复）"
          aria-label="仅看热议"
          @click="hotOnly = !hotOnly"
        >
          <Flame :size="14" />
        </button>
      </div>
    </header>

    <!-- 双栏主工作区 -->
    <div class="rk-workbench">
      <!-- 左栏：实时讨论流 -->
      <aside class="rk-feed-pane">
        <div class="feed-meta-head">
          <span class="feed-count tsu-tabular">
            {{ filteredItems.length }} 条讨论
          </span>
          <div class="feed-head-actions">
            <button
              type="button"
              class="rk-refresh-btn tsu-pressable"
              :disabled="store.rakuenLoading"
              title="刷新列表"
              aria-label="刷新列表"
              @click="refreshCurrentStream"
            >
              <RefreshCw :size="13" :class="{ spin: store.rakuenLoading }" />
            </button>
          </div>
        </div>

        <!-- 小组 / 人物二级筛选条（内嵌在左侧列表顶部，不撑爆顶栏） -->
        <div v-if="isGroupStream" class="rk-sub-bar">
          <button
            v-for="sub in groupSubTabs"
            :key="sub.id"
            type="button"
            class="rk-sub-chip"
            :class="{ 'is-active': `${activeType}:${activeSubFilter}` === sub.id }"
            @click="switchStream(sub.href)"
          >
            {{ sub.label }}
          </button>
        </div>
        <div v-else-if="isMonoStream" class="rk-sub-bar">
          <button
            v-for="sub in monoSubTabs"
            :key="sub.id"
            type="button"
            class="rk-sub-chip"
            :class="{ 'is-active': `${activeType}:${activeSubFilter}` === sub.id }"
            @click="switchStream(sub.href)"
          >
            {{ sub.label }}
          </button>
        </div>

        <div v-if="store.rakuenLoading && !pageData" class="feed-empty">
          <Loader2 :size="18" class="spin" />
          <span>正在加载讨论...</span>
        </div>
        <div v-else-if="filteredItems.length === 0" class="feed-empty">
          <span>当前筛选条件下暂无讨论</span>
        </div>

        <ul
          v-else
          class="rk-feed-list tsu-scroll-thin"
          @scroll.passive="handleFeedScroll"
        >
          <li
            v-for="item in displayedItems"
            :key="item.uidKey"
            class="rk-feed-item"
            :class="{ 'is-selected': selectedKey === item.uidKey }"
            @click="selectTopicItem(item)"
          >
            <div class="fi-avatar-col">
              <img v-if="item.avatar" :src="item.avatar" :alt="item.sourceTitle || item.title" loading="lazy">
              <div v-else class="fi-avatar-fallback">
                {{ KIND_BADGE[item.kind].label.slice(0, 1) }}
              </div>
            </div>

            <div class="fi-main">
              <div class="fi-title-line">
                <span class="fi-kind-tag" :data-tone="KIND_BADGE[item.kind].tone">
                  {{ KIND_BADGE[item.kind].label }}
                </span>
                <span class="fi-title" :title="item.title">{{ item.title }}</span>
              </div>

              <div class="fi-sub-line">
                <a
                  v-if="item.sourceTitle && item.sourceUrl"
                  :href="item.sourceUrl"
                  class="fi-source"
                  :title="item.sourceTitle"
                  @click.stop
                >
                  {{ item.sourceTitle }}
                </a>
                <span v-else-if="item.sourceTitle" class="fi-source">{{ item.sourceTitle }}</span>
                <span class="fi-time tsu-tabular">{{ item.time }}</span>
              </div>
            </div>

            <span class="fi-reply-pill tsu-tabular" :class="{ 'is-hot': item.replies >= 25 }">
              +{{ item.replies }}
            </span>
          </li>

          <li v-if="remainingCount > 0" class="feed-more-row">
            <button type="button" class="feed-more-btn" @click="visibleLimit += 100">
              继续展开剩余 {{ remainingCount }} 条讨论
            </button>
          </li>
        </ul>
      </aside>

      <!-- 右栏：沉浸讨论阅读与快捷回帖面板 -->
      <main class="rk-reader-pane tsu-scroll-thin">
        <div v-if="!selectedItem" class="reader-placeholder">
          <MessageSquare :size="26" />
          <p>从左侧选择一条讨论即可在此直接展开阅读与回帖</p>
        </div>

        <template v-else>
          <!-- 阅读器顶栏 -->
          <header class="reader-top-bar">
            <div class="rt-left">
              <span class="fi-kind-tag" :data-tone="KIND_BADGE[selectedItem.kind].tone">
                {{ KIND_BADGE[selectedItem.kind].label }}
              </span>
              <a
                v-if="selectedItem.sourceTitle && selectedItem.sourceUrl"
                :href="selectedItem.sourceUrl"
                class="rt-parent-link"
              >
                {{ selectedItem.sourceTitle }}
              </a>
              <span v-else-if="selectedItem.sourceTitle" class="rt-parent-text">
                {{ selectedItem.sourceTitle }}
              </span>
            </div>

            <div class="rt-actions">
              <a :href="selectedItem.canonicalUrl" class="rt-standalone-btn tsu-pressable">
                <span>独立页打开</span>
                <ArrowUpRight :size="13" />
              </a>
            </div>
          </header>

          <!-- 加载态 / 错误态 -->
          <div v-if="readerLoading" class="reader-loading">
            <Loader2 :size="20" class="spin" />
            <span>正在载入讨论楼层...</span>
          </div>

          <div v-else-if="readerError" class="reader-error">
            <p>{{ readerError }}</p>
            <a :href="selectedItem.canonicalUrl" class="rt-standalone-btn">前往独立页面查看 ↗</a>
          </div>

          <!-- A. 话题/章节/日志主楼 + 楼层面板 -->
          <div v-else-if="readerTargetKind === 'topic' && readerTopic" class="reader-content">
            <article class="reader-op-card">
              <h2 class="ro-title">
                {{ readerTopic.title || selectedItem.title }}
              </h2>
              <p v-if="readerTopic.subtitle" class="ro-subtitle">
                {{ readerTopic.subtitle }}
              </p>

              <!-- 楼主信息（小组/条目/日志帖） -->
              <div v-if="readerTopic.author" class="ro-author-bar">
                <a :href="readerTopic.author.url || `/user/${readerTopic.author.id}`" class="ro-avatar">
                  <img v-if="readerTopic.author.avatar" :src="readerTopic.author.avatar" :alt="readerTopic.author.name">
                </a>
                <div class="ro-author-meta">
                  <div class="ro-name-line">
                    <a :href="readerTopic.author.url || `/user/${readerTopic.author.id}`" class="ro-name">{{ readerTopic.author.name }}</a>
                    <span class="op-badge">{{ readerTopic.kind === 'blog' ? '作者' : '楼主' }}</span>
                    <span v-if="readerTopic.author.sign" class="ro-sign">{{ readerTopic.author.sign }}</span>
                  </div>
                  <div v-if="readerTopic.publishedAt || readerTopic.readingMeta" class="ro-time tsu-tabular">
                    <span v-if="readerTopic.publishedAt">{{ readerTopic.publishedAt }}</span>
                    <span v-if="readerTopic.publishedAt && readerTopic.readingMeta"> · </span>
                    <span v-if="readerTopic.readingMeta">{{ readerTopic.readingMeta }}</span>
                  </div>
                </div>
                <button
                  v-if="readerTopic.editUrl"
                  type="button"
                  class="ro-edit-btn tsu-pressable"
                  :title="readerTopic.kind === 'blog' ? '编辑日志' : '编辑主贴'"
                  @click="store.openEditModal({ editUrl: readerTopic.editUrl, label: readerTopic.kind === 'blog' ? '编辑日志' : '编辑主题', scope: 'topic', pageUrl: readerPageUrl })"
                >
                  <Pencil :size="13" />
                </button>
              </div>
              <div v-else-if="readerTopic.readingMeta" class="ro-ep-desc">
                {{ readerTopic.readingMeta }}
              </div>

              <!-- 主楼富文本正文 -->
              <div
                v-if="readerTopic.bodyHtml"
                class="ro-rich-body"
                @click="onOpBodyClick"
                v-html="readerTopic.bodyHtml"
              />

              <!-- 主楼贴贴反应胶囊 -->
              <TopicLikeBar
                v-if="readerTopic.kind !== 'ep'"
                :likes="readerTopic.opLikes"
                :like-target="readerTopic.opLikeTarget"
                size="lg"
              />

              <!-- 日志关联条目卡片 -->
              <div v-if="readerTopic.relatedSubjects.length > 0" class="ro-related-subs">
                <a
                  v-for="sub in readerTopic.relatedSubjects"
                  :key="sub.id"
                  :href="`/subject/${sub.id}`"
                  class="ro-sub-pill"
                >
                  <img v-if="sub.cover" :src="sub.cover" :alt="sub.title">
                  <span>关联《{{ sub.title }}》</span>
                </a>
              </div>
            </article>

            <CommentThreadPanel
              scope="topic"
              :page-url="readerPageUrl"
              :floors="readerTopic.floors"
              :reply-form="readerTopic.replyForm"
              :op-label="readerTopic.kind === 'blog' ? '作者' : '楼主'"
              title="全部回应"
            />
          </div>

          <!-- B. 角色 / 现实人物资料摘要 + 吐槽楼层面板 -->
          <div v-else-if="readerTargetKind === 'mono' && readerMono" class="reader-content">
            <article class="reader-mono-card">
              <img v-if="readerMono.portrait" :src="readerMono.portrait" :alt="readerMono.nameCn || readerMono.name" class="rm-portrait">
              <div class="rm-info">
                <div class="rm-head">
                  <h2 class="ro-title">
                    {{ readerMono.nameCn || readerMono.name }}
                  </h2>
                  <span v-if="readerMono.nameCn && readerMono.name && readerMono.nameCn !== readerMono.name" class="rm-jp">{{ readerMono.name }}</span>
                </div>
                <div v-if="readerMono.jobs.length > 0" class="rm-jobs">
                  <span v-for="jb in readerMono.jobs" :key="jb" class="rm-job-pill">{{ jb }}</span>
                </div>
                <p v-if="readerMono.summary" class="rm-summary">
                  {{ readerMono.summary }}
                </p>
              </div>
            </article>

            <CommentThreadPanel
              scope="mono"
              :page-url="readerPageUrl"
              :floors="readerMono.floors"
              :reply-form="readerMono.replyForm"
              title="角色与人物吐槽"
            />
          </div>
        </template>
      </main>
    </div>
  </section>
</template>

<style scoped>
.tsu-rakuen {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 顶部超展开单行控制栏 */
.rk-toolbar {
  padding: 8px 14px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: nowrap;
}

@media (max-width: 860px) {
  .rk-toolbar {
    flex-wrap: wrap;
  }
}

.rk-bar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.rk-bar-left::-webkit-scrollbar {
  display: none;
}

.rk-bar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.rk-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-right: 4px;
  flex-shrink: 0;
}

.rk-ico {
  color: var(--tsu-primary);
}

.rk-brand h1 {
  font-size: 14.5px;
  font-weight: 760;
  color: var(--tsu-text-1);
  white-space: nowrap;
}

.rk-primary-tabs {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  gap: 2px;
  flex-shrink: 0;
}

.rk-tab-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  font-weight: 590;
  color: var(--tsu-text-2);
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.rk-tab-btn:hover {
  color: var(--tsu-text-1);
}

.rk-tab-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 700;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.rk-sub-bar {
  padding: 6px 10px;
  border-bottom: 1px solid var(--tsu-border);
  background: color-mix(in srgb, var(--tsu-surface-subtle) 55%, transparent);
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.rk-sub-chip {
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  font-size: 11.5px;
  font-weight: 580;
  color: var(--tsu-text-3);
  background: transparent;
}

.rk-sub-chip:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.rk-sub-chip.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

.rk-search-input {
  width: 196px;
  height: 30px;
  padding: 0 8px 0 9px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  display: flex;
  align-items: center;
  gap: 6px;
}

.rk-search-input:focus-within {
  border-color: var(--tsu-primary);
  background: var(--tsu-surface);
}

.s-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.rk-search-input input {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.clear-btn {
  width: 18px;
  height: 18px;
  border-radius: var(--radius-sm);
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.rk-hot-toggle {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  display: inline-grid;
  place-items: center;
}

.rk-hot-toggle:hover {
  color: var(--tsu-text-1);
}

.rk-hot-toggle.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.feed-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.rk-refresh-btn {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--tsu-text-3);
  display: inline-grid;
  place-items: center;
}

.rk-refresh-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.spin {
  animation: spin 0.85s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 双栏主工作台 */
.rk-workbench {
  display: grid;
  grid-template-columns: 400px minmax(0, 1fr);
  gap: 16px;
  height: calc(100vh - 154px);
  min-height: 600px;
}

@media (max-width: 1040px) {
  .rk-workbench {
    grid-template-columns: 1fr;
    height: auto;
  }
}

/* 左侧实时电波列表 */
.rk-feed-pane {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.feed-meta-head {
  padding: 10px 14px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.feed-sync-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--tsu-primary-ink);
}

.feed-empty {
  flex: 1;
  padding: 40px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--tsu-text-3);
  font-size: 12.5px;
}

.rk-feed-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

@media (max-width: 1040px) {
  .rk-feed-list {
    max-height: 400px;
  }
}

.rk-feed-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.rk-feed-item:hover {
  background: var(--tsu-surface-subtle);
}

.rk-feed-item.is-selected {
  background: color-mix(in srgb, var(--tsu-primary) 11%, var(--tsu-surface));
  border-color: color-mix(in srgb, var(--tsu-primary) 38%, var(--tsu-border));
}

.fi-avatar-col {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.fi-avatar-col img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.fi-avatar-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-text-3);
}

.fi-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fi-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.fi-kind-tag {
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 700;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
}

.fi-kind-tag[data-tone="group"] {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.fi-kind-tag[data-tone="ep"] {
  background: rgba(59, 130, 246, 0.13);
  color: #2563eb;
}

:global(#tsu-app-root.dark) .fi-kind-tag[data-tone="ep"] {
  color: #60a5fa;
}

.fi-kind-tag[data-tone="subject"] {
  background: rgba(234, 179, 8, 0.15);
  color: #a16207;
}

:global(#tsu-app-root.dark) .fi-kind-tag[data-tone="subject"] {
  color: #facc15;
}

.fi-kind-tag[data-tone="mono"] {
  background: rgba(168, 85, 247, 0.13);
  color: #7e22ce;
}

:global(#tsu-app-root.dark) .fi-kind-tag[data-tone="mono"] {
  color: #c084fc;
}

.fi-kind-tag[data-tone="blog"] {
  background: rgba(236, 72, 153, 0.13);
  color: #be185d;
}

:global(#tsu-app-root.dark) .fi-kind-tag[data-tone="blog"] {
  color: #f472b6;
}

.fi-title {
  font-size: 13px;
  font-weight: 620;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fi-sub-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--tsu-text-3);
  min-width: 0;
}

.fi-source {
  color: var(--tsu-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fi-source:hover {
  color: var(--tsu-primary-ink);
}

.fi-time {
  flex-shrink: 0;
}

.fi-reply-pill {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
  font-weight: 660;
  flex-shrink: 0;
}

.fi-reply-pill.is-hot {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.feed-more-row {
  padding: 8px 4px;
}

.feed-more-btn {
  width: 100%;
  height: 32px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 600;
}

.feed-more-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 右侧阅读工作台 */
.rk-reader-pane {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.reader-placeholder,
.reader-loading,
.reader-error {
  flex: 1;
  min-height: 360px;
  padding: 36px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--tsu-text-3);
  font-size: 13px;
  text-align: center;
}

.reader-top-bar {
  position: sticky;
  top: 0;
  z-index: 12;
  padding: 11px 20px;
  background: color-mix(in srgb, var(--tsu-surface) 90%, transparent);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.rt-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.rt-parent-link,
.rt-parent-text {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--tsu-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rt-parent-link:hover {
  color: var(--tsu-primary-ink);
}

.rt-standalone-btn {
  height: 28px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.rt-standalone-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.reader-content {
  padding: 20px 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.reader-op-card {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ro-title {
  font-size: 20px;
  font-weight: 780;
  line-height: 1.32;
  color: var(--tsu-text-1);
}

.ro-subtitle {
  margin-top: -8px;
  font-size: 13px;
  color: var(--tsu-text-3);
}

.ro-author-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ro-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  flex-shrink: 0;
}

.ro-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ro-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ro-name {
  font-size: 13px;
  font-weight: 680;
  color: var(--tsu-text-1);
}

.op-badge {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 700;
}

.ro-sign {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.ro-time {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.ro-edit-btn {
  margin-left: auto;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface);
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.ro-edit-btn:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

.ro-ep-desc {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 13px;
  line-height: 1.62;
  color: var(--tsu-text-2);
  white-space: pre-line;
}

.ro-rich-body {
  font-size: 14px;
  line-height: 1.72;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.ro-rich-body :deep(img.tsu-content-img) {
  max-width: min(100%, 560px);
  border-radius: var(--radius-md);
  margin: 8px 0;
}

.ro-rich-body :deep(img.tsu-bgm-smiley) {
  display: inline-block;
  vertical-align: text-bottom;
  max-height: 26px;
  margin: 0 2px;
}

.ro-rich-body :deep(blockquote),
.ro-rich-body :deep(.tsu-quote) {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--tsu-primary);
  background: var(--tsu-surface-subtle);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  color: var(--tsu-text-2);
  font-size: 13px;
}

.ro-rich-body :deep(.tsu-text-mask) {
  background: var(--tsu-text-1);
  color: transparent;
  border-radius: 4px;
  padding: 0 4px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.ro-rich-body :deep(.tsu-text-mask:hover),
.ro-rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.ro-related-subs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ro-sub-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px 4px 5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  font-weight: 600;
  color: var(--tsu-primary-ink);
}

.ro-sub-pill img {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  object-fit: cover;
}

/* 人物摘要卡片 */
.reader-mono-card {
  padding-bottom: 18px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.rm-portrait {
  width: 78px;
  height: 102px;
  border-radius: var(--radius-md);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.rm-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rm-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.rm-jp {
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

.rm-jobs {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.rm-job-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
  font-weight: 600;
}

.rm-summary {
  font-size: 12.5px;
  line-height: 1.56;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
