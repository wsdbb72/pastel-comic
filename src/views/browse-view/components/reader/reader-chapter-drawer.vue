<template>
  <transition name="rcd-fade">
    <div v-if="readerUi.chapterDrawerOpen" class="rcd-root">
      <div class="rcd-mask" aria-hidden="true" @click="readerUi.closePanels()" />
      <aside
        ref="panelRef"
        class="rcd-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('reader.chapterList')"
        :style="panelStyle"
      >
        <div
          class="rcd-handle-zone"
          @pointerdown="onHandlePointerDown"
          @pointermove="onHandlePointerMove"
          @pointerup="onHandlePointerUp"
          @pointercancel="onHandlePointerUp"
        >
          <span class="rcd-handle" aria-hidden="true" />
        </div>

        <header class="rcd-header">
          <div class="rcd-heading">
            <pastel-icon name="list" :size="18" />
            <strong>{{ $t('reader.chapterList') }}</strong>
            <span class="rcd-total">{{ browseStore.chapterList.length }}</span>
          </div>
          <div class="rcd-header-actions">
            <button
              type="button"
              class="rcd-pill-btn"
              :aria-label="$t('reader.sortAsc') + ' / ' + $t('reader.sortDesc')"
              :title="sortDesc ? $t('reader.sortDesc') : $t('reader.sortAsc')"
              @click="sortDesc = !sortDesc"
            >
              <pastel-icon :name="sortDesc ? 'arrow-down' : 'arrow-up'" :size="15" />
              <span>{{ sortDesc ? $t('reader.sortDesc') : $t('reader.sortAsc') }}</span>
            </button>
            <button
              type="button"
              class="rcd-close"
              :aria-label="$t('reader.close')"
              :title="$t('reader.close')"
              @click="readerUi.closePanels()"
            >
              <pastel-icon name="x" :size="18" />
            </button>
          </div>
        </header>

        <div class="rcd-search">
          <pastel-icon name="search" :size="16" />
          <input
            v-model.trim="keyword"
            type="search"
            class="rcd-search-input"
            :placeholder="$t('reader.searchChapter')"
            :aria-label="$t('reader.searchChapter')"
          />
          <button
            v-if="keyword"
            type="button"
            class="rcd-search-clear"
            :aria-label="$t('reader.close')"
            @click="keyword = ''"
          >
            <pastel-icon name="x" :size="14" />
          </button>
        </div>

        <div ref="listRef" class="rcd-list" role="listbox" :aria-label="$t('reader.chapterList')">
          <button
            v-for="chapter in visibleChapters"
            :key="chapter.chapterId"
            type="button"
            class="rcd-item"
            :class="{ 'is-active': chapter.chapterId === browseStore.chapterId }"
            role="option"
            :aria-selected="chapter.chapterId === browseStore.chapterId"
            :data-chapter-id="chapter.chapterId"
            @click="selectChapter(chapter.chapterId)"
          >
            <span class="rcd-item-index">{{ chapterOrderLabel(chapter) }}</span>
            <span class="rcd-item-name">{{ chapter.chapterName }}</span>
            <span class="rcd-item-status" :class="{ 'is-read': isRead(chapter) }">
              {{ isRead(chapter) ? $t('reader.read') : $t('reader.unread') }}
            </span>
          </button>
          <div v-if="!visibleChapters.length" class="rcd-empty">
            <pastel-icon name="book-open" :size="22" />
            <span>{{ $t('reader.chapterSearchEmpty') }}</span>
          </div>
        </div>
      </aside>
    </div>
  </transition>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore } from '@/store/reader'
import type { chapterType } from '@/type/chapter'
import { useReaderChapterActions } from '../../composables/use-reader-chapter'

const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()

const keyword = ref('')
const sortDesc = ref(false)
const listRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const dragOffset = ref(0)
const dragging = ref(false)
let dragPointerId: number | null = null
let dragStartY = 0

const chapters = computed(() => {
  const list = [...browseStore.chapterList]
  const query = keyword.value.toLowerCase()
  const filtered = query
    ? list.filter((chapter) => String(chapter.chapterName || '').toLowerCase().includes(query))
    : list
  return sortDesc.value ? filtered.reverse() : filtered
})
const visibleChapters = computed(() => chapters.value)
const panelStyle = computed(() => {
  if (!dragging.value && dragOffset.value <= 0) return {}
  return {
    transform: `translateY(${Math.max(0, dragOffset.value)}px)`,
    transition: dragging.value ? 'none' : undefined,
  }
})

function chapterOrderLabel(chapter: chapterType) {
  const index = browseStore.chapterList.findIndex((item) => item.chapterId === chapter.chapterId)
  return String(index + 1).padStart(2, '0')
}

function isRead(chapter: chapterType & { read?: boolean }) {
  const latest = (chapter as { latest?: { finish?: unknown; page?: unknown } }).latest
  return Boolean(latest?.finish || Number(latest?.page) > 0 || chapter.read)
}

function selectChapter(chapterId: number) {
  readerUi.closePanels()
  actions.switchChapter(chapterId)
}

function scrollActiveIntoView() {
  const list = listRef.value
  if (!list) return
  const active = list.querySelector<HTMLElement>('.rcd-item.is-active')
  if (!active) return
  const top = active.offsetTop - list.clientHeight / 2 + active.clientHeight / 2
  list.scrollTop = Math.max(0, top)
}

function onHandlePointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragPointerId = event.pointerId
  dragStartY = event.clientY
  dragging.value = false
  dragOffset.value = 0
  try {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    // 指针捕获不可用时仍可通过移动事件关闭。
  }
}

