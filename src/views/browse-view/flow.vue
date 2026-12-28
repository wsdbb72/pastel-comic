<template>
  <reader-shell :manga-name="mangaName">
    <div class="reader-mode reader-flow">
      <div
        ref="flowList"
        class="flow-list"
        :style="flowStyle"
        @pointerdown="onPointerDown"
        @click="onFlowClick"
      >
        <div
          v-for="(_, index) in pages"
          :key="index"
          class="flow-page"
          :data-flow-page="index + 1"
          :style="flowPageStyle(index + 1)"
        >
          <reader-page-image
            v-if="shouldMount(index + 1)"
            :chapter-id="chapterId"
            :page="index + 1"
            :file="fileAt(index + 1)"
            :manga-id="mangaId"
            fit="flow"
            :eager="isEager(index + 1)"
            @loaded="onPageLoaded(index + 1, $event)"
            @error="onPageError(index + 1)"
          />
        </div>
      </div>

      <images-loader ref="loaderRef" :key="browseStore.chapterId" @page_change="onLoaderPage" />
    </div>
  </reader-shell>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import i18n from '@/i18n'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore, type ReaderCommandName } from '@/store/reader'
import { readerImageStreamOptions } from '@/utils/reader-image-quality'
import { dispatchReaderCommand, useReaderChapterActions } from './composables/use-reader-chapter'
import { readerStreamPageUrl } from './utils/reader-stream'
import { useReaderPrefetch } from './utils/reader-prefetch'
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

browseStore.browseType = 'flow'
browseStore.load_route_params(route)

const MOUNT_BUFFER = 2
const EAGER_BUFFER = 1

const flowList = ref<HTMLElement | null>(null)
const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)
const prefetcher = useReaderPrefetch()

const chapterId = computed(() => Number(route.params.chapterId) || Number(route.query.chapterId) || browseStore.chapterId)
const mangaId = computed(() => Number(route.query.mangaId) || Number(browseStore.mangaId) || 0)
const pages = computed(() => Array.from({ length: browseStore.imagePathList.length }, (_, index) => index + 1))
const pageCount = computed(() => Math.max(0, Number(browseStore.pageCount) || 0))

const rawInitialPage = Number(browseStore.page)
const intendedPage = ref(Number.isFinite(rawInitialPage) && rawInitialPage >= 1 ? Math.floor(rawInitialPage) : 1)
let initialPageRestored = false

function clampPage(value: number) {
  const count = pageCount.value
  if (count <= 0) return 1
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 1
  return Math.min(Math.max(1, Math.floor(numeric)), count)
}

const initialTarget = pageCount.value > 0 ? clampPage(intendedPage.value) : 1
const currentPage = ref(initialTarget)
const visibleMin = ref(initialTarget)
const visibleMax = ref(initialTarget)
const pageRatios = ref<Record<number, number>>({})
const visibility = new Map<number, boolean>()
const settledPages = new Set<number>()
let observer: IntersectionObserver | null = null
let scrollFrame = 0
let lastScrollY = 0
let observerSyncFrame = 0
let jumpReleaseFrame = 0
let anchorScrollFrame = 0
let isJumping = false
let suppressProgrammaticScroll = false
let pendingJumpSeq = 0
let lastPrefetchedPage = 0

const flowStyle = computed<Record<string, string>>(() => {
  const gap = Math.max(0, Number(readerUi.flowGap) || 0)
  const width = Number(readerUi.flowWidth) > 0
    ? `${Math.min(100, Math.max(40, Number(readerUi.flowWidth)))}%`
    : 'min(100%, 120rem)'
  return {
    width,
    gap: `${gap}px`,
  }
})

function fileAt(page: number) {
  return browseStore.imagePathList[page - 1] || ''
}

function flowPageStyle(page: number): Record<string, string | undefined> {
  const ratio = pageRatios.value[page]
  if (ratio && Number.isFinite(ratio) && ratio > 0) {
    return { aspectRatio: String(ratio) }
  }
  return { minHeight: '48vh' }
}

