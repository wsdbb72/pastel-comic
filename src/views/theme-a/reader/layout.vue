<template>
  <div class="ta-reader-layout">
    <header class="ta-reader-top" v-show="showControls">
      <button class="ta-reader-btn" @click="router.back()">← 返回</button>
      <div class="ta-reader-title">{{ globalData.mangaName }} - {{ globalData.chapterName }}</div>
      <div class="ta-reader-right">
        <button class="ta-reader-btn" @click="showChapters = !showChapters">目录</button>
        <div class="ta-reader-modes">
          <button class="ta-reader-mode" :class="{ active: mode === 'single' }" @click="mode = 'single'">单页</button>
          <button class="ta-reader-mode" :class="{ active: mode === 'double' }" @click="mode = 'double'">双页</button>
          <button class="ta-reader-mode" :class="{ active: mode === 'flow' }" @click="mode = 'flow'">条漫</button>
        </div>
      </div>
    </header>
    <div class="ta-reader-body" @click="showControls = !showControls">
      <storage-availability-notice v-if="readerError" :message="readerError" retry retry-label="重试" @retry="loadChapter(true)" />
      <component v-else :is="readerComp" />
    </div>
    <footer class="ta-reader-bottom" v-show="showControls">
      <button class="ta-reader-btn" :disabled="!canPrevPage" @click="prevPage">上一页</button>
      <div class="ta-reader-progress">
        <div class="ta-reader-progress-bar" :style="{ width: progressPct + '%' }"></div>
      </div>
      <span class="ta-reader-page">{{ pageDisplay }} / {{ totalPages }}</span>
      <button class="ta-reader-btn" :disabled="!canNextPage" @click="nextPage">下一页</button>
    </footer>

    <aside v-if="showChapters" class="ta-chapter-drawer smanga-backable" @click.self="showChapters = false">
      <div class="ta-chapter-panel">
        <div class="ta-chapter-head">
          <div class="ta-chapter-head-title">目录</div>
          <button class="ta-reader-btn" @click="showChapters = false">关闭</button>
        </div>
        <div class="ta-chapter-list">
          <button
            v-for="(ch, idx) in chapters"
            :key="ch.chapterId || idx"
            class="ta-chapter-item"
            :class="{ active: idx === globalData.chapterIndex }"
            @click="goChapter(idx)"
          >
            <span class="ta-chapter-name">{{ ch.chapterName || ('第 ' + (idx + 1) + ' 话') }}</span>
            <span class="ta-chapter-meta">{{ (ch.pageCount || 0) + ' 页' }}</span>
          </button>
        </div>
      </div>
    </aside>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { globalData } from '@/store'
import chapterApi from '@/api/chapter'
import StorageAvailabilityNotice from '@/components/storage-availability-notice.vue'
import { useNavigationStore } from '@/store/navigation'
import TaSingle from './single.vue'
import TaDouble from './double.vue'
import TaFlow from './flow.vue'
import { READER_BODY_CLASS_KEY } from '@/views/composables'

provide(READER_BODY_CLASS_KEY, 'ta-reader-body')

const route = useRoute()
const router = useRouter()
const navigation = useNavigationStore()
const showControls = ref(true)
const showChapters = ref(false)
const mode = ref<'single' | 'double' | 'flow'>('single')

const chapterId = computed(() => Number(route.params.chapterId) || 0)
const chapters = computed<any[]>(() => Array.isArray(globalData.chapterList) ? globalData.chapterList : [])

const readerComp = computed(() => {
  if (mode.value === 'double') return TaDouble
  if (mode.value === 'flow') return TaFlow
  return TaSingle
})

const imageCount = computed(() => (globalData.imgPathList || []).length)
const totalPages = computed(() => {
  if (mode.value === 'double') return Math.max(1, Math.ceil(imageCount.value / 2))
  return Math.max(1, imageCount.value)
})
const pageDisplay = computed(() => Math.min(totalPages.value, Math.max(1, Number(globalData.page || 0) + 1)))
const progressPct = computed(() => {
  if (!totalPages.value) return 0
  return Math.min(100, Math.max(0, Math.round((pageDisplay.value / totalPages.value) * 100)))
})
const canPrevPage = computed(() => pageDisplay.value > 1)
const canNextPage = computed(() => pageDisplay.value < totalPages.value)

const readerError = ref('')
let readerLoad = 0

async function loadChapter(retry = false) {
  const id = chapterId.value
  if (!id) return
  const currentLoad = ++readerLoad
  readerError.value = ''
  globalData.chapterId = id
  if (!retry) {
    const pageJump = navigation.consumeReaderPage()
    globalData.page = pageJump > 1 ? pageJump - 1 : 0
  }
  try {
    const r = await chapterApi.get_images(id, 0)
    if (currentLoad !== readerLoad) return
    globalData.imgPathList = r?.list || []
    if (r.state === 'failed') readerError.value = r.message || '章节加载失败，请重试。'
  } catch {
    if (currentLoad !== readerLoad) return
    globalData.imgPathList = []
    readerError.value = '章节加载失败，请重试。'
  }
  if (!globalData.chapterName) globalData.chapterName = `Chapter ${id}`
}

