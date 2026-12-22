<template>
  <div class="ta-manga-list">
    <MangaListControls
      variant="a"
      :automatic-title-lines="continuous ? feed?.automaticTitleLines ?? 1 : automaticTitleLines"
      v-model:keyword="keyword"
      :title="(continuous ? feed?.mediaName : mediaName) || '漫画列表'"
      :total="continuous ? feed?.total ?? 0 : total"
      :applied-keyword="appliedKeyword"
      :order="order"
      :batch="batch"
      :rows="continuous ? feed?.rows ?? [] : list"
      :scope="JSON.stringify([mediaId, appliedKeyword, continuous])"
      :loading="continuous ? feed?.loading ?? true : loading"
      :refresh="refreshBatch"
      @search="search"
    >
      <template #search="{ submitSearch, clearKeyword }">
        <div class="ta-search" :class="{ 'is-active': keyword }">
          <span class="ta-search-icon" aria-hidden="true">🔍</span>
          <input
            v-model="keyword"
            class="ta-search-input"
            aria-label="搜索漫画名称"
            enterkeyhint="search"
            :placeholder="`搜索${mediaName || '漫画'}...`"
            @keydown.enter="submitSearch"
          />
          <button
            v-if="keyword"
            class="ta-search-clear"
            title="清空"
            aria-label="清空搜索"
            @click="clearKeyword"
          >×</button>
          <button
            class="ta-search-submit"
            title="搜索"
            aria-label="搜索"
            @click="submitSearch"
          >搜索</button>
        </div>
      </template>
      <template #sort>
        <div class="ta-sort-chips" role="tablist" aria-label="排序方式">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            class="ta-sort-chip"
            :class="{ active: order === opt.value }"
            role="tab"
            :aria-selected="order === opt.value"
            @click="setOrder(opt.value)"
          >
            <span class="ta-sort-chip-icon" aria-hidden="true">{{ opt.icon }}</span>
            <span>{{ opt.label }}</span>
          </button>
        </div>
      </template>

      <MangaInfiniteList v-if="continuous" ref="feed" :media-id="mediaId" :order="order" :keyword="appliedKeyword">
        <template #default="{ rows }">
          <div class="ta-grid">
            <t-manga-card
              v-for="m in rows" v-batch-item="batch.item('manga', m)"
              :key="m.mangaId"
              :item="m"
              variant="A"
              :meta="`${m.chapterCount || 0} 章节`"
              @click="goMangaInfo(m)"
              @contextmenu="openThemeContextMenu($event, 'manga', m)"
            />
          </div>
        </template>
        <template #empty><div class="ta-empty">暂无漫画</div></template>
      </MangaInfiniteList>
      <template v-else>
        <div ref="gridStart" aria-hidden="true" />
        <div ref="gridRef" class="ta-grid">
          <t-manga-card
            v-for="m in list" v-batch-item="batch.item('manga', m)"
            :key="m.mangaId"
            :item="m"
            variant="A"
            :meta="`${m.chapterCount || 0} 章节`"
            @click="goMangaInfo(m)"
            @contextmenu="openThemeContextMenu($event, 'manga', m)"
          />
        </div>
        <PastelErrorState v-if="!loading && loadError" title="漫画列表加载失败" description="网络不稳定，请稍后重试" @retry="retryLoad" />
        <list-skeleton v-else-if="loading" />
        <div v-if="list.length === 0 && !loading && !loadError" class="ta-empty">暂无漫画</div>
        <div ref="gridEnd" class="manga-list-pagination">
          <media-pager
            v-if="!loading"
            :page="page"
            :page-size="pageSize"
            :count="total"
            :page-size-config="pageSizes"
            @page-change="pageChange"
          />
        </div>
      </template>
    </MangaListControls>
  </div>
</template>

<script lang="ts" setup>
import MangaListControls from '@/views/components/manga-list-controls.vue'
import { refreshBatchPage, useBatchSelection } from '@/views/composables/use-batch-selection'
import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import mangaApi from '@/api/manga'
import { userConfig } from '@/store'
import TMangaCard from '@/views/components/manga-card.vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import MediaPager from '@/components/media-pager.vue'
import { openThemeContextMenu } from '@/views/context-menu'
import { useMangaListPagination } from '@/views/composables/use-manga-list-pagination'
import MangaInfiniteList from '@/views/components/manga-infinite-list.vue'
import { preferencesStore } from '@/store/preferences'

const router = useRouter()
const route = useRoute()
const mediaId = computed(() => Number(route.params.mediaId) || 0)

const list = ref<any[]>([])
const gridRef = ref<HTMLElement | null>(null)
const continuous = computed(() => preferencesStore.mangaListLayout === 'infinite')
const feed = ref<InstanceType<typeof MangaInfiniteList> | null>(null)
const gridStart = ref<HTMLElement | null>(null)
const gridEnd = ref<HTMLElement | null>(null)
const keyword = ref('')
const appliedKeyword = ref('')
const order = computed({ get: () => userConfig.order, set: (v) => { userConfig.order = v } })
const { page, pageSize, pageSizes, setPage, measurementReady, automaticTitleLines } = useMangaListPagination(mediaId, gridRef, gridStart, gridEnd)
const total = ref(0)
const loading = ref(true)
const loadError = ref(false)
const mediaName = ref('')

const sortOptions = [
  { value: 'updateTimeDesc', label: '最近更新', icon: '🕒' },
  { value: 'createTimeDesc', label: '最近添加', icon: '✨' },
  { value: 'name', label: 'A → Z', icon: '⇅' },
  { value: 'nameDesc', label: 'Z → A', icon: '⇵' },
]

