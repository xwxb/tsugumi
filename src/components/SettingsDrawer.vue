<script setup lang="ts">
/**
 * 场景感知外置定制抽屉 (`SettingsDrawer.vue`)
 *
 * 将「桌面与组件工坊」、「条目页设置」与「通用主题外观」拆分为独立分页：
 * - 桌面页签支持管理「已装组件」的排序、预设尺寸（`1/3` · `1/2` · `2/3` · `整行`）与移除，
 *   并可从下方「可选组件库」一键装载基于不同解析器的预设组件。
 */
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import {
  type NotifyDisplayMode,
  type RandomEntryPosition,
  type ScoreDisplayMode,
  type SectionDisplayMode,
  type SubjectSectionId,
  type UserOverviewSectionId,
  useTsugumiStore,
} from '~/stores/tsugumiStore'
import { type ColorHarmonyMode, PALETTE_PRESETS } from '~/utils/color'
import {
  getWidgetManifest,
  PRESET_WIDGET_REGISTRY,
  WIDGET_SIZE_LABELS,
} from '~/widgets/registry'

const store = useTsugumiStore()

type SettingsTab = 'home' | 'subject' | 'user' | 'theme'

function resolveSceneTab(view: typeof store.currentView): SettingsTab {
  if (view === 'subject')
    return 'subject'
  if (view === 'user')
    return 'user'
  return 'home'
}

const activeTab = ref<SettingsTab>(resolveSceneTab(store.currentView))

watch(
  () => store.settingsOpen,
  (isOpen) => {
    if (isOpen) {
      activeTab.value = resolveSceneTab(store.currentView)
    }
  },
)

watch(
  () => store.currentView,
  (view) => {
    if (activeTab.value !== 'theme') {
      activeTab.value = resolveSceneTab(view)
    }
  },
)

const userOverviewSectionMeta: Array<{ id: UserOverviewSectionId, label: string, desc: string }> = [
  { id: 'bio', label: '签名与外站铭牌', desc: '展示个人自述及 Steam / PSN / NS 等身份标签' },
  { id: 'stats', label: '收藏统计', desc: '展示完成率、平均分及 10~1 分打分分布' },
  { id: 'capsule', label: '时间胶囊', desc: '在时光机侧栏展示最近几条动态' },
  { id: 'blogsAndIndex', label: '日志与目录', desc: '展示最近发表的日志摘录与创建的目录' },
  { id: 'social', label: '人物·好友·小组', desc: '展示收藏人物、好友墙及加入的小组' },
]

const randomPosOptions: Array<{ id: RandomEntryPosition, label: string }> = [
  { id: 'first', label: '首位' },
  { id: 'hidden', label: '隐藏' },
]

