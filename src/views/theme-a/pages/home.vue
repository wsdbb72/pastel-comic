<template>
	<div class="sa-home">
		<!-- Hero Banner：真实漫画随机轮转 + 液态玻璃渐进模糊过渡 -->
		<section class="pa-hero" aria-label="随机漫画推荐" @mouseenter="pauseCarousel" @mouseleave="resumeCarousel" @touchstart.passive="onHeroTouchStart" @touchend.passive="onHeroTouchEnd">
			<div class="pa-hero-track">
				<div
					v-for="(slide, index) in slides"
					:key="slide.id"
					class="pa-hero-slide"
					:class="{ 'is-active': index === currentSlide, 'is-fallback': slide.fallback }"
					:aria-hidden="index !== currentSlide"
				>
					<PastelHeroArt v-if="slide.fallback" :variant="slide.variant || 'sakura'" />
					<template v-else>
						<img v-if="heroBackground(slide)" class="pa-hero-bg" :src="heroBackground(slide)" alt="" draggable="false" @error="handleHeroImageError(slide)" />
						<div v-else class="pa-hero-bg pa-hero-bg--placeholder" aria-hidden="true" />
					</template>

					<!-- 核心：多层液态玻璃渐进模糊过渡 -->
					<div class="pa-hero-glass" aria-hidden="true">
						<span class="pa-hero-blur pa-hero-blur--deep" data-blur="34"></span>
						<span class="pa-hero-blur pa-hero-blur--mid" data-blur="18"></span>
						<span class="pa-hero-blur pa-hero-blur--soft" data-blur="8"></span>
						<span class="pa-hero-blur pa-hero-blur--fine" data-blur="3"></span>
						<span class="pa-hero-veil"></span>
						<span class="pa-hero-glint"></span>
					</div>

					<div class="pa-hero-content">
						<span class="pa-hero-eyebrow"><PastelIcon name="sparkles" :size="13" /> {{ slide.eyebrow }}</span>
						<h1 :title="slide.title">{{ slide.title }}</h1>
						<div v-if="!slide.fallback" class="pa-hero-chips">
							<span class="pa-hero-chip"><PastelIcon name="user" :size="12" /><span>{{ slide.author }}</span></span>
							<span class="pa-hero-chip"><PastelIcon name="library" :size="12" /><span>{{ slide.mediaName }}</span></span>
							<span class="pa-hero-chip"><PastelIcon name="book-open" :size="12" /><span>{{ slide.chapterCount }} 章</span></span>
						</div>
						<p>{{ slide.description }}</p>
						<div class="pa-hero-actions">
							<button type="button" class="pa-hero-cta" @click="readSlide(slide)">
								<PastelIcon name="play" :size="15" />
								<span>{{ slide.fallback ? '探索漫画' : '立即阅读' }}</span>
							</button>
							<button v-if="!slide.fallback" type="button" class="pa-hero-cta pa-hero-cta--ghost" @click="goManga(slide)">
								<PastelIcon name="book-open" :size="15" />
								<span>查看详情</span>
							</button>
						</div>
					</div>

					<button
						v-if="!slide.fallback"
						type="button"
						class="pa-hero-cover-card"
						:aria-label="`查看《${slide.title}》详情`"
						@click="goManga(slide)"
					>
						<span class="pa-hero-cover-frame">
							<MediaCover
								:file="slide.cover"
								cover-kind="manga"
								:cover-id="slide.mangaId"
								:cover-version="slide.coverVersion"
								:seed="slide.mangaId"
								variant="A"
								fit="cover"
							>
								<img
									v-if="heroBackground(slide)"
									class="pa-hero-cover-img"
									:src="heroBackground(slide)"
									:alt="slide.title"
									draggable="false"
									@error="handleHeroImageError(slide)"
								/>
							</MediaCover>
						</span>
					</button>
				</div>
			</div>

			<button v-if="slides.length > 1" type="button" class="pa-hero-arrow is-prev" aria-label="上一部" @click="prevSlide">
				<PastelIcon name="chevron-left" :size="18" />
			</button>
			<button v-if="slides.length > 1" type="button" class="pa-hero-arrow is-next" aria-label="下一部" @click="nextSlide">
				<PastelIcon name="chevron-right" :size="18" />
			</button>

			<div v-if="slides.length > 1" class="pa-hero-dots" role="tablist" aria-label="轮播切换">
				<button
					v-for="(slide, index) in slides"
					:key="slide.id"
					type="button"
					:class="{ active: index === currentSlide }"
					:aria-label="`切换到第 ${index + 1} 张`"
					:aria-selected="index === currentSlide"
					@click="goSlide(index)"
				/>
			</div>
		</section>

		<!-- 数据概览 -->
		<section class="pa-stats" aria-label="数据概览">
			<div class="pa-stat-card">
				<span class="pa-stat-icon is-blue"><PastelIcon name="library" :size="19" /></span>
				<div><strong>{{ statsData.mangaCount.toLocaleString() }}</strong><small>漫画总数</small></div>
				<em>+{{ statsData.mangaWeekAdd.toLocaleString() }} 本周</em>
			</div>
			<div class="pa-stat-card">
				<span class="pa-stat-icon is-purple"><PastelIcon name="book-open" :size="19" /></span>
				<div><strong>{{ statsData.chapterCount.toLocaleString() }}</strong><small>章节总数</small></div>
				<em>+{{ statsData.chapterWeekAdd.toLocaleString() }} 本周</em>
			</div>
			<div class="pa-stat-card">
				<span class="pa-stat-icon is-pink"><PastelIcon name="flame" :size="19" /></span>
				<div><strong>{{ statsData.readToday.toLocaleString() }}</strong><small>今日阅读</small></div>
				<em>章</em>
			</div>
			<div class="pa-stat-card">
				<span class="pa-stat-icon is-mint"><PastelIcon name="clock" :size="19" /></span>
				<div><strong>{{ statsData.readThisWeek.toLocaleString() }}</strong><small>本周阅读</small></div>
				<em>章</em>
			</div>
		</section>

		<!-- 分类快捷筛选栏：基于真实媒体库动态生成 -->
		<div class="pa-category-bar" role="tablist" aria-label="分类筛选">
			<button
				v-for="cat in categoryOptions"
				:key="String(cat.id)"
				type="button"
				class="pa-pill"
				:class="{ 'is-active': selectedCategory === cat.id }"
				role="tab"
				:aria-selected="selectedCategory === cat.id"
				@click="selectCategory(cat.id)"
			>
				<PastelIcon v-if="cat.id === 'all'" name="sparkles" :size="13" />
				<PastelIcon v-else name="folder" :size="13" />
				{{ cat.label }}
			</button>
		</div>

		<!-- 继续阅读 -->
		<section v-if="continueList.length" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar" />
					<h2>继续阅读</h2>
				</div>
				<button type="button" class="pa-more-link" @click="router.push('/history')">查看全部 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>
			<div class="pa-continue-grid">
				<TContinueItem
					v-for="item in continueList"
					:key="`${item.mangaId}-${item.chapterId}`"
					:item="item"
					variant="A"
					@click="goRead(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
				/>
			</div>
		</section>

		<!-- 最近更新 -->
		<section id="sa-home-latest" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar" />
					<h2>最近更新</h2>
					<span class="pa-section-sub">{{ currentCategoryLabel }} · {{ filteredLatest.length }} 部</span>
				</div>
				<button type="button" class="pa-more-link" @click="goLatestMore">查看更多 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>

			<div v-if="loadingLatest" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="12" />
			</div>
			<PastelErrorState v-else-if="latestError" title="最近更新加载失败" :description="latestErrorText" @retry="retryLatest" />
			<PastelEmpty v-else-if="!filteredLatest.length" title="暂无最近更新" description="导入漫画或稍后再来看看" />
			<div v-else class="pa-manga-grid">
				<PastelMangaCard
					v-for="item in filteredLatest"
					:key="item.mangaId"
					:item="item"
					:progress="progressFor(item)"
					@click="goManga(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
				/>
			</div>
		</section>

		<!-- 热门推荐（存在真实热度接口数据时展示） -->
		<section v-if="loadingHot || hotList.length" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar is-pink" />
					<h2>热门推荐</h2>
					<span class="pa-section-sub">基于全站真实阅读热度</span>
				</div>
			</div>
			<div v-if="loadingHot" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="6" />
			</div>
			<PastelErrorState v-else-if="hotError" title="热门推荐加载失败" @retry="retryHot" />
			<div v-else class="pa-manga-grid">
				<PastelMangaCard
					v-for="(item, index) in hotList"
					:key="`hot-${item.mangaId}`"
					:item="item"
					:rank="index + 1"
					:progress="progressFor(item)"
					@click="goManga(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
				/>
			</div>
		</section>

		<!-- 精选书架（基于真实收藏数据，无收藏时不展示假排行） -->
		<section v-if="loadingShelf || shelfList.length" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar is-purple" />
					<h2>精选书架</h2>
					<span class="pa-section-sub">来自你的真实收藏</span>
				</div>
				<button type="button" class="pa-more-link" @click="router.push('/collect')">进入书架 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>
			<div v-if="loadingShelf" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="6" />
			</div>
			<div v-else class="pa-manga-grid">
				<PastelMangaCard
					v-for="item in shelfList"
					:key="`shelf-${item.mangaId || item.collectId}`"
					:item="item"
					:progress="progressFor(item)"
					@click="goManga(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
				/>
			</div>
		</section>
	</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import latestApi from '@/api/latest'
