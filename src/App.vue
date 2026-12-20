<script setup lang="ts">
import { Sparkles } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import BbcodeEditorModal from '~/components/BbcodeEditorModal.vue'
import BrowserView from '~/components/BrowserView.vue'
import ChannelView from '~/components/ChannelView.vue'
import HomeView from '~/components/HomeView.vue'
import MonoPortalView from '~/components/MonoPortalView.vue'
import MonoView from '~/components/MonoView.vue'
import RakuenView from '~/components/RakuenView.vue'
import SearchCommandModal from '~/components/SearchCommandModal.vue'
import SettingsDrawer from '~/components/SettingsDrawer.vue'
import SideRail from '~/components/SideRail.vue'
import SiteFooter from '~/components/SiteFooter.vue'
import SubjectView from '~/components/SubjectView.vue'
import ToastHost from '~/components/ToastHost.vue'
import TopicView from '~/components/TopicView.vue'
import TopNavBar from '~/components/TopNavBar.vue'
import UserView from '~/components/UserView.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import { isBangumiHost, matchTsugumiRoute } from '~/utils/url'

const store = useTsugumiStore()
const rootEl = ref<HTMLElement | null>(null)
let customStyleEl: HTMLStyleElement | null = null

const isSupportedRoute = computed(() => {
  if (store.isDevMock)
    return true
  return Boolean(matchTsugumiRoute(window.location.pathname, window.location.search))
})

function syncCustomCssNode(cssText: string) {
  if (!rootEl.value)
    return
  const rootNode = rootEl.value.getRootNode()
  const targetParent: Node = rootNode instanceof ShadowRoot ? rootNode : document.head
  if (!customStyleEl || !customStyleEl.isConnected) {
    customStyleEl = document.createElement('style')
    customStyleEl.setAttribute('data-tsu-custom-css', '1')
    targetParent.appendChild(customStyleEl)
  }
  customStyleEl.textContent = cssText || ''
}

function onPopState() {
  if (store.useNativeUI)
    return
  const matched = matchTsugumiRoute(window.location.pathname, window.location.search)
  if (!matched) {
    store.syncDocumentFlags()
    return
  }
  store.hydrateFromLocation(`${window.location.pathname}${window.location.search}${window.location.hash || ''}`, false)
}

function onGlobalKeyDown(e: KeyboardEvent) {
  if (store.useNativeUI || !isSupportedRoute.value)
    return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    store.searchOpen = !store.searchOpen
    store.historyOpen = false
  }
  else if (e.key === 'Escape') {
    if (store.editModal.open) {
      store.closeEditModal()
      return
    }
    if (store.historyOpen)
      store.historyOpen = false
    if (store.settingsOpen)
      store.settingsOpen = false
    if (store.searchOpen)
      store.searchOpen = false
    if (store.widgetCatalogOpen)
      store.widgetCatalogOpen = false
    else if (store.widgetEditMode)
      store.widgetEditMode = false
  }
}

/**
 * 全局接管已覆盖路由的 `<a href>` 点击：
 * 同时保留 Cmd/Ctrl/中键新标签打开以及未覆盖路径的原生跳转行为。
 */
function onRootClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return
  const target = e.target as Element | null
  const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
  if (!anchor || anchor.getAttribute('target') === '_blank' || anchor.hasAttribute('download'))
    return
  const rawHref = anchor.getAttribute('href') || ''
  if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:'))
    return
  try {
    const parsed = new URL(rawHref, window.location.origin)
    const isSameOrMirrorSite = parsed.origin === window.location.origin
      || (isBangumiHost(parsed.hostname) && (isBangumiHost(window.location.hostname) || store.isDevMock))
    if (!isSameOrMirrorSite)
      return
    if (matchTsugumiRoute(parsed.pathname, parsed.search)) {
      e.preventDefault()
      store.navigateTo(`${parsed.pathname}${parsed.search}${parsed.hash || ''}`)
    }
  }
  catch {
    // ignore malformed href
  }
}