function onHandlePointerMove(event: PointerEvent) {
  if (dragPointerId !== event.pointerId) return
  const delta = event.clientY - dragStartY
  if (delta > 6) dragging.value = true
  dragOffset.value = Math.max(0, delta)
}

function onHandlePointerUp(event: PointerEvent) {
  if (dragPointerId !== event.pointerId) return
  const shouldClose = dragOffset.value > 96
  dragPointerId = null
  dragging.value = false
  dragOffset.value = 0
  try {
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
  } catch {
    // 已释放。
  }
  if (shouldClose) readerUi.closePanels()
}

watch(
  () => readerUi.chapterDrawerOpen,
  async (open) => {
    if (!open) {
      keyword.value = ''
      dragOffset.value = 0
      dragging.value = false
      return
    }
    await nextTick()
    scrollActiveIntoView()
    listRef.value?.focus?.()
  },
)

watch([sortDesc, keyword], async () => {
  if (!readerUi.chapterDrawerOpen) return
  await nextTick()
  scrollActiveIntoView()
})

watch(() => browseStore.chapterId, async () => {
  if (!readerUi.chapterDrawerOpen) return
  await nextTick()
  scrollActiveIntoView()
})

onBeforeUnmount(() => {
  dragPointerId = null
})
</script>

<style scoped>
.rcd-root {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  justify-content: flex-end;
}

.rcd-mask {
  position: absolute;
  inset: 0;
  background: var(--reader-glass-mask);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.rcd-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(40rem, 92vw);
  height: calc(100dvh - 3.2rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  margin: calc(env(safe-area-inset-top, 0px) + 1.6rem) calc(env(safe-area-inset-right, 0px) + 1.6rem) 0 0;
  border-radius: 2.6rem;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
  overflow: hidden;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.rcd-handle-zone {
  display: none;
  align-items: center;
  justify-content: center;
  padding: 0.8rem 0 0.2rem;
  touch-action: none;
}

.rcd-handle {
  width: 4.2rem;
  height: 0.5rem;
  border-radius: 999px;
  background: var(--reader-glass-track);
}

.rcd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.6rem 1.6rem 0.9rem;
}

.rcd-heading {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.5rem;
}

.rcd-total {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.4rem;
  height: 2.2rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-accent);
  font-size: 1.1rem;
  font-weight: 700;
}

.rcd-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.rcd-pill-btn,
.rcd-close,
.rcd-search-clear,
.rcd-item {
  border: 1px solid transparent;
  background: transparent;
  color: var(--reader-glass-text-2);
  cursor: pointer;
}

.rcd-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 3.2rem;
  padding: 0 1rem;
  border-radius: 999px;
  border-color: var(--reader-glass-border-soft);
  background: var(--reader-glass-surface);
  font-size: 1.15rem;
  font-weight: 600;
}

.rcd-pill-btn:hover,
.rcd-close:hover,
.rcd-search-clear:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.rcd-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.4rem;
  height: 3.4rem;
  border-radius: 999px;
}

.rcd-search {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0 1.4rem 0.9rem;
  padding: 0 1.1rem;
  min-height: 3.8rem;
  border-radius: 1.4rem;
  border: 1px solid var(--reader-glass-border-soft);
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text-3);
}

.rcd-search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--reader-glass-text);
  font-size: 1.3rem;
}

.rcd-search-input::placeholder {
  color: var(--reader-glass-text-3);
}

.rcd-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 999px;
}

.rcd-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.2rem 1rem 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.rcd-item {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  min-height: 4.4rem;
  padding: 0.5rem 1rem;
  border-radius: 1.4rem;
  text-align: left;
  font-size: 1.3rem;
  transition: background 0.15s ease, color 0.15s ease;
}

.rcd-item:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.rcd-item.is-active {
  background: var(--reader-glass-accent-gradient);
  color: #fff;
  box-shadow: 0 8px 20px rgba(102, 137, 245, 0.28);
}

.rcd-item-index {
  flex-shrink: 0;
  width: 2.4rem;
  color: var(--reader-glass-text-3);
  font-size: 1.05rem;
  font-variant-numeric: tabular-nums;
}

.rcd-item-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.rcd-item-status {
  flex-shrink: 0;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text-3);
  font-size: 1rem;
}

.rcd-item-status.is-read {
  background: var(--reader-glass-ok-bg);
  color: var(--reader-glass-ok);
}

.rcd-item.is-active .rcd-item-index,
.rcd-item.is-active .rcd-item-status {
  color: rgba(255, 255, 255, 0.86);
}

.rcd-item.is-active .rcd-item-status {
  background: rgba(255, 255, 255, 0.22);
}

.rcd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.8rem;
  padding: 4rem 1rem;
  color: var(--reader-glass-text-3);
  font-size: 1.3rem;
}

.rcd-fade-enter-active,
.rcd-fade-leave-active {
  transition: opacity 0.2s ease;
}

.rcd-fade-enter-active .rcd-panel,
.rcd-fade-leave-active .rcd-panel {
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.rcd-fade-enter-from,
.rcd-fade-leave-to {
  opacity: 0;
}

.rcd-fade-enter-from .rcd-panel,
.rcd-fade-leave-to .rcd-panel {
  transform: translateX(2.4rem);
}

@media (max-width: 767px) {
  .rcd-root {
    align-items: flex-end;
  }

  .rcd-panel {
    width: 100%;
    height: min(76dvh, 64rem);
    margin: 0;
    border-radius: 2.6rem 2.6rem 0 0;
    border-bottom: none;
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }

  .rcd-handle-zone {
    display: flex;
  }

  .rcd-header {
    padding-top: 0.6rem;
  }

  .rcd-fade-enter-from .rcd-panel,
  .rcd-fade-leave-to .rcd-panel {
    transform: translateY(100%);
  }
}
</style>