import chartsApi from '@/api/charts'
import collectApi from '@/api/collect'
import mangaApi from '@/api/manga'
import mediaStatsApi from '@/api/media-stats'
import imageApi from '@/api/image'
import PastelIcon from '@/components/pastel-icon.vue'
import PastelHeroArt from '../components/pastel-hero-art.vue'
import PastelMangaCard from '../components/pastel-manga-card.vue'
import PastelSkeleton from '@/components/pastel-skeleton.vue'
import PastelEmpty from '@/components/pastel-empty.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import MediaCover from '@/views/components/media-cover.vue'
import TContinueItem from '@/views/components/continue-item.vue'
import { openThemeContextMenu } from '@/views/context-menu'
import { useGoRead } from '@/views/composables'
import { useCollectionStatusStore } from '@/views/stores/collection-status'
import { themeListKeys, useThemeListStateStore } from '@/views/stores/list-state'

const router = useRouter()
const listState = useThemeListStateStore()
const collectionStatus = useCollectionStatusStore()
const { goRead } = useGoRead({ withPageJump: true, syncGlobalNames: true })

interface HeroSlide {
	id: string
	mangaId: number
	title: string
	author: string
	mediaName: string
	chapterCount: number
	description: string
	cover: string
	coverVersion: string
	chapterId: number
	eyebrow: string
	variant?: 'sakura' | 'campus' | 'starry'
	fallback?: boolean
}

const fallbackSlides: HeroSlide[] = [
	{
		id: 'welcome-sakura',
		mangaId: 0,
		title: '欢迎来到宇宙漫画',
		author: '',
		mediaName: '',
		chapterCount: 0,
		description: '发现喜欢的故事，收藏每一份精彩。导入漫画后这里会自动展示你的专属推荐。',
		cover: '',
		coverVersion: '',
		chapterId: 0,
		eyebrow: 'Pastel Comic',
		variant: 'sakura',
		fallback: true,
	},
	{
		id: 'welcome-campus',
		mangaId: 0,
		title: '漫画，让生活更有趣',
		author: '',
		mediaName: '',
		chapterCount: 0,
		description: '在柔和的色彩里，遇见下一段心动故事。',
		cover: '',
		coverVersion: '',
		chapterId: 0,
		eyebrow: '校园与幻想 · 新番连载',
		variant: 'campus',
		fallback: true,
	},
	{
		id: 'welcome-starry',
		mangaId: 0,
		title: '沉浸阅读 · 跨端同步',
		author: '',
		mediaName: '',
		chapterCount: 0,
		description: '手机、平板与 WebView App，随时续读每一页。',
		cover: '',
		coverVersion: '',
		chapterId: 0,
		eyebrow: '跨端体验 · 随时续读',
		variant: 'starry',
		fallback: true,
	},
]

const heroSlides = ref<HeroSlide[]>([])
const heroBgMap = ref<Record<string, string>>({})
const slides = computed<HeroSlide[]>(() => heroSlides.value.length ? heroSlides.value : fallbackSlides)
const currentSlide = ref(0)
let carouselTimer: number | undefined
let heroTouchX = 0

function startCarousel() {
	pauseCarousel()
	if (slides.value.length < 2) return
	carouselTimer = window.setInterval(() => {
		currentSlide.value = (currentSlide.value + 1) % slides.value.length
	}, 6000)
}
function pauseCarousel() {
	if (carouselTimer) { window.clearInterval(carouselTimer); carouselTimer = undefined }
}
function resumeCarousel() { startCarousel() }
function goSlide(index: number) {
	currentSlide.value = index
	startCarousel()
}
function nextSlide() { goSlide((currentSlide.value + 1) % slides.value.length) }
function prevSlide() { goSlide((currentSlide.value + slides.value.length - 1) % slides.value.length) }
function onHeroTouchStart(event: TouchEvent) {
	heroTouchX = event.touches[0]?.clientX ?? 0
	pauseCarousel()
}
function onHeroTouchEnd(event: TouchEvent) {
	const delta = (event.changedTouches[0]?.clientX ?? 0) - heroTouchX
	if (Math.abs(delta) > 40 && slides.value.length > 1) {
		currentSlide.value = (currentSlide.value + (delta < 0 ? 1 : slides.value.length - 1)) % slides.value.length
	}
	startCarousel()
}

function shuffle<T>(list: T[]): T[] {
	const arr = [...list]
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1))
		;[arr[i], arr[j]] = [arr[j], arr[i]]
	}
	return arr
}

