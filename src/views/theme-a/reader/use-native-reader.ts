import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import chapterApi from '@/api/chapter'
import { globalData } from '@/store'
import useBrowseStore from '@/store/browse'
import { useNavigationStore } from '@/store/navigation'

/** A、B、D 原生阅读器共用章节加载和进度，布局仅负责各自的控件。 */
export function useNativeReader() {
  const route = useRoute()
  const navigation = useNavigationStore()
  const browseStore = useBrowseStore()
  const chapterId = computed(() => Number(route.params.chapterId) || 0)
  const mode = ref<'single' | 'double' | 'flow'>('single')
  const stride = computed(() => mode.value === 'double' ? 2 : 1)
  const totalPages = computed(() => Math.max(1, Math.ceil(globalData.imgPathList.length / stride.value)))
  const pageDisplay = computed(() => globalData.page + 1)
  const readerError = ref('')
  const complete = ref(false)
  const mangaId = ref(0)
  let readerLoad = 0
  let retryTimer: ReturnType<typeof setTimeout>
  let timeout: ReturnType<typeof setTimeout>
  let pendingPage: number | undefined

  function stopLoading() {
    readerLoad++
    clearTimeout(retryTimer)
    clearTimeout(timeout)
  }

  function fail(message = '章节加载失败，请重试。') {
    stopLoading()
    readerError.value = message
  }

  // 手动翻页取消尚未到达的跳页目标。解压和模式切换则保留该目标，直到对应原图可用。
  watch(() => globalData.page, () => { pendingPage = undefined }, { flush: 'sync' })

  function displayPage(sourceIndex: number, partial: boolean) {
    const index = Math.floor(sourceIndex / stride.value)
    globalData.page = Math.max(0, Math.min(index, totalPages.value - 1))
    pendingPage = partial && sourceIndex >= globalData.imgPathList.length ? sourceIndex : undefined
  }

  watch(stride, (_, previous) => {
    displayPage(pendingPage ?? globalData.page * previous, !complete.value)
  })

  function loadChapter(retry = false) {
    stopLoading()
    void browseStore.flush_save_latest()
    complete.value = false
    readerError.value = ''
    const id = chapterId.value
    if (!Number.isSafeInteger(id) || id <= 0) return fail()
    const currentLoad = readerLoad
    globalData.chapterId = id
    if (!retry) {
      globalData.imgPathList = []
      globalData.page = 0
      pendingPage = navigation.consumeReaderPage() - 1
    }

    const chapter = globalData.chapterList.find(item => Number(item.chapterId) === id)
    globalData.chapterName = chapter?.chapterName || globalData.chapterName || `Chapter ${id}`
    mangaId.value = Number(chapter?.mangaId || route.query.mangaId || globalData.mangaId)
    // 直接打开 /reader/:chapterId 时可能没有漫画 ID，补查元数据不阻塞显示图片。
    if (!mangaId.value) {
      void chapterApi.get_by_id(id).then(meta => {
        if (currentLoad !== readerLoad) return
        mangaId.value = Number(meta.mangaId)
        globalData.chapterName = meta.chapterName || globalData.chapterName
      }).catch(() => {})
    }

    async function poll(attempt: number) {
      try {
        const result = await chapterApi.get_images(id, attempt)
        if (currentLoad !== readerLoad) return
        if (result.state === 'failed') return fail(result.message || '章节解压失败，请重试。')

        const list = Array.isArray(result.list) ? result.list : []
        const compressing = result.state === 'compressing'
        if (list.length) {
          globalData.imgPathList = list
          displayPage(pendingPage ?? globalData.page * stride.value, compressing)
        }
        if (compressing) {
          retryTimer = setTimeout(() => void poll(attempt + 1), 2000)
          return
        }
        if (!list.length) return fail('章节没有可读取的页面。')
        clearTimeout(timeout)
        complete.value = true
      } catch {
        if (currentLoad === readerLoad) fail()
      }
    }

    timeout = setTimeout(() => fail('加载超时，请重试。'), 60_000)
    void poll(0)
  }

  watch([complete, mangaId, pageDisplay, stride], () => {
    // 未解压完的列表长度不能用于判断读完。原生阅读器重新打开时始终从单页模式开始。
    if (!complete.value || !mangaId.value) return
    browseStore.chapterId = chapterId.value
    browseStore.mangaId = mangaId.value
    browseStore.imagePathList = globalData.imgPathList
    browseStore.browseType = 'single'
    browseStore.page = globalData.page * stride.value + 1
    browseStore.schedule_save_latest(pageDisplay.value === totalPages.value)
  })

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') void browseStore.flush_save_latest()
  }

  onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
  onBeforeUnmount(() => {
    stopLoading()
    void browseStore.flush_save_latest()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  return { chapterId, mode, totalPages, pageDisplay, readerError, loadChapter }
}
