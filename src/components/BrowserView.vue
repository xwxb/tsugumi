<script setup lang="ts">
/**
 * Tsugumi 统一探索与检索视图 (`BrowserView.vue`)
 *
 * 承载五大同构场景，并与 `SubjectResultStage` / `BrowserViewSwitcher` 共享四态多视图（三列 / 列表 / 海报 / 紧凑）：
 * 1. 五大频道排行榜与分类浏览 (`/anime/browser`, `/book/browser?sort=rank`, `/game/browser`, `/music/browser`, `/real/browser`)
 * 2. 标签条目浏览 (`/anime/tag/公路片?sort=rank`)
 * 3. 频道热门标签云 (`/anime/tag`)
 * 4. 全站条目搜索 (`/subject_search/:keyword?cat=...`)
 * 5. 角色与现实人物搜索 (`/mono_search/:keyword?cat=...`)
 */
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Hash,
  Loader2,
  Search,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import BrowserViewSwitcher from '~/components/BrowserViewSwitcher.vue'
import SubjectResultStage from '~/components/SubjectResultStage.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { BrowserNavOption, SubjectCategory } from '~/types/bangumi'

const store = useTsugumiStore()

const data = computed(() => store.activeBrowser)

const localSearchInput = ref('')
const tagJumpInput = ref('')
const customYearInput = ref('')
const pageJumpInput = ref('')
const facetsExpanded = ref(false)
const tagFilterInput = ref('')

const CHANNELS: Array<{ id: Exclude<SubjectCategory, 'all'>, label: string }> = [
  { id: 'anime', label: '动画' },
  { id: 'book', label: '书籍' },
  { id: 'game', label: '游戏' },
  { id: 'music', label: '音乐' },
  { id: 'real', label: '三次元' },
]

watch(
  () => data.value?.url,
  () => {
    if (!data.value)
      return
    localSearchInput.value = data.value.searchKeyword || ''
    tagJumpInput.value = data.value.tagKeyword || ''
    pageJumpInput.value = ''
    tagFilterInput.value = ''
  },
  { immediate: true },
)

const isSearchView = computed(() => {
  return data.value?.kind === 'search-subject' || data.value?.kind === 'search-mono'
})

// 搜索范围平铺：提取「条目」与「人物」两组标签，避免套在厚重卡片里分行堆叠
const subjectScopeTabs = computed<BrowserNavOption[]>(() => {
  if (!data.value)
    return []
  const found = data.value.searchScopes.find(g => g.title.includes('条目'))
  if (found && found.options.length > 0) {
    return found.options.map((o, idx) => ({
      ...o,
      label: idx === 0 && o.label === '全部' ? '全部条目' : o.label,
      active: data.value?.kind === 'search-subject' && o.active,
    }))
  }
  const kw = encodeURIComponent(data.value.searchKeyword || '')
  if (!kw)
    return []
  const curCat = data.value.kind === 'search-subject' ? (data.value.searchCat || 'all') : ''
  return [
    { label: '全部条目', href: `/subject_search/${kw}?cat=all`, active: curCat === 'all' },
    { label: '动画', href: `/subject_search/${kw}?cat=2`, active: curCat === '2' },
    { label: '书籍', href: `/subject_search/${kw}?cat=1`, active: curCat === '1' },
    { label: '音乐', href: `/subject_search/${kw}?cat=3`, active: curCat === '3' },
    { label: '游戏', href: `/subject_search/${kw}?cat=4`, active: curCat === '4' },
    { label: '三次元', href: `/subject_search/${kw}?cat=6`, active: curCat === '6' },
  ]
})

const monoScopeTabs = computed<BrowserNavOption[]>(() => {
  if (!data.value)
    return []
  const found = data.value.searchScopes.find(g => g.title.includes('人物'))
  if (found && found.options.length > 0) {
    return found.options.map((o, idx) => ({
      ...o,
      label: idx === 0 && o.label === '全部' ? '角色与人物' : o.label,
      active: data.value?.kind === 'search-mono' && o.active,
    }))
  }
  const kw = encodeURIComponent(data.value.searchKeyword || '')
  if (!kw)
    return []
  const curCat = data.value.kind === 'search-mono' ? (data.value.searchCat || 'all') : ''
  return [
    { label: '角色与人物', href: `/mono_search/${kw}?cat=all`, active: curCat === 'all' },
    { label: '虚构角色', href: `/mono_search/${kw}?cat=crt`, active: curCat === 'crt' },
    { label: '现实人物', href: `/mono_search/${kw}?cat=prsn`, active: curCat === 'prsn' },
  ]
})

