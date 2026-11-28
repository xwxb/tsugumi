<script setup lang="ts">
/**
 * P2 独立现实人物 (`/person/:id`) 与虚拟角色 (`/character/:id`) 视图 (`MonoView.vue`)
 *
 * 空间与闭环设计：
 * 1. 左翼常驻肖像档案轨：高清立绘/肖像 + 职业/身份徽章 + 一键收藏/取消收藏 + 基础属性 Infobox（长别名自动渐进折叠）+ 最近收藏者与收录目录；
 * 2. 右侧多栏目无缝舞台：支持 `概览 · 参与作品 · 配音角色 · 合作搭档 · 相册 · 收藏用户` 全同源子页无感切换；
 * 3. 本人观看记录联动高亮：在作品矩阵与配音角色卡上醒目点亮 `★ 在看 / 看过` 标记，并提供「仅看我已收藏」一键筛选与职位快筛；
 * 4. 完整内嵌角色/人物吐槽楼，点击任意作品、声优、搭档或评论用户全链路 SPA 跳转不回退老版。
 */
import {
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Film,
  Heart,
  Image as ImageIcon,
  Loader2,
  Mic,
  Sparkles,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import CommentThreadPanel from '~/components/CommentThreadPanel.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { MonoPhotoItem } from '~/types/bangumi'

const store = useTsugumiStore()
const data = computed(() => store.activeMonoPage)

const showAllInfobox = ref(false)
const summaryExpanded = ref(false)
const activeRoleFilter = ref('全部')
const onlyMyCollected = ref(false)
const revealSpoilers = ref(false)
const lightboxPhoto = ref<MonoPhotoItem | null>(null)

watch(
  () => data.value?.url,
  () => {
    showAllInfobox.value = false
    summaryExpanded.value = false
    activeRoleFilter.value = '全部'
    onlyMyCollected.value = false
    revealSpoilers.value = false
    lightboxPhoto.value = null
  },
)

const visibleInfobox = computed(() => {
  const list = data.value?.infobox || []
  return showAllInfobox.value ? list : list.slice(0, 8)
})

const hasSpoilers = computed(() => {
  if (!data.value)
    return false
  return data.value.works.some(w => w.spoiler) || data.value.relations.some(r => r.spoiler)
})

// 提取当前页作品列表中的职位标签供页内秒筛
const roleFilterChips = computed(() => {
  const works = data.value?.works || []
  const counts = new Map<string, number>()
  for (const w of works) {
    for (const r of w.roles) {
      counts.set(r, (counts.get(r) || 0) + 1)
    }
  }
  const chips = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([role, count]) => ({ role, count }))
  return chips
})

const myCollectedWorksCount = computed(() => {
  if (!data.value)
    return 0
  const fromWorks = data.value.works.filter(w => Boolean(w.collectedStatus)).length
  const fromVoice = data.value.voicePairs.filter(vp => vp.subjects.some(s => Boolean(s.collectedStatus))).length
  return fromWorks + fromVoice
})

const filteredWorks = computed(() => {
  let list = data.value?.works || []
  if (!revealSpoilers.value) {
    list = list.filter(w => !w.spoiler)
  }
  if (onlyMyCollected.value) {
    list = list.filter(w => Boolean(w.collectedStatus))
  }
  if (activeRoleFilter.value !== '全部') {
    list = list.filter(w => w.roles.includes(activeRoleFilter.value))
  }
  return list
})

const filteredVoicePairs = computed(() => {
  let list = data.value?.voicePairs || []
  if (onlyMyCollected.value) {
    list = list.filter(vp => vp.subjects.some(s => Boolean(s.collectedStatus)))
  }
  return list
})

const visibleRelations = computed(() => {
  const list = data.value?.relations || []
  return revealSpoilers.value ? list : list.filter(r => !r.spoiler)
})
</script>

