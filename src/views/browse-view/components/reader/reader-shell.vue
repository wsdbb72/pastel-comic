<template>
  <div
    ref="shellRef"
    class="reader-shell"
    :class="[`tone-${readerUi.background}`, `mode-${currentMode}`, { 'chrome-visible': readerUi.chromeVisible, 'is-zoomed': readerUi.zoom > 1, 'is-dark-theme': isDarkTheme }]"
    :style="shellStyle"
  >
    <div class="reader-shell-backdrop" aria-hidden="true" />

    <div class="reader-shell-content">
      <slot />
    </div>

    <reader-top-bar :manga-name="mangaName" />
    <reader-bottom-bar @toggle-fullscreen="toggleFullscreen" />
    <reader-chapter-drawer />
    <reader-settings-drawer />

    <transition name="reader-finish">
      <div v-if="showFinishCard" class="reader-finish-card" role="status">
        <div class="rfc-icon">
          <pastel-icon name="sparkles" :size="20" />
        </div>
        <div class="rfc-text">
          <strong>{{ $t('reader.chapterFinished') }}</strong>
          <span v-if="nextChapter">
            {{ $t('reader.nextChapter') }} · {{ nextChapter.chapterName }}
          </span>
          <span v-else>{{ $t('reader.lastChapter') }}</span>
        </div>
        <div class="rfc-actions">
          <button
            type="button"
            class="rfc-btn rfc-btn-primary"
            :disabled="!nextChapter"
            @click="goNextChapter"
          >
            <span>{{ $t('reader.nextChapter') }}</span>
            <pastel-icon name="arrow-right" :size="15" />
          </button>
          <button type="button" class="rfc-btn" @click="actions.goDetail()">
            {{ $t('reader.backToDetail') }}
          </button>
        </div>
        <button
          type="button"
          class="rfc-close"
          :aria-label="$t('reader.close')"
          :title="$t('reader.close')"
          @click="readerUi.dismissFinish()"
        >
          <pastel-icon name="x" :size="15" />
        </button>
      </div>
    </transition>
  </div>
</template>

<script lang="ts">
let activeReaderShellCount = 0
</script>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useReaderUiStore } from '@/store/reader'
import useBrowseStore from '@/store/browse'
import { readerImagePreferenceOverride, readerImageQualityOverride, refreshReaderViewport } from '@/utils/reader-image-quality'
import { BACK_PRIORITIES, registerBackHandler } from '@/utils/native-bridge'
import { useReaderChapterActions } from '../../composables/use-reader-chapter'
import { isReaderNavigationReversed } from '../../utils/reader-stream'
import ReaderTopBar from './reader-top-bar.vue'
import ReaderBottomBar from './reader-bottom-bar.vue'
import ReaderChapterDrawer from './reader-chapter-drawer.vue'
import ReaderSettingsDrawer from './reader-settings-drawer.vue'
import { userConfig } from '@/store'
import { preferencesStore } from '@/store/preferences'

const props = withDefaults(defineProps<{ mangaName?: string }>(), { mangaName: '' })
const shellRef = ref<HTMLElement | null>(null)
const route = useRoute()
const readerUi = useReaderUiStore()
const browseStore = useBrowseStore()
const actions = useReaderChapterActions()

const currentMode = computed(() => String(route.query.readerMode || 'flow'))
const isFlow = computed(() => currentMode.value === 'flow')
const nextChapter = computed(() => {
  const list = browseStore.chapterList
  const index = browseStore.currentChapterIndex
  if (index < 0 || index >= list.length - 1) return null
  return list[index + 1]
})
const isDarkTheme = computed(() => preferencesStore.shellTheme === 'D'
  ? preferencesStore.themeDColor === 'dark'
  : preferencesStore.colorTheme === 'dark')
const showFinishCard = computed(() => readerUi.finished && !readerUi.finishDismissed)

const shellStyle = computed(() => ({
  '--reader-zoom': String(readerUi.zoom),
  '--reader-pan-x': `${readerUi.panX}px`,
  '--reader-pan-y': `${readerUi.panY}px`,
}))

function goNextChapter() {
  if (!nextChapter.value) return
  readerUi.dismissFinish()
  actions.switchChapter(nextChapter.value.chapterId)
}

function toggleFullscreen() {
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null
    webkitExitFullscreen?: () => Promise<void>
  }
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>
  }
  try {
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      const exit = document.exitFullscreen?.() || doc.webkitExitFullscreen?.()
      void exit?.catch?.(() => {})
    } else {
      const enter = root.requestFullscreen?.() || root.webkitRequestFullscreen?.()
      void enter?.catch?.(() => {})
    }
  } catch {
    // 浏览器拒绝全屏时保持当前布局。
  }
}

