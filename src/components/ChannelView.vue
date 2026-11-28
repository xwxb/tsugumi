<script setup lang="ts">
/**
 * 五大频道统一门户视图 (`ChannelView.vue`)
 *
 * 覆盖路由：`/anime` · `/book` · `/music` · `/game` · `/real`
 *
 * 空间与编排结构：
 * 1. 刊头门户横幅（Editorial Masthead）：单行紧凑排布频道标题、频道内搜索与排行榜/新作/标签/我的收藏入口，下方辅以单行子分类直达胶囊；
 * 2. 近期注目焦点（Bento Cover Mosaic）：纯封面视觉拼图墙（9×3 满铺网格：#1 占 3×3 巨幅主封，#2~#3 占 2×2 次席中封，#4~#13 占 1×1 小封，音乐频道自动切换 1:1 正方比例），不混杂多余操作按钮，一眼聚焦 #1 且零留白；
 * 3. 双轨深潜画布（8 列主内容 + 4 列常驻侧栏）：
 *    - 主轨：双列频道深度长评日志（点击直达 `TopicView`） + 频道最新条目讨论流；
 *    - 侧栏：异步融合「全站总榜 TOP 10 / 本年新作榜」秒切面板 + 友邻近期关注墙 + 全维度分类/题材/平台/受众/年份索引矩阵。
 */
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Compass,
  Disc3,
  Film,
  Flame,
  Gamepad2,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Tag,
  Trophy,
  Tv,
  Users,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { BrowserSubjectItem, ChannelSlug } from '~/types/bangumi'
import { getActionVerb } from '~/utils/url'

const store = useTsugumiStore()

const currentYear = new Date().getFullYear()
const channelSearchKw = ref('')
const rankTab = ref<'all' | 'year'>('all')
const rankItems = ref<BrowserSubjectItem[]>([])
const rankLoading = ref(false)

const CHANNEL_META: Record<ChannelSlug, {
  headline: string
  searchCat: string
  newReleaseLabel: string
}> = {
  anime: {
    headline: '动画频道',
    searchCat: '2',
    newReleaseLabel: `${currentYear} 新番`,
  },
  book: {
    headline: '书籍频道',
    searchCat: '1',
    newReleaseLabel: `${currentYear} 新刊`,
  },
  music: {
    headline: '音乐频道',
    searchCat: '3',
    newReleaseLabel: `${currentYear} 新碟`,
  },
  game: {
    headline: '游戏频道',
    searchCat: '4',
    newReleaseLabel: `${currentYear} 新作`,
  },
  real: {
    headline: '三次元频道',
    searchCat: '6',
    newReleaseLabel: `${currentYear} 新剧`,
  },
}

const data = computed(() => store.activeChannelPage)
const ch = computed<ChannelSlug>(() => data.value?.channel || store.currentChannel || 'anime')
const meta = computed(() => CHANNEL_META[ch.value])
const isMusic = computed(() => ch.value === 'music')
const watchingLabel = computed(() => `在${getActionVerb(ch.value)}`)

const watchingIds = computed(() => {
  return new Set((store.homeData?.watching || []).map(w => w.id))
})

const myCollectionHref = computed(() => {
  const uid = store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : '')
  return uid ? `/${ch.value}/list/${encodeURIComponent(uid)}` : ''
})

// 顶栏精简展示前两组核心分类胶囊（如 分类 + 来源/平台）
const quickHeaderFacets = computed(() => {
  const groups = data.value?.facetGroups || []
  return groups.slice(0, 2).map(g => ({
    label: g.label,
    items: g.items.slice(0, 8),
  }))
})

// 纯封面拼图墙切片：
// - 常规（>=13 部，原站固定返回 15 部）：9×3 网格共 27 格 = #1(3×3) + #2~#3(2×2) + #4~#13(10 个 1×1)，严丝合缝零空位
// - 少量兜底（<13 部）：6×2 网格共 12 格 = #1(2×2) + #2~#9(8 个 1×1)
const mosaicMode = computed<'9x3' | '6x2'>(() => {
  return (data.value?.trending?.length || 0) >= 13 ? '9x3' : '6x2'
})

