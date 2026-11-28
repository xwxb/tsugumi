<script setup lang="ts">
/**
 * 通用多视图条目结果展示组件 (`SubjectResultStage.vue`)
 *
 * 供「全站条目搜索」、「五大频道排行榜」、「分类检索」与「标签浏览」共用同一套四态视图：
 * 1. `cards`（默认 · 三列富信息卡）：桌面端默认 1 行 3 列（稀疏结果自适应），加高立式封面并完整展示规格切片与主创制作信息，底部提供评论区速达与钉选；
 * 2. `rows`（细线台账列表）：单张纸面容器内以细分割线串联条目，完整呈现双行主创制作履历；
 * 3. `grid`（立式海报墙）：突出高清立式封面（音乐条目自动适配 1:1 方封），内置一键速达评论区与钉选悬浮操作；
 * 4. `compact`（自适应三列紧凑卡）：摒弃大框留白，按结果数量自适应 1 / 2 / 3 列均分排布，单屏高密度扫览同时保留副标题与评论速达。
 */
import { MessageSquare, Pin, Star } from 'lucide-vue-next'
import { computed } from 'vue'
import { type BrowserLayoutMode, useTsugumiStore } from '~/stores/tsugumiStore'
import type { BrowserSubjectItem, SubjectCategory } from '~/types/bangumi'

const props = withDefaults(
  defineProps<{
    items: BrowserSubjectItem[]
    layout: BrowserLayoutMode
    showCategoryBadge?: boolean
    showScore?: boolean
    isRanking?: boolean
  }>(),
  {
    showCategoryBadge: false,
    showScore: true,
    isRanking: false,
  },
)

const store = useTsugumiStore()

const CATEGORY_BADGE: Record<SubjectCategory, string> = {
  all: '条目',
  anime: '动画',
  book: '书籍',
  game: '游戏',
  music: '音乐',
  real: '三次元',
}

const hasAnyRank = computed(() => {
  return props.items.some(it => Boolean(it.rank))
})

const sparseGridClass = computed(() => {
  const n = props.items.length
  if (n === 1)
    return 'is-count-1'
  if (n === 2)
    return 'is-count-2'
  if (n === 4)
    return 'is-count-4'
  return ''
})

function secondaryCredits(it: BrowserSubjectItem): string {
  if (it.infoParts.length > 2) {
    return it.infoParts.slice(2).join(' / ')
  }
  if (it.infoParts.length === 0 && it.info) {
    return it.info
  }
  return ''
}

function togglePin(it: BrowserSubjectItem) {
  store.togglePinSubject(
    {
      id: it.id,
      title: it.titleCn || it.titleJp,
      cover: it.cover,
      subtitle: it.titleJp,
    },
    undefined,
    true,
  )
}
</script>

