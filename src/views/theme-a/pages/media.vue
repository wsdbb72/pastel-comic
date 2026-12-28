<template>
  <div class="ta-media">
    <!-- 媒体库列表 -->
    <div class="ta-section" v-if="!selectedMediaId">
      <div class="ta-page-head">
        <div class="ta-page-title-group">
          <h1>媒体库</h1>
          <span v-if="mediaList.length" class="ta-media-total-pill">{{ filteredMedia.length }} / {{ mediaList.length }} 个库 · 共 {{ totalMangaAcrossLibraries }} 部</span>
        </div>
        <div class="ta-media-toolbar">
          <div v-if="mediaList.length > 1" class="ta-media-search">
            <PastelIcon name="search" :size="14" />
            <input v-model="mediaKeyword" type="search" placeholder="筛选媒体库名称或路径…" aria-label="筛选媒体库" autocomplete="off" />
            <button v-if="mediaKeyword" type="button" class="ta-media-search-clear" aria-label="清空筛选" @click="mediaKeyword = ''">
              <PastelIcon name="x" :size="12" />
            </button>
          </div>
          <select v-if="mediaList.length > 1" v-model="mediaSort" class="ta-select ta-media-sort" aria-label="媒体库排序">
            <option value="default">默认排序</option>
            <option value="countDesc">按漫画数</option>
            <option value="nameAsc">按名称 A-Z</option>
          </select>
          <button v-if="isAdmin" class="ta-btn-primary" type="button" @click="showAdd = true">
            <PastelIcon name="plus" :size="15" />
            <span>新建媒体库</span>
          </button>
        </div>
      </div>
      <div v-if="mediaCategoryTabs.length > 2" class="ta-media-group-tabs" role="tablist" aria-label="媒体库分类">
        <button
          v-for="tab in mediaCategoryTabs"
          :key="tab.key"
          type="button"
          role="tab"
          class="ta-media-group-pill"
          :class="{ 'is-active': selectedMediaGroup === tab.key }"
          :aria-selected="selectedMediaGroup === tab.key"
          @click="selectedMediaGroup = tab.key"
        >
          <span>{{ tab.label }}</span>
          <span class="ta-media-group-count">{{ tab.count }}</span>
        </button>
      </div>
      <BatchToolbar
        :batch="mediaBatch"
        kind="media"
        :rows="filteredMedia"
        :scope="JSON.stringify([mediaKeyword, selectedMediaGroup, mediaSort])"
        :refresh="loadMediaData"
      />
      <div class="ta-grid">
        <div v-for="m in filteredMedia" v-batch-item="mediaBatch.item('media', m)" :key="m.mediaId" class="ta-media-card" v-long-press="() => openThemeActionSheet('media', m)" @click="selectMedia(m)" @contextmenu="openThemeContextMenu($event, 'media', m)">
          <div class="ta-media-cover">
            <img v-if="getMediaCover(m)" :src="getMediaCover(m)" alt="" loading="lazy" decoding="async" />
            <div v-else class="ta-media-placeholder">
              <span class="ta-placeholder-icon"><PastelIcon name="folder" :size="38" /></span>
            </div>
            <span class="ta-media-group-badge" :class="`is-${mediaGroupOf(m).group}`">{{ mediaGroupOf(m).meta.label }}</span>
            <span class="ta-media-count-badge">{{ m.mangaCount || 0 }} 部</span>
          </div>
          <div class="ta-media-body">
            <div class="ta-media-body-top">
              <div class="ta-media-name" :title="m.mediaName">{{ m.mediaName }}</div>
              <PastelIcon name="chevron-right" :size="15" class="ta-media-arrow" />
            </div>
            <storage-availability-notice :availability="m.availability" compact />
            <div class="ta-media-meta">{{ m.mangaCount || 0 }} 部漫画</div>
            <div v-if="m.mediaPath" class="ta-media-path" :title="m.mediaPath">{{ m.mediaPath }}</div>
          </div>
        </div>
        <div v-if="mediaList.length === 0" class="ta-empty">{{ isAdmin ? '暂无媒体库，点击右上角添加' : '暂无媒体库，请联系管理员添加' }}</div>
        <div v-else-if="filteredMedia.length === 0" class="ta-empty">未找到匹配的媒体库</div>
      </div>
    </div>

    <!-- 漫画列表 -->
    <div class="ta-section" v-else>
      <div class="ta-page-head">
        <div class="ta-head-left">
          <button class="ta-btn-ghost" @click="backToMediaList">
            <span>← 返回媒体库</span>
          </button>
          <h1>{{ selectedMediaName }}</h1>
        </div>
        <div class="ta-head-actions">
          <input v-model="keyword" class="ta-input" placeholder="搜索..." @keydown.enter="loadMangaData" />
          <select v-model="order" class="ta-select">
            <option value="updateTimeDesc">最近更新</option>
            <option value="nameDesc">名称 Z-A</option>
            <option value="name">名称 A-Z</option>
            <option value="createTimeDesc">最近添加</option>
          </select>
        </div>
      </div>
      <BatchToolbar
        :batch="batch"
        kind="manga"
        :rows="mangaList"
        :scope="JSON.stringify([selectedMediaId, batchKeyword])"
        :disabled="loading"
        :refresh="refreshBatch"
      />
      <div class="ta-grid">
        <div v-for="m in mangaList" v-batch-item="batch.item('manga', m)" :key="m.mangaId" class="ta-manga-card" @click="goChapters(m)" ref="mangaImageBox">
          <div class="ta-manga-cover">
            <img v-if="m.mangaCover" :src="getMangaCover(m)" alt="" loading="lazy" decoding="async" />
            <div v-else class="ta-cover-placeholder"><PastelIcon name="book-open" :size="40" /></div>
          </div>
          <div class="ta-manga-name">{{ m.mangaName }}</div>
          <div class="ta-manga-meta">{{ m.chapterCount || 0 }} 章节</div>
        </div>
      </div>
      <div v-if="mangaList.length === 0 && !loading" class="ta-empty">暂无漫画</div>
      
      <!-- 分页 -->
      <div v-if="totalPages > 1" class="ta-pagination">
        <button :disabled="page <= 1" @click="page--; loadMangaData()">上一页</button>
        <span>{{ page }} / {{ totalPages }}</span>
        <button :disabled="page >= totalPages" @click="page++; loadMangaData()">下一页</button>
      </div>
    </div>

    <media-library-create-dialog v-if="isAdmin" v-model:visible="showAdd" @created="loadMediaData" />
  </div>