function isStillDecompressing(count = pageCount.value) {
  const manifest = readerUi.manifest
  const expected = Math.max(count, Number(manifest?.pageCount) || 0)
  return Boolean(manifest && !manifest.complete && expected > count)
}

function getMountWindow() {
  const count = pageCount.value
  if (count <= 0) return { min: 0, max: 0 }
  const center = clampPage(currentPage.value)
  const vMin = clampPage(visibleMin.value)
  const vMax = clampPage(visibleMax.value)
  const visibleAnchored = vMin <= vMax
    && center >= vMin - MOUNT_BUFFER
    && center <= vMax + MOUNT_BUFFER
  const baseMin = visibleAnchored ? Math.min(vMin, center) : center
  const baseMax = visibleAnchored ? Math.max(vMax, center) : center
  return {
    min: Math.max(1, baseMin - MOUNT_BUFFER),
    max: Math.min(count, baseMax + MOUNT_BUFFER),
  }
}

function shouldMount(page: number) {
  if (page < 1 || page > pageCount.value) return false
  const { min, max } = getMountWindow()
  return page >= min && page <= max
}

function isEager(page: number) {
  return Math.abs(page - currentPage.value) <= EAGER_BUFFER
}

function resetMountWindow(target: number) {
  visibility.clear()
  visibleMin.value = target
  visibleMax.value = target
}

function prefetchAround(target: number, force = false) {
  if (!chapterId.value || pageCount.value <= 0) return
  if (!force && lastPrefetchedPage === target) return
  lastPrefetchedPage = target
  prefetcher.prefetch((p) => readerStreamPageUrl(chapterId.value, p), target, pageCount.value)
}

function updateCurrentPageMetadata(next: number, persist: boolean, atEnd: boolean) {
  currentPage.value = next
  browseStore.page = next
  browseStore.pageImage = browseStore.imagePathList[next - 1] || ''
  browseStore.imageLoaded = true
  if (persist) browseStore.schedule_save_latest(atEnd)
  readerUi.setFinished(atEnd)
  prefetchAround(next)
}

function scrollToFlowPage(target: number, smooth = false) {
  const container = flowList.value
  if (!container) return false
  const node = container.querySelector<HTMLElement>(`[data-flow-page="${target}"]`)
  if (!node) return false
  const top = node.getBoundingClientRect().top + window.scrollY
  const reduceMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({
    top: target <= 1 ? 0 : Math.max(0, Math.ceil(top)),
    behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
  })
  lastScrollY = window.scrollY
  return true
}

function suppressScrollForNextFrame() {
  suppressProgrammaticScroll = true
  if (anchorScrollFrame) window.cancelAnimationFrame(anchorScrollFrame)
  anchorScrollFrame = window.requestAnimationFrame(() => {
    anchorScrollFrame = 0
    suppressProgrammaticScroll = false
  })
}

function jumpToPage(target: number, smooth = false, updateIntended = true) {
  const count = pageCount.value
  if (count <= 0) return false
  const next = clampPage(target)
  const distance = Math.abs(next - currentPage.value)
  const useSmooth = smooth && distance <= 2
  if (updateIntended) {
    intendedPage.value = next
    initialPageRestored = true
  }
  const jumpSeq = ++pendingJumpSeq
  isJumping = true
  if (jumpReleaseFrame) {
    window.cancelAnimationFrame(jumpReleaseFrame)
    jumpReleaseFrame = 0
  }
  disconnectObserver()
  resetMountWindow(next)
  updateCurrentPageMetadata(next, true, false)
  void nextTick(() => {
    if (jumpSeq !== pendingJumpSeq) return
    scrollToFlowPage(next, useSmooth)
    jumpReleaseFrame = window.requestAnimationFrame(() => {
      jumpReleaseFrame = 0
      if (jumpSeq !== pendingJumpSeq) return
      if (!useSmooth) {
        suppressScrollForNextFrame()
        scrollToFlowPage(next, false)
      }
      isJumping = false
      observePages()
      syncCompletionAfterLayout()
    })
  })
  return true
}