const mosaicItems = computed(() => {
  const list = data.value?.trending || []
  if (mosaicMode.value === '9x3') {
    return list.slice(0, 13).map((item, idx) => ({
      item,
      rank: idx + 1,
      tier: idx === 0 ? 'lg' as const : (idx <= 2 ? 'md' as const : 'sm' as const),
    }))
  }
  return list.slice(0, 9).map((item, idx) => ({
    item,
    rank: idx + 1,
    tier: idx === 0 ? 'lg' as const : 'sm' as const,
  }))
})

const activeRankUrl = computed(() => {
  if (rankTab.value === 'year') {
    return `/${ch.value}/browser/airtime/${currentYear}?sort=rank`
  }
  return `/${ch.value}/browser?sort=rank`
})

async function refreshRankPanel() {
  const url = activeRankUrl.value
  rankLoading.value = true
  try {
    const items = await store.loadChannelRankPreview(url)
    if (activeRankUrl.value === url) {
      rankItems.value = items.slice(0, 10)
    }
  }
  finally {
    if (activeRankUrl.value === url) {
      rankLoading.value = false
    }
  }
}

watch(
  [ch, rankTab],
  () => {
    refreshRankPanel()
  },
  { immediate: true },
)

function submitChannelSearch() {
  const kw = channelSearchKw.value.trim()
  if (!kw) {
    store.searchOpen = true
    return
  }
  store.navigateTo(`/subject_search/${encodeURIComponent(kw)}?cat=${meta.value.searchCat}`)
}
</script>