const installedWidgetRows = computed(() => {
  return store.settings.widgets
    .map((inst, index) => {
      const meta = getWidgetManifest(inst.id)
      return meta ? { inst, meta, index } : null
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
})

const availableWidgetCount = computed(() => {
  return PRESET_WIDGET_REGISTRY.filter(m => !store.isWidgetInstalled(m.id)).length
})

async function openDesktopWorkshop() {
  store.settingsOpen = false
  if (store.currentView !== 'home') {
    await store.navigateTo('/')
  }
  store.widgetEditMode = true
  store.widgetCatalogOpen = true
}

const notifyModeOptions: Array<{ id: NotifyDisplayMode, label: string, tip: string }> = [
  { id: 'both', label: '铃铛 + 春菜', tip: '同时保留导航栏未读角标铃铛与原站右下角 Bangumi 娘（春菜）提醒' },
  { id: 'bell', label: '仅铃铛角标', tip: '仅在侧栏/顶栏显示电波提醒铃铛与实时未读角标，隐藏右下角春菜' },
  { id: 'ukagaka', label: '仅原版春菜', tip: '仅还原右下角 Bangumi 娘（春菜）与原站电波气泡，保持导航栏极简' },
]

const harmonyOptions: Array<{ id: ColorHarmonyMode, label: string, tip: string }> = [
  { id: 'linger', label: '余韵联动', tip: '条目页随封面派生色阶，回到主页自动延续上一条目的柔和余韵' },
  { id: 'subject-only', label: '仅条目动态', tip: '主页始终固定所选色盘，仅条目页随封面变化' },
  { id: 'fixed', label: '全局固定', tip: '主页与所有条目页统一锁定使用所选基准色盘' },
]

const subjectSectionMeta: Array<{ id: SubjectSectionId, label: string }> = [
  { id: 'episodes', label: '章节进度' },
  { id: 'summary', label: '故事简介' },
  { id: 'tags', label: '标签' },
  { id: 'staff', label: '制作人员' },
  { id: 'characters', label: '角色介绍' },
  { id: 'relations', label: '关联条目' },
  { id: 'comments', label: '吐槽箱' },
  { id: 'reviews', label: '长评与讨论' },
]

const sectionModes: Array<{ id: SectionDisplayMode, label: string }> = [
  { id: 'open', label: '展开' },
  { id: 'collapsed', label: '折叠' },
  { id: 'hidden', label: '隐藏' },
]

const scoreModes: Array<{ id: ScoreDisplayMode, label: string }> = [
  { id: 'visible', label: '显示' },
  { id: 'masked', label: '遮罩' },
  { id: 'hidden', label: '隐藏' },
]

function applyCssSnippet(kind: 'paper' | 'glass' | 'clear') {
  if (kind === 'paper') {
    store.settings.customCss = `/* 若叶点阵手帐纸肌理 */\n#tsu-app-root[data-view="home"] {\n  background-image: radial-gradient(color-mix(in srgb, var(--tsu-primary) 20%, transparent) 1px, transparent 1px);\n  background-size: 20px 20px;\n}`
  }
  else if (kind === 'glass') {
    store.settings.customCss = `/* 通透卡片微调示例 */\n.tsu-widget {\n  background: color-mix(in srgb, var(--tsu-surface) 78%, transparent);\n  backdrop-filter: blur(20px);\n}`
  }
  else {
    store.settings.customCss = ''
  }
}

function selectCustomColor(e: Event) {
  const val = (e.target as HTMLInputElement).value
  if (val) {
    store.settings.customHex = val
    store.settings.paletteId = 'custom'
  }
}
</script>

<template>
  <div>
    <div
      class="sheet-backdrop"
      :class="{ open: store.settingsOpen }"
      @click="store.settingsOpen = false"
    />

    <aside class="settings-sheet tsu-scroll-thin" :class="{ open: store.settingsOpen }">
      <div class="sheet-head">
        <div class="sheet-brand">
          <strong>{{ activeTab === 'subject' ? '条目页设置' : activeTab === 'user' ? '个人空间设置' : activeTab === 'home' ? '桌面与组件' : '主题与外观' }}</strong>
          <span>Tsugumi</span>
        </div>
        <button type="button" class="close-btn" @click="store.settingsOpen = false">
          <X :size="16" />
        </button>
      </div>

      <!-- 场景拆分导航栏：桌面 / 条目页 / 个人页 / 外观互不干扰 -->
      <div class="scene-tabs" role="tablist">
        <button
          type="button"
          class="scene-tab"
          :class="{ 'is-active': activeTab === 'home' }"
          @click="activeTab = 'home'"
        >
          桌面
        </button>
        <button
          type="button"
          class="scene-tab"
          :class="{ 'is-active': activeTab === 'subject' }"
          @click="activeTab = 'subject'"
        >
          条目页
        </button>
        <button
          type="button"
          class="scene-tab"
          :class="{ 'is-active': activeTab === 'user' }"
          @click="activeTab = 'user'"
        >
          个人页
        </button>
        <button
          type="button"
          class="scene-tab"
          :class="{ 'is-active': activeTab === 'theme' }"
          @click="activeTab = 'theme'"
        >
          外观
        </button>
      </div>

      <!-- 分页 A：桌面追番架与插件化预设组件管理 -->
      <section v-if="activeTab === 'home'" class="sheet-sec">
        <div class="pref-row">
          <div class="w-info">
            <span class="pref-label">随机特殊条目</span>
            <small class="w-desc">在在看列表首位混排「随心看」，点击随机进入一部在看作品</small>
          </div>
          <div class="seg-group">
            <button
              v-for="opt in randomPosOptions"
              :key="opt.id"
              type="button"
              class="seg-btn mini"
              :class="{ 'is-active': store.settings.randomEntryPos === opt.id }"
              @click="store.settings.randomEntryPos = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- 已启用桌面组件列表（排序 / 预设尺寸 / 移除） -->
        <div class="sub-label-row">
          <span class="sec-title">已装桌面组件 ({{ installedWidgetRows.length }})</span>
          <button
            type="button"
            class="text-reset-btn"
            title="恢复默认组件组合与尺寸"
            @click="store.resetDefaultWidgets()"
          >
            <RotateCcw :size="11" />
            <span>默认布局</span>
          </button>
        </div>

        <div v-if="installedWidgetRows.length === 0" class="catalog-empty">
          当前桌面未挂载组件，可从下方组件库添加
        </div>
        <div v-else class="installed-list">
          <div
            v-for="row in installedWidgetRows"
            :key="row.inst.id"
            class="installed-card"
          >
            <div class="inst-top">
              <div class="inst-meta">
                <span class="w-name">{{ row.meta.name }}</span>
                <span class="parser-badge">{{ row.meta.parserLabel }}</span>
              </div>
              <div class="inst-actions">
                <button
                  type="button"
                  class="mini-act-btn"
                  :disabled="row.index === 0"
                  title="上移"
                  @click="store.moveWidget(row.inst.id, -1)"
                >
                  <ChevronUp :size="13" />
                </button>
                <button
                  type="button"
                  class="mini-act-btn"
                  :disabled="row.index === installedWidgetRows.length - 1"
                  title="下移"
                  @click="store.moveWidget(row.inst.id, 1)"
                >
                  <ChevronDown :size="13" />
                </button>
                <button
                  type="button"
                  class="mini-act-btn is-danger"
                  title="从桌面移除"
                  @click="store.removeWidget(row.inst.id)"
                >
                  <Trash2 :size="13" />
                </button>
              </div>
            </div>

            <div class="inst-bottom">
              <span class="size-hint">尺寸预设</span>
              <div class="size-pills">
                <button
                  v-for="sz in row.meta.supportedSizes"
                  :key="sz"
                  type="button"
                  class="sz-pill"
                  :class="{ 'is-active': row.inst.size === sz }"
                  @click="store.setWidgetSize(row.inst.id, sz)"
                >
                  {{ WIDGET_SIZE_LABELS[sz] }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 添加新组件收敛至桌面外置编排模式 -->
        <button
          type="button"
          class="goto-desk-workshop-btn tsu-pressable"
          @click="openDesktopWorkshop"
        >
          <Plus :size="14" />
          <span>在桌面可视化编排 / 添加组件{{ availableWidgetCount > 0 ? `（${availableWidgetCount} 款可选）` : '' }}</span>
        </button>
      </section>

      <!-- 分页 B：仅条目页评分与区块策略 -->
      <section v-else-if="activeTab === 'subject'" class="sheet-sec">
        <div class="pref-row">
          <span class="pref-label">全站评分与排名</span>
          <div class="seg-group">
            <button
              v-for="m in scoreModes"
              :key="m.id"
              type="button"
              class="seg-btn"
              :class="{ 'is-active': store.settings.scoreMode === m.id }"
              @click="store.settings.scoreMode = m.id"
            >
              {{ m.label }}
            </button>
          </div>
        </div>

        <div class="pref-row">
          <div class="w-info">
            <span class="pref-label">无剧透静默模式</span>
            <small class="w-desc">临时隐藏全站评分、公共标签与吐槽短评</small>
          </div>
          <button
            type="button"
            class="switch-pill"
            :class="{ on: store.settings.zenMute }"
            @click="store.settings.zenMute = !store.settings.zenMute"
          />
        </div>

        <div class="sub-label-row">
          <span class="sec-title">各信息模块默认状态</span>
        </div>

        <div class="section-policy-list">
          <div
            v-for="sec in subjectSectionMeta"
            :key="sec.id"
            class="pref-row compact"
          >
            <span class="pref-label">{{ sec.label }}</span>
            <div class="seg-group">
              <button
                v-for="opt in sectionModes"
                :key="opt.id"
                type="button"
                class="seg-btn mini"
                :class="{ 'is-active': store.settings.subjectSections[sec.id] === opt.id }"
                @click="store.settings.subjectSections[sec.id] = opt.id"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- 分页 B2：个人空间与收藏片单设置 -->
      <section v-else-if="activeTab === 'user'" class="sheet-sec">
        <span class="sec-title">时光机概览展示模块</span>

        <div class="section-policy-list">
          <div
            v-for="sec in userOverviewSectionMeta"
            :key="sec.id"
            class="pref-row"
          >
            <div class="w-info">
              <span class="pref-label">{{ sec.label }}</span>
              <small class="w-desc">{{ sec.desc }}</small>
            </div>
            <button
              type="button"
              class="switch-pill"
              :class="{ on: store.settings.userOverviewSections[sec.id] }"
              @click="store.settings.userOverviewSections[sec.id] = !store.settings.userOverviewSections[sec.id]"
            />
          </div>
        </div>
      </section>

      <!-- 分页 C：通用主题、余韵联动与自定义 CSS -->
      <section v-else class="sheet-sec">
        <span class="sec-title">主题色盘</span>

        <div class="palette-grid">
          <button
            v-for="p in PALETTE_PRESETS"
            :key="p.id"
            type="button"
            class="palette-chip"
            :class="{ 'is-active': store.settings.paletteId === p.id }"
            :title="p.desc"
            @click="store.settings.paletteId = p.id"
          >
            <i class="swatch-dot" :style="{ backgroundColor: p.swatch }" />
            <span>{{ p.name }}</span>
          </button>

          <label
            class="palette-chip custom-picker"
            :class="{ 'is-active': store.settings.paletteId === 'custom' }"
            title="任意自定义颜色"
          >
            <i class="swatch-dot" :style="{ backgroundColor: store.settings.customHex }" />
            <span>自定义</span>
            <input
              type="color"
              :value="store.settings.customHex"
              @input="selectCustomColor"
            >
          </label>
        </div>

        <div class="harmony-block">
          <span class="sec-title">双界面色彩联动</span>
          <div class="seg-group full">
            <button
              v-for="h in harmonyOptions"
              :key="h.id"
              type="button"
              class="seg-btn"
              :class="{ 'is-active': store.settings.harmonyMode === h.id }"
              @click="store.settings.harmonyMode = h.id"
            >
              {{ h.label }}
            </button>
          </div>
          <p class="sec-hint">
            {{ harmonyOptions.find(x => x.id === store.settings.harmonyMode)?.tip }}
          </p>

          <div
            v-if="store.settings.harmonyMode === 'linger' && store.settings.lastLinger"
            class="linger-banner"
          >
            <span class="linger-text">余韵来自：《{{ store.settings.lastLinger.title }}》</span>
            <button type="button" class="mini-reset" @click="store.clearLingerAccent()">
              <RotateCcw :size="12" />
              <span>还原</span>
            </button>
          </div>
        </div>

        <div class="harmony-block">
          <span class="sec-title">通知提醒方式</span>
          <div class="seg-group full">
            <button
              v-for="opt in notifyModeOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ 'is-active': store.settings.notifyDisplayMode === opt.id }"
              @click="store.settings.notifyDisplayMode = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>
          <p class="sec-hint">
            {{ notifyModeOptions.find(x => x.id === store.settings.notifyDisplayMode)?.tip }}
          </p>
        </div>

        <div class="css-block">
          <span class="sec-title">自定义 CSS 锚点</span>
          <div class="anchor-box">
            #tsu-app · .tsu-home · .tsu-subject · .tsu-user · .tsu-watching · .tsu-widget · --tsu-bg · --tsu-primary
          </div>
          <div class="snippet-row">
            <button type="button" class="snip-btn" @click="applyCssSnippet('paper')">
              点阵纸感
            </button>
            <button type="button" class="snip-btn" @click="applyCssSnippet('glass')">
              半透卡片
            </button>
            <button type="button" class="snip-btn" @click="applyCssSnippet('clear')">
              清空
            </button>
          </div>
          <textarea
            v-model="store.settings.customCss"
            class="css-editor"
            placeholder="/* 可直接覆盖变量或注入背景壁纸 */"
          />
        </div>
      </section>

      <!-- 底部固定切回原版按钮 -->
      <section class="sheet-footer">
        <button
          type="button"
          class="native-escape-btn"
          @click="store.settingsOpen = false; store.setUseNativeUI(true)"
        >
          <ArrowLeftRight :size="14" />
          <span>切回 Bangumi 原版界面</span>
        </button>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.sheet-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(12, 14, 12, 0.24);
  backdrop-filter: blur(2px);
  z-index: 110;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.24s ease;
}

.sheet-backdrop.open {
  opacity: 1;
  pointer-events: auto;
}

.settings-sheet {
  position: fixed;
  top: 14px;
  right: 14px;
  bottom: 14px;
  width: min(416px, calc(100vw - 28px));
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-lg);
  z-index: 120;
  padding: 20px 22px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  transform: translateX(108%);
  transition: transform 0.32s var(--ease-out);
}

.settings-sheet.open {
  transform: translateX(0);
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sheet-brand {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.sheet-brand strong {
  font-size: 15.5px;
  font-weight: 720;
}

.sheet-brand span {
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.close-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--tsu-surface-subtle);
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
}

.close-btn:hover {
  background: var(--tsu-surface-hover);
  color: var(--tsu-text-1);
}

.scene-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 4px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface-subtle);
  gap: 4px;
}

