<script setup lang="ts">
/**
 * 个人空间与时光机全板块视图 (`UserView.vue`)
 *
 * 完整覆盖 Bangumi 个人主页可访问的全部一级页面与二级切换：
 * 1. 时光机概览 (`/user/:uid`)：顶部身份名片 + 签名与可复制外站铭牌 + 六维统计直方图切换 + 五大频道在看/看过橱窗 + 时间胶囊速览 + 日志/目录/人物/好友/小组；
 * 2. 收藏片单 (`/{anime|book|music|game|real}/list/:uid[/:status]`)：五频道 × 六态（概览/在X/X过/想X/搁置/抛弃）+ 排序 + 右侧个人标签云快筛 + 列表/海报/紧凑三视图 + 本人片单页内快捷改分/改状态/改短评；
 * 3. 时间胶囊 (`/user/:uid/timeline`)：10+ 维度筛选 + 本人直接发布状态吐槽 + 日期分组时间轴；
 * 4. 人物 (`/user/:uid/mono[/{character|person}]`)：概览双区与角色/现实人物网格；
 * 5. 日志 (`/user/:uid/blog[/tag/:tag]`)：图文摘要列表 + 右侧日志标签云；
 * 6. 目录 (`/user/:uid/index[/collect]`)：创建/收藏目录切换 + 收录条目构成徽章；
 * 7. 小组 (`/user/:uid/groups`)：加入的小组四列网格与页内检索；
 * 8. 好友 (`/user/:uid/friends` · `/user/:uid/rev_friends`)：双向关注好友切换与即时检索串门；
 * 9. 维基 (`/user/:uid/wiki[/:sub]`)：全 13 类维基编辑贡献流水与分页。
 */
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  LayoutGrid,
  LayoutList,
  Loader2,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  Rows3,
  Rss,
  Search,
  Send,
  Settings,
  Star,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import TopicLikeBar from './TopicLikeBar.vue'
import type {
  CollectionState,
  CollectionStatusSlug,
  InterestType,
  SubjectCategory,
  TimelineEntry,
  TimelineRepliesData,
  UserCollectionItem,
  UserNetworkBadge,
  UserStatsSummary,
} from '~/types/bangumi'
import { getActionVerb } from '~/utils/url'

const store = useTsugumiStore()

const data = computed(() => store.activeUserPage)

// 时光机概览统计维度切换
const activeStatsChannel = ref<SubjectCategory>('all')
const localFilterKeyword = ref('')
const tagSearchKeyword = ref('')
const pageJumpInput = ref('')
const sayDraft = ref('')
const postingSay = ref(false)

// 时间胶囊：单条删除二次确认与内联状态回复抽屉
const confirmDeleteTmlId = ref('')
const deletingTmlId = ref('')
const openReplyTmlId = ref('')
const replyLoadingId = ref('')
const replyPostingId = ref('')
const replyDataMap = ref<Record<string, TimelineRepliesData>>({})
const replyDraftMap = ref<Record<string, string>>({})

// 本人收藏片单内联编辑状态
const editingItemId = ref('')
const editForm = reactive<CollectionState>({
  interest: '2',
  rating: 0,
  tags: '',
  comment: '',
  privacy: false,
})
const savingEdit = ref(false)

watch(
  () => store.currentUserUrl,
  () => {
    localFilterKeyword.value = ''
    tagSearchKeyword.value = ''
    pageJumpInput.value = ''
    editingItemId.value = ''
    confirmDeleteTmlId.value = ''
    openReplyTmlId.value = ''
  },
)

const collectionChannels: Array<{ id: Exclude<SubjectCategory, 'all'>, label: string }> = [
  { id: 'anime', label: '动画' },
  { id: 'book', label: '书籍' },
  { id: 'music', label: '音乐' },
  { id: 'game', label: '游戏' },
  { id: 'real', label: '三次元' },
]

const statsTabs = computed(() => {
  const map = data.value?.statsByChannel || {}
  const order: Array<{ id: SubjectCategory, label: string }> = [
    { id: 'all', label: '全部' },
    { id: 'anime', label: '动画' },
    { id: 'book', label: '书籍' },
    { id: 'music', label: '音乐' },
    { id: 'game', label: '游戏' },
    { id: 'real', label: '三次元' },
  ]
  return order.filter(o => Boolean(map[o.id]))
})

const currentStats = computed<UserStatsSummary | null>(() => {
  const map = data.value?.statsByChannel
  if (!map)
    return null
  if (data.value?.tab === 'collections') {
    const ch = data.value.collection.channel
    return map[ch] || map.all || Object.values(map)[0] || null
  }
  return map[activeStatsChannel.value] || map.all || Object.values(map)[0] || null
})

const filteredCollectionItems = computed(() => {
  const list = data.value?.collection.items || []
  const kw = localFilterKeyword.value.trim().toLowerCase()
  if (!kw)
    return list
  return list.filter(it =>
    it.title.toLowerCase().includes(kw)
    || it.subtitle.toLowerCase().includes(kw)
    || it.info.toLowerCase().includes(kw)
    || it.comment.toLowerCase().includes(kw)
    || it.tags.some(t => t.toLowerCase().includes(kw)),
  )
})

const filteredUserTags = computed(() => {
  const list = data.value?.collection.tags || []
  const kw = tagSearchKeyword.value.trim().toLowerCase()
  if (!kw)
    return list
  return list.filter(t => t.name.toLowerCase().includes(kw))
})

const filteredMonoItems = computed(() => {
  const list = data.value?.mono.items || []
  const kw = localFilterKeyword.value.trim().toLowerCase()
  if (!kw)
    return list
  return list.filter(m => m.name.toLowerCase().includes(kw) || m.subtitle.toLowerCase().includes(kw))
})

const filteredFriends = computed(() => {
  const list = data.value?.friends.items || []
  const kw = localFilterKeyword.value.trim().toLowerCase()
  if (!kw)
    return list
  return list.filter(f => f.name.toLowerCase().includes(kw) || f.id.toLowerCase().includes(kw))
})

const filteredGroups = computed(() => {
  const list = data.value?.groups.items || []
  const kw = localFilterKeyword.value.trim().toLowerCase()
  if (!kw)
    return list
  return list.filter(g => g.name.toLowerCase().includes(kw))
})

const interestOptions = computed<Array<{ id: InterestType, label: string }>>(() => {
  const verb = getActionVerb(data.value?.collection.channel || 'anime')
  return [
    { id: '1', label: `想${verb}` },
    { id: '2', label: `${verb}过` },
    { id: '3', label: `在${verb}` },
    { id: '4', label: '搁置' },
    { id: '5', label: '抛弃' },
  ]
})

function statusSlugToInterest(slug: CollectionStatusSlug): InterestType {
  if (slug === 'wish')
    return '1'
  if (slug === 'do')
    return '3'
  if (slug === 'on_hold')
    return '4'
  if (slug === 'dropped')
    return '5'
  return '2'
}

function openItemEditor(item: UserCollectionItem) {
  if (editingItemId.value === item.id) {
    editingItemId.value = ''
    return
  }
  editingItemId.value = item.id
  editForm.interest = statusSlugToInterest(data.value?.collection.status || 'collect')
  editForm.rating = item.myStars || 0
  editForm.tags = item.tags.join(' ')
  editForm.comment = item.comment || ''
  editForm.privacy = false
}

async function submitItemEdit(item: UserCollectionItem) {
  savingEdit.value = true
  try {
    await store.saveUserListCollection(item, { ...editForm })
    editingItemId.value = ''
  }
  finally {
    savingEdit.value = false
  }
}

async function handleRemoveItem(item: UserCollectionItem) {
  editingItemId.value = ''
  await store.removeUserListCollection(item)
}

function onBioClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target)
    return
  const mask = target.closest('.tsu-text-mask') as HTMLElement | null
  if (mask) {
    mask.classList.toggle('is-revealed')
    return
  }
  const anchor = target.closest('a[href]') as HTMLAnchorElement | null
  if (anchor) {
    const href = anchor.getAttribute('href') || ''
    if (href.startsWith('/') && !href.startsWith('//')) {
      openNavHref(href, e)
    }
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

function switchCollectionChannel(ch: Exclude<SubjectCategory, 'all'>) {
  if (!data.value)
    return
  const uid = encodeURIComponent(data.value.owner.id)
  const curStatus = data.value.collection.status
  const suffix = curStatus === 'overview' ? '' : `/${curStatus}`
  store.navigateTo(`/${ch}/list/${uid}${suffix}`)
}

function clearActiveCollectionTag() {
  if (!data.value)
    return
  const u = new URL(data.value.url, 'https://bgm.tv')
  u.searchParams.delete('tag')
  u.searchParams.delete('page')
  store.navigateTo(`${u.pathname}${u.search}`)
}

function submitPageJump() {
  if (!data.value)
    return
  const n = Number.parseInt(pageJumpInput.value.trim(), 10)
  if (!n || n < 1)
    return
  const u = new URL(data.value.url, 'https://bgm.tv')
  u.searchParams.set('page', String(n))
  pageJumpInput.value = ''
  store.navigateTo(`${u.pathname}${u.search}`)
}

async function copyBadgeValue(badge: UserNetworkBadge) {
  if (badge.href)
    return
  try {
    await navigator.clipboard.writeText(badge.value)
    store.pushToast(`已复制 ${badge.service}：${badge.value}`, 'success')
  }
  catch {
    store.pushToast(`${badge.service}：${badge.value}`, 'info')
  }
}

async function handlePostSay() {
  const txt = sayDraft.value.trim()
  if (!txt || postingSay.value)
    return
  postingSay.value = true
  try {
    await store.submitUserTimelineSay(txt)
    sayDraft.value = ''
  }
  catch (err: any) {
    store.pushToast(`发布失败：${err?.message || '未知错误'}`, 'error')
  }
  finally {
    postingSay.value = false
  }
}

function canDeleteTimelineItem(item: TimelineEntry): boolean {
  if (item.deleteUrl)
    return true
  return Boolean(data.value?.owner.isSelf && /^tml_\d+$/.test(item.id))
}

async function confirmDeleteTimeline(item: TimelineEntry) {
  if (deletingTmlId.value)
    return
  deletingTmlId.value = item.id
  try {
    const ok = await store.deleteUserTimelineEntry(item)
    if (ok) {
      if (confirmDeleteTmlId.value === item.id)
        confirmDeleteTmlId.value = ''
      if (openReplyTmlId.value === item.id)
        openReplyTmlId.value = ''
    }
  }
  finally {
    deletingTmlId.value = ''
  }
}

async function toggleTimelineReplies(item: TimelineEntry) {
  if (!item.replyUrl)
    return
  if (openReplyTmlId.value === item.id) {
    openReplyTmlId.value = ''
    return
  }
  openReplyTmlId.value = item.id
  if (replyDataMap.value[item.id])
    return
  replyLoadingId.value = item.id
  try {
    const res = await store.loadTimelineReplies(item.replyUrl)
    replyDataMap.value = { ...replyDataMap.value, [item.id]: res }
    if (res.replies.length > (item.replyCount || 0)) {
      item.replyCount = res.replies.length
    }
  }
  catch (err: any) {
    store.pushToast(`加载回复失败：${err?.message || '网络异常'}`, 'error')
  }
  finally {
    if (replyLoadingId.value === item.id)
      replyLoadingId.value = ''
  }
}

async function handleSubmitTimelineReply(item: TimelineEntry) {
  const form = replyDataMap.value[item.id]
  const draft = (replyDraftMap.value[item.id] || '').trim()
  if (!form || !draft || replyPostingId.value)
    return
  replyPostingId.value = item.id
  try {
    const fresh = await store.replyToTimelineEntry(item, form, draft)
    replyDataMap.value = { ...replyDataMap.value, [item.id]: fresh }
    replyDraftMap.value = { ...replyDraftMap.value, [item.id]: '' }
  }
  catch (err: any) {
    store.pushToast(`回复失败：${err?.message || '未知错误'}`, 'error')
  }
  finally {
    replyPostingId.value = ''
  }
}
</script>

<template>
  <section v-if="data" class="tsu-user" :class="{ 'is-loading': store.userLoading }">
    <!-- 顶部统一个人主页抬头卡与一级导航轨 -->
    <header class="user-hero-card">
      <div class="hero-main">
        <div class="hero-identity">
          <div class="avatar-frame" @click="store.navigateTo(`/user/${encodeURIComponent(data.owner.id)}`)">
            <img
              v-if="data.owner.avatar"
              :src="data.owner.avatar"
              :alt="data.owner.name"
              class="hero-avatar"
            >
            <div v-else class="hero-avatar placeholder">
              {{ data.owner.name.slice(0, 1) }}
            </div>
          </div>

          <div class="identity-meta">
            <div class="name-row">
              <h1 class="owner-name">
                {{ data.owner.name }}
              </h1>
              <span class="uid-chip tsu-tabular">@{{ data.owner.id }}</span>
              <span v-if="data.owner.isSelf" class="role-badge self">我的空间</span>
              <span v-else-if="data.owner.isFriend" class="role-badge friend">好友</span>
              <span v-if="data.owner.joinDate" class="join-pill tsu-tabular">{{ data.owner.joinDate }} 加入</span>
            </div>

            <!-- 访客视角：电波同步率条 -->
            <div v-if="!data.owner.isSelf && data.owner.syncPercent != null" class="sync-strip">
              <span class="sync-lbl">电波同步率</span>
              <div class="sync-track">
                <div class="sync-fill" :style="{ width: `${Math.min(100, Math.max(0, data.owner.syncPercent))}%` }" />
              </div>
              <strong class="sync-val tsu-tabular">{{ data.owner.syncPercent.toFixed(1) }}%</strong>
              <span v-if="data.owner.syncCommonCount != null" class="sync-common tsu-tabular">
                · {{ data.owner.syncCommonCount }} 个共同喜好
              </span>
            </div>
          </div>
        </div>

        <!-- 右侧个人操作区 -->
        <div class="hero-actions">
          <a
            v-if="data.owner.isSelf"
            href="/settings"
            class="act-pill subtle tsu-pressable"
          >
            <Settings :size="14" />
            <span>账号设置</span>
          </a>
          <template v-else>
            <button
              v-if="data.owner.connectHref || data.owner.disconnectHref || store.isDevMock"
              type="button"
              class="act-pill tsu-pressable"
              :class="data.owner.isFriend ? 'subtle' : 'primary'"
              @click="store.toggleUserFriendRelation(data)"
            >
              <UserCheck v-if="data.owner.isFriend" :size="14" />
              <UserPlus v-else :size="14" />
              <span>{{ data.owner.isFriend ? '已是好友' : '加为好友' }}</span>
            </button>
            <a
              v-if="data.owner.pmHref"
              :href="data.owner.pmHref"
              class="act-pill subtle tsu-pressable"
            >
              <Mail :size="14" />
              <span>发私信</span>
            </a>
          </template>
        </div>
      </div>

      <!-- 一级页面胶囊导航栏（全覆盖 10 大入口） -->
      <nav class="user-primary-tabs tsu-scroll-thin" aria-label="个人主页一级导航">
        <template v-for="nt in data.navTabs" :key="nt.id">
          <a
            v-if="nt.external"
            :href="nt.href"
            target="_blank"
            rel="noopener noreferrer"
            class="u-tab-pill is-ext"
          >
            <span>{{ nt.label }}</span>
            <ArrowUpRight :size="12" />
          </a>
          <a
            v-else
            :href="nt.href"
            class="u-tab-pill tsu-pressable"
            :class="{ 'is-active': nt.active }"
            @click="openNavHref(nt.href, $event)"
          >
            <span>{{ nt.label }}</span>
          </a>
        </template>
      </nav>
    </header>

    <!-- ===================================================================== -->
    <!-- 1. 时光机概览 (`/user/:uid`)                                           -->
    <!-- ===================================================================== -->
    <div v-if="data.tab === 'overview'" class="overview-stage">
      <!-- 签名档与外站身份铭牌 -->
      <section
        v-if="store.settings.userOverviewSections.bio && (data.owner.bioHtml || data.owner.bio || data.owner.networkServices.length > 0)"
        class="user-card bio-card"
      >
        <div
          v-if="data.owner.bioHtml"
          class="bio-rich-body"
          @click="onBioClick"
          v-html="data.owner.bioHtml"
        />
        <p v-else-if="data.owner.bio" class="bio-quote">
          {{ data.owner.bio }}
        </p>
        <div v-if="data.owner.networkServices.length > 0" class="net-badges">
          <template v-for="srv in data.owner.networkServices" :key="`${srv.service}_${srv.value}`">
            <a
              v-if="srv.href"
              :href="srv.href"
              target="_blank"
              rel="noopener noreferrer"
              class="net-chip is-link"
            >
              <span class="srv-tag" :style="srv.color ? { backgroundColor: srv.color } : undefined">{{ srv.service }}</span>
              <span class="srv-val">{{ srv.value }}</span>
              <ExternalLink :size="11" class="srv-ico" />
            </a>
            <button
              v-else
              type="button"
              class="net-chip is-copy tsu-pressable"
              title="点击复制账号代码"
              @click="copyBadgeValue(srv)"
            >
              <span class="srv-tag" :style="srv.color ? { backgroundColor: srv.color } : undefined">{{ srv.service }}</span>
              <span class="srv-val tsu-tabular">{{ srv.value }}</span>
              <Copy :size="11" class="srv-ico" />
            </button>
          </template>
        </div>
      </section>

      <div class="overview-columns">
        <!-- 左栏：五大分类收藏陈列橱窗 + 最新日志 -->
        <div class="overview-main-col">
          <div v-if="data.overview.categories.length === 0" class="user-card empty-box">
            暂未公开任何条目收藏记录
          </div>

          <section
            v-for="cat in data.overview.categories"
            :key="cat.channel"
            class="user-card showcase-card"
          >
            <header class="card-head">
              <a :href="cat.href" class="card-title-link" @click="openNavHref(cat.href, $event)">
                <h2>{{ cat.label }}</h2>
                <ChevronRight :size="15" />
              </a>
              <div class="status-count-pills">
                <a
                  v-for="ct in cat.counts"
                  :key="ct.status"
                  :href="ct.href"
                  class="st-count-pill tsu-tabular"
                  @click="openNavHref(ct.href, $event)"
                >
                  <span>{{ ct.label }}</span>
                  <strong>{{ ct.count }}</strong>
                </a>
              </div>
            </header>

            <div class="showcase-groups">
              <div v-for="grp in cat.groups" :key="grp.label" class="showcase-group">
                <span class="grp-label">{{ grp.label }}</span>

                <!-- 带封面海报条带 -->
                <div v-if="grp.items.some(i => i.cover)" class="poster-strip tsu-scroll-thin">
                  <article
                    v-for="sub in grp.items"
                    :key="sub.id"
                    class="mini-poster-card tsu-pressable"
                    @click="store.navigateTo(`/subject/${sub.id}`)"
                  >
                    <div class="mp-cover">
                      <img v-if="sub.cover" :src="sub.cover" :alt="sub.title" loading="lazy">
                      <div v-else class="mp-fallback">
                        {{ sub.title.slice(0, 2) }}
                      </div>
                    </div>
                    <span class="mp-title" :title="sub.title">{{ sub.title }}</span>
                  </article>
                </div>

                <!-- 无图条目紧凑胶囊条（如原站音乐侧边栏） -->
                <div v-else class="text-subject-chips">
                  <a
                    v-for="sub in grp.items"
                    :key="sub.id"
                    :href="`/subject/${sub.id}`"
                    class="txt-sub-chip"
                    @click="openNavHref(`/subject/${sub.id}`, $event)"
                  >
                    {{ sub.title }}
                  </a>
                </div>
              </div>
            </div>
          </section>

          <!-- 日志精选摘录 -->
          <section
            v-if="store.settings.userOverviewSections.blogsAndIndex && data.overview.blogs.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/blog`"
                class="card-title-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/blog`, $event)"
              >
                <h2>最近日志</h2>
                <ChevronRight :size="15" />
              </a>
            </header>
            <div class="blog-list compact">
              <article v-for="b in data.overview.blogs" :key="b.id" class="blog-row">
                <img v-if="b.cover" :src="b.cover" :alt="b.title" class="blog-thumb" loading="lazy">
                <div class="blog-body">
                  <a :href="b.url" class="blog-title">{{ b.title }}</a>
                  <p v-if="b.excerpt" class="blog-excerpt">
                    {{ b.excerpt }}
                  </p>
                  <div class="blog-foot">
                    <span class="tsu-tabular">{{ b.time }}</span>
                    <span v-if="b.replies">· {{ b.replies }}</span>
                    <a
                      v-for="tg in b.tags"
                      :key="tg.href"
                      :href="tg.href"
                      class="mini-tag"
                      @click="openNavHref(tg.href, $event)"
                    >
                      #{{ tg.name }}
                    </a>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </div>

        <!-- 右栏：收藏统计透视 + 时间胶囊 + 目录 + 人物/好友/小组 -->
        <aside class="overview-side-col">
          <!-- 统计透视与评分分布直方图 -->
          <section
            v-if="store.settings.userOverviewSections.stats && currentStats"
            class="user-card stats-card"
          >
            <header class="card-head">
              <h2>收藏统计</h2>
              <div v-if="statsTabs.length > 1" class="mini-seg-tabs">
                <button
                  v-for="st in statsTabs"
                  :key="st.id"
                  type="button"
                  class="mini-seg"
                  :class="{ 'is-active': activeStatsChannel === st.id }"
                  @click="activeStatsChannel = st.id"
                >
                  {{ st.label }}
                </button>
              </div>
            </header>

            <div class="stats-kpi-grid tsu-tabular">
              <div class="kpi-cell">
                <strong>{{ currentStats.total }}</strong>
                <span>总收藏</span>
              </div>
              <div class="kpi-cell">
                <strong>{{ currentStats.completed }}</strong>
                <span>已完成</span>
              </div>
              <div class="kpi-cell">
                <strong>{{ currentStats.completionRate }}</strong>
                <span>完成率</span>
              </div>
              <div class="kpi-cell highlight">
                <strong>{{ currentStats.meanScore }}</strong>
                <span>平均分</span>
              </div>
              <div class="kpi-cell">
                <strong>{{ currentStats.stdDev }}</strong>
                <span>标准差</span>
              </div>
              <div class="kpi-cell">
                <strong>{{ currentStats.ratedCount }}</strong>
                <span>评分数</span>
              </div>
            </div>

            <div v-if="currentStats.buckets.length > 0" class="score-bars tsu-tabular">
              <div
                v-for="bk in currentStats.buckets"
                :key="bk.score"
                class="bar-row"
              >
                <span class="bar-lbl">{{ bk.score }}</span>
                <div class="bar-track">
                  <div class="bar-fill" :style="{ width: `${bk.percent}%` }" />
                </div>
                <span class="bar-cnt">{{ bk.count }}</span>
              </div>
            </div>
          </section>

          <!-- 时间胶囊速览 -->
          <section
            v-if="store.settings.userOverviewSections.capsule && data.overview.capsule.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <h2>时间胶囊</h2>
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/timeline`"
                class="more-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/timeline`, $event)"
              >
                全部动态
              </a>
            </header>
            <ul class="capsule-list">
              <li v-for="cp in data.overview.capsule" :key="cp.id" class="capsule-row">
                <div class="cap-text">
                  <span class="cap-act">{{ cp.action }}</span>
                  <a
                    v-if="cp.targetUrl"
                    :href="cp.targetUrl"
                    class="cap-target"
                    @click="openNavHref(cp.targetUrl, $event)"
                  >
                    {{ cp.targetText }}
                  </a>
                  <span v-else class="cap-plain">{{ cp.plainText }}</span>
                </div>
                <time class="cap-time tsu-tabular">{{ cp.time }}</time>
              </li>
            </ul>
          </section>

          <!-- 目录速览 -->
          <section
            v-if="store.settings.userOverviewSections.blogsAndIndex && data.overview.indices.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <h2>目录辑录</h2>
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/index`"
                class="more-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/index`, $event)"
              >
                全部
              </a>
            </header>
            <ul class="simple-link-list">
              <li v-for="ix in data.overview.indices" :key="ix.id">
                <a :href="ix.url">{{ ix.title }}</a>
              </li>
            </ul>
          </section>

          <!-- 收藏人物速览 -->
          <section
            v-if="store.settings.userOverviewSections.social && data.overview.mono.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <h2>收藏人物</h2>
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/mono`"
                class="more-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/mono`, $event)"
              >
                全部
              </a>
            </header>
            <div class="avatar-wall">
              <a
                v-for="m in data.overview.mono.slice(0, 12)"
                :key="`${m.kind}_${m.id}`"
                :href="m.url"
                class="mini-avatar-cell"
                :title="m.name"
              >
                <img v-if="m.avatar" :src="m.avatar" :alt="m.name" loading="lazy">
                <div v-else class="av-ph">{{ m.name.slice(0, 1) }}</div>
                <span>{{ m.name }}</span>
              </a>
            </div>
          </section>

          <!-- 好友速览（点击直接串门个人页） -->
          <section
            v-if="store.settings.userOverviewSections.social && data.overview.friends.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <h2>好友</h2>
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/friends`"
                class="more-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/friends`, $event)"
              >
                全部
              </a>
            </header>
            <div class="avatar-wall">
              <a
                v-for="fr in data.overview.friends.slice(0, 12)"
                :key="fr.id"
                :href="fr.url"
                class="mini-avatar-cell"
                :title="fr.name"
                @click="openNavHref(fr.url, $event)"
              >
                <img v-if="fr.avatar" :src="fr.avatar" :alt="fr.name" loading="lazy">
                <div v-else class="av-ph">{{ fr.name.slice(0, 1) }}</div>
                <span>{{ fr.name }}</span>
              </a>
            </div>
          </section>

          <!-- 参加的小组 -->
          <section
            v-if="store.settings.userOverviewSections.social && data.overview.groups.length > 0"
            class="user-card"
          >
            <header class="card-head">
              <h2>参加的小组 <small v-if="data.overview.totalGroupsCount" class="tsu-tabular">({{ data.overview.totalGroupsCount }})</small></h2>
              <a
                :href="`/user/${encodeURIComponent(data.owner.id)}/groups`"
                class="more-link"
                @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/groups`, $event)"
              >
                全部
              </a>
            </header>
            <div class="side-group-list">
              <a
                v-for="gp in data.overview.groups.slice(0, 8)"
                :key="gp.id"
                :href="gp.url"
                class="side-group-chip"
              >
                <img v-if="gp.icon" :src="gp.icon" :alt="gp.name" loading="lazy">
                <div class="gp-meta">
                  <strong>{{ gp.name }}</strong>
                  <span v-if="gp.members">{{ gp.members }}</span>
                </div>
              </a>
            </div>
          </section>
        </aside>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 2. 收藏片单 (`/{anime|book|music|game|real}/list/:uid[/:status]`)      -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'collections'" class="collections-stage">
      <!-- 频道 + 六态状态工作栏 -->
      <div class="user-card collection-toolbar">
        <div class="toolbar-top">
          <div class="channel-pills">
            <button
              v-for="ch in collectionChannels"
              :key="ch.id"
              type="button"
              class="ch-btn tsu-pressable"
              :class="{ 'is-active': data.collection.channel === ch.id }"
              @click="switchCollectionChannel(ch.id)"
            >
              {{ ch.label }}
            </button>
          </div>

          <div class="subtab-pills">
            <a
              v-for="st in data.subTabs"
              :key="st.href"
              :href="st.href"
              class="sub-pill tsu-tabular"
              :class="{ 'is-active': st.active }"
              @click="openNavHref(st.href, $event)"
            >
              {{ st.label }}
            </a>
          </div>
        </div>

        <!-- 列表筛选与排序控制行（非概览态时展示） -->
        <div v-if="data.collection.status !== 'overview'" class="toolbar-bottom">
          <div class="left-filters">
            <label class="inline-search">
              <Search :size="14" />
              <input
                v-model="localFilterKeyword"
                type="text"
                placeholder="筛选本页标题、标签或短评..."
              >
            </label>

            <button
              v-if="data.collection.activeTag"
              type="button"
              class="active-tag-badge"
              @click="clearActiveCollectionTag"
            >
              <Tag :size="12" />
              <span>{{ data.collection.activeTag }}</span>
              <X :size="12" />
            </button>
          </div>

          <div class="right-controls">
            <div v-if="data.collection.sortOptions.length > 0" class="sort-pills">
              <a
                v-for="so in data.collection.sortOptions"
                :key="so.label"
                :href="so.href"
                class="sort-btn"
                :class="{ 'is-active': so.active }"
                @click="openNavHref(so.href, $event)"
              >
                {{ so.label }}
              </a>
            </div>

            <div class="layout-switch">
              <button
                type="button"
                class="ly-btn"
                :class="{ 'is-active': store.settings.userCollectionLayout === 'list' }"
                title="详情列表"
                @click="store.settings.userCollectionLayout = 'list'"
              >
                <LayoutList :size="15" />
              </button>
              <button
                type="button"
                class="ly-btn"
                :class="{ 'is-active': store.settings.userCollectionLayout === 'grid' }"
                title="海报墙"
                @click="store.settings.userCollectionLayout = 'grid'"
              >
                <LayoutGrid :size="15" />
              </button>
              <button
                type="button"
                class="ly-btn"
                :class="{ 'is-active': store.settings.userCollectionLayout === 'compact' }"
                title="紧凑表格"
                @click="store.settings.userCollectionLayout = 'compact'"
              >
                <Rows3 :size="15" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 2A：频道收藏「概览」子视图 -->
      <div v-if="data.collection.status === 'overview'" class="overview-columns">
        <div class="overview-main-col">
          <div v-if="data.collection.overviewGroups.length === 0" class="user-card empty-box">
            当前分类暂无收藏条目
          </div>
          <section
            v-for="grp in data.collection.overviewGroups"
            :key="grp.label"
            class="user-card showcase-card"
          >
            <header class="card-head">
              <a :href="grp.href" class="card-title-link" @click="openNavHref(grp.href, $event)">
                <h2>{{ grp.label }}</h2>
                <span v-if="grp.count" class="count-pill tsu-tabular">{{ grp.count }}</span>
                <ChevronRight :size="15" />
              </a>
            </header>
            <div class="poster-grid-dense">
              <article
                v-for="sub in grp.items"
                :key="sub.id"
                class="mini-poster-card tsu-pressable"
                @click="store.navigateTo(`/subject/${sub.id}`)"
              >
                <div class="mp-cover">
                  <img v-if="sub.cover" :src="sub.cover" :alt="sub.title" loading="lazy">
                  <div v-else class="mp-fallback">{{ sub.title.slice(0, 2) }}</div>
                </div>
                <span class="mp-title" :title="sub.title">{{ sub.title }}</span>
              </article>
            </div>
          </section>
        </div>

        <aside v-if="currentStats" class="overview-side-col">
          <section class="user-card stats-card">
            <header class="card-head">
              <h2>{{ currentStats.label }}统计</h2>
            </header>
            <div class="stats-kpi-grid tsu-tabular">
              <div class="kpi-cell"><strong>{{ currentStats.total }}</strong><span>总收藏</span></div>
              <div class="kpi-cell"><strong>{{ currentStats.completed }}</strong><span>已完成</span></div>
              <div class="kpi-cell"><strong>{{ currentStats.completionRate }}</strong><span>完成率</span></div>
              <div class="kpi-cell highlight"><strong>{{ currentStats.meanScore }}</strong><span>平均分</span></div>
              <div class="kpi-cell"><strong>{{ currentStats.stdDev }}</strong><span>标准差</span></div>
              <div class="kpi-cell"><strong>{{ currentStats.ratedCount }}</strong><span>评分数</span></div>
            </div>
            <div v-if="currentStats.buckets.length > 0" class="score-bars tsu-tabular">
              <div v-for="bk in currentStats.buckets" :key="bk.score" class="bar-row">
                <span class="bar-lbl">{{ bk.score }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: `${bk.percent}%` }" /></div>
                <span class="bar-cnt">{{ bk.count }}</span>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <!-- 2B：具体状态片单（含右侧个人标签筛选栏） -->
      <div v-else class="collection-body-cols" :class="{ 'has-tags': data.collection.tags.length > 0 }">
        <div class="collection-list-col">
          <div v-if="filteredCollectionItems.length === 0" class="user-card empty-box">
            没有符合筛选条件的收藏条目
          </div>

          <!-- 详情列表模式 -->
          <div v-else-if="store.settings.userCollectionLayout === 'list'" class="col-detail-list">
            <article
              v-for="it in filteredCollectionItems"
              :key="it.id"
              class="user-card col-item-card"
            >
              <div class="col-item-main">
                <div class="col-cover" @click="store.navigateTo(`/subject/${it.id}`)">
                  <img v-if="it.cover" :src="it.cover" :alt="it.title" loading="lazy">
                  <div v-else class="mp-fallback">{{ it.title.slice(0, 2) }}</div>
                </div>

                <div class="col-info">
                  <div class="col-head-row">
                    <div class="col-titles">
                      <a
                        :href="`/subject/${it.id}`"
                        class="col-title"
                        @click="openNavHref(`/subject/${it.id}`, $event)"
                      >
                        {{ it.title }}
                      </a>
                      <span v-if="it.subtitle" class="col-sub">{{ it.subtitle }}</span>
                    </div>

                    <div class="col-meta-right">
                      <span v-if="it.myStars > 0" class="my-score-pill tsu-tabular">
                        <Star :size="12" class="star-ico" />
                        <strong>{{ it.myStars }}</strong>
                      </span>
                      <span v-if="it.collectedAt" class="col-date tsu-tabular">{{ it.collectedAt }}</span>
                      <button
                        v-if="it.canEdit"
                        type="button"
                        class="icon-edit-btn"
                        :class="{ 'is-open': editingItemId === it.id }"
                        title="修改评价或状态"
                        @click="openItemEditor(it)"
                      >
                        <Edit3 :size="13" />
                      </button>
                    </div>
                  </div>

                  <p v-if="it.info" class="col-spec">
                    {{ it.info }}
                  </p>

                  <div v-if="it.tags.length > 0" class="col-tags">
                    <button
                      v-for="tg in it.tags"
                      :key="tg"
                      type="button"
                      class="mini-tag-btn"
                      @click="store.navigateTo(`/${data.collection.channel}/list/${encodeURIComponent(data.owner.id)}/${data.collection.status}?tag=${encodeURIComponent(tg)}`)"
                    >
                      #{{ tg }}
                    </button>
                  </div>

                  <blockquote v-if="it.comment" class="col-comment">
                    {{ it.comment }}
                  </blockquote>
                </div>
              </div>

              <!-- 本人收藏内联快捷编辑面板 -->
              <form
                v-if="editingItemId === it.id"
                class="inline-collect-editor"
                @submit.prevent="submitItemEdit(it)"
              >
                <div class="ed-top-row">
                  <div class="ed-status-pills">
                    <button
                      v-for="opt in interestOptions"
                      :key="opt.id"
                      type="button"
                      class="ed-st-btn"
                      :class="{ 'is-active': editForm.interest === opt.id }"
                      @click="editForm.interest = opt.id"
                    >
                      {{ opt.label }}
                    </button>
                  </div>

                  <div class="ed-stars tsu-tabular">
                    <button
                      v-for="n in 10"
                      :key="n"
                      type="button"
                      class="ed-star-num"
                      :class="{ 'is-lit': n <= editForm.rating }"
                      @click="editForm.rating = editForm.rating === n ? 0 : n"
                    >
                      {{ n }}
                    </button>
                  </div>
                </div>

                <div class="ed-inputs">
                  <input
                    v-model="editForm.tags"
                    type="text"
                    placeholder="个人标签（空格分隔）"
                    class="ed-input"
                  >
                  <input
                    v-model="editForm.comment"
                    type="text"
                    placeholder="写一句简评吐槽..."
                    class="ed-input grow"
                  >
                </div>

                <div class="ed-actions">
                  <button
                    type="button"
                    class="ed-danger-btn"
                    @click="handleRemoveItem(it)"
                  >
                    <Trash2 :size="13" />
                    <span>取消收藏</span>
                  </button>
                  <div class="ed-right-btns">
                    <button type="button" class="ed-cancel-btn" @click="editingItemId = ''">
                      收起
                    </button>
                    <button type="submit" class="ed-save-btn tsu-pressable" :disabled="savingEdit">
                      保存更改
                    </button>
                  </div>
                </div>
              </form>
            </article>
          </div>

          <!-- 海报墙模式 -->
          <div v-else-if="store.settings.userCollectionLayout === 'grid'" class="col-poster-grid">
            <article
              v-for="it in filteredCollectionItems"
              :key="it.id"
              class="col-grid-card tsu-pressable"
              :title="it.comment || it.info"
              @click="store.navigateTo(`/subject/${it.id}`)"
            >
              <div class="cg-cover">
                <img v-if="it.cover" :src="it.cover" :alt="it.title" loading="lazy">
                <div v-else class="mp-fallback">{{ it.title.slice(0, 2) }}</div>
                <span v-if="it.myStars > 0" class="cg-score tsu-tabular">★ {{ it.myStars }}</span>
                <button
                  type="button"
                  class="cg-cmt-btn tsu-pressable"
                  title="直达吐槽与评论区"
                  @click.stop="store.openSubjectComments(it.id)"
                >
                  <MessageSquare :size="11" />
                  <span>吐槽</span>
                </button>
              </div>
              <div class="cg-title">
                {{ it.title }}
              </div>
              <div class="cg-sub tsu-tabular">
                {{ it.collectedAt || it.infoParts[0] || '' }}
              </div>
            </article>
          </div>

          <!-- 紧凑表格模式 -->
          <div v-else class="user-card col-compact-table">
            <div
              v-for="it in filteredCollectionItems"
              :key="it.id"
              class="compact-row"
            >
              <a
                :href="`/subject/${it.id}`"
                class="cp-title"
                @click="openNavHref(`/subject/${it.id}`, $event)"
              >
                {{ it.title }}
              </a>
              <span class="cp-info">{{ it.infoParts.slice(0, 2).join(' · ') }}</span>
              <span v-if="it.tags.length > 0" class="cp-tags">{{ it.tags.slice(0, 3).map(t => `#${t}`).join(' ') }}</span>
              <span class="cp-score tsu-tabular">{{ it.myStars > 0 ? `★ ${it.myStars}` : '-' }}</span>
              <span class="cp-date tsu-tabular">{{ it.collectedAt }}</span>
            </div>
          </div>
        </div>

        <!-- 右侧个人标签筛选云 -->
        <aside v-if="data.collection.tags.length > 0" class="collection-tag-side">
          <div class="user-card tag-panel">
            <header class="card-head">
              <h2>个人标签 <small class="tsu-tabular">({{ data.collection.tags.length }})</small></h2>
            </header>
            <label v-if="data.collection.tags.length > 10" class="inline-search mini">
              <Search :size="13" />
              <input v-model="tagSearchKeyword" type="text" placeholder="检索标签...">
            </label>
            <div class="user-tag-cloud tsu-scroll-thin">
              <a
                v-for="tg in filteredUserTags"
                :key="tg.name"
                :href="tg.href"
                class="u-tag-chip"
                :class="{ 'is-active': tg.active }"
                @click="openNavHref(tg.href, $event)"
              >
                <span>{{ tg.name }}</span>
                <small class="tsu-tabular">{{ tg.count }}</small>
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 3. 时间胶囊 (`/user/:uid/timeline`)                                    -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'timeline'" class="timeline-stage">
      <div class="user-card subpage-bar">
        <div class="tml-toolbar-row">
          <div class="subtab-pills wrap">
            <a
              v-for="fo in data.timeline.filterOptions"
              :key="fo.href"
              :href="fo.href"
              class="sub-pill"
              :class="{ 'is-active': fo.active }"
              @click="openNavHref(fo.href, $event)"
            >
              {{ fo.label }}
            </a>
          </div>
          <a
            v-if="data.timeline.rssUrl"
            :href="data.timeline.rssUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="tml-rss-link"
            :title="`订阅 ${data.owner.name} 的时间胶囊 RSS`"
          >
            <Rss :size="13" />
            <span>RSS</span>
          </a>
        </div>

        <!-- 本人空间：直接发状态吐槽 -->
        <form
          v-if="data.timeline.canPostSay"
          class="say-composer"
          @submit.prevent="handlePostSay"
        >
          <MessageSquarePlus :size="16" class="say-ico" />
          <input
            v-model="sayDraft"
            type="text"
            placeholder="说点什么..."
            maxlength="380"
            @keydown.meta.enter.prevent="handlePostSay"
            @keydown.ctrl.enter.prevent="handlePostSay"
          >
          <span v-if="sayDraft.length > 0" class="say-char-count tsu-tabular">
            {{ sayDraft.length }}/380
          </span>
          <button
            type="submit"
            class="say-submit-btn tsu-pressable"
            :disabled="!sayDraft.trim() || postingSay"
          >
            {{ postingSay ? '发送中...' : '写好了' }}
          </button>
        </form>
      </div>

      <div v-if="data.timeline.items.length === 0" class="user-card empty-box">
        该分类下暂无时间胶囊记录
      </div>

      <div v-else class="user-card timeline-stream-card">
        <div
          v-for="item in data.timeline.items"
          :key="item.id"
          class="tml-entry-block"
        >
          <div v-if="item.dateHeader" class="tml-date-divider">
            <span>{{ item.dateHeader }}</span>
          </div>

          <div class="tml-row">
            <div class="tml-dot" />
            <div class="tml-content">
              <div class="tml-headline">
                <span class="tml-action">{{ item.action }}</span>
                <a
                  v-if="item.targetText && item.targetUrl"
                  :href="item.targetUrl"
                  class="tml-target"
                  @click="openNavHref(item.targetUrl, $event)"
                >
                  {{ item.targetText }}
                </a>
                <template v-for="(ext, eIdx) in item.extraTargets" :key="`${item.id}_ext_${eIdx}`">
                  <span class="tml-action">、</span>
                  <a
                    :href="ext.url"
                    class="tml-target"
                    @click="openNavHref(ext.url, $event)"
                  >
                    {{ ext.text }}
                  </a>
                </template>
                <span v-if="item.actionSuffix" class="tml-action">{{ item.actionSuffix }}</span>
                <span v-if="item.stars" class="my-score-pill mini tsu-tabular">★ {{ item.stars }}</span>

                <div class="tml-meta-right">
                  <time class="tml-time tsu-tabular" :title="item.exactTime">{{ item.time }}</time>
                  <span v-if="item.source" class="tml-source">{{ item.source }}</span>

                  <!-- 删除时间线（原站 tml_del 对齐，内置防误触二次确认） -->
                  <template v-if="canDeleteTimelineItem(item)">
                    <div v-if="confirmDeleteTmlId === item.id" class="tml-del-confirm" @click.stop>
                      <button
                        type="button"
                        class="tml-del-yes tsu-pressable"
                        :disabled="deletingTmlId === item.id"
                        @click="confirmDeleteTimeline(item)"
                      >
                        <Loader2 v-if="deletingTmlId === item.id" :size="11" class="spin" />
                        <span>{{ deletingTmlId === item.id ? '删除中' : '确认删除' }}</span>
                      </button>
                      <button
                        type="button"
                        class="tml-del-cancel"
                        :disabled="deletingTmlId === item.id"
                        @click="confirmDeleteTmlId = ''"
                      >
                        取消
                      </button>
                    </div>
                    <button
                      v-else
                      type="button"
                      class="tml-del-btn"
                      title="删除这条时间线"
                      aria-label="删除这条时间线"
                      @click.stop="confirmDeleteTmlId = item.id"
                    >
                      <X :size="13" />
                    </button>
                  </template>
                </div>
              </div>

              <p v-if="item.comment" class="tml-comment">
                {{ item.comment }}
              </p>

              <div
                v-if="item.subject"
                class="tml-subject-card tsu-pressable"
                @click="store.navigateTo(`/subject/${item.subject.id}`)"
              >
                <img v-if="item.subject.cover" :src="item.subject.cover" :alt="item.subject.title" loading="lazy">
                <div class="ts-meta">
                  <div class="ts-title-row">
                    <strong>{{ item.subject.title }}</strong>
                    <span v-if="item.subject.score" class="ts-score tsu-tabular">★ {{ item.subject.score }}</span>
                  </div>
                  <p v-if="item.subject.info" class="ts-info">
                    {{ item.subject.info }}
                  </p>
                </div>
              </div>

              <!-- 好友头像 / 人物 / 批量收藏缩略图墙 -->
              <div v-else-if="item.thumbs && item.thumbs.length > 0" class="tml-thumbs-row">
                <a
                  v-for="(th, tIdx) in item.thumbs"
                  :key="`${item.id}_th_${tIdx}`"
                  :href="th.url || undefined"
                  class="tml-thumb-item"
                  :title="th.title"
                  @click="th.url ? openNavHref(th.url, $event) : undefined"
                >
                  <img :src="th.image" :alt="th.title || ''" loading="lazy">
                </a>
              </div>

              <!-- 底部交互行：贴贴反应 + 状态吐槽回复 -->
              <div
                v-if="(item.likes && item.likes.length > 0) || item.likeTarget || item.replyUrl"
                class="tml-actions-footer"
              >
                <TopicLikeBar
                  v-if="(item.likes && item.likes.length > 0) || item.likeTarget"
                  :likes="item.likes || []"
                  :like-target="item.likeTarget"
                  size="sm"
                />

                <button
                  v-if="item.replyUrl"
                  type="button"
                  class="tml-reply-btn"
                  :class="{ 'is-open': openReplyTmlId === item.id }"
                  @click="toggleTimelineReplies(item)"
                >
                  <MessageSquare :size="12" />
                  <span>{{ item.replyCount && item.replyCount > 0 ? `回复 · ${item.replyCount}` : '回复' }}</span>
                </button>
              </div>

              <!-- 展开的时间线回复抽屉 -->
              <div v-if="openReplyTmlId === item.id && item.replyUrl" class="tml-reply-drawer">
                <div class="tml-reply-drawer-head">
                  <span class="tml-reply-drawer-title">时间线回复</span>
                  <a
                    :href="item.replyUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="tml-reply-ext-link"
                  >
                    <span>原页</span>
                    <ArrowUpRight :size="11" />
                  </a>
                </div>

                <div v-if="replyLoadingId === item.id" class="tml-reply-loading">
                  <Loader2 :size="13" class="spin" />
                  <span>正在加载回复...</span>
                </div>

                <template v-else-if="replyDataMap[item.id]">
                  <div v-if="replyDataMap[item.id].replies.length === 0" class="tml-reply-empty">
                    暂无回复，来说两句吧
                  </div>
                  <div v-else class="tml-reply-list">
                    <div
                      v-for="rp in replyDataMap[item.id].replies"
                      :key="rp.id"
                      class="tml-reply-item"
                    >
                      <a
                        :href="rp.userUrl"
                        class="tml-reply-author"
                        @click="openNavHref(rp.userUrl, $event)"
                      >
                        {{ rp.userName }}
                      </a>
                      <span class="tml-reply-text">{{ rp.content }}</span>
                      <span v-if="rp.time" class="tml-reply-time tsu-tabular">{{ rp.time }}</span>
                    </div>
                  </div>

                  <form
                    v-if="replyDataMap[item.id].canReply"
                    class="tml-reply-form"
                    @submit.prevent="handleSubmitTimelineReply(item)"
                  >
                    <input
                      v-model="replyDraftMap[item.id]"
                      type="text"
                      placeholder="回复这条动态..."
                      maxlength="380"
                      @keydown.meta.enter.prevent="handleSubmitTimelineReply(item)"
                      @keydown.ctrl.enter.prevent="handleSubmitTimelineReply(item)"
                    >
                    <button
                      type="submit"
                      class="tml-reply-send tsu-pressable"
                      :disabled="!(replyDraftMap[item.id] || '').trim() || replyPostingId === item.id"
                    >
                      <Loader2 v-if="replyPostingId === item.id" :size="12" class="spin" />
                      <Send v-else :size="12" />
                      <span>{{ replyPostingId === item.id ? '发送中' : '发送' }}</span>
                    </button>
                  </form>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 4. 人物收藏 (`/user/:uid/mono[/{character|person}]`)                   -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'mono'" class="mono-stage">
      <div class="user-card subpage-bar row-between">
        <div class="subtab-pills">
          <a
            v-for="st in data.subTabs"
            :key="st.href"
            :href="st.href"
            class="sub-pill"
            :class="{ 'is-active': st.active }"
            @click="openNavHref(st.href, $event)"
          >
            {{ st.label }}
          </a>
        </div>
        <label v-if="data.mono.subKind !== 'overview'" class="inline-search">
          <Search :size="14" />
          <input v-model="localFilterKeyword" type="text" placeholder="检索姓名...">
        </label>
      </div>

      <template v-if="data.mono.subKind === 'overview'">
        <div
          v-if="data.mono.characters.length === 0 && data.mono.persons.length === 0"
          class="user-card empty-box"
        >
          暂未收藏任何虚拟角色或现实人物
        </div>

        <section v-if="data.mono.characters.length > 0" class="user-card">
          <header class="card-head">
            <h2>收藏的虚构角色</h2>
            <a
              :href="`/user/${encodeURIComponent(data.owner.id)}/mono/character`"
              class="more-link"
              @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/mono/character`, $event)"
            >
              查看全部
            </a>
          </header>
          <div class="mono-card-grid">
            <a
              v-for="c in data.mono.characters"
              :key="`c_${c.id}`"
              :href="c.url"
              class="mono-portrait-card"
            >
              <img v-if="c.avatar" :src="c.avatar" :alt="c.name" loading="lazy">
              <div v-else class="av-ph lg">{{ c.name.slice(0, 1) }}</div>
              <strong>{{ c.name }}</strong>
              <span v-if="c.subtitle">{{ c.subtitle }}</span>
            </a>
          </div>
        </section>

        <section v-if="data.mono.persons.length > 0" class="user-card">
          <header class="card-head">
            <h2>收藏的现实人物</h2>
            <a
              :href="`/user/${encodeURIComponent(data.owner.id)}/mono/person`"
              class="more-link"
              @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/mono/person`, $event)"
            >
              查看全部
            </a>
          </header>
          <div class="mono-card-grid">
            <a
              v-for="p in data.mono.persons"
              :key="`p_${p.id}`"
              :href="p.url"
              class="mono-portrait-card"
            >
              <img v-if="p.avatar" :src="p.avatar" :alt="p.name" loading="lazy">
              <div v-else class="av-ph lg">{{ p.name.slice(0, 1) }}</div>
              <strong>{{ p.name }}</strong>
              <span v-if="p.subtitle">{{ p.subtitle }}</span>
            </a>
          </div>
        </section>
      </template>

      <div v-else class="user-card">
        <div v-if="filteredMonoItems.length === 0" class="empty-inline">
          没有匹配的人物记录
        </div>
        <div v-else class="mono-card-grid">
          <a
            v-for="m in filteredMonoItems"
            :key="`${m.kind}_${m.id}`"
            :href="m.url"
            class="mono-portrait-card"
          >
            <img v-if="m.avatar" :src="m.avatar" :alt="m.name" loading="lazy">
            <div v-else class="av-ph lg">{{ m.name.slice(0, 1) }}</div>
            <strong>{{ m.name }}</strong>
            <span v-if="m.subtitle">{{ m.subtitle }}</span>
          </a>
        </div>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 5. 个人日志 (`/user/:uid/blog[/tag/:tag]`)                             -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'blog'" class="collection-body-cols" :class="{ 'has-tags': data.blog.tags.length > 0 }">
      <div class="collection-list-col">
        <div v-if="data.blog.activeTag" class="user-card subpage-bar row-between">
          <span class="sec-crumb">当前筛选日志标签：<strong>#{{ data.blog.activeTag }}</strong></span>
          <a
            :href="`/user/${encodeURIComponent(data.owner.id)}/blog`"
            class="more-link"
            @click="openNavHref(`/user/${encodeURIComponent(data.owner.id)}/blog`, $event)"
          >
            返回全部日志
          </a>
        </div>

        <div v-if="data.blog.items.length === 0" class="user-card empty-box">
          暂未发表任何日志文章
        </div>

        <div v-else class="blog-list">
          <article v-for="b in data.blog.items" :key="b.id" class="user-card blog-card">
            <img v-if="b.cover" :src="b.cover" :alt="b.title" class="blog-thumb lg" loading="lazy">
            <div class="blog-body">
              <a :href="b.url" class="blog-title lg">{{ b.title }}</a>
              <p v-if="b.excerpt" class="blog-excerpt">
                {{ b.excerpt }}
              </p>
              <div class="blog-foot">
                <span class="tsu-tabular">{{ b.time }}</span>
                <span v-if="b.replies">· {{ b.replies }}</span>
                <a
                  v-for="tg in b.tags"
                  :key="tg.href"
                  :href="tg.href"
                  class="mini-tag"
                  @click="openNavHref(tg.href, $event)"
                >
                  #{{ tg.name }}
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>

      <aside v-if="data.blog.tags.length > 0" class="collection-tag-side">
        <div class="user-card tag-panel">
          <header class="card-head">
            <h2>日志标签</h2>
          </header>
          <div class="user-tag-cloud">
            <a
              v-for="tg in data.blog.tags"
              :key="tg.name"
              :href="tg.href"
              class="u-tag-chip"
              :class="{ 'is-active': tg.active }"
              @click="openNavHref(tg.href, $event)"
            >
              <span>{{ tg.name }}</span>
            </a>
          </div>
        </div>
      </aside>
    </div>

    <!-- ===================================================================== -->
    <!-- 6. 目录辑录 (`/user/:uid/index[/collect]`)                             -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'index'" class="index-stage">
      <div v-if="data.subTabs.length > 0" class="user-card subpage-bar">
        <div class="subtab-pills">
          <a
            v-for="st in data.subTabs"
            :key="st.href"
            :href="st.href"
            class="sub-pill"
            :class="{ 'is-active': st.active }"
            @click="openNavHref(st.href, $event)"
          >
            {{ st.label }}
          </a>
        </div>
      </div>

      <div v-if="data.index.items.length === 0" class="user-card empty-box">
        暂无目录记录
      </div>

      <div v-else class="index-grid">
        <article v-for="ix in data.index.items" :key="ix.id" class="user-card index-card">
          <div class="ix-head">
            <a :href="ix.url" class="ix-title">{{ ix.title }}</a>
            <div v-if="ix.stats.length > 0" class="ix-stats">
              <span v-for="st in ix.stats" :key="st.label" class="ix-stat-chip tsu-tabular">
                {{ st.label }} {{ st.count }}
              </span>
            </div>
          </div>
          <p v-if="ix.desc" class="ix-desc">
            {{ ix.desc }}
          </p>
          <div class="ix-foot tsu-tabular">
            <span v-if="ix.createdAt">创建于 {{ ix.createdAt }}</span>
            <span v-if="ix.updatedAt && ix.updatedAt !== ix.createdAt">· 更新于 {{ ix.updatedAt }}</span>
          </div>
        </article>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 7. 小组 (`/user/:uid/groups`)                                          -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'groups'" class="groups-stage">
      <div class="user-card subpage-bar row-between">
        <span class="sec-crumb tsu-tabular">共参加 <strong>{{ data.groups.items.length }}</strong> 个小组</span>
        <label class="inline-search">
          <Search :size="14" />
          <input v-model="localFilterKeyword" type="text" placeholder="筛选小组名称...">
        </label>
      </div>

      <div v-if="filteredGroups.length === 0" class="user-card empty-box">
        没有找到匹配的小组
      </div>

      <div v-else class="group-card-grid">
        <a
          v-for="gp in filteredGroups"
          :key="gp.id"
          :href="gp.url"
          class="user-card group-tile"
        >
          <img v-if="gp.icon" :src="gp.icon" :alt="gp.name" class="gp-tile-icon" loading="lazy">
          <div v-else class="av-ph">{{ gp.name.slice(0, 1) }}</div>
          <div class="gp-tile-info">
            <strong>{{ gp.name }}</strong>
            <span v-if="gp.members" class="tsu-tabular">{{ gp.members }}</span>
          </div>
        </a>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 8. 双向好友 (`/user/:uid/friends` · `/user/:uid/rev_friends`)          -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'friends'" class="friends-stage">
      <div class="user-card subpage-bar row-between">
        <div class="subtab-pills">
          <a
            v-for="st in data.subTabs"
            :key="st.href"
            :href="st.href"
            class="sub-pill"
            :class="{ 'is-active': st.active }"
            @click="openNavHref(st.href, $event)"
          >
            {{ st.label }}
          </a>
        </div>

        <label class="inline-search">
          <Search :size="14" />
          <input v-model="localFilterKeyword" type="text" placeholder="搜索昵称或 UID...">
        </label>
      </div>

      <div v-if="filteredFriends.length === 0" class="user-card empty-box">
        暂无匹配的好友记录
      </div>

      <div v-else class="friend-card-grid">
        <a
          v-for="fr in filteredFriends"
          :key="fr.id"
          :href="fr.url"
          class="user-card friend-tile tsu-pressable"
          @click="openNavHref(fr.url, $event)"
        >
          <img v-if="fr.avatar" :src="fr.avatar" :alt="fr.name" class="fr-avatar" loading="lazy">
          <div v-else class="av-ph">{{ fr.name.slice(0, 1) }}</div>
          <div class="fr-meta">
            <strong>{{ fr.name }}</strong>
            <span class="tsu-tabular">@{{ fr.id }}</span>
          </div>
        </a>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- 9. 维基贡献 (`/user/:uid/wiki[/:sub]`)                                 -->
    <!-- ===================================================================== -->
    <div v-else-if="data.tab === 'wiki'" class="wiki-stage">
      <div v-if="data.subTabs.length > 0" class="user-card subpage-bar">
        <div class="subtab-pills wrap">
          <a
            v-for="st in data.subTabs"
            :key="st.href"
            :href="st.href"
            class="sub-pill"
            :class="{ 'is-active': st.active }"
            @click="openNavHref(st.href, $event)"
          >
            {{ st.label }}
          </a>
        </div>
      </div>

      <div v-if="data.wiki.items.length === 0" class="user-card empty-box">
        该分类下暂无维基编辑记录
      </div>

      <div v-else class="user-card wiki-list-card">
        <div v-for="wk in data.wiki.items" :key="wk.id" class="wiki-row">
          <time class="wk-time tsu-tabular">{{ wk.time }}</time>
          <a
            :href="wk.targetUrl"
            class="wk-target"
            @click="openNavHref(wk.targetUrl, $event)"
          >
            {{ wk.targetTitle }}
          </a>
          <span v-if="wk.comment" class="wk-badge" :class="{ 'is-alarm': wk.isAlarm }">
            {{ wk.comment }}
          </span>
        </div>
      </div>
    </div>

    <!-- 通用底部分页器 -->
    <footer
      v-if="data.pagination.pages.length > 1 || data.pagination.prevHref || data.pagination.nextHref"
      class="user-pager"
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

  <section v-else class="user-loading-box">
    <Loader2 :size="22" class="spin" />
    <span>正在开启个人时光机...</span>
  </section>
