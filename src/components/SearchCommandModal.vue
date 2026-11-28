<script setup lang="ts">
/**
 * 全局即时搜索与探索命令面板 (`SearchCommandModal.vue`)
 * 搜索全闭环：
 * - 输入关键词即时预览匹配条目，方向键或点击直达条目页；
 * - 直接回车或点击底部入口，无感切入内置的完整搜索视图 (`/subject_search` / `/mono_search`)，绝不跳回老版页面。
 */
import { CornerDownLeft, Loader2, Search, UserRound, X } from 'lucide-vue-next'
import { nextTick, ref, watch } from 'vue'
import { searchBangumiSubjects, type SearchResultItem } from '~/services/bangumiApi'
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
const query = ref('')
const catFilter = ref('')
const loading = ref(false)
const results = ref<SearchResultItem[]>([])
const activeIndex = ref(-1) // -1 表示回车进入完整搜索结果页；按 ↓ 键选中具体即时结果
const inputEl = ref<HTMLInputElement | null>(null)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

const catOptions = [
  { id: '', label: '全部' },
  { id: '2', label: '动画' },
  { id: '1', label: '书籍' },
  { id: '4', label: '游戏' },
  { id: '3', label: '音乐' },
  { id: '6', label: '三次元' },
]

watch(
  () => store.searchOpen,
  async (open) => {
    if (open) {
      activeIndex.value = -1
      await nextTick()
      inputEl.value?.focus()
      inputEl.value?.select()
    }
  },
)

watch([query, catFilter], ([q, cat]) => {
  if (debounceTimer)
    clearTimeout(debounceTimer)
  activeIndex.value = -1
  const trimmed = q.trim()
  if (!trimmed) {
    results.value = []
    loading.value = false
    return
  }
  loading.value = true
  debounceTimer = setTimeout(async () => {
    try {
      if (store.isDevMock) {
        results.value = Object.values(store.subjectCache)
          .filter(s => s.titleCn.toLowerCase().includes(trimmed.toLowerCase()) || s.titleJp.toLowerCase().includes(trimmed.toLowerCase()))
          .map(s => ({
            id: s.id,
            title: s.titleCn,
            titleJp: s.titleJp,
            type: 2,
            typeLabel: s.typeTag || '动画',
            cover: s.cover,
            score: s.rating.score,
          }))
      }
      else {
        results.value = await searchBangumiSubjects(trimmed, cat)
      }
    }
    catch {
      results.value = []
    }
    finally {
      loading.value = false
    }
  }, 220)
})

function openItem(item: SearchResultItem) {
  store.searchOpen = false
  store.navigateTo(`/subject/${item.id}`)
}

function goFullSubjectSearch() {
  const q = query.value.trim()
  if (!q)
    return
  const cat = catFilter.value || 'all'
  store.searchOpen = false
  store.navigateTo(`/subject_search/${encodeURIComponent(q)}?cat=${cat}`)
}

function goFullMonoSearch() {
  const q = query.value.trim()
  if (!q)
    return
  store.searchOpen = false
  store.navigateTo(`/mono_search/${encodeURIComponent(q)}?cat=all`)
}

function onInputKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (results.value.length > 0) {
      activeIndex.value = activeIndex.value < results.value.length - 1 ? activeIndex.value + 1 : 0
    }
  }
  else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (results.value.length > 0) {
      activeIndex.value = activeIndex.value > 0 ? activeIndex.value - 1 : -1
    }
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    if (activeIndex.value >= 0 && results.value[activeIndex.value]) {
      openItem(results.value[activeIndex.value])
    }
    else {
      goFullSubjectSearch()
    }
  }
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="store.searchOpen"
      class="search-mask"
      @click.self="store.searchOpen = false"
    >
      <div class="search-dialog">
        <div class="search-bar">
          <Search :size="17" class="s-ico" />
          <input
            ref="inputEl"
            v-model="query"
            type="text"
            placeholder="搜索番组、书籍、游戏、角色或监督（回车查看全部结果）..."
            @keydown="onInputKeydown"
          >
          <Loader2 v-if="loading" :size="16" class="spin-ico" />
          <button v-else-if="query" type="button" class="clear-btn" @click="query = ''">
            <X :size="14" />
          </button>
        </div>

        <div class="cat-strip">
          <button
            v-for="c in catOptions"
            :key="c.id"
            type="button"
            class="cat-pill"
            :class="{ 'is-active': catFilter === c.id }"
            @click="catFilter = c.id"
          >
            {{ c.label }}
          </button>
        </div>

        <div v-if="results.length > 0" class="result-list tsu-scroll-thin">
          <button
            v-for="(it, idx) in results"
            :key="it.id"
            type="button"
            class="result-row"
            :class="{ 'is-selected': idx === activeIndex }"
            @mouseenter="activeIndex = idx"
            @click="openItem(it)"
          >
            <img v-if="it.cover" :src="it.cover" :alt="it.title" class="res-cover">
            <div v-else class="res-cover placeholder" />
            <div class="res-info">
              <div class="res-title">
                {{ it.title }}
              </div>
              <div class="res-sub">
                <span>{{ it.typeLabel }}</span>
                <span v-if="it.titleJp && it.titleJp !== it.title">· {{ it.titleJp }}</span>
              </div>
            </div>
            <span v-if="it.score && !store.settings.zenMute && store.settings.scoreMode === 'visible'" class="res-score tsu-tabular">
              ★ {{ it.score.toFixed(1) }}
            </span>
          </button>
        </div>

        <div v-else-if="query.trim() && !loading" class="empty-hint">
          回车查看「{{ query.trim() }}」的完整条目与人物搜索结果
        </div>

        <div v-if="query.trim()" class="dialog-foot">
          <button type="button" class="full-search-link" @click="goFullSubjectSearch">
            <CornerDownLeft :size="13" />
            <span>查看「{{ query.trim() }}」全部条目结果</span>
          </button>

          <button type="button" class="mono-search-link" @click="goFullMonoSearch">
            <UserRound :size="13" />
            <span>搜角色 / 人物</span>
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.search-mask {
  position: fixed;
  inset: 0;
  z-index: 140;
  background: rgba(12, 14, 12, 0.34);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 11vh 16px 24px;
}

.search-dialog {
  width: min(560px, 100%);
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  border: 1px solid var(--tsu-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--tsu-shadow-lg);
  overflow: hidden;
}

.search-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px 18px;
  border-bottom: 1px solid var(--tsu-border);
}

.s-ico {
  color: var(--tsu-text-3);
  flex-shrink: 0;
}

.search-bar input {
  flex: 1;
  font-size: 15px;
}

.spin-ico {
  color: var(--tsu-primary);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.clear-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--tsu-surface-subtle);
  display: grid;
  place-items: center;
  color: var(--tsu-text-2);
}

.cat-strip {
  display: flex;
  gap: 5px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--tsu-border);
}

.cat-pill {
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.cat-pill.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 650;
}

.result-list {
  max-height: 340px;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.result-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 7px 10px;
  border-radius: var(--radius-md);
  text-align: left;
}

.result-row.is-selected {
  background: var(--tsu-surface-subtle);
}

.res-cover {
  width: 36px;
  height: 50px;
  border-radius: 6px;
  object-fit: cover;
  background: var(--tsu-surface-subtle);
  flex-shrink: 0;
}

.res-info {
  flex: 1;
  min-width: 0;
}

.res-title {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.res-sub {
  font-size: 12px;
  color: var(--tsu-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 2px;
}

.res-score {
  font-size: 12px;
  font-weight: 650;
  color: var(--tsu-primary-ink);
  background: var(--tsu-primary-soft);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.empty-hint {
  padding: 28px 18px;
  text-align: center;
  font-size: 13px;
  color: var(--tsu-text-3);
}

.dialog-foot {
  padding: 10px 16px;
  border-top: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.full-search-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--tsu-primary-ink);
  font-weight: 650;
}

.full-search-link:hover {
  text-decoration: underline;
}

.mono-search-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-size: 12px;
  color: var(--tsu-text-2);
  font-weight: 600;
}

.mono-search-link:hover {
  color: var(--tsu-primary-ink);
  border-color: var(--tsu-primary);
}

.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.18s ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
</style>
