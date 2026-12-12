<script setup lang="ts">
/**
 * 通用 Bangumi 贴贴反应胶囊条与 12 枚表情弹出选择器 (`TopicLikeBar.vue`)
 *
 * 设计目的：
 * 1. 复刻并增强原站 `likes_grid` 的交互：点击任意反应遵循单楼层单人互斥，贴上瞬间触发果冻回弹 + 环状波纹 + 彩色粒子绽放特效；
 * 2. 默认保持简洁胶囊形态，鼠标悬浮到某枚贴贴胶囊上时向右侧平滑展开贴贴人名单浮条，顺着向右移动即可点击任意用户直达个人时光机；
 * 3. 支持在任意贴贴目标（主楼、主回复楼层、楼中楼子回复）上点击 `+ 贴贴` 展开 12 枚官方电视娘反应面板，即使该楼尚无人贴过也能抢首贴。
 */
import { SmilePlus } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { BANGUMI_LIKE_REACTIONS } from '~/parsers/topicParser'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { TopicLikeReaction, TopicLikeTarget, TopicLikeUser } from '~/types/bangumi'
import { normalizeBgmAssetUrl } from '~/utils/url'

const props = withDefaults(
  defineProps<{
    likes: TopicLikeReaction[]
    likeTarget?: TopicLikeTarget | null
    size?: 'md' | 'sm' | 'lg'
    allowAdd?: boolean
  }>(),
  {
    likeTarget: null,
    size: 'md',
    allowAdd: true,
  },
)

const store = useTsugumiStore()
const pickerOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
// 每次贴上递增脉冲计数，确保取消再重贴同一枚表情时 CSS 动画仍可重新触发
const pulseTickMap = ref<Record<string, number>>({})
const hoveredValue = ref('')
const expandedMap = ref<Record<string, boolean>>({})
let hoverLeaveTimer: ReturnType<typeof setTimeout> | null = null

const HOVER_FOLD_LIMIT = 6

const canOpenPicker = computed(() => {
  if (!props.allowAdd)
    return false
  if (store.isDevMock)
    return Boolean(props.likeTarget || props.likes.length > 0)
  return Boolean(store.activeUser.isLoggedIn && props.likeTarget?.type && props.likeTarget?.mainId)
})

const selectedValue = computed(() => {
  return props.likes.find(l => l.selected)?.value || ''
})

function emojiUrl(emojiCode: string): string {
  return normalizeBgmAssetUrl(`/img/smiles/tv/${emojiCode}.gif`)
}

function clearHoverTimer() {
  if (hoverLeaveTimer) {
    clearTimeout(hoverLeaveTimer)
    hoverLeaveTimer = null
  }
}

function onClusterEnter(value: string, lk: TopicLikeReaction) {
  clearHoverTimer()
  if ((lk.users?.length || 0) > 0) {
    hoveredValue.value = value
  }
}

function onClusterLeave(value: string) {
  clearHoverTimer()
  hoverLeaveTimer = setTimeout(() => {
    if (hoveredValue.value === value) {
      hoveredValue.value = ''
    }
  }, 150)
}

function isExpanded(value: string): boolean {
  return Boolean(expandedMap.value[value])
}

function toggleExpand(value: string) {
  expandedMap.value[value] = !expandedMap.value[value]
}

function visibleUsersFor(lk: TopicLikeReaction): TopicLikeUser[] {
  const list = lk.users || []
  if (list.length === 0)
    return []
  if (isExpanded(lk.value) || list.length <= HOVER_FOLD_LIMIT)
    return list
  return list.slice(0, HOVER_FOLD_LIMIT)
}

function isSelfUser(u: TopicLikeUser): boolean {
  const myId = store.activeUser.id
  return Boolean(myId && u.id && u.id === myId)
}

function triggerReaction(value: string) {
  const existing = props.likes.find(l => l.value === value)
  const willSelect = !existing?.selected
  if (willSelect) {
    pulseTickMap.value[value] = (pulseTickMap.value[value] || 0) + 1
  }
  pickerOpen.value = false
  store.toggleFloorLike(props.likes, value, props.likeTarget)
}