function asText(value: any): string {
	if (typeof value === 'string') {
		const text = value.trim()
		return text && text !== 'null' && text !== 'undefined' ? text : ''
	}
	if (typeof value === 'number') return String(value)
	if (Array.isArray(value)) {
		return value
			.map((entry: any) => (typeof entry === 'string' ? entry : entry?.name || entry?.tagName || entry?.authorName || ''))
			.map((entry: string) => entry.trim())
			.filter(Boolean)
			.join('、')
	}
	if (value && typeof value === 'object') return asText(value.name || value.title || value.authorName || '')
	return ''
}

function coverOf(item: any): string {
	return asText(
		item?.mangaCover || item?.cover || item?.coverPath || item?.poster
			|| item?.posterPath || item?.thumbnail || item?.mangaPoster || item?.image
	)
}

function descriptionOf(item: any, name: string) {
	const raw = asText(
		item?.mangaDesc || item?.description || item?.introduce || item?.intro
			|| item?.bio || item?.summary || item?.mangaSummary || item?.desc
	)
	if (raw) return raw
	return `在柔和的色彩里展开《${name}》的故事，点击立即阅读或查看详情，继续这段心动旅程。`
}

function extractList(payload: any): any[] {
	if (!payload) return []
	if (Array.isArray(payload)) return payload
	if (Array.isArray(payload.list)) return payload.list
	if (Array.isArray(payload.data?.list)) return payload.data.list
	if (Array.isArray(payload.records)) return payload.records
	if (Array.isArray(payload.data?.records)) return payload.data.records
	return []
}

function mergeItemWithInfo(item: any, info: any) {
	const base: Record<string, any> = {}
	for (const [key, value] of Object.entries(item || {})) {
		if (value !== undefined && value !== null && value !== '') base[key] = value
	}
	const extra: Record<string, any> = {}
	for (const [key, value] of Object.entries(info || {})) {
		if (value !== undefined && value !== null && value !== '') extra[key] = value
	}
	return { ...extra, ...base }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
	let timer: number | undefined
	try {
		return await Promise.race([
			promise,
			new Promise<null>((resolve) => {
				timer = window.setTimeout(() => resolve(null), ms)
			}),
		])
	} catch {
		return null
	} finally {
		if (timer) window.clearTimeout(timer)
	}
}

async function loadLibraryMangaPool(): Promise<any[]> {
	let libraries = mediaList.value
	if (!libraries.length) {
		try {
			libraries = await mediaStatsApi.getMediaWithCounts()
		} catch {
			libraries = []
		}
	}
	const mediaIds = [...new Set(
		libraries
			.map((media: any) => Number(media?.mediaId ?? media?.id))
			.filter((id: number) => Number.isFinite(id) && id > 0)
	)].slice(0, 16)
	if (!mediaIds.length) return []
	const settled = await Promise.allSettled(
		mediaIds.map(async (mediaId) => {
			const res: any = await mangaApi.get(mediaId, 1, 60)
			return extractList(res)
		})
	)
	const items: any[] = []
	for (const result of settled) {
		if (result.status === 'fulfilled' && Array.isArray(result.value)) {
			items.push(...result.value)
		}
	}
	return items
}

function normalizeHeroCandidates(pool: any[]): any[] {
	const seen = new Set<number>()
	const candidates: any[] = []
	for (const item of pool) {
		const mangaId = Number(item?.mangaId ?? item?.id)
		if (!Number.isFinite(mangaId) || mangaId <= 0 || seen.has(mangaId)) continue
		seen.add(mangaId)
		candidates.push({ ...item, mangaId })
	}
	return candidates
}

function buildHeroSlide(
	entry: { item: any; coverUrl: string; cover: string; version: string },
	info: any,
	index: number,
	continueById: Map<number, any>,
	mediaNameById: Map<number, string>
): HeroSlide {
	const merged = mergeItemWithInfo(entry.item, info)
	const mangaId = Number(merged.mangaId)
	const title = asText(merged.mangaName || merged.title || merged.name) || `未命名漫画 ${mangaId}`
	const cont = continueById.get(mangaId)
	const mediaId = Number(merged.mediaId)
	const author = asText(
		merged.author || merged.mangaAuthor || merged.authorName || merged.writer || merged.artist
	) || '未知作者'
	const mediaName = asText(merged.mediaName)
		|| mediaNameById.get(mediaId)
		|| (Number.isFinite(mediaId) && mediaId > 0 ? `媒体库 ${mediaId}` : '精选推荐')
	const chapterCount = Math.max(
		0,
		Number(merged.chapterCount ?? merged.chapterNum ?? merged.latest?.chapterCount ?? 0) || 0
	)
	const eyebrow = cont
		? '继续阅读 · 随机漫游'
		: index === 0 ? '每日精选 · 随机漫游' : 'Pastel Comic · 随机推荐'
	return {
		id: `manga-${mangaId}`,
		mangaId,
		title,
		author,
		mediaName,
		chapterCount,
		description: descriptionOf(merged, title),
		cover: coverOf(merged) || entry.cover,
		coverVersion: entry.version,
		chapterId: Number(cont?.chapterId || merged.chapterId || 0),
		eyebrow,
	}
}

let heroRefreshing = false

async function refreshHeroSlides(force = false) {
	if (!force && heroSlides.value.length) return
	if (heroRefreshing) return
	heroRefreshing = true
	try {
		const basePool = [...continueList.value, ...hotList.value, ...latestList.value, ...shelfList.value]
		let candidates = normalizeHeroCandidates(basePool)
		const explicitCoverCount = candidates.filter(item => Boolean(coverOf(item))).length
		if (candidates.length < 12 || explicitCoverCount < 6) {
			const libraryItems = await loadLibraryMangaPool()
			candidates = normalizeHeroCandidates([...basePool, ...libraryItems])
		}
		if (!candidates.length || !active) return

		candidates = shuffle(candidates)
		const loaded: Array<{ item: any; coverUrl: string; cover: string; version: string }> = []
		let cursor = 0
		while (loaded.length < 6 && cursor < candidates.length) {
			const batch = candidates.slice(cursor, cursor + 12)
			cursor += batch.length
			const settled = await Promise.all(
				batch.map(async (item) => {
					const mangaId = Number(item?.mangaId)
					if (!Number.isFinite(mangaId) || mangaId <= 0) return null
					const cover = coverOf(item)
					const version = asText(item?.updateTime)
					try {
						const url = await imageApi.getCover({
							kind: 'manga',
							id: mangaId,
							file: cover,
							version,
							priority: 100,
						})
						return url ? { item, coverUrl: String(url), cover, version } : null
					} catch {
						return null
					}
				})
			)
			for (const entry of settled) {
				if (entry) loaded.push(entry)
				if (loaded.length >= 6) break
			}
		}
		if (!active || !loaded.length) return

		const chosen = loaded.slice(0, 6)
		const continueById = new Map<number, any>()
		for (const item of continueList.value) {
			const id = Number(item?.mangaId)
			if (Number.isFinite(id) && id > 0) continueById.set(id, item)
		}
		const mediaNameById = new Map<number, string>()
		for (const media of mediaList.value) {
			const id = Number(media?.mediaId ?? media?.id)
			if (Number.isFinite(id) && id > 0) {
				mediaNameById.set(id, asText(media?.mediaName || media?.name) || `媒体库 ${id}`)
			}
		}

		const infos = await Promise.all(
			chosen.map(async (entry) => {
				const needsInfo = !coverOf(entry.item) || !entry.item.mangaName || !asText(entry.item.author || entry.item.mangaAuthor)
				if (!needsInfo) return null
				try {
					const info = await withTimeout(mangaApi.get_manga_info(Number(entry.item.mangaId)), 4000)
					return info && typeof info === 'object' ? info : null
				} catch {
					return null
				}
			})
		)
		if (!active) return

		const next = chosen.map((entry, index) =>
			buildHeroSlide(entry, infos[index], index, continueById, mediaNameById)
		)
		const nextBg: Record<string, string> = {}
		for (const entry of chosen) {
			const mangaId = Number(entry.item.mangaId)
			if (mangaId > 0 && entry.coverUrl) nextBg[`manga-${mangaId}`] = entry.coverUrl
		}
		heroBgMap.value = nextBg
		heroSlides.value = next
		if (currentSlide.value >= next.length) currentSlide.value = 0
		startCarousel()
	} finally {
		heroRefreshing = false
	}
}