</template>

<style scoped>
.tsu-user {
  display: flex;
  flex-direction: column;
  gap: 18px;
  transition: opacity 0.2s ease;
}

.tsu-user.is-loading {
  opacity: 0.68;
}

.user-card {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  padding: 18px 22px;
}

/* 顶部英雄抬头与一级导航 */
.user-hero-card {
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-sm);
  padding: 22px 26px 14px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.hero-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.hero-identity {
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 0;
}

.avatar-frame {
  width: 68px;
  height: 68px;
  border-radius: 20px;
  overflow: hidden;
  flex-shrink: 0;
  border: 2px solid color-mix(in srgb, var(--tsu-primary) 26%, var(--tsu-border));
  background: var(--tsu-surface-subtle);
  cursor: pointer;
}

.hero-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-avatar.placeholder,
.av-ph {
  display: grid;
  place-items: center;
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 700;
  font-size: 16px;
}

.av-ph {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  flex-shrink: 0;
}

.av-ph.lg {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 14px;
  font-size: 20px;
}

.identity-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.owner-name {
  font-size: 22px;
  font-weight: 760;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.uid-chip {
  font-family: var(--tsu-font-mono);
  font-size: 12.5px;
  color: var(--tsu-text-3);
}

.role-badge {
  font-size: 11px;
  font-weight: 680;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
}

.role-badge.self {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.role-badge.friend {
  background: color-mix(in srgb, var(--tsu-primary) 14%, transparent);
  color: var(--tsu-primary-ink);
}

.join-pill {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
}

.sync-strip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--tsu-text-2);
}

