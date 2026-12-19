<script setup lang="ts">
import {
  Bold,
  Code,
  Columns2,
  ExternalLink,
  EyeOff,
  Image,
  Italic,
  Link2,
  Loader2,
  Quote,
  Save,
  Smile,
  Strikethrough,
  Underline,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { fetchBangumiEditForm, submitBangumiEditForm } from '~/services/bangumiApi'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import type { BangumiEditFormData } from '~/types/bangumi'
import { renderBbcodePreview, SMILE_TABS, smileAssetUrl } from '~/utils/bbcode'

const store = useTsugumiStore()

const loading = ref(false)
const saving = ref(false)
const errorMsg = ref('')
const formData = ref<BangumiEditFormData | null>(null)

const titleDraft = ref('')
const contentDraft = ref('')
const tagsDraft = ref('')
const publicDraft = ref('1')

const splitPreview = ref(true)
const stickerOpen = ref(false)
const activeSmileTab = ref('tv')
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const currentSmileTab = computed(() =>
  SMILE_TABS.find(t => t.id === activeSmileTab.value) || SMILE_TABS[0],
)
const previewHtml = computed(() => renderBbcodePreview(contentDraft.value))

const canSubmit = computed(() => {
  if (loading.value || saving.value || !formData.value)
    return false
  if (formData.value.hasTitle && !titleDraft.value.trim())
    return false
  return Boolean(contentDraft.value.trim())
})

watch(
  () => [store.editModal.open, store.editModal.editUrl] as const,
  async ([isOpen, editUrl]) => {
    if (!isOpen || !editUrl) {
      stickerOpen.value = false
      return
    }
    loading.value = true
    errorMsg.value = ''
    formData.value = null
    stickerOpen.value = false
    try {
      const form = await fetchBangumiEditForm(editUrl)
      formData.value = form
      titleDraft.value = form.title
      contentDraft.value = form.content
      tagsDraft.value = form.tags
      publicDraft.value = form.publicValue
      nextTick(() => {
        textareaRef.value?.focus()
      })
    }
    catch (err: any) {
      errorMsg.value = err?.message || '无法加载编辑内容'
    }
    finally {
      loading.value = false
    }
  },
)

function insertBbcode(openTag: string, closeTag: string) {
  const el = textareaRef.value
  const current = contentDraft.value
  if (!el) {
    contentDraft.value = `${current}${openTag}${closeTag}`
    return
  }
  const start = el.selectionStart ?? current.length
  const end = el.selectionEnd ?? current.length
  const selected = current.slice(start, end)
  const inserted = `${openTag}${selected}${closeTag}`
  contentDraft.value = current.slice(0, start) + inserted + current.slice(end)
  nextTick(() => {
    el.focus()
    const pos = selected ? start + inserted.length : start + openTag.length
    el.setSelectionRange(pos, pos)
  })
}

function insertSmile(code: string) {
  insertBbcode(`${code} `, '')
  stickerOpen.value = false
}

function onEditorKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    handleSave()
  }
}

async function handleSave() {
  if (!canSubmit.value || !formData.value)
    return
  saving.value = true
  errorMsg.value = ''
  try {
    await submitBangumiEditForm(formData.value, {
      title: titleDraft.value,
      content: contentDraft.value,
      tags: tagsDraft.value,
      publicValue: publicDraft.value,
    })
    const { scope, pageUrl } = store.editModal
    store.closeEditModal()
    store.pushToast('已保存修改', 'success')
    await store.refreshAfterEdit(scope, pageUrl)
  }
  catch (err: any) {
    errorMsg.value = err?.message || '保存失败，请重试'
    store.pushToast(errorMsg.value, 'error')
  }
  finally {
    saving.value = false
  }
}

function onPreviewClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  const mask = target?.closest('.tsu-text-mask') as HTMLElement | null
  if (mask) {
    mask.classList.toggle('is-revealed')
  }
}
</script>