</template>

<script lang="ts" setup>
import BatchToolbar from '@/views/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/views/composables/use-batch-selection'
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import mediaApi from '@/api/media'
import StorageAvailabilityNotice from '@/components/storage-availability-notice.vue'
import mangaApi from '@/api/manga'
import imageApi from '@/api/image'
import { mediaType } from '@/type/media'
import { userConfig } from '@/store'
import { onMediaOperation } from '@/utils/cache'
import { openThemeActionSheet, openThemeContextMenu } from '@/views/context-menu'
import MediaLibraryCreateDialog from '@/views/components/media-library-create-dialog.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import { useSessionStore } from '@/store/session'
import { themeListKeys, useThemeListStateStore } from '@/views/stores/list-state'
import {
  classifyMediaLibrary,
  MEDIA_CATEGORY_GROUPS,
  sortMediaLibraries,
  type MediaCategoryGroupKey,
} from '@/utils/media-categories'

defineOptions({ name: 'MediaPage' })

const router = useRouter()
const route = useRoute()
const listState = useThemeListStateStore()

// 仅服务器管理员可创建媒体库
const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)

// 媒体库相关
const mediaList = ref<mediaType[]>([])
const showAdd = ref(false)
const mediaKeyword = ref('')
const mediaSort = ref<'default' | 'countDesc' | 'nameAsc'>('default')
const selectedMediaGroup = ref<'all' | MediaCategoryGroupKey>('all')

function mediaGroupOf(m: any) {
  return classifyMediaLibrary(m)
}