function search() {
  appliedKeyword.value = keyword.value.trim()
  page.value = 1
  loadData()
}

function setOrder(value: string) {
  order.value = value
}

watch(() => route.params.mediaId, () => {
  keyword.value = ''
  appliedKeyword.value = ''
  mediaName.value = ''
  loadData()
}, { immediate: true })

// 监听全局排序变化
watch(() => userConfig.order, () => {
  page.value = 1
  loadData()
})

watch([pageSize, measurementReady], ([value, ready], [oldValue, oldReady]) => {
  if (ready && (value !== oldValue || !oldReady)) loadData()
}, { flush: 'post' })

let loadScheduled = false
let loadSequence = 0

function loadData() {
  if (continuous.value) return
  if (!measurementReady.value) {
    loading.value = true
    return
  }
  if (loadScheduled) return
  loadScheduled = true
  queueMicrotask(() => {
    loadScheduled = false
    void performLoad()
  })
}

function pageChange(nextPage = 1, nextPageSize = pageSize.value) {
  setPage(nextPage, nextPageSize)
  loadData()
}

function retryLoad() {
  return performLoad()
}

async function performLoad() {
  if (continuous.value) return
  const sequence = ++loadSequence
  loading.value = true
  loadError.value = false
  list.value = []
  try {
    const res = await mangaApi.get(mediaId.value, page.value, pageSize.value, order.value, appliedKeyword.value)
    if (sequence !== loadSequence) return
    list.value = res?.list || res?.data?.list || []
    total.value = res?.count || res?.data?.count || 0
    mediaName.value = res?.mediaName || res?.data?.mediaName || mediaName.value
  } catch {
    if (sequence === loadSequence) loadError.value = true
  }
  if (sequence === loadSequence) loading.value = false
}

function goMangaInfo(m: any) {
	router.push(`/manga/${m.mangaId}`)
}

const batch = useBatchSelection()

watch(continuous, (enabled) => {
  if (enabled) loadSequence++
  else loadData()
})

function refreshBatch() {
  if (continuous.value) return feed.value?.refresh()
  return refreshBatchPage(loadBatchPage, page.value, () => Math.ceil(total.value / pageSize.value))
}

function loadBatchPage(nextPage: number) {
  setPage(nextPage, pageSize.value)
  return performLoad()
}
</script>

<style scoped>

.ta-search {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.4rem 0.4rem 1.2rem;
  background: var(--pastel-bg-soft, #F0EFF8);
  border: 1px solid transparent;
  border-radius: 999px;
  transition: background 0.15s, border-color 0.15s, box-shadow 0.15s;
}

.ta-search:focus-within,
.ta-search.is-active {
  background: var(--pastel-card, #fff);
  border-color: var(--pastel-primary, #6689F5);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--pastel-primary, #6689F5) 15%, transparent);
}

.ta-search-icon {
  font-size: 1.4rem;
  color: var(--pastel-text-3, #A0A4B8);
  flex-shrink: 0;
}

.ta-search-input {
  flex: 1;
  min-width: 0;
  padding: 0.6rem 0;
  font-size: 1.4rem;
  border: none;
  outline: none;
  background: transparent;
  color: var(--pastel-text, #252840);
}

.ta-search-input::placeholder {
  color: var(--pastel-text-3, #A0A4B8);
}

.ta-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  padding: 0;
  font-size: 1.4rem;
  line-height: 1;
  color: var(--pastel-text-2, #747A98);
  background: var(--pastel-border, #E5E4F3);
  border: none;
  border-radius: 50%;
  cursor: pointer;
  transition: background 0.15s;
}

.ta-search-clear:hover {
  background: var(--pastel-border-strong, #D8D7EB);
  color: var(--pastel-text, #252840);
}

.ta-search-submit {
  padding: 0.7rem 1.6rem;
  font-size: 1.3rem;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, var(--pastel-primary, #6689F5), color-mix(in srgb, var(--pastel-primary, #6689F5) 72%, var(--pastel-secondary, #A78BFA)));
  border: none;
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s, transform 0.1s;
}

.ta-search-submit:hover {
  background: var(--pastel-primary-hover, #5276E8);
}

.ta-search-submit:active {
  transform: scale(0.96);
}

.ta-sort-chips {
  display: flex;
  gap: 0.6rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 0.2rem;
  margin: 0 -0.2rem;
}

.ta-sort-chips::-webkit-scrollbar {
  display: none;
}

.ta-sort-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.6rem 1.2rem;
  font-size: 1.25rem;
  font-weight: 500;
  color: #4b5563;
  background: var(--pastel-bg-soft, #F0EFF8);
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.15s;
}

.ta-sort-chip:hover {
  background: var(--pastel-hover, #ECEBF8);
  color: var(--pastel-text, #252840);
}

.ta-sort-chip.active {
  color: #fff;
  background: var(--pastel-primary, #6689F5);
  border-color: var(--pastel-primary, #6689F5);
  box-shadow: 0 4px 12px color-mix(in srgb, var(--pastel-primary, #6689F5) 30%, transparent);
}

.ta-sort-chip-icon {
  font-size: 1.3rem;
  line-height: 1;
}

@media (max-width: 76.8rem) {
  .ta-search-input { font-size: 1.5rem; }
}

.ta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.8rem;
  row-gap: .8rem;
  min-width: 0;
}

.ta-empty {
  text-align: center;
  padding: 6rem;
  color: var(--pastel-text-3, #A0A4B8);
}

@media (max-width: 76.8rem) {
  .ta-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.2rem;
  }
}

@media (max-width: 48rem) {
  .ta-grid { gap: 0.8rem; }
}
</style>