function onDocPointerDown(e: MouseEvent) {
  if (!pickerOpen.value)
    return
  const path = typeof e.composedPath === 'function' ? e.composedPath() : []
  if (rootRef.value && (path.includes(rootRef.value) || rootRef.value.contains(e.target as Node)))
    return
  pickerOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointerDown, true)
})

onUnmounted(() => {
  clearHoverTimer()
  document.removeEventListener('pointerdown', onDocPointerDown, true)
})
</script>

<template>
  <div
    v-if="likes.length > 0 || canOpenPicker"
    ref="rootRef"
    class="tsu-likes-bar"
    :class="[`is-${size}`, { 'is-picker-open': pickerOpen }]"
  >
    <div
      v-for="lk in likes"
      :key="lk.value"
      class="like-cluster"
      :class="{ 'is-hovered': hoveredValue === lk.value && (lk.users?.length || 0) > 0 }"
      @mouseenter="onClusterEnter(lk.value, lk)"
      @mouseleave="onClusterLeave(lk.value)"
    >
      <button
        type="button"
        class="like-pill tsu-tabular"
        :class="{
          'is-selected': lk.selected,
          'is-live-selected': lk.liveSelected,
        }"
        @click="triggerReaction(lk.value)"
      >
        <span
          :key="`${lk.value}-${pulseTickMap[lk.value] || 0}`"
          class="like-emoji-fx"
        >
          <img :src="emojiUrl(lk.emoji)" alt="" class="like-emoji">
        </span>
        <span class="like-num">{{ lk.total }}</span>
      </button>

      <!-- 悬浮向右展开的贴贴人名单浮条：鼠标顺着往右移即可直接点击用户名 -->
      <Transition name="tsu-like-drawer">
        <div
          v-if="hoveredValue === lk.value && lk.users && lk.users.length > 0"
          class="like-hover-drawer"
          @mouseenter="clearHoverTimer()"
          @mouseleave="onClusterLeave(lk.value)"
          @click.stop
        >
          <a
            v-for="(u, idx) in visibleUsersFor(lk)"
            :key="`${lk.value}_${u.id}_${idx}`"
            :href="u.url"
            class="like-user-chip"
            :class="{
              'is-self': isSelfUser(u),
              'is-last-visible': idx === visibleUsersFor(lk).length - 1,
            }"
            :title="u.id ? `${u.name} (@${u.id})` : u.name"
          >{{ u.name }}</a>

          <button
            v-if="lk.users.length > HOVER_FOLD_LIMIT"
            type="button"
            class="like-more-btn tsu-tabular"
            @click.stop="toggleExpand(lk.value)"
          >
            {{ isExpanded(lk.value) ? '收起' : `等 ${lk.total} 人` }}
          </button>

          <span
            v-else-if="lk.total > lk.users.length"
            class="like-tail-count tsu-tabular"
          >等 {{ lk.total }} 人</span>
        </div>
      </Transition>
    </div>

    <!-- 新增/切换贴贴表情入口 -->
    <div v-if="canOpenPicker" class="like-picker-anchor">
      <button
        type="button"
        class="like-add-btn"
        :class="{ 'is-active': pickerOpen, 'is-ghost': likes.length === 0 }"
        title="贴个表情"
        @click.stop="pickerOpen = !pickerOpen"
      >
        <SmilePlus :size="size === 'sm' ? 12 : 13" />
        <span v-if="likes.length === 0">贴贴</span>
      </button>

      <div v-if="pickerOpen" class="like-Reaction-popover" @click.stop>
        <button
          v-for="rc in BANGUMI_LIKE_REACTIONS"
          :key="rc.value"
          type="button"
          class="reaction-cell"
          :class="{ 'is-current': selectedValue === rc.value }"
          @click="triggerReaction(rc.value)"
        >
          <img :src="emojiUrl(rc.emoji)" alt="">
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tsu-likes-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.tsu-likes-bar.is-lg {
  gap: 7px;
  padding-top: 4px;
}