const searchResultCount = computed(() => {
  if (!data.value)
    return 0
  return data.value.kind === 'search-mono' ? data.value.monoItems.length : data.value.items.length
})

// 默认展示前 2 组核心维度（通常为「分类」与「时间」），其余放入可折叠面板
const primaryFacets = computed(() => {
  return (data.value?.facets || []).slice(0, 2)
})

const extraFacets = computed(() => {
  return (data.value?.facets || []).slice(2)
})

const activeExtraChips = computed(() => {
  const chips: Array<{ group: string, label: string, resetHref: string }> = []
  for (const grp of extraFacets.value) {
    const act = grp.options.find(o => o.active && o.label !== '全部')
    const resetOpt = grp.options.find(o => o.label === '全部')
    if (act) {
      chips.push({
        group: grp.title,
        label: act.label,
        resetHref: resetOpt?.href || '',
      })
    }
  }
  return chips
})

const showScore = computed(() => {
  return !store.settings.zenMute && store.settings.scoreMode !== 'hidden'
})

const filteredTagCloud = computed(() => {
  const cloud = data.value?.tagCloud || []
  const kw = tagFilterInput.value.trim().toLowerCase()
  if (!kw)
    return cloud
  return cloud.filter(t => t.name.toLowerCase().includes(kw))
})

function switchChannel(ch: Exclude<SubjectCategory, 'all'>) {
  if (!data.value) {
    store.navigateTo(`/${ch}/browser?sort=rank`)
    return
  }
  if (data.value.kind === 'tag-index') {
    store.navigateTo(`/${ch}/tag`)
    return
  }
  let sortParam = 'rank'
  try {
    const u = new URL(data.value.url, 'https://bgm.tv')
    sortParam = u.searchParams.get('sort') || 'rank'
  }
  catch {
    // ignore
  }
  const query = sortParam ? `?sort=${encodeURIComponent(sortParam)}` : ''
  store.navigateTo(`/${ch}/browser${query}`)
}

function submitInlineSearch() {
  const kw = localSearchInput.value.trim()
  if (!kw)
    return
  if (data.value?.kind === 'search-mono') {
    const cat = data.value.searchCat || 'all'
    store.navigateTo(`/mono_search/${encodeURIComponent(kw)}?cat=${encodeURIComponent(cat)}`)
  }
  else {
    const cat = data.value?.searchCat || 'all'
    store.navigateTo(`/subject_search/${encodeURIComponent(kw)}?cat=${encodeURIComponent(cat)}`)
  }
}

function submitTagJump() {
  const tg = tagJumpInput.value.trim()
  const ch = data.value?.channel && data.value.channel !== 'all' ? data.value.channel : 'anime'
  if (!tg) {
    store.navigateTo(`/${ch}/tag`)
    return
  }
  store.navigateTo(`/${ch}/tag/${encodeURIComponent(tg)}?sort=rank`)
}