function syncFullscreen() {
  const doc = document as Document & { webkitFullscreenElement?: Element | null }
  readerUi.fullscreen = Boolean(document.fullscreenElement || doc.webkitFullscreenElement)
}

function onWheel(event: WheelEvent) {
  if (!(event.ctrlKey || event.metaKey)) return
  if (isFlow.value) return
  event.preventDefault()
  const current = readerUi.zoom || 1
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12
  const next = Math.min(4, Math.max(1, Math.round(current * factor * 100) / 100))
  if (next <= 1) {
    readerUi.resetZoom()
  } else {
    readerUi.setZoom(next, readerUi.panX, readerUi.panY)
  }
}

function isEditableTarget(target: EventTarget | null, key = '') {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || Boolean(target.closest('input, textarea, select, [role="slider"]'))) {
    return true
  }
  if (Boolean(target.closest('button')) && (key === ' ' || key === 'Enter')) {
    return true
  }
  return false
}

function scrollFlow(direction: 1 | -1, amount?: number) {
  const distance = amount ?? Math.max(240, window.innerHeight * 0.82)
  window.scrollBy({ top: distance * direction, behavior: 'smooth' })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey) return
  if (event.ctrlKey || event.metaKey) return
  if (isEditableTarget(event.target, event.key)) {
    if (event.key === 'Escape') (event.target as HTMLElement).blur()
    return
  }

  const key = event.key
  const reversed = isReaderNavigationReversed(readerUi.effectiveDirection, Boolean(userConfig.pageTurningReverse))

  const runPage = (command: 'next' | 'prev' | 'first' | 'last') => {
    event.preventDefault()
    readerUi.runCommand(command)
  }

  if (key === 'Escape') {
    event.preventDefault()
    if (readerUi.chapterDrawerOpen || readerUi.settingsOpen) {
      readerUi.closePanels()
    } else if (readerUi.chromeVisible) {
      readerUi.hideChrome()
    } else {
      actions.goDetail()
    }
    return
  }

  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      if (key === 'ArrowLeft' || key.toLowerCase() === 'a') {
        event.preventDefault()
        runPage(reversed ? 'next' : 'prev')
      }
      return
    case 'ArrowRight':
    case 'd':
    case 'D':
      if (key === 'ArrowRight' || key.toLowerCase() === 'd') {
        event.preventDefault()
        runPage(reversed ? 'prev' : 'next')
      }
      return
    case 'ArrowUp':
      event.preventDefault()
      if (isFlow.value && readerUi.zoom <= 1) scrollFlow(-1)
      else runPage(reversed ? 'next' : 'prev')
      return
    case 'ArrowDown':
      event.preventDefault()
      if (isFlow.value && readerUi.zoom <= 1) scrollFlow(1)
      else runPage(reversed ? 'prev' : 'next')
      return
    case 'PageUp':
      event.preventDefault()
      if (isFlow.value) scrollFlow(-1)
      else runPage('prev')
      return
    case 'PageDown':
      event.preventDefault()
      if (isFlow.value) scrollFlow(1)
      else runPage('next')
      return
    case ' ':
      event.preventDefault()
      if (isFlow.value) scrollFlow(event.shiftKey ? -1 : 1)
      else runPage(event.shiftKey ? 'prev' : 'next')
      return
    case 'Home':
      event.preventDefault()
      if (isFlow.value) window.scrollTo({ top: 0, behavior: 'smooth' })
      else runPage('first')
      return
    case 'End':
      event.preventDefault()
      if (isFlow.value) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
      else runPage('last')
      return
    case '[':
      event.preventDefault()
      actions.prevChapter()
      return
    case ']':
      event.preventDefault()
      actions.nextChapter()
      return
    case 'f':
    case 'F':
      event.preventDefault()
      toggleFullscreen()
      return
    case 'm':
    case 'M':
      event.preventDefault()
      readerUi.toggleChrome()
      return
    default:
      return
  }
}

function handleResize() {
  refreshReaderViewport()
}

onMounted(() => {
  activeReaderShellCount++
  readerImagePreferenceOverride.value = readerUi.quality
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', handleResize)
  shellRef.value?.addEventListener('wheel', onWheel, { passive: false })
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('webkitfullscreenchange', syncFullscreen as EventListener)
  refreshReaderViewport()
  syncFullscreen()
  void props
})