.sync-track {
  width: 96px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  overflow: hidden;
}

.sync-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
}

.sync-val {
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.sync-common {
  color: var(--tsu-text-3);
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.act-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 640;
}

.act-pill.primary {
  background: var(--tsu-primary);
  color: #ffffff;
}

.act-pill.subtle {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.act-pill.subtle:hover {
  background: var(--tsu-surface-hover);
}

/* 一级导航轨 */
.user-primary-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
  overflow-x: auto;
}

.u-tab-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 620;
  color: var(--tsu-text-2);
  white-space: nowrap;
}

.u-tab-pill:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.u-tab-pill.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 680;
}

.u-tab-pill.is-ext {
  margin-left: auto;
  color: var(--tsu-text-3);
  font-size: 12px;
}

/* 时光机概览布局 */
.overview-stage {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.bio-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bio-quote {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--tsu-text-1);
  white-space: pre-line;
  padding-left: 12px;
  border-left: 3px solid color-mix(in srgb, var(--tsu-primary) 55%, transparent);
}

.bio-rich-body {
  font-size: 14px;
  line-height: 1.72;
  color: var(--tsu-text-1);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.bio-rich-body :deep(p) {
  margin: 0 0 6px;
}

.bio-rich-body :deep(p:last-child) {
  margin-bottom: 0;
}

.bio-rich-body :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.bio-rich-body :deep(a:hover) {
  opacity: 0.85;
}

.bio-rich-body :deep(.quote),
.bio-rich-body :deep(blockquote) {
  margin: 10px 0;
  padding: 10px 14px;
  border-left: 3px solid var(--tsu-primary);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
  background: var(--tsu-surface-subtle);
  font-size: 13.5px;
  color: var(--tsu-text-2);
}

.bio-rich-body :deep(q::before),
.bio-rich-body :deep(q::after) {
  content: none;
}

.bio-rich-body :deep(.tsu-text-mask) {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;
}

.bio-rich-body :deep(.tsu-text-mask *) {
  color: inherit !important;
}

.bio-rich-body :deep(.tsu-text-mask:hover),
.bio-rich-body :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.bio-rich-body :deep(.codeHighlight),
.bio-rich-body :deep(pre) {
  margin: 10px 0;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.55;
}

.bio-rich-body :deep(.codeHighlight pre) {
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
}

.bio-rich-body :deep(.tsu-bgm-smile) {
  display: inline-block;
  vertical-align: text-bottom;
  max-height: 28px;
  margin: 0 2px;
}

.bio-rich-body :deep(.tsu-rich-img) {
  display: inline-block;
  vertical-align: middle;
  max-width: 100%;
  height: auto;
  margin: 4px 2px;
  border-radius: var(--radius-md);
}

.bio-rich-body :deep(hr) {
  border: none;
  border-top: 1px solid var(--tsu-border);
  margin: 12px 0;
}

.bio-rich-body :deep(ul) {
  list-style: disc;
  padding-left: 20px;
  margin: 6px 0;
}

.bio-rich-body :deep(ol) {
  list-style: decimal;
  padding-left: 20px;
  margin: 6px 0;
}

.net-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.net-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 10px 3px 4px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  color: var(--tsu-text-1);
}

