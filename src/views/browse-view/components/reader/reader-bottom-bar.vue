<template>
  <div class="reader-bottombar" :class="{ 'is-visible': readerUi.chromeVisible }" :aria-hidden="!readerUi.chromeVisible" :inert="!readerUi.chromeVisible">
    <div ref="islandRef" class="rbb-island">
      <div v-if="pageCount > 1" class="rbb-progress">
        <div class="rbb-slider-wrap">
          <div v-if="dragging" class="rbb-bubble" :style="{ left: `${bubblePercent}%` }">
            {{ draftPage }} / {{ pageCount }}
          </div>
          <input
            v-model.number="draftPage"
            class="rbb-range"
            :class="{ 'is-rtl': isRtl }"
            type="range"
            min="1"
            :max="pageCount"
            step="1"
            :aria-label="$t('reader.pageProgress', { page: draftPage, count: pageCount })"
            :style="rangeFillStyle"
            @pointerdown="beginDrag"
            @pointerup="endDragPointer"
            @pointercancel="endDragPointer"
            @input="onInput"
            @change="commitPage"
            @blur="onRangeBlur"
          />
        </div>
        <span class="rbb-count">{{ currentPage }} / {{ pageCount }}</span>
      </div>

      <div class="rbb-controls">
        <button
          type="button"
          class="rbb-btn rbb-chapter-btn"
          :disabled="isFirstChapter"
          :aria-label="$t('reader.prevChapter')"
          :title="$t('reader.prevChapter')"
          @click="actions.prevChapter()"
        >
          <pastel-icon name="chevron-left" :size="18" />
          <span class="rbb-label">{{ $t('reader.prevChapter') }}</span>
        </button>

        <div v-if="currentMode !== 'pdfView'" class="rbb-modes" role="group" :aria-label="$t('reader.readingMode')">
          <button
            v-for="mode in modes"
            :key="mode"
            type="button"
            class="rbb-mode"
            :class="{ 'is-active': currentMode === mode }"
            :aria-pressed="currentMode === mode"
            :title="$t(`reader.mode${mode[0].toUpperCase()}${mode.slice(1)}`)"
            @click="actions.changeMode(mode)"
          >
            <pastel-icon :name="modeIcon(mode)" :size="16" />
            <span class="rbb-label">{{ $t(`reader.mode${mode[0].toUpperCase()}${mode.slice(1)}`) }}</span>
          </button>
        </div>

        <div class="rbb-tools">
          <button
            type="button"
            class="rbb-btn rbb-chapter-btn"
            :disabled="isLastChapter"
            :aria-label="$t('reader.nextChapter')"
            :title="$t('reader.nextChapter')"
            @click="actions.nextChapter()"
          >
            <span class="rbb-label">{{ $t('reader.nextChapter') }}</span>
            <pastel-icon name="chevron-right" :size="18" />
          </button>
          <button
            type="button"
            class="rbb-tool"
            :aria-label="$t('reader.chapterList')"
            :title="$t('reader.chapterList')"
            @click="readerUi.openChapterDrawer()"
          >
            <pastel-icon name="list" :size="18" />
          </button>
          <button
            type="button"
            class="rbb-tool"
            :aria-label="$t('reader.settings')"
            :title="$t('reader.settings')"
            @click="readerUi.openSettings()"
          >
            <pastel-icon name="sliders" :size="18" />
          </button>
          <button
            type="button"
            class="rbb-tool"
            :aria-label="readerUi.fullscreen ? $t('reader.exitFullscreen') : $t('reader.fullscreen')"
            :title="readerUi.fullscreen ? $t('reader.exitFullscreen') : $t('reader.fullscreen')"
            @click="$emit('toggle-fullscreen')"
          >
            <pastel-icon :name="readerUi.fullscreen ? 'minimize' : 'maximize'" :size="18" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import i18n from '@/i18n'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore } from '@/store/reader'
import { useReaderChapterActions, type ReaderMode } from '../../composables/use-reader-chapter'

const emit = defineEmits<{ (e: 'toggle-fullscreen'): void }>()
const route = useRoute()
const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()
const { t } = i18n.global

