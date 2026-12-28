import { inject, nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { globalData } from '@/store'

export const READER_BODY_CLASS_KEY = 'reader-body-class'

export interface FlowReaderOptions {
  /** Selector of each image element inside the root, e.g. `.ta-flow-img`. */
  imgSelector: string
  /** Reactive length source (e.g. computed images.length) to re-observe on changes. */
  filesLength: () => number
  /** Optional class of the scroll container element. Auto-injected if omitted. */
  scrollRootClass?: string
}

/**
 * Shared IntersectionObserver logic for `flow` reader across all themes.
 * - Tracks the most visible image and syncs `globalData.page`.
 * - Watches `globalData.page` (external changes) and scrolls to the target image.
 */
export function useFlowReader(rootEl: Ref<HTMLElement | null>, options: FlowReaderOptions) {
  const injectedClass = inject<string | undefined>(READER_BODY_CLASS_KEY, undefined)
  const scrollRootClass = options.scrollRootClass || injectedClass || ''

  let observer: IntersectionObserver | null = null
  let mutationObserver: MutationObserver | null = null
  let observedEls: HTMLElement[] = []
  let observedRoot: HTMLElement | null = null
  let updatingFromScroll = false
  let lastScrollPage = -1
  let reobserveScheduled = false
  let disposed = false

  function getScrollRoot() {
    if (!rootEl.value) return null
    return scrollRootClass && rootEl.value.closest(`.${scrollRootClass}`)
      ? (rootEl.value.closest(`.${scrollRootClass}`) as HTMLElement | null)
      : null
  }

  function queryElements() {
    if (!rootEl.value) return []
    return Array.from(rootEl.value.querySelectorAll<HTMLElement>(options.imgSelector))
  }

  function hasObservedTargetsChanged(els: HTMLElement[], scrollRoot: HTMLElement | null) {
    if (scrollRoot !== observedRoot || els.length !== observedEls.length) return true
    for (let i = 0; i < els.length; i++) {
      if (els[i] !== observedEls[i]) return true
    }
    return false
  }

  function setupObserver() {
    observer?.disconnect()
    observer = null
    observedEls = []
    observedRoot = null
    lastScrollPage = -1
    if (!rootEl.value) return
    const els = queryElements()
    if (!els.length) return

    const scrollRoot = getScrollRoot()
    observedEls = els
    observedRoot = scrollRoot

    observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1
        let bestRatio = 0
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const rawIdx = (e.target as HTMLElement).dataset.idx
          const idx = rawIdx !== undefined && rawIdx !== '' ? Number(rawIdx) : -1
          if (!Number.isFinite(idx) || idx < 0) continue
          if (e.intersectionRatio > bestRatio) {
            bestRatio = e.intersectionRatio
            bestIdx = idx
          }
        }
        if (bestIdx >= 0 && bestIdx !== lastScrollPage) {
          lastScrollPage = bestIdx
          updatingFromScroll = true
          globalData.page = bestIdx
          queueMicrotask(() => {
            updatingFromScroll = false
          })
        }
      },
      { root: scrollRoot, threshold: [0.2, 0.4, 0.6, 0.8] }
    )
    for (const el of els) observer.observe(el)
  }

  function scheduleReobserve(force = false) {
    if (reobserveScheduled && !force) return
    reobserveScheduled = true
    void nextTick(() => {
      reobserveScheduled = false
      if (disposed) return
      const els = queryElements()
      const scrollRoot = getScrollRoot()
      if (force || hasObservedTargetsChanged(els, scrollRoot)) {
        setupObserver()
      }
    })
  }

  function setupMutationObserver() {
    mutationObserver?.disconnect()
    mutationObserver = null
    if (!rootEl.value || typeof MutationObserver === 'undefined') return
    mutationObserver = new MutationObserver(() => {
      scheduleReobserve()
    })
    mutationObserver.observe(rootEl.value, { childList: true })
  }

  function scrollToPage(idx: number) {
    lastScrollPage = -1
    if (!rootEl.value) return
    const el = rootEl.value.querySelector<HTMLElement>(`${options.imgSelector}[data-idx="${idx}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center' })
  }

  onMounted(async () => {
    await nextTick()
    if (disposed) return
    setupMutationObserver()
    setupObserver()
    scrollToPage(Number(globalData.page || 0))
  })

  onBeforeUnmount(() => {
    disposed = true
    observer?.disconnect()
    observer = null
    mutationObserver?.disconnect()
    mutationObserver = null
    observedEls = []
    observedRoot = null
  })

  watch(rootEl, () => {
    setupMutationObserver()
    scheduleReobserve(true)
  })

  watch(
    [
      () => options.filesLength(),
      () => globalData.chapterId,
      () => globalData.imgPathList,
      () => (globalData.imgPathList || []).length,
    ],
    () => {
      scheduleReobserve()
    }
  )

  watch(
    () => globalData.page,
    (p) => {
      if (updatingFromScroll) return
      lastScrollPage = -1
      const idx = Number(p || 0)
      if (!Number.isFinite(idx) || idx < 0) return
      scrollToPage(idx)
    }
  )

  return { setupObserver, scrollToPage }
}