.like-cluster {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.like-cluster.is-hovered {
  z-index: 25;
}

.like-pill {
  position: relative;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  font-size: 11.5px;
  font-weight: 660;
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  overflow: visible;
  flex-shrink: 0;
  transition:
    transform 0.16s var(--ease-spring),
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease,
    box-shadow 0.18s ease;
}

.tsu-likes-bar.is-sm .like-pill {
  height: 22px;
  padding: 0 7px;
  font-size: 11px;
  gap: 4px;
}

.tsu-likes-bar.is-lg .like-pill {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.like-pill:hover,
.like-cluster.is-hovered .like-pill {
  border-color: color-mix(in srgb, var(--tsu-primary) 55%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary-soft) 60%, var(--tsu-surface));
  color: var(--tsu-text-1);
}

.like-pill:active {
  transform: scale(0.93);
}

.like-pill.is-selected {
  background: var(--tsu-primary-soft);
  border-color: var(--tsu-primary);
  color: var(--tsu-primary-ink);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--tsu-primary) 22%, transparent);
}

.like-emoji-fx {
  position: relative;
  display: inline-grid;
  place-items: center;
  z-index: 1;
}

.like-emoji {
  width: 16px;
  height: 16px;
  object-fit: contain;
  display: block;
}

.tsu-likes-bar.is-sm .like-emoji {
  width: 14px;
  height: 14px;
}

.tsu-likes-bar.is-lg .like-emoji {
  width: 17px;
  height: 17px;
}

/* 悬浮向右侧展开的贴贴名单浮条（左侧留 6px 桥接区避免鼠标移出断触） */
.like-hover-drawer {
  position: absolute;
  left: calc(100% + 4px);
  top: 50%;
  transform: translateY(-50%);
  z-index: 28;
  min-width: max-content;
  max-width: min(360px, 68vw);
  padding: 4px 8px;
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--tsu-surface) 96%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--tsu-text-3);
}

.like-hover-drawer::before {
  content: '';
  position: absolute;
  left: -8px;
  top: 0;
  bottom: 0;
  width: 10px;
}

.tsu-like-drawer-enter-active {
  transition: opacity 0.14s var(--ease-out), transform 0.16s var(--ease-out);
}

.tsu-like-drawer-leave-active {
  transition: opacity 0.11s ease, transform 0.11s ease;
}

.tsu-like-drawer-enter-from,
.tsu-like-drawer-leave-to {
  opacity: 0;
  transform: translate(-5px, -50%);
}

.like-user-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--tsu-text-2);
  text-decoration: none;
  white-space: nowrap;
  max-width: 132px;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.like-user-chip:hover {
  color: var(--tsu-primary-ink);
  background: color-mix(in srgb, var(--tsu-primary-soft) 75%, transparent);
}

.like-user-chip.is-self {
  color: var(--tsu-primary-ink);
  font-weight: 660;
}

.like-user-chip::after {
  content: '、';
  color: color-mix(in srgb, var(--tsu-text-3) 55%, transparent);
  margin-left: 1px;
  pointer-events: none;
  font-weight: 400;
}

.like-user-chip.is-last-visible::after {
  content: '';
  margin-left: 0;
}

.like-more-btn {
  display: inline-flex;
  align-items: center;
  margin-left: 4px;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  border: 1px solid color-mix(in srgb, var(--tsu-border) 75%, transparent);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-3);
  font-size: 10.5px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;
}

.like-more-btn:hover {
  color: var(--tsu-primary-ink);
  border-color: color-mix(in srgb, var(--tsu-primary) 45%, var(--tsu-border));
  background: var(--tsu-primary-soft);
}

.like-tail-count {
  margin-left: 4px;
  font-size: 10.5px;
  color: var(--tsu-text-3);
  white-space: nowrap;
}

/* 复刻原站 live_selected 果冻弹跳 + 环状气泡扩散 + 14 粒彩屑飞散动效 */
.like-pill.is-live-selected {
  animation: tsu-like-pill-pop 0.48s cubic-bezier(0.17, 1.2, 0.32, 1.2);
}

.like-pill.is-live-selected .like-emoji-fx {
  animation: tsu-like-heart-bounce 0.85s cubic-bezier(0.17, 0.89, 0.32, 2.2);
}