.net-chip:hover {
  background: var(--tsu-surface-hover);
}

.srv-tag {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 680;
}

.srv-ico {
  color: var(--tsu-text-3);
}

.overview-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 18px;
  align-items: start;
}

.overview-main-col,
.overview-side-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.card-head h2 {
  font-size: 15px;
  font-weight: 720;
}

.card-head h2 small {
  font-weight: 500;
  color: var(--tsu-text-3);
  font-size: 12.5px;
}

.card-title-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.card-title-link:hover {
  color: var(--tsu-primary-ink);
}

.more-link {
  font-size: 12px;
  color: var(--tsu-text-3);
  font-weight: 580;
}

.more-link:hover {
  color: var(--tsu-primary-ink);
}

.status-count-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.st-count-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.st-count-pill:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.st-count-pill strong {
  color: var(--tsu-text-1);
  font-weight: 680;
}

.showcase-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.showcase-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.grp-label {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--tsu-text-3);
}

.poster-strip {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.poster-grid-dense {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 12px;
}

.mini-poster-card {
  width: 104px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
}

.poster-grid-dense .mini-poster-card {
  width: auto;
}

.mp-cover {
  aspect-ratio: 3 / 4.15;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
}

.mp-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.28s var(--ease-out);
}

.mini-poster-card:hover .mp-cover img {
  transform: scale(1.04);
}

