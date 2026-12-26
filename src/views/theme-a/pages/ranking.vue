<template>
	<div class="ta-manage-page pa-ranking-page">
		<div class="pa-ranking-head">
			<div class="pa-page-title">
				<h1>热门排行榜</h1>
				<p>基于全站真实阅读人数 · 收藏与近期活跃</p>
			</div>
			<button type="button" class="pa-ranking-refresh" :disabled="loading" @click="loadData">
				{{ loading ? '加载中…' : '刷新' }}
			</button>
		</div>

		<div v-if="mediaOptions.length > 1" class="pa-ranking-filters" role="tablist" aria-label="按媒体库筛选热度榜">
			<button
				v-for="opt in mediaOptions"
				:key="String(opt.id)"
				type="button"
				role="tab"
				class="pa-ranking-pill"
				:class="{ 'is-active': selectedMedia === opt.id }"
				:aria-selected="selectedMedia === opt.id"
				@click="selectMedia(opt.id)"
			>
				{{ opt.label }}
			</button>
		</div>

		<div v-if="loading" class="pa-ranking-skeleton">
			<PastelSkeleton variant="card" :count="12" />
		</div>
		<PastelErrorState v-else-if="error" title="排行榜加载失败" description="请稍后重试" @retry="loadData" />
		<PastelEmpty v-else-if="!list.length" title="暂无排行榜数据" description="阅读一些漫画后排行榜会自动生成" />
		<div v-else class="pa-ranking-grid">
			<PastelMangaCard
				v-for="(item, index) in list"
				:key="`rank-${item.mangaId}`"
				:item="item"
				:rank="index + 1"
				@click="goManga(item)"
				@contextmenu="openThemeContextMenu($event, 'manga', item)"
			/>
		</div>
	</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import chartsApi from '@/api/charts'
import mediaStatsApi from '@/api/media-stats'
import PastelSkeleton from '@/components/pastel-skeleton.vue'
import PastelEmpty from '@/components/pastel-empty.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import PastelMangaCard from '../components/pastel-manga-card.vue'
import { openThemeContextMenu } from '@/views/context-menu'
import { sortMediaLibraries } from '@/utils/media-categories'

const router = useRouter()
const list = ref<any[]>([])
const mediaList = ref<any[]>([])
const selectedMedia = ref<'all' | number>('all')
const loading = ref(true)
const error = ref(false)
let active = true
let requestSeq = 0

const mediaOptions = computed(() => [
	{ id: 'all' as const, label: '全站总榜' },
	...sortMediaLibraries(
		mediaList.value.filter((m: any) => Number(m?.mediaId) > 0)
	).map((m: any) => ({
		id: Number(m.mediaId),
		label: String(m.mediaName || `媒体库 ${m.mediaId}`),
	})),
])

async function loadLibraries() {
	try {
		const libs = await mediaStatsApi.getMediaWithCounts()
		if (!active) return
		mediaList.value = Array.isArray(libs) ? libs : []
	} catch {
		if (active) mediaList.value = []
	}
}

async function loadData() {
	const seq = ++requestSeq
	loading.value = true
	error.value = false
	try {
		const options = selectedMedia.value === 'all' ? {} : { mediaId: Number(selectedMedia.value) }
		const ranking = await chartsApi.ranking(100, options)
		const items = (Array.isArray(ranking) ? ranking : [])
			.map((item: any) => ({
				...(item || {}),
				mangaId: Number(item?.mangaId ?? item?.id),
			}))
			.filter((item: any) => Number.isFinite(item.mangaId) && item.mangaId > 0)
		if (!active || seq !== requestSeq) return
		list.value = items.slice(0, 60)
	} catch {
		if (!active || seq !== requestSeq) return
		error.value = true
		list.value = []
	} finally {
		if (active && seq === requestSeq) loading.value = false
	}
}

function selectMedia(id: 'all' | number) {
	if (selectedMedia.value === id) return
	selectedMedia.value = id
	void loadData()
}

function goManga(item: any) {
	const id = Number(item?.mangaId || item?.id)
	if (!id) return
	void router.push(`/manga/${id}`)
}

onMounted(() => {
	void loadLibraries()
	void loadData()
})
onBeforeUnmount(() => {
	active = false
})
</script>

<style scoped>
.pa-ranking-page { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
.pa-ranking-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pa-page-title h1 { margin: 0; font-size: 24px; font-weight: 800; color: var(--pastel-text, #252840); }
.pa-page-title p { margin: 4px 0 0; font-size: 12.5px; color: var(--pastel-text-3, #A0A4B8); }
.pa-ranking-refresh {
	height: 34px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-card-bg, rgba(255, 255, 255, 0.78)); color: var(--pastel-text-2, #747A98);
	font-size: 12px; font-weight: 700; cursor: pointer;
}
.pa-ranking-filters {
	display: flex; align-items: center; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px;
}
.pa-ranking-filters::-webkit-scrollbar { display: none; }
.pa-ranking-pill {
	height: 32px; padding: 0 13px; border-radius: 999px; white-space: nowrap; flex-shrink: 0;
	border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-card-bg, rgba(255, 255, 255, 0.72)); color: var(--pastel-text-2, #5c6382);
	font-size: 12px; font-weight: 650; cursor: pointer;
	transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.pa-ranking-pill:hover { transform: translateY(-1px); border-color: rgba(102, 137, 245, 0.45); }
.pa-ranking-pill.is-active {
	background: linear-gradient(135deg, #6689F5, #8E84F7); border-color: transparent; color: #fff;
}
:global(.sa-dark .pa-ranking-pill) {
	background: rgba(39, 43, 66, 0.72); border-color: rgba(255, 255, 255, 0.12); color: #c5cae3;
}
:global(.sa-dark .pa-ranking-pill.is-active) {
	background: linear-gradient(135deg, #7492FF, #9B84FA); color: #fff;
}
.pa-ranking-grid {
	display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px 14px; min-width: 0;
}
.pa-ranking-grid > * { min-width: 0; }
.pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px 14px; }
@media (min-width: 600px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 768px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
}
@media (min-width: 1280px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(5, minmax(0, 1fr)); }
}
@media (min-width: 1440px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(6, minmax(0, 1fr)); }
}
@media (min-width: 1800px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(7, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
	.pa-ranking-grid, .pa-ranking-skeleton :deep(.pastel-skeleton-wrap) { gap: 14px 12px; }
}
</style>
