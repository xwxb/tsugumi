<script setup lang="ts">
/**
 * 桌面专属左侧极简悬浮小胶囊 (`SideRail.vue`)
 *
 * 仅在主页桌面 (`/`) 挂载：
 * - 独立子页面不挂载此左侧胶囊，避免把全站做成强左侧栏切换的单页应用；
 * - 主胶囊专注于主页快捷入口与桌面操作：五频道门户速达浮层、超展开直达、个人时光机、最近浏览 10 条历史、全站搜索 (⌘K)、明暗切换、桌面设置；
 * - 下段独立伴随圆钮：一键切回 Bangumi 原版界面。
 */
import {
  ArrowLeftRight,
  Bell,
  Compass,
  History,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const portalOpen = ref(false)

const portalLinks = [
  { label: '动画频道', sub: '当季热播 · 排行', href: '/anime' },
  { label: '书籍频道', sub: '漫画 · 轻小说 · 画集', href: '/book' },
  { label: '音乐频道', sub: 'OST · 角色歌 · 同人', href: '/music' },
  { label: '游戏频道', sub: '主机 · PC · Galgame', href: '/game' },
  { label: '三次元频道', sub: '日剧 · 欧美剧 · 电影', href: '/real' },
  { label: '人物频道', sub: '角色 · 声优 · 制作', href: '/mono' },
  { label: '全站排行榜', sub: '高分名作检索', href: '/anime/browser?sort=rank' },
] as const

const mySpaceHref = computed(() => {
  const uid = store.activeUser.id || (store.isDevMock ? 'tsugumi_dev' : '')
  return uid ? `/user/${encodeURIComponent(uid)}` : '/login'
})

function togglePortals() {
  portalOpen.value = !portalOpen.value
  if (portalOpen.value) {
    store.historyOpen = false
    store.settingsOpen = false
  }
}

function toggleHistory() {
  store.historyOpen = !store.historyOpen
  if (store.historyOpen) {
    portalOpen.value = false
    store.settingsOpen = false
  }
}

function openSettings() {
  store.settingsOpen = !store.settingsOpen
  if (store.settingsOpen) {
    portalOpen.value = false
    store.historyOpen = false
  }
}

function closePopovers() {
  portalOpen.value = false
  store.historyOpen = false
}

function openHistorySubject(id: string) {
  closePopovers()
  store.navigateTo(`/subject/${id}`)
}
</script>

<template>
  <div class="tsu-rail-host">
    <div class="tsu-dock-stack">
      <nav class="tsu-rail" aria-label="桌面快捷操作栏">
        <button
          type="button"
          class="rail-btn tsu-pressable"
          :class="{ 'is-active': portalOpen }"
          title="频道门户与排行榜"
          @click="togglePortals"
        >
          <Compass :size="18" :stroke-width="2" />
        </button>

        <a
          href="/rakuen"
          class="rail-btn tsu-pressable"
          title="超展开实时讨论"
          @click="closePopovers"
        >
          <Sparkles :size="18" :stroke-width="2" />
        </a>

        <a
          :href="mySpaceHref"
          class="rail-btn tsu-pressable"
          :title="store.activeUser.id || store.isDevMock ? `个人时光机 (${store.activeUser.name})` : '登录查看个人时光机'"
          @click="closePopovers"
        >
          <User :size="18" :stroke-width="2" />
        </a>

        <a
          v-if="store.showNotifyBell"
          href="/notify/all"
          class="rail-btn tsu-pressable"
          :class="{ 'has-unread': store.notifyBadgeCount > 0 }"
          :title="store.notifyTooltip"
          @click="closePopovers"
        >
          <Bell :size="18" :stroke-width="2" />
          <span v-if="store.notifyBadgeCount > 0" class="rail-badge tsu-tabular">{{ store.notifyBadgeCount > 99 ? '99+' : store.notifyBadgeCount }}</span>
        </a>

        <button
          type="button"
          class="rail-btn tsu-pressable"
          :class="{ 'is-active': store.historyOpen }"
          title="最近浏览条目"
          @click="toggleHistory"
        >
          <History :size="18" :stroke-width="2" />
        </button>

        <button
          type="button"
          class="rail-btn tsu-pressable"
          :class="{ 'is-active': store.searchOpen }"
          title="搜索 (⌘K)"
          @click="closePopovers(); store.searchOpen = true"
        >
          <Search :size="18" :stroke-width="2" />
        </button>

        <div class="rail-sep" />

        <button
          type="button"
          class="rail-btn tsu-pressable"
          :title="store.isDark ? '切换浅色' : '切换深色'"
          @click="store.toggleTheme()"
        >
          <Sun v-if="store.isDark" :size="18" :stroke-width="2" />
          <Moon v-else :size="18" :stroke-width="2" />
        </button>

        <button
          type="button"
          class="rail-btn tsu-pressable"
          :class="{ 'is-active': store.settingsOpen }"
          title="桌面外观设置"
          @click="openSettings"
        >
          <SlidersHorizontal :size="18" :stroke-width="2" />
        </button>
      </nav>

      <!-- 独立伴随按钮：一键切回老版入口 -->
      <button
        type="button"
        class="native-dock-btn tsu-pressable"
        title="切回 Bangumi 原版页面"
        @click="store.setUseNativeUI(true)"
      >
        <ArrowLeftRight :size="15" :stroke-width="2.1" />
        <span class="native-dock-lbl">原版</span>
      </button>
    </div>

    <!-- 点击遮罩关闭浮层 -->
    <div
      v-if="store.historyOpen || portalOpen"
      class="history-click-away"
      @click="closePopovers"
    />

    <!-- 五大频道与超展开速达浮层 -->
    <Transition name="pop-fade">
      <aside v-if="portalOpen" class="portal-popover">
        <div class="pop-head">
          <span class="pop-title">频道门户探索</span>
          <button type="button" class="pop-close" @click="portalOpen = false">
            <X :size="15" />
          </button>
        </div>

        <div class="portal-list">
          <a
            v-for="item in portalLinks"
            :key="item.href"
            :href="item.href"
            class="portal-link-row"
            @click="portalOpen = false"
          >
            <span class="pl-name">{{ item.label }}</span>
            <span class="pl-sub">{{ item.sub }}</span>
          </a>
        </div>
      </aside>
    </Transition>

    <!-- 最近浏览 10 个条目浮层 -->
    <Transition name="pop-fade">
      <aside v-if="store.historyOpen" class="history-popover">
        <div class="pop-head">
          <span class="pop-title">最近浏览</span>
          <div class="pop-actions">
            <button
              v-if="store.subjectHistory.length > 0"
              type="button"
              class="pop-clear"
              title="清空足迹"
              @click="store.clearSubjectHistory()"
            >
              <Trash2 :size="13" />
              <span>清空</span>
            </button>
            <button type="button" class="pop-close" @click="store.historyOpen = false">
              <X :size="15" />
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
            @click="openHistorySubject(item.id)"
          >
            <img
              v-if="item.cover"
              :src="item.cover"
              :alt="item.title"
              class="history-cover"
              loading="lazy"
            >
            <div v-else class="history-cover placeholder" />
            <div class="history-meta">
              <div class="history-name">
                {{ item.title }}
              </div>
              <div class="history-sub">
                <span>{{ item.typeTag || '条目' }}</span>
                <span v-if="item.titleJp && item.titleJp !== item.title" class="jp">· {{ item.titleJp }}</span>
              </div>
            </div>
            <button
              type="button"
              class="history-del"
              title="移除"
              @click.stop="store.removeHistoryItem(item.id)"
            >
              <X :size="13" />
            </button>
          </li>
        </ul>
      </aside>
    </Transition>
  </div>
</template>

<style scoped>
.tsu-dock-stack {
  position: fixed;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.tsu-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 8px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-surface) 86%, transparent);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  transition: background-color 0.35s ease, border-color 0.35s ease;
}

