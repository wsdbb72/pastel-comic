<template>
  <reader-shell :manga-name="mangaName">
    <div class="reader-mode reader-double">
      <div
        ref="surfaceRef"
        class="reader-surface double-scroll"
        :class="{
          'is-zoomed': readerUi.zoom > 1,
          'is-fit-width': readerUi.fit === 'width',
          'is-fit-height': readerUi.fit === 'height',
          'is-fit-original': readerUi.fit === 'original',
        }"
        @click="handleReaderClick"
        @dblclick="readerUi.toggleZoom()"
        @pointerdown="handleReaderPointerDown"
        @pointermove="handleReaderPointerMove"
        @pointerup="handleReaderPointerUp"
        @pointercancel="handleReaderPointerCancel"
      >
        <div class="double-page-img-box" :class="{ 'is-rtl': isRtl, 'is-single': !hasSecondPage }">
          <div v-if="hasCurrentPage" class="double-page-slot">
            <reader-page-image
              :chapter-id="chapterId"
              :page="firstSourcePage"
              :file="firstFile"
              :manga-id="mangaId"
              :fit="readerUi.fit"
              container-class="reader-page-fill"
              :eager="true"
              @loaded="handleImageLoaded"
            />
          </div>
          <div v-if="hasCurrentPage && hasSecondPage" class="double-page-slot">
            <reader-page-image
              :chapter-id="chapterId"
              :page="secondSourcePage"
              :file="secondFile"
              :manga-id="mangaId"
              :fit="readerUi.fit"
              container-class="reader-page-fill"
              :eager="true"
              @loaded="handleImageLoaded"
            />
          </div>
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
import { readerImageStreamOptions } from '@/utils/reader-image-quality'
import { usePagedReaderNavigation } from './composables/use-paged-reader-navigation'
import { dispatchReaderCommand, useReaderChapterActions } from './composables/use-reader-chapter'
import { isReaderNavigationReversed, readerStreamPageUrl } from './utils/reader-stream'
import { readerPrefetchPages, useReaderPrefetch } from './utils/reader-prefetch'
import { downloadReaderImage } from './utils/reader-image'
import { themeToast } from '@/views/composables/use-theme-toast'
import ReaderShell from './components/reader/reader-shell.vue'
import ReaderPageImage from './components/reader/reader-page-image.vue'
import ImagesLoader from './components/imagesLoader.vue'

defineOptions({ name: 'DoubleReader' })
const props = withDefaults(defineProps<{ mangaName?: string }>(), { mangaName: '' })
const route = useRoute()
const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()
const { t } = i18n.global

browseStore.browseType = 'double'
browseStore.load_route_params(route)

const surfaceRef = ref<HTMLElement | null>(null)
const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)
const page = ref(1)
const intendedPage = ref(Math.max(1, Number(browseStore.page) || 1))
const prefetcher = useReaderPrefetch()

const chapterId = computed(() => Number(route.params.chapterId) || Number(route.query.chapterId) || browseStore.chapterId)
const mangaId = computed(() => Number(route.query.mangaId) || Number(browseStore.mangaId) || 0)
const sourceCount = computed(() => browseStore.imagePathList.length)
const stillDecompressing = computed(() => {
  const manifest = readerUi.manifest
  return manifest && !manifest.complete && manifest.pageCount > sourceCount.value
})
const pageCount = computed(() => Math.max(0, Number(browseStore.pageCount) || 0))
const isRtl = computed(() => readerUi.effectiveDirection === 'rtl')

const removeFirst = computed(() => Boolean(browseStore.readerFlags.removeFirst))

function spreadSourceRange(spread: number): [number, number] {
  if (removeFirst.value) {
    if (spread <= 1) return [1, 0]
    const first = (spread - 1) * 2
    return [first, first + 1]
  }
  const first = (spread - 1) * 2 + 1
  return [first, first + 1]
}

const currentRange = computed(() => spreadSourceRange(page.value))
const firstSourcePage = computed(() => currentRange.value[0])
const secondSourcePage = computed(() => currentRange.value[1])
const firstFile = computed(() => browseStore.imagePathList[firstSourcePage.value - 1] || '')
const secondFile = computed(() => (secondSourcePage.value > 0 ? browseStore.imagePathList[secondSourcePage.value - 1] || '' : ''))
const hasSecondPage = computed(() => secondSourcePage.value > 0 && secondSourcePage.value <= sourceCount.value)
const hasCurrentPage = computed(() => pageCount.value > 0 && page.value >= 1 && page.value <= pageCount.value && firstSourcePage.value <= sourceCount.value)

function clampPage(value: number, count = pageCount.value) {
  if (count <= 0) return 1
  return Math.min(Math.max(1, Math.floor(Number(value) || 1)), count)
}

function prefetchAround(target: number) {
  const total = pageCount.value
  if (!chapterId.value || total <= 0) return
  const spreads = readerPrefetchPages(target, total, 3, 1)
  const pages = [...new Set(spreads.flatMap((spread) => {
    const [first, second] = spreadSourceRange(spread)
    return second > 0 ? [first, second] : [first]
  }))].filter((sourcePage) => sourcePage >= 1 && sourcePage <= sourceCount.value)
  prefetcher.prefetchList(pages, (sourcePage) => readerStreamPageUrl(chapterId.value, sourcePage))
}