<template>
  <Transition name="tsu-modal-fade">
    <div
      v-if="store.editModal.open"
      class="tsu-edit-backdrop"
      @click.self="store.closeEditModal()"
    >
      <div class="tsu-edit-dialog" role="dialog" aria-modal="true" :aria-label="store.editModal.label || '编辑'">
        <header class="ed-head">
          <div class="ed-title-wrap">
            <h3>{{ store.editModal.label || '编辑' }}</h3>
            <a
              :href="store.editModal.editUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="ed-native-link"
              title="在原版编辑页打开"
            >
              <ExternalLink :size="13" />
            </a>
          </div>
          <button
            type="button"
            class="ed-close-btn"
            title="关闭"
            @click="store.closeEditModal()"
          >
            <X :size="16" />
          </button>
        </header>

        <div v-if="loading" class="ed-state-box">
          <Loader2 :size="20" class="spin" />
          <span>加载中...</span>
        </div>

        <div v-else-if="errorMsg && !formData" class="ed-state-box is-error">
          <p>{{ errorMsg }}</p>
          <a
            :href="store.editModal.editUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="ed-fallback-btn"
          >
            <ExternalLink :size="13" />
            <span>前往原版编辑页</span>
          </a>
        </div>

        <div v-else-if="formData" class="ed-body">
          <div v-if="formData.hasTitle" class="ed-field">
            <input
              v-model="titleDraft"
              type="text"
              class="ed-input ed-title-input"
              placeholder="标题"
              @keydown="onEditorKeydown"
            >
          </div>

          <div v-if="formData.hasTags || formData.hasPublic" class="ed-meta-row">
            <input
              v-if="formData.hasTags"
              v-model="tagsDraft"
              type="text"
              class="ed-input ed-tags-input"
              placeholder="标签（空格分隔）"
              @keydown="onEditorKeydown"
            >
            <div v-if="formData.hasPublic && formData.publicOptions.length > 0" class="ed-public-seg">
              <button
                v-for="opt in formData.publicOptions"
                :key="opt.value"
                type="button"
                class="ed-seg-btn"
                :class="{ 'is-active': publicDraft === opt.value }"
                @click="publicDraft = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div class="ed-split" :class="{ 'is-split': splitPreview }">
            <textarea
              ref="textareaRef"
              v-model="contentDraft"
              class="ed-textarea tsu-scroll-thin"
              placeholder="正文内容..."
              @keydown="onEditorKeydown"
            />
            <div
              v-if="splitPreview"
              class="ed-preview tsu-scroll-thin"
              @click="onPreviewClick"
            >
              <div v-if="previewHtml" class="ed-preview-html" v-html="previewHtml" />
              <span v-else class="ed-preview-empty">预览</span>
            </div>
          </div>

          <p v-if="errorMsg" class="ed-inline-error">
            {{ errorMsg }}
          </p>

          <footer class="ed-foot">
            <div class="ed-toolbar">
              <button type="button" class="ed-tb-btn" title="加粗 [b]" @click="insertBbcode('[b]', '[/b]')">
                <Bold :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="斜体 [i]" @click="insertBbcode('[i]', '[/i]')">
                <Italic :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="下划线 [u]" @click="insertBbcode('[u]', '[/u]')">
                <Underline :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="删除线 [s]" @click="insertBbcode('[s]', '[/s]')">
                <Strikethrough :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="防剧透黑幕 [mask]" @click="insertBbcode('[mask]', '[/mask]')">
                <EyeOff :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="引用 [quote]" @click="insertBbcode('[quote]', '[/quote]')">
                <Quote :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="代码 [code]" @click="insertBbcode('[code]', '[/code]')">
                <Code :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="链接 [url]" @click="insertBbcode('[url=]', '[/url]')">
                <Link2 :size="14" />
              </button>
              <button type="button" class="ed-tb-btn" title="图片 [img]" @click="insertBbcode('[img]', '[/img]')">
                <Image :size="14" />
              </button>

              <span class="ed-tb-sep" />

              <div class="ed-smile-wrap">
                <button
                  type="button"
                  class="ed-tb-btn"
                  :class="{ 'is-active': stickerOpen }"
                  title="表情"
                  @click="stickerOpen = !stickerOpen"
                >
                  <Smile :size="14" />
                </button>
                <div v-if="stickerOpen" class="ed-smile-tray">
                  <div class="ed-smile-tabs">
                    <button
                      v-for="tab in SMILE_TABS"
                      :key="tab.id"
                      type="button"
                      class="ed-smile-tab"
                      :class="{ 'is-active': activeSmileTab === tab.id }"
                      @click="activeSmileTab = tab.id"
                    >
                      {{ tab.label }}
                    </button>
                  </div>
                  <div class="ed-smile-grid tsu-scroll-thin">
                    <button
                      v-for="sm in currentSmileTab.items"
                      :key="sm.code"
                      type="button"
                      class="ed-smile-cell"
                      :title="sm.code"
                      @click="insertSmile(sm.code)"
                    >
                      <img :src="smileAssetUrl(sm.path)" :alt="sm.code" loading="lazy">
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="ed-actions">
              <button
                type="button"
                class="ed-tb-btn"
                :class="{ 'is-active': splitPreview }"
                :title="splitPreview ? '隐藏实时预览' : '显示实时预览'"
                @click="splitPreview = !splitPreview"
              >
                <Columns2 :size="14" />
              </button>
              <button
                type="button"
                class="ed-cancel-btn"
                :disabled="saving"
                @click="store.closeEditModal()"
              >
                取消
              </button>
              <button
                type="button"
                class="ed-save-btn tsu-pressable"
                :disabled="!canSubmit"
                title="保存修改 (Ctrl+Enter)"
                @click="handleSave"
              >
                <Loader2 v-if="saving" :size="13" class="spin" />
                <Save v-else :size="13" />
                <span>保存</span>
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.tsu-edit-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(15, 18, 22, 0.52);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.tsu-edit-dialog {
  width: min(880px, 100%);
  max-height: min(86vh, 760px);
  border-radius: var(--radius-xl);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.ed-head {
  padding: 13px 16px;
  border-bottom: 1px solid var(--tsu-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ed-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ed-title-wrap h3 {
  font-size: 14.5px;
  font-weight: 720;
  color: var(--tsu-text-1);
}

.ed-native-link,
.ed-close-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--tsu-text-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.ed-native-link:hover,
.ed-close-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.ed-state-box {
  padding: 44px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--tsu-text-3);
  font-size: 13px;
}

.ed-state-box.is-error p {
  color: var(--tsu-danger, #e14b4b);
}

.ed-fallback-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--tsu-border);
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
  font-size: 12.5px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.ed-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  flex: 1;
}

.ed-input {
  width: 100%;
  height: 36px;
  padding: 0 11px;
  border-radius: var(--radius-md);
  background: var(--tsu-bg);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-1);
  font-size: 13.5px;
}

