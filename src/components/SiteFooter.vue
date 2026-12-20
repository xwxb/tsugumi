<script setup lang="ts">
/**
 * 全局站点页脚 (`SiteFooter.vue`)
 *
 * 设计目标：
 * 1. 完整覆盖 Bangumi 原站 `#footer` 的全部四栏特殊入口（关于我们 / 获取帮助 / 特别推荐 / 更多），
 *    让用户在任意 Tsugumi 页面都能一键直达站务、BBCode、年鉴、维基人、MAGI、Dollars、目录等页面，
 *    无需先切回原版 UI 再跳转；
 * 2. 以克制的无框线编辑排版融入浅色/深色主题与动态若叶色变量，并对 2010–2025 往年年鉴做折叠收纳，
 *    避免原站一长串年份数字造成的视觉杂乱。
 */
import { ArrowUp, ChevronDown, ExternalLink, SlidersHorizontal } from 'lucide-vue-next'
import { ref } from 'vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const showOlderAwards = ref(false)

interface FooterLink {
  label: string
  href: string
}

const aboutLinks: FooterLink[] = [
  { label: '关于我们', href: '/about' },
  { label: '社区指导原则', href: '/about/guideline' },
  { label: '版权声明', href: '/about/copyright' },
  { label: '链接我们', href: '/about/link2us' },
]

const helpLinks: FooterLink[] = [
  { label: 'BBCode 指南', href: '/help/bbcode' },
  { label: '站务论坛', href: '/group/forum' },
  { label: '番组开发', href: '/group/dev' },
  { label: 'BUG 追踪', href: '/group/issues' },
  { label: '天窗站务', href: '/group/doujin' },
]

const specialLinks: FooterLink[] = [
  { label: '番組 WIKI 計画', href: '/group/wiki' },
  { label: 'onAir 客户端', href: '/onair' },
  { label: 'etokei 绘时计', href: '/tokei' },
]

const moreLinks: FooterLink[] = [
  { label: '开发者平台', href: '/dev' },
  { label: '目录', href: '/index' },
  { label: '维基人', href: '/wiki' },
  { label: 'MAGI 问答', href: '/magi' },
  { label: '周边', href: '/goodies' },
  { label: 'Dollars', href: '/dollars' },
  { label: '每日放送', href: '/calendar' },
]