.scene-tab {
  padding: 6px 8px;
  border-radius: calc(var(--radius-lg) - 4px);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tsu-text-2);
  text-align: center;
  transition: all 0.16s ease;
}

.scene-tab:hover {
  color: var(--tsu-text-1);
}

.scene-tab.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-primary-ink);
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.sheet-sec {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 13px;
  padding-top: 4px;
}

.sub-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--tsu-border);
}

.text-reset-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--tsu-text-3);
}

.text-reset-btn:hover {
  color: var(--tsu-primary-ink);
}

.sec-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sec-title {
  font-size: 12px;
  font-weight: 680;
  color: var(--tsu-text-3);
  letter-spacing: 0.03em;
}

/* 已装组件卡片列表 */
.installed-list,
.catalog-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.installed-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  transition: border-color 0.16s ease;
}

.installed-card:hover {
  border-color: var(--tsu-border);
}

.inst-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.inst-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: wrap;
}

.w-name {
  font-size: 13px;
  font-weight: 640;
  color: var(--tsu-text-1);
}

.parser-badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  color: var(--tsu-text-3);
  border: 1px solid var(--tsu-border);
}

.inst-actions {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.mini-act-btn {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
}

.mini-act-btn:hover:not(:disabled) {
  color: var(--tsu-text-1);
  border-color: var(--tsu-primary);
}

.mini-act-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.mini-act-btn.is-danger:hover {
  color: #d14343;
  border-color: rgba(209, 67, 67, 0.45);
}

.inst-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.size-hint {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.size-pills {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
}

.sz-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  font-size: 11px;
  font-weight: 600;
  color: var(--tsu-text-3);
}

.sz-pill:hover {
  color: var(--tsu-text-1);
}

.sz-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 700;
}

