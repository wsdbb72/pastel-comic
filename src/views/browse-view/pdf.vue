<template>
  <reader-shell :manga-name="mangaName">
    <div class="reader-mode reader-pdf">
      <div
        ref="pdfScrollRef"
        class="pdf-scroll"
        :style="pdfContentStyle"
        @pointerdown="onPointerDown"
        @click="onPdfClick"
        @scroll.passive="onPdfScroll"
      >
        <VuePdfEmbed
          v-if="browseStore.pdfPath"
          annotation-layer
          text-layer
          :source="browseStore.pdfPath"
          @loaded="onDocumentLoaded"
        />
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
import { dispatchReaderCommand, useReaderChapterActions } from './composables/use-reader-chapter'
import { themeToast } from '@/views/composables/use-theme-toast'
import ReaderShell from './components/reader/reader-shell.vue'
import ImagesLoader from './components/imagesLoader.vue'
import VuePdfEmbed from 'vue-pdf-embed'
import 'vue-pdf-embed/dist/styles/annotationLayer.css'
import 'vue-pdf-embed/dist/styles/textLayer.css'

const props = withDefaults(defineProps<{ mangaName?: string }>(), { mangaName: '' })
const route = useRoute()
const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()
const { t } = i18n.global

browseStore.browseType = 'pdfView'
browseStore.load_route_params(route)

const pdfScrollRef = ref<HTMLElement | null>(null)
const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)
const currentPage = ref(Math.max(1, Number(browseStore.page) || 1))
const totalPages = ref(0)

let pointerStartX = 0
let pointerStartY = 0
let pointerStartTime = 0
let scrollFrame = 0

const pdfContentStyle = computed<Record<string, string>>(() => ({
  transform: `translate3d(${readerUi.panX}px, ${readerUi.panY}px, 0) scale(${readerUi.zoom})`,
  transformOrigin: 'center top',
}))

function getPageNodes() {
  const container = pdfScrollRef.value
  if (!container) return [] as HTMLElement[]
  return Array.from(container.querySelectorAll<HTMLElement>('.vue-pdf-embed__page'))
}

function effectivePageCount() {
  return Math.max(totalPages.value, getPageNodes().length, Number(readerUi.pdfPageCount) || 0, 1)
}

function clampPage(value: number) {
  return Math.min(Math.max(1, Math.floor(Number(value) || 1)), effectivePageCount())
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scrollToPdfPage(target: number, smooth = true) {
  const container = pdfScrollRef.value
  if (!container) return false
  const nodes = getPageNodes()
  const index = target - 1
  const behavior: ScrollBehavior = smooth && !prefersReducedMotion() ? 'smooth' : 'auto'
  if (nodes[index]) {
    const zoom = Math.max(1, Number(readerUi.zoom) || 1)
    const containerRect = container.getBoundingClientRect()
    const nodeRect = nodes[index].getBoundingClientRect()
    const top = Math.max(0, container.scrollTop + (nodeRect.top - containerRect.top) / zoom - 4)
    container.scrollTo({ top, behavior })
    return true
  }
  if (target <= 1) {
    container.scrollTo({ top: 0, behavior })
    return true
  }
  if (target >= effectivePageCount()) {
    container.scrollTo({ top: container.scrollHeight, behavior })
    return true
  }
  return false
}

function scrollPdfByStep(direction: 1 | -1) {
  const container = pdfScrollRef.value
  if (!container) return
  const step = Math.max(240, container.clientHeight * 0.82)
  container.scrollBy({
    top: step * direction,
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  })
}

function goToPage(target: number, smooth = true) {
  const count = effectivePageCount()
  const next = clampPage(target)
  currentPage.value = next
  browseStore.page = next
  const atEnd = count > 1 && next >= count
  readerUi.setFinished(atEnd)
  scrollToPdfPage(next, smooth)
}

function nextPage() {
  const count = effectivePageCount()
  if (count <= 1) {
    scrollPdfByStep(1)
    return
  }
  if (currentPage.value < count) {
    goToPage(currentPage.value + 1)
    return
  }
  readerUi.setFinished(true)
  themeToast.info(t('page.lastPage'))
}

function prevPage() {
  const count = effectivePageCount()
  if (count <= 1) {
    scrollPdfByStep(-1)
    return
  }
  if (currentPage.value > 1) {
    goToPage(currentPage.value - 1)
    return
  }
  themeToast.info(t('page.firstPage'))
}

function syncCurrentPageFromScroll() {
  const container = pdfScrollRef.value
  if (!container) return
  const nodes = getPageNodes()
  if (!nodes.length) return
  const containerRect = container.getBoundingClientRect()
  const anchorY = containerRect.top + containerRect.height * 0.25
  let active = 1
  for (let i = 0; i < nodes.length; i++) {
    const rect = nodes[i].getBoundingClientRect()
    if (rect.bottom > anchorY) {
      active = i + 1
      break
    }
    active = i + 1
  }
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  if (maxScroll > 0 && container.scrollTop >= maxScroll - 4) {
    active = effectivePageCount()
  }
  if (active !== currentPage.value) {
    currentPage.value = active
    browseStore.page = active
  }
  const atEnd = effectivePageCount() > 1 && maxScroll > 0 && container.scrollTop >= maxScroll - 120
  readerUi.setFinished(atEnd)
}

function onPdfScroll() {
  if (scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
    syncCurrentPageFromScroll()
  })
}