<template>
  <div class="tsu-subject-results" :data-layout="layout">
    <!-- 视图 1：默认三列富信息卡（加高封面 + 规格切片 + 完整主创信息 + 评论速达） -->
    <div v-if="layout === 'cards'" class="sr-cards-grid" :class="sparseGridClass">
      <article
        v-for="it in items"
        :key="it.id"
        class="sr-card"
        @click="store.navigateTo(`/subject/${it.id}`)"
      >
        <div class="src-cover-box" :class="{ 'is-square': it.category === 'music' }">
          <img v-if="it.cover" :src="it.cover" :alt="it.titleCn || it.titleJp" loading="lazy">
          <div v-else class="cover-placeholder" />
          <span
            v-if="it.rank"
            class="src-rank tsu-tabular"
            :class="{ podium: it.rank <= 3 }"
          >
            #{{ it.rank }}
          </span>
        </div>

        <div class="src-body">
          <div class="src-main-stack">
            <div class="src-top">
              <div class="src-heading">
                <div class="src-title-row">
                  <span v-if="showCategoryBadge" class="cat-tag">
                    {{ CATEGORY_BADGE[it.category] }}
                  </span>
                  <a
                    :href="`/subject/${it.id}`"
                    class="src-cn"
                    :title="it.titleCn || it.titleJp"
                    @click.stop
                  >
                    {{ it.titleCn || it.titleJp }}
                  </a>
                </div>

                <div v-if="it.titleJp && it.titleJp !== it.titleCn" class="src-jp" :title="it.titleJp">
                  {{ it.titleJp }}
                </div>
              </div>

              <span v-if="showScore && it.score" class="src-score-pill tsu-tabular">
                <Star :size="11" fill="currentColor" />
                <strong>{{ it.score.toFixed(1) }}</strong>
              </span>
            </div>

            <!-- 结构化核心规格胶囊 -->
            <div v-if="it.infoParts.length > 0" class="src-chips">
              <span
                v-for="(part, idx) in it.infoParts.slice(0, 2)"
                :key="idx"
                class="src-chip"
                :title="part"
              >
                {{ part }}
              </span>
            </div>

            <!-- 主创 / 制作 / 出版信息完整释放（双行展示不浪费下方空间） -->
            <p v-if="secondaryCredits(it)" class="src-credits" :title="it.info">
              {{ secondaryCredits(it) }}
            </p>
          </div>

          <div class="src-foot">
            <span class="src-votes tsu-tabular">
              <template v-if="showScore && it.votes > 0">{{ it.votes.toLocaleString() }} 人评分</template>
              <template v-else-if="it.infoParts[2]">{{ it.infoParts[2] }}</template>
            </span>

            <div class="src-foot-right">
              <span v-if="it.collected" class="collected-pill">
                {{ it.collectTag || '已收藏' }}
                <template v-if="it.myStars > 0"> · ★{{ it.myStars }}</template>
              </span>

              <button
                type="button"
                class="action-mini-btn"
                title="直达吐槽与评论区"
                @click.stop="store.openSubjectComments(it.id)"
              >
                <MessageSquare :size="12" />
              </button>

              <button
                type="button"
                class="action-mini-btn"
                :class="{ 'is-pinned': store.isSubjectPinned(it.id) }"
                title="钉入桌面条目速达夹"
                @click.stop="togglePin(it)"
              >
                <Pin :size="12" />
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 视图 2：纸面细线分隔列表 -->
    <div v-else-if="layout === 'rows'" class="sr-rows-sheet" :class="{ 'is-single': items.length === 1 }">
      <article
        v-for="(it, idx) in items"
        :key="it.id"
        class="sr-row"
        @click="store.navigateTo(`/subject/${it.id}`)"
      >
        <div v-if="isRanking && hasAnyRank" class="srr-rank-col tsu-tabular" :class="{ podium: (it.rank || 999) <= 3 }">
          {{ it.rank ? String(it.rank).padStart(2, '0') : String(idx + 1).padStart(2, '0') }}
        </div>

        <div class="srr-cover" :class="{ 'is-square': it.category === 'music' }">
          <img v-if="it.cover" :src="it.cover" :alt="it.titleCn || it.titleJp" loading="lazy">
          <div v-else class="cover-placeholder" />
        </div>

        <div class="srr-main">
          <div class="srr-title-bar">
            <span v-if="showCategoryBadge" class="cat-tag">
              {{ CATEGORY_BADGE[it.category] }}
            </span>
            <a :href="`/subject/${it.id}`" class="srr-cn" @click.stop>
              {{ it.titleCn || it.titleJp }}
            </a>
            <span v-if="!isRanking && it.rank" class="srr-inline-rank tsu-tabular">
              #{{ it.rank }}
            </span>
            <span v-if="it.collected" class="collected-pill">
              {{ it.collectTag || '已收藏' }}
              <template v-if="it.myStars > 0"> · ★{{ it.myStars }}</template>
            </span>
          </div>

          <div v-if="it.titleJp && it.titleJp !== it.titleCn" class="srr-jp">
            {{ it.titleJp }}
          </div>

          <p v-if="it.info" class="srr-meta">
            {{ it.info }}
          </p>
        </div>

        <div class="srr-right tsu-tabular">
          <div v-if="showScore && it.score" class="srr-score-block">
            <div class="srr-score-val">
              <Star :size="12" fill="currentColor" />
              <strong>{{ it.score.toFixed(1) }}</strong>
            </div>
            <span v-if="it.votes > 0" class="srr-votes">{{ it.votes.toLocaleString() }} 人评分</span>
          </div>

          <div class="srr-actions">
            <button
              type="button"
              class="action-mini-btn in-row"
              title="直达吐槽与评论区"
              @click.stop="store.openSubjectComments(it.id)"
            >
              <MessageSquare :size="13" />
            </button>
            <button
              type="button"
              class="action-mini-btn in-row"
              :class="{ 'is-pinned': store.isSubjectPinned(it.id) }"
              title="钉入桌面条目速达夹"
              @click.stop="togglePin(it)"
            >
              <Pin :size="13" />
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- 视图 3：立式海报画廊（内置速达评论区与钉选操作） -->
    <div v-else-if="layout === 'grid'" class="sr-poster-grid">
      <article
        v-for="it in items"
        :key="it.id"
        class="sr-poster-card"
        @click="store.navigateTo(`/subject/${it.id}`)"
      >
        <div class="srp-art" :class="{ 'is-square': it.category === 'music' }">
          <img v-if="it.cover" :src="it.cover" :alt="it.titleCn || it.titleJp" loading="lazy">
          <div v-else class="cover-placeholder" />

          <span v-if="it.rank" class="src-rank in-poster tsu-tabular" :class="{ podium: it.rank <= 3 }">
            #{{ it.rank }}
          </span>
          <span v-else-if="showCategoryBadge" class="srp-cat-float">
            {{ CATEGORY_BADGE[it.category] }}
          </span>

          <span v-if="it.collected" class="srp-collect-float">
            {{ it.collectTag || '已收' }}
          </span>

          <span v-if="showScore && it.score" class="srp-score-float tsu-tabular">
            ★ {{ it.score.toFixed(1) }}
          </span>

          <div class="srp-bottom-actions">
            <button
              type="button"
              class="srp-cmt-float tsu-pressable"
              title="直达吐槽与评论区"
              @click.stop="store.openSubjectComments(it.id)"
            >
              <MessageSquare :size="11" />
              <span>吐槽</span>
            </button>
            <button
              type="button"
              class="srp-pin-float tsu-pressable"
              :class="{ 'is-pinned': store.isSubjectPinned(it.id) }"
              title="钉入桌面条目速达夹"
              @click.stop="togglePin(it)"
            >
              <Pin :size="11" />
            </button>
          </div>
        </div>

        <div class="srp-name" :title="it.titleCn || it.titleJp">
          {{ it.titleCn || it.titleJp }}
        </div>
        <div class="srp-sub">
          {{ it.infoParts.slice(0, 2).join(' · ') || it.titleJp }}
        </div>
      </article>
    </div>

    <!-- 视图 4：自适应三列紧凑矩阵（少量结果自动均分不留右侧空白框，保留完整副标题与评论速达） -->
    <div v-else class="sr-compact-grid" :class="sparseGridClass">
      <article
        v-for="it in items"
        :key="it.id"
        class="sr-compact-cell"
        :title="`${it.titleCn || it.titleJp}${it.info ? `\n${it.info}` : ''}`"
        @click="store.navigateTo(`/subject/${it.id}`)"
      >
        <span v-if="it.rank" class="sc-rank tsu-tabular" :class="{ podium: it.rank <= 3 }">
          #{{ it.rank }}
        </span>

        <img
          v-if="it.cover"
          :src="it.cover"
          :alt="it.titleCn || it.titleJp"
          class="sc-thumb"
          :class="{ 'is-square': it.category === 'music' }"
          loading="lazy"
        >
        <div v-else class="sc-thumb cover-placeholder" />

        <div class="sc-info">
          <div class="sc-title-line">
            <span v-if="showCategoryBadge" class="sc-cat">{{ CATEGORY_BADGE[it.category] }}</span>
            <span class="sc-name">{{ it.titleCn || it.titleJp }}</span>
          </div>
          <div class="sc-meta">
            {{ it.infoParts.slice(0, 3).join(' · ') || it.titleJp || it.info }}
          </div>
        </div>

        <div class="sc-right tsu-tabular">
          <span v-if="it.collected" class="sc-col-dot" :title="it.collectTag || '已收藏'" />
          <span v-if="showScore && it.score" class="sc-score">★ {{ it.score.toFixed(1) }}</span>
          <button
            type="button"
            class="action-mini-btn in-compact"
            title="直达吐槽与评论区"
            @click.stop="store.openSubjectComments(it.id)"
          >
            <MessageSquare :size="12" />
          </button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.cover-placeholder {
  width: 100%;
  height: 100%;
  background: var(--tsu-surface-subtle);
}

