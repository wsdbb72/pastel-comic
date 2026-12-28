<template>
  <ListPageControls
    class="search-page"
    :class="`search-page--${toolbarVariant}`"
    :variant="toolbarVariant"
    :kind="tab"
    :title="searched ? '搜索结果' : '搜索'"
    :total="loading ? 0 : count"
    :count-label="`共 ${count} 条${resultType}结果`"
    :batch="batch"
    :rows="list"
    :scope="JSON.stringify([batchKeyword, selectedMediaId])"
    :loading="loading"
    :refresh="refreshBatch"
  >
    <template #inlineSearch="{ disabled }">
      <ListPageSearch
        v-model="keyword"
        :variant="toolbarVariant"
        :label="`搜索${resultType}`"
        :placeholder="`搜索${resultType}`"
        :disabled="disabled"
        @search="submitSearch"
        @clear="submitSearch"
      />
    </template>

    <template #persistent="{ mobile }">
      <div class="search-persistent-row">
        <fieldset class="search-tabs" aria-label="搜索类型" :disabled="batch.locked.value">
          <TabsSwitcher v-model="tab" :variant="variant" :tabs="tabs" :segmented="!mobile" />
        </fieldset>
        <label v-if="!mobile && mediaList.length" class="search-media-filter">
          <span>媒体库</span>
          <select :value="selectedMediaId || ''" :disabled="batch.locked.value" aria-label="按媒体库分类筛选" @change="changeMediaFilter">
            <option value="">全部媒体库</option>
            <option v-for="media in mediaList" :key="media.mediaId" :value="media.mediaId">
              {{ media.mediaName || `媒体库 ${media.mediaId}` }}
            </option>
          </select>
        </label>
      </div>
    </template>

    <div v-if="mediaList.length" class="search-mobile-media-bar">
      <label class="search-media-filter">
        <span>媒体库</span>
        <select :value="selectedMediaId || ''" :disabled="batch.locked.value" aria-label="按媒体库分类筛选" @change="changeMediaFilter">
          <option value="">全部媒体库</option>
          <option v-for="media in mediaList" :key="media.mediaId" :value="media.mediaId">
            {{ media.mediaName || `媒体库 ${media.mediaId}` }}
          </option>
        </select>
      </label>
    </div>

    <div ref="listStart" aria-hidden="true" />
    <div class="touch-dom">
      <div v-if="tab === 'manga'" ref="listRef" class="search-grid">
        <MangaCard
          v-for="item in list" v-batch-item="batch.item('manga', item)"
          :key="item.mangaId"
          :item="item"
          :variant="variant"
          @click="go_manga(item)"
          @contextmenu="openThemeContextMenu($event, 'manga', item)"
        />
      </div>
      <div v-else ref="listRef" class="search-chapters">
        <ChapterItem
          v-for="item in list" v-batch-item="batch.item('chapter', item)"
          :key="item.chapterId"
          :item="item"
          :variant="variant"
          :sub="item.latest?.page ? `上次看到第 ${item.latest.page} 页` : '未读'"
          @click="go_read(item)"
          @contextmenu="openThemeContextMenu($event, 'chapter', item)"
        />
      </div>
      <ListSkeleton v-if="loading" />
    </div>

    <PastelErrorState
      v-if="error"
      title="搜索失败"
      :description="errorMessage || '请检查网络后重试'"
      @retry="retrySearch"
    />
    <template v-else>
      <MediaPager
        v-if="!loading"
        :page="page"
        :page-size="activePageSize || defaultPageSize"
        :count="count"
        :page-size-config="pageSizes"
        @page-change="page_change"
      />
      <p v-if="searched && !loading && !list.length" class="search-empty">未找到结果</p>
    </template>
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import mediaStatsApi from '@/api/media-stats'
import ListSkeleton from '@/components/list-skeleton.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import MediaPager from '@/components/media-pager.vue'
import ChapterItem from '@/views/components/chapter-item.vue'
import ListPageControls from '@/views/components/list-page-controls.vue'
import ListPageSearch from '@/views/components/list-page-search.vue'
import MangaCard from '@/views/components/manga-card.vue'
import TabsSwitcher from '@/views/components/tabs-switcher.vue'
import { useThemeSearchPage } from '@/views/composables/use-theme-search-page'
import { openThemeContextMenu } from '@/views/context-menu'
import { themeState } from '@/views/store'

defineOptions({ name: 'SearchPage' })

const tabs = [
  { label: '漫画', value: 'manga' },
  { label: '章节', value: 'chapter' },
]
const variant = computed(() => themeState.current)
const toolbarVariant = computed(() => variant.value.toLowerCase() as Lowercase<typeof variant.value>)
const {
  tab, keyword, batchKeyword, list, page, count, loading, searched, error, errorMessage,
  listRef, listStart, activePageSize, pageSizes, defaultPageSize, batch, submitSearch,
  page_change, refreshBatch, retrySearch, go_manga, go_read,
} = useThemeSearchPage()
const resultType = computed(() => tab.value === 'manga' ? '漫画' : '章节')
const route = useRoute()
const router = useRouter()
const mediaList = ref<any[]>([])
const selectedMediaId = computed(() => {
  const n = Number(route.query.mediaId)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
})

function changeMediaFilter(event: Event) {
  const value = Number((event.target as HTMLSelectElement).value) || 0
  const query = { ...route.query }
  if (value > 0) query.mediaId = String(value)
  else delete (query as any).mediaId
  void router.replace({ name: 't-search', query })
}

onMounted(async () => {
  try {
    const list = await mediaStatsApi.getMediaWithCounts()
    mediaList.value = Array.isArray(list) ? list : []
  } catch {
    mediaList.value = []
  }
})
</script>

<style scoped>
.search-persistent-row { display: flex; align-items: center; justify-content: space-between; gap: 1.2rem; flex-wrap: wrap; }
.search-mobile-media-bar { display: none; margin-bottom: 1.2rem; }
@media (max-width: 767px) {
  .search-mobile-media-bar { display: flex; align-items: center; }
}
.search-media-filter { display: inline-flex; align-items: center; gap: .6rem; font-size: 1.2rem; font-weight: 600; color: var(--fg2, #6b7280); }
.search-media-filter select { max-width: 18rem; height: 3.2rem; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--border, #e5e7eb); background: var(--bg2, #fff); color: var(--fg, #1f2937); font-size: 1.2rem; cursor: pointer; }
.search-page--d { max-width: 120rem; margin-inline: auto; }
.search-tabs { min-width: 0; margin: 0; padding: 0; border: none; }
.search-tabs :deep(.t-tabs) { margin-bottom: 0; }
.search-tabs :deep(.t-tab) { padding-block: 0.8rem; }
.search-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1.6rem; }
.search-page--a .search-grid {
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.2rem 1.8rem;
}
.search-chapters { display: flex; flex-direction: column; gap: 1rem; margin-bottom: 1.8rem; }
.search-empty { padding: 6rem 0; text-align: center; color: var(--fg2, #6b7280); }
</style>
