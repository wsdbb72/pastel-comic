<template>
  <reader-shell :manga-name="mangaName">
    <div class="reader-mode reader-single">
      <div
        ref="surfaceRef"
        class="reader-surface single-scroll"
        :class="{
          'is-zoomed': readerUi.zoom > 1,
          'is-fit-width': readerUi.fit === 'width',
          'is-fit-height': readerUi.fit === 'height',
          'is-fit-original': readerUi.fit === 'original',
        }"
        @click="handleReaderClick"
        @pointerdown="handleReaderPointerDown"
        @pointermove="handleReaderPointerMove"
        @pointerup="handleReaderPointerUp"
        @pointercancel="handleReaderPointerCancel"
      >
        <div class="single-page-img-box">
          <reader-page-image
            v-if="hasCurrentPage"
            :chapter-id="chapterId"
            :page="page"
            :file="currentFile"
            :manga-id="mangaId"
            :fit="readerUi.fit"
            container-class="reader-page-fill"
            :eager="true"
            @loaded="handleImageLoaded"
          />
        </div>
      </div>

      <images-loader ref="loaderRef" :key="browseStore.chapterId" @page_change="onLoaderPage" />
    </div>
  </reader-shell>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import i18n from '@/i18n'
import { userConfig } from '@/store'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore, type ReaderCommandName } from '@/store/reader'
import {
  readerImageStreamOptions,
} from '@/utils/reader-image-quality'
import { usePagedReaderNavigation } from './composables/use-paged-reader-navigation'
import { dispatchReaderCommand, useReaderChapterActions } from './composables/use-reader-chapter'
import { isReaderNavigationReversed } from './utils/reader-stream'
import { useReaderPrefetch } from './utils/reader-prefetch'
import { readerStreamPageUrl } from './utils/reader-stream'
import { downloadReaderImage } from './utils/reader-image'
import { themeToast } from '@/views/composables/use-theme-toast'
import ReaderShell from './components/reader/reader-shell.vue'
import ReaderPageImage from './components/reader/reader-page-image.vue'
import ImagesLoader from './components/imagesLoader.vue'

const props = withDefaults(defineProps<{ mangaName?: string }>(), { mangaName: '' })
const route = useRoute()
const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()
const { t } = i18n.global

// 先同步路由参数与模式，供子组件读取页码与章节。
browseStore.browseType = 'single'
browseStore.load_route_params(route)

const surfaceRef = ref<HTMLElement | null>(null)
const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)
const page = ref(1)
const intendedPage = ref(Math.max(1, Number(browseStore.page) || 1))
const prefetcher = useReaderPrefetch()

const chapterId = computed(() => Number(route.params.chapterId) || Number(route.query.chapterId) || browseStore.chapterId)
const mangaId = computed(() => Number(route.query.mangaId) || Number(browseStore.mangaId) || 0)
const pageCount = computed(() => Math.max(0, Number(browseStore.pageCount) || 0))
const currentFile = computed(() => browseStore.imagePathList[page.value - 1] || '')
const hasCurrentPage = computed(() => pageCount.value > 0 && page.value >= 1 && page.value <= pageCount.value && Boolean(currentFile.value || browseStore.imagePathList.length > 0))

function clampPage(value: number, count = pageCount.value) {
  if (count <= 0) return 1
  return Math.min(Math.max(1, Math.floor(Number(value) || 1)), count)
}

function prefetchAround(target: number) {
  if (!chapterId.value || pageCount.value <= 0) return
  prefetcher.prefetch((p) => readerStreamPageUrl(chapterId.value, p), target, pageCount.value)
}

function displayPage(next: number, persist = true) {
  page.value = next
  browseStore.page = next
  browseStore.pageImage = browseStore.imagePathList[next - 1] || ''
  browseStore.imageLoaded = true
  const atEnd = next >= pageCount.value
  if (persist) browseStore.schedule_save_latest(atEnd)
  readerUi.setFinished(atEnd)
  prefetchAround(next)
}

function commitPage(target: number, persist = true) {
  const count = pageCount.value
  if (count <= 0) return false
  const next = clampPage(target, count)
  intendedPage.value = next
  displayPage(next, persist)
  return true
}

function goToPage(target: number) {
  return commitPage(target)
}

function beforePage() {
  if (!hasCurrentPage.value) return false
  if (page.value > 1) return goToPage(page.value - 1)
  themeToast.info(t('page.firstPage'))
  return false
}

function nextPage() {
  if (!hasCurrentPage.value) return false
  if (page.value < pageCount.value) return goToPage(page.value + 1)
  readerUi.setFinished(true)
  themeToast.info(t('page.lastPage'))
  return false
}