<template>
  <section class="tsu-channel" :data-channel="ch">
    <!-- 1. 频道顶栏（无修饰标语与定义性说明，直接展示频道名、搜索与高频导航） -->
    <header class="ch-masthead">
      <div class="mh-top">
        <div class="mh-identity">
          <span class="mh-icon-badge" aria-hidden="true">
            <Tv v-if="ch === 'anime'" :size="18" />
            <BookOpen v-else-if="ch === 'book'" :size="18" />
            <Disc3 v-else-if="ch === 'music'" :size="18" />
            <Gamepad2 v-else-if="ch === 'game'" :size="18" />
            <Film v-else :size="18" />
          </span>
          <h1 class="mh-title">
            {{ meta.headline }}
          </h1>
        </div>

        <div class="mh-controls">
          <form class="ch-search-box" @submit.prevent="submitChannelSearch">
            <Search :size="14" class="s-ico" />
            <input
              v-model="channelSearchKw"
              type="text"
              :placeholder="`搜索${data?.title || '本频道'}条目...`"
            >
            <button type="submit" class="ch-search-submit">
              搜索
            </button>
          </form>

          <div class="mh-portal-pills">
            <a :href="`/${ch}/browser?sort=rank`" class="portal-pill is-primary tsu-pressable">
              <Trophy :size="13" />
              <span>排行榜</span>
            </a>
            <a :href="`/${ch}/browser/airtime/${currentYear}?sort=rank`" class="portal-pill tsu-pressable">
              <Calendar :size="13" />
              <span>{{ meta.newReleaseLabel }}</span>
            </a>
            <a :href="`/${ch}/tag`" class="portal-pill tsu-pressable">
              <Tag :size="13" />
              <span>标签索引</span>
            </a>
            <a :href="`/${ch}/browser?sort=trends`" class="portal-pill tsu-pressable">
              <Compass :size="13" />
              <span>分类浏览</span>
            </a>
            <a v-if="myCollectionHref" :href="myCollectionHref" class="portal-pill tsu-pressable">
              <Sparkles :size="13" />
              <span>我的{{ data?.title || '片单' }}</span>
            </a>
          </div>
        </div>
      </div>

      <!-- 快捷二级规格直达条 -->
      <div v-if="quickHeaderFacets.length > 0" class="mh-quick-facets">
        <div
          v-for="fg in quickHeaderFacets"
          :key="fg.label"
          class="qf-group"
        >
          <span class="qf-label">{{ fg.label }}</span>
          <div class="qf-chips">
            <a
              v-for="item in fg.items"
              :key="item.href + item.label"
              :href="item.href"
              class="qf-chip"
            >
              {{ item.label }}
            </a>
          </div>
        </div>
      </div>
    </header>

    <!-- 加载提示 -->
    <div v-if="store.channelLoading && !data" class="ch-loading-box">
      <Loader2 :size="20" class="spin" />
      <span>正在加载...</span>
    </div>

    <template v-else-if="data">
      <!-- 2. 近期注目焦点（纯封面比例拼图墙：9×3 满铺网格，#1 占 3×3，#2~#3 占 2×2，其余占 1×1） -->
      <section v-if="mosaicItems.length > 0" class="ch-spotlight-sec">
        <div class="sec-head">
          <div class="sec-title-group">
            <Flame :size="16" class="sec-ico" />
            <h2>注目{{ data.title }}</h2>
          </div>
          <div class="sec-actions">
            <a :href="data.trendingMoreUrl" class="sec-more-link">
              <span>全部热度榜</span>
              <ArrowUpRight :size="13" />
            </a>
          </div>
        </div>

        <div
          class="cover-mosaic-wall"
          :class="[
            `mode-${mosaicMode}`,
            { 'is-music': isMusic },
          ]"
        >
          <a
            v-for="entry in mosaicItems"
            :key="entry.item.id"
            :href="entry.item.url"
            class="mosaic-tile"
            :class="[`tier-${entry.tier}`, `pos-${entry.rank}`]"
            :title="entry.item.watchersText ? `${entry.item.title} · ${entry.item.watchersText}` : entry.item.title"
          >
            <img :src="entry.item.cover" :alt="entry.item.title" decoding="async">
            <span class="mosaic-rank tsu-tabular" :class="{ 'is-top1': entry.rank === 1 }">
              #{{ entry.rank }}
            </span>
            <span v-if="watchingIds.has(entry.item.id)" class="mosaic-watching">
              {{ watchingLabel }}
            </span>
            <div class="mosaic-scrim">
              <div class="mosaic-title">
                {{ entry.item.title }}
              </div>
              <div v-if="entry.item.watchersText" class="mosaic-sub tsu-tabular">
                {{ entry.item.watchersText }}
              </div>
            </div>
          </a>
        </div>
      </section>

      <!-- 3. 非对称双轨主画布：左主轨（深度日志 + 最新讨论） / 右常驻轨（口碑排行 + 友邻关注 + 索引矩阵） -->
      <div class="ch-main-grid">
        <div class="ch-left-col">
          <!-- 频道日志 -->
          <section v-if="data.blogs.length > 0" class="ch-panel">
            <div class="panel-head">
              <div class="sec-title-group">
                <BookOpen :size="15" class="sec-ico" />
                <h2>{{ data.title }}日志</h2>
              </div>
              <span class="count-pill tsu-tabular">{{ data.blogs.length }}</span>
            </div>

            <div class="blog-editorial-grid">
              <article
                v-for="blog in data.blogs"
                :key="blog.id"
                class="ch-blog-card"
                @click="store.navigateTo(blog.url)"
              >
                <div v-if="blog.cover" class="blog-cover-box">
                  <img :src="blog.cover" :alt="blog.subjectTitle || blog.title" loading="lazy">
                </div>

                <div class="blog-body">
                  <a :href="blog.url" class="blog-title" :title="blog.title" @click.stop>{{ blog.title }}</a>
                  <p v-if="blog.excerpt" class="blog-excerpt">
                    {{ blog.excerpt }}
                  </p>
                  <div class="blog-foot">
                    <div class="blog-foot-left">
                      <a v-if="blog.authorName && blog.authorUrl" :href="blog.authorUrl" class="blog-author" @click.stop>{{ blog.authorName }}</a>
                      <a
                        v-if="blog.subjectTitle && blog.subjectUrl"
                        :href="blog.subjectUrl"
                        class="blog-sub-chip"
                        :title="blog.subjectTitle"
                        @click.stop
                      >
                        评《{{ blog.subjectTitle }}》
                      </a>
                    </div>
                    <div class="blog-foot-right tsu-tabular">
                      <span v-if="blog.time">{{ blog.time }}</span>
                      <span v-if="blog.replies > 0" class="blog-rep">+{{ blog.replies }}</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <!-- 频道最新讨论流 -->
          <section v-if="data.topics.length > 0" class="ch-panel">
            <div class="panel-head">
              <div class="sec-title-group">
                <MessageSquare :size="15" class="sec-ico" />
                <h2>所有{{ data.title }}的最新讨论</h2>
              </div>
              <a href="/rakuen?type=subject" class="sec-more-link">
                <span>前往超展开</span>
                <ArrowUpRight :size="12" />
              </a>
            </div>

            <ul class="ch-topic-list">
              <li
                v-for="tpc in data.topics"
                :key="tpc.id"
                class="ch-topic-row"
              >
                <div class="tp-main">
                  <a :href="tpc.url" class="tp-title">{{ tpc.title }}</a>
                  <div class="tp-subline">
                    <a v-if="tpc.subjectTitle && tpc.subjectUrl" :href="tpc.subjectUrl" class="tp-subject">
                      《{{ tpc.subjectTitle }}》
                    </a>
                    <a v-if="tpc.authorName && tpc.authorUrl" :href="tpc.authorUrl" class="tp-author">
                      {{ tpc.authorName }}
                    </a>
                    <span v-if="tpc.date" class="tp-date tsu-tabular">{{ tpc.date }}</span>
                  </div>
                </div>
                <span class="tp-replies tsu-tabular" :class="{ 'is-hot': tpc.replies >= 10 }">
                  +{{ tpc.replies }}
                </span>
              </li>
            </ul>
          </section>
        </div>

        <!-- 右侧常驻探索栏 -->
        <aside class="ch-right-rail">
          <!-- 排行榜（总榜 TOP 10 / 本年榜秒切） -->
          <section class="ch-panel is-rank-panel">
            <div class="panel-head">
              <div class="sec-title-group">
                <Trophy :size="15" class="sec-ico" />
                <h2>排行榜</h2>
              </div>

              <div class="rank-seg">
                <button
                  type="button"
                  class="rk-seg-btn"
                  :class="{ 'is-active': rankTab === 'all' }"
                  @click="rankTab = 'all'"
                >
                  总榜
                </button>
                <button
                  type="button"
                  class="rk-seg-btn tsu-tabular"
                  :class="{ 'is-active': rankTab === 'year' }"
                  @click="rankTab = 'year'"
                >
                  {{ currentYear }}
                </button>
              </div>
            </div>

            <div v-if="rankLoading && rankItems.length === 0" class="rail-empty">
              <Loader2 :size="15" class="spin" />
              <span>正在同步榜单...</span>
            </div>
            <div v-else-if="rankItems.length === 0" class="rail-empty">
              暂无排行数据
            </div>
            <ol v-else class="ch-rank-list">
              <li
                v-for="(rk, idx) in rankItems"
                :key="rk.id"
                class="ch-rank-row"
                @click="store.navigateTo(`/subject/${rk.id}`)"
              >
                <span class="rk-idx tsu-tabular" :class="`top-${idx + 1}`">
                  {{ rk.rank || idx + 1 }}
                </span>
                <img :src="rk.cover" :alt="rk.titleCn || rk.titleJp" class="rk-thumb" :class="{ 'is-square': isMusic }" loading="lazy">
                <div class="rk-info">
                  <div class="rk-name" :title="rk.titleCn || rk.titleJp">
                    {{ rk.titleCn || rk.titleJp }}
                  </div>
                  <div class="rk-meta-line">
                    {{ rk.infoParts.slice(0, 2).join(' · ') || rk.info }}
                  </div>
                </div>
                <span v-if="rk.score && !store.settings.zenMute && store.settings.scoreMode !== 'hidden'" class="rk-score tsu-tabular">
                  ★ {{ rk.score.toFixed(1) }}
                </span>
              </li>
            </ol>

            <a :href="activeRankUrl" class="rank-full-btn tsu-pressable">
              <span>查看完整{{ rankTab === 'year' ? `${currentYear}年度` : '' }}排行榜</span>
              <ArrowUpRight :size="13" />
            </a>
          </section>

          <!-- 好友最近关注（登录态） -->
          <section v-if="data.friendWatch.length > 0" class="ch-panel">
            <div class="panel-head">
              <div class="sec-title-group">
                <Users :size="15" class="sec-ico" />
                <h2>好友最近关注的{{ data.title }}</h2>
              </div>
            </div>

            <div class="friend-watch-grid">
              <article
                v-for="(fw, i) in data.friendWatch.slice(0, 8)"
                :key="`${fw.subjectId}_${i}`"
                class="fw-card"
                @click="store.navigateTo(fw.url)"
              >
                <img :src="fw.cover" :alt="fw.subjectTitle" class="fw-cover" loading="lazy">
                <div class="fw-meta">
                  <div class="fw-sub-name" :title="fw.subjectTitle">
                    {{ fw.subjectTitle }}
                  </div>
                  <div class="fw-friend-line">
                    <a v-if="fw.friendUrl" :href="fw.friendUrl" class="fw-user" @click.stop>{{ fw.friendName }}</a>
                    <span v-else class="fw-user">{{ fw.friendName }}</span>
                    <span>{{ fw.action }}</span>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <!-- 标签汇总索引 -->
          <section v-if="data.facetGroups.length > 0" class="ch-panel">
            <div class="panel-head">
              <div class="sec-title-group">
                <Compass :size="15" class="sec-ico" />
                <h2>标签汇总</h2>
              </div>
              <a :href="`/${ch}/tag`" class="sec-more-link">
                <span>全站标签</span>
                <ArrowUpRight :size="12" />
              </a>
            </div>

            <div class="facet-matrix">
              <div
                v-for="grp in data.facetGroups"
                :key="grp.label"
                class="fm-block"
              >
                <span class="fm-title">{{ grp.label }}</span>
                <div class="fm-tags">
                  <a
                    v-for="tag in grp.items.slice(0, 18)"
                    :key="tag.href + tag.label"
                    :href="tag.href"
                    class="fm-tag"
                  >
                    {{ tag.label }}
                  </a>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </template>
  </section>