function heroBackground(slide: HeroSlide) {
	return heroBgMap.value[slide.id] || ''
}
function handleHeroImageError(slide: HeroSlide) {
	if (heroBgMap.value[slide.id]) {
		const next = { ...heroBgMap.value }
		delete next[slide.id]
		heroBgMap.value = next
	}
}

watch(() => slides.value.length, () => {
	if (currentSlide.value >= slides.value.length) currentSlide.value = 0
	startCarousel()
})

const statsData = ref({
	mangaCount: 0,
	chapterCount: 0,
	mangaWeekAdd: 0,
	chapterWeekAdd: 0,
	readToday: 0,
	readThisWeek: 0,
})
const continueList = ref<any[]>([])
const latestList = ref<any[]>([])
const mediaList = ref<any[]>([])
const shelfList = ref<any[]>([])
const hotList = ref<any[]>([])
const loadingLatest = ref(true)
const latestError = ref(false)
const latestErrorText = ref('网络开小差了，请稍后重试')
const loadingHot = ref(true)
const hotError = ref(false)
const loadingShelf = ref(true)
const selectedCategory = ref<'all' | number>('all')
let active = true

async function loadStats() {
	try {
		const res = await chartsApi.get_count()
		if (!active) return
		statsData.value = { ...statsData.value, ...(res || {}) }
	} catch { /* keep zeros */ }
}

async function loadContinue() {
	try {
		const list = await latestApi.get_progress(1, 6)
		if (!active) return
		continueList.value = Array.isArray(list) ? list : []
	} catch {
		if (active) continueList.value = []
	}
}

let latestRequestSeq = 0
function wait(ms: number) {
	return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}
function canRetryLatest(error: any) {
	const status = Number(error?.response?.status || 0)
	if (status === 401 || status === 403 || status === 404) return false
	if (error?.code === 'ERR_CANCELED' || error?.name === 'AbortError') return false
	// 网络断开、超时、5xx 或限流：短暂退避后自动补一次请求。
	return status === 0 || status === 408 || status === 429 || status >= 500
}
async function loadLatest() {
	const seq = ++latestRequestSeq
	loadingLatest.value = true
	latestError.value = false
	latestErrorText.value = '网络开小差了，请稍后重试'
	try {
		let res: any
		try {
			res = await latestApi.get(1, 36)
		} catch (error) {
			if (!active || seq !== latestRequestSeq) return
			if (!canRetryLatest(error)) throw error
			await wait(420)
			if (!active || seq !== latestRequestSeq) return
			res = await latestApi.get(1, 36)
		}
		if (!active || seq !== latestRequestSeq) return
		const list = Array.isArray(res) ? res : (res?.list || res?.data?.list || [])
		latestList.value = Array.isArray(list) ? list : []
		latestError.value = false
	} catch {
		if (!active || seq !== latestRequestSeq) return
		latestError.value = true
		latestErrorText.value = '网络连接不稳定，已自动重试仍未成功，请稍后再试'
		latestList.value = []
	} finally {
		if (active && seq === latestRequestSeq) loadingLatest.value = false
	}
}

async function loadLibraries() {
	try {
		const list = await mediaStatsApi.getMediaWithCounts()
		if (!active) return
		mediaList.value = Array.isArray(list) ? list : []
	} catch {
		if (active) mediaList.value = []
	}
}

async function loadShelf() {
	loadingShelf.value = true
	try {
		const res = await collectApi.get('manga', 1, 10, 'updateTimeDesc')
		if (!active) return
		const list = res?.list || res?.data?.list || (Array.isArray(res) ? res : [])
		shelfList.value = (Array.isArray(list) ? list : []).slice(0, 10)
	} catch {
		if (active) shelfList.value = []
	} finally {
		if (active) loadingShelf.value = false
	}
}

async function loadHot() {
	loadingHot.value = true
	hotError.value = false
	try {
		const ranking = await chartsApi.ranking(30)
		const rawIds = Array.isArray(ranking)
			? ranking.map((item: any) => Number(item?.mangaId ?? item?.id))
			: []
		const ids = [...new Set(rawIds.filter((id: number) => Number.isFinite(id) && id > 0))].slice(0, 10)
		if (!ids.length) {
			if (active) hotList.value = []
			return
		}
		const byId = new Map<number, any>()
		for (const item of [...shelfList.value, ...continueList.value, ...latestList.value]) {
			const id = Number(item?.mangaId)
			if (Number.isFinite(id) && id > 0 && !byId.has(id)) byId.set(id, item)
		}
		const missing = ids.filter(id => !byId.has(id)).slice(0, 8)
		if (missing.length) {
			const fetched = await Promise.allSettled(missing.map(id => mangaApi.get_manga_info(id)))
			fetched.forEach((result, index) => {
				if (result.status === 'fulfilled' && result.value && typeof result.value === 'object') {
					const value: any = result.value
					byId.set(missing[index], { mangaId: missing[index], ...value })
				}
			})
		}
		if (!active) return
		hotList.value = ids.map(id => byId.get(id)).filter(Boolean).slice(0, 10)
	} catch {
		if (!active) return
		hotError.value = true
		hotList.value = []
	} finally {
		if (active) loadingHot.value = false
	}
}

async function retryLatest() {
	await loadLatest()
	void loadHot()
}
function retryHot() { void loadHot() }

const categoryOptions = computed(() => [
	{ id: 'all' as const, label: '全部' },
	...mediaList.value
		.filter((media: any) => media && media.mediaId !== undefined && media.mediaId !== null)
		.map((media: any) => ({ id: Number(media.mediaId), label: String(media.mediaName || `媒体库 ${media.mediaId}`) })),
])

const currentCategoryLabel = computed(() => {
	if (selectedCategory.value === 'all') return '全部'
	return categoryOptions.value.find(cat => cat.id === selectedCategory.value)?.label || '全部'
})

