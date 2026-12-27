<template>
  <reader-shell :manga-name="mangaName">
    <div class="reader-mode reader-pdf">
      <div class="pdf-scroll" :style="pdfContentStyle">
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
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore } from '@/store/reader'
import { useReaderChapterActions } from './composables/use-reader-chapter'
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

browseStore.browseType = 'pdfView'
browseStore.load_route_params(route)

const loaderRef = ref<InstanceType<typeof ImagesLoader> | null>(null)

const pdfContentStyle = computed<Record<string, string>>(() => ({
  transform: `translate3d(${readerUi.panX}px, ${readerUi.panY}px, 0) scale(${readerUi.zoom})`,
  transformOrigin: 'center top',
}))

function onDocumentLoaded() {
  browseStore.imageLoaded = true
  readerUi.setLoading('compressed')
  readerUi.setFinished(false)
}

function onLoaderPage(value: number) {
  const page = Math.max(1, Math.floor(Number(value) || 1))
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

void props
void loaderRef
void actions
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