const mediaCategoryTabs = computed(() => {
  const counts = new Map<MediaCategoryGroupKey, number>()
  for (const m of mediaList.value) {
    const key = classifyMediaLibrary(m).group
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const tabs: Array<{ key: 'all' | MediaCategoryGroupKey; label: string; count: number }> = [
    { key: 'all', label: '全部分类', count: mediaList.value.length },
  ]
  const orderedGroups = Object.values(MEDIA_CATEGORY_GROUPS).sort((a, b) => a.order - b.order)
  for (const g of orderedGroups) {
    const count = counts.get(g.key) || 0
    if (count > 0) tabs.push({ key: g.key, label: g.label, count })
  }
  return tabs
})

const totalMangaAcrossLibraries = computed(() =>
  mediaList.value.reduce((sum, m: any) => sum + (Number(m?.mangaCount) || 0), 0)
)

const filteredMedia = computed(() => {
  const q = mediaKeyword.value.trim().toLowerCase()
  let list = mediaList.value.filter((m: any) => {
    const cls = classifyMediaLibrary(m)
    if (selectedMediaGroup.value !== 'all' && cls.group !== selectedMediaGroup.value) return false
    if (!q) return true
    return (
      String(m?.mediaName || '').toLowerCase().includes(q) ||
      String(m?.mediaPath || '').toLowerCase().includes(q) ||
      cls.meta.label.toLowerCase().includes(q)
    )
  })
  if (mediaSort.value === 'countDesc') {
    list = [...list].sort((a: any, b: any) => (Number(b?.mangaCount) || 0) - (Number(a?.mangaCount) || 0))
  } else if (mediaSort.value === 'nameAsc') {
    list = [...list].sort((a: any, b: any) => String(a?.mediaName || '').localeCompare(String(b?.mediaName || ''), 'zh-Hans-CN'))
  } else {
    list = sortMediaLibraries(list)
  }
  return list
})

// 漫画相关
const mangaList = ref<any[]>([])
const keyword = ref('')
const batchKeyword = ref('')
const order = computed({ get: () => userConfig.order, set: (v) => { userConfig.order = v } })
const page = ref(1)
const pageSize = 32
const total = ref(0)
const loading = ref(false)
const selectedMediaId = ref<number | null>(null)
const selectedMediaName = ref('')

const totalPages = computed(() => Math.ceil(total.value / pageSize))

// 漫画封面图片引用
const mangaImageBox = ref(null)
const mangaCoverCache = ref<{[key: string]: string}>({})

// 媒体库封面图片缓存
const mediaCoverCache = ref<{[key: string]: string}>({})
let isActive = true

// 监听路由变化
watch(() => route.params.mediaId, (newMediaId) => {
  if (newMediaId) {
    selectedMediaId.value = Number(newMediaId)
    loadMangaData()
  } else {
    selectedMediaId.value = null
  }
}, { immediate: true })

watch(
  () => route.query.add,
  (value) => {
    if (value === '1' && isAdmin.value) showAdd.value = true
  },
  { immediate: true }
)

watch(showAdd, (open) => {
  if (!open && route.query.add === '1') {
    const query = { ...route.query }
    delete (query as any).add
    router.replace({ path: route.path, query })
  }
})

// 监听全局排序变化
watch(() => userConfig.order, () => {
  if (selectedMediaId.value) loadMangaData()
})

onMounted(async () => {
  await loadMediaData()
  
  // 如果URL中有mediaId，则直接显示漫画列表
  if (route.params.mediaId) {
    selectedMediaId.value = Number(route.params.mediaId)
    const media = mediaList.value.find(m => m.mediaId === selectedMediaId.value)
    if (media) {
      selectedMediaName.value = media.mediaName
    }
    await loadMangaData()
  }
})

async function loadMediaData() {
  try {
    const res = await mediaApi.get(1, 999)
    mediaList.value = pickMediaList(res)
    // 加载媒体库封面
    mediaList.value.forEach(item => {
      if (item.mediaCover) {
        loadMediaCover(item)
      }
    })
  } catch {
    mediaList.value = []
  }
}

async function loadMediaCover(item: any) {
  if (!item.mediaCover) return
  try {
    const blobUrl = await imageApi.get({ file: item.mediaCover })
    if (blobUrl && isActive) {
      mediaCoverCache.value[item.mediaId] = blobUrl
    }
  } catch (e) {
    console.warn('Failed to load media cover:', item.mediaName, e)
  }
}

function getMediaCover(media: any) {
  return mediaCoverCache.value[media.mediaId] || ''
}

async function loadMangaData() {
  batchKeyword.value = keyword.value.trim()
  if (!selectedMediaId.value) return
  
  loading.value = true
  try {
    const res = await mangaApi.get(selectedMediaId.value, page.value, pageSize, order.value, keyword.value)
    mangaList.value = res?.list || res?.data?.list || []
    total.value = res?.count || res?.data?.count || 0
    
    // 加载漫画封面
    mangaList.value.forEach(item => {
      if (item.mangaCover) {
        void loadMangaCover(item)
      }
    })
  } catch (e) { /* empty */ }
  loading.value = false
}

async function loadMangaCover(item: any) {
  if (!item.mangaCover) return
  
  try {
    const blobUrl = await imageApi.getCover({ kind: 'manga', id: item.mangaId, file: item.mangaCover, version: item.updateTime })
    if (blobUrl && isActive) {
      mangaCoverCache.value[item.mangaId] = blobUrl
    }
  } catch (e) {
    console.warn('Failed to load manga cover:', item.mangaName, e)
  }
}

function getMangaCover(manga: any) {
  return mangaCoverCache.value[manga.mangaId] || ''
}

function pickMediaList(payload: any): mediaType[] {
  if (!payload) return []
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.list)) return payload.list
  if (Array.isArray(payload.data)) return payload.data
  if (Array.isArray(payload.data?.list)) return payload.data.list
  return []
}