const filteredLatest = computed(() => {
	if (selectedCategory.value === 'all') return latestList.value
	const id = Number(selectedCategory.value)
	return latestList.value.filter((item: any) => Number(item?.mediaId) === id)
})

function selectCategory(id: 'all' | number) {
	if (id === 'all') {
		selectedCategory.value = 'all'
		return
	}
	const hasMediaIds = latestList.value.some((item: any) => item?.mediaId !== undefined && item?.mediaId !== null)
	if (latestList.value.length && !hasMediaIds) {
		listState.remove(themeListKeys.manga(id))
		void router.push(`/media/${id}`)
		return
	}
	selectedCategory.value = id
}

const progressMap = computed(() => {
	const map = new Map<number, number>()
	for (const item of continueList.value) {
		const id = Number(item?.mangaId)
		if (!Number.isFinite(id) || id <= 0) continue
		const pct = item?.finish || Number(item?.finish) > 0
			? 100
			: Number(item?.count) > 0
				? Math.min(100, Math.max(0, Math.round((Number(item?.page || 0) / Number(item.count)) * 100)))
				: 0
		map.set(id, pct)
	}
	return map
})
function progressFor(item: any) {
	return progressMap.value.get(Number(item?.mangaId)) || 0
}

function readSlide(slide: HeroSlide) {
	if (slide.fallback) {
		const target = document.getElementById('sa-home-latest')
		target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
		return
	}
	const cont = continueList.value.find((item: any) => Number(item?.mangaId) === slide.mangaId)
	if (cont && Number(cont.chapterId || slide.chapterId) > 0) {
		goRead(cont)
		return
	}
	void router.push(`/manga/${slide.mangaId}/chapters`)
}
function goManga(item: any) {
	const id = Number(item?.mangaId || item?.id)
	if (!id) return
	void router.push(`/manga/${id}`)
}
function goLatestMore() {
	if (selectedCategory.value !== 'all') {
		listState.remove(themeListKeys.manga(selectedCategory.value))
		void router.push(`/media/${selectedCategory.value}`)
		return
	}
	void router.push('/media')
}

onMounted(async () => {
	void collectionStatus.ensureLoaded()
	startCarousel()
	await Promise.allSettled([loadStats(), loadContinue(), loadLatest(), loadLibraries(), loadShelf()])
	if (!active) return
	await refreshHeroSlides(true)
	if (!active) return
	void loadHot().then(() => {
		if (active && !heroSlides.value.length) void refreshHeroSlides(true)
	})
})

onBeforeUnmount(() => {
	active = false
	pauseCarousel()
})
</script>

<style scoped>
.sa-home {
	display: flex;
	flex-direction: column;
	gap: 26px;
	min-width: 0;
}