const recentAwardYears = [2024, 2023, 2022, 2021, 2020]
const olderAwardYears = [2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011, 2010]

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <footer
    class="tsu-footer"
    :class="{ 'is-compact': store.currentView === 'rakuen' }"
    aria-label="站点导航与页脚"
  >
    <div class="footer-grid">
      <!-- 品牌与快捷工具列 -->
      <div class="footer-brand-col">
        <a href="/" class="footer-brand-mark">
          <span class="brand-dot" aria-hidden="true" />
          <strong class="brand-name">Bangumi</strong>
          <span class="brand-sub">番组计划</span>
          <span class="brand-tag">Tsugumi</span>
        </a>
        <p class="footer-tagline">
          专注于动漫、书籍、音乐、游戏与三次元的 ACG 社区，记录、评分与分享你的每一部作品足迹。
        </p>

        <div class="footer-util-row">
          <button
            type="button"
            class="footer-util-btn tsu-pressable"
            title="打开 Tsugumi 外观与布局设置"
            @click="store.settingsOpen = true"
          >
            <SlidersHorizontal :size="12" />
            <span>外观设置</span>
          </button>
          <button
            type="button"
            class="footer-util-btn tsu-pressable"
            title="切回当前页面的 Bangumi 原版界面"
            @click="store.setUseNativeUI(true)"
          >
            <ExternalLink :size="12" />
            <span>原版界面</span>
          </button>
          <button
            type="button"
            class="footer-util-btn icon-only tsu-pressable"
            title="返回页面顶部"
            aria-label="返回页面顶部"
            @click="scrollToTop"
          >
            <ArrowUp :size="12" />
          </button>
        </div>
      </div>

      <!-- 关于我们 -->
      <nav class="footer-col" aria-label="关于我们">
        <h3 class="footer-col-title">
          关于我们
        </h3>
        <ul class="footer-link-list">
          <li v-for="lk in aboutLinks" :key="lk.href">
            <a :href="lk.href" class="footer-link">{{ lk.label }}</a>
          </li>
        </ul>
      </nav>

      <!-- 获取帮助 -->
      <nav class="footer-col" aria-label="获取帮助">
        <h3 class="footer-col-title">
          获取帮助
        </h3>
        <ul class="footer-link-list">
          <li v-for="lk in helpLinks" :key="lk.href">
            <a :href="lk.href" class="footer-link">{{ lk.label }}</a>
          </li>
        </ul>
      </nav>

      <!-- 特别推荐（含年鉴与 TBA） -->
      <nav class="footer-col" aria-label="特别推荐">
        <h3 class="footer-col-title">
          特别推荐
        </h3>
        <ul class="footer-link-list">
          <li class="footer-award-row">
            <a href="/award/2025" class="footer-link is-accent">年鉴 2025</a>
            <div class="award-years">
              <a
                v-for="y in recentAwardYears"
                :key="y"
                :href="`/award/${y}`"
                class="award-chip tsu-tabular"
                :title="`Bangumi ${y} 年鉴`"
              >{{ String(y).slice(2) }}</a>
              <button
                type="button"
                class="award-more-btn"
                :class="{ 'is-open': showOlderAwards }"
                :title="showOlderAwards ? '收起更早年鉴' : '展开 2010–2019 年鉴'"
                @click="showOlderAwards = !showOlderAwards"
              >
                <span>{{ showOlderAwards ? '收起' : '19–10' }}</span>
                <ChevronDown :size="11" />
              </button>
            </div>
            <div v-if="showOlderAwards" class="award-years is-older">
              <a
                v-for="y in olderAwardYears"
                :key="y"
                :href="`/award/${y}`"
                class="award-chip tsu-tabular"
                :title="`Bangumi ${y} 年鉴`"
              >{{ String(y).slice(2) }}</a>
            </div>
          </li>

          <li class="footer-tba-row">
            <a href="/award/2025/winner" class="footer-link">TBA 2025</a>
            <a href="/award/2024/winner" class="award-chip tsu-tabular" title="TBA 2024">24</a>
          </li>

          <li v-for="lk in specialLinks" :key="lk.href">
            <a :href="lk.href" class="footer-link">{{ lk.label }}</a>
          </li>
        </ul>
      </nav>

      <!-- 更多 -->
      <nav class="footer-col" aria-label="更多">
        <h3 class="footer-col-title">
          更多
        </h3>
        <ul class="footer-link-list">
          <li v-for="lk in moreLinks" :key="lk.href">
            <a :href="lk.href" class="footer-link">{{ lk.label }}</a>
          </li>
        </ul>
      </nav>
    </div>

    <!-- 底部版权与账号快捷栏 -->
    <div class="footer-bottom">
      <p class="footer-copy tsu-tabular">
        © 2008–2026 Bangumi (a.k.a. Chobits), some rights reserved
      </p>

      <div class="footer-bottom-links">
        <template v-if="store.activeUser.isLoggedIn">
          <a href="/notify/all" class="footer-meta-link">电波提醒</a>
          <span class="meta-dot" aria-hidden="true">·</span>
          <a href="/pm" class="footer-meta-link">短信</a>
          <span class="meta-dot" aria-hidden="true">·</span>
          <a href="/settings" class="footer-meta-link">账号设置</a>
          <span class="meta-dot" aria-hidden="true">·</span>
        </template>
        <span class="footer-signature">Tsugumi Modern UI</span>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.tsu-footer {
  margin-top: 64px;
  padding: 36px 4px 12px;
  border-top: 1px solid var(--tsu-border);
  color: var(--tsu-text-2);
}

.tsu-footer.is-compact {
  margin-top: 28px;
  padding-top: 24px;
}