.ed-input:focus {
  border-color: var(--tsu-primary);
}

.ed-title-input {
  font-weight: 660;
}

.ed-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ed-tags-input {
  flex: 1;
  min-width: 180px;
  height: 32px;
  font-size: 12.5px;
}

.ed-public-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  gap: 2px;
}

.ed-seg-btn {
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  color: var(--tsu-text-2);
}

.ed-seg-btn.is-active {
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
  font-weight: 650;
  box-shadow: var(--tsu-shadow-sm);
}

.ed-split {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
  min-height: 260px;
  max-height: 460px;
  flex: 1;
}

.ed-split.is-split {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

@media (max-width: 680px) {
  .ed-split.is-split {
    grid-template-columns: 1fr;
  }
}

.ed-textarea {
  width: 100%;
  min-height: 260px;
  height: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-bg);
  border: 1px solid var(--tsu-border);
  color: var(--tsu-text-1);
  font-size: 13.5px;
  line-height: 1.65;
  resize: none;
}

.ed-textarea:focus {
  border-color: var(--tsu-primary);
}

.ed-preview {
  min-height: 260px;
  height: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--tsu-surface-subtle);
  border: 1px solid var(--tsu-border);
  overflow-y: auto;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--tsu-text-1);
  word-break: break-word;
}