.goto-desk-workshop-btn {
  width: 100%;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  border: 1px dashed color-mix(in srgb, var(--tsu-primary) 42%, var(--tsu-border));
  background: color-mix(in srgb, var(--tsu-primary) 5%, var(--tsu-surface-subtle));
  color: var(--tsu-primary-ink);
  font-size: 12.5px;
  font-weight: 640;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.goto-desk-workshop-btn:hover {
  border-style: solid;
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

.catalog-empty {
  padding: 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  text-align: center;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.palette-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1.5px solid transparent;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  position: relative;
  transition: all 0.16s ease;
}

.palette-chip:hover {
  background: var(--tsu-surface-hover);
}

.palette-chip.is-active {
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 650;
}

.swatch-dot {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
}

.custom-picker input[type="color"] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
  width: 100%;
  height: 100%;
}

.harmony-block,
.css-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--tsu-border);
}

.seg-group {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  gap: 2px;
  flex-shrink: 0;
}

.seg-group.full {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}

.seg-btn {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 550;
  color: var(--tsu-text-2);
  text-align: center;
  transition: all 0.16s ease;
}

.seg-btn.mini {
  padding: 3px 8px;
  font-size: 11.5px;
}

.seg-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  font-weight: 650;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.sec-hint {
  font-size: 11.5px;
  color: var(--tsu-text-3);
  line-height: 1.45;
}