.rail-btn {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
}

.rail-btn:hover {
  color: var(--tsu-text-1);
  background: var(--tsu-surface-subtle);
}

.rail-btn.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.rail-btn.has-unread {
  color: #e15b64;
}

.rail-badge {
  position: absolute;
  top: 3px;
  right: 3px;
  min-width: 15px;
  height: 15px;
  padding: 0 3.5px;
  border-radius: 999px;
  background: #e15b64;
  color: #fff;
  font-size: 9.5px;
  font-weight: 760;
  line-height: 15px;
  text-align: center;
  box-shadow: 0 0 0 2px var(--tsu-surface), 0 2px 6px rgba(225, 91, 100, 0.42);
}

.rail-sep {
  width: 18px;
  height: 1px;
  background: var(--tsu-border);
  margin: 2px 0;
}

.native-dock-btn {
  width: 54px;
  padding: 8px 6px;
  border-radius: 18px;
  background: color-mix(in srgb, var(--tsu-surface) 90%, transparent);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-sm);
  color: var(--tsu-text-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.native-dock-btn:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

.native-dock-lbl {
  font-size: 10px;
  font-weight: 660;
  line-height: 1.1;
  letter-spacing: 0.02em;
}

.history-click-away {
  position: fixed;
  inset: 0;
  z-index: 88;
}

.portal-popover,
.history-popover {
  position: fixed;
  left: 82px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 92;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--tsu-surface) 95%, transparent);
  backdrop-filter: blur(26px);
  -webkit-backdrop-filter: blur(26px);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-lg);
  padding: 14px;
  color: var(--tsu-text-1);
}