watch(
  () => store.settings.customCss,
  (css) => {
    syncCustomCssNode(css)
  },
)

onMounted(() => {
  window.addEventListener('popstate', onPopState)
  window.addEventListener('keydown', onGlobalKeyDown)
  syncCustomCssNode(store.settings.customCss)
})

onUnmounted(() => {
  window.removeEventListener('popstate', onPopState)
  window.removeEventListener('keydown', onGlobalKeyDown)
  customStyleEl?.remove()
})
</script>

<template>
  <!-- 场景 A：用户暂时切回原版 UI 时，左下角固定悬浮胶囊随时一键切回 Tsugumi -->
  <button
    v-if="isSupportedRoute && store.useNativeUI"
    type="button"
    class="tsu-restore-fab tsu-pressable"
    :style="store.themeStyleVars"
    title="切回 Tsugumi 新版界面"
    @click="store.setUseNativeUI(false)"
  >
    <span class="fab-dot" />
    <Sparkles :size="15" class="fab-ico" />
    <span>切回 Tsugumi</span>
  </button>

  <!-- 场景 B：Tsugumi 视图容器（左侧悬浮小胶囊仅在桌面 `home` 保留，其余独立路由使用顶部自然导航栏） -->
  <div
    v-else-if="isSupportedRoute && !store.useNativeUI"
    id="tsu-app-root"
    ref="rootEl"
    :data-view="store.currentView"
    :data-mode="store.isDark ? 'dark' : 'light'"
    :style="store.themeStyleVars"
    @click="onRootClick"
  >
    <SideRail v-if="store.currentView === 'home'" />

    <main id="tsu-app">
      <TopNavBar v-if="store.currentView !== 'home'" />

      <Transition name="tsu-stage-fade" mode="out-in">
        <HomeView v-if="store.currentView === 'home'" key="home" />
        <ChannelView v-else-if="store.currentView === 'channel'" :key="`ch_${store.currentChannel}`" />
        <MonoPortalView v-else-if="store.currentView === 'monoPortal'" :key="`mp_${store.currentMonoPortalUrl}`" />
        <RakuenView v-else-if="store.currentView === 'rakuen'" key="rakuen" />
        <BrowserView v-else-if="store.currentView === 'browser'" :key="`brw_${store.currentBrowserUrl}`" />
        <UserView v-else-if="store.currentView === 'user'" :key="`usr_${store.currentUserUid}`" />
        <MonoView
          v-else-if="store.currentView === 'mono'"
          :key="`mono_${store.activeMonoPage ? `${store.activeMonoPage.kind}_${store.activeMonoPage.id}` : store.currentMonoUrl}`"
        />
        <TopicView v-else-if="store.currentView === 'topic'" :key="`top_${store.currentTopicUrl}`" />
        <SubjectView v-else :key="`sub_${store.currentSubjectId}`" />
      </Transition>

      <SiteFooter />
    </main>

    <SettingsDrawer />
    <SearchCommandModal />
    <BbcodeEditorModal />
    <ToastHost />
  </div>
</template>

<style scoped>
.tsu-restore-fab {
  position: fixed;
  left: 20px;
  bottom: 28px;
  z-index: 99999;
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  background: rgba(24, 28, 24, 0.9);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(150, 196, 114, 0.45);
  color: #ffffff;
  font-family: var(--tsu-font-sans);
  font-size: 13px;
  font-weight: 680;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  box-shadow: 0 10px 28px -6px rgba(0, 0, 0, 0.34);
  cursor: pointer;
}

.tsu-restore-fab:hover {
  transform: translateY(-2px);
  border-color: #96c472;
}

.tsu-restore-fab .fab-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #96c472;
  box-shadow: 0 0 8px #96c472;
}

.tsu-restore-fab .fab-ico {
  color: #96c472;
}
</style>