.mp-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 650;
  color: var(--tsu-text-3);
}

.mp-title {
  font-size: 12px;
  font-weight: 580;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.text-subject-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.txt-sub-chip {
  padding: 4px 11px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  color: var(--tsu-text-1);
}

.txt-sub-chip:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

/* 统计透视卡 */
.mini-seg-tabs {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
}

.mini-seg {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  color: var(--tsu-text-2);
}

.mini-seg.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

.stats-kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}

.kpi-cell {
  padding: 9px 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kpi-cell strong {
  font-size: 16px;
  font-weight: 740;
  color: var(--tsu-text-1);
}

.kpi-cell.highlight strong {
  color: var(--tsu-primary-ink);
}

.kpi-cell span {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.score-bars {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.bar-row {
  display: grid;
  grid-template-columns: 20px 1fr 34px;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
}

.bar-lbl {
  color: var(--tsu-text-2);
  text-align: right;
  font-weight: 620;
}

.bar-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
}

.bar-cnt {
  color: var(--tsu-text-3);
  text-align: right;
}

/* 时间胶囊侧栏与侧栏模块 */
.capsule-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.capsule-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--tsu-border);
}

.capsule-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.cap-text {
  font-size: 12.5px;
  line-height: 1.45;
}

.cap-act {
  color: var(--tsu-text-3);
  margin-right: 5px;
}

