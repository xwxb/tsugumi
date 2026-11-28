<script setup lang="ts">
/**
 * 探索与搜索页共用的四视图切换器 (`BrowserViewSwitcher.vue`)
 *
 * 在全站搜索页、五大频道排行榜、分类浏览、标签结果页统一复用：
 * - `cards`：一行三列紧凑卡片（消除宽屏双列中间留白）；
 * - `rows`：通栏分隔列表（单张纸面细线分隔，告别满屏独立圆角块）；
 * - `grid`：立式海报画廊；
 * - `compact`：三列高密度速览（一屏完整扫读整页 24 条结果）。
 */
import { Grid3x3, Image, LayoutGrid, Rows3 } from 'lucide-vue-next'
import { type BrowserLayoutMode, useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()

const options: Array<{ id: BrowserLayoutMode, label: string, tip: string, icon: any }> = [
  { id: 'cards', label: '三列', tip: '一行三列卡片视图', icon: LayoutGrid },
  { id: 'rows', label: '列表', tip: '通栏分隔列表视图', icon: Rows3 },
  { id: 'grid', label: '海报', tip: '封面海报墙视图', icon: Image },
  { id: 'compact', label: '紧凑', tip: '高密度一屏速览视图', icon: Grid3x3 },
]
</script>

<template>
  <div class="tsu-browser-view-switch" role="tablist" aria-label="列表视图切换">
    <button
      v-for="opt in options"
      :key="opt.id"
      type="button"
      role="tab"
      class="bvs-btn"
      :class="{ 'is-active': store.settings.browserLayout === opt.id }"
      :aria-selected="store.settings.browserLayout === opt.id"
      :title="opt.tip"
      @click="store.settings.browserLayout = opt.id"
    >
      <component :is="opt.icon" :size="13" />
      <span>{{ opt.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.tsu-browser-view-switch {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  gap: 2px;
}

.bvs-btn {
  height: 27px;
  padding: 0 10px;
  border-radius: var(--radius-pill);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 560;
  color: var(--tsu-text-3);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.bvs-btn:hover {
  color: var(--tsu-text-1);
}

.bvs-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 680;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.07);
}
</style>