.cat-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 10.5px;
  font-weight: 660;
  flex-shrink: 0;
}

.collected-pill {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 680;
  flex-shrink: 0;
}

.action-mini-btn {
  width: 25px;
  height: 25px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  opacity: 0;
  transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.action-mini-btn:hover,
.action-mini-btn.is-pinned,
.action-mini-btn:focus-visible {
  opacity: 1;
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* ==================== 1. 默认三列富信息卡 (`cards`) ==================== */
.sr-cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px 15px;
}

.sr-cards-grid.is-count-1 {
  grid-template-columns: minmax(0, 560px);
}

.sr-cards-grid.is-count-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 1120px) {
  .sr-cards-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .sr-cards-grid,
  .sr-cards-grid.is-count-1,
  .sr-cards-grid.is-count-2 {
    grid-template-columns: 1fr;
  }
}

.sr-card {
  display: flex;
  gap: 13px;
  padding: 13px 14px;
  min-height: 142px;
  box-sizing: border-box;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.18s ease, transform 0.18s var(--ease-out), box-shadow 0.18s ease;
}

.sr-card:hover {
  transform: translateY(-1.5px);
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, var(--tsu-border));
  box-shadow: var(--tsu-shadow-sm);
}

.sr-card:hover .action-mini-btn {
  opacity: 1;
}