const modes: ReaderMode[] = ['flow', 'single', 'double', 'half']
const islandRef = ref<HTMLElement | null>(null)
const draftPage = ref(1)
const dragging = ref(false)
let dragEndTimer: ReturnType<typeof setTimeout> | undefined

const currentPage = computed(() => Math.max(1, Number(browseStore.page) || 1))
const pageCount = computed(() => {
  if (currentMode.value === 'pdfView') {
    return Math.max(0, Number(readerUi.pdfPageCount) || Number(readerUi.manifest?.pageCount) || Number(browseStore.pageCount) || 0)
  }
  return Math.max(0, Number(browseStore.pageCount) || Number(readerUi.manifest?.pageCount) || 0)
})
const currentMode = computed(() => String(route.query.readerMode || 'flow') as ReaderMode)
const isRtl = computed(() => readerUi.effectiveDirection === 'rtl')
const isFirstChapter = computed(() => browseStore.chapterList.length > 0 && browseStore.currentChapterIndex <= 0)
const isLastChapter = computed(() => browseStore.chapterList.length > 0
  && browseStore.currentChapterIndex >= browseStore.chapterList.length - 1)

const sliderPercent = computed(() => {
  if (pageCount.value <= 1) return 0
  const page = Math.min(pageCount.value, Math.max(1, draftPage.value || 1))
  return ((page - 1) / (pageCount.value - 1)) * 100
})
const bubblePercent = computed(() => (isRtl.value ? 100 - sliderPercent.value : sliderPercent.value))

const rangeFillStyle = computed(() => {
  const fill = sliderPercent.value
  const accent = 'var(--reader-glass-accent)'
  const track = 'rgba(130, 154, 255, 0.22)'
  if (isRtl.value) {
    const start = 100 - fill
    return {
      background: `linear-gradient(to right, ${track} 0%, ${track} ${start}%, ${accent} ${start}%, ${accent} 100%)`,
    }
  }
  return {
    background: `linear-gradient(to right, ${accent} 0%, ${accent} ${fill}%, ${track} ${fill}%, ${track} 100%)`,
  }
})

function modeIcon(mode: ReaderMode) {
  if (mode === 'flow') return 'arrow-down'
  if (mode === 'single') return 'book-open'
  if (mode === 'double') return 'columns'
  return 'panel-right'
}

function clearDragEndTimer() {
  if (dragEndTimer !== undefined) {
    window.clearTimeout(dragEndTimer)
    dragEndTimer = undefined
  }
}

function beginDrag() {
  clearDragEndTimer()
  draftPage.value = currentPage.value
  dragging.value = true
}

function onInput(event: Event) {
  clearDragEndTimer()
  const target = event.target as HTMLInputElement
  draftPage.value = Number(target.value)
  dragging.value = true
}

function endDragPointer() {
  clearDragEndTimer()
  // change 事件负责最终提交；此处仅兜底处理指针释放后的气泡收起。
  dragEndTimer = window.setTimeout(() => {
    dragEndTimer = undefined
    dragging.value = false
  }, 120)
}

function onRangeBlur() {
  clearDragEndTimer()
  dragging.value = false
}

function commitPage() {
  clearDragEndTimer()
  const count = pageCount.value
  const target = Math.min(Math.max(1, Number(draftPage.value) || 1), Math.max(1, count))
  dragging.value = false
  draftPage.value = target
  if (target !== currentPage.value) {
    readerUi.runCommand('jump', target)
  }
}

function onRangeKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') commitPage()
}

watch(currentPage, (value) => {
  if (!dragging.value) draftPage.value = value
})
watch(pageCount, (value) => {
  if (!dragging.value) draftPage.value = Math.min(Math.max(1, currentPage.value), Math.max(1, value))
}, { immediate: true })

onBeforeUnmount(() => {
  clearDragEndTimer()
  dragging.value = false
})
void emit
void t
void islandRef
void onRangeKeydown
</script>

<style scoped>
.reader-bottombar {
  position: fixed;
  z-index: 40;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 1.4rem);
  width: min(92rem, calc(100vw - 3rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
  transform: translate(-50%, calc(100% + 2.4rem));
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.22s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.reader-bottombar.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
  pointer-events: auto;
}

.rbb-island {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1rem 1.4rem 0.9rem;
  border-radius: 2.6rem;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
}

.rbb-progress {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  min-height: 2.6rem;
}

.rbb-slider-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  padding-top: 0.2rem;
}