<template>
  <section v-if="data" class="tsu-mono-page">
    <div class="mono-layout">
      <!-- ==================== 左翼常驻肖像与基础档案轨 ==================== -->
      <aside class="mono-rail">
        <div class="portrait-card">
          <div class="portrait-frame">
            <img v-if="data.portrait" :src="data.portrait" :alt="data.nameCn || data.name">
            <div v-else class="portrait-fallback">
              {{ (data.nameCn || data.name).slice(0, 1) }}
            </div>
            <span class="kind-badge">
              {{ data.kind === 'character' ? '虚拟角色' : '现实人物' }}
            </span>
          </div>

          <button
            type="button"
            class="collect-mono-btn tsu-pressable"
            :class="{ 'is-collected': data.isCollected }"
            @click="store.toggleMonoCollect(data)"
          >
            <Check v-if="data.isCollected" :size="14" />
            <Heart v-else :size="14" />
            <span>{{ data.isCollected ? '已收藏' : '加入收藏' }}</span>
            <em v-if="data.totalCollectors > 0" class="tsu-tabular">
              {{ data.totalCollectors.toLocaleString() }}
            </em>
          </button>
        </div>

        <!-- 基础属性档案表 -->
        <div v-if="data.infobox.length > 0" class="rail-box">
          <div class="rb-head">
            <span>档案属性</span>
            <small class="tsu-tabular">{{ data.infobox.length }} 项</small>
          </div>
          <div class="bio-kv-list">
            <div v-for="(f, idx) in visibleInfobox" :key="`${f.label}_${idx}`" class="kv-row">
              <span class="kv-k">{{ f.label }}</span>
              <strong class="kv-v">{{ f.value }}</strong>
            </div>
          </div>
          <button
            v-if="data.infobox.length > 8"
            type="button"
            class="kv-more-btn"
            @click="showAllInfobox = !showAllInfobox"
          >
            <span>{{ showAllInfobox ? '收起部分属性' : `展开其余 ${data.infobox.length - 8} 项` }}</span>
            <ChevronDown :size="12" :class="{ rotated: showAllInfobox }" />
          </button>
        </div>

        <!-- 最近收藏该人物/角色的番友 -->
        <div v-if="data.recentCollectors.length > 0" class="rail-box">
          <div class="rb-head">
            <span>最近谁收藏了</span>
            <a :href="`/${data.kind}/${data.id}/collections`">全部 →</a>
          </div>
          <div class="mini-collectors">
            <a
              v-for="u in data.recentCollectors.slice(0, 6)"
              :key="u.id"
              :href="u.url"
              class="mc-user"
            >
              <img v-if="u.avatar" :src="u.avatar" :alt="u.name" loading="lazy">
              <div class="mc-meta">
                <strong>{{ u.name }}</strong>
                <small>{{ u.time }}</small>
              </div>
            </a>
          </div>
        </div>

        <!-- 推荐目录 -->
        <div v-if="data.recommendedIndices.length > 0" class="rail-box">
          <div class="rb-head">
            <span>收录目录</span>
          </div>
          <div class="rec-indices">
            <div v-for="ix in data.recommendedIndices" :key="ix.id" class="rec-ix-item">
              <a :href="ix.url" class="ix-link">{{ ix.title }}</a>
              <small v-if="ix.authorName">by <a :href="ix.authorUrl">{{ ix.authorName }}</a></small>
            </div>
          </div>
        </div>
      </aside>

      <!-- ==================== 右侧主舞台 ==================== -->
      <div class="mono-stage">
        <!-- 1. 人物双语抬头与全子页切换轨 -->
        <header class="mono-header-card">
          <div class="mh-top">
            <div class="mh-titles">
              <div v-if="data.jobs.length > 0" class="job-pills">
                <span v-for="jb in data.jobs" :key="jb" class="job-pill">{{ jb }}</span>
              </div>
              <h1 class="mono-h1">
                {{ data.nameCn || data.name }}
              </h1>
              <p v-if="data.name && data.nameCn && data.name !== data.nameCn" class="mono-subname">
                {{ data.name }}
              </p>
            </div>

            <div class="mh-tools">
              <button
                v-if="myCollectedWorksCount > 0 && (data.tab === 'overview' || data.tab === 'works' || data.tab === 'voice')"
                type="button"
                class="tool-chip tsu-pressable"
                :class="{ 'is-active': onlyMyCollected }"
                @click="onlyMyCollected = !onlyMyCollected"
              >
                <Sparkles :size="13" />
                <span>我已看/在看 ({{ myCollectedWorksCount }})</span>
              </button>

              <button
                v-if="hasSpoilers"
                type="button"
                class="tool-chip tsu-pressable"
                :class="{ 'is-active': revealSpoilers }"
                @click="revealSpoilers = !revealSpoilers"
              >
                <Eye v-if="revealSpoilers" :size="13" />
                <EyeOff v-else :size="13" />
                <span>{{ revealSpoilers ? '已显剧透关联' : '隐藏剧透关联' }}</span>
              </button>
            </div>
          </div>

          <nav class="mono-tabs" aria-label="人物子栏目">
            <a
              v-for="tb in data.navTabs"
              :key="tb.id"
              :href="tb.href"
              class="mono-tab"
              :class="{ 'is-active': tb.active }"
            >
              {{ tb.label }}
            </a>
          </nav>
        </header>

        <!-- 加载覆盖态 -->
        <div v-if="store.monoLoading" class="mono-loading-bar">
          <Loader2 :size="15" class="spin" />
          <span>正在切换子栏目数据...</span>
        </div>

        <!-- ==================== Tab A: 概览 (`overview`) ==================== -->
        <template v-if="data.tab === 'overview'">
          <!-- 人物/角色简介 -->
          <section v-if="data.summary" class="mono-card">
            <p
              class="mono-summary"
              :class="{ 'is-clamped': !summaryExpanded && data.summary.length > 260 }"
            >
              {{ data.summary }}
            </p>
            <button
              v-if="data.summary.length > 260"
              type="button"
              class="text-expand-btn"
              @click="summaryExpanded = !summaryExpanded"
            >
              <span>{{ summaryExpanded ? '收起简介' : '展开完整人物小传' }}</span>
              <ChevronDown :size="13" :class="{ rotated: summaryExpanded }" />
            </button>
          </section>

          <!-- 声优专属：最近配音角色 × 出演条目对照 -->
          <section v-if="filteredVoicePairs.length > 0" class="mono-card">
            <div class="sec-bar">
              <h2 class="sec-title">
                <Mic :size="15" />
                <span>配音角色代表作</span>
              </h2>
              <a v-if="data.kind === 'person'" :href="`/person/${data.id}/works/voice`" class="sec-more">
                全部配音角色 →
              </a>
            </div>

            <div class="voice-pairs-list">
              <div
                v-for="vp in filteredVoicePairs"
                :key="vp.character.id"
                class="vp-row"
              >
                <a :href="vp.character.url" class="vp-crt">
                  <img v-if="vp.character.avatar" :src="vp.character.avatar" :alt="vp.character.nameCn || vp.character.name" loading="lazy">
                  <div class="vp-crt-meta">
                    <strong>{{ vp.character.nameCn || vp.character.name }}</strong>
                    <small v-if="vp.character.nameCn && vp.character.name !== vp.character.nameCn">
                      {{ vp.character.name }}
                    </small>
                  </div>
                </a>

                <div class="vp-subjects">
                  <a
                    v-for="sub in vp.subjects"
                    :key="sub.id"
                    :href="`/subject/${sub.id}`"
                    class="vp-sub-chip"
                    :class="{ 'is-mine': Boolean(sub.collectedStatus) }"
                  >
                    <img v-if="sub.cover" :src="sub.cover" :alt="sub.title" loading="lazy">
                    <div class="vp-sub-info">
                      <div class="vsi-top">
                        <strong>{{ sub.title }}</strong>
                        <span v-if="sub.role" class="role-tag">{{ sub.role }}</span>
                        <span v-if="sub.collectedStatus" class="mine-badge">★ {{ sub.collectedStatus }}</span>
                      </div>
                      <small v-if="sub.subtitle">{{ sub.subtitle }}</small>
                    </div>
                  </a>
                </div>
              </div>
            </div>
          </section>

          <!-- 出演作品 / 参与制作矩阵 -->
          <section v-if="data.works.length > 0" class="mono-card">
            <div class="sec-bar">
              <div class="sec-bar-left">
                <h2 class="sec-title">
                  <Film :size="15" />
                  <span>{{ data.kind === 'character' ? '登场出演作品' : '参与制作作品' }}</span>
                </h2>

                <div v-if="roleFilterChips.length > 1" class="inline-role-chips">
                  <button
                    type="button"
                    class="r-chip"
                    :class="{ 'is-active': activeRoleFilter === '全部' }"
                    @click="activeRoleFilter = '全部'"
                  >
                    全部
                  </button>
                  <button
                    v-for="rc in roleFilterChips"
                    :key="rc.role"
                    type="button"
                    class="r-chip"
                    :class="{ 'is-active': activeRoleFilter === rc.role }"
                    @click="activeRoleFilter = rc.role"
                  >
                    {{ rc.role }} <em class="tsu-tabular">{{ rc.count }}</em>
                  </button>
                </div>
              </div>

              <a v-if="data.kind === 'person'" :href="`/person/${data.id}/works`" class="sec-more">
                全部作品库 →
              </a>
            </div>

            <div class="works-grid">
              <div
                v-for="wk in filteredWorks"
                :key="`${wk.subjectId}_${wk.roles.join('-')}`"
                class="work-card"
                :class="{ 'is-mine': Boolean(wk.collectedStatus) }"
              >
                <a :href="`/subject/${wk.subjectId}`" class="wk-cover">
                  <img v-if="wk.cover" :src="wk.cover" :alt="wk.title" loading="lazy">
                </a>

                <div class="wk-body">
                  <div class="wk-badges">
                    <span v-for="rl in wk.roles" :key="rl" class="role-tag">{{ rl }}</span>
                    <span v-if="wk.collectedStatus" class="mine-badge">★ {{ wk.collectedStatus }}</span>
                    <span v-if="wk.score" class="score-pill tsu-tabular">{{ wk.score.toFixed(1) }}</span>
                  </div>

                  <a :href="`/subject/${wk.subjectId}`" class="wk-title">{{ wk.title }}</a>
                  <small v-if="wk.subtitle" class="wk-sub">{{ wk.subtitle }}</small>
                  <small v-if="wk.info" class="wk-info">{{ wk.info }}</small>

                  <!-- 角色对应配音演员 -->
                  <div v-if="wk.actors.length > 0" class="wk-actors">
                    <a
                      v-for="ac in wk.actors"
                      :key="ac.id"
                      :href="ac.url"
                      class="actor-chip"
                    >
                      <img v-if="ac.avatar" :src="ac.avatar" :alt="ac.name" loading="lazy">
                      <span>{{ ac.tag }}: {{ ac.name }}</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- 角色关系谱系 / 常合作搭档 -->
          <section v-if="visibleRelations.length > 0 || data.collabs.length > 0" class="mono-card">
            <div class="sec-bar">
              <h2 class="sec-title">
                <Users :size="15" />
                <span>{{ visibleRelations.length > 0 ? '关联角色与人物' : '高频合作搭档' }}</span>
              </h2>
              <a v-if="data.kind === 'person' && data.collabs.length > 0" :href="`/person/${data.id}/collabs`" class="sec-more">
                全部合作记录 →
              </a>
            </div>

            <div v-if="visibleRelations.length > 0" class="rel-people-grid">
              <a
                v-for="rel in visibleRelations"
                :key="`${rel.kind}_${rel.id}_${rel.relation}`"
                :href="rel.url"
                class="rel-person-card"
              >
                <img v-if="rel.avatar" :src="rel.avatar" :alt="rel.name" loading="lazy">
                <div class="rpc-meta">
                  <span class="rpc-rel">{{ rel.relation }}</span>
                  <strong>{{ rel.name }}</strong>
                </div>
              </a>
            </div>

            <div v-if="data.collabs.length > 0" class="rel-people-grid">
              <a
                v-for="cb in data.collabs"
                :key="cb.id"
                :href="cb.url"
                class="rel-person-card"
              >
                <img v-if="cb.avatar" :src="cb.avatar" :alt="cb.name" loading="lazy">
                <div class="rpc-meta">
                  <div class="rpc-top">
                    <strong>{{ cb.name }}</strong>
                    <em v-if="cb.countText" class="tsu-tabular">{{ cb.countText }}</em>
                  </div>
                  <small v-if="cb.jobs.length > 0">{{ cb.jobs.join(' · ') }}</small>
                </div>
              </a>
            </div>
          </section>

          <!-- 相册精选预览 -->
          <section v-if="data.photos.length > 0" class="mono-card">
            <div class="sec-bar">
              <h2 class="sec-title">
                <ImageIcon :size="15" />
                <span>相册</span>
              </h2>
              <a :href="`/${data.kind}/${data.id}/album`" class="sec-more">全部相册 →</a>
            </div>
            <div class="photo-strip">
              <button
                v-for="ph in data.photos.slice(0, 6)"
                :key="ph.id"
                type="button"
                class="photo-thumb"
                @click="lightboxPhoto = ph"
              >
                <img :src="ph.src" :alt="ph.caption" loading="lazy">
              </button>
            </div>
          </section>

          <!-- 底部角色/人物讨论楼 -->
          <CommentThreadPanel
            scope="mono"
            :page-url="data.url"
            :floors="data.floors"
            :reply-form="data.replyForm"
            :title="data.kind === 'character' ? '角色吐槽箱' : '人物讨论楼'"
          />
        </template>

        <!-- ==================== Tab B: 全量参与作品 (`works`) / 配音角色 (`voice`) ==================== -->
        <template v-else-if="data.tab === 'works' || data.tab === 'voice'">
          <section v-if="data.facets.length > 0 || data.sortOptions.length > 0" class="mono-card filter-card">
            <div v-for="fg in data.facets" :key="fg.title" class="facet-row">
              <span class="facet-title">{{ fg.title }}</span>
              <div class="facet-pills">
                <a
                  v-for="opt in fg.options"
                  :key="opt.href"
                  :href="opt.href"
                  class="facet-pill"
                  :class="{ 'is-active': opt.active }"
                >
                  {{ opt.label }}
                </a>
              </div>
            </div>

            <div v-if="data.sortOptions.length > 0" class="facet-row">
              <span class="facet-title">排序</span>
              <div class="facet-pills">
                <a
                  v-for="so in data.sortOptions"
                  :key="so.href"
                  :href="so.href"
                  class="facet-pill"
                  :class="{ 'is-active': so.active }"
                >
                  {{ so.label }}
                </a>
              </div>
            </div>
          </section>

          <section v-if="data.tab === 'voice'" class="mono-card">
            <div v-if="filteredVoicePairs.length === 0" class="empty-box">
              没有符合条件的配音角色记录
            </div>
            <div v-else class="voice-pairs-list">
              <div v-for="vp in filteredVoicePairs" :key="vp.character.id" class="vp-row">
                <a :href="vp.character.url" class="vp-crt">
                  <img v-if="vp.character.avatar" :src="vp.character.avatar" :alt="vp.character.nameCn || vp.character.name" loading="lazy">
                  <div class="vp-crt-meta">
                    <strong>{{ vp.character.nameCn || vp.character.name }}</strong>
                    <small v-if="vp.character.nameCn && vp.character.name !== vp.character.nameCn">
                      {{ vp.character.name }}
                    </small>
                  </div>
                </a>
                <div class="vp-subjects">
                  <a
                    v-for="sub in vp.subjects"
                    :key="sub.id"
                    :href="`/subject/${sub.id}`"
                    class="vp-sub-chip"
                    :class="{ 'is-mine': Boolean(sub.collectedStatus) }"
                  >
                    <img v-if="sub.cover" :src="sub.cover" :alt="sub.title" loading="lazy">
                    <div class="vp-sub-info">
                      <div class="vsi-top">
                        <strong>{{ sub.title }}</strong>
                        <span v-if="sub.role" class="role-tag">{{ sub.role }}</span>
                        <span v-if="sub.collectedStatus" class="mine-badge">★ {{ sub.collectedStatus }}</span>
                      </div>
                      <small v-if="sub.subtitle">{{ sub.subtitle }}</small>
                    </div>
                  </a>
                </div>
              </div>
            </div>
          </section>

          <section v-else class="mono-card">
            <div v-if="filteredWorks.length === 0" class="empty-box">
              没有符合条件的作品记录
            </div>
            <div v-else class="works-grid">
              <div
                v-for="wk in filteredWorks"
                :key="`${wk.subjectId}_${wk.roles.join('-')}`"
                class="work-card"
                :class="{ 'is-mine': Boolean(wk.collectedStatus) }"
              >
                <a :href="`/subject/${wk.subjectId}`" class="wk-cover">
                  <img v-if="wk.cover" :src="wk.cover" :alt="wk.title" loading="lazy">
                </a>
                <div class="wk-body">
                  <div class="wk-badges">
                    <span v-for="rl in wk.roles" :key="rl" class="role-tag">{{ rl }}</span>
                    <span v-if="wk.collectedStatus" class="mine-badge">★ {{ wk.collectedStatus }}</span>
                    <span v-if="wk.rank" class="rank-pill tsu-tabular">#{{ wk.rank }}</span>
                    <span v-if="wk.score" class="score-pill tsu-tabular">{{ wk.score.toFixed(1) }}</span>
                  </div>
                  <a :href="`/subject/${wk.subjectId}`" class="wk-title">{{ wk.title }}</a>
                  <small v-if="wk.subtitle" class="wk-sub">{{ wk.subtitle }}</small>
                  <small v-if="wk.info" class="wk-info">{{ wk.info }}</small>
                </div>
              </div>
            </div>
          </section>
        </template>

        <!-- ==================== Tab C: 合作搭档专页 (`collabs`) ==================== -->
        <section v-else-if="data.tab === 'collabs'" class="mono-card">
          <div class="sec-bar">
            <h2 class="sec-title">
              <Award :size="15" />
              <span>与「{{ data.nameCn || data.name }}」合作的人物</span>
            </h2>
          </div>
          <div v-if="data.collabs.length === 0" class="empty-box">
            暂无合作统计记录
          </div>
          <div v-else class="collabs-full-grid">
            <a
              v-for="cb in data.collabs"
              :key="cb.id"
              :href="cb.url"
              class="collab-card"
            >
              <img v-if="cb.avatar" :src="cb.avatar" :alt="cb.name" loading="lazy">
              <div class="cb-info">
                <div class="cb-top">
                  <strong>{{ cb.name }}</strong>
                  <span v-if="cb.countText" class="cb-count tsu-tabular">合作 {{ cb.countText }}</span>
                </div>
                <div v-if="cb.jobs.length > 0" class="cb-jobs">
                  <span v-for="j in cb.jobs" :key="j">{{ j }}</span>
                </div>
              </div>
            </a>
          </div>
        </section>

        <!-- ==================== Tab D: 相册 (`album`) ==================== -->
        <section v-else-if="data.tab === 'album'" class="mono-card">
          <div v-if="data.photos.length === 0" class="empty-box">
            暂无相册图片
          </div>
          <div v-else class="album-grid">
            <button
              v-for="ph in data.photos"
              :key="ph.id"
              type="button"
              class="album-card"
              @click="lightboxPhoto = ph"
            >
              <img :src="ph.src" :alt="ph.caption" loading="lazy">
              <span v-if="ph.caption">{{ ph.caption }}</span>
            </button>
          </div>
        </section>

        <!-- ==================== Tab E: 收藏用户列表 (`collections`) ==================== -->
        <section v-else-if="data.tab === 'collections'" class="mono-card">
          <div v-if="data.collectors.length === 0" class="empty-box">
            暂无公开收藏用户
          </div>
          <div v-else class="collectors-grid">
            <a
              v-for="u in data.collectors"
              :key="u.id"
              :href="u.url"
              class="collector-card"
            >
              <img v-if="u.avatar" :src="u.avatar" :alt="u.name" loading="lazy">
              <div class="cc-meta">
                <strong>{{ u.name }}</strong>
                <small>{{ u.time }}</small>
              </div>
            </a>
          </div>
        </section>

        <!-- 通用分页条 -->
        <nav
          v-if="data.pagination.pages.length > 1 || data.pagination.prevHref || data.pagination.nextHref"
          class="mono-pager tsu-tabular"
        >
          <a v-if="data.pagination.prevHref" :href="data.pagination.prevHref" class="pg-btn">
            <ChevronLeft :size="14" /> 上一页
          </a>
          <a
            v-for="p in data.pagination.pages"
            :key="p.label"
            :href="p.href || undefined"
            class="pg-num"
            :class="{ 'is-active': p.active }"
          >
            {{ p.label }}
          </a>
          <a v-if="data.pagination.nextHref" :href="data.pagination.nextHref" class="pg-btn">
            下一页 <ChevronRight :size="14" />
          </a>
        </nav>
      </div>
    </div>

    <!-- 相册大图预览灯箱 -->
    <Transition name="fade">
      <div v-if="lightboxPhoto" class="mono-lightbox" @click="lightboxPhoto = null">
        <div class="lb-inner" @click.stop>
          <button type="button" class="lb-close" @click="lightboxPhoto = null">
            <X :size="18" />
          </button>
          <img :src="lightboxPhoto.src" :alt="lightboxPhoto.caption">
          <p v-if="lightboxPhoto.caption">
            {{ lightboxPhoto.caption }}
          </p>
        </div>
      </div>
    </Transition>
  </section>

  <section v-else class="mono-empty-loading">
    <Loader2 :size="22" class="spin" />
    <span>正在载入人物档案...</span>
  </section>