function tryRestoreInitialPage() {
  const count = pageCount.value
  if (count <= 0 || initialPageRestored) return false
  if (isStillDecompressing(count) && intendedPage.value > count) return false
  const target = clampPage(intendedPage.value)
  intendedPage.value = target
  initialPageRestored = true
  if (target <= 1) {
    resetMountWindow(1)
    updateCurrentPageMetadata(1, false, false)
    void nextTick(() => {
      observePages()
      updatePageFromScroll()
    })
    return true
  }
  return jumpToPage(target, false, false)
}

function nextPage() {
  if (!pageCount.value) return false
  if (currentPage.value < pageCount.value) return jumpToPage(currentPage.value + 1, true)
  readerUi.setFinished(true)
  themeToast.info(t('page.lastPage'))
  return false
}

function beforePage() {
  if (!pageCount.value) return false
  if (currentPage.value > 1) return jumpToPage(currentPage.value - 1, true)
  themeToast.info(t('page.firstPage'))
  return false
}

function onLoaderPage(_value: number) {
  if (pageCount.value <= 0) return
  if (!tryRestoreInitialPage()) {
    void nextTick(() => updatePageFromScroll())
  }
}

function syncCompletionAfterLayout() {
  if (isJumping || pageCount.value <= 0) return
  const scrollInfo = getScrollInfo()
  if (scrollInfo.maxScroll === 0) {
    updatePageFromScroll()
    return
  }
  const atEnd = !isStillDecompressing() && scrollInfo.nearBottom && currentPage.value >= pageCount.value
  if (atEnd !== readerUi.finished) {
    updateCurrentPageMetadata(currentPage.value, atEnd, atEnd)
  } else if (atEnd) {
    browseStore.schedule_save_latest(true)
  }
}

function onPageLoaded(page: number, info: { naturalWidth: number; naturalHeight: number }) {
  settledPages.add(page)
  let anchorNode: HTMLElement | null = null
  let anchorTopBefore = 0
  if (info.naturalWidth && info.naturalHeight) {
    const ratio = info.naturalWidth / info.naturalHeight
    if (Number.isFinite(ratio) && ratio > 0 && pageRatios.value[page] !== ratio) {
      if (page < currentPage.value && flowList.value) {
        anchorNode = flowList.value.querySelector<HTMLElement>(`[data-flow-page="${currentPage.value}"]`)
        if (anchorNode) anchorTopBefore = anchorNode.getBoundingClientRect().top
      }
      pageRatios.value = { ...pageRatios.value, [page]: ratio }
    }
  }
  void nextTick(() => {
    if (anchorNode && !isJumping) {
      const delta = anchorNode.getBoundingClientRect().top - anchorTopBefore
      if (Math.abs(delta) > 1) {
        suppressScrollForNextFrame()
        window.scrollBy(0, delta)
        lastScrollY = window.scrollY
      }
    }
    syncCompletionAfterLayout()
  })
}

function onPageError(page: number) {
  settledPages.add(page)
  void nextTick(() => syncCompletionAfterLayout())
}

function updateVisibleRange() {
  let min = Number.POSITIVE_INFINITY
  let max = 0
  for (const [page, visible] of visibility) {
    if (!visible || page > pageCount.value) continue
    min = Math.min(min, page)
    max = Math.max(max, page)
  }
  if (max >= min) {
    visibleMin.value = min
    visibleMax.value = max
  }
}

function disconnectObserver() {
  observer?.disconnect()
  observer = null
}