.footer-grid {
  display: grid;
  grid-template-columns: minmax(220px, 1.45fr) repeat(4, minmax(116px, 1fr));
  gap: 28px 32px;
  align-items: start;
}

/* 左侧品牌区 */
.footer-brand-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 12px;
}

.footer-brand-mark {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  width: fit-content;
  color: var(--tsu-text-1);
}

.brand-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tsu-primary);
  box-shadow: 0 0 0 3px var(--tsu-primary-soft);
  align-self: center;
  flex-shrink: 0;
}

.brand-name {
  font-size: 16px;
  font-weight: 780;
  letter-spacing: -0.02em;
  color: var(--tsu-text-1);
}

.brand-sub {
  font-size: 12.5px;
  font-weight: 560;
  color: var(--tsu-text-3);
}

.brand-tag {
  margin-left: 2px;
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-size: 10.5px;
  font-weight: 680;
  letter-spacing: 0.01em;
  align-self: center;
}

.footer-tagline {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--tsu-text-3);
  max-width: 280px;
}

.footer-util-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 2px;
}

.footer-util-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-2);
  font-size: 11.5px;
  font-weight: 580;
  cursor: pointer;
}

.footer-util-btn.icon-only {
  width: 28px;
  padding: 0;
}

.footer-util-btn:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
  background: var(--tsu-primary-soft);
}

/* 导航列 */
.footer-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.footer-col-title {
  margin: 0;
  font-size: 12px;
  font-weight: 720;
  letter-spacing: 0.03em;
  color: var(--tsu-text-1);
}

.footer-link-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.footer-link {
  display: inline-flex;
  align-items: center;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--tsu-text-2);
  transition: color 0.15s ease;
}

.footer-link:hover {
  color: var(--tsu-primary-ink);
}

.footer-link.is-accent {
  font-weight: 660;
  color: var(--tsu-text-1);
}

.footer-link.is-accent:hover {
  color: var(--tsu-primary-ink);
}

/* 年鉴与 TBA 紧凑年份条 */
.footer-award-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.footer-tba-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.award-years {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.award-years.is-older {
  padding-top: 2px;
}

.award-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 19px;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--tsu-surface-subtle);
  border: 1px solid transparent;
  font-size: 11px;
  font-weight: 560;
  color: var(--tsu-text-3);
  transition: color 0.14s ease, background 0.14s ease, border-color 0.14s ease;
}

.award-chip:hover {
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
  border-color: color-mix(in srgb, var(--tsu-primary) 30%, transparent);
}

.award-more-btn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 19px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 10.5px;
  color: var(--tsu-text-3);
  cursor: pointer;
  transition: color 0.14s ease, background 0.14s ease;
}

.award-more-btn:hover {
  color: var(--tsu-text-1);
  background: var(--tsu-surface-subtle);
}

.award-more-btn svg {
  transition: transform 0.18s ease;
}

.award-more-btn.is-open svg {
  transform: rotate(180deg);
}

/* 底部版权栏 */
.footer-bottom {
  margin-top: 28px;
  padding-top: 16px;
  border-top: 1px solid color-mix(in srgb, var(--tsu-border) 65%, transparent);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
  font-size: 12px;
  color: var(--tsu-text-3);
}

.footer-copy {
  margin: 0;
}

.footer-bottom-links {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.footer-meta-link {
  color: var(--tsu-text-3);
  transition: color 0.15s ease;
}

.footer-meta-link:hover {
  color: var(--tsu-primary-ink);
}

.meta-dot {
  opacity: 0.45;
}

.footer-signature {
  color: var(--tsu-text-3);
  opacity: 0.78;
  font-weight: 560;
}

/* 响应式适配 */
@media (max-width: 960px) {
  .tsu-footer {
    margin-top: 44px;
    padding-top: 28px;
  }

  .footer-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px 20px;
  }

  .footer-brand-col {
    grid-column: 1 / -1;
    padding-right: 0;
    padding-bottom: 6px;
  }
}

@media (max-width: 520px) {
  .footer-bottom {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