</template>

<style scoped>
.mono-layout {
  display: grid;
  grid-template-columns: 256px minmax(0, 1fr);
  gap: 30px;
  align-items: start;
}

@media (max-width: 960px) {
  .mono-layout {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}

/* 左翼常驻档案轨 */
.mono-rail {
  position: sticky;
  top: 22px;
  max-height: calc(100vh - 38px);
  overflow-y: auto;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mono-rail::-webkit-scrollbar {
  display: none;
}

@media (max-width: 960px) {
  .mono-rail {
    position: static;
    max-height: none;
  }
}

.portrait-card,
.rail-box {
  padding: 13px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.portrait-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
}

.portrait-frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center top;
}

.portrait-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 42px;
  font-weight: 800;
  color: var(--tsu-text-3);
}

.kind-badge {
  position: absolute;
  top: 9px;
  left: 9px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: rgba(18, 22, 20, 0.72);
  backdrop-filter: blur(10px);
  color: #f4f7f2;
  font-size: 11px;
  font-weight: 700;
}

.collect-mono-btn {
  width: 100%;
  height: 36px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #fff;
  font-size: 12.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.collect-mono-btn.is-collected {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.collect-mono-btn em {
  font-style: normal;
  font-size: 11px;
  opacity: 0.85;
}

.rb-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 720;
}

.rb-head small,
.rb-head a {
  font-size: 11px;
  font-weight: 600;
  color: var(--tsu-text-3);
}

.rb-head a:hover {
  color: var(--tsu-primary-ink);
}

.bio-kv-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kv-row {
  display: grid;
  grid-template-columns: 74px minmax(0, 1fr);
  gap: 8px;
  font-size: 12px;
  line-height: 1.45;
}

.kv-k {
  color: var(--tsu-text-3);
}

.kv-v {
  font-weight: 600;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.kv-more-btn,
.text-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-primary-ink);
}

