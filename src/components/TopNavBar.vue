<script setup lang="ts">
/**
 * 独立子页面通用顶栏 (`TopNavBar.vue`)
 *
 * 设计目的：
 * - 桌面 (`/`) 使用左侧悬浮小胶囊 `SideRail`，不挂载本组件；
 * - 其余独立页面采用「左上折叠导航胶囊 + 右上全局工具胶囊」的分体悬浮布局（借鉴 BewlyBewly 左上角收纳式导航），
 *   避免全宽平铺一排频道文字并与下方页面横幅产生双层顶栏堆叠感；
 * - 左上导航浮层延续原站分类心智，分为「条目频道（动画/书籍/音乐/游戏/三次元 + 排行直达）」与「人物与社区（人物/超展开/时光机）」。
 */
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  ChevronDown,
  Compass,
  Disc3,
  Film,
  Gamepad2,
  History,
  Home,
  LayoutGrid,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Tv,
  User,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const navMenuOpen = ref(false)
let closeTimer: ReturnType<typeof setTimeout> | null = null

const subjectChannels = [
  { id: 'anime', label: '动画', sub: '番组 · 剧场', href: '/anime', rankHref: '/anime/browser?sort=rank', icon: Tv },
  { id: 'book', label: '书籍', sub: '漫画 · 小说', href: '/book', rankHref: '/book/browser?sort=rank', icon: BookOpen },
  { id: 'music', label: '音乐', sub: 'OST · 单曲', href: '/music', rankHref: '/music/browser?sort=rank', icon: Disc3 },
  { id: 'game', label: '游戏', sub: '主机 · PC', href: '/game', rankHref: '/game/browser?sort=rank', icon: Gamepad2 },
  { id: 'real', label: '三次元', sub: '剧集 · 电影', href: '/real', rankHref: '/real/browser?sort=rank', icon: Film },
] as const

const activeNavId = computed(() => {
  if (store.currentView === 'rakuen')
    return 'rakuen'
  if (store.currentView === 'monoPortal' || store.currentView === 'mono')
    return 'mono'
  if (store.currentView === 'user')
    return 'user'
  if (store.currentView === 'channel')
    return store.currentChannel
  if (store.currentView === 'browser') {
    const m = store.currentBrowserUrl.match(/^\/(anime|book|music|game|real)\b/)
    return m ? m[1] : ''
  }
  if (store.currentView === 'subject' && store.activeSubject?.category) {
    return store.activeSubject.category
  }
  return ''
})

const activeSectionLabel = computed(() => {
  const matchedCh = subjectChannels.find(c => c.id === activeNavId.value)
  if (matchedCh)
    return matchedCh.label
  if (activeNavId.value === 'mono')
    return '人物'
  if (activeNavId.value === 'rakuen')
    return '超展开'
  if (activeNavId.value === 'user')
    return '时光机'
  return '分区导航'
})

const mySpaceHref = computed(() => {
  const uid = store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : '')
  return uid ? `/user/${encodeURIComponent(uid)}` : '/login'
})

function clearCloseTimer() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function onMenuMouseEnter() {
  clearCloseTimer()
  navMenuOpen.value = true
  store.historyOpen = false
}

function onMenuMouseLeave() {
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    navMenuOpen.value = false
  }, 150)
}

function toggleNavMenu() {
  clearCloseTimer()
  navMenuOpen.value = !navMenuOpen.value
  if (navMenuOpen.value) {
    store.historyOpen = false
    store.settingsOpen = false
  }
}

function closeNavMenu() {
  clearCloseTimer()
  navMenuOpen.value = false
}

function toggleHistory() {
  closeNavMenu()
  store.historyOpen = !store.historyOpen
  if (store.historyOpen)
    store.settingsOpen = false
}

function openHistorySubject(id: string) {
  store.historyOpen = false
  store.navigateTo(`/subject/${id}`)
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && navMenuOpen.value) {
    closeNavMenu()
  }
}