.linger-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 11px;
  border-radius: var(--radius-md);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 12px;
}

.linger-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-reset {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  font-size: 11px;
  flex-shrink: 0;
}

.pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.pref-row.compact {
  padding: 3px 0;
}

.pref-label {
  font-size: 13px;
  color: var(--tsu-text-1);
}

.w-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.w-desc {
  font-size: 11px;
  color: var(--tsu-text-3);
}

.switch-pill {
  width: 36px;
  height: 21px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--tsu-text-3) 34%, transparent);
  position: relative;
  flex-shrink: 0;
  transition: background-color 0.2s ease;
}

.switch-pill::after {
  content: '';
  position: absolute;
  top: 2.5px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.2s var(--ease-out);
}

.switch-pill.on {
  background: var(--tsu-primary);
}

.switch-pill.on::after {
  transform: translateX(14px);
}

.section-policy-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.anchor-box {
  font-family: var(--tsu-font-mono);
  font-size: 11px;
  color: var(--tsu-text-2);
  background: var(--tsu-surface-subtle);
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  line-height: 1.5;
}

.snippet-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.snip-btn {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface-subtle);
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.snip-btn:hover {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
}

.css-editor {
  width: 100%;
  min-height: 88px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  font-family: var(--tsu-font-mono);
  font-size: 11.5px;
  line-height: 1.5;
  resize: vertical;
}

.css-editor:focus {
  border-color: var(--tsu-primary);
}

.sheet-footer {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--tsu-border);
}

.native-escape-btn {
  width: 100%;
  padding: 9px 14px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 12.5px;
  font-weight: 580;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.native-escape-btn:hover {
  background: var(--tsu-surface-hover);
  color: var(--tsu-text-1);
}
</style>