/* ---- Hero：随机漫画轮转 + 液态玻璃渐进模糊过渡 ---- */
.pa-hero {
	position: relative;
	height: 280px;
	border-radius: 22px;
	overflow: hidden;
	background: linear-gradient(135deg, #e5e9ff, #f2e6ff 52%, #ffe9f3);
	box-shadow: var(--glass-border, inset 0 1px 0 rgba(255,255,255,.72)), var(--glass-shadow, 0 14px 38px rgba(88,96,156,.16));
	isolation: isolate;
}
.pa-hero::after {
	content: "";
	position: absolute;
	inset: 0;
	z-index: 2;
	pointer-events: none;
	opacity: 0.16;
	mix-blend-mode: soft-light;
	background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");
}
.pa-hero-track { position: absolute; inset: 0; }
.pa-hero-slide {
	position: absolute;
	inset: 0;
	opacity: 0;
	transform: scale(1.012);
	transition: opacity 520ms ease, transform 820ms cubic-bezier(0.2, 0.7, 0.3, 1);
	pointer-events: none;
}
.pa-hero-slide.is-active { opacity: 1; transform: scale(1); pointer-events: auto; }
.pa-hero-bg {
	position: absolute;
	inset: 0;
	z-index: 0;
	width: 100%;
	height: 100%;
	display: block;
	object-fit: cover;
	object-position: center;
	transform: scale(1.06);
	filter: saturate(1.08) brightness(1.03);
	transition: transform 7s ease, filter 520ms ease;
}
.pa-hero-slide.is-active .pa-hero-bg { transform: scale(1.06); }
.pa-hero-bg--placeholder {
	background:
		radial-gradient(circle at 22% 20%, rgba(102, 137, 245, 0.42), transparent 48%),
		radial-gradient(circle at 78% 28%, rgba(167, 139, 250, 0.40), transparent 46%),
		radial-gradient(circle at 62% 86%, rgba(242, 139, 184, 0.34), transparent 48%),
		linear-gradient(135deg, #dfe6ff, #f3e3ff 54%, #ffe6f2);
}
.pa-hero-slide.is-fallback :deep(.pastel-hero-art) { opacity: 0.96; }

/* 多层液态玻璃渐进模糊：
   从右（清晰封面，mask 全透明）向左逐层叠加 3px → 8px → 18px → 34px 模糊，
   再用融合玻璃底色把左侧柔和地融合成可读的文字区。 */
.pa-hero-glass {
	position: absolute;
	inset: 0;
	z-index: 1;
	pointer-events: none;
	overflow: hidden;
}
.pa-hero-blur {
	position: absolute;
	inset: 0;
	-webkit-mask-image: var(--mask);
	mask-image: var(--mask);
}
.pa-hero-blur--deep {
	backdrop-filter: blur(34px) saturate(165%);
	-webkit-backdrop-filter: blur(34px) saturate(165%);
	--mask: linear-gradient(to left, transparent 0%, transparent 28%, rgba(0, 0, 0, 0.12) 42%, rgba(0, 0, 0, 0.58) 60%, rgba(0, 0, 0, 0.92) 78%, #000 90%, #000 100%);
}
.pa-hero-blur--mid {
	backdrop-filter: blur(18px) saturate(155%);
	-webkit-backdrop-filter: blur(18px) saturate(155%);
	--mask: linear-gradient(to left, transparent 0%, transparent 18%, rgba(0, 0, 0, 0.14) 32%, rgba(0, 0, 0, 0.62) 52%, #000 72%, #000 100%);
}
.pa-hero-blur--soft {
	backdrop-filter: blur(8px) saturate(148%);
	-webkit-backdrop-filter: blur(8px) saturate(148%);
	--mask: linear-gradient(to left, transparent 0%, transparent 10%, rgba(0, 0, 0, 0.16) 24%, rgba(0, 0, 0, 0.68) 44%, #000 64%, #000 100%);
}
.pa-hero-blur--fine {
	backdrop-filter: blur(3px) saturate(142%);
	-webkit-backdrop-filter: blur(3px) saturate(142%);
	--mask: linear-gradient(to left, transparent 0%, transparent 4%, rgba(0, 0, 0, 0.22) 16%, rgba(0, 0, 0, 0.78) 36%, #000 56%, #000 100%);
}
.pa-hero-veil {
	position: absolute;
	inset: 0;
	background:
		radial-gradient(circle at 12% 16%, rgba(102, 137, 245, 0.16), transparent 42%),
		radial-gradient(circle at 38% 92%, rgba(242, 139, 184, 0.12), transparent 46%),
		linear-gradient(to left,
			rgba(250, 248, 255, 0.02) 0%,
			rgba(248, 246, 255, 0.08) 32%,
			rgba(246, 244, 255, 0.42) 62%,
			rgba(244, 242, 255, 0.76) 86%,
			rgba(246, 244, 255, 0.86) 100%);
}
.sa-dark .pa-hero { background: linear-gradient(135deg, #232746, #2a2450 54%, #332244); }
.sa-dark .pa-hero-bg { filter: saturate(1.05) brightness(0.78); }
.sa-dark .pa-hero-veil {
	background:
		radial-gradient(circle at 14% 18%, rgba(102, 137, 245, 0.22), transparent 44%),
		radial-gradient(circle at 40% 90%, rgba(167, 139, 250, 0.18), transparent 46%),
		linear-gradient(to left,
			rgba(18, 19, 38, 0.02) 0%,
			rgba(19, 20, 42, 0.10) 32%,
			rgba(22, 23, 48, 0.46) 62%,
			rgba(18, 19, 38, 0.82) 86%,
			rgba(16, 17, 34, 0.90) 100%);
}
.pa-hero-glint {
	position: absolute;
	inset: 0;
	background:
		linear-gradient(116deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.08) 16%, transparent 32%),
		radial-gradient(circle at 86% 10%, rgba(255, 255, 255, 0.28), transparent 28%);
	opacity: 0.62;
}
.pa-hero-glint::after {
	content: "";
	position: absolute;
	inset: 0;
	background: linear-gradient(128deg, transparent 40%, rgba(255, 255, 255, 0.20) 49%, transparent 57%);
}
.sa-dark .pa-hero-glint { opacity: 0.26; }

.pa-hero-content {
	position: absolute;
	z-index: 3;
	left: 62px;
	top: 50%;
	transform: translateY(-50%);
	width: min(54%, 620px);
	max-height: calc(100% - 34px);
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 9px;
	min-width: 0;
}
.pa-hero-eyebrow {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	padding: 5px 11px;
	border-radius: 999px;
	border: 1px solid rgba(255, 255, 255, 0.66);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.42));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 4px 12px rgba(102, 137, 245, 0.12);
	color: #5775ea;
	font-size: 11px;
	font-weight: 800;
	letter-spacing: 0.03em;
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
}
.sa-dark .pa-hero-eyebrow {
	border-color: rgba(255, 255, 255, 0.16);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.05));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 4px 12px rgba(0, 0, 0, 0.18);
	color: #cfd8ff;
}
.pa-hero-content h1 {
	margin: 0;
	max-width: 100%;
	font-size: clamp(23px, 2.7vw, 36px);
	line-height: 1.16;
	font-weight: 800;
	letter-spacing: -0.02em;
	color: #191e3d;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow: hidden;
	overflow-wrap: anywhere;
	text-shadow: 0 1px 0 rgba(255, 255, 255, 0.32);
}
.sa-dark .pa-hero-content h1 { color: #f7f8ff; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.32); }
.pa-hero-chips {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	min-width: 0;
	max-width: 100%;
}
.pa-hero-chip {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-width: 0;
	max-width: 100%;
	padding: 4px 9px;
	border-radius: 999px;
	border: 1px solid rgba(255, 255, 255, 0.62);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.62), rgba(255, 255, 255, 0.34));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.74), 0 3px 10px rgba(88, 96, 156, 0.10);
	backdrop-filter: blur(10px) saturate(145%);
	-webkit-backdrop-filter: blur(10px) saturate(145%);
	color: #3a4268;
	font-size: 11px;
	font-weight: 700;
	line-height: 1.2;
}
.pa-hero-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-hero-chip :deep(.pastel-icon) { flex-shrink: 0; color: #6689F5; }
.sa-dark .pa-hero-chip {
	border-color: rgba(255, 255, 255, 0.14);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 3px 10px rgba(0, 0, 0, 0.18);
	color: #d5d9f0;
}
.sa-dark .pa-hero-chip :deep(.pastel-icon) { color: #a9bbff; }
.pa-hero-content p {
	margin: 0;
	max-width: 100%;
	font-size: clamp(12px, 1.05vw, 13.5px);
	line-height: 1.55;
	color: #414869;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow: hidden;
	overflow-wrap: anywhere;
}
.sa-dark .pa-hero-content p { color: #c6cbe6; }
.pa-hero-actions {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px;
	margin-top: 3px;
}
.pa-hero-cta {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-height: 38px;
	padding: 0 17px;
	border: 1px solid rgba(255, 255, 255, 0.34);
	border-radius: 999px;
	background: linear-gradient(135deg, #6689F5 0%, #7d7bf2 56%, #A78BFA 100%);
	color: #fff;
	font-size: 12.5px;
	font-weight: 800;
	cursor: pointer;
	box-shadow: 0 8px 20px rgba(102, 137, 245, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.42);
	transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}
.pa-hero-cta:hover { transform: translateY(-2px); filter: brightness(1.04); box-shadow: 0 12px 26px rgba(102, 137, 245, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.48); }
.pa-hero-cta:active { transform: scale(0.97); }
.pa-hero-cta--ghost {
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.66), rgba(255, 255, 255, 0.38));
	border-color: rgba(255, 255, 255, 0.68);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 6px 16px rgba(88, 96, 156, 0.12);
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
	color: #30375c;
}
.pa-hero-cta--ghost:hover { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 10px 22px rgba(88, 96, 156, 0.18); }
.sa-dark .pa-hero-cta--ghost {
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.06));
	border-color: rgba(255, 255, 255, 0.18);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 16px rgba(0, 0, 0, 0.22);
	color: #e6e9ff;
}

.pa-hero-arrow {
	position: absolute;
	z-index: 5;
	top: 50%;
	transform: translateY(-50%);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 32px;
	padding: 0;
	border: 1px solid rgba(255, 255, 255, 0.66);
	border-radius: 50%;
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.66), rgba(255, 255, 255, 0.38));
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 6px 16px rgba(88, 96, 156, 0.16);
	color: #343b62;
	cursor: pointer;
	transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.pa-hero-arrow:hover { transform: translateY(-50%) scale(1.06); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 10px 20px rgba(102, 137, 245, 0.22); }
.pa-hero-arrow.is-prev { left: 14px; }
.pa-hero-arrow.is-next { right: 226px; }
.sa-dark .pa-hero-arrow {
	border-color: rgba(255, 255, 255, 0.16);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.05));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 6px 16px rgba(0, 0, 0, 0.24);
	color: #e6e9ff;
}