onBeforeUnmount(() => {
  activeReaderShellCount = Math.max(0, activeReaderShellCount - 1)
  if (activeReaderShellCount === 0) {
    readerImagePreferenceOverride.value = ''
    if (readerImageQualityOverride.value?.profile === 'custom') {
      readerImageQualityOverride.value = undefined
    }
  }
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('resize', handleResize)
  shellRef.value?.removeEventListener('wheel', onWheel)
  document.removeEventListener('fullscreenchange', syncFullscreen)
  document.removeEventListener('webkitfullscreenchange', syncFullscreen as EventListener)
})

// 画质偏好实时映射至流式/兜底图片请求。
watch(
  () => readerUi.quality,
  (quality) => {
    readerImagePreferenceOverride.value = quality
  },
  { immediate: true },
)

// 返回键分层：关闭抽屉/设置 → 隐藏沉浸控件 → 返回漫画详情。
onBeforeUnmount(registerBackHandler(() => {
  if (readerUi.chapterDrawerOpen || readerUi.settingsOpen) {
    readerUi.closePanels()
    return true
  }
  if (readerUi.chromeVisible) {
    readerUi.hideChrome()
    return true
  }
  return false
}, { priority: BACK_PRIORITIES.READER, id: 'reader-chrome-back' }))

onBeforeUnmount(registerBackHandler(() => {
  if (route.name !== 't-reader') return false
  actions.goDetail()
  return true
}, { priority: BACK_PRIORITIES.MANGA_DETAIL, id: 'reader-detail-back' }))
</script>