watch(
  () => [
    store.currentView,
    store.currentChannel,
    store.currentBrowserUrl,
    store.currentMonoUrl,
    store.currentTopicUrl,
    store.currentUserUrl,
  ],
  () => {
    closeNavMenu()
  },
)

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onUnmounted(() => {
  clearCloseTimer()
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <header class="tsu-top-nav" :class="{ 'in-subject': store.currentView === 'subject' }">
    <!-- 左上胶囊：返回桌面 + Bewly 式分类折叠导航 -->
    <div class="tn-capsule tn-left">
      <a href="/" class="tn-home-brand tsu-pressable" title="返回番组桌面" @click="closeNavMenu">
        <span class="brand-dot" />
        <Home :size="14" />
        <span>桌面</span>
      </a>

      <span class="tn-divider" />

      <div
        class="tn-menu-anchor"
        @mouseenter="onMenuMouseEnter"
        @mouseleave="onMenuMouseLeave"
      >
        <button
          type="button"
          class="tn-menu-trigger tsu-pressable"
          :class="{ 'is-open': navMenuOpen, 'has-active': Boolean(activeNavId) }"
          aria-haspopup="true"
          :aria-expanded="navMenuOpen"
          @click="toggleNavMenu"
        >
          <LayoutGrid :size="14" class="trig-ico" />
          <span>{{ activeSectionLabel }}</span>
          <ChevronDown :size="13" class="trig-caret" :class="{ 'is-open': navMenuOpen }" />
        </button>

        <div
          v-if="navMenuOpen"
          class="tn-click-away"
          @click="closeNavMenu"
        />

        <Transition name="tn-pop">
          <aside
            v-if="navMenuOpen"
            class="tn-mega-popover"
            aria-label="全站分类导航"
            @mouseenter="clearCloseTimer"
            @mouseleave="onMenuMouseLeave"
          >
            <!-- 第一组：五大条目频道 -->
            <div class="mp-group">
              <div class="mp-group-label">
                条目频道
              </div>
              <div class="mp-channel-grid">
                <div
                  v-for="ch in subjectChannels"
                  :key="ch.id"
                  class="mp-ch-card"
                  :class="{ 'is-active': activeNavId === ch.id }"
                >
                  <a :href="ch.href" class="mp-ch-main" @click="closeNavMenu">
                    <span class="mp-ch-ico">
                      <component :is="ch.icon" :size="15" />
                    </span>
                    <span class="mp-ch-text">
                      <span class="mp-ch-name">{{ ch.label }}</span>
                      <span class="mp-ch-sub">{{ ch.sub }}</span>
                    </span>
                  </a>
                  <a
                    :href="ch.rankHref"
                    class="mp-ch-rank"
                    :title="`${ch.label}排行榜`"
                    @click="closeNavMenu"
                  >
                    排行
                  </a>
                </div>
              </div>
            </div>

            <!-- 第二组：人物与社区 -->
            <div class="mp-group is-community">
              <div class="mp-group-label">
                人物与社区
              </div>
              <div class="mp-comm-row">
                <a
                  href="/rakuen"
                  class="mp-comm-pill"
                  :class="{ 'is-active': activeNavId === 'rakuen' }"
                  @click="closeNavMenu"
                >
                  <Sparkles :size="14" />
                  <div class="mp-comm-copy">
                    <span class="mp-comm-title">超展开</span>
                    <span class="mp-comm-sub">实时讨论流</span>
                  </div>
                </a>

                <a
                  href="/mono"
                  class="mp-comm-pill"
                  :class="{ 'is-active': activeNavId === 'mono' }"
                  @click="closeNavMenu"
                >
                  <Users :size="14" />
                  <div class="mp-comm-copy">
                    <span class="mp-comm-title">人物</span>
                    <span class="mp-comm-sub">角色 · 现实人物</span>
                  </div>
                </a>

                <a
                  :href="mySpaceHref"
                  class="mp-comm-pill"
                  :class="{ 'is-active': activeNavId === 'user' }"
                  @click="closeNavMenu"
                >
                  <Compass :size="14" />
                  <div class="mp-comm-copy">
                    <span class="mp-comm-title">时光机</span>
                    <span class="mp-comm-sub">收藏 · 动态</span>
                  </div>
                </a>
              </div>
            </div>
          </aside>
        </Transition>
      </div>
    </div>

    <!-- 右上胶囊：全局搜索、历史记录、个人空间、主题、设置、原版切换 -->
    <div class="tn-capsule tn-right">
      <button
        type="button"
        class="tn-search-pill tsu-pressable"
        title="全站即时搜索 (⌘K)"
        @click="closeNavMenu(); store.searchOpen = true"
      >
        <Search :size="13" />
        <span>搜索</span>
        <kbd>⌘K</kbd>
      </button>

      <div class="tn-history-anchor">
        <button
          type="button"
          class="tn-ico-btn tsu-pressable"
          :class="{ 'is-active': store.historyOpen }"
          title="最近浏览条目"
          @click="toggleHistory"
        >
          <History :size="15" />
        </button>

        <div
          v-if="store.historyOpen"
          class="tn-click-away"
          @click="store.historyOpen = false"
        />

        <Transition name="tn-pop">
          <aside v-if="store.historyOpen" class="tn-history-dropdown">
            <div class="pop-head">
              <span class="pop-title">最近浏览</span>
              <div class="pop-actions">
                <button
                  v-if="store.subjectHistory.length > 0"
                  type="button"
                  class="pop-clear"
                  @click="store.clearSubjectHistory()"
                >
                  <Trash2 :size="12" />
                  <span>清空</span>
                </button>
                <button type="button" class="pop-close" @click="store.historyOpen = false">
                  <X :size="14" />
                </button>
              </div>
            </div>

            <div v-if="store.subjectHistory.length === 0" class="history-empty">
              浏览过的条目会自动留在这里（最多 10 条）
            </div>

            <ul v-else class="history-list tsu-scroll-thin">
              <li
                v-for="item in store.subjectHistory"
                :key="item.id"
                class="history-row"
                :class="{ 'is-current': store.currentView === 'subject' && store.currentSubjectId === item.id }"
                @click="openHistorySubject(item.id)"
              >
                <img v-if="item.cover" :src="item.cover" :alt="item.title" class="history-cover" loading="lazy">
                <div v-else class="history-cover placeholder" />
                <div class="history-meta">
                  <div class="history-name">
                    {{ item.title }}
                  </div>
                  <div class="history-sub">
                    <span>{{ item.typeTag || '条目' }}</span>
                    <span v-if="item.titleJp && item.titleJp !== item.title">· {{ item.titleJp }}</span>
                  </div>
                </div>
                <button
                  type="button"
                  class="history-del"
                  title="移除"
                  @click.stop="store.removeHistoryItem(item.id)"
                >
                  <X :size="12" />
                </button>
              </li>
            </ul>
          </aside>
        </Transition>
      </div>

      <a
        v-if="store.showNotifyBell"
        href="/notify/all"
        class="tn-ico-btn tsu-pressable"
        :class="{ 'has-unread': store.notifyBadgeCount > 0 }"
        :title="store.notifyTooltip"
      >
        <Bell :size="15" />
        <span v-if="store.notifyBadgeCount > 0" class="tn-notify-badge tsu-tabular">{{ store.notifyBadgeCount > 99 ? '99+' : store.notifyBadgeCount }}</span>
      </a>

      <a
        :href="mySpaceHref"
        class="tn-ico-btn tsu-pressable"
        :class="{ 'is-active': store.currentView === 'user' }"
        :title="store.activeUser.id || store.isDevMock ? `个人时光机 (${store.activeUser.name})` : '登录 Bangumi'"
      >
        <img
          v-if="store.activeUser.avatar"
          :src="store.activeUser.avatar"
          :alt="store.activeUser.name"
          class="tn-avatar"
        >
        <User v-else :size="15" />
      </a>

      <button
        type="button"
        class="tn-ico-btn tsu-pressable"
        :title="store.isDark ? '切换浅色' : '切换深色'"
        @click="store.toggleTheme()"
      >
        <Sun v-if="store.isDark" :size="15" />
        <Moon v-else :size="15" />
      </button>

      <button
        type="button"
        class="tn-ico-btn tsu-pressable"
        :class="{ 'is-active': store.settingsOpen }"
        title="外观与当前页偏好"
        @click="closeNavMenu(); store.settingsOpen = !store.settingsOpen"
      >
        <SlidersHorizontal :size="15" />
      </button>

      <button
        type="button"
        class="tn-native-btn tsu-pressable"
        title="切回 Bangumi 原版页面"
        @click="store.setUseNativeUI(true)"
      >
        <ArrowLeftRight :size="13" />
        <span>原版</span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.tsu-top-nav {
  position: relative;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.tn-capsule {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 44px;
  padding: 5px 8px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 86%, transparent);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
}

.in-subject .tn-capsule {
  background: color-mix(in srgb, var(--md-surface-low) 88%, transparent);
  border-color: var(--md-outline);
}

.tn-home-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  color: var(--tsu-text-1);
  font-size: 13px;
  font-weight: 680;
}

.tn-home-brand:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.brand-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tsu-primary);
}