function selectMedia(media: mediaType) {
  listState.remove(themeListKeys.manga(media.mediaId))
  selectedMediaId.value = media.mediaId
  selectedMediaName.value = media.mediaName
  router.push(`/media/${media.mediaId}`)
}

function backToMediaList() {
  selectedMediaId.value = null
  selectedMediaName.value = ''
  router.push('/media')
}

function goChapters(m: any) {
  listState.remove(themeListKeys.chapter(m.mangaId))
  router.push(`/manga/${m.mangaId}/chapters`)
}

// 监听媒体库操作，刷新数据
const stopMediaOperationListener = onMediaOperation(async () => {
  await loadMediaData()
})
onUnmounted(() => {
  isActive = false
  stopMediaOperationListener()
})

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(loadBatchPage, page.value, () => Math.ceil(total.value / pageSize))
}

function loadBatchPage(nextPage: number) {
  page.value = nextPage
  return loadMangaData()
}
const mediaBatch = useBatchSelection()
</script>

<style scoped>
.ta-media {
  padding: 0.4rem 0 2.4rem;
}

.ta-page-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}

.ta-page-title-group h1 {
  margin: 0;
  font-size: 2.2rem;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.ta-media-total-pill {
  display: inline-flex;
  align-items: center;
  height: 2.6rem;
  padding: 0 1.1rem;
  border-radius: 999px;
  font-size: 1.15rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--pastel-primary, #6689F5);
  background: color-mix(in srgb, var(--pastel-primary, #6689F5) 12%, rgba(255, 255, 255, 0.55));
  border: 1px solid color-mix(in srgb, var(--pastel-primary, #6689F5) 22%, transparent);
}
:global(.sa-dark) .ta-media-total-pill {
  color: #B7C6FF;
  background: rgba(130, 154, 255, 0.14);
  border-color: rgba(130, 154, 255, 0.24);
}

.ta-media-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.8rem;
}

.ta-media-group-tabs {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0 0 1.4rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 0.2rem;
}
.ta-media-group-tabs::-webkit-scrollbar { display: none; }

.ta-media-group-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  height: 3.1rem;
  padding: 0 1.25rem;
  border-radius: 999px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.65));
  background: var(--pastel-panel-control-bg, rgba(255, 255, 255, 0.66));
  color: var(--pastel-text-2, #5c6382);
  font-size: 1.2rem;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.ta-media-group-pill:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 42%, transparent);
}
.ta-media-group-pill.is-active {
  background: linear-gradient(135deg, #6689F5, #8E84F7);
  border-color: transparent;
  color: #fff;
}
.ta-media-group-count {
  font-size: 1.05rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  opacity: 0.82;
}
:global(.sa-dark) .ta-media-group-pill {
  background: rgba(39, 43, 66, 0.72);
  border-color: rgba(255, 255, 255, 0.12);
  color: #c5cae3;
}
:global(.sa-dark) .ta-media-group-pill.is-active {
  background: linear-gradient(135deg, #7492FF, #9B84FA);
  color: #fff;
}

.ta-media-group-badge {
  position: absolute;
  top: 0.9rem;
  left: 0.9rem;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  height: 2.2rem;
  padding: 0 0.85rem;
  border-radius: 999px;
  font-size: 1.05rem;
  font-weight: 700;
  color: #fff;
  background: rgba(82, 118, 232, 0.84);
  backdrop-filter: blur(8px);
}
.ta-media-group-badge.is-doujin { background: rgba(149, 108, 240, 0.84); }
.ta-media-group-badge.is-adult { background: rgba(235, 105, 156, 0.86); }
.ta-media-group-badge.is-photo { background: rgba(48, 165, 168, 0.84); }
.ta-media-group-badge.is-other { background: rgba(98, 106, 134, 0.84); }

.ta-media-search {
  display: inline-flex;
  align-items: center;
  gap: 0.7rem;
  height: 3.6rem;
  min-width: 21rem;
  padding: 0 1.1rem;
  border-radius: 999px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.65));
  background: var(--pastel-panel-control-bg, rgba(255, 255, 255, 0.62));
  color: var(--pastel-text-3, #A0A4B8);
  box-shadow: var(--glass-border);
  transition: border-color 160ms ease, background-color 160ms ease;
}
.ta-media-search:focus-within {
  border-color: var(--pastel-primary, #6689F5);
  background: var(--pastel-card, #fff);
  color: var(--pastel-primary, #6689F5);
}
.ta-media-search input {
  flex: 1;
  min-width: 0;
  border: 0 !important;
  outline: none;
  padding: 0;
  background: transparent !important;
  box-shadow: none !important;
  font-size: 1.25rem;
  color: var(--pastel-text, #252840);
}
.ta-media-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(116, 122, 152, 0.16);
  color: var(--pastel-text-2, #747A98);
  cursor: pointer;
}
.ta-media-sort {
  height: 3.6rem;
  padding: 0 1.2rem;
  border-radius: 999px !important;
  font-size: 1.25rem;
  font-weight: 600;
  cursor: pointer;
}
.ta-btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 3.6rem;
  border-radius: 999px !important;
}
.ta-media-cover {
  position: relative;
}
.ta-media-count-badge {
  position: absolute;
  right: 1rem;
  bottom: 0.9rem;
  z-index: 2;
  padding: 0.25rem 0.9rem;
  border-radius: 999px;
  font-size: 1.1rem;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  color: #fff;
  background: rgba(24, 28, 52, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.30);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
.ta-media-body-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
}
.ta-media-arrow {
  color: var(--pastel-text-3, #A0A4B8);
  transition: transform 160ms ease, color 160ms ease;
}
.ta-media-card:hover .ta-media-arrow {
  color: var(--pastel-primary, #6689F5);
  transform: translateX(3px);
}

.ta-section {
  margin-bottom: 3.2rem;
}

.ta-page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2.4rem;
  flex-wrap: wrap;
  gap: 1.2rem;
}

.ta-head-left {
  display: flex;
  align-items: center;
  gap: 1.6rem;
}

.ta-head-left h1 {
  font-size: 2rem;
  font-weight: 700;
  margin: 0;
}

.ta-head-actions {
  display: flex;
  gap: 0.8rem;
}

.ta-input {
  padding: 0.7rem 1.2rem;
  font-size: 1.3rem;
  border: 1px solid #eaeaea;
  border-radius: 0.8rem;
  outline: none;
  background: #fff;
}

.ta-select {
  padding: 0.7rem 1.2rem;
  font-size: 1.3rem;
  border: 1px solid #eaeaea;
  border-radius: 0.8rem;
  background: #fff;
  outline: none;
}

.ta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(32rem, 1fr));
  gap: 1.6rem;
}

.ta-media-card {
  background: #fff;
  border: 1px solid #eaeaea;
  border-radius: 1.2rem;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.25s ease;
}

.ta-media-card:hover {
  border-color: #d1d5db;
  box-shadow: 0 0.6rem 2rem rgba(0,0,0,0.08);
  transform: translateY(-0.3rem);
}

.ta-media-cover {
  width: 100%;
  aspect-ratio: 246 / 90;
  overflow: hidden;
  background: #f3f4f6;
}

.ta-media-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.ta-media-card:hover .ta-media-cover img {
  transform: scale(1.05);
}

.ta-media-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #f3f4f6, #e5e7eb);
}

.ta-placeholder-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: color-mix(in srgb, var(--pastel-primary, #6689F5) 78%, #747A98);
  opacity: 0.82;
}

.ta-media-body {
  padding: 1.4rem 1.6rem;
}

.ta-media-icon {
  font-size: 3.2rem;
  flex-shrink: 0;
}

.ta-media-name {
  font-size: 1.5rem;
  font-weight: 600;
  color: #111827;
}

.ta-media-meta {
  font-size: 1.2rem;
  color: #6b7280;
  margin-top: 0.4rem;
}

.ta-media-path {
  font-size: 1.1rem;
  color: #9ca3af;
  margin-top: 0.2rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 24rem;
}

.ta-manga-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.8rem;
  row-gap: 1.2rem;
}

.ta-manga-card {
  cursor: pointer;
  transition: transform 0.15s;
}

.ta-manga-card:hover {
  transform: translateY(-0.2rem);
}

.ta-manga-cover {
  aspect-ratio: 3 / 4;
  border-radius: 1rem;
  overflow: hidden;
  margin-bottom: 0.8rem;
  background: #f3f4f6;
  box-shadow: 0 0.2rem 0.8rem rgba(0,0,0,0.06);
}

.ta-manga-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ta-cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--pastel-primary, #6689F5);
  background: linear-gradient(135deg, var(--pastel-primary-soft, #E9EEFF), var(--pastel-secondary-soft, #F0EAFF));
}

.ta-manga-name {
  font-size: 1.3rem;
  font-weight: 500;
  color: #111827;
  line-height: 1.35;
  max-height: calc(1.3rem * 1.35 * 2);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.ta-manga-meta {
  font-size: 1.1rem;
  color: #9ca3af;
  margin-top: 0.2rem;
}

.ta-empty {
  text-align: center;
  padding: 6rem;
  color: #9ca3af;
}

.ta-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
  margin-top: 3.2rem;
  padding: 1.6rem;
}

.ta-pagination button {
  padding: 0.6rem 1.4rem;
  font-size: 1.3rem;
  border: 1px solid #eaeaea;
  border-radius: 0.6rem;
  background: #fff;
  cursor: pointer;
}

.ta-pagination button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ta-pagination span {
  font-size: 1.3rem;
  color: #6b7280;
}

.ta-btn-primary {
  padding: 0.8rem 1.6rem;
  font-size: 1.3rem;
  font-weight: 500;
  color: #fff;
  background: #2563eb;
  border: none;
  border-radius: 0.8rem;
  cursor: pointer;
}

.ta-btn-primary:disabled {
  opacity: 0.6;
  cursor: default;
}

.ta-btn-ghost {
  padding: 0.8rem 1.6rem;
  font-size: 1.3rem;
  font-weight: 500;
  color: #4b5563;
  background: transparent;
  border: 1px solid #eaeaea;
  border-radius: 0.8rem;
  cursor: pointer;
}

.ta-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.ta-modal-card {
  width: min(52rem, calc(100vw - 3.2rem));
  background: #fff;
  border: 1px solid #eaeaea;
  border-radius: 1.4rem;
  box-shadow: 0 1.2rem 4rem rgba(0, 0, 0, 0.12);
  padding: 2rem;
}

.ta-modal-title {
  font-size: 1.6rem;
  font-weight: 700;
  color: #111827;
  margin-bottom: 1.4rem;
}

.ta-form {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.8rem;
}

.ta-label {
  font-size: 1.2rem;
  font-weight: 600;
  color: #6b7280;
  margin-top: 0.6rem;
}

.ta-input {
  height: 4rem;
  padding: 0 1.2rem;
  border: 1px solid #eaeaea;
  border-radius: 1rem;
  outline: none;
  font-size: 1.3rem;
  background: #fff;
}

.ta-input:focus {
  border-color: #2563eb;
}

.ta-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
  margin-top: 1.6rem;
}

.ta-error {
  margin-top: 1rem;
  font-size: 1.2rem;
  color: #ef4444;
}

/* 窄屏安全布局：防止网格/工具栏撑出横向滚动 */
.ta-media {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
}

@media (max-width: 767px) {
  .ta-media {
    padding: 1.6rem;
    overflow-x: clip;
  }

  .ta-page-head {
    align-items: stretch;
    min-width: 0;
  }

  .ta-head-actions {
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
  }

  .ta-head-actions > * {
    min-width: 0;
    max-width: 100%;
  }

  .ta-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.2rem;
    width: 100%;
    min-width: 0;
  }

  .ta-media-card,
  .ta-manga-card {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  .ta-media-body {
    padding: 1rem;
    min-width: 0;
    box-sizing: border-box;
  }

  .ta-media-name,
  .ta-manga-name {
    overflow-wrap: anywhere;
  }

  .ta-media-path {
    max-width: 100%;
  }
}

@media (max-width: 375px) {
  .ta-media { padding: 1.2rem; }
  .ta-grid { gap: 0.8rem; }
}
</style>
