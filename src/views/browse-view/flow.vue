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
            :eager="true"
            @loaded="onPageLoaded(index + 1, $event)"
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

const flowList = ref<HTMLElement | null>(null)
const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)
const prefetcher = useReaderPrefetch()

const currentPage = ref(1)
const intendedPage = ref(Math.max(1, Number(browseStore.page) || 1))
let initialPageRestored = intendedPage.value <= 1

const visibleMin = ref(1)
const visibleMax = ref(2)
const pageRatios = ref<Record<number, number>>({})
const visibility = new Map<number, boolean>()
let observer: IntersectionObserver | null = null
let scrollFrame = 0
let lastScrollY = 0
let observerSyncFrame = 0

const chapterId = computed(() => Number(route.params.chapterId) || Number(route.query.chapterId) || browseStore.chapterId)
const mangaId = computed(() => Number(route.query.mangaId) || Number(browseStore.mangaId) || 0)
const pages = computed(() => Array.from({ length: browseStore.imagePathList.length }, (_, index) => index + 1))
const pageCount = computed(() => Math.max(0, Number(browseStore.pageCount) || 0))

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

function shouldMount(page: number) {
  if (page < 1 || page > pageCount.value) return false
  const center = currentPage.value
  const rangeMin = Math.max(1, Math.min(visibleMin.value, center) - 2)
  const rangeMax = Math.min(pageCount.value, Math.max(visibleMax.value, center) + 2)
  return page >= rangeMin && page <= rangeMax
}

function clampPage(value: number) {
  const count = pageCount.value
  if (count <= 0) return 1
  return Math.min(Math.max(1, Math.floor(Number(value) || 1)), count)
}

function prefetchAround(target: number) {
  if (!chapterId.value || pageCount.value <= 0) return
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
    top: Math.max(0, top - 2),
    behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
  })
  lastScrollY = window.scrollY
  return true
}

function jumpToPage(target: number, smooth = false, updateIntended = true) {
  const count = pageCount.value
  if (count <= 0) return false
  const next = clampPage(target)
  if (updateIntended) {
    intendedPage.value = next
    initialPageRestored = true
  }
  updateCurrentPageMetadata(next, true, false)
  void nextTick(() => {
    scrollToFlowPage(next, smooth)
  })
  return true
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

function onLoaderPage(value: number) {
  const count = pageCount.value
  if (count <= 0) return
  const manifest = readerUi.manifest
  const expected = Math.max(pageCount.value, Number(manifest?.pageCount) || 0)
  const stillDecompressing = Boolean(manifest && !manifest.complete && expected > count)

  if (!initialPageRestored) {
    if (stillDecompressing && intendedPage.value > count) return
    if (intendedPage.value <= count) {
      initialPageRestored = true
      jumpToPage(intendedPage.value, false, false)
    }
    return
  }

  if (stillDecompressing && value < intendedPage.value) return
  if (value >= 1 && value <= count && value !== currentPage.value && !initialPageRestored) {
    jumpToPage(value, false, false)
  }
}

function onPageLoaded(page: number, info: { naturalWidth: number; naturalHeight: number }) {
  if (!info.naturalWidth || !info.naturalHeight) return
  const ratio = info.naturalWidth / info.naturalHeight
  if (!Number.isFinite(ratio) || ratio <= 0) return
  if (pageRatios.value[page] === ratio) return
  pageRatios.value = { ...pageRatios.value, [page]: ratio }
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
  disconnectObserver()
  const container = flowList.value
  if (!container || typeof IntersectionObserver === 'undefined') return
  const existing = new Set<number>()
  for (const key of visibility.keys()) existing.add(key)
  observer = new IntersectionObserver((entries) => {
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
  const atBottom = maxScroll > 0 && y >= maxScroll - 4
  const nearBottom = maxScroll > 0 && y >= maxScroll - 180
  return { y, maxScroll, atBottom, nearBottom }
}

function updatePageFromScroll() {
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
  const atEnd = scrollInfo.nearBottom && next >= pageCount.value
  if (next !== currentPage.value || atEnd !== readerUi.finished) {
    updateCurrentPageMetadata(next, true, atEnd)
  } else if (scrollInfo.nearBottom) {
    browseStore.schedule_save_latest(true)
  }
}

function handleScroll() {
  if (scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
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
  void nextTick(observePages)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
  if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
  if (observerSyncFrame) window.cancelAnimationFrame(observerSyncFrame)
  disconnectObserver()
  visibility.clear()
  prefetcher.cancel()
})

watch(() => browseStore.imagePathList.length, async (length) => {
  if (length <= 0) return
  await nextTick()
  observePages()
  if (!initialPageRestored && intendedPage.value <= pageCount.value) {
    initialPageRestored = true
    jumpToPage(intendedPage.value, false, false)
  } else if (initialPageRestored && intendedPage.value <= pageCount.value && currentPage.value !== intendedPage.value && readerUi.manifest && !readerUi.manifest.complete) {
    // 解压过程中列表逐步增长时保持已跳转的页码不被打断。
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
  if (pageCount.value > 0) prefetchAround(currentPage.value)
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