.rbb-bubble {
  position: absolute;
  bottom: calc(100% + 0.9rem);
  transform: translateX(-50%);
  min-width: 5.2rem;
  padding: 0.25rem 0.8rem;
  border-radius: 999px;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-accent);
  font-size: 1.2rem;
  font-weight: 700;
  line-height: 1.4;
  text-align: center;
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
  pointer-events: none;
  white-space: nowrap;
}

.rbb-range {
  appearance: none;
  -webkit-appearance: none;
  display: block;
  width: 100%;
  height: 0.6rem;
  margin: 0;
  border-radius: 999px;
  outline: none;
  cursor: pointer;
}

.rbb-range.is-rtl {
  direction: rtl;
}

.rbb-range::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--reader-glass-accent);
  box-shadow: 0 3px 10px rgba(102, 137, 245, 0.42);
}

.rbb-range::-moz-range-thumb {
  width: 1.8rem;
  height: 1.8rem;
  border: 2px solid #fff;
  border-radius: 50%;
  background: var(--reader-glass-accent);
  box-shadow: 0 3px 10px rgba(102, 137, 245, 0.42);
}

.rbb-count {
  flex-shrink: 0;
  min-width: 5.4rem;
  color: var(--reader-glass-text-2);
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.rbb-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
}

.rbb-btn,
.rbb-tool,
.rbb-mode {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--reader-glass-text-2);
  font-size: 1.2rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.rbb-chapter-btn {
  min-height: 3.5rem;
  padding: 0 0.9rem;
}

.rbb-tool {
  width: 3.5rem;
  height: 3.5rem;
  padding: 0;
}

.rbb-btn:hover:not(:disabled),
.rbb-tool:hover,
.rbb-mode:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.rbb-btn:active:not(:disabled),
.rbb-tool:active,
.rbb-mode:active {
  transform: scale(0.95);
}

.rbb-btn:disabled {
  opacity: 0.38;
  cursor: default;
}

.rbb-modes {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.25rem;
  border-radius: 999px;
  border: 1px solid var(--reader-glass-border-soft);
  background: var(--reader-glass-surface);
}

.rbb-mode {
  min-width: 0;
  min-height: 3.1rem;
  padding: 0 0.9rem;
  font-size: 1.15rem;
}

.rbb-mode .pastel-icon {
  display: inline-flex;
  flex-shrink: 0;
  width: 1.6rem;
  height: 1.6rem;
}

.rbb-mode.is-active {
  background: var(--reader-glass-accent-gradient);
  color: #fff;
  box-shadow: 0 4px 12px rgba(102, 137, 245, 0.32);
}

.rbb-tools {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.rbb-btn:focus-visible,
.rbb-tool:focus-visible,
.rbb-mode:focus-visible,
.rbb-range:focus-visible {
  outline: 2px solid var(--reader-glass-accent);
  outline-offset: 2px;
}

@media (max-width: 1023px) {
  .rbb-label {
    display: none;
  }

  .rbb-chapter-btn {
    padding: 0;
    width: 3.5rem;
  }

  .rbb-controls {
    gap: 0.4rem;
  }

  .rbb-modes {
    flex: 1;
    justify-content: center;
  }

  .rbb-mode {
    flex: 1;
    padding: 0 0.5rem;
  }
}

@media (max-width: 767px) {
  .reader-bottombar {
    bottom: calc(env(safe-area-inset-bottom, 0px) + 0.8rem);
    width: calc(100vw - 1.6rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
  }

  .rbb-island {
    padding: 0.8rem 1rem 0.7rem;
    border-radius: 2.2rem;
  }

  .rbb-tool {
    width: 3.2rem;
    height: 3.2rem;
  }

  .rbb-chapter-btn {
    width: 3.2rem;
    min-height: 3.2rem;
  }

  .rbb-modes {
    min-width: 0;
  }

  .rbb-mode {
    min-width: 0;
    min-height: 3.1rem;
    padding: 0 0.35rem;
  }

  .rbb-mode .pastel-icon {
    display: inline-flex;
    flex-shrink: 0;
    width: 1.6rem;
    height: 1.6rem;
    opacity: 1;
  }
}
</style>
