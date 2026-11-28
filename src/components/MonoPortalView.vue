<script setup lang="ts">
/**
 * 人物频道门户与角色/人物索引视图 (`MonoPortalView.vue`)
 *
 * 完整覆盖：
 * 1. `/mono` 人物频道概览：
 *    - 主区还原原站四组核心橱窗：`近期注目角色` · `近期注目人物` · `最受欢迎角色` · `最受欢迎人物`；
 *    - 右侧常驻栏承载：`今日生日角色` · `今日生日人物` · `新入虚构角色` · `新入现实人物`；
 * 2. `/character[?...]` 与 `/person[?...]` 角色/人物分类检索索引：
 *    - 支持类型/职业、血型、性别、出生月份多维筛选与收藏/评论/日期/名称排序；
 *    - 默认采用三列富信息肖像卡片（稀疏结果自动均分铺满），配备完整分页与页码直达。
 */
import {
  ArrowUpRight,
  Cake,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  MessageSquare,
  RotateCcw,
  Search,
  Sparkles,
  UserRound,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { MonoPortalCardItem, MonoPortalDirectoryItem } from '~/types/bangumi'

const store = useTsugumiStore()

const searchKeyword = ref('')
const pageJumpInput = ref('')

const data = computed(() => store.activeMonoPortalPage)
const mode = computed(() => data.value?.mode || 'overview')

const myUid = computed(() => {
  return store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : '')
})

const hasActiveFilter = computed(() => {
  if (!data.value || mode.value === 'overview')
    return false
  try {
    const u = new URL(data.value.url, 'https://bgm.tv')
    for (const k of ['type', 'bloodtype', 'gender', 'month', 'day']) {
      if (u.searchParams.has(k))
        return true
    }
  }
  catch {
    // ignore
  }
  return false
})

const sparseDirClass = computed(() => {
  const n = data.value?.directoryItems.length || 0
  if (n === 1)
    return 'is-count-1'
  if (n === 2)
    return 'is-count-2'
  return ''
})

watch(
  () => data.value?.url,
  () => {
    pageJumpInput.value = ''
  },
)

function submitMonoSearch() {
  const kw = searchKeyword.value.trim()
  if (!kw) {
    store.searchOpen = true
    return
  }
  const cat = mode.value === 'character' ? 'crt' : mode.value === 'person' ? 'prsn' : 'all'
  store.navigateTo(`/mono_search/${encodeURIComponent(kw)}?cat=${cat}`)
}

function submitPageJump() {
  const p = Number.parseInt(pageJumpInput.value.trim(), 10)
  if (!p || p < 1 || !data.value)
    return
  try {
    const u = new URL(data.value.url, 'https://bgm.tv')
    u.searchParams.set('page', String(p))
    store.navigateTo(`${u.pathname}${u.search}`)
  }
  catch {
    // ignore
  }
}

function primaryDisplayName(it: MonoPortalCardItem | MonoPortalDirectoryItem): string {
  return it.nameCn || it.name
}

function secondaryDisplayName(it: MonoPortalCardItem | MonoPortalDirectoryItem): string {
  if (it.nameCn && it.name !== it.nameCn)
    return it.name
  return ''
}

function isBirthdaySection(title: string): boolean {
  return title.includes('生日')
}
</script>