<style scoped>
.reader-shell {
  position: relative;
  min-height: calc(100vh - var(--reader-top-inset, 0px));
  min-height: calc(100dvh - var(--reader-top-inset, 0px));
  color: var(--reader-glass-text);
  background-color: var(--reader-page-bg, #f6f5fc);
  isolation: isolate;
}

.reader-shell.tone-auto {
  --reader-page-bg: #f6f5fc;
  background-image:
    radial-gradient(60% 48% at 12% 8%, rgba(167, 139, 250, 0.18), transparent 70%),
    radial-gradient(52% 44% at 88% 16%, rgba(242, 139, 184, 0.14), transparent 72%),
    radial-gradient(70% 55% at 50% 105%, rgba(102, 137, 245, 0.12), transparent 70%);
  background-attachment: fixed;
}

.reader-shell.is-dark-theme {
  --reader-glass-bg: rgba(24, 28, 46, 0.72);
  --reader-glass-bg-strong: rgba(30, 34, 54, 0.84);
  --reader-glass-surface: rgba(255, 255, 255, 0.08);
  --reader-glass-surface-hover: rgba(130, 154, 255, 0.18);
  --reader-glass-border: rgba(165, 169, 194, 0.16);
  --reader-glass-border-soft: rgba(165, 169, 194, 0.14);
  --reader-glass-text: #F0F0FA;
  --reader-glass-text-2: #A5A9C2;
  --reader-glass-text-3: #7F84A3;
  --reader-glass-accent: #829AFF;
  --reader-glass-accent-strong: #A5B4FC;
  --reader-glass-accent-gradient: linear-gradient(135deg, #6689F5, #829AFF);
  --reader-glass-shadow: 0 20px 48px rgba(0, 0, 0, 0.46), inset 0 1px 0 rgba(255, 255, 255, 0.10);
  --reader-glass-shadow-sm: 0 14px 36px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --reader-glass-mask: rgba(8, 10, 26, 0.56);
  --reader-glass-track: rgba(255, 255, 255, 0.16);
  --reader-glass-ok-bg: rgba(111, 211, 172, 0.16);
  --reader-glass-ok: #6FD3AC;
  --reader-page-placeholder: rgba(255, 255, 255, 0.06);
  --reader-skeleton-bg: rgba(255, 255, 255, 0.06);
  --reader-skeleton-shine: rgba(255, 255, 255, 0.12);
  --reader-skeleton-bar: rgba(255, 255, 255, 0.14);
}

.reader-shell.is-dark-theme.tone-auto {
  --reader-page-bg: #171827;
  background-color: #171827;
  background-image:
    radial-gradient(60% 48% at 14% 6%, rgba(102, 137, 245, 0.18), transparent 70%),
    radial-gradient(54% 46% at 86% 12%, rgba(167, 139, 250, 0.14), transparent 72%),
    radial-gradient(76% 58% at 50% 108%, rgba(130, 154, 255, 0.10), transparent 72%);
}

.reader-shell.is-dark-theme.tone-black {
  --reader-page-bg: #000000;
  background-color: #000000;
}

.reader-shell.tone-black {
  --reader-page-bg: #000000;
  --reader-glass-bg: rgba(22, 24, 34, 0.72);
  --reader-glass-bg-strong: rgba(20, 22, 32, 0.86);
  --reader-glass-surface: rgba(255, 255, 255, 0.08);
  --reader-glass-surface-hover: rgba(130, 154, 255, 0.18);
  --reader-glass-border: rgba(255, 255, 255, 0.12);
  --reader-glass-border-soft: rgba(130, 154, 255, 0.22);
  --reader-glass-text: #f0f0fa;
  --reader-glass-text-2: #c9cce0;
  --reader-glass-text-3: #9fa3bc;
  --reader-glass-accent: #829aff;
  --reader-glass-shadow: 0 20px 48px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.10);
  --reader-glass-mask: rgba(0, 0, 0, 0.62);
  --reader-glass-track: rgba(255, 255, 255, 0.14);
  --reader-glass-ok-bg: rgba(111, 211, 172, 0.16);
  --reader-glass-ok: #6fd3ac;
  background-color: #000;
}

.reader-shell.tone-paper {
  --reader-page-bg: #f3ead8;
  --reader-glass-bg: rgba(255, 251, 240, 0.72);
  --reader-glass-bg-strong: rgba(255, 250, 238, 0.88);
  --reader-glass-surface: rgba(120, 96, 60, 0.08);
  --reader-glass-surface-hover: rgba(139, 105, 54, 0.14);
  --reader-glass-border: rgba(255, 252, 244, 0.66);
  --reader-glass-border-soft: rgba(139, 105, 54, 0.18);
  --reader-glass-text: #3d3324;
  --reader-glass-text-2: #7a6a52;
  --reader-glass-text-3: #a3937a;
  --reader-glass-accent: #b07a3c;
  --reader-glass-shadow: 0 16px 40px rgba(92, 70, 38, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.7);
  --reader-glass-mask: rgba(61, 51, 36, 0.28);
  --reader-glass-track: rgba(139, 105, 54, 0.18);
  --reader-glass-ok-bg: rgba(60, 140, 96, 0.16);
  --reader-glass-ok: #2f7a54;
  background-color: #f3ead8;
  background-image: radial-gradient(70% 55% at 12% 8%, rgba(214, 179, 132, 0.32), transparent 72%),
    radial-gradient(60% 48% at 88% 92%, rgba(199, 164, 120, 0.24), transparent 70%);
  background-attachment: fixed;
}

.reader-shell.tone-gray {
  --reader-page-bg: #e7e8ec;
  --reader-glass-bg: rgba(248, 249, 252, 0.7);
  --reader-glass-bg-strong: rgba(250, 250, 253, 0.88);
  --reader-glass-surface: rgba(50, 56, 80, 0.07);
  --reader-glass-surface-hover: rgba(50, 56, 80, 0.12);
  --reader-glass-border: rgba(255, 255, 255, 0.64);
  --reader-glass-border-soft: rgba(50, 56, 80, 0.14);
  --reader-glass-text: #252840;
  --reader-glass-text-2: #616682;
  --reader-glass-text-3: #8c91aa;
  --reader-glass-accent: #6689f5;
  --reader-glass-shadow: 0 16px 40px rgba(50, 56, 80, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.72);
  --reader-glass-mask: rgba(37, 40, 64, 0.28);
  --reader-glass-track: rgba(50, 56, 80, 0.16);
  background-color: #e7e8ec;
  background-image: radial-gradient(64% 50% at 10% 6%, rgba(255, 255, 255, 0.55), transparent 70%),
    radial-gradient(58% 48% at 92% 96%, rgba(190, 196, 214, 0.4), transparent 72%);
  background-attachment: fixed;
}

.reader-shell {
  --reader-page-placeholder: rgba(120, 126, 160, 0.10);
  --reader-skeleton-bg: rgba(255, 255, 255, 0.45);
  --reader-skeleton-shine: rgba(255, 255, 255, 0.5);
  --reader-skeleton-bar: rgba(120, 126, 160, 0.18);
}

.reader-shell.tone-black {
  --reader-page-placeholder: rgba(255, 255, 255, 0.06);
  --reader-skeleton-bg: rgba(255, 255, 255, 0.06);
  --reader-skeleton-shine: rgba(255, 255, 255, 0.12);
  --reader-skeleton-bar: rgba(255, 255, 255, 0.14);
}

.reader-shell-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: inherit;
}