function onPointerDown(event: PointerEvent) {
  if (!event.isPrimary) return
  pointerStartX = event.clientX
  pointerStartY = event.clientY
  pointerStartTime = Date.now()
}

function onPdfClick(event: MouseEvent) {
  if (event.button !== 0) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('a, button, input, select, textarea, [role="button"], [role="slider"]')) return
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed) return
  const moved = Math.hypot(event.clientX - pointerStartX, event.clientY - pointerStartY)
  if (pointerStartTime > 0 && (moved > 12 || Date.now() - pointerStartTime > 460)) return
  readerUi.toggleChrome()
}

function onDocumentLoaded(pdf?: { numPages?: number }) {
  const numPages = Math.max(0, Number(pdf?.numPages) || 0)
  totalPages.value = numPages
  readerUi.setPdfPageCount(numPages)
  browseStore.imageLoaded = true
  readerUi.setLoading('compressed')
  readerUi.setFinished(false)
  if (currentPage.value > 1 && numPages > 1) {
    const target = clampPage(currentPage.value)
    void nextTick(() => scrollToPdfPage(target, false))
  }
}

function onLoaderPage(value: number) {
  const page = Math.max(1, Math.floor(Number(value) || 1))
  currentPage.value = page
  browseStore.page = page
  browseStore.imageLoaded = true
  readerUi.setFinished(false)
}

onMounted(() => {
  void browseStore.load_chapter_list().catch(() => {})
  void browseStore.load_bookmark_list().catch(() => {})
  void browseStore.save_history().catch(() => {})
  readerUi.setFinished(false)
})

onBeforeUnmount(() => {
  if (scrollFrame) {
    window.cancelAnimationFrame(scrollFrame)
    scrollFrame = 0
  }
  readerUi.setPdfPageCount(0)
})

watch(() => readerUi.commandSeq, () => {
  const handlers = {
    next: () => nextPage(),
    prev: () => prevPage(),
    first: () => goToPage(1),
    last: () => goToPage(effectivePageCount()),
    jump: (target: number) => goToPage(target),
  }
  dispatchReaderCommand(readerUi.commandName as ReaderCommandName, readerUi.commandPage, handlers)
})

watch(() => browseStore.readerActionTick.jumpToPage, (v, ov) => { if (v > (ov || 0) && browseStore.pendingJumpPage) goToPage(browseStore.pendingJumpPage) })
watch(() => browseStore.readerActionTick.setImageWidth, (v, ov) => { if (v > (ov || 0)) readerUi.openSettings() })
watch(() => browseStore.readerActionTick.beforeChapter, (v, ov) => { if (v > (ov || 0)) actions.prevChapter() })
watch(() => browseStore.readerActionTick.nextChapter, (v, ov) => { if (v > (ov || 0)) actions.nextChapter() })
watch(() => browseStore.readerActionTick.changeChapter, (v, ov) => { if (v > (ov || 0) && browseStore.pendingChangeChapterId) actions.switchChapter(browseStore.pendingChangeChapterId) })

void props
void loaderRef
</script>

<style scoped>
.reader-pdf {
  height: 100%;
  overflow: hidden;
}

.pdf-scroll {
  width: 100%;
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 0 8rem;
  box-sizing: border-box;
  transition: transform 0.18s ease;
}

.pdf-scroll :deep(canvas) {
  display: block;
  max-width: 100%;
  height: auto !important;
  margin: 0 auto 1.2rem;
  border-radius: 0.4rem;
  background: #fff;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.08);
}

@media (prefers-reduced-motion: reduce) {
  .pdf-scroll {
    transition: none;
  }
}
</style>
