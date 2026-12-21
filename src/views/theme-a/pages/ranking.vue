<template>
	<div class="ta-manage-page pa-ranking-page">
		<div class="pa-ranking-head">
			<div class="pa-page-title">
				<h1>热门排行榜</h1>
				<p>基于全站真实阅读热度</p>
			</div>
			<button type="button" class="pa-ranking-refresh" :disabled="loading" @click="loadData">
				{{ loading ? '加载中…' : '刷新' }}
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
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import chartsApi from '@/api/charts'
import mangaApi from '@/api/manga'
import PastelSkeleton from '@/components/pastel-skeleton.vue'
import PastelEmpty from '@/components/pastel-empty.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import PastelMangaCard from '../components/pastel-manga-card.vue'
import { openThemeContextMenu } from '@/views/context-menu'

const router = useRouter()
const list = ref<any[]>([])
const loading = ref(true)
const error = ref(false)
let active = true

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
	const results = new Array<R>(items.length)
	let cursor = 0
	const runners = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
		while (cursor < items.length) {
			const index = cursor++
			results[index] = await worker(items[index])
		}
	})
	await Promise.all(runners)
	return results
}

async function loadData() {
	loading.value = true
	error.value = false
	try {
		const ranking = await chartsApi.ranking(100)
		const rawIds = Array.isArray(ranking)
			? ranking.map((item: any) => Number(item?.mangaId ?? item?.id))
			: []
		const ids = [...new Set(rawIds.filter((id: number) => Number.isFinite(id) && id > 0))].slice(0, 60)
		if (!ids.length) {
			if (active) list.value = []
			return
		}
		const results = await mapWithConcurrency(ids, 4, async (mangaId) => {
			try {
				const info: any = await mangaApi.get_manga_info(mangaId)
				return { mangaId, ...(info && typeof info === 'object' ? info : {}) }
			} catch {
				return null
			}
		})
		if (!active) return
		list.value = results.filter(Boolean)
	} catch {
		if (!active) return
		error.value = true
		list.value = []
	} finally {
		if (active) loading.value = false
	}
}

function goManga(item: any) {
	const id = Number(item?.mangaId || item?.id)
	if (!id) return
	void router.push(`/manga/${id}`)
}

onMounted(() => {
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