function displayPage(next: number, persist = true) {
  page.value = next
  browseStore.page = next
  const [first] = spreadSourceRange(next)
  browseStore.pageImage = browseStore.imagePathList[first - 1] || ''
  browseStore.imageLoaded = true
  const atEnd = !stillDecompressing.value && next >= pageCount.value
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
  // 部分解压时 loader 回传的是暂时可见的跨页，保留原目标直到对应原图就绪。
  const target = Math.max(value, intendedPage.value)
  if (stillDecompressing.value && target > count) {
    displayPage(count, false)
    return
  }
  commitPage(target)
}

function handleImageLoaded() {
  browseStore.imageLoaded = true
}

function downloadCurrent() {
  if (!browseStore.imageLoaded) return
  const index = (browseStore.page - 1) * 2
  const files = new Set(browseStore.imagePathList.slice(index, index + 2).filter(Boolean))
  for (const file of files) void downloadReaderImage(file)
}

onMounted(() => {
  void browseStore.load_chapter_list().catch(() => {})
  void browseStore.load_bookmark_list().catch(() => {})
  void browseStore.save_history().catch(() => {})
  const count = pageCount.value
  if (count > 0) commitPage(Math.min(intendedPage.value, count))
})

watch(() => browseStore.imagePathList.length, (length) => {
  const count = pageCount.value
  if (count <= 0) return
  const target = intendedPage.value
  if (target > count) {
    displayPage(count, false)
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
  dispatchReaderCommand(readerUi.commandName as ReaderCommandName, readerUi.commandPage, handlers)
})

watch(() => browseStore.readerActionTick.download, (v, ov) => { if (v > (ov || 0)) downloadCurrent() })
watch(() => browseStore.readerActionTick.jumpToPage, (v, ov) => { if (v > (ov || 0) && browseStore.pendingJumpPage) goToPage(browseStore.pendingJumpPage) })
watch(() => browseStore.readerActionTick.setImageWidth, (v, ov) => { if (v > (ov || 0)) readerUi.openSettings() })
watch(() => browseStore.readerActionTick.beforeChapter, (v, ov) => { if (v > (ov || 0)) actions.prevChapter() })
watch(() => browseStore.readerActionTick.nextChapter, (v, ov) => { if (v > (ov || 0)) actions.nextChapter() })
watch(() => browseStore.readerActionTick.changeChapter, (v, ov) => { if (v > (ov || 0) && browseStore.pendingChangeChapterId) actions.switchChapter(browseStore.pendingChangeChapterId) })
watch(() => browseStore.readerActionTick.toggleDirection, (v, ov) => {
  if (v > (ov || 0)) {
    const next = readerUi.effectiveDirection === 'rtl' ? 'ltr' : 'rtl'
    readerUi.setDirection(next)
    browseStore.readerFlags.direction = next === 'rtl'
  }
})
watch(() => browseStore.readerActionTick.toggleRemoveFirst, (v, ov) => {
  if (v > (ov || 0)) {
    browseStore.readerFlags.removeFirst = !browseStore.readerFlags.removeFirst
    commitPage(clampPage(page.value), false)
  }
})

void props
</script>

<style scoped>
.reader-double {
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
}

.double-page-img-box {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  width: 100%;
  height: 100%;
  padding: 0 0.4rem;
  box-sizing: border-box;
  overflow: hidden;
  translate: var(--reader-drag-x) 0;
  transition: translate 180ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: translate;
}

.double-page-img-box.is-rtl {
  flex-direction: row-reverse;
}

.double-page-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.double-page-img-box.is-single .double-page-slot {
  flex: 0 1 min(100%, 60rem);
}

.reader-surface.is-fit-width,
.reader-surface.is-fit-original {
  overflow-y: auto;
  overflow-x: hidden;
}

.reader-surface.is-fit-original {
  overflow-x: auto;
}

.reader-surface.is-fit-width .double-page-img-box,
.reader-surface.is-fit-original .double-page-img-box {
  height: auto;
  min-height: 100%;
  align-items: flex-start;
  overflow: visible;
}

.reader-surface.is-fit-width .double-page-slot,
.reader-surface.is-fit-original .double-page-slot {
  height: auto;
  align-items: flex-start;
  overflow: visible;
}

.reader-surface.is-fit-original .double-page-img-box {
  width: max-content;
  min-width: 100%;
  justify-content: safe center;
}

.reader-surface.is-fit-original .double-page-slot {
  flex: 0 0 auto;
}

.double-page-slot :deep(.reader-page-image.reader-page-fill.is-fit-contain) {
  width: 100%;
  height: 100%;
}

.double-page-slot :deep(.reader-page-image.reader-page-fill.is-fit-height) {
  height: 100%;
}

.reader-surface.is-reader-dragging .double-page-img-box,
.reader-surface.is-reader-resetting .double-page-img-box {
  transition: none;
}

@media (max-width: 767px) {
  .double-page-img-box {
    gap: 0.15rem;
    padding: 0 0.15rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .double-page-img-box {
    transition: none;
  }
}
</style>