.portal-popover {
  width: 248px;
}

.history-popover {
  width: 304px;
  max-height: min(500px, 76vh);
}

.pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 4px 10px;
  border-bottom: 1px solid var(--tsu-border);
  flex-shrink: 0;
}

.pop-title {
  font-size: 13px;
  font-weight: 660;
}

.pop-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pop-clear {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  color: var(--tsu-text-3);
}

.pop-clear:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.pop-close {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
}

.pop-close:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.portal-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.portal-link-row {
  padding: 8px 10px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  transition: background-color 0.14s ease;
}

.portal-link-row:hover {
  background: var(--tsu-primary-soft);
}

.pl-name {
  font-size: 13px;
  font-weight: 650;
  color: var(--tsu-text-1);
}

.portal-link-row:hover .pl-name {
  color: var(--tsu-primary-ink);
}

.pl-sub {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.history-empty {
  padding: 28px 12px;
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
  gap: 10px;
  padding: 7px 8px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.history-row:hover {
  background: var(--tsu-surface-subtle);
}

.history-cover {
  width: 34px;
  height: 46px;
  border-radius: 6px;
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
  margin-top: 2px;
  font-size: 11px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.history-del {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--tsu-text-3);
  opacity: 0;
  transition: opacity 0.16s ease, background-color 0.16s ease;
}

.history-row:hover .history-del {
  opacity: 1;
}

.history-del:hover {
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
}

.pop-fade-enter-active,
.pop-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.2s var(--ease-out);
}

.pop-fade-enter-from,
.pop-fade-leave-to {
  opacity: 0;
  transform: translateY(-50%) translateX(-8px);
}

@media (max-width: 960px) {
  .tsu-dock-stack {
    left: 50%;
    top: auto;
    bottom: 16px;
    transform: translateX(-50%);
    flex-direction: row;
    gap: 8px;
  }

  .tsu-rail {
    flex-direction: row;
    padding: 6px 10px;
  }

  .rail-sep {
    width: 1px;
    height: 18px;
    margin: 0 2px;
  }

  .native-dock-btn {
    width: auto;
    height: 50px;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    flex-direction: row;
    gap: 5px;
  }

  .portal-popover,
  .history-popover {
    left: 50%;
    top: auto;
    bottom: 82px;
    transform: translateX(-50%);
    width: min(320px, calc(100vw - 28px));
    max-height: 60vh;
  }
}
</style>