.tn-divider {
  width: 1px;
  height: 15px;
  background: var(--tsu-border);
}

.tn-menu-anchor,
.tn-history-anchor {
  position: relative;
}

.tn-menu-trigger {
  height: 32px;
  padding: 0 10px 0 11px;
  border-radius: var(--radius-pill);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 640;
  color: var(--tsu-text-2);
  transition: background-color 0.16s ease, color 0.16s ease;
}

.tn-menu-trigger.has-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.in-subject .tn-menu-trigger.has-active {
  background: var(--md-secondary-container);
  color: var(--md-on-secondary-container);
}

.tn-menu-trigger:hover,
.tn-menu-trigger.is-open {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.trig-caret {
  opacity: 0.72;
  transition: transform 0.18s var(--ease-out);
}

.trig-caret.is-open {
  transform: rotate(180deg);
}

.tn-click-away {
  position: fixed;
  inset: 0;
  z-index: 88;
}

/* 左上角 Bewly 式分类导航浮层 */
.tn-mega-popover {
  position: absolute;
  top: calc(100% + 10px);
  left: -8px;
  width: min(392px, calc(100vw - 32px));
  z-index: 96;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 15px;
  border-radius: var(--radius-xl);
  background: color-mix(in srgb, var(--tsu-surface) 96%, transparent);
  backdrop-filter: blur(26px);
  -webkit-backdrop-filter: blur(26px);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  color: var(--tsu-text-1);
}

.mp-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mp-group.is-community {
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
}

.mp-group-label {
  padding: 0 4px;
  font-size: 11px;
  font-weight: 680;
  letter-spacing: 0.03em;
  color: var(--tsu-text-3);
}

.mp-channel-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.mp-ch-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.mp-ch-card:hover {
  border-color: color-mix(in srgb, var(--tsu-primary) 38%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 5%, var(--tsu-surface-subtle));
}

.mp-ch-card.is-active {
  background: var(--tsu-primary-soft);
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, transparent);
}