.src-cover-box {
  position: relative;
  width: 84px;
  height: 118px;
  border-radius: 9px;
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.src-cover-box.is-square {
  width: 92px;
  height: 92px;
}

.src-cover-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.src-rank {
  position: absolute;
  left: 5px;
  top: 5px;
  padding: 1px 6.5px;
  border-radius: var(--radius-pill);
  background: rgba(18, 22, 18, 0.82);
  backdrop-filter: blur(6px);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 740;
}

.src-rank.podium {
  background: var(--tsu-primary);
}

.src-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
}

.src-main-stack {
  display: flex;
  flex-direction: column;
  gap: 5.5px;
  min-width: 0;
}

.src-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.src-heading {
  flex: 1;
  min-width: 0;
}

.src-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.src-cn {
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1.32;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sr-card:hover .src-cn {
  color: var(--tsu-primary);
}

.src-jp {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.src-score-pill {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  padding: 2px 7.5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12px;
  flex-shrink: 0;
}

.src-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4.5px;
}

.src-chip {
  max-width: 170px;
  padding: 1.5px 6.5px;
  border-radius: 5px;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.src-credits {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.src-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 24px;
  padding-top: 2px;
  border-top: 1px solid color-mix(in srgb, var(--tsu-border) 55%, transparent);
}

.src-votes {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.src-foot-right {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

/* ==================== 2. 纸面细线分隔列表 (`rows`) ==================== */
.sr-rows-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  overflow: hidden;
}

.sr-rows-sheet.is-single {
  grid-template-columns: 1fr;
}

@media (max-width: 980px) {
  .sr-rows-sheet {
    grid-template-columns: 1fr;
  }
}

.sr-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 15px 18px;
  border-right: 1px solid color-mix(in srgb, var(--tsu-border) 70%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--tsu-border) 70%, transparent);
  cursor: pointer;
  min-width: 0;
  transition: background-color 0.14s ease;
}

.sr-row:nth-child(2n),
.sr-rows-sheet.is-single .sr-row {
  border-right: none;
}

@media (max-width: 980px) {
  .sr-row {
    border-right: none;
  }
}

.sr-row:hover {
  background: var(--tsu-surface-subtle);
}

.sr-row:hover .action-mini-btn {
  opacity: 1;
}

.srr-rank-col {
  width: 28px;
  font-size: 13.5px;
  font-weight: 780;
  color: var(--tsu-text-3);
  text-align: center;
  flex-shrink: 0;
}

.srr-rank-col.podium {
  color: var(--tsu-primary-ink);
  font-size: 14.5px;
}

.srr-inline-rank {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.srr-cover {
  width: 62px;
  height: 86px;
  border-radius: 7px;
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.srr-cover.is-square {
  height: 62px;
}

.srr-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.srr-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3.5px;
}

.srr-title-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.srr-cn {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sr-row:hover .srr-cn {
  color: var(--tsu-primary);
}

.srr-jp {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.srr-meta {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--tsu-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.srr-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.srr-actions {
  display: flex;
  align-items: center;
  gap: 3px;
}

.srr-score-block {
  min-width: 82px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.srr-score-val {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--tsu-star-gold);
  font-size: 14px;
}

.srr-votes {
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* ==================== 3. 立式海报画廊 (`grid`) ==================== */
.sr-poster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 18px 16px;
}

.sr-poster-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
  min-width: 0;
}

.srp-art {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 2.8;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  box-shadow: var(--tsu-shadow-sm);
  transition: transform 0.24s var(--ease-out), box-shadow 0.24s var(--ease-out);
}

.srp-art.is-square {
  aspect-ratio: 1 / 1;
}

.sr-poster-card:hover .srp-art {
  transform: translateY(-3px);
  box-shadow: var(--tsu-shadow-lg);
}

.srp-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.src-rank.in-poster {
  left: 7px;
  top: 7px;
}

.srp-cat-float {
  position: absolute;
  left: 7px;
  top: 7px;
  padding: 1.5px 7px;
  border-radius: var(--radius-pill);
  background: rgba(18, 22, 18, 0.72);
  backdrop-filter: blur(6px);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 660;
}

.srp-collect-float {
  position: absolute;
  right: 7px;
  top: 7px;
  padding: 1.5px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 10px;
  font-weight: 680;
}

.srp-score-float {
  position: absolute;
  right: 7px;
  bottom: 7px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: rgba(18, 20, 18, 0.78);
  backdrop-filter: blur(6px);
  color: #ffffff;
  font-size: 11px;
  font-weight: 680;
}

.srp-bottom-actions {
  position: absolute;
  left: 7px;
  bottom: 7px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  z-index: 3;
}

.srp-cmt-float {
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: rgba(18, 22, 18, 0.76);
  backdrop-filter: blur(8px);
  color: #ffffff;
  font-size: 11px;
  font-weight: 640;
  display: inline-flex;
  align-items: center;
  gap: 3.5px;
  opacity: 0;
  transform: translateY(2px);
  transition: opacity 0.16s ease, transform 0.16s ease, background-color 0.16s ease;
}

.srp-pin-float {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(18, 22, 18, 0.76);
  backdrop-filter: blur(8px);
  color: #ffffff;
  display: grid;
  place-items: center;
  opacity: 0;
  transform: translateY(2px);
  transition: opacity 0.16s ease, transform 0.16s ease, background-color 0.16s ease;
}

.sr-poster-card:hover .srp-cmt-float,
.sr-poster-card:hover .srp-pin-float,
.srp-cmt-float:focus-visible,
.srp-pin-float:focus-visible,
.srp-pin-float.is-pinned {
  opacity: 1;
  transform: translateY(0);
}

.srp-cmt-float:hover,
.srp-pin-float:hover,
.srp-pin-float.is-pinned {
  background: var(--tsu-primary);
}

.srp-name {
  font-size: 13.5px;
  font-weight: 660;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.srp-sub {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ==================== 4. 自适应三列紧凑矩阵 (`compact`) ==================== */
.sr-compact-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px 12px;
}

.sr-compact-grid.is-count-1 {
  grid-template-columns: minmax(0, 560px);
}

.sr-compact-grid.is-count-2,
.sr-compact-grid.is-count-4 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 1080px) {
  .sr-compact-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .sr-compact-grid,
  .sr-compact-grid.is-count-1,
  .sr-compact-grid.is-count-2,
  .sr-compact-grid.is-count-4 {
    grid-template-columns: 1fr;
  }
}

.sr-compact-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px 8px 9px;
  min-height: 64px;
  box-sizing: border-box;
  border-radius: 12px;
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  cursor: pointer;
  min-width: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s var(--ease-out);
}

.sr-compact-grid.is-count-1 .sr-compact-cell,
.sr-compact-grid.is-count-2 .sr-compact-cell,
.sr-compact-grid.is-count-4 .sr-compact-cell {
  min-height: 74px;
  padding: 10px 14px 10px 10px;
}

.sr-compact-cell:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 4%, var(--tsu-surface));
}

.sr-compact-cell:hover .action-mini-btn {
  opacity: 1;
}

.sc-rank {
  min-width: 24px;
  font-size: 11.5px;
  font-weight: 740;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.sc-rank.podium {
  color: var(--tsu-primary-ink);
}

.sc-thumb {
  width: 40px;
  height: 54px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.sc-thumb.is-square {
  width: 44px;
  height: 44px;
}

.sc-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sc-title-line {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.sc-cat {
  font-size: 10px;
  font-weight: 660;
  padding: 0 5px;
  line-height: 16px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  flex-shrink: 0;
}

.sc-name {
  font-size: 13.5px;
  font-weight: 660;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sr-compact-cell:hover .sc-name {
  color: var(--tsu-primary);
}

.sc-meta {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-right {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.sc-col-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tsu-primary);
}

.sc-score {
  font-size: 12px;
  font-weight: 680;
  color: var(--tsu-star-gold);
}
</style>