watch(
  () => mode.value,
  () => {
    const maxPageIndex = mode.value === 'double' ? Math.max(0, Math.ceil(imageCount.value / 2) - 1) : Math.max(0, imageCount.value - 1)
    const cur = Number(globalData.page || 0)
    if (cur > maxPageIndex) globalData.page = maxPageIndex
    if (cur < 0) globalData.page = 0
  }
)

watch(
  () => chapterId.value,
  () => {
    showChapters.value = false
    loadChapter()
  },
  { immediate: true }
)

function goChapter(idx: number) {
  const target = chapters.value[idx]
  if (!target?.chapterId) return
  globalData.chapterIndex = idx
  globalData.chapterId = target.chapterId
  globalData.chapterName = target.chapterName || globalData.chapterName
  router.replace(`/reader/${target.chapterId}`)
}

function prevPage() {
  if (!canPrevPage.value) return
  globalData.page = Math.max(0, Number(globalData.page || 0) - 1)
}

function nextPage() {
  if (!canNextPage.value) return
  globalData.page = Math.min(totalPages.value - 1, Number(globalData.page || 0) + 1)
}

onMounted(() => {
  if (!globalData.mangaName) globalData.mangaName = '宇宙漫画'
})
</script>

<style scoped>
.ta-reader-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--pastel-bg, #111);
  color: var(--pastel-text, #fff);
}

.ta-reader-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin: 0.8rem 1rem 0;
  padding: 0.8rem 1.2rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 22px;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  z-index: 10;
}

.ta-reader-title {
  font-size: 1.4rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 60%;
  text-align: center;
}

.ta-reader-right {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.ta-reader-modes {
  display: flex;
  gap: 0.4rem;
  padding: 0.25rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 999px;
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
}

.ta-reader-mode {
  padding: 0.55rem 1.1rem;
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--reader-glass-text-2, #747A98);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.ta-reader-mode:hover {
  color: var(--reader-glass-accent, #6689F5);
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
}

.ta-reader-mode.active {
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  color: #fff;
  box-shadow: 0 4px 12px rgba(102, 137, 245, 0.30);
}

.ta-reader-body {
  flex: 1;
  overflow: auto;
  overscroll-behavior: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ta-reader-bottom {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  margin: 0 1rem 0.8rem;
  padding: 0.8rem 1.2rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 22px;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  z-index: 10;
}

.ta-reader-btn {
  padding: 0.6rem 1.4rem;
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--reader-glass-text-2, #747A98);
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.ta-reader-btn:hover:not(:disabled) {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
  color: var(--reader-glass-accent, #6689F5);
}

.ta-reader-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.ta-reader-page {
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--reader-glass-text-2, #747A98);
  min-width: 8.4rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.ta-reader-progress {
  flex: 1;
  height: 0.6rem;
  background: var(--reader-glass-track, rgba(102, 137, 245, 0.16));
  border-radius: 999px;
  overflow: hidden;
}

.ta-reader-progress-bar {
  height: 100%;
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  border-radius: 999px;
  transition: width 0.2s;
}

.ta-chapter-drawer {
  position: fixed;
  inset: 0;
  background: var(--reader-glass-mask, rgba(37, 40, 64, 0.34));
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  justify-content: flex-end;
  z-index: 100;
}

.ta-chapter-panel {
  width: min(42rem, 90vw);
  height: 100%;
  border-left: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  display: flex;
  flex-direction: column;
}

.ta-chapter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
  padding: 1.2rem 1.2rem;
  border-bottom: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
}

.ta-chapter-head-title {
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--reader-glass-text, #252840);
}

.ta-chapter-list {
  padding: 1rem 1rem 1.4rem;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.ta-chapter-item {
  width: 100%;
  text-align: left;
  padding: 1rem 1rem;
  border-radius: 14px;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.ta-chapter-item:hover {
  border-color: var(--reader-glass-accent, #6689F5);
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
}

.ta-chapter-item.active {
  border-color: transparent;
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  box-shadow: 0 8px 20px rgba(102, 137, 245, 0.30);
}

.ta-chapter-name {
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--reader-glass-text, #252840);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ta-chapter-item.active .ta-chapter-name { color: #fff; }

.ta-chapter-meta {
  font-size: 1.2rem;
  color: var(--reader-glass-text-3, #A0A4B8);
  flex-shrink: 0;
}

.ta-chapter-item.active .ta-chapter-meta { color: rgba(255, 255, 255, 0.86); }
</style>