function observePages() {
  if (isJumping) return
  disconnectObserver()
  const container = flowList.value
  if (!container || typeof IntersectionObserver === 'undefined') return
  const existing = new Set<number>()
  for (const key of visibility.keys()) existing.add(key)
  observer = new IntersectionObserver((entries) => {
    if (isJumping) return
    for (const entry of entries) {
      const node = entry.target as HTMLElement
      const page = Number(node.dataset.flowPage)
      if (!Number.isFinite(page) || page <= 0) continue
      visibility.set(page, entry.isIntersecting)
    }
    updateVisibleRange()
  }, { root: null, rootMargin: '60% 0px 60% 0px', threshold: 0 })
  container.querySelectorAll<HTMLElement>('.flow-page').forEach((node) => {
    const page = Number(node.dataset.flowPage)
    if (Number.isFinite(page) && page > 0) {
      if (!existing.has(page)) visibility.set(page, false)
      observer?.observe(node)
    }
  })
  updateVisibleRange()
}

function getScrollInfo() {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  const y = window.scrollY
  const hasPages = pageCount.value > 0
  const shortChapterReady = hasPages
    && maxScroll === 0
    && !isStillDecompressing()
    && settledPages.has(pageCount.value)
  const atBottom = hasPages && (maxScroll > 0 ? y >= maxScroll - 4 : shortChapterReady)
  const nearBottom = hasPages && (maxScroll > 0 ? y >= maxScroll - 180 : shortChapterReady)
  return { y, maxScroll, atBottom, nearBottom }
}

function updatePageFromScroll() {
  if (isJumping) return
  const container = flowList.value
  if (!container || pageCount.value <= 0) return
  const nodes = container.querySelectorAll<HTMLElement>('.flow-page')
  let page = currentPage.value
  for (const node of nodes) {
    const rect = node.getBoundingClientRect()
    if (rect.bottom > 2) {
      page = Number(node.dataset.flowPage) || page
      break
    }
  }
  const scrollInfo = getScrollInfo()
  if (scrollInfo.atBottom) page = pageCount.value
  const next = clampPage(page)
  const atEnd = !isStillDecompressing() && scrollInfo.nearBottom && next >= pageCount.value
  if (next !== currentPage.value || atEnd !== readerUi.finished) {
    updateCurrentPageMetadata(next, true, atEnd)
  } else if (atEnd) {
    browseStore.schedule_save_latest(true)
  }
}

function handleScroll() {
  if (isJumping || suppressProgrammaticScroll || scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
    if (isJumping || suppressProgrammaticScroll) return
    const y = window.scrollY
    const delta = Math.abs(y - lastScrollY)
    if (y <= 2 && lastScrollY > 24) {
      readerUi.toggleChrome(true)
    } else if (delta > 16 && readerUi.chromeVisible) {
      readerUi.hideChrome()
    }
    lastScrollY = y
    updatePageFromScroll()
  })
}

function handleResize() {
  if (isJumping) return
  updatePageFromScroll()
}

let pointerStartX = 0
let pointerStartY = 0
let pointerStartTime = 0

function onPointerDown(event: PointerEvent) {
  if (!event.isPrimary) return
  pointerStartX = event.clientX
  pointerStartY = event.clientY
  pointerStartTime = Date.now()
}

function onFlowClick(event: MouseEvent) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest('button, a, input, select, textarea, [role="button"], [role="slider"]')) return
  const moved = Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY)
  if (pointerStartTime > 0 && (moved > 12 || Date.now() - pointerStartTime > 460)) return
  const surface = event.currentTarget
  if (!(surface instanceof HTMLElement)) return
  const bounds = surface.getBoundingClientRect()
  if (!bounds.width) return
  const ratio = (event.clientX - bounds.left) / bounds.width
  if (ratio > 0.3 && ratio < 0.7) {
    readerUi.toggleChrome()
  }
}

function downloadCurrent() {
  const file = browseStore.imagePathList[currentPage.value - 1]
  if (file) void downloadReaderImage(file)
}