.cap-target {
  font-weight: 600;
  color: var(--tsu-text-1);
}

.cap-target:hover {
  color: var(--tsu-primary-ink);
}

.cap-time {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.simple-link-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.simple-link-list a {
  display: block;
  padding: 6px 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  font-weight: 560;
}

.simple-link-list a:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.avatar-wall {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.mini-avatar-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.mini-avatar-cell img {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
}

.mini-avatar-cell span {
  width: 100%;
  font-size: 11px;
  color: var(--tsu-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.side-group-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.side-group-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 8px;
  border-radius: var(--radius-md);
}

.side-group-chip:hover {
  background: var(--tsu-surface-subtle);
}

.side-group-chip img {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
}

.gp-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.gp-meta strong {
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gp-meta span {
  font-size: 11px;
  color: var(--tsu-text-3);
}

/* 收藏片单页工具栏与列表 */
.collections-stage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.collection-toolbar {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.toolbar-top,
.toolbar-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.toolbar-bottom {
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
}

.channel-pills {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 3px;
}

.ch-btn {
  padding: 5px 13px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 620;
  color: var(--tsu-text-2);
}

.ch-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.subtab-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sub-pill {
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 580;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
}

.sub-pill:hover {
  color: var(--tsu-text-1);
}

.sub-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

.left-filters,
.right-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.inline-search {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
}

.inline-search.mini {
  height: 30px;
  margin-bottom: 10px;
  width: 100%;
}

.inline-search input {
  border: none;
  background: transparent;
  outline: none;
  color: var(--tsu-text-1);
  font-size: 12.5px;
  width: 190px;
}

.inline-search.mini input {
  width: 100%;
}

.active-tag-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12px;
  font-weight: 650;
}

.sort-pills {
  display: inline-flex;
  gap: 4px;
}

.sort-btn {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.sort-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
  font-weight: 660;
}

.layout-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
}

.ly-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.ly-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
}

.collection-body-cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.collection-body-cols.has-tags {
  grid-template-columns: minmax(0, 1fr) 268px;
}

.col-detail-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.col-item-card {
  padding: 15px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.col-item-main {
  display: flex;
  gap: 16px;
}

.col-cover {
  width: 78px;
  height: 108px;
  border-radius: var(--radius-md);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
  cursor: pointer;
}

.col-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.col-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.col-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.col-titles {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.col-title {
  font-size: 15.5px;
  font-weight: 700;
}

.col-title:hover {
  color: var(--tsu-primary-ink);
}

.col-sub {
  font-size: 12px;
  color: var(--tsu-text-3);
}

.col-meta-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.my-score-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-star-gold) 16%, transparent);
  color: color-mix(in srgb, var(--tsu-star-gold) 82%, var(--tsu-text-1));
  font-size: 12px;
}

.my-score-pill.mini {
  padding: 1px 7px;
  font-size: 11.5px;
}

.star-ico {
  fill: currentColor;
}

.col-date {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.icon-edit-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  background: var(--tsu-surface-subtle);
}

.icon-edit-btn:hover,
.icon-edit-btn.is-open {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.col-spec {
  font-size: 12px;
  color: var(--tsu-text-2);
}

.col-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.mini-tag-btn,
.mini-tag {
  font-size: 11.5px;
  padding: 1px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
}

.mini-tag-btn:hover,
.mini-tag:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.col-comment {
  margin-top: 2px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 13px;
  color: var(--tsu-text-1);
  line-height: 1.55;
}

/* 内联快捷收藏编辑栏 */
.inline-collect-editor {
  padding-top: 12px;
  border-top: 1px dashed var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ed-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ed-status-pills {
  display: inline-flex;
  gap: 4px;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
}

.ed-st-btn {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.ed-st-btn.is-active {
  background: var(--tsu-primary);
  color: #ffffff;
  font-weight: 660;
}

.ed-stars {
  display: inline-flex;
  gap: 3px;
}

.ed-star-num {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  font-size: 11.5px;
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
}

.ed-star-num.is-lit {
  background: color-mix(in srgb, var(--tsu-star-gold) 22%, transparent);
  color: var(--tsu-text-1);
  font-weight: 700;
}

.ed-inputs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.ed-input {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-md);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  font-size: 12.5px;
  color: var(--tsu-text-1);
  min-width: 180px;
}

.ed-input.grow {
  flex: 1;
}

.ed-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ed-danger-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #c94a4a;
}

.ed-right-btns {
  display: flex;
  gap: 8px;
}

.ed-cancel-btn {
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.ed-save-btn {
  padding: 5px 14px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 660;
}

/* 海报墙与紧凑行 */
.col-poster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: 14px;
}

.col-grid-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;
}

.cg-cover {
  position: relative;
  aspect-ratio: 3 / 4.2;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
}

.cg-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cg-score {
  position: absolute;
  top: 7px;
  right: 7px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: rgba(18, 22, 18, 0.78);
  color: #ffd466;
  font-size: 11px;
  font-weight: 700;
}

.cg-cmt-btn {
  position: absolute;
  left: 7px;
  bottom: 7px;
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

.col-grid-card:hover .cg-cmt-btn,
.cg-cmt-btn:focus-visible {
  opacity: 1;
  transform: translateY(0);
}

.cg-cmt-btn:hover {
  background: var(--tsu-primary);
}

.cg-title {
  font-size: 13px;
  font-weight: 640;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cg-sub {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.col-compact-table {
  padding: 8px 16px;
}

.compact-row {
  display: grid;
  grid-template-columns: minmax(180px, 1.4fr) minmax(140px, 1fr) minmax(100px, 0.8fr) 56px 88px;
  align-items: center;
  gap: 12px;
  padding: 9px 6px;
  border-bottom: 1px solid var(--tsu-border);
  font-size: 12.5px;
}

.compact-row:last-child {
  border-bottom: none;
}

.cp-title {
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cp-info,
.cp-tags,
.cp-date {
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cp-score {
  font-weight: 680;
  color: var(--tsu-primary-ink);
  text-align: right;
}

.user-tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 460px;
  overflow-y: auto;
}

.u-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.u-tag-chip small {
  color: var(--tsu-text-3);
}

.u-tag-chip:hover,
.u-tag-chip.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 660;
}

/* 时间胶囊、人物、日志、目录、小组、好友、维基 */
.timeline-stage,
.mono-stage,
.index-stage,
.groups-stage,
.friends-stage,
.wiki-stage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.subpage-bar {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 18px;
}

.subpage-bar.row-between {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}

.say-composer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px 6px 14px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
}

.say-ico {
  color: var(--tsu-primary);
  flex-shrink: 0;
}

.say-composer input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 13px;
  color: var(--tsu-text-1);
}

.say-submit-btn {
  height: 30px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 660;
}

.say-submit-btn:disabled {
  opacity: 0.45;
}

.timeline-stream-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tml-date-divider {
  padding: 6px 0 10px;
  font-size: 12px;
  font-weight: 720;
  color: var(--tsu-primary-ink);
}

.tml-row {
  display: flex;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--tsu-border);
}

.tml-entry-block:last-child .tml-row {
  border-bottom: none;
  padding-bottom: 0;
}

.tml-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tsu-primary);
  margin-top: 7px;
  flex-shrink: 0;
}