function submitCustomYear() {
  const yr = customYearInput.value.trim()
  if (!/^\d{4}$/.test(yr) || !data.value)
    return
  const ch = data.value.channel === 'all' ? 'anime' : data.value.channel
  let sortSuffix = ''
  try {
    const u = new URL(data.value.url, 'https://bgm.tv')
    const s = u.searchParams.get('sort')
    if (s)
      sortSuffix = `?sort=${encodeURIComponent(s)}`
  }
  catch {
    // ignore
  }
  if (data.value.kind === 'tag' && data.value.tagKeyword) {
    store.navigateTo(`/${ch}/tag/${encodeURIComponent(data.value.tagKeyword)}/airtime/${yr}${sortSuffix}`)
  }
  else {
    store.navigateTo(`/${ch}/browser/airtime/${yr}${sortSuffix}`)
  }
  customYearInput.value = ''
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

function openNavHref(href: string, e?: MouseEvent) {
  if (!href)
    return
  if (e && (e.metaKey || e.ctrlKey || e.shiftKey))
    return
  e?.preventDefault()
  store.navigateTo(href)
}
</script>

<template>
  <section v-if="data" class="tsu-browser">
    <!-- 场景一：全站搜索去盒化报头（直接铺在画布上，底边细线导航，避免满屏圆角块套圆角块） -->
    <header v-if="isSearchView" class="search-open-header">
      <div class="soh-top">
        <div class="soh-left">
          <form class="focal-search-box" @submit.prevent="submitInlineSearch">
            <Search :size="16" class="s-ico" />
            <input
              v-model="localSearchInput"
              type="text"
              placeholder="输入番组、书籍、游戏、声优或监督名称..."
            >
            <button
              v-if="localSearchInput"
              type="button"
              class="search-clear-btn"
              title="清空"
              @click="localSearchInput = ''"
            >
              <X :size="13" />
            </button>
            <button type="submit" class="search-submit-pill tsu-pressable">
              搜索
            </button>
          </form>

          <span v-if="!store.browserLoading" class="search-summary-caption tsu-tabular">
            本页 {{ searchResultCount }} 条结果
            <template v-if="data.pagination.totalText"> · 共 {{ data.pagination.totalText }} 页</template>
          </span>
        </div>

        <BrowserViewSwitcher v-if="data.kind === 'search-subject'" />
      </div>

      <!-- 单行底边线范围切换栏：条目维度 | 人物维度 -->
      <nav class="search-underline-tabs" aria-label="搜索范围切换">
        <div class="sut-group">
          <a
            v-for="opt in subjectScopeTabs"
            :key="opt.href + opt.label"
            :href="opt.href"
            class="sut-tab"
            :class="{ 'is-active': opt.active }"
            @click="openNavHref(opt.href, $event)"
          >
            {{ opt.label }}
          </a>
        </div>

        <span v-if="subjectScopeTabs.length > 0 && monoScopeTabs.length > 0" class="sut-sep" />

        <div class="sut-group">
          <a
            v-for="opt in monoScopeTabs"
            :key="opt.href + opt.label"
            :href="opt.href"
            class="sut-tab"
            :class="{ 'is-active': opt.active }"
            @click="openNavHref(opt.href, $event)"
          >
            {{ opt.label }}
          </a>
        </div>
      </nav>
    </header>

    <!-- 场景二：五大频道排行榜 / 分类浏览 / 标签页顶栏 -->
    <header v-else class="browser-hero">
      <div class="channel-bar">
        <div class="chl-left">
          <div class="channel-tabs">
            <button
              v-for="ch in CHANNELS"
              :key="ch.id"
              type="button"
              class="chl-btn tsu-pressable"
              :class="{ 'is-active': data.channel === ch.id }"
              @click="switchChannel(ch.id)"
            >
              {{ ch.label }}
            </button>
          </div>

          <span v-if="data.kind === 'tag'" class="cur-tag-badge">
            <Hash :size="13" />
            <span>{{ data.tagKeyword }}</span>
          </span>
        </div>

        <div class="chl-right">
          <!-- 标签直达检索 -->
          <form class="tag-jump-box" @submit.prevent="submitTagJump">
            <Hash :size="13" class="t-ico" />
            <input
              v-model="tagJumpInput"
              type="text"
              placeholder="按标签筛选（回车直达）..."
            >
            <button
              type="button"
              class="tag-cloud-link"
              title="查看当前频道热门标签云"
              @click="store.navigateTo(`/${data.channel === 'all' ? 'anime' : data.channel}/tag`)"
            >
              标签云
            </button>
          </form>

          <!-- 排序切换（排名 / 热度 / 收藏 / 日期 / 名称） -->
          <div v-if="data.sortOptions.length > 0" class="sort-pills">
            <a
              v-for="s in data.sortOptions"
              :key="s.href + s.label"
              :href="s.href"
              class="sort-pill"
              :class="{ 'is-active': s.active }"
              @click="openNavHref(s.href, $event)"
            >
              {{ s.label }}
            </a>
          </div>

          <!-- 复用的四视图切换器（三列 / 列表 / 海报 / 紧凑） -->
          <BrowserViewSwitcher v-if="data.kind !== 'tag-index'" />
        </div>
      </div>

      <!-- 多维筛选条（分类、时间 + 可展开的题材/地区/受众/来源） -->
      <div v-if="data.facets.length > 0" class="facets-panel">
        <div v-for="grp in primaryFacets" :key="grp.title" class="facet-line">
          <span class="facet-k">{{ grp.title }}</span>
          <div class="facet-pills">
            <a
              v-for="opt in grp.options"
              :key="opt.href + opt.label"
              :href="opt.href"
              class="f-pill"
              :class="{ 'is-active': opt.active }"
              @click="openNavHref(opt.href, $event)"
            >
              {{ opt.label }}
            </a>

            <!-- 年份维度附带任意年份直达框（如 1998） -->
            <form
              v-if="grp.title === '时间'"
              class="year-mini-form"
              @submit.prevent="submitCustomYear"
            >
              <input
                v-model="customYearInput"
                type="text"
                maxlength="4"
                placeholder="年份..."
                class="year-input tsu-tabular"
              >
            </form>
          </div>
        </div>

        <template v-if="facetsExpanded">
          <div v-for="grp in extraFacets" :key="grp.title" class="facet-line">
            <span class="facet-k">{{ grp.title }}</span>
            <div class="facet-pills">
              <a
                v-for="opt in grp.options"
                :key="opt.href + opt.label"
                :href="opt.href"
                class="f-pill"
                :class="{ 'is-active': opt.active }"
                @click="openNavHref(opt.href, $event)"
              >
                {{ opt.label }}
              </a>
            </div>
          </div>
        </template>

        <div v-if="extraFacets.length > 0" class="facet-foot-bar">
          <div class="active-extra-list">
            <button
              v-for="ch in activeExtraChips"
              :key="ch.group + ch.label"
              type="button"
              class="active-extra-chip"
              :title="`点击清除${ch.group}筛选`"
              @click="ch.resetHref && store.navigateTo(ch.resetHref)"
            >
              <span>{{ ch.group }}: {{ ch.label }} ×</span>
            </button>
          </div>

          <button
            type="button"
            class="more-facet-btn"
            @click="facetsExpanded = !facetsExpanded"
          >
            <Filter :size="12" />
            <span>{{ facetsExpanded ? '收起细分筛选' : `更多筛选 (${extraFacets.map(g => g.title).join(' / ')})` }}</span>
          </button>
        </div>
      </div>
    </header>

    <!-- 加载过渡遮罩 -->
    <div v-if="store.browserLoading" class="browser-loading">
      <Loader2 :size="20" class="spin" />
      <span>正在载入列表...</span>
    </div>

    <!-- 主体 A：频道热门标签云 (`/{channel}/tag`) -->
    <div v-else-if="data.kind === 'tag-index'" class="tag-cloud-stage">
      <div class="cloud-toolbar">
        <h2>{{ data.title }}</h2>
        <label class="cloud-filter">
          <Search :size="13" />
          <input v-model="tagFilterInput" type="text" placeholder="在本页标签中快速定位...">
        </label>
      </div>

      <div v-if="filteredTagCloud.length === 0" class="browser-empty">
        没有匹配的标签
      </div>
      <div v-else class="tag-cloud-wall">
        <a
          v-for="tg in filteredTagCloud"
          :key="tg.href + tg.name"
          :href="tg.href"
          class="cloud-chip tsu-pressable"
          @click="openNavHref(tg.href, $event)"
        >
          <span>{{ tg.name }}</span>
          <em v-if="tg.count" class="tsu-tabular">{{ tg.count.toLocaleString() }}</em>
        </a>
      </div>
    </div>

    <!-- 主体 B：角色与现实人物搜索结果 (`/mono_search/...`) -->
    <div v-else-if="data.kind === 'search-mono'">
      <div v-if="data.monoItems.length === 0" class="browser-empty">
        未找到匹配的角色或现实人物
      </div>
      <div v-else class="mono-grid">
        <a
          v-for="m in data.monoItems"
          :key="`${m.kind}_${m.id}`"
          :href="m.url"
          class="mono-card"
        >
          <img v-if="m.avatar" :src="m.avatar" :alt="m.nameCn" class="mono-avatar" loading="lazy">
          <div v-else class="mono-avatar placeholder" />
          <div class="mono-body">
            <div class="mono-top">
              <span class="mono-kind-pill" :class="m.kind">
                {{ m.kind === 'character' ? '角色' : '人物' }}
              </span>
              <strong class="mono-name">{{ m.nameCn }}</strong>
            </div>
            <div v-if="m.name && m.name !== m.nameCn" class="mono-jp">
              {{ m.name }}
            </div>
            <div v-if="m.info" class="mono-info">
              {{ m.info }}
            </div>
          </div>
          <span v-if="m.comments" class="mono-cmt tsu-tabular">{{ m.comments }}</span>
        </a>
      </div>
    </div>

    <!-- 主体 C：条目排行 / 分类浏览 / 标签结果 / 条目搜索（统一复用四视图组件） -->
    <template v-else>
      <div v-if="data.items.length === 0" class="browser-empty">
        当前筛选或搜索条件下暂无条目
      </div>
      <SubjectResultStage
        v-else
        :items="data.items"
        :layout="store.settings.browserLayout"
        :show-category-badge="data.channel === 'all'"
        :show-score="showScore"
        :is-ranking="!isSearchView"
      />
    </template>

    <!-- 底部分页导航与页码快跳 -->
    <footer
      v-if="data.pagination.pages.length > 1 || data.pagination.prevHref || data.pagination.nextHref"
      class="browser-pager"
    >
      <div class="pager-pills">
        <a
          v-if="data.pagination.prevHref"
          :href="data.pagination.prevHref"
          class="pg-btn nav"
          @click="openNavHref(data.pagination.prevHref, $event)"
        >
          <ChevronLeft :size="15" />
          <span>上一页</span>
        </a>

        <template v-for="pg in data.pagination.pages" :key="pg.label">
          <span v-if="pg.active" class="pg-btn is-active tsu-tabular">{{ pg.label }}</span>
          <a
            v-else
            :href="pg.href"
            class="pg-btn tsu-tabular"
            @click="openNavHref(pg.href, $event)"
          >
            {{ pg.label }}
          </a>
        </template>

        <a
          v-if="data.pagination.nextHref"
          :href="data.pagination.nextHref"
          class="pg-btn nav"
          @click="openNavHref(data.pagination.nextHref, $event)"
        >
          <span>下一页</span>
          <ChevronRight :size="15" />
        </a>
      </div>

      <div class="pager-right">
        <span v-if="data.pagination.totalText" class="pg-total tsu-tabular">
          第 {{ data.pagination.totalText }} 页
        </span>
        <form class="pg-jump-form" @submit.prevent="submitPageJump">
          <input
            v-model="pageJumpInput"
            type="text"
            inputmode="numeric"
            placeholder="跳页"
            class="pg-jump-input tsu-tabular"
          >
        </form>
      </div>
    </footer>
  </section>

  <section v-else class="browser-loading">
    <Loader2 :size="22" class="spin" />
    <span>正在载入列表...</span>
  </section>
</template>

<style scoped>
.tsu-browser {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* ==================== 场景一：去盒化开放式搜索报头 ==================== */
.search-open-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 2px;
}

.soh-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.soh-left {
  flex: 1;
  min-width: 280px;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.focal-search-box {
  flex: 1;
  min-width: 260px;
  max-width: 500px;
  height: 40px;
  padding: 0 5px 0 14px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  align-items: center;
  gap: 8px;
  transition: border-color 0.16s ease;
}

.focal-search-box:focus-within {
  border-color: var(--tsu-primary);
}

.s-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.focal-search-box input {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  color: var(--tsu-text-1);
}

.search-clear-btn {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.search-clear-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.search-submit-pill {
  height: 30px;
  padding: 0 15px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 660;
}

.search-summary-caption {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.search-underline-tabs {
  display: flex;
  align-items: center;
  gap: 14px;
  border-bottom: 1px solid var(--tsu-border);
  flex-wrap: wrap;
}

.sut-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.sut-sep {
  width: 1px;
  height: 14px;
  background: var(--tsu-border);
}

.sut-tab {
  position: relative;
  padding: 8px 10px 10px;
  font-size: 13px;
  font-weight: 560;
  color: var(--tsu-text-2);
  transition: color 0.15s ease;
}

.sut-tab:hover {
  color: var(--tsu-text-1);
}

.sut-tab.is-active {
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.sut-tab.is-active::after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: -1px;
  height: 2.5px;
  border-radius: 2px;
  background: var(--tsu-primary);
}

/* ==================== 场景二：排行榜与多维筛选顶栏 ==================== */
.browser-hero {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.channel-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.chl-left,
.chl-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.channel-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
}

.chl-btn {
  padding: 5px 14px;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 600;
  color: var(--tsu-text-2);
}

.chl-btn:hover {
  color: var(--tsu-text-1);
}

.chl-btn.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 680;
}

.cur-tag-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12.5px;
  font-weight: 680;
}

.tag-jump-box {
  height: 33px;
  padding: 0 5px 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 218px;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.tag-jump-box:focus-within {
  background: var(--tsu-surface);
  border-color: var(--tsu-primary);
}

.t-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.tag-jump-box input {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.tag-cloud-link {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  font-size: 11px;
  font-weight: 620;
  color: var(--tsu-text-2);
  flex-shrink: 0;
}

.tag-cloud-link:hover {
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

.sort-pills {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
}

.sort-pill {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 560;
  color: var(--tsu-text-2);
}

.sort-pill:hover {
  color: var(--tsu-text-1);
}

.sort-pill.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 680;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}

/* 多维筛选行 */
.facets-panel {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
}

.facet-line {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.facet-k {
  width: 52px;
  padding-top: 4px;
  font-size: 12px;
  font-weight: 650;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.facet-pills {
  flex: 1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.f-pill {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.f-pill:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.f-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

.year-mini-form {
  display: inline-flex;
}

.year-input {
  width: 64px;
  height: 25px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  font-size: 11.5px;
  text-align: center;
}

.year-input:focus {
  border-color: var(--tsu-primary);
  background: var(--tsu-surface);
}

.facet-foot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 4px;
  flex-wrap: wrap;
}

.active-extra-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.active-extra-chip {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11.5px;
  font-weight: 650;
}

.more-facet-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.more-facet-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

/* 角色与人物搜索三列紧凑卡 */
.mono-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 14px;
}

@media (max-width: 1080px) {
  .mono-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .mono-grid {
    grid-template-columns: 1fr;
  }
}

.mono-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  transition: transform 0.18s ease, border-color 0.18s ease;
}

.mono-card:hover {
  transform: translateY(-1.5px);
  border-color: var(--tsu-primary);
}

.mono-avatar {
  width: 50px;
  height: 50px;
  border-radius: 10px;
  object-fit: cover;
  object-position: top center;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.mono-body {
  flex: 1;
  min-width: 0;
}

.mono-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mono-kind-pill {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  font-size: 10.5px;
  font-weight: 680;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  flex-shrink: 0;
}

.mono-kind-pill.character {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.mono-name {
  font-size: 14px;
  font-weight: 680;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mono-jp,
.mono-info {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mono-cmt {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

/* 热门标签云 */
.tag-cloud-stage {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.cloud-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.cloud-toolbar h2 {
  font-size: 16px;
  font-weight: 720;
}

.cloud-filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  color: var(--tsu-text-3);
  width: 240px;
}

.cloud-filter input {
  flex: 1;
  min-width: 0;
  color: var(--tsu-text-1);
}

.tag-cloud-wall {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cloud-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 6px 13px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 13px;
  font-weight: 560;
  color: var(--tsu-text-1);
}

.cloud-chip:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.cloud-chip em {
  font-style: normal;
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* 分页器 */
.browser-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
}

.pager-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.pg-btn {
  min-width: 34px;
  height: 34px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
}

.pg-btn:hover {
  background: var(--tsu-surface-hover);
  color: var(--tsu-text-1);
}

.pg-btn.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 700;
}

.pager-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pg-total {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.pg-jump-input {
  width: 64px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  text-align: center;
}

.pg-jump-input:focus {
  border-color: var(--tsu-primary);
  background: var(--tsu-surface);
}

.browser-loading,
.browser-empty {
  min-height: 36vh;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-3);
  font-size: 13.5px;
}

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