.reader-shell-content {
  position: relative;
  z-index: 1;
}

.reader-shell.mode-single,
.reader-shell.mode-double,
.reader-shell.mode-half,
.reader-shell.mode-pdfView {
  height: calc(100vh - var(--reader-top-inset, 0px));
  height: calc(100dvh - var(--reader-top-inset, 0px));
  overflow: hidden;
}

.reader-shell.mode-single .reader-shell-content,
.reader-shell.mode-double .reader-shell-content,
.reader-shell.mode-half .reader-shell-content,
.reader-shell.mode-pdfView .reader-shell-content {
  height: 100%;
}

/* 缩放/平移作用在单页、双页、半页的图片容器上，条漫保持自然滚动。 */
.reader-shell:not(.mode-flow) :deep(.single-page-img-box),
.reader-shell:not(.mode-flow) :deep(.double-page-img-box),
.reader-shell:not(.mode-flow) :deep(.half-page-img-box) {
  transform: translate3d(var(--reader-pan-x, 0px), var(--reader-pan-y, 0px), 0) scale(var(--reader-zoom, 1));
  transform-origin: center center;
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), translate 180ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform, translate;
}

.reader-shell:not(.mode-flow) :deep(.single-scroll.is-reader-dragging .single-page-img-box),
.reader-shell:not(.mode-flow) :deep(.double-scroll.is-reader-dragging .double-page-img-box),
.reader-shell:not(.mode-flow) :deep(.half-scroll.is-reader-dragging .half-page-img-box),
.reader-shell:not(.mode-flow) :deep(.single-scroll.is-reader-resetting .single-page-img-box),
.reader-shell:not(.mode-flow) :deep(.double-scroll.is-reader-resetting .double-page-img-box),
.reader-shell:not(.mode-flow) :deep(.half-scroll.is-reader-resetting .half-page-img-box) {
  transition: none;
}

.reader-shell.is-zoomed :deep(.reader-surface) {
  touch-action: none;
  cursor: grab;
}

.reader-shell.is-zoomed :deep(.reader-surface.is-reader-dragging) {
  cursor: grabbing;
}

.reader-finish-card {
  position: fixed;
  z-index: 45;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 11.2rem);
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 1.2rem;
  width: min(56rem, calc(100vw - 2.4rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
  padding: 1.1rem 1.4rem;
  border-radius: 2.2rem;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
}

.rfc-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 4rem;
  height: 4rem;
  border-radius: 999px;
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689f5, #829aff));
  color: #fff;
  box-shadow: 0 8px 18px rgba(102, 137, 245, 0.32);
}

.rfc-text {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
  flex: 1;
  line-height: 1.35;
}

.rfc-text strong {
  font-size: 1.4rem;
  font-weight: 700;
}

.rfc-text span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--reader-glass-text-2);
  font-size: 1.15rem;
}

.rfc-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-shrink: 0;
}

.rfc-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 3.4rem;
  padding: 0 1.2rem;
  border: 1px solid var(--reader-glass-border-soft);
  border-radius: 999px;
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text);
  font-size: 1.2rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.rfc-btn-primary {
  border-color: transparent;
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689f5, #829aff));
  color: #fff;
  box-shadow: 0 6px 16px rgba(102, 137, 245, 0.28);
}

.rfc-btn:disabled {
  opacity: 0.42;
  cursor: default;
  box-shadow: none;
}

.rfc-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 3rem;
  height: 3rem;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--reader-glass-text-2);
  cursor: pointer;
}

.rfc-close:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.reader-finish-enter-active,
.reader-finish-leave-active {
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.reader-finish-enter-from,
.reader-finish-leave-to {
  opacity: 0;
  transform: translate(-50%, 1.6rem);
}

@media (max-width: 767px) {
  .reader-finish-card {
    bottom: calc(env(safe-area-inset-bottom, 0px) + 10.8rem);
    flex-wrap: wrap;
    gap: 0.8rem;
    padding: 1rem 1.1rem;
    border-radius: 2rem;
  }

  .rfc-text {
    flex: 1 1 10rem;
  }

  .rfc-actions {
    width: 100%;
    justify-content: flex-end;
  }
}

@media (prefers-reduced-motion: reduce) {
  .reader-shell:not(.mode-flow) :deep(.single-page-img-box),
  .reader-shell:not(.mode-flow) :deep(.double-page-img-box),
  .reader-shell:not(.mode-flow) :deep(.half-page-img-box) {
    transition: none;
  }
}
</style>