onMounted(() => {
  void browseStore.load_chapter_list().catch(() => {})
  void browseStore.load_bookmark_list().catch(() => {})
  void browseStore.save_history().catch(() => {})
  lastScrollY = window.scrollY
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('resize', handleResize, { passive: true })
  if (pageCount.value > 0) {
    tryRestoreInitialPage()
  } else {
    void nextTick(observePages)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', handleResize)
  if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
  if (observerSyncFrame) window.cancelAnimationFrame(observerSyncFrame)
  if (jumpReleaseFrame) window.cancelAnimationFrame(jumpReleaseFrame)
  if (anchorScrollFrame) window.cancelAnimationFrame(anchorScrollFrame)
  disconnectObserver()
  visibility.clear()
  settledPages.clear()
  prefetcher.cancel()
})

watch(() => browseStore.imagePathList.length, async (length) => {
  if (length <= 0) return
  const restored = tryRestoreInitialPage()
  await nextTick()
  if (!restored && !isJumping) {
    observePages()
    updatePageFromScroll()
  }
})

watch(() => readerUi.compressing, (compressing) => {
  if (compressing || pageCount.value <= 0) return
  if (!tryRestoreInitialPage()) {
    void nextTick(() => updatePageFromScroll())
  }
})

watch(pageCount, async () => {
  if (observerSyncFrame) window.cancelAnimationFrame(observerSyncFrame)
  observerSyncFrame = window.requestAnimationFrame(() => {
    observerSyncFrame = 0
    void nextTick(observePages)
  })
})

watch(readerImageStreamOptions, () => {
  if (pageCount.value > 0) prefetchAround(currentPage.value, true)
})

watch(() => readerUi.commandSeq, () => {
  const handlers = {
    next: () => nextPage(),
    prev: () => beforePage(),
    first: () => jumpToPage(1, true),
    last: () => jumpToPage(pageCount.value, true),
    jump: (target: number) => jumpToPage(target, true),
  }
  dispatchReaderCommand(readerUi.commandName as ReaderCommandName, readerUi.commandPage, handlers)
})

watch(() => browseStore.readerActionTick.download, (v, ov) => { if (v > (ov || 0)) downloadCurrent() })
watch(() => browseStore.readerActionTick.jumpToPage, (v, ov) => { if (v > (ov || 0) && browseStore.pendingJumpPage) jumpToPage(browseStore.pendingJumpPage, true) })
watch(() => browseStore.readerActionTick.setImageWidth, (v, ov) => { if (v > (ov || 0)) readerUi.openSettings() })
watch(() => browseStore.readerActionTick.beforeChapter, (v, ov) => { if (v > (ov || 0)) actions.prevChapter() })
watch(() => browseStore.readerActionTick.nextChapter, (v, ov) => { if (v > (ov || 0)) actions.nextChapter() })
watch(() => browseStore.readerActionTick.changeChapter, (v, ov) => { if (v > (ov || 0) && browseStore.pendingChangeChapterId) actions.switchChapter(browseStore.pendingChangeChapterId) })
watch(() => browseStore.readerActionTick.toggleDirection, (v, ov) => {
  if (v > (ov || 0)) readerUi.setDirection(readerUi.effectiveDirection === 'rtl' ? 'ltr' : 'rtl')
})

void loaderRef
void props
</script>

<style scoped>
.reader-flow {
  min-height: calc(100vh - var(--reader-top-inset, 0px));
  padding: 0 0 calc(10rem + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}

.flow-list {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  margin: 0 auto;
  padding-top: calc(env(safe-area-inset-top, 0px) + 0.6rem);
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.flow-page {
  position: relative;
  width: 100%;
  overflow: hidden;
  background: var(--reader-page-placeholder);
}

.flow-page :deep(.reader-page-image.is-fit-flow) {
  width: 100%;
  min-height: 0;
}
</style>