.rotated {
  transform: rotate(180deg);
}

.mini-collectors,
.rec-indices {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.mc-user {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mc-user img {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
}

.mc-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.mc-meta strong {
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mc-meta small {
  font-size: 10.5px;
  color: var(--tsu-text-3);
}

.rec-ix-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ix-link {
  font-size: 12px;
  font-weight: 650;
  color: var(--tsu-text-1);
}

.ix-link:hover {
  color: var(--tsu-primary-ink);
}

.rec-ix-item small {
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* 右侧主舞台 */
.mono-stage {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.mono-header-card,
.mono-card {
  padding: 18px 20px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
}

.mh-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.job-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 6px;
}

.job-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 700;
}

.mono-h1 {
  font-size: 26px;
  font-weight: 820;
  line-height: 1.2;
}

.mono-subname {
  margin-top: 3px;
  font-family: var(--tsu-font-jp);
  font-size: 13.5px;
  color: var(--tsu-text-3);
}

.mh-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tool-chip {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.tool-chip.is-active {
  background: var(--tsu-primary);
  border-color: transparent;
  color: #fff;
}

.mono-tabs {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mono-tab {
  padding: 5px 13px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 660;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
}

.mono-tab.is-active {
  background: var(--tsu-primary);
  color: #fff;
}

.mono-loading-bar {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.mono-summary {
  font-size: 13.5px;
  line-height: 1.74;
  color: var(--tsu-text-1);
  white-space: pre-line;
}

.mono-summary.is-clamped {
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.text-expand-btn {
  margin-top: 8px;
}

.sec-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.sec-bar-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.sec-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 760;
}

.sec-more {
  font-size: 12px;
  font-weight: 650;
  color: var(--tsu-primary-ink);
}

.inline-role-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.r-chip {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.r-chip em {
  font-style: normal;
  opacity: 0.75;
}

.r-chip.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

/* 作品矩阵与已看高亮 */
.works-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
}

@media (max-width: 720px) {
  .works-grid {
    grid-template-columns: 1fr;
  }
}

.work-card {
  display: flex;
  gap: 12px;
  padding: 10px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  transition: border-color 0.16s ease, transform 0.16s ease;
}

.work-card:hover {
  transform: translateY(-1px);
  border-color: var(--tsu-border);
}

.work-card.is-mine {
  background: color-mix(in srgb, var(--tsu-primary-soft) 45%, var(--tsu-surface-subtle));
  border-color: color-mix(in srgb, var(--tsu-primary) 34%, transparent);
}

.wk-cover {
  width: 58px;
  height: 80px;
  flex-shrink: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--tsu-surface);
}

.wk-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.wk-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.wk-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.role-tag {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  font-size: 10.5px;
  font-weight: 680;
  color: var(--tsu-text-2);
}

.mine-badge {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #fff;
  font-size: 10.5px;
  font-weight: 720;
}

.score-pill,
.rank-pill {
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 760;
  color: var(--tsu-primary-ink);
}

.wk-title {
  font-size: 13.5px;
  font-weight: 720;
  color: var(--tsu-text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wk-title:hover {
  color: var(--tsu-primary-ink);
}

.wk-sub,
.wk-info {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wk-actors {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.actor-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px 2px 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  font-size: 11px;
  color: var(--tsu-text-2);
}

.actor-chip img {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  object-fit: cover;
}

/* 声优配音角色 × 条目对照 */
.voice-pairs-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vp-row {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  align-items: center;
}

@media (max-width: 680px) {
  .vp-row {
    grid-template-columns: 1fr;
  }
}

.vp-crt {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.vp-crt img {
  width: 46px;
  height: 46px;
  border-radius: 11px;
  object-fit: cover;
  object-position: center 18%;
  flex-shrink: 0;
}

.vp-crt-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.vp-crt-meta strong {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vp-crt-meta small {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.vp-subjects {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vp-sub-chip {
  flex: 1;
  min-width: 210px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 9px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
}

.vp-sub-chip.is-mine {
  border-color: var(--tsu-primary);
}

.vp-sub-chip img {
  width: 34px;
  height: 46px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
}

.vp-sub-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.vsi-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.vsi-top strong {
  font-size: 12.5px;
}

.vp-sub-info small {
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* 关联人物与合作搭档网格 */
.rel-people-grid,
.collabs-full-grid,
.collectors-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 9px;
}

.rel-person-card,
.collab-card,
.collector-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
}

.rel-person-card:hover,
.collab-card:hover,
.collector-card:hover {
  background: var(--tsu-surface-hover);
}

.rel-person-card img,
.collab-card img,
.collector-card img {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  object-position: center 20%;
  flex-shrink: 0;
}

.rpc-meta,
.cb-info,
.cc-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rpc-rel {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--tsu-primary-ink);
}

.rpc-top,
.cb-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rpc-top em,
.cb-count {
  font-style: normal;
  font-size: 11px;
  font-weight: 700;
  color: var(--tsu-primary-ink);
}

.cb-jobs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* 筛选栏、相册与分页 */
.filter-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.facet-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.facet-title {
  flex-shrink: 0;
  padding-top: 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--tsu-text-3);
}

.facet-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.facet-pill {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.facet-pill.is-active {
  background: var(--tsu-primary);
  color: #fff;
  font-weight: 660;
}

.photo-strip {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 8px;
}

.photo-thumb,
.album-card {
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
}

.photo-thumb img {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
}

.album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 12px;
}

.album-card {
  display: flex;
  flex-direction: column;
  text-align: left;
}

.album-card img {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
}

.album-card span {
  padding: 7px 9px;
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.mono-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 0;
}

.pg-btn,
.pg-num {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pg-num.is-active {
  background: var(--tsu-primary);
  border-color: transparent;
  color: #fff;
  font-weight: 700;
}

.empty-box,
.mono-empty-loading {
  padding: 40px 20px;
  text-align: center;
  color: var(--tsu-text-3);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

/* 相册灯箱 */
.mono-lightbox {
  position: fixed;
  inset: 0;
  z-index: 999;
  background: rgba(10, 12, 11, 0.82);
  backdrop-filter: blur(12px);
  display: grid;
  place-items: center;
  padding: 28px;
}

.lb-inner {
  position: relative;
  max-width: min(86vw, 760px);
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.lb-inner img {
  max-width: 100%;
  max-height: 80vh;
  border-radius: var(--radius-lg);
  object-fit: contain;
}

.lb-inner p {
  color: #f0f4ef;
  font-size: 13px;
}

.lb-close {
  position: absolute;
  top: -14px;
  right: -14px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgba(30, 34, 30, 0.9);
  color: #fff;
  display: grid;
  place-items: center;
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