</template>

<style scoped>
.tsu-channel {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* 1. 频道顶栏（桌面端严格单行排布，不再折成上下错位双行） */
.ch-masthead {
  padding: 15px 20px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mh-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: nowrap;
}

.mh-identity {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  flex-shrink: 0;
}

.mh-icon-badge {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.mh-title {
  font-size: 20px;
  font-weight: 780;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--tsu-text-1);
  white-space: nowrap;
}

.mh-controls {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: 1;
  min-width: 0;
  flex-wrap: nowrap;
}

.ch-search-box {
  width: clamp(168px, 19vw, 238px);
  height: 34px;
  padding: 0 4px 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 148px;
}

.ch-search-box:focus-within {
  border-color: var(--tsu-primary);
  background: var(--tsu-surface);
}

.s-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.ch-search-box input {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.ch-search-submit {
  height: 25px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 660;
  flex-shrink: 0;
}

.ch-search-submit:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

.mh-portal-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}

.portal-pill {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 620;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.portal-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
}

.portal-pill.is-primary {
  background: var(--tsu-primary);
  border-color: var(--tsu-primary);
  color: #ffffff;
}

@media (max-width: 980px) {
  .mh-top {
    flex-wrap: wrap;
  }

  .mh-controls {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
  }

  .ch-search-box {
    flex: 1 1 220px;
    width: auto;
  }

  .mh-portal-pills {
    flex-wrap: wrap;
  }
}

.mh-quick-facets {
  padding-top: 11px;
  border-top: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}

.mh-quick-facets::-webkit-scrollbar {
  display: none;
}

.qf-group {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}

.qf-label {
  font-size: 11.5px;
  font-weight: 680;
  color: var(--tsu-text-3);
  white-space: nowrap;
}

.qf-chips {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
}

.qf-chip {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12px;
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.qf-chip:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.ch-loading-box {
  height: 240px;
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

.spin {
  animation: spin 0.85s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 2. 近期注目焦点（纯封面比例拼图墙：9×3 满铺网格，#1 占 3×3，#2~#3 占 2×2，其余占 1×1） */
.ch-spotlight-sec {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sec-head,
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.sec-title-group {
  display: flex;
  align-items: center;
  gap: 7px;
}

.sec-ico {
  color: var(--tsu-primary);
}

.sec-title-group h2 {
  font-size: 16px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.sec-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sec-more-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  font-weight: 600;
  color: var(--tsu-text-3);
}

.sec-more-link:hover {
  color: var(--tsu-primary-ink);
}

/* 9×3 纯封面视觉拼图墙：27 格严丝合缝，每一格等比还原立式海报(或音乐 1:1 方封) */
.cover-mosaic-wall {
  display: grid;
  gap: 10px;
  width: 100%;
}

.cover-mosaic-wall.mode-9x3 {
  grid-template-columns: repeat(9, minmax(0, 1fr));
  grid-template-rows: repeat(3, minmax(0, 1fr));
  aspect-ratio: 12 / 5;
}

.cover-mosaic-wall.mode-9x3.is-music {
  aspect-ratio: 3 / 1;
}

.cover-mosaic-wall.mode-9x3 .pos-1 {
  grid-column: 1 / span 3;
  grid-row: 1 / span 3;
}

.cover-mosaic-wall.mode-9x3 .pos-2 {
  grid-column: 4 / span 2;
  grid-row: 1 / span 2;
}

.cover-mosaic-wall.mode-9x3 .pos-3 {
  grid-column: 6 / span 2;
  grid-row: 1 / span 2;
}

/* 少量条目兜底（6×2 = 12 格：#1 占 2×2 + 其余 8 部 1×1） */
.cover-mosaic-wall.mode-6x2 {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  aspect-ratio: 9 / 4;
}

.cover-mosaic-wall.mode-6x2.is-music {
  aspect-ratio: 3 / 1;
}

.cover-mosaic-wall.mode-6x2 .pos-1 {
  grid-column: 1 / span 2;
  grid-row: 1 / span 2;
}

.mosaic-tile {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  box-shadow: var(--tsu-shadow-sm);
  isolation: isolate;
}

.mosaic-tile.tier-lg {
  border-radius: var(--radius-xl);
}

.mosaic-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.42s var(--ease-out);
}

.mosaic-tile:hover img {
  transform: scale(1.045);
}

.mosaic-rank {
  position: absolute;
  top: 7px;
  left: 7px;
  z-index: 2;
  padding: 2px 6.5px;
  border-radius: var(--radius-pill);
  background: rgba(14, 18, 14, 0.72);
  backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.94);
  font-size: 10.5px;
  font-weight: 720;
  line-height: 1.35;
}

.mosaic-tile.tier-md .mosaic-rank {
  top: 10px;
  left: 10px;
  padding: 2.5px 8px;
  font-size: 11.5px;
}

.mosaic-rank.is-top1 {
  top: 12px;
  left: 12px;
  padding: 4px 11px;
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 0.03em;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28);
}

.mosaic-watching {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 10px;
  font-weight: 680;
}

.mosaic-tile.tier-lg .mosaic-watching {
  top: 12px;
  right: 12px;
  padding: 3px 9px;
  font-size: 11px;
}

/* 封底渐变字衬：#1 与 #2~#3 常驻轻柔渐变呈现片名，1×1 小格保持画面纯净、悬停浮现 */
.mosaic-scrim {
  position: absolute;
  inset: auto 0 0 0;
  z-index: 1;
  padding: 28px 10px 9px;
  background: linear-gradient(to top, rgba(10, 13, 10, 0.86) 0%, rgba(10, 13, 10, 0.36) 58%, transparent 100%);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s var(--ease-out);
}

.mosaic-tile.tier-lg .mosaic-scrim {
  padding: 44px 16px 14px;
}

.mosaic-tile.tier-md .mosaic-scrim {
  padding: 34px 12px 11px;
}

.mosaic-tile.tier-sm .mosaic-scrim {
  opacity: 0;
  transform: translateY(4px);
}

.mosaic-tile.tier-sm:hover .mosaic-scrim,
.mosaic-tile.tier-sm:focus-visible .mosaic-scrim {
  opacity: 1;
  transform: translateY(0);
}

.mosaic-title {
  font-size: 12px;
  font-weight: 680;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
}

.mosaic-tile.tier-md .mosaic-title {
  font-size: 14px;
  font-weight: 730;
  white-space: normal;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.mosaic-tile.tier-lg .mosaic-title {
  font-size: 18px;
  font-weight: 780;
  white-space: normal;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.mosaic-sub {
  font-size: 10.5px;
  color: rgba(255, 255, 255, 0.78);
}

.mosaic-tile.tier-lg .mosaic-sub {
  font-size: 12px;
}

@media (max-width: 960px) {
  .cover-mosaic-wall.mode-9x3,
  .cover-mosaic-wall.mode-6x2 {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: auto;
    aspect-ratio: auto;
  }

  .cover-mosaic-wall .mosaic-tile {
    aspect-ratio: 3 / 4;
  }

  .cover-mosaic-wall.is-music .mosaic-tile {
    aspect-ratio: 1 / 1;
  }

  .cover-mosaic-wall.mode-9x3 .pos-1,
  .cover-mosaic-wall.mode-6x2 .pos-1 {
    grid-column: 1 / span 2;
    grid-row: 1 / span 2;
  }

  .cover-mosaic-wall.mode-9x3 .pos-2,
  .cover-mosaic-wall.mode-9x3 .pos-3 {
    grid-column: span 1;
    grid-row: span 1;
  }

  .cover-mosaic-wall.mode-9x3 .mosaic-tile:nth-child(n+10) {
    display: none;
  }
}

/* 3. 双轨深潜主画布 */
.ch-main-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 20px;
  align-items: start;
}

@media (max-width: 1080px) {
  .ch-main-grid {
    grid-template-columns: 1fr;
  }
}

.ch-left-col,
.ch-right-rail {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.ch-panel {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.count-pill {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
  font-size: 11px;
  font-weight: 620;
}

/* 深度日志双列卡片 */
.blog-editorial-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 760px) {
  .blog-editorial-grid {
    grid-template-columns: 1fr;
  }
}

.ch-blog-card {
  display: flex;
  gap: 12px;
  padding: 13px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, transform 0.16s var(--ease-out);
}

.ch-blog-card:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 40%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 4%, var(--tsu-surface-subtle));
  transform: translateY(-1px);
}

.blog-cover-box {
  width: 58px;
  height: 80px;
  border-radius: 8px;
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface);
}

.blog-cover-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.blog-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.blog-title {
  font-size: 13.5px;
  font-weight: 680;
  line-height: 1.35;
  color: var(--tsu-text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ch-blog-card:hover .blog-title {
  color: var(--tsu-primary-ink);
}

.blog-excerpt {
  font-size: 12px;
  line-height: 1.48;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-foot {
  margin-top: auto;
  padding-top: 3px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--tsu-text-3);
}

.blog-foot-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.blog-author {
  font-weight: 620;
  color: var(--tsu-text-2);
  flex-shrink: 0;
}

.blog-sub-chip {
  color: var(--tsu-primary-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.blog-foot-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.blog-rep {
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 660;
}

/* 最新条目讨论列表 */
.ch-topic-list {
  display: flex;
  flex-direction: column;
}

.ch-topic-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 8px;
  margin: 0 -8px;
  border-radius: var(--radius-md);
  border-bottom: 1px solid color-mix(in srgb, var(--tsu-border) 65%, transparent);
  transition: background-color 0.14s ease;
}

.ch-topic-row:last-child {
  border-bottom: none;
}

.ch-topic-row:hover {
  background: var(--tsu-surface-subtle);
}

.tp-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.tp-title {
  font-size: 13.5px;
  font-weight: 590;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ch-topic-row:hover .tp-title {
  color: var(--tsu-primary);
}

.tp-subline {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  min-width: 0;
}

.tp-subject {
  color: var(--tsu-primary-ink);
  font-weight: 560;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tp-author,
.tp-date {
  flex-shrink: 0;
}

.tp-replies {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
  font-weight: 660;
  flex-shrink: 0;
}

.tp-replies.is-hot {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 右侧排行榜面板 */
.rank-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
}

.rk-seg-btn {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--tsu-text-3);
}

.rk-seg-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.rail-empty {
  padding: 28px 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

.ch-rank-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ch-rank-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 6px;
  margin: 0 -6px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.ch-rank-row:hover {
  background: var(--tsu-surface-subtle);
}

.rk-idx {
  width: 20px;
  text-align: center;
  font-size: 12px;
  font-weight: 760;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.rk-idx.top-1,
.rk-idx.top-2,
.rk-idx.top-3 {
  color: var(--tsu-primary-ink);
}

.rk-thumb {
  width: 32px;
  height: 44px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.rk-thumb.is-square {
  height: 32px;
}

.rk-info {
  flex: 1;
  min-width: 0;
}

.rk-name {
  font-size: 12.5px;
  font-weight: 640;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rk-meta-line {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rk-score {
  font-size: 12px;
  font-weight: 720;
  color: var(--tsu-star-gold);
  flex-shrink: 0;
}

.rank-full-btn {
  height: 34px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 620;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.rank-full-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 友邻近期关注 */
.friend-watch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.fw-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  cursor: pointer;
  min-width: 0;
}

.fw-card:hover {
  background: var(--tsu-primary-soft);
}

.fw-cover {
  width: 34px;
  height: 46px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
}

.fw-meta {
  flex: 1;
  min-width: 0;
}

.fw-sub-name {
  font-size: 12px;
  font-weight: 620;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fw-friend-line {
  margin-top: 2px;
  font-size: 11px;
  color: var(--tsu-text-3);
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  overflow: hidden;
}

.fw-user {
  color: var(--tsu-primary-ink);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 分类与题材索引矩阵 */
.facet-matrix {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fm-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fm-title {
  font-size: 11.5px;
  font-weight: 680;
  color: var(--tsu-text-3);
}

.fm-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.fm-tag {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.fm-tag:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}
</style>