.mp-ch-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.mp-ch-ico {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.mp-ch-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.mp-ch-name {
  font-size: 13px;
  font-weight: 680;
  line-height: 1.2;
  color: var(--tsu-text-1);
}

.mp-ch-sub {
  font-size: 10.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mp-ch-rank {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  color: var(--tsu-text-3);
  font-size: 10.5px;
  font-weight: 640;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.mp-ch-rank:hover {
  background: var(--tsu-primary);
  color: #ffffff;
}

.mp-comm-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.mp-comm-pill {
  padding: 8px 9px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--tsu-primary-ink);
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.mp-comm-pill:hover,
.mp-comm-pill.is-active {
  background: var(--tsu-primary-soft);
  border-color: color-mix(in srgb, var(--tsu-primary) 42%, transparent);
}

.mp-comm-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.mp-comm-title {
  font-size: 12.5px;
  font-weight: 680;
  line-height: 1.2;
  color: var(--tsu-text-1);
}

.mp-comm-sub {
  font-size: 10px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 右侧工具按钮组 */
.tn-search-pill {
  height: 32px;
  padding: 0 9px 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  color: var(--tsu-text-2);
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.tn-search-pill:hover {
  border-color: var(--tsu-primary);
  color: var(--tsu-text-1);
}

.tn-search-pill kbd {
  padding: 1px 5px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  color: var(--tsu-text-3);
  font-family: var(--tsu-font-sans);
  font-size: 10.5px;
  font-weight: 640;
}

.tn-ico-btn {
  position: relative;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
}

.tn-ico-btn:hover,
.tn-ico-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.tn-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  object-fit: cover;
}

.tn-ico-btn.has-unread {
  color: #e15b64;
}

.tn-notify-badge {
  position: absolute;
  top: 1px;
  right: 1px;
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 999px;
  background: #e15b64;
  color: #fff;
  font-size: 9px;
  font-weight: 760;
  line-height: 14px;
  text-align: center;
}

.tn-native-btn {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tn-native-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.tn-history-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: 304px;
  max-height: min(480px, 74vh);
  z-index: 96;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--tsu-surface) 96%, transparent);
  backdrop-filter: blur(24px);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-lg);
  padding: 14px;
  color: var(--tsu-text-1);
}

.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 9px;
  border-bottom: 1px solid var(--tsu-border);
}

.pop-title {
  font-size: 13px;
  font-weight: 660;
}

.pop-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.pop-clear {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  color: var(--tsu-text-3);
}

.pop-clear:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.pop-close {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.history-empty {
  padding: 24px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.history-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}

.history-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 7px;
  border-radius: var(--radius-md);
  cursor: pointer;
}

.history-row:hover {
  background: var(--tsu-surface-subtle);
}

.history-row.is-current {
  background: var(--tsu-primary-soft);
}

.history-cover {
  width: 32px;
  height: 44px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--tsu-surface-subtle);
}

.history-meta {
  flex: 1;
  min-width: 0;
}

.history-name {
  font-size: 12.5px;
  font-weight: 620;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-sub {
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-del {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  opacity: 0;
}

.history-row:hover .history-del {
  opacity: 1;
}

.tn-pop-enter-active,
.tn-pop-leave-active {
  transition: opacity 0.16s ease, transform 0.18s var(--ease-out);
}

.tn-pop-enter-from,
.tn-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