<template>
  <section class="tsu-mono-portal">
    <!-- 顶栏：人物频道导航 + 角色/人物索引切换 + 我的收藏直达 + 人物搜索 -->
    <header class="mp-masthead">
      <div class="mp-top-row">
        <div class="mp-left">
          <div class="mp-brand">
            <span class="mp-icon-badge" aria-hidden="true">
              <Users :size="18" />
            </span>
            <h1 class="mp-title">
              人物频道
            </h1>
          </div>

          <nav class="mp-mode-tabs" aria-label="人物频道视图切换">
            <a
              href="/mono"
              class="mp-tab"
              :class="{ 'is-active': mode === 'overview' }"
            >
              概览
            </a>
            <a
              href="/character"
              class="mp-tab"
              :class="{ 'is-active': mode === 'character' }"
            >
              虚构角色
            </a>
            <a
              href="/person"
              class="mp-tab"
              :class="{ 'is-active': mode === 'person' }"
            >
              现实人物
            </a>
          </nav>
        </div>

        <div class="mp-right">
          <form class="mp-search-form" @submit.prevent="submitMonoSearch">
            <Search :size="14" class="s-ico" />
            <input
              v-model="searchKeyword"
              type="text"
              :placeholder="mode === 'character' ? '搜索角色名称...' : mode === 'person' ? '搜索声优、监督、漫画家...' : '搜索角色或现实人物...'"
            >
            <button v-if="searchKeyword" type="button" class="clear-btn" @click="searchKeyword = ''">
              <X :size="12" />
            </button>
            <button type="submit" class="search-submit">
              搜索
            </button>
          </form>

          <div v-if="myUid" class="mp-my-links">
            <a :href="`/user/${encodeURIComponent(myUid)}/mono/character`" class="my-mono-pill tsu-pressable">
              <Heart :size="12" />
              <span>收藏的角色</span>
            </a>
            <a :href="`/user/${encodeURIComponent(myUid)}/mono/person`" class="my-mono-pill tsu-pressable">
              <UserRound :size="12" />
              <span>收藏的人物</span>
            </a>
          </div>
        </div>
      </div>

      <!-- 分类索引页专属：多维筛选矩阵与排序条 -->
      <div v-if="data && mode !== 'overview' && (data.facets.length > 0 || data.sortOptions.length > 0)" class="mp-filter-deck">
        <div v-if="data.facets.length > 0" class="mp-facets">
          <div
            v-for="grp in data.facets"
            :key="grp.title"
            class="facet-row"
          >
            <span class="facet-label">{{ grp.title }}</span>
            <div class="facet-chips">
              <a
                v-for="opt in grp.options"
                :key="opt.href + opt.label"
                :href="opt.href"
                class="facet-chip"
                :class="{ 'is-active': opt.active }"
              >
                {{ opt.label }}
              </a>
            </div>
          </div>
        </div>

        <div class="mp-sort-bar">
          <div class="sort-left">
            <span class="result-count tsu-tabular">
              本页 {{ data.directoryItems.length }} 位{{ mode === 'character' ? '角色' : '人物' }}
              <template v-if="data.pagination.totalText"> · 共 {{ data.pagination.totalText }} 页</template>
            </span>

            <a
              v-if="hasActiveFilter"
              :href="mode === 'character' ? '/character' : '/person'"
              class="reset-filter-link"
            >
              <RotateCcw :size="11" />
              <span>重置筛选</span>
            </a>
          </div>

          <div v-if="data.sortOptions.length > 0" class="sort-pills">
            <a
              v-for="srt in data.sortOptions"
              :key="srt.href + srt.label"
              :href="srt.href"
              class="sort-pill"
              :class="{ 'is-active': srt.active }"
            >
              {{ srt.label }}
            </a>
          </div>
        </div>
      </div>
    </header>

    <!-- 加载态 -->
    <div v-if="store.monoPortalLoading && !data" class="mp-loading-box">
      <Loader2 :size="20" class="spin" />
      <span>正在加载...</span>
    </div>

    <!-- 场景一：`/mono` 人物频道首页概览 -->
    <div v-else-if="data && mode === 'overview'" class="mp-overview-grid">
      <!-- 左侧主栏：四组注目与最受欢迎橱窗 -->
      <div class="mp-main-col">
        <section
          v-for="sec in data.mainSections"
          :key="sec.title"
          class="mp-panel"
        >
          <div class="panel-head">
            <div class="panel-title-wrap">
              <Sparkles v-if="sec.title.includes('注目')" :size="15" class="p-ico" />
              <Heart v-else :size="15" class="p-ico" />
              <h2>{{ sec.title }}</h2>
            </div>
            <a v-if="sec.moreUrl" :href="sec.moreUrl" class="more-link">
              <span>更多{{ sec.kind === 'person' ? '人物' : '角色' }}</span>
              <ArrowUpRight :size="13" />
            </a>
          </div>

          <div class="showcase-grid">
            <article
              v-for="it in sec.items"
              :key="`${it.kind}_${it.id}`"
              class="showcase-card"
              @click="store.navigateTo(it.url)"
            >
              <div class="sc-portrait">
                <img v-if="it.avatar" :src="it.avatar" :alt="primaryDisplayName(it)" loading="lazy">
                <div v-else class="portrait-fallback">
                  {{ primaryDisplayName(it).slice(0, 1) }}
                </div>
              </div>
              <div class="sc-caption">
                <a :href="it.url" class="sc-name" :title="primaryDisplayName(it)" @click.stop>
                  {{ primaryDisplayName(it) }}
                </a>
                <div v-if="secondaryDisplayName(it)" class="sc-sub" :title="secondaryDisplayName(it)">
                  {{ secondaryDisplayName(it) }}
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>

      <!-- 右侧常驻栏：今日生日角色/人物 + 新入库角色/人物 -->
      <aside class="mp-side-rail">
        <section
          v-for="side in data.sideSections"
          :key="side.title"
          class="mp-panel is-side-panel"
          :class="{ 'is-birthday': isBirthdaySection(side.title) }"
        >
          <div class="panel-head">
            <div class="panel-title-wrap">
              <Cake v-if="isBirthdaySection(side.title)" :size="15" class="p-ico is-cake" />
              <Users v-else :size="15" class="p-ico" />
              <h2>{{ side.title }}</h2>
              <span v-if="side.countText" class="count-badge tsu-tabular">{{ side.countText }}</span>
            </div>
            <a v-if="side.moreUrl" :href="side.moreUrl" class="more-link">
              <span>全部</span>
              <ArrowUpRight :size="12" />
            </a>
          </div>

          <div class="side-avatar-grid">
            <a
              v-for="it in side.items"
              :key="`${it.kind}_${it.id}`"
              :href="it.url"
              class="side-person-chip"
              :title="it.name"
            >
              <img v-if="it.avatar" :src="it.avatar" :alt="it.name" class="sp-avatar" loading="lazy">
              <span v-else class="sp-avatar is-fallback">{{ it.name.slice(0, 1) }}</span>
              <span class="sp-name">{{ it.name }}</span>
            </a>
          </div>
        </section>
      </aside>
    </div>

    <!-- 场景二：`/character` 与 `/person` 分类索引列表 -->
    <div v-else-if="data" class="mp-directory-stage">
      <div v-if="data.directoryItems.length === 0" class="mp-empty-box">
        当前筛选条件下暂无记录
      </div>

      <div v-else class="mp-dir-grid" :class="sparseDirClass">
        <article
          v-for="it in data.directoryItems"
          :key="`${it.kind}_${it.id}`"
          class="dir-card"
          @click="store.navigateTo(it.url)"
        >
          <div class="dir-portrait">
            <img v-if="it.avatar" :src="it.avatar" :alt="primaryDisplayName(it)" loading="lazy">
            <div v-else class="portrait-fallback">
              {{ primaryDisplayName(it).slice(0, 1) }}
            </div>
          </div>

          <div class="dir-body">
            <div class="dir-top">
              <div class="dir-titles">
                <a :href="it.url" class="dir-name" :title="primaryDisplayName(it)" @click.stop>
                  {{ primaryDisplayName(it) }}
                </a>
                <div v-if="secondaryDisplayName(it)" class="dir-jp" :title="secondaryDisplayName(it)">
                  {{ secondaryDisplayName(it) }}
                </div>
              </div>

              <span v-if="it.comments > 0" class="dir-cmt-pill tsu-tabular" title="讨论数">
                <MessageSquare :size="11" />
                <span>+{{ it.comments }}</span>
              </span>
            </div>

            <div v-if="it.jobs.length > 0" class="dir-jobs">
              <span v-for="jb in it.jobs" :key="jb" class="job-badge">
                {{ jb }}
              </span>
            </div>

            <p v-if="it.info" class="dir-info" :title="it.info">
              {{ it.info }}
            </p>
          </div>
        </article>
      </div>

      <!-- 分页器 -->
      <nav v-if="data.pagination.pages.length > 1" class="mp-pagination tsu-tabular" aria-label="人物列表分页">
        <a
          v-if="data.pagination.prevHref"
          :href="data.pagination.prevHref"
          class="pg-btn"
          title="上一页"
        >
          <ChevronLeft :size="15" />
        </a>

        <template v-for="pg in data.pagination.pages" :key="pg.label + pg.href">
          <span v-if="pg.active" class="pg-num is-active">{{ pg.label }}</span>
          <a v-else :href="pg.href" class="pg-num">{{ pg.label }}</a>
        </template>

        <a
          v-if="data.pagination.nextHref"
          :href="data.pagination.nextHref"
          class="pg-btn"
          title="下一页"
        >
          <ChevronRight :size="15" />
        </a>

        <form class="pg-jump-form" @submit.prevent="submitPageJump">
          <input
            v-model="pageJumpInput"
            type="text"
            inputmode="numeric"
            placeholder="页码"
          >
        </form>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.tsu-mono-portal {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* ==================== 顶栏与多维筛选舱 ==================== */
.mp-masthead {
  padding: 18px 24px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.mp-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.mp-left {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.mp-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.mp-icon-badge {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.mp-title {
  font-size: 22px;
  font-weight: 780;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--tsu-text-1);
}

.mp-mode-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
}

.mp-tab {
  padding: 5px 13px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 640;
  color: var(--tsu-text-2);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.mp-tab:hover {
  color: var(--tsu-text-1);
}

.mp-tab.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  box-shadow: var(--tsu-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06));
}

.mp-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.mp-search-form {
  width: min(300px, 100%);
  height: 35px;
  padding: 0 5px 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 7px;
}

.mp-search-form:focus-within {
  border-color: var(--tsu-primary);
  background: var(--tsu-surface);
}

.s-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.mp-search-form input {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
}

.clear-btn {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.search-submit {
  height: 25px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 650;
  flex-shrink: 0;
}

.mp-my-links {
  display: flex;
  align-items: center;
  gap: 6px;
}

.my-mono-pill {
  height: 33px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.my-mono-pill:hover {
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 多维筛选区 */
.mp-filter-deck {
  padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, var(--tsu-border) 75%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mp-facets {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.facet-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.facet-label {
  min-width: 58px;
  font-size: 12px;
  font-weight: 680;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.facet-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.facet-chip {
  padding: 2.5px 9px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.facet-chip:hover {
  color: var(--tsu-primary-ink);
  background: color-mix(in srgb, var(--tsu-primary) 12%, var(--tsu-surface-subtle));
}

.facet-chip.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 660;
}

.mp-sort-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 4px;
}

.sort-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.result-count {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.reset-filter-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 640;
}

.sort-pills {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.sort-pill {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
}

.sort-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

/* ==================== 概览双轨画布 (`/mono`) ==================== */
.mp-overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 8fr) minmax(300px, 4fr);
  gap: 20px;
  align-items: start;
}

@media (max-width: 1040px) {
  .mp-overview-grid {
    grid-template-columns: 1fr;
  }
}

.mp-main-col,
.mp-side-rail {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mp-panel {
  padding: 18px 20px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mp-panel.is-birthday {
  background:
    radial-gradient(circle at 96% 8%, color-mix(in srgb, var(--tsu-primary) 11%, transparent), transparent 52%),
    var(--tsu-surface);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.panel-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.panel-title-wrap h2 {
  font-size: 15.5px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.p-ico {
  color: var(--tsu-primary-ink);
}

.count-badge {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 680;
}

.more-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  font-weight: 620;
  color: var(--tsu-text-3);
  transition: color 0.14s ease;
}

.more-link:hover {
  color: var(--tsu-primary-ink);
}

.showcase-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
  gap: 14px 12px;
}

.showcase-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  min-width: 0;
}

.sc-portrait {
  width: 100%;
  aspect-ratio: 3 / 3.7;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  border: 1px solid color-mix(in srgb, var(--tsu-border) 70%, transparent);
}

.sc-portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 18%;
  transition: transform 0.25s var(--ease-out);
}

.showcase-card:hover .sc-portrait img {
  transform: scale(1.04);
}

.portrait-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 20px;
  font-weight: 740;
  color: var(--tsu-text-3);
  background: var(--tsu-surface-subtle);
}

.sc-caption {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.sc-name {
  font-size: 13px;
  font-weight: 660;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.showcase-card:hover .sc-name {
  color: var(--tsu-primary);
}

.sc-sub {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 侧栏双列头像墙 */
.side-avatar-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.side-person-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  min-width: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.side-person-chip:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 6%, var(--tsu-surface));
}

.sp-avatar {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  object-fit: cover;
  object-position: center 16%;
  flex-shrink: 0;
  background: var(--tsu-surface);
}

.sp-avatar.is-fallback {
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  color: var(--tsu-text-3);
}

.sp-name {
  font-size: 12.5px;
  font-weight: 620;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ==================== 角色/人物三列富信息卡片 (`/character` · `/person`) ==================== */
.mp-directory-stage {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mp-dir-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px 14px;
}

.mp-dir-grid.is-count-1 {
  grid-template-columns: minmax(0, 560px);
}

.mp-dir-grid.is-count-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 1100px) {
  .mp-dir-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .mp-dir-grid,
  .mp-dir-grid.is-count-1,
  .mp-dir-grid.is-count-2 {
    grid-template-columns: 1fr;
  }
}

.dir-card {
  display: flex;
  gap: 13px;
  padding: 12px 14px;
  min-height: 122px;
  box-sizing: border-box;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.16s ease, transform 0.16s var(--ease-out), box-shadow 0.16s ease;
}

.dir-card:hover {
  transform: translateY(-1.5px);
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, var(--tsu-border));
  box-shadow: var(--tsu-shadow-sm);
}

.dir-portrait {
  width: 74px;
  height: 98px;
  border-radius: 9px;
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.dir-portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 16%;
}

.dir-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dir-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.dir-titles {
  flex: 1;
  min-width: 0;
}

.dir-name {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: block;
}

.dir-card:hover .dir-name {
  color: var(--tsu-primary);
}

.dir-jp {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dir-cmt-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 660;
  flex-shrink: 0;
}

.dir-jobs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.job-badge {
  padding: 1.5px 6.5px;
  border-radius: 5px;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
  font-weight: 620;
}

.dir-info {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 分页与加载 */
.mp-loading-box,
.mp-empty-box {
  min-height: 220px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--tsu-text-3);
  font-size: 13px;
}

.mp-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 0;
}

.pg-btn,
.pg-num {
  min-width: 32px;
  height: 32px;
  padding: 0 9px;
  border-radius: 9px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-2);
  font-size: 12.5px;
  font-weight: 640;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pg-num.is-active {
  background: var(--tsu-primary);
  border-color: var(--tsu-primary);
  color: #ffffff;
}

.pg-jump-form input {
  width: 56px;
  height: 32px;
  padding: 0 8px;
  border-radius: 9px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  text-align: center;
  font-size: 12px;
}

.spin {
  animation: mp-spin 0.85s linear infinite;
}

@keyframes mp-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