/* 最右侧 2:3 完整封面实体卡片 */
.pa-hero-cover-card {
	position: absolute;
	z-index: 4;
	right: 38px;
	top: 50%;
	width: clamp(142px, 13.5vw, 168px);
	aspect-ratio: 2 / 3;
	padding: 0;
	border: 0;
	background: transparent;
	cursor: pointer;
	border-radius: 16px;
	animation: pa-hero-float 5.6s ease-in-out infinite;
}
@keyframes pa-hero-float {
	0%, 100% { transform: translateY(-50%) translateY(0); }
	50% { transform: translateY(-50%) translateY(-6px); }
}
.pa-hero-cover-frame {
	position: relative;
	display: block;
	width: 100%;
	height: 100%;
	border-radius: 16px;
	overflow: hidden;
	background: var(--pastel-bg-soft, #EBEAF7);
	box-shadow:
		0 20px 44px rgba(76, 84, 170, 0.32),
		0 6px 16px rgba(102, 137, 245, 0.20),
		0 0 0 1px rgba(255, 255, 255, 0.62),
		inset 0 1px 0 rgba(255, 255, 255, 0.72);
	transition: transform 260ms cubic-bezier(0.2, 0.7, 0.3, 1), box-shadow 260ms ease;
}
.pa-hero-cover-frame::after {
	content: "";
	position: absolute;
	inset: 0;
	z-index: 2;
	border-radius: 16px;
	pointer-events: none;
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), inset 1px 0 0 rgba(255, 255, 255, 0.52),
		inset 0 -1px 0 rgba(102, 137, 245, 0.18), inset -1px 0 0 rgba(167, 139, 250, 0.14);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.28), transparent 32%);
}
.pa-hero-cover-card:hover .pa-hero-cover-frame {
	transform: translateY(-4px) scale(1.025);
	box-shadow:
		0 26px 54px rgba(76, 84, 170, 0.38),
		0 8px 20px rgba(102, 137, 245, 0.24),
		0 0 0 1px rgba(255, 255, 255, 0.72),
		inset 0 1px 0 rgba(255, 255, 255, 0.78);
}
.pa-hero-cover-frame :deep(.t-cover) {
	width: 100%;
	height: 100%;
	border-radius: 0;
	background-size: cover !important;
	background-position: center !important;
}
.pa-hero-cover-img {
	position: absolute;
	inset: 0;
	z-index: 1;
	display: block;
	width: 100%;
	height: 100%;
	object-fit: cover;
	object-position: center;
	pointer-events: none;
}
.sa-dark .pa-hero-cover-frame {
	box-shadow:
		0 22px 48px rgba(4, 6, 22, 0.58),
		0 8px 20px rgba(102, 137, 245, 0.26),
		0 0 0 1px rgba(255, 255, 255, 0.20),
		inset 0 1px 0 rgba(255, 255, 255, 0.30);
}