const {
  handleReaderClick,
  handleReaderPointerDown,
  handleReaderPointerMove,
  handleReaderPointerUp,
  handleReaderPointerCancel,
} = usePagedReaderNavigation({
  previous: beforePage,
  next: nextPage,
  canPrevious: () => hasCurrentPage.value && page.value > 1,
  canNext: () => hasCurrentPage.value && page.value < pageCount.value,
  toggleControls: () => readerUi.toggleChrome(),
  isReversed: () => isReaderNavigationReversed(readerUi.effectiveDirection, Boolean(userConfig.pageTurningReverse)),
  onDoubleTap: () => readerUi.toggleZoom(),
  isZoomed: () => readerUi.zoom > 1,
  onPan: (deltaX, deltaY) => readerUi.panBy(deltaX, deltaY),
})

function onLoaderPage(value: number) {
  const count = pageCount.value
  if (count <= 0) return
  const manifest = readerUi.manifest
  const stillDecompressing = Boolean(manifest && !manifest.complete && manifest.pageCount > count)
  if (stillDecompressing && value < intendedPage.value) {
    displayPage(Math.min(intendedPage.value, count), false)
    return
  }
  commitPage(value)
}

function handleImageLoaded() {
  browseStore.imageLoaded = true
}

function downloadCurrent() {
  if (currentFile.value) void downloadReaderImage(currentFile.value)
}

onMounted(() => {
  void browseStore.load_chapter_list().catch(() => {})
  void browseStore.load_bookmark_list().catch(() => {})
  void browseStore.save_history().catch(() => {})
  // 路由参数与初始页码在加载器返回列表前已恢复。
  const count = pageCount.value
  if (count > 0) commitPage(Math.min(intendedPage.value, count))
})

watch(() => browseStore.imagePathList.length, (length) => {
  if (length <= 0) return
  const target = intendedPage.value
  if (target > length) {
    displayPage(length, false)
    return
  }
  if (target !== page.value) commitPage(target)
})

watch(readerImageStreamOptions, () => {
  if (hasCurrentPage.value) prefetchAround(page.value)
})

watch(() => readerUi.commandSeq, () => {
  const handlers = {
    next: () => nextPage(),
    prev: () => beforePage(),
    first: () => goToPage(1),
    last: () => goToPage(pageCount.value),
    jump: (target: number) => goToPage(target),
  }
  const name = readerUi.commandName as ReaderCommandName
  dispatchReaderCommand(name, readerUi.commandPage, handlers)
})

// 兼容旧阅读器操作事件通道。
watch(() => browseStore.readerActionTick.download, (v, ov) => { if (v > (ov || 0)) downloadCurrent() })
watch(() => browseStore.readerActionTick.jumpToPage, (v, ov) => { if (v > (ov || 0) && browseStore.pendingJumpPage) goToPage(browseStore.pendingJumpPage) })
watch(() => browseStore.readerActionTick.setImageWidth, (v, ov) => { if (v > (ov || 0)) readerUi.openSettings() })
watch(() => browseStore.readerActionTick.beforeChapter, (v, ov) => { if (v > (ov || 0)) actions.prevChapter() })
watch(() => browseStore.readerActionTick.nextChapter, (v, ov) => { if (v > (ov || 0)) actions.nextChapter() })
watch(() => browseStore.readerActionTick.changeChapter, (v, ov) => { if (v > (ov || 0) && browseStore.pendingChangeChapterId) actions.switchChapter(browseStore.pendingChangeChapterId) })
watch(() => browseStore.readerActionTick.toggleDirection, (v, ov) => {
  if (v > (ov || 0)) readerUi.setDirection(readerUi.effectiveDirection === 'rtl' ? 'ltr' : 'rtl')
})

void loaderRef
void surfaceRef
void props
</script>

<style scoped>
.reader-single {
  height: 100%;
}

.reader-surface {
  --reader-drag-x: 0px;
  position: relative;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  touch-action: pan-y;
  -webkit-tap-highlight-color: transparent;
  cursor: default;
}

.single-page-img-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  overflow: hidden;
  translate: var(--reader-drag-x) 0;
  transition: translate 180ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: translate;
}

.reader-surface.is-fit-width,
.reader-surface.is-fit-original {
  overflow-y: auto;
  overflow-x: hidden;
}

.reader-surface.is-fit-original {
  overflow-x: auto;
}

.reader-surface.is-fit-width .single-page-img-box,
.reader-surface.is-fit-original .single-page-img-box {
  height: auto;
  min-height: 100%;
  align-items: flex-start;
  overflow: visible;
}

.reader-surface.is-fit-original .single-page-img-box {
  width: max-content;
  min-width: 100%;
  justify-content: safe center;
}

.reader-surface.is-reader-dragging .single-page-img-box,
.reader-surface.is-reader-resetting .single-page-img-box {
  transition: none;
}

.reader-surface :deep(.reader-page-image.reader-page-fill.is-fit-contain) {
  width: 100%;
  height: 100%;
}

.reader-surface :deep(.reader-page-image.reader-page-fill.is-fit-height) {
  height: 100%;
}

@media (prefers-reduced-motion: reduce) {
  .single-page-img-box {
    transition: none;
  }
}
</style>