.ed-preview-empty {
  color: var(--tsu-text-3);
  font-size: 12.5px;
}

.ed-preview-html :deep(.quote),
.ed-preview-html :deep(blockquote) {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--tsu-primary);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--tsu-surface);
  color: var(--tsu-text-2);
  font-size: 12.5px;
}

.ed-preview-html :deep(.pv-code) {
  margin: 8px 0;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  overflow-x: auto;
}

.ed-preview-html :deep(.tsu-text-mask) {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--tsu-text-1);
  color: transparent;
  cursor: pointer;
}

.ed-preview-html :deep(.tsu-text-mask:hover),
.ed-preview-html :deep(.tsu-text-mask.is-revealed) {
  background: var(--tsu-surface);
  color: var(--tsu-text-1);
}

.ed-preview-html :deep(.smile) {
  display: inline-block;
  vertical-align: text-bottom;
  max-height: 24px;
  margin: 0 2px;
}

.ed-preview-html :deep(.pv-img) {
  display: inline-block;
  max-width: 100%;
  max-height: 240px;
  border-radius: var(--radius-sm);
  margin: 4px 0;
}

.ed-preview-html :deep(a) {
  color: var(--tsu-primary-ink);
  text-decoration: underline;
}

.ed-preview-html :deep(hr) {
  border: none;
  border-top: 1px solid var(--tsu-border);
  margin: 10px 0;
}

.ed-inline-error {
  font-size: 12px;
  color: var(--tsu-danger, #e14b4b);
}

.ed-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.ed-toolbar {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
}

.ed-tb-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--tsu-text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.ed-tb-btn:hover,
.ed-tb-btn.is-active {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-primary-ink);
}

.ed-tb-sep {
  width: 1px;
  height: 16px;
  background: var(--tsu-border);
  margin: 0 4px;
}

.ed-smile-wrap {
  position: relative;
}

.ed-smile-tray {
  position: absolute;
  bottom: 34px;
  left: 0;
  z-index: 30;
  width: 268px;
  padding: 8px;
  border-radius: var(--radius-lg);
  background: var(--tsu-surface);
  border: 1px solid var(--tsu-border);
  box-shadow: var(--tsu-shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ed-smile-tabs {
  display: flex;
  gap: 4px;
}

.ed-smile-tab {
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  font-size: 11.5px;
  color: var(--tsu-text-2);
}

.ed-smile-tab.is-active {
  background: var(--tsu-primary-soft);
  color: var(--tsu-primary-ink);
  font-weight: 650;
}

.ed-smile-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3px;
  max-height: 170px;
  overflow-y: auto;
}

.ed-smile-cell {
  height: 30px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ed-smile-cell:hover {
  background: var(--tsu-surface-subtle);
}

.ed-smile-cell img {
  max-width: 22px;
  max-height: 22px;
}

.ed-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.ed-cancel-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  font-size: 12.5px;
  color: var(--tsu-text-2);
}

.ed-cancel-btn:hover {
  background: var(--tsu-surface-subtle);
  color: var(--tsu-text-1);
}

.ed-save-btn {
  height: 30px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: var(--tsu-primary);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 680;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.ed-save-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spin {
  animation: tsu-ed-spin 0.85s linear infinite;
}

@keyframes tsu-ed-spin {
  to {
    transform: rotate(360deg);
  }
}

.tsu-modal-fade-enter-active,
.tsu-modal-fade-leave-active {
  transition: opacity 0.16s ease;
}

.tsu-modal-fade-enter-from,
.tsu-modal-fade-leave-to {
  opacity: 0;
}
</style>
