import { createApp, h, ref } from 'vue'
import imageApi from '@/api/image'
import { userConfig } from '@/store'
import useImageStore from '@/store/image'
import pinia from '@/store/pinia'
import i18n from '@/i18n'
import PastelIcon from '@/components/pastel-icon.vue'
import ReaderPageImage from '@/views/browse-view/components/reader/reader-page-image.vue'
import { buildReaderPageUrl, normalizeReaderBaseUrl, type ReaderPageUrlOptions } from '@/api/reader'
import {
  autoReaderImageWidth,
  buildReaderStreamOptions,
  readerImagePreferenceOverride,
  type ReaderImagePreference,
} from '@/utils/reader-image-quality'
import { readerHalfCropSide, readerHalfSourcePage } from '@/views/browse-view/utils/reader-stream'
import { createReaderPrefetcher, readerPrefetchPages } from '@/views/browse-view/utils/reader-prefetch'

interface FixtureState {
  chapterId: number
  page: number
  file: string
  crop: '' | 'left' | 'right'
}

const state = ref<FixtureState>({
  chapterId: 1,
  page: 1,
  file: 'chapter-1/page-1.png',
  crop: '',
})

const App = {
  setup() {
    return () => h('div', { id: 'reader-fixture' }, [
      h(ReaderPageImage, {
        chapterId: state.value.chapterId,
        page: state.value.page,
        file: state.value.file,
        mangaId: 1,
        crop: state.value.crop,
        fit: 'contain',
        watermark: true,
      }),
    ])
  },
}

const app = createApp(App)
app.component('PastelIcon', PastelIcon)
app.use(pinia)
app.use(i18n)
app.mount('#app')

function buildUrl(chapterId: number, page: number, options: ReaderPageUrlOptions = {}) {
  return buildReaderPageUrl('http://localhost/api/', chapterId, page, options)
}

async function runPrefetch() {
  const calls: string[] = []
  const aborts: string[] = []
  const prefetcher = createReaderPrefetcher({
    load: (url, signal) => new Promise<void>((resolve) => {
      calls.push(url)
      signal.addEventListener('abort', () => {
        aborts.push(url)
        resolve()
      }, { once: true })
    }),
  })
  prefetcher.prefetch((page) => `page-${page}`, 5, 10)
  await Promise.resolve()
  prefetcher.prefetch((page) => `page-${page}`, 6, 10)
  await Promise.resolve()
  prefetcher.cancel()
  await Promise.resolve()
  return { calls, aborts }
}

const fixture = {
  buildUrl,
  imageApi,
  imageCache: useImageStore(pinia),
  setImageCacheLimit: (limit: number) => {
    userConfig.imageCacheLimit = limit
  },
  normalizeBase: normalizeReaderBaseUrl,
  autoWidth: autoReaderImageWidth,
  autoStream: (viewportWidth: number, dpr: number) => buildReaderStreamOptions('auto', { viewportWidth, dpr }),
  halfCrop: readerHalfCropSide,
  halfSource: readerHalfSourcePage,
  prefetchPages: readerPrefetchPages,
  runPrefetch,
  setQuality: (preference: ReaderImagePreference) => {
    readerImagePreferenceOverride.value = preference
  },
  setReaderImage: (next: Partial<FixtureState>) => {
    state.value = { ...state.value, ...next }
  },
}

Object.assign(window as Window & { __readerFixture?: typeof fixture }, { __readerFixture: fixture })