.like-pill.is-live-selected .like-emoji-fx::before,
.like-pill.is-live-selected .like-emoji-fx::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  border-radius: 50%;
  pointer-events: none;
  z-index: -1;
}

.like-pill.is-live-selected .like-emoji-fx::before {
  box-sizing: border-box;
  width: 36px;
  height: 36px;
  margin: -18px 0 0 -18px;
  border: 18px solid #f09199;
  transform: scale(0);
  animation: tsu-like-bubble 0.72s cubic-bezier(0.21, 0.61, 0.35, 1) forwards;
}

.like-pill.is-live-selected .like-emoji-fx::after {
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  opacity: 0;
  animation: tsu-like-particles 0.78s cubic-bezier(0.21, 0.61, 0.35, 1) forwards;
}

@keyframes tsu-like-pill-pop {
  0% { transform: scale(0.86); }
  55% { transform: scale(1.08); }
  100% { transform: scale(1); }
}

@keyframes tsu-like-heart-bounce {
  0% { transform: scale(0.25); }
  45% { transform: scale(1.38); }
  75% { transform: scale(0.92); }
  100% { transform: scale(1); }
}

@keyframes tsu-like-bubble {
  0% {
    transform: scale(0);
    border-width: 18px;
    border-color: #f09199;
    opacity: 0.95;
  }
  45% {
    transform: scale(1);
    border-width: 3px;
    border-color: #f09199;
    opacity: 0.75;
  }
  100% {
    transform: scale(1.22);
    border-width: 0;
    border-color: var(--tsu-primary);
    opacity: 0;
  }
}

@keyframes tsu-like-particles {
  0%, 15% {
    opacity: 0;
    box-shadow:
      0 -8px 0 0 #ff8080,
      7px -6px 0 0 #ffed80,
      9px 2px 0 0 #a4ff80,
      5px 8px 0 0 #80ffc8,
      -5px 8px 0 0 #80c8ff,
      -9px 2px 0 0 #a480ff,
      -7px -6px 0 0 #ff80ed;
  }
  32% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    box-shadow:
      3px -24px 0 -1px #ff8080,
      -4px -21px 0 -1px #ffed80,
      20px -13px 0 -1px #ffed80,
      15px -16px 0 -1px #a4ff80,
      23px 8px 0 -1px #a4ff80,
      20px 2px 0 -1px #80ffc8,
      8px 22px 0 -1px #80ffc8,
      12px 17px 0 -1px #80c8ff,
      -13px 20px 0 -1px #80c8ff,
      -7px 19px 0 -1px #a480ff,
      -23px 3px 0 -1px #a480ff,
      -19px 8px 0 -1px #ff80ed,
      -17px -17px 0 -1px #ff80ed,
      -18px -11px 0 -1px #ff8080;
  }
}

/* + 贴贴按钮与弹出反应盘 */
.like-picker-anchor {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.like-add-btn {
  height: 24px;
  padding: 0 7px;
  border-radius: var(--radius-pill);
  border: 1px dashed var(--tsu-border);
  background: transparent;
  color: var(--tsu-text-3);
  font-size: 11px;
  font-weight: 620;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  opacity: 0.72;
  transition: opacity 0.16s ease, background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}

.tsu-likes-bar.is-sm .like-add-btn {
  height: 20px;
  padding: 0 6px;
}

.like-add-btn.is-ghost {
  opacity: 0.55;
  border-style: solid;
  border-color: transparent;
}

.like-add-btn:hover,
.like-add-btn.is-active {
  opacity: 1;
  border-style: solid;
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.like-Reaction-popover {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  z-index: 30;
  padding: 6px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: grid;
  grid-template-columns: repeat(6, 30px);
  gap: 3px;
  animation: tsu-popover-in 0.16s var(--ease-out);
}

@keyframes tsu-popover-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.reaction-cell {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  transition: transform 0.14s var(--ease-spring), background-color 0.14s ease;
}

.reaction-cell:hover {
  background: var(--tsu-surface-subtle);
  transform: scale(1.18);
}

.reaction-cell.is-current {
  background: var(--tsu-primary-soft);
  box-shadow: inset 0 0 0 1px var(--tsu-primary);
}

.reaction-cell img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}
</style>