.tml-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tml-headline {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  font-size: 13.5px;
}

.tml-action {
  color: var(--tsu-text-2);
}

.tml-target {
  font-weight: 680;
  color: var(--tsu-text-1);
}

.tml-target:hover {
  color: var(--tsu-primary-ink);
}

.tml-toolbar-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.tml-rss-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
  font-weight: 600;
  flex-shrink: 0;
  transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}

.tml-rss-link:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

.say-char-count {
  font-size: 11px;
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.tml-meta-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.tml-time {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.tml-source {
  font-size: 11px;
  color: var(--tsu-text-3);
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
}

.tml-del-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  color: var(--tsu-text-3);
  opacity: 0.35;
  transition: opacity 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.tml-row:hover .tml-del-btn,
.tml-del-btn:focus-visible {
  opacity: 1;
}

.tml-del-btn:hover {
  color: var(--tsu-rose, #e11d48);
  background: rgba(225, 29, 72, 0.1);
}

.tml-del-confirm {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tml-del-yes {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-rose, #e11d48);
  color: #ffffff;
  font-size: 11px;
  font-weight: 660;
}

.tml-del-yes:disabled {
  opacity: 0.6;
}

.tml-del-cancel {
  height: 22px;
  padding: 0 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11px;
}

.tml-del-cancel:hover {
  color: var(--tsu-text-1);
}

.tml-thumbs-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tml-thumb-item {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  flex-shrink: 0;
}

.tml-thumb-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.tml-actions-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 2px;
}

.tml-reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
  transition: color 0.15s ease, background 0.15s ease;
}

.tml-reply-btn:hover,
.tml-reply-btn.is-open {
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
}

.tml-reply-drawer {
  margin-top: 4px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 600px;
}

.tml-reply-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.tml-reply-drawer-title {
  font-weight: 660;
  color: var(--tsu-text-2);
}

.tml-reply-ext-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--tsu-text-3);
}

.tml-reply-ext-link:hover {
  color: var(--tsu-primary-ink);
}

.tml-reply-loading,
.tml-reply-empty {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--tsu-text-3);
  padding: 2px 0;
}

.tml-reply-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tml-reply-item {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.5;
}

.tml-reply-author {
  font-weight: 660;
  color: var(--tsu-primary-ink);
  flex-shrink: 0;
}

.tml-reply-text {
  color: var(--tsu-text-1);
  word-break: break-word;
}

.tml-reply-time {
  margin-left: auto;
  font-size: 11px;
  color: var(--tsu-text-3);
}

.tml-reply-form {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--tsu-border);
}

.tml-reply-form input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  font-size: 12.5px;
  outline: none;
}

.tml-reply-form input:focus {
  border-color: var(--tsu-primary);
}

.tml-reply-send {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 660;
  flex-shrink: 0;
}

.tml-reply-send:disabled {
  opacity: 0.45;
}

.tml-comment {
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  font-size: 13px;
}

.tml-subject-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  cursor: pointer;
  max-width: 560px;
}

.tml-subject-card img {
  width: 42px;
  height: 56px;
  border-radius: 6px;
  object-fit: cover;
  flex-shrink: 0;
}

.ts-meta {
  min-width: 0;
  flex: 1;
}

.ts-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ts-score {
  font-size: 11.5px;
  color: var(--tsu-primary-ink);
  font-weight: 680;
}

.ts-info {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mono-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 14px;
}

.mono-portrait-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mono-portrait-card img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  object-position: top;
  border-radius: 14px;
  background: var(--tsu-surface-subtle);
}

.mono-portrait-card strong {
  font-size: 12.5px;
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mono-portrait-card span {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.blog-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.blog-row,
.blog-card {
  display: flex;
  gap: 14px;
}

.blog-row {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--tsu-border);
}

.blog-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.blog-thumb {
  width: 72px;
  height: 72px;
  border-radius: var(--radius-md);
  object-fit: cover;
  flex-shrink: 0;
}

.blog-thumb.lg {
  width: 96px;
  height: 96px;
}

.blog-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.blog-title {
  font-size: 14.5px;
  font-weight: 700;
}

.blog-title.lg {
  font-size: 16px;
}

.blog-title:hover {
  color: var(--tsu-primary-ink);
}

.blog-excerpt {
  font-size: 12.5px;
  color: var(--tsu-text-2);
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.blog-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.index-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 14px;
}

.index-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ix-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.ix-title {
  font-size: 15px;
  font-weight: 700;
}

.ix-title:hover {
  color: var(--tsu-primary-ink);
}

.ix-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ix-stat-chip {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 11px;
  font-weight: 650;
}

.ix-desc {
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.ix-foot {
  margin-top: auto;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.group-card-grid,
.friend-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.group-tile,
.friend-tile {
  padding: 13px 15px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.gp-tile-icon,
.fr-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
  flex-shrink: 0;
}

.gp-tile-info,
.fr-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gp-tile-info strong,
.fr-meta strong {
  font-size: 13.5px;
  font-weight: 660;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gp-tile-info span,
.fr-meta span {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.wiki-list-card {
  padding: 10px 20px;
}

.wiki-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid var(--tsu-border);
  font-size: 13px;
}

.wiki-row:last-child {
  border-bottom: none;
}

.wk-time {
  font-size: 12px;
  color: var(--tsu-text-3);
  width: 126px;
  flex-shrink: 0;
}

.wk-target {
  font-weight: 640;
}

.wk-target:hover {
  color: var(--tsu-primary-ink);
}

.wk-badge {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
}

.wk-badge.is-alarm {
  background: rgba(209, 67, 67, 0.12);
  color: #c94343;
}

.empty-box,
.user-loading-box {
  padding: 48px 20px;
  text-align: center;
  color: var(--tsu-text-3);
  font-size: 13.5px;
}

.user-loading-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.empty-inline {
  padding: 28px;
  text-align: center;
  color: var(--tsu-text-3);
}

/* 分页器 */
.user-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 18px;
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  flex-wrap: wrap;
}

.pager-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.pg-btn {
  min-width: 32px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 12.5px;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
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
  width: 60px;
  height: 30px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  text-align: center;
  font-size: 12px;
  color: var(--tsu-text-1);
}

.spin {
  animation: tsu-spin 0.9s linear infinite;
}

@keyframes tsu-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1040px) {
  .overview-columns,
  .collection-body-cols.has-tags {
    grid-template-columns: 1fr;
  }

  .compact-row {
    grid-template-columns: 1fr auto;
  }

  .cp-info,
  .cp-tags,
  .cp-date {
    display: none;
  }
}
</style>