.pa-hero-dots {
	position: absolute;
	z-index: 5;
	left: 50%;
	bottom: 12px;
	transform: translateX(-50%);
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 6px 10px;
	border-radius: 999px;
	border: 1px solid rgba(255, 255, 255, 0.62);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.58), rgba(255, 255, 255, 0.32));
	backdrop-filter: blur(14px) saturate(150%);
	-webkit-backdrop-filter: blur(14px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 6px 16px rgba(88, 96, 156, 0.14);
}
.sa-dark .pa-hero-dots {
	border-color: rgba(255, 255, 255, 0.14);
	background: linear-gradient(135deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.04));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 6px 16px rgba(0, 0, 0, 0.22);
}
.pa-hero-dots button {
	width: 7px;
	height: 7px;
	padding: 0;
	border: 0;
	border-radius: 999px;
	background: rgba(102, 137, 245, 0.30);
	cursor: pointer;
	transition: width 220ms ease, background-color 220ms ease;
}
.pa-hero-dots button.active {
	width: 22px;
	background: linear-gradient(90deg, #6689F5, #A78BFA);
	box-shadow: 0 0 10px rgba(102, 137, 245, 0.45);
}

/* ---- 统计 ---- */
.pa-stats {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 14px;
}
.pa-stat-card {
	display: flex;
	align-items: center;
	gap: 12px;
	min-width: 0;
	padding: 15px 16px;
	background: var(--glass-bg, #fff);
	border: 1px solid var(--glass-border-color, #E5E4F3);
	border-radius: 18px;
	box-shadow: var(--glass-border, none), var(--glass-shadow, 0 4px 14px rgba(88,96,156,.08));
	backdrop-filter: var(--glass-blur-soft, blur(14px));
	-webkit-backdrop-filter: var(--glass-blur-soft, blur(14px));
	transition: transform var(--pastel-transition), box-shadow var(--pastel-transition);
}
.pa-stat-card:hover {
	transform: translateY(-2px);
	box-shadow: var(--glass-border, none), var(--glass-shadow-hover, 0 10px 30px rgba(88,96,156,.12));
}
.pa-stat-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 40px;
	height: 40px;
	border-radius: 12px;
	flex-shrink: 0;
}
.pa-stat-icon.is-blue { color: var(--pastel-primary, #6689F5); background: var(--pastel-primary-soft, #E9EEFF); }
.pa-stat-icon.is-purple { color: var(--pastel-secondary, #A78BFA); background: var(--pastel-secondary-soft, #F0EAFF); }
.pa-stat-icon.is-pink { color: var(--pastel-accent, #F28BB8); background: var(--pastel-accent-soft, #FFE8F2); }
.pa-stat-icon.is-mint { color: var(--pastel-success, #5BC49B); background: color-mix(in srgb, var(--pastel-success, #5BC49B) 15%, transparent); }
.pa-stat-card > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pa-stat-card strong { font-size: 21px; line-height: 1.15; font-weight: 800; color: var(--pastel-text, #252840); font-variant-numeric: tabular-nums; }
.pa-stat-card small { font-size: 11.5px; color: var(--pastel-text-3, #A0A4B8); font-weight: 600; }
.pa-stat-card em { font-style: normal; align-self: flex-start; padding: 3px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; color: var(--pastel-success, #5BC49B); background: color-mix(in srgb, var(--pastel-success, #5BC49B) 13%, transparent); white-space: nowrap; }

/* ---- 分类胶囊 ---- */
.pa-category-bar {
	display: flex;
	align-items: center;
	gap: 8px;
	overflow-x: auto;
	overflow-y: hidden;
	padding: 2px 2px 6px;
	scrollbar-width: none;
	-webkit-overflow-scrolling: touch;
}
.pa-category-bar::-webkit-scrollbar { display: none; }
.pa-category-bar .pa-pill { flex-shrink: 0; min-height: 34px; }

/* ---- Section ---- */
.pa-section { display: flex; flex-direction: column; gap: 15px; min-width: 0; scroll-margin-top: 12px; }
.pa-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pa-section-title { display: flex; align-items: center; gap: 10px; min-width: 0; flex-wrap: wrap; }
.pa-section-bar {
	width: 5px;
	height: 20px;
	border-radius: 999px;
	background: linear-gradient(180deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
	flex-shrink: 0;
}
.pa-section-bar.is-pink { background: linear-gradient(180deg, var(--pastel-accent, #F28BB8), var(--pastel-secondary, #A78BFA)); }
.pa-section-bar.is-purple { background: linear-gradient(180deg, var(--pastel-secondary, #A78BFA), var(--pastel-primary, #6689F5)); }
.pa-section-title h2 { margin: 0; font-size: 18px; font-weight: 800; color: var(--pastel-text, #252840); letter-spacing: -0.01em; }
.pa-section-sub { font-size: 11.5px; font-weight: 600; color: var(--pastel-text-3, #A0A4B8); }
.pa-more-link {
	display: inline-flex;
	align-items: center;
	gap: 2px;
	border: 0;
	background: transparent;
	padding: 4px 2px;
	color: var(--pastel-primary, #6689F5);
	font-size: 12.5px;
	font-weight: 700;
	cursor: pointer;
	white-space: nowrap;
	transition: transform 160ms ease;
}
.pa-more-link:hover { transform: translateX(2px); }

.pa-continue-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
	gap: 12px;
	min-width: 0;
}
.pa-continue-grid > * { min-width: 0; }

.pa-manga-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 18px 14px;
	min-width: 0;
}
.pa-manga-grid > * { min-width: 0; }
.pa-skeleton-grid { min-width: 0; }
.pa-skeleton-grid :deep(.pastel-skeleton-wrap) {
	grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (min-width: 600px) {
	.pa-manga-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 768px) {
	.pa-manga-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px 16px; }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 1180px) {
	.pa-hero-content { left: 58px; width: calc(100% - 316px); }
	.pa-hero-cover-card { right: 24px; width: 142px; }
	.pa-hero-arrow.is-next { right: 190px; }
}
@media (min-width: 1200px) {
	.pa-manga-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(5, minmax(0, 1fr)); }
}
@media (min-width: 1440px) {
	.pa-manga-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(6, minmax(0, 1fr)); }
}
@media (min-width: 1800px) {
	.pa-manga-grid { grid-template-columns: repeat(7, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(7, minmax(0, 1fr)); }
}

@media (max-width: 900px) {
	.pa-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.pa-stat-card em { display: none; }
}

@media (max-width: 767px) {
	.sa-home { gap: 18px; }
	.pa-hero {
		height: clamp(200px, 55vw, 220px);
		border-radius: 18px;
	}
	.pa-hero-content {
		left: 13px;
		right: 96px;
		top: 10px;
		bottom: 24px;
		transform: none;
		width: auto;
		max-height: none;
		justify-content: center;
		gap: 4px;
		overflow: hidden;
	}
	.pa-hero-eyebrow { padding: 2px 7px; font-size: 9px; gap: 4px; max-width: 100%; }
	.pa-hero-content h1 { font-size: clamp(17px, 5vw, 22px); line-height: 1.18; }
	.pa-hero-chips { gap: 4px; flex-wrap: nowrap; max-width: 100%; overflow: hidden; }
	.pa-hero-chip { padding: 2px 6px; font-size: 9px; gap: 3px; flex: 0 1 auto; }
	.pa-hero-chip span { min-width: 0; }
	.pa-hero-content p { font-size: 10.5px; line-height: 1.38; }
	.pa-hero-actions { gap: 6px; margin-top: 1px; }
	.pa-hero-cta { min-height: 30px; padding: 0 10px; font-size: 10.5px; gap: 4px; }
	.pa-hero-arrow { display: none; }
	.pa-hero-cover-card { right: 11px; width: clamp(68px, 20vw, 76px); border-radius: 13px; }
	.pa-hero-cover-frame { border-radius: 13px; box-shadow: 0 12px 26px rgba(76, 84, 170, 0.30), 0 3px 10px rgba(102, 137, 245, 0.18), 0 0 0 1px rgba(255, 255, 255, 0.62); }
	.pa-hero-cover-frame::after { border-radius: 13px; }
	.pa-hero-dots { bottom: 7px; padding: 4px 8px; gap: 4px; }
	.pa-hero-dots button { width: 6px; height: 6px; }
	.pa-hero-dots button.active { width: 17px; }
	/* 移动端降低重度 backdrop-filter 开销，保持右侧封面清晰、左侧文字自然柔化 */
	.pa-hero-blur--deep {
		backdrop-filter: blur(22px) saturate(150%);
		-webkit-backdrop-filter: blur(22px) saturate(150%);
		--mask: linear-gradient(to left, transparent 0%, transparent 34%, rgba(0, 0, 0, 0.14) 48%, rgba(0, 0, 0, 0.66) 66%, #000 82%, #000 100%);
	}
	.pa-hero-blur--mid {
		backdrop-filter: blur(12px) saturate(145%);
		-webkit-backdrop-filter: blur(12px) saturate(145%);
		--mask: linear-gradient(to left, transparent 0%, transparent 26%, rgba(0, 0, 0, 0.18) 40%, rgba(0, 0, 0, 0.68) 58%, #000 74%, #000 100%);
	}
	.pa-hero-blur--soft {
		backdrop-filter: blur(6px) saturate(140%);
		-webkit-backdrop-filter: blur(6px) saturate(140%);
		--mask: linear-gradient(to left, transparent 0%, transparent 18%, rgba(0, 0, 0, 0.2) 32%, rgba(0, 0, 0, 0.72) 50%, #000 64%, #000 100%);
	}
	.pa-hero-blur--fine {
		backdrop-filter: blur(2px) saturate(138%);
		-webkit-backdrop-filter: blur(2px) saturate(138%);
		--mask: linear-gradient(to left, transparent 0%, transparent 12%, rgba(0, 0, 0, 0.24) 24%, rgba(0, 0, 0, 0.82) 40%, #000 52%, #000 100%);
	}
	.pa-stats { gap: 8px; }
	.pa-stat-card { padding: 10px 11px; gap: 8px; border-radius: 14px; }
	.pa-stat-icon { width: 32px; height: 32px; border-radius: 10px; }
	.pa-stat-card strong { font-size: 16px; }
	.pa-stat-card small { font-size: 10px; }
	.pa-section { gap: 11px; }
	.pa-section-title h2 { font-size: 16px; }
	.pa-section-sub { display: none; }
	.pa-more-link { font-size: 11.5px; }
	.pa-manga-grid { gap: 13px 10px; }
	.pa-continue-grid { grid-template-columns: 1fr; gap: 9px; }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
}

@media (max-width: 767px) and (max-width: 360px) {
	.pa-hero-content p { -webkit-line-clamp: 1; }
	.pa-hero-content h1 { font-size: 17px; }
}

@media (max-height: 500px) and (orientation: landscape) {
	.pa-hero { height: 196px; }
	.pa-hero-content { left: 16px; right: 104px; top: 10px; bottom: 20px; width: auto; transform: none; justify-content: center; gap: 4px; }
	.pa-hero-content h1 { font-size: 19px; }
	.pa-hero-content p { -webkit-line-clamp: 1; font-size: 10.5px; }
	.pa-hero-arrow { display: none; }
	.pa-hero-cover-card { right: 14px; width: 78px; }
	.pa-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	.pa-stat-card { padding: 8px 10px; }
	.pa-stat-icon { display: none; }
}
@media (prefers-reduced-motion: reduce) {
	.pa-hero-cover-card { animation: none; }
}
</style>
