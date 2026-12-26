<template>
	<div class="sa-home">
		<!-- Hero 行：左侧随机漫画 Banner + 右侧今日推荐毛玻璃卡片 -->
		<div class="pa-hero-row">
			<section
				ref="heroEl"
				class="pa-hero"
				:class="{ 'is-dragging': heroDragging, 'is-animating': heroAnimating, 'is-snapping': heroSnapping }"
				:style="heroAnimStyle"
				:data-hero-dir="heroDir"
				aria-label="随机漫画推荐"
				@mouseenter="onHeroMouseEnter"
				@mouseleave="onHeroMouseLeave"
				@pointerdown="onHeroPointerDown"
				@click.capture="onHeroClickCapture"
				@dragstart.prevent
			>
				<template v-if="slides.length">
					<div class="pa-hero-track">
						<div
							v-for="(slide, index) in slides"
							:key="slide.id"
							class="pa-hero-slide"
							:class="{
								'is-active': index === currentSlide,
								'is-leaving': index === heroLeavingIndex,
								'is-drag-peer': isSlideDragPeer(index),
							}"
							:style="heroSlideStyle(index)"
							:data-slide-index="index"
							:aria-hidden="index !== currentSlide"
						>
							<img
								v-if="isSlideNear(index) && heroBackground(slide)"
								class="pa-hero-bg"
								:src="heroBackground(slide)"
								alt=""
								draggable="false"
								decoding="async"
								@error="handleHeroImageError(slide)"
							/>
							<div v-else class="pa-hero-bg pa-hero-bg--placeholder" aria-hidden="true" />

							<!-- 多层液态玻璃渐进模糊过渡 -->
							<div class="pa-hero-glass" aria-hidden="true">
								<span class="pa-hero-blur pa-hero-blur--deep" data-blur="34"></span>
								<span class="pa-hero-blur pa-hero-blur--mid" data-blur="18"></span>
								<span class="pa-hero-blur pa-hero-blur--soft" data-blur="8"></span>
								<span class="pa-hero-blur pa-hero-blur--fine" data-blur="3"></span>
								<span class="pa-hero-veil"></span>
								<span class="pa-hero-glint"></span>
							</div>

							<div class="pa-hero-content">
								<span class="pa-hero-eyebrow"><PastelIcon name="sparkles" :size="12" /> {{ slide.eyebrow }}</span>
								<h1 :title="slide.title">{{ slide.title }}</h1>
								<div class="pa-hero-chips">
									<span class="pa-hero-chip"><PastelIcon name="user" :size="11" /><span>{{ slide.author }}</span></span>
									<span class="pa-hero-chip"><PastelIcon name="library" :size="11" /><span>{{ slide.mediaName }}</span></span>
									<span class="pa-hero-chip"><PastelIcon name="book-open" :size="11" /><span>{{ slide.chapterCount }} 章</span></span>
								</div>
								<div class="pa-hero-actions">
									<button type="button" class="pa-hero-cta" @click="readSlide(slide)">
										<PastelIcon name="play" :size="14" />
										<span>立即阅读</span>
									</button>
									<button type="button" class="pa-hero-cta pa-hero-cta--ghost" @click="goManga(slide)">
										<PastelIcon name="book-open" :size="14" />
										<span>查看详情</span>
									</button>
									<button
										type="button"
										class="pa-hero-cta pa-hero-cta--ghost pa-hero-cta--shuffle"
										:disabled="shufflingHero"
										title="随机换一批推荐漫画"
										aria-label="随机换一批推荐漫画"
										@click="shuffleHero"
									>
										<PastelIcon name="refresh" :size="13" :class="{ 'is-spinning': shufflingHero }" />
										<span>换一批</span>
									</button>
								</div>
							</div>

							<button
								type="button"
								class="pa-hero-cover-card"
								:aria-label="`查看《${slide.title}》详情`"
								@click="goManga(slide)"
							>
								<span class="pa-hero-cover-frame">
									<MediaCover
										v-if="isSlideNear(index)"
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
											decoding="async"
											@error="handleHeroImageError(slide)"
										/>
									</MediaCover>
									<span v-else class="pa-hero-cover-placeholder" aria-hidden="true" />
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
				</template>
				<div v-else-if="heroError" class="pa-hero-state pa-hero-state--error" role="status">
					<PastelIcon name="sparkles" :size="20" />
					<strong>{{ heroError }}</strong>
					<span>{{ heroRetryPending ? '已自动重试，也可手动重新加载' : '请稍后手动重新加载' }}</span>
					<button type="button" class="pa-hero-cta" @click="retryHero">
						<PastelIcon name="refresh" :size="14" />
						<span>重新加载</span>
					</button>
				</div>
				<div v-else class="pa-hero-state pa-hero-state--loading" aria-busy="true" aria-label="随机漫画加载中">
					<div class="pa-hero-bg pa-hero-bg--placeholder" aria-hidden="true" />
					<div class="pa-hero-glass" aria-hidden="true">
						<span class="pa-hero-blur pa-hero-blur--deep" data-blur="34"></span>
						<span class="pa-hero-blur pa-hero-blur--mid" data-blur="18"></span>
						<span class="pa-hero-blur pa-hero-blur--soft" data-blur="8"></span>
						<span class="pa-hero-blur pa-hero-blur--fine" data-blur="3"></span>
						<span class="pa-hero-veil"></span>
						<span class="pa-hero-glint"></span>
					</div>
					<span class="pa-hero-skeleton-title" />
					<span class="pa-hero-skeleton-sub" />
					<span class="pa-hero-skeleton-cover" />
				</div>
			</section>

			<!-- 今日推荐 / 今日热度 毛玻璃卡片 -->
			<aside class="pa-today-card" aria-label="今日推荐">
				<header class="pa-today-head">
					<div class="pa-today-title">
						<span class="pa-today-flame-badge" aria-hidden="true"><PastelIcon name="flame" :size="12" /></span>
						<span>今日推荐</span>
					</div>
					<button type="button" class="pa-today-more" @click="goHotMore">
						更多 <PastelIcon name="chevron-right" :size="12" />
					</button>
				</header>
				<div v-if="todayPicks.length" class="pa-today-list">
					<button
						v-for="(item, index) in todayPicks"
						:key="`today-${item.mangaId}`"
						type="button"
						class="pa-today-item"
						@click="goManga(item)"
					>
						<span class="pa-today-rank" :class="`is-${index + 1}`">{{ index + 1 }}</span>
						<span class="pa-today-thumb">
							<MediaCover
								:file="coverOf(item)"
								cover-kind="manga"
								:cover-id="Number(item.mangaId) || 0"
								:cover-version="item.updateTime"
								:seed="Number(item.mangaId) || 0"
								variant="A"
								fit="cover"
							/>
						</span>
						<span class="pa-today-info">
							<strong>{{ todayName(item) }}</strong>
							<small>{{ todayMeta(item) }}</small>
						</span>
					</button>
				</div>
				<div v-else class="pa-today-empty">
					<PastelIcon name="sparkles" :size="18" />
					<span>暂无推荐，导入漫画后自动更新</span>
				</div>
			</aside>
		</div>

		<!-- 分类胶囊筛选 + 排序 / 视图切换 同排 -->
		<div class="pa-toolbar">
			<div class="pa-category-bar" role="tablist" aria-label="分类筛选">
				<button
					v-for="(cat, index) in categoryOptions"
					:key="String(cat.id)"
					type="button"
					class="pa-pill"
					:class="[{ 'is-active': selectedCategory === cat.id }, `is-cat-${cat.id === 'all' ? 0 : ((index - 1) % 4) + 1}`]"
					role="tab"
					:aria-selected="selectedCategory === cat.id"
					@click="selectCategory(cat.id)"
				>
					<PastelIcon :name="cat.id === 'all' ? 'sparkles' : 'folder'" :size="13" />
					<span>{{ cat.label }}</span>
				</button>
			</div>
			<div class="pa-toolbar-actions">
				<div ref="sortMenuRef" class="pa-sort-wrap">
					<button
						type="button"
						class="pa-tool-btn pa-sort-trigger"
						:aria-expanded="showSortMenu"
						@click.stop="showSortMenu = !showSortMenu"
					>
						<PastelIcon name="sliders" :size="14" />
						<span>{{ sortMode === 'update' ? '按更新' : '按名称' }}</span>
						<PastelIcon name="chevron-down" :size="12" />
					</button>
					<div v-if="showSortMenu" class="pa-sort-menu">
						<button type="button" :class="{ active: sortMode === 'update' }" @click="selectSort('update')">
							<span>按更新</span><PastelIcon v-if="sortMode === 'update'" name="check" :size="13" />
						</button>
						<button type="button" :class="{ active: sortMode === 'name' }" @click="selectSort('name')">
							<span>按名称</span><PastelIcon v-if="sortMode === 'name'" name="check" :size="13" />
						</button>
					</div>
				</div>
				<div class="pa-view-toggle" role="group" aria-label="视图切换">
					<button type="button" :class="{ active: viewMode === 'grid' }" aria-label="网格视图" title="网格视图" @click="viewMode = 'grid'">
						<PastelIcon name="grid" :size="15" />
					</button>
					<button type="button" :class="{ active: viewMode === 'list' }" aria-label="列表视图" title="列表视图" @click="viewMode = 'list'">
						<PastelIcon name="list" :size="15" />
					</button>
				</div>
			</div>
		</div>

		<!-- 继续阅读 -->
		<section v-if="continueList.length || continueLoading || continueError" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar is-pink" />
					<h2>继续阅读</h2>
				</div>
				<button type="button" class="pa-more-link" @click="router.push('/history')">查看全部 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>
			<div v-if="continueLoading && !continueList.length" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="3" />
			</div>
			<PastelErrorState v-else-if="continueError" title="继续阅读加载失败" description="网络不稳定，请稍后重试" @retry="retryContinue" />
			<div v-else class="pa-continue-grid">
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

		<!-- 最近更新（最多两排，其余进入完整列表） -->
		<section id="sa-home-latest" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar" />
					<h2>最近更新</h2>
					<span class="pa-section-sub">{{ currentCategoryLabel }} · {{ sortedLatest.length }} 部</span>
				</div>
				<button type="button" class="pa-more-link" @click="goLatestMore">查看更多 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>

			<div v-if="loadingLatest" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="latestSkeletonCount" />
			</div>
			<PastelErrorState v-else-if="latestError" title="最近更新加载失败" :description="latestErrorText" @retry="retryLatest" />
			<PastelEmpty v-else-if="!sortedLatest.length" title="暂无最近更新" description="导入漫画或稍后再来看看" />
			<div v-else :class="['pa-manga-grid', { 'is-list': viewMode === 'list' }]">
				<PastelMangaCard
					v-for="item in latestDisplay"
					:key="item.mangaId"
					:item="item"
					:progress="progressFor(item)"
					@click="goManga(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
				/>
			</div>
		</section>

		<!-- 精选书架（基于真实收藏数据，无收藏时不展示假排行） -->
		<section v-if="loadingShelf || shelfError || shelfList.length" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar is-purple" />
					<h2>精选书架</h2>
					<span class="pa-section-sub">来自你的真实收藏</span>
				</div>
				<button type="button" class="pa-more-link" @click="router.push('/collect')">进入书架 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>
			<div v-if="loadingShelf" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="hotSkeletonCount" />
			</div>
			<PastelErrorState v-else-if="shelfError" title="书架加载失败" description="收藏列表暂时无法读取" @retry="retryShelf" />
			<div v-else class="pa-manga-grid">
				<PastelMangaCard
					v-for="item in shelfList"
					:key="`shelf-${item.mangaId || item.collectId}`"
					:item="item"
					:progress="progressFor(item)"
					@click="goManga(item)"
					@contextmenu="openThemeContextMenu($event, 'manga', item)"
					@collect-change="onShelfCollectChange(item, $event)"
				/>
			</div>
		</section>

		<!-- 热门推荐（最下方，最多两排，其余进入排行榜） -->
		<section v-if="loadingHot || hotError || hotList.length" class="pa-section">
			<div class="pa-section-head">
				<div class="pa-section-title">
					<span class="pa-section-bar is-pink" />
					<h2>热门推荐</h2>
					<span class="pa-section-sub">基于全站真实阅读热度</span>
				</div>
				<button type="button" class="pa-more-link" @click="goHotMore">查看更多 <PastelIcon name="chevron-right" :size="14" /></button>
			</div>
			<div v-if="loadingHot" class="pa-skeleton-grid">
				<PastelSkeleton variant="card" :count="hotSkeletonCount" />
			</div>
			<PastelErrorState v-else-if="hotError" title="热门推荐加载失败" @retry="retryHot" />
			<div v-else class="pa-manga-grid">
				<PastelMangaCard
					v-for="(item, index) in hotDisplay"
					:key="`hot-${item.mangaId}`"
					:item="item"
					:rank="index + 1"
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
import { getServerKey, readScopedCookie } from '@/utils/persistence'
import { cleanDisplayText, displayMangaName } from '@/utils/display'
import { sortMediaLibraries } from '@/utils/media-categories'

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
}

const heroSlides = ref<HeroSlide[]>([])
const heroBgMap = ref<Record<string, string>>({})
const heroError = ref('')
const heroRetryPending = ref(false)
const shufflingHero = ref(false)
const slides = computed<HeroSlide[]>(() => heroSlides.value)
const currentSlide = ref(0)
const heroEl = ref<HTMLElement | null>(null)
const heroDir = ref<'' | 'next' | 'prev'>('')
const heroLeavingIndex = ref<number | null>(null)
const heroAnimating = ref(false)
const heroDragging = ref(false)
const heroSnapping = ref(false)
const heroAnimFromX = ref(0)
const dragOffset = ref(0)
const HERO_MAX_AUTO_RETRIES = 3
const HERO_CACHE_TTL = 10 * 60 * 1000
const HERO_COVER_TIMEOUT = 5000
const HERO_DETAIL_TIMEOUT = 2500
const HERO_IMAGE_MAX_RETRIES = 2
const HERO_ANIM_MS = 620
const HERO_DRAG_SLOP = 8
const HERO_FLICK_VELOCITY = 0.42
let carouselTimer: number | undefined
let heroRetryTimer: number | undefined
let heroAnimTimer: number | undefined
let heroSnapTimer: number | undefined
let heroSuppressClickTimer: number | undefined
let heroHovering = false
let heroPointerId: number | null = null
let heroDragStartX = 0
let heroDragStartY = 0
let heroDragRawX = 0
let heroDragLastX = 0
let heroDragLastTime = 0
let heroDragVelocity = 0
let heroDragLock: '' | 'x' | 'y' = ''
let heroSuppressClick = false
let heroGeneration = 0
let heroAttempt = 0
const heroCoverPending = new Set<number>()
const heroImageRetryCounts = new Map<string, number>()
const heroImageRetryTimers = new Map<string, number>()
const heroInfoPending = new Set<number>()

function prefersReducedMotion() {
	return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

function heroCalcX(base: string, offset: number) {
	const sign = offset < 0 ? '-' : '+'
	return `calc(${base} ${sign} ${Math.abs(offset).toFixed(2)}px)`
}

const heroAnimStyle = computed(() => {
	const x = heroAnimFromX.value
	const dir = heroDir.value
	if (!heroDir.value) return undefined
	// 下一张：旧项向左滑出，新项从右滑入；上一张方向相反
	const leaveFrom = `translate3d(${x.toFixed(2)}px, 0, 0) scale(1)`
	const enterBase = dir === 'next' ? '100%' : '-100%'
	const enterFrom = `translate3d(${heroCalcX(enterBase, x)}, 0, 0) scale(0.985)`
	return {
		'--hero-leave-from': leaveFrom,
		'--hero-enter-from': enterFrom,
	}
})

function isSlideDragPeer(index: number) {
	if (!heroDragging.value) return false
	const len = slides.value.length
	if (len < 2) return false
	const current = currentSlide.value
	if (dragOffset.value < 0) return index === (current + 1) % len
	if (dragOffset.value > 0) return index === (current + len - 1) % len
	return false
}

function heroSlideStyle(index: number) {
	if (!heroDragging.value) return undefined
	const len = slides.value.length
	const current = currentSlide.value
	const x = dragOffset.value
	if (len < 2 || !x) return undefined
	const width = Math.max(1, heroEl.value?.clientWidth || 360)
	const progress = Math.min(1, Math.abs(x) / width)
	if (index === current) {
		return {
			transform: `translate3d(${x.toFixed(2)}px, 0, 0) scale(${(1 - progress * 0.018).toFixed(4)})`,
			opacity: String(1 - progress * 0.16),
		}
	}
	if (x < 0 && index === (current + 1) % len) {
		return {
			transform: `translate3d(${heroCalcX('100%', x)}, 0, 0) scale(${(0.965 + progress * 0.035).toFixed(4)})`,
			opacity: String(Math.min(1, progress * 1.35)),
		}
	}
	if (x > 0 && index === (current + len - 1) % len) {
		return {
			transform: `translate3d(${heroCalcX('-100%', x)}, 0, 0) scale(${(0.965 + progress * 0.035).toFixed(4)})`,
			opacity: String(Math.min(1, progress * 1.35)),
		}
	}
	return undefined
}

function clearHeroAnimTimers() {
	if (heroAnimTimer !== undefined) { window.clearTimeout(heroAnimTimer); heroAnimTimer = undefined }
	if (heroSnapTimer !== undefined) { window.clearTimeout(heroSnapTimer); heroSnapTimer = undefined }
}

function finishHeroTransition() {
	clearHeroAnimTimers()
	heroAnimating.value = false
	heroSnapping.value = false
	heroLeavingIndex.value = null
	heroDir.value = ''
	heroAnimFromX.value = 0
}

function scheduleHeroAnimEnd() {
	if (heroAnimTimer !== undefined) window.clearTimeout(heroAnimTimer)
	const delay = prefersReducedMotion() ? 0 : HERO_ANIM_MS + 30
	heroAnimTimer = window.setTimeout(() => {
		heroAnimTimer = undefined
		heroAnimating.value = false
		heroLeavingIndex.value = null
		heroDir.value = ''
		heroAnimFromX.value = 0
	}, delay)
}

function transitionToSlide(index: number, dir: 1 | -1, fromX = 0) {
	const len = slides.value.length
	if (len < 2) return
	const target = ((index % len) + len) % len
	if (target === currentSlide.value) return
	if (heroSnapTimer !== undefined) { window.clearTimeout(heroSnapTimer); heroSnapTimer = undefined }
	heroSnapping.value = false
	heroDragging.value = false
	dragOffset.value = 0
	heroLeavingIndex.value = currentSlide.value
	heroDir.value = dir > 0 ? 'next' : 'prev'
	heroAnimFromX.value = fromX
	heroAnimating.value = true
	currentSlide.value = target
	scheduleHeroAnimEnd()
}

function startCarousel() {
	pauseCarousel()
	if (slides.value.length < 2) return
	carouselTimer = window.setInterval(() => {
		if (slides.value.length < 2) return
		transitionToSlide((currentSlide.value + 1) % slides.value.length, 1)
	}, 6000)
}
function pauseCarousel() {
	if (carouselTimer !== undefined) { window.clearInterval(carouselTimer); carouselTimer = undefined }
}
function resumeCarousel() { startCarousel() }
function onHeroMouseEnter() {
	heroHovering = true
	pauseCarousel()
}
function onHeroMouseLeave() {
	heroHovering = false
	resumeCarousel()
}
function goSlide(index: number) {
	const len = slides.value.length
	if (!len) return
	const target = ((index % len) + len) % len
	if (target === currentSlide.value) {
		startCarousel()
		return
	}
	let dir: 1 | -1
	if (currentSlide.value === len - 1 && target === 0) dir = 1
	else if (currentSlide.value === 0 && target === len - 1) dir = -1
	else dir = target > currentSlide.value ? 1 : -1
	transitionToSlide(target, dir)
	startCarousel()
}
function nextSlide() { goSlide((currentSlide.value + 1) % slides.value.length) }
function prevSlide() { goSlide((currentSlide.value + slides.value.length - 1) % slides.value.length) }
function isSlideNear(index: number) {
	const len = slides.value.length
	if (!len) return false
	const current = currentSlide.value % len
	return index === current || index === (current + 1) % len || index === (current + len - 1) % len
}
function nearSlideIndices() {
	const len = heroSlides.value.length
	if (!len) return []
	const current = currentSlide.value % len
	const indices = [current]
	if (len > 1) {
		indices.push((current + 1) % len)
		if (len > 2) indices.push((current + len - 1) % len)
	}
	return indices
}

function clearHeroPointerListeners() {
	if (typeof window === 'undefined') return
	window.removeEventListener('pointermove', onHeroPointerMove)
	window.removeEventListener('pointerup', onHeroPointerUp)
	window.removeEventListener('pointercancel', onHeroPointerCancel)
}

function resetHeroClickGuardSoon() {
	if (heroSuppressClickTimer !== undefined) window.clearTimeout(heroSuppressClickTimer)
	heroSuppressClickTimer = window.setTimeout(() => {
		heroSuppressClickTimer = undefined
		heroSuppressClick = false
	}, 360)
}

function onHeroPointerDown(event: PointerEvent) {
	if (slides.value.length < 2) return
	if (event.pointerType === 'mouse' && event.button !== 0) return
	const target = event.target as HTMLElement | null
	if (target?.closest('.pa-hero-arrow, .pa-hero-dots')) return
	if (heroAnimating.value) finishHeroTransition()
	if (heroSnapTimer !== undefined) { window.clearTimeout(heroSnapTimer); heroSnapTimer = undefined }
	heroSnapping.value = false
	if (heroSuppressClickTimer !== undefined) { window.clearTimeout(heroSuppressClickTimer); heroSuppressClickTimer = undefined }
	heroSuppressClick = false
	pauseCarousel()
	heroPointerId = event.pointerId
	heroDragStartX = event.clientX
	heroDragStartY = event.clientY
	heroDragRawX = 0
	heroDragLock = ''
	heroDragVelocity = 0
	heroDragLastX = event.clientX
	heroDragLastTime = performance.now()
	dragOffset.value = 0
	clearHeroPointerListeners()
	window.addEventListener('pointermove', onHeroPointerMove, { passive: false })
	window.addEventListener('pointerup', onHeroPointerUp)
	window.addEventListener('pointercancel', onHeroPointerCancel)
}

function onHeroPointerMove(event: PointerEvent) {
	if (heroPointerId === null || event.pointerId !== heroPointerId) return
	const dx = event.clientX - heroDragStartX
	const dy = event.clientY - heroDragStartY
	if (!heroDragLock) {
		if (Math.max(Math.abs(dx), Math.abs(dy)) < HERO_DRAG_SLOP) return
		// 方向锁：横向意图才进入拖拽，纵向留给页面滚动
		heroDragLock = Math.abs(dx) >= Math.abs(dy) * 1.1 ? 'x' : 'y'
		if (heroDragLock === 'y') return
		heroDragging.value = true
		heroSnapping.value = false
		heroSuppressClick = true
	}
	if (heroDragLock !== 'x') return
	if (event.cancelable) event.preventDefault()
	const len = slides.value.length
	const atFirst = currentSlide.value <= 0
	const atLast = currentSlide.value >= len - 1
	let offset = dx
	if ((dx > 0 && atFirst) || (dx < 0 && atLast)) offset = dx * 0.30
	const width = Math.max(1, heroEl.value?.clientWidth || 360)
	const limit = width * 0.96
	if (Math.abs(offset) > limit) {
		const extra = Math.abs(offset) - limit
		offset = Math.sign(offset) * (limit + extra * 0.16)
	}
	heroDragRawX = dx
	dragOffset.value = offset
	const now = performance.now()
	const dt = now - heroDragLastTime
	if (dt > 0) {
		const instant = (event.clientX - heroDragLastX) / dt
		heroDragVelocity = dt > 140 ? instant : heroDragVelocity * 0.55 + instant * 0.45
		heroDragLastX = event.clientX
		heroDragLastTime = now
	}
}

function snapHeroBack() {
	heroDragging.value = false
	heroSnapping.value = true
	dragOffset.value = 0
	heroDragRawX = 0
	if (heroSnapTimer !== undefined) window.clearTimeout(heroSnapTimer)
	heroSnapTimer = window.setTimeout(() => {
		heroSnapTimer = undefined
		heroSnapping.value = false
	}, prefersReducedMotion() ? 0 : 480)
}

function endHeroPointer(event: PointerEvent, allowSwitch: boolean) {
	if (heroPointerId === null || event.pointerId !== heroPointerId) return
	heroPointerId = null
	clearHeroPointerListeners()
	const wasDragging = heroDragging.value && heroDragLock === 'x'
	const lock = heroDragLock
	const rawX = heroDragRawX
	const offset = dragOffset.value
	const pointerType = event.pointerType || 'touch'
	heroDragLock = ''
	if (!wasDragging) {
		if (!heroHovering) resumeCarousel()
		return
	}
	const now = performance.now()
	const velocity = now - heroDragLastTime > 140 ? 0 : heroDragVelocity
	const width = Math.max(1, heroEl.value?.clientWidth || 360)
	const threshold = Math.min(96, Math.max(48, width * 0.16))
	const flick = Math.abs(velocity) >= HERO_FLICK_VELOCITY && Math.abs(rawX) >= 22
	const passed = allowSwitch && (Math.abs(rawX) >= threshold || flick)
	let dir = 0
	if (passed) dir = flick && Math.abs(rawX) < threshold ? (velocity < 0 ? -1 : 1) : (rawX < 0 ? -1 : 1)
	const len = slides.value.length
	let target = -1
	if (dir < 0 && currentSlide.value < len - 1) target = currentSlide.value + 1
	else if (dir > 0 && currentSlide.value > 0) target = currentSlide.value - 1
	if (target >= 0) {
		transitionToSlide(target, dir < 0 ? 1 : -1, offset)
	} else {
		snapHeroBack()
	}
	if (pointerType !== 'mouse' && !heroHovering) resumeCarousel()
	heroSuppressClick = true
	resetHeroClickGuardSoon()
}

function onHeroPointerUp(event: PointerEvent) {
	endHeroPointer(event, true)
}
function onHeroPointerCancel(event: PointerEvent) {
	endHeroPointer(event, false)
}
function onHeroClickCapture(event: MouseEvent) {
	if (!heroSuppressClick) return
	heroSuppressClick = false
	event.preventDefault()
	event.stopPropagation()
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
		return text && cleanDisplayText(text) ? text : ''
	}
	if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
	if (Array.isArray(value)) {
		return value
			.map((entry: any) => (typeof entry === 'string' ? entry : entry?.name || entry?.tagName || entry?.authorName || ''))
			.map((entry: string) => cleanDisplayText(entry))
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
	if (Array.isArray(payload.rows)) return payload.rows
	if (Array.isArray(payload.data?.records)) return payload.data.records
	if (Array.isArray(payload.data?.rows)) return payload.data.rows
	if (Array.isArray(payload.data?.data?.list)) return payload.data.data.list
	if (Array.isArray(payload.data?.data?.records)) return payload.data.data.records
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
	const validLibraries = libraries.filter((media: any) => {
		const id = Number(media?.mediaId ?? media?.id)
		return Number.isFinite(id) && id > 0
	})
	const picked = shuffle(validLibraries).slice(0, 2)
	if (!picked.length) return []
	const pageSize = 24
	const settled = await Promise.allSettled(
		picked.map(async (media: any) => {
			const mediaId = Number(media?.mediaId ?? media?.id)
			const rawCount = media?.mangaCount ?? media?._count?.mangas ?? media?.count
			const count = Number(rawCount)
			const maxPage = Number.isFinite(count) && count > 0 ? Math.max(1, Math.ceil(count / pageSize)) : 1
			const page = maxPage > 1 ? 1 + Math.floor(Math.random() * maxPage) : 1
			const res: any = await mangaApi.get(mediaId, page, pageSize)
			const list = extractList(res)
			if (!list.length && page > 1) {
				// 媒体库数量统计可能过期，随机页越界时回退首页兜底。
				const fallbackRes: any = await mangaApi.get(mediaId, 1, pageSize)
				return extractList(fallbackRes)
			}
			return list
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
	item: any,
	info: any,
	index: number,
	continueById: Map<number, any>,
	mediaNameById: Map<number, string>
): HeroSlide {
	const merged = mergeItemWithInfo(item, info)
	const mangaId = Number(merged.mangaId)
	const title = asText(merged.mangaName || merged.title || merged.name) || displayMangaName({ ...merged, mangaId })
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
		cover: coverOf(merged),
		coverVersion: asText(merged.updateTime ?? item?.updateTime),
		chapterId: Number(cont?.chapterId || merged.chapterId || 0),
		eyebrow,
	}
}

function buildContinueById() {
	const map = new Map<number, any>()
	for (const item of continueList.value) {
		const id = Number(item?.mangaId)
		if (Number.isFinite(id) && id > 0) map.set(id, item)
	}
	return map
}

function buildMediaNameById() {
	const map = new Map<number, string>()
	for (const media of mediaList.value) {
		const id = Number(media?.mediaId ?? media?.id)
		if (Number.isFinite(id) && id > 0) {
			map.set(id, asText(media?.mediaName || media?.name) || `媒体库 ${id}`)
		}
	}
	return map
}

function heroCacheKey() {
	try {
		const serverKey = getServerKey() || 'default'
		const userId = readScopedCookie('userId') || 'anon'
		return `pastel-comic.hero.v1.${serverKey}.${userId}`
	} catch {
		return 'pastel-comic.hero.v1.default.anon'
	}
}

function readHeroCache(): HeroSlide[] {
	try {
		const raw = window.sessionStorage.getItem(heroCacheKey())
		if (!raw) return []
		const parsed = JSON.parse(raw)
		if (!parsed || !Array.isArray(parsed.slides)) return []
		if (!Number.isFinite(Number(parsed.savedAt)) || Date.now() - Number(parsed.savedAt) > HERO_CACHE_TTL) return []
		return parsed.slides
			.filter((item: any) => Number(item?.mangaId) > 0 && asText(item?.title))
			.slice(0, 6)
			.map((item: any) => ({
				id: `manga-${Number(item.mangaId)}`,
				mangaId: Number(item.mangaId),
				title: asText(item.title),
				author: asText(item.author) || '未知作者',
				mediaName: asText(item.mediaName) || '精选推荐',
				chapterCount: Math.max(0, Number(item.chapterCount) || 0),
				description: asText(item.description),
				cover: asText(item.cover),
				coverVersion: asText(item.coverVersion),
				chapterId: Math.max(0, Number(item.chapterId) || 0),
				eyebrow: asText(item.eyebrow) || 'Pastel Comic · 随机推荐',
			}))
	} catch {
		return []
	}
}

function saveHeroCache(list: HeroSlide[]) {
	try {
		const payload = {
			savedAt: Date.now(),
			slides: list.slice(0, 6).map((item) => ({
				mangaId: item.mangaId,
				title: item.title,
				author: item.author,
				mediaName: item.mediaName,
				chapterCount: item.chapterCount,
				description: item.description,
				cover: item.cover,
				coverVersion: item.coverVersion,
				chapterId: item.chapterId,
				eyebrow: item.eyebrow,
			})),
		}
		window.sessionStorage.setItem(heroCacheKey(), JSON.stringify(payload))
	} catch {
		// 隐私模式或配额不足时忽略缓存。
	}
}

async function loadHeroCover(slide: HeroSlide, generation: number) {
	const mangaId = Number(slide?.mangaId)
	if (!Number.isFinite(mangaId) || mangaId <= 0 || heroBgMap.value[slide.id]) return
	if (heroCoverPending.has(mangaId)) return
	heroCoverPending.add(mangaId)
	try {
		const cover = coverOf(slide)
		const version = asText(slide?.coverVersion)
		const url = await withTimeout(
			imageApi.getCover({ kind: 'manga', id: mangaId, file: cover, version, priority: 100 }),
			HERO_COVER_TIMEOUT
		)
		if (!url || !active || generation !== heroGeneration) return
		if (!heroSlides.value.some((item) => item.id === slide.id)) return
		heroBgMap.value = { ...heroBgMap.value, [slide.id]: String(url) }
	} catch {
		// 封面失败时保留渐变占位，不阻塞轮播展示。
	} finally {
		heroCoverPending.delete(mangaId)
	}
}

async function loadHeroInfo(slide: HeroSlide, generation: number) {
	const mangaId = Number(slide?.mangaId)
	if (!Number.isFinite(mangaId) || mangaId <= 0) return
	if (heroInfoPending.has(mangaId)) return
	heroInfoPending.add(mangaId)
	try {
		const info = await withTimeout(mangaApi.get_manga_info(mangaId), HERO_DETAIL_TIMEOUT)
		if (!info || typeof info !== 'object' || !active || generation !== heroGeneration) return
		const index = heroSlides.value.findIndex((item) => item.mangaId === mangaId)
		if (index < 0) return
		const previous = heroSlides.value[index]
		const nextSlide = buildHeroSlide(
			{ mangaId, cover: previous.cover, coverVersion: previous.coverVersion, updateTime: previous.coverVersion },
			info,
			index,
			buildContinueById(),
			buildMediaNameById()
		)
		if (nextSlide.title.startsWith('未命名')) nextSlide.title = previous.title
		if (nextSlide.author === '未知作者') nextSlide.author = previous.author
		if (!nextSlide.chapterCount) nextSlide.chapterCount = previous.chapterCount
		if (!asText(info?.mangaDesc || info?.description || info?.introduce || info?.intro || info?.desc)) {
			nextSlide.description = previous.description
		}
		const nextSlides = [...heroSlides.value]
		nextSlides[index] = nextSlide
		heroSlides.value = nextSlides
	} catch {
		// 详情仅用于补充作者等信息，失败不影响已展示的随机漫画轮播。
	} finally {
		heroInfoPending.delete(mangaId)
	}
}

function ensureHeroAssets(generation = heroGeneration) {
	if (!active) return
	for (const index of nearSlideIndices()) {
		const slide = heroSlides.value[index]
		if (!slide) continue
		void loadHeroCover(slide, generation)
		if (slide.author === '未知作者' || !slide.description) void loadHeroInfo(slide, generation)
	}
}

function clearHeroImageRetries() {
	for (const timer of heroImageRetryTimers.values()) window.clearTimeout(timer)
	heroImageRetryTimers.clear()
	heroImageRetryCounts.clear()
}

function applyHeroSlides(next: HeroSlide[], persist = true) {
	clearHeroImageRetries()
	heroGeneration += 1
	const generation = heroGeneration
	heroCoverPending.clear()
	heroInfoPending.clear()
	heroBgMap.value = {}
	heroSlides.value = next
	currentSlide.value = 0
	heroAttempt = 0
	heroError.value = ''
	clearHeroRetry()
	startCarousel()
	if (persist) saveHeroCache(next)
	ensureHeroAssets(generation)
}

function applyHeroCandidates(chosen: any[], persist = true) {
	if (!chosen.length) return
	const continueById = buildContinueById()
	const mediaNameById = buildMediaNameById()
	const next = chosen
		.slice(0, 6)
		.map((item, index) => buildHeroSlide(item, null, index, continueById, mediaNameById))
	applyHeroSlides(next, persist)
}

function buildInstantHeroPool() {
	return normalizeHeroCandidates([
		...continueList.value,
		...latestList.value,
		...shelfList.value,
		...hotList.value,
	])
}

let heroRefreshing = false

function clearHeroRetry() {
	if (heroRetryTimer !== undefined) {
		window.clearTimeout(heroRetryTimer)
		heroRetryTimer = undefined
	}
	heroRetryPending.value = false
}

function scheduleHeroRetry(): boolean {
	clearHeroRetry()
	if (!active || heroAttempt >= HERO_MAX_AUTO_RETRIES) return false
	const delay = Math.min(15000, 3000 * Math.pow(2, Math.min(heroAttempt, 2)))
	heroAttempt += 1
	heroRetryPending.value = true
	heroRetryTimer = window.setTimeout(() => {
		heroRetryTimer = undefined
		heroRetryPending.value = false
		if (active) void refreshHeroSlides(true)
	}, delay)
	return true
}

function retryHero() {
	heroAttempt = 0
	clearHeroRetry()
	void refreshHeroSlides(true)
}

async function shuffleHero() {
	if (shufflingHero.value || heroRefreshing) return
	shufflingHero.value = true
	try {
		const instantPool = buildInstantHeroPool()
		if (instantPool.length > 1) {
			const currentIds = new Set(heroSlides.value.map(s => s.mangaId))
			const fresh = instantPool.filter((item: any) => !currentIds.has(Number(item?.mangaId)))
			const source = fresh.length >= 3 ? [...fresh, ...instantPool] : instantPool
			applyHeroCandidates(shuffle(source).slice(0, 6), true)
		}
		await refreshHeroSlides(true)
	} finally {
		window.setTimeout(() => { shufflingHero.value = false }, 260)
	}
}

async function refreshHeroSlides(force = false) {
	if (!force && heroSlides.value.length) return
	if (heroRefreshing) return
	clearHeroRetry()
	heroRefreshing = true
	heroError.value = ''
	try {
		const instantPool = buildInstantHeroPool()
		if (!heroSlides.value.length && instantPool.length) {
			applyHeroCandidates(shuffle(instantPool).slice(0, 6), true)
		}
		const libraryPool = await withTimeout(loadLibraryMangaPool(), 3500)
		if (!active) return
		if (!libraryPool && heroSlides.value.length) return
		const candidates = normalizeHeroCandidates([...instantPool, ...(libraryPool || [])])
		if (!candidates.length) {
			if (heroSlides.value.length) return
			heroSlides.value = []
			heroError.value = '暂无可推荐的漫画，导入漫画后会自动更新'
			scheduleHeroRetry()
			return
		}
		applyHeroCandidates(shuffle(candidates).slice(0, 6), true)
	} catch {
		if (active && !heroSlides.value.length) {
			heroError.value = '推荐加载失败'
			scheduleHeroRetry()
		}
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
	const attempts = heroImageRetryCounts.get(slide.id) || 0
	if (attempts >= HERO_IMAGE_MAX_RETRIES) return
	const existing = heroImageRetryTimers.get(slide.id)
	if (existing !== undefined) window.clearTimeout(existing)
	heroImageRetryCounts.set(slide.id, attempts + 1)
	const timer = window.setTimeout(() => {
		heroImageRetryTimers.delete(slide.id)
		if (!active || !heroSlides.value.some((item) => item.id === slide.id)) return
		void loadHeroCover(slide, heroGeneration)
	}, 900 * (attempts + 1))
	heroImageRetryTimers.set(slide.id, timer)
}

watch(() => slides.value.length, () => {
	if (currentSlide.value >= slides.value.length) currentSlide.value = 0
	startCarousel()
})
watch(currentSlide, () => {
	ensureHeroAssets()
})

const continueList = ref<any[]>([])
const continueLoading = ref(true)
const continueError = ref(false)
const latestList = ref<any[]>([])
const mediaList = ref<any[]>([])
const shelfList = ref<any[]>([])
const shelfError = ref(false)
const hotList = ref<any[]>([])
const loadingLatest = ref(true)
const latestError = ref(false)
const latestErrorText = ref('网络开小差了，请稍后重试')
const loadingHot = ref(true)
const hotError = ref(false)
const loadingShelf = ref(true)
const selectedCategory = ref<'all' | number>('all')
const sortMode = ref<'update' | 'name'>('update')
const viewMode = ref<'grid' | 'list'>('grid')
const showSortMenu = ref(false)
const sortMenuRef = ref<HTMLElement | null>(null)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1440)
function syncViewportWidth() {
	if (typeof window !== 'undefined') viewportWidth.value = window.innerWidth
}
let active = true

async function waitRetry(ms = 320) {
	return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}

async function loadContinue() {
	continueLoading.value = true
	continueError.value = false
	try {
		let list: any
		try {
			list = await latestApi.get_progress(1, 6)
		} catch (firstError) {
			if (!active || !canRetryLatest(firstError)) throw firstError
			await waitRetry()
			if (!active) return
			list = await latestApi.get_progress(1, 6)
		}
		if (!active) return
		continueList.value = Array.isArray(list) ? list : []
	} catch {
		if (active) {
			continueList.value = []
			continueError.value = true
		}
	} finally {
		if (active) continueLoading.value = false
	}
}

function retryContinue() {
	void loadContinue()
}

let latestRequestSeq = 0
const LATEST_PAGE_SIZE = 36
const LATEST_LIBRARY_PAGE_SIZE = 18
const LATEST_LIBRARY_CONCURRENCY = 4
const LATEST_ORDER = 'chapterUpdateDesc'
const categoryLatestCache = ref<Record<number, any[]>>({})

function wait(ms: number) {
	return new Promise<void>((resolve) => window.setTimeout(resolve, ms))
}
function canRetryLatest(error: any) {
	const status = Number(error?.response?.status || 0)
	if (status === 401 || status === 403 || status === 404) return false
	if (error?.code === 'ERR_CANCELED' || error?.name === 'AbortError' || error?.name === 'CanceledError') return false
	// 网络断开、超时、5xx 或限流：短暂退避后自动补一次请求。
	return status === 0 || status === 408 || status === 429 || status >= 500
}
function extractLatestList(payload: any): any[] {
	if (!payload) return []
	if (Array.isArray(payload)) return payload
	if (Array.isArray(payload.list)) return payload.list
	if (Array.isArray(payload.records)) return payload.records
	if (Array.isArray(payload.rows)) return payload.rows
	if (Array.isArray(payload.data)) return payload.data
	if (Array.isArray(payload.data?.list)) return payload.data.list
	if (Array.isArray(payload.data?.records)) return payload.data.records
	if (Array.isArray(payload.data?.rows)) return payload.data.rows
	return []
}
function latestTimestamp(item: any): number {
	return timeValue(item?.chapterUpdate || item?.updateTime || item?.createTime)
}
function sortLatestItems(items: any[]): any[] {
	const seen = new Set<number>()
	const deduped: any[] = []
	for (const item of items) {
		if (!item || typeof item !== 'object') continue
		const id = Number(item?.mangaId ?? item?.id)
		if (Number.isFinite(id) && id > 0) {
			if (seen.has(id)) continue
			seen.add(id)
		}
		deduped.push(item)
	}
	return deduped.sort((a, b) => {
		const diff = latestTimestamp(b) - latestTimestamp(a)
		return diff !== 0 ? diff : Number(b?.mangaId || 0) - Number(a?.mangaId || 0)
	})
}
function normalizeLibraries(list: any): any[] {
	return (Array.isArray(list) ? list : [])
		.map((media: any) => ({ ...media, mediaId: Number(media?.mediaId ?? media?.id) }))
		.filter((media: any) => Number.isFinite(media.mediaId) && media.mediaId > 0)
}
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
async function fetchAllSiteLatest(): Promise<any[]> {
	const res: any = await mangaApi.get_latest(1, LATEST_PAGE_SIZE, LATEST_ORDER)
	return sortLatestItems(extractLatestList(res)).slice(0, LATEST_PAGE_SIZE)
}
async function fetchMediaLatest(mediaId: number): Promise<any[]> {
	const res: any = await mangaApi.get(mediaId, 1, LATEST_PAGE_SIZE, LATEST_ORDER)
	const list = extractLatestList(res).map((item: any) => ({
		...item,
		mediaId: Number(item?.mediaId ?? mediaId),
	}))
	return sortLatestItems(list).slice(0, LATEST_PAGE_SIZE)
}
async function fetchLatestByLibraries(seq: number): Promise<any[]> {
	let libraries = normalizeLibraries(mediaList.value)
	if (!libraries.length) {
		try {
			libraries = normalizeLibraries(await mediaStatsApi.getMediaWithCounts())
		} catch {
			libraries = []
		}
	}
	if (!active || seq !== latestRequestSeq) return []
	if (!libraries.length) return []
	const results = await mapWithConcurrency(libraries, LATEST_LIBRARY_CONCURRENCY, async (media: any) => {
		try {
			const res: any = await mangaApi.get(media.mediaId, 1, LATEST_LIBRARY_PAGE_SIZE, LATEST_ORDER)
			return {
				ok: true as const,
				list: extractLatestList(res).map((item: any) => ({
					...item,
					mediaId: Number(item?.mediaId ?? media.mediaId),
				})),
			}
		} catch (error) {
			return { ok: false as const, error }
		}
	})
	const merged: any[] = []
	let successCount = 0
	let firstError: unknown
	for (const result of results) {
		if (result.ok) {
			successCount += 1
			merged.push(...result.list)
		} else if (firstError === undefined) {
			firstError = result.error
		}
	}
	if (!successCount && results.length && firstError !== undefined) throw firstError
	return sortLatestItems(merged).slice(0, LATEST_PAGE_SIZE)
}
async function requestLatestWithRetry<T>(seq: number, request: () => Promise<T>): Promise<T> {
	try {
		return await request()
	} catch (error) {
		if (!active || seq !== latestRequestSeq) throw error
		if (!canRetryLatest(error)) throw error
		await wait(420)
		if (!active || seq !== latestRequestSeq) throw error
		return await request()
	}
}
async function loadLatest(target: 'all' | number = 'all') {
	const seq = ++latestRequestSeq
	loadingLatest.value = true
	latestError.value = false
	latestErrorText.value = '网络开小差了，请稍后重试'
	try {
		let list: any[]
		try {
			if (target === 'all') {
				list = await requestLatestWithRetry(seq, fetchAllSiteLatest)
				if (!active || seq !== latestRequestSeq) return
				if (!list.length) list = await fetchLatestByLibraries(seq)
			} else {
				list = await requestLatestWithRetry(seq, () => fetchMediaLatest(Number(target)))
			}
		} catch (error) {
			if (target !== 'all') throw error
			if (!active || seq !== latestRequestSeq) return
			// 全站聚合查询超时/旧后端不兼容时，降级为并发逐库拉取，避免直接报加载失败。
			list = await requestLatestWithRetry(seq, () => fetchLatestByLibraries(seq))
		}
		if (!active || seq !== latestRequestSeq) return
		if (target === 'all') {
			latestList.value = Array.isArray(list) ? list : []
		} else {
			categoryLatestCache.value = { ...categoryLatestCache.value, [Number(target)]: Array.isArray(list) ? list : [] }
		}
		latestError.value = false
	} catch {
		if (!active || seq !== latestRequestSeq) return
		latestError.value = true
		latestErrorText.value = '网络连接不稳定，已自动重试仍未成功，请稍后再试'
		if (target === 'all') latestList.value = []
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
	shelfError.value = false
	try {
		let res: any
		try {
			res = await collectApi.get('manga', 1, 10, 'updateTimeDesc')
		} catch (firstError) {
			if (!active || !canRetryLatest(firstError)) throw firstError
			await waitRetry()
			if (!active) return
			res = await collectApi.get('manga', 1, 10, 'updateTimeDesc')
		}
		if (!active) return
		const list = res?.list || res?.data?.list || (Array.isArray(res) ? res : [])
		shelfList.value = (Array.isArray(list) ? list : []).slice(0, 10)
	} catch {
		if (active) {
			shelfList.value = []
			shelfError.value = true
		}
	} finally {
		if (active) loadingShelf.value = false
	}
}

function retryShelf() {
	void loadShelf()
}

async function loadHot() {
	loadingHot.value = true
	hotError.value = false
	try {
		const ranking = await chartsApi.ranking(30)
		const rankById = new Map<number, any>()
		for (const item of Array.isArray(ranking) ? ranking : []) {
			const id = Number(item?.mangaId ?? item?.id)
			if (Number.isFinite(id) && id > 0 && !rankById.has(id)) rankById.set(id, item)
		}
		const ids = [...rankById.keys()].slice(0, 10)
		if (!ids.length) {
			if (active) hotList.value = []
			return
		}
		const byId = new Map<number, any>()
		for (const item of [...shelfList.value, ...continueList.value, ...latestList.value]) {
			const id = Number(item?.mangaId)
			if (Number.isFinite(id) && id > 0 && !byId.has(id)) byId.set(id, item)
		}
		const missing = ids
			.filter(id => {
				if (byId.has(id)) return false
				const ranked = rankById.get(id)
				return !(ranked && ranked.mangaName && ranked.mangaCover !== undefined)
			})
			.slice(0, 8)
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
		hotList.value = ids
			.map(id => ({ ...(byId.get(id) || {}), ...(rankById.get(id) || {}), mangaId: id }))
			.filter(item => item && Number(item.mangaId) > 0)
			.slice(0, 10)
	} catch {
		if (!active) return
		hotError.value = true
		hotList.value = []
	} finally {
		if (active) loadingHot.value = false
	}
}

async function retryLatest() {
	await loadLatest(selectedCategory.value)
	void loadHot()
}
function retryHot() { void loadHot() }

const categoryOptions = computed(() => [
	{ id: 'all' as const, label: '全部' },
	...sortMediaLibraries(
		mediaList.value.filter((media: any) => media && media.mediaId !== undefined && media.mediaId !== null)
	).map((media: any) => ({ id: Number(media.mediaId), label: String(media.mediaName || `媒体库 ${media.mediaId}`) })),
])

const currentCategoryLabel = computed(() => {
	if (selectedCategory.value === 'all') return '全部'
	return categoryOptions.value.find(cat => cat.id === selectedCategory.value)?.label || '全部'
})

const filteredLatest = computed(() => {
	if (selectedCategory.value === 'all') return latestList.value
	const id = Number(selectedCategory.value)
	if (Object.prototype.hasOwnProperty.call(categoryLatestCache.value, id)) {
		return categoryLatestCache.value[id] || []
	}
	return latestList.value.filter((item: any) => Number(item?.mediaId) === id)
})

function timeValue(raw: any): number {
	if (raw === null || raw === undefined || raw === '') return 0
	if (typeof raw === 'number') return raw < 1e12 ? raw * 1000 : raw
	const text = String(raw).trim()
	if (/^\d+$/.test(text)) {
		const n = Number(text)
		return n < 1e12 ? n * 1000 : n
	}
	const time = new Date(text.replace(/\//g, '-')).getTime()
	return Number.isFinite(time) ? time : 0
}

const sortedLatest = computed(() => {
	const list = [...filteredLatest.value]
	if (sortMode.value === 'name') {
		return list.sort((a, b) => displayMangaName(a).localeCompare(displayMangaName(b), 'zh-Hans-CN'))
	}
	return sortLatestItems(list)
})

const homeColumns = computed(() => {
	const width = viewportWidth.value
	if (viewMode.value === 'list') return width <= 767 ? 1 : 2
	if (width >= 1800) return 7
	if (width >= 1440) return 6
	if (width >= 1280) return 5
	if (width >= 768) return 4
	if (width >= 600) return 3
	return 2
})
const homeTwoRowLimit = computed(() => Math.max(2, homeColumns.value * 2))
const latestDisplay = computed(() => sortedLatest.value.slice(0, homeTwoRowLimit.value))
const hotDisplay = computed(() => hotList.value.slice(0, homeTwoRowLimit.value))
const latestSkeletonCount = computed(() => homeTwoRowLimit.value)
const hotSkeletonCount = computed(() => homeTwoRowLimit.value)

function selectSort(mode: 'update' | 'name') {
	sortMode.value = mode
	showSortMenu.value = false
}

function onHomeGlobalClick(event: MouseEvent) {
	const target = event.target as Node | null
	if (sortMenuRef.value && target && !sortMenuRef.value.contains(target)) {
		showSortMenu.value = false
	}
}

const todayPicks = computed(() => {
	const seen = new Set<number>()
	const picked: any[] = []
	for (const source of [hotList.value, shelfList.value, latestList.value, continueList.value]) {
		for (const item of source) {
			const id = Number(item?.mangaId)
			if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue
			seen.add(id)
			picked.push(item)
			if (picked.length >= 3) return picked
		}
	}
	return picked
})

function todayName(item: any) {
	return asText(item?.mangaName || item?.title || item?.name) || displayMangaName(item)
}

function relativeUpdate(raw: any): string {
	const time = timeValue(raw)
	if (!time) return ''
	const diff = Date.now() - time
	if (diff < 0) return ''
	if (diff < 60 * 60 * 1000) return '刚刚更新'
	if (diff < 24 * 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 3_600_000))} 小时前`
	const days = Math.floor(diff / 86_400_000)
	if (days <= 30) return `${days} 天前`
	return ''
}

function todayHeatMeta(item: any): string {
	const parts: string[] = []
	const reader = Number(item?.readerCount)
	const collect = Number(item?.collectCount)
	if (item?.readerCount !== undefined && item?.readerCount !== null && Number.isFinite(reader) && reader > 0) {
		parts.push(`${reader.toLocaleString('zh-CN')} 人在看`)
	}
	if (item?.collectCount !== undefined && item?.collectCount !== null && Number.isFinite(collect) && collect > 0) {
		parts.push(`${collect.toLocaleString('zh-CN')} 收藏`)
	}
	return parts.join(' · ')
}

function todayMeta(item: any): string {
	const parts: string[] = []
	const heat = todayHeatMeta(item)
	if (heat) parts.push(heat)
	const count = Number(item?.chapterCount ?? item?.chapterNum ?? item?.latest?.chapterCount ?? 0)
	if (Number.isFinite(count) && count > 0) parts.push(`共 ${count} 话`)
	const rel = relativeUpdate(item?.chapterUpdate || item?.updateTime || item?.createTime)
	if (rel) parts.push(rel)
	if (!parts.length) {
		const chapter = asText(item?.latest?.chapterName || item?.latestChapterName || item?.chapterName)
		if (chapter) parts.push(chapter)
	}
	if (!parts.length) {
		const media = asText(item?.mediaName)
		if (media) parts.push(media)
	}
	return parts.join(' · ') || '最近更新'
}

function selectCategory(id: 'all' | number) {
	const previous = selectedCategory.value
	if (previous === id) return
	selectedCategory.value = id
	latestRequestSeq += 1
	latestError.value = false
	latestErrorText.value = '网络开小差了，请稍后重试'
	loadingLatest.value = false
	if (id === 'all') {
		if (!latestList.value.length) void loadLatest('all')
		return
	}
	if (Object.prototype.hasOwnProperty.call(categoryLatestCache.value, id)) return
	void loadLatest(id)
}

function onShelfCollectChange(item: any, collected: boolean) {
	if (collected) return
	const mangaId = Number(item?.mangaId)
	if (!Number.isFinite(mangaId) || mangaId <= 0) return
	shelfList.value = shelfList.value.filter((entry: any) => Number(entry?.mangaId) !== mangaId)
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
function goHotMore() {
	void router.push('/ranking')
}

onMounted(() => {
	void collectionStatus.ensureLoaded()
	window.addEventListener('click', onHomeGlobalClick)
	window.addEventListener('resize', syncViewportWidth, { passive: true })
	syncViewportWidth()
	const cachedHero = readHeroCache()
	if (cachedHero.length) applyHeroSlides(cachedHero, false)
	const continueTask = loadContinue()
	void loadLibraries()
	void loadShelf()
	const latestTask = loadLatest()
	Promise.allSettled([latestTask, continueTask]).then(() => {
		if (!active) return
		if (!heroSlides.value.length) {
			const instantPool = buildInstantHeroPool()
			if (instantPool.length) applyHeroCandidates(shuffle(instantPool).slice(0, 6), true)
		}
		void refreshHeroSlides(true)
		void loadHot()
	})
})

onBeforeUnmount(() => {
	active = false
	clearHeroRetry()
	clearHeroImageRetries()
	clearHeroAnimTimers()
	clearHeroPointerListeners()
	if (heroSuppressClickTimer !== undefined) { window.clearTimeout(heroSuppressClickTimer); heroSuppressClickTimer = undefined }
	heroSuppressClick = false
	heroGeneration += 1
	window.removeEventListener('click', onHomeGlobalClick)
	window.removeEventListener('resize', syncViewportWidth)
	pauseCarousel()
})
</script>

<style scoped>
.sa-home {
	display: flex;
	flex-direction: column;
	gap: 20px;
	min-width: 0;
}

/* ---- Hero 行：Banner + 今日推荐 ---- */
.pa-hero-row {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 18px;
	min-width: 0;
}
.pa-hero {
	--hero-cover-w: 150px;
	--hero-ease: cubic-bezier(0.22, 1, 0.36, 1);
	--hero-dur: 620ms;
	position: relative;
	height: 280px;
	border-radius: 20px;
	overflow: hidden;
	background: linear-gradient(135deg, #dfe5ff, #ebe0ff 52%, #ffe6f2);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 14px 38px rgba(66, 78, 156, 0.18);
	isolation: isolate;
	min-width: 0;
	touch-action: pan-y;
	cursor: grab;
}
.pa-hero.is-dragging { cursor: grabbing; user-select: none; -webkit-user-select: none; }
.pa-hero::after {
	content: "";
	position: absolute;
	inset: 0;
	z-index: 2;
	pointer-events: none;
	opacity: 0.14;
	mix-blend-mode: soft-light;
	background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");
}
.pa-hero-track { position: absolute; inset: 0; }
.pa-hero-slide {
	position: absolute;
	inset: 0;
	opacity: 0;
	transform: translate3d(0, 0, 0) scale(1.012);
	transition: opacity 460ms var(--hero-ease), transform 460ms var(--hero-ease);
	pointer-events: none;
	will-change: transform, opacity;
	backface-visibility: hidden;
}
.pa-hero-slide.is-active {
	z-index: 2;
	opacity: 1;
	transform: translate3d(0, 0, 0) scale(1);
	pointer-events: auto;
}
.pa-hero-slide.is-leaving {
	z-index: 3;
	opacity: 1;
	pointer-events: none;
}
.pa-hero.is-dragging .pa-hero-slide { transition: none; }
.pa-hero.is-dragging .pa-hero-slide.is-drag-peer { z-index: 1; }
.pa-hero.is-dragging .pa-hero-slide.is-active { z-index: 2; }
.pa-hero.is-animating[data-hero-dir="next"] .pa-hero-slide.is-active {
	animation: pa-hero-enter-next var(--hero-dur) var(--hero-ease) both;
}
.pa-hero.is-animating[data-hero-dir="next"] .pa-hero-slide.is-leaving {
	animation: pa-hero-leave-next var(--hero-dur) var(--hero-ease) both;
}
.pa-hero.is-animating[data-hero-dir="prev"] .pa-hero-slide.is-active {
	animation: pa-hero-enter-prev var(--hero-dur) var(--hero-ease) both;
}
.pa-hero.is-animating[data-hero-dir="prev"] .pa-hero-slide.is-leaving {
	animation: pa-hero-leave-prev var(--hero-dur) var(--hero-ease) both;
}
@keyframes pa-hero-enter-next {
	from { opacity: 0.42; transform: var(--hero-enter-from, translate3d(100%, 0, 0) scale(0.985)); }
	to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes pa-hero-leave-next {
	from { opacity: 1; transform: var(--hero-leave-from, translate3d(0, 0, 0) scale(1)); }
	to { opacity: 0; transform: translate3d(-100%, 0, 0) scale(1.012); }
}
@keyframes pa-hero-enter-prev {
	from { opacity: 0.42; transform: var(--hero-enter-from, translate3d(-100%, 0, 0) scale(0.985)); }
	to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes pa-hero-leave-prev {
	from { opacity: 1; transform: var(--hero-leave-from, translate3d(0, 0, 0) scale(1)); }
	to { opacity: 0; transform: translate3d(100%, 0, 0) scale(1.012); }
}
/* 进入内容的错峰位移淡入：标签/标题/胶囊/按钮逐级跟随 */
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-content > * {
	animation: pa-hero-copy-next 440ms var(--hero-ease) both;
}
.pa-hero.is-animating[data-hero-dir="prev"] .pa-hero-slide.is-active .pa-hero-content > * {
	animation-name: pa-hero-copy-prev;
}
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-content > :nth-child(1) { animation-delay: 10ms; }
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-content > :nth-child(2) { animation-delay: 45ms; }
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-content > :nth-child(3) { animation-delay: 80ms; }
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-content > :nth-child(4) { animation-delay: 115ms; }
@keyframes pa-hero-copy-next {
	from { opacity: 0; transform: translate3d(26px, 4px, 0); }
	to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes pa-hero-copy-prev {
	from { opacity: 0; transform: translate3d(-26px, 4px, 0); }
	to { opacity: 1; transform: translate3d(0, 0, 0); }
}
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-bg {
	animation: pa-hero-bg-settle 820ms var(--hero-ease) both;
}
@keyframes pa-hero-bg-settle {
	from { transform: scale(1.12); }
	to { transform: scale(1.08); }
}
.pa-hero.is-animating[data-hero-dir] .pa-hero-slide.is-active .pa-hero-glass {
	animation: pa-hero-glass-in 560ms ease both;
}
@keyframes pa-hero-glass-in {
	from { opacity: 0.42; }
	to { opacity: 1; }
}
.pa-hero.is-animating[data-hero-dir="next"] .pa-hero-slide.is-active .pa-hero-cover-frame {
	animation: pa-hero-cover-next 600ms var(--hero-ease) both;
}
.pa-hero.is-animating[data-hero-dir="prev"] .pa-hero-slide.is-active .pa-hero-cover-frame {
	animation: pa-hero-cover-prev 600ms var(--hero-ease) both;
}
@keyframes pa-hero-cover-next {
	from { opacity: 0.4; transform: translate3d(20px, 6px, 0) scale(0.96); }
	to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes pa-hero-cover-prev {
	from { opacity: 0.4; transform: translate3d(-20px, 6px, 0) scale(0.96); }
	to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}
.pa-hero-bg {
	position: absolute;
	inset: 0;
	z-index: 0;
	width: 100%;
	height: 100%;
	display: block;
	object-fit: cover;
	object-position: center;
	transform: scale(1.08);
	filter: saturate(1.12) brightness(1.02);
	transition: transform 7s ease, filter 520ms ease;
}
.pa-hero-slide.is-active .pa-hero-bg { transform: scale(1.08); }
.pa-hero-bg--placeholder {
	background:
		radial-gradient(circle at 22% 20%, rgba(102, 137, 245, 0.42), transparent 48%),
		radial-gradient(circle at 78% 28%, rgba(167, 139, 250, 0.40), transparent 46%),
		radial-gradient(circle at 62% 86%, rgba(242, 139, 184, 0.34), transparent 48%),
		linear-gradient(135deg, #dfe6ff, #f3e3ff 54%, #ffe6f2);
}
.pa-hero-state {
	position: absolute;
	inset: 0;
	z-index: 3;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 24px;
	box-sizing: border-box;
	text-align: center;
}
.pa-hero-state--error {
	background: linear-gradient(135deg, #dfe6ff, #f3e3ff 54%, #ffe6f2);
	color: var(--pastel-text, #252840);
}
.pa-hero-state--error strong { font-size: 15px; font-weight: 800; }
.pa-hero-state--error span { font-size: 11.5px; color: var(--pastel-text-2, #747A98); }
.pa-hero-state--loading { pointer-events: none; }
.pa-hero-skeleton-title,
.pa-hero-skeleton-sub,
.pa-hero-skeleton-cover {
	position: absolute;
	z-index: 3;
	display: block;
	border-radius: 10px;
	background: linear-gradient(100deg, rgba(255, 255, 255, 0.22) 20%, rgba(255, 255, 255, 0.48) 42%, rgba(255, 255, 255, 0.22) 64%);
	background-size: 220% 100%;
	animation: pa-hero-shimmer 1.5s ease-in-out infinite;
}
.pa-hero-skeleton-title { left: 64px; top: 34%; width: min(38%, 320px); height: 30px; }
.pa-hero-skeleton-sub { left: 64px; top: calc(34% + 40px); width: min(30%, 240px); height: 14px; }
.pa-hero-skeleton-cover {
	right: calc(14px + 32px + 18px);
	top: 50%;
	width: var(--hero-cover-w);
	aspect-ratio: 2 / 3;
	transform: translateY(-50%);
	border-radius: 14px;
}
@keyframes pa-hero-shimmer {
	0% { background-position: 130% 0; }
	100% { background-position: -90% 0; }
}

/* 多层液态玻璃渐进模糊：仅对激活/过渡/拖拽相邻 slide 开启实时 backdrop-filter，后台预热 slide 零模糊合成开销 */
.pa-hero-glass {
	position: absolute;
	inset: 0;
	z-index: 1;
	pointer-events: none;
	overflow: hidden;
}
.pa-hero-slide:not(.is-active):not(.is-leaving):not(.is-drag-peer) .pa-hero-blur {
	backdrop-filter: none !important;
	-webkit-backdrop-filter: none !important;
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
		radial-gradient(circle at 12% 16%, rgba(102, 137, 245, 0.28), transparent 44%),
		radial-gradient(circle at 38% 92%, rgba(242, 139, 184, 0.18), transparent 46%),
		linear-gradient(to left,
			rgba(90, 104, 224, 0.02) 0%,
			rgba(90, 104, 224, 0.12) 30%,
			rgba(88, 100, 216, 0.46) 58%,
			rgba(80, 92, 204, 0.66) 84%,
			rgba(72, 84, 194, 0.74) 100%);
}
.sa-dark .pa-hero { background: linear-gradient(135deg, #232746, #2a2450 54%, #332244); }
.sa-dark .pa-hero-bg { filter: saturate(1.05) brightness(0.82); }
.sa-dark .pa-hero-veil {
	background:
		radial-gradient(circle at 14% 18%, rgba(102, 137, 245, 0.26), transparent 44%),
		radial-gradient(circle at 40% 90%, rgba(167, 139, 250, 0.20), transparent 46%),
		linear-gradient(to left,
			rgba(18, 19, 38, 0.02) 0%,
			rgba(19, 20, 42, 0.12) 30%,
			rgba(22, 23, 48, 0.52) 60%,
			rgba(18, 19, 38, 0.82) 86%,
			rgba(16, 17, 34, 0.88) 100%);
}
.pa-hero-glint {
	position: absolute;
	inset: 0;
	background:
		linear-gradient(116deg, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.06) 16%, transparent 32%),
		radial-gradient(circle at 86% 10%, rgba(255, 255, 255, 0.24), transparent 28%);
	opacity: 0.58;
}
.pa-hero-glint::after {
	content: "";
	position: absolute;
	inset: 0;
	background: linear-gradient(128deg, transparent 40%, rgba(255, 255, 255, 0.16) 49%, transparent 57%);
}
.sa-dark .pa-hero-glint { opacity: 0.22; }

.pa-hero-content {
	position: absolute;
	z-index: 3;
	left: 64px;
	top: 14px;
	bottom: 36px;
	width: min(54%, calc(100% - 64px - var(--hero-cover-w) - 96px));
	max-height: none;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	justify-content: center;
	gap: 8px;
	min-width: 0;
	overflow: hidden;
}
.pa-hero-eyebrow {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	padding: 4px 10px;
	border-radius: 999px;
	border: 1px solid rgba(255, 255, 255, 0.52);
	background: rgba(255, 255, 255, 0.18);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.34);
	color: #fff;
	font-size: 10.5px;
	font-weight: 700;
	letter-spacing: 0.03em;
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
	text-shadow: 0 1px 6px rgba(30, 40, 110, 0.35);
}
.pa-hero-content h1 {
	margin: 0;
	max-width: 100%;
	font-size: clamp(22px, 2.3vw, 32px);
	line-height: 1.16;
	font-weight: 800;
	letter-spacing: -0.01em;
	color: #fff;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow: hidden;
	overflow-wrap: anywhere;
	text-shadow: 0 2px 14px rgba(30, 42, 112, 0.48), 0 1px 3px rgba(24, 34, 96, 0.42);
}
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
	border: 1px solid rgba(255, 255, 255, 0.56);
	background: rgba(30, 40, 104, 0.30);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.30);
	backdrop-filter: blur(10px) saturate(145%);
	-webkit-backdrop-filter: blur(10px) saturate(145%);
	color: #fff;
	font-size: 11px;
	font-weight: 650;
	line-height: 1.2;
	text-shadow: 0 1px 4px rgba(16, 24, 72, 0.62);
}
.pa-hero-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-hero-chip :deep(.pastel-icon) { flex-shrink: 0; color: #e6ebff; }
.pa-hero-actions {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px;
	margin-top: 2px;
}
.pa-hero-cta {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-height: 34px;
	padding: 0 15px;
	border: 1px solid rgba(255, 255, 255, 0.34);
	border-radius: 999px;
	background: linear-gradient(135deg, #6689F5 0%, #8EA8FF 100%);
	color: #fff;
	font-size: 12px;
	font-weight: 800;
	cursor: pointer;
	box-shadow: 0 8px 20px rgba(42, 62, 170, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.42);
	transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}
.pa-hero-cta:hover { transform: translateY(-2px); filter: brightness(1.05); box-shadow: 0 12px 26px rgba(42, 62, 170, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.48); }
.pa-hero-cta:active { transform: scale(0.97); }
.pa-hero-cta--ghost {
	background: rgba(255, 255, 255, 0.22);
	border-color: rgba(255, 255, 255, 0.54);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.40), 0 6px 16px rgba(24, 34, 110, 0.16);
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
	color: #fff;
}
.pa-hero-cta--ghost:hover { background: rgba(255, 255, 255, 0.32); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.48), 0 10px 22px rgba(24, 34, 110, 0.22); }
.pa-hero-cta--shuffle :deep(.is-spinning) { animation: pa-spin-once 0.55s linear infinite; }
@keyframes pa-spin-once { to { transform: rotate(360deg); } }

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
	border: 1px solid rgba(255, 255, 255, 0.56);
	border-radius: 50%;
	background: rgba(255, 255, 255, 0.22);
	backdrop-filter: blur(12px) saturate(150%);
	-webkit-backdrop-filter: blur(12px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.40), 0 6px 16px rgba(24, 34, 110, 0.18);
	color: #fff;
	cursor: pointer;
	transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.pa-hero-arrow:hover { transform: translateY(-50%) scale(1.06); background: rgba(255, 255, 255, 0.34); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 10px 20px rgba(40, 60, 160, 0.24); }
.pa-hero-arrow:active { transform: translateY(-50%) scale(0.92); }
.pa-hero-arrow.is-prev { left: 14px; }
.pa-hero-arrow.is-next { right: 14px; }

/* 右侧高清封面自然融入横幅，无死板厚白框 */
.pa-hero-cover-card {
	position: absolute;
	z-index: 4;
	/* 位于右侧翻页键左侧，留出箭头宽度 + 18px 呼吸间距 */
	right: calc(14px + 32px + 18px);
	top: 50%;
	width: var(--hero-cover-w);
	aspect-ratio: 2 / 3;
	padding: 0;
	border: 0;
	background: transparent;
	cursor: pointer;
	border-radius: 14px;
	transform: translateY(-50%);
	animation: pa-hero-float 5.6s ease-in-out infinite;
}
@keyframes pa-hero-float {
	0%, 100% { transform: translateY(-50%) translateY(0); }
	50% { transform: translateY(-50%) translateY(-5px); }
}
.pa-hero-cover-frame {
	position: relative;
	display: block;
	width: 100%;
	height: 100%;
	border-radius: 14px;
	overflow: hidden;
	background: var(--pastel-bg-soft, #EBEAF7);
	box-shadow: 0 16px 36px rgba(26, 36, 100, 0.34), 0 4px 12px rgba(42, 62, 170, 0.16);
	transition: transform 260ms cubic-bezier(0.2, 0.7, 0.3, 1), box-shadow 260ms ease;
}
.pa-hero-cover-frame::after {
	content: "";
	position: absolute;
	inset: 0;
	z-index: 3;
	border-radius: inherit;
	pointer-events: none;
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.24);
	background: linear-gradient(90deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.05) 5%, rgba(0, 0, 0, 0.08) 7%, transparent 12%);
}
.pa-hero-cover-card:hover .pa-hero-cover-frame {
	transform: translateY(-3px) scale(1.02);
	box-shadow: 0 22px 46px rgba(26, 36, 100, 0.40), 0 6px 16px rgba(42, 62, 170, 0.20);
}
.pa-hero-cover-placeholder {
	display: block;
	width: 100%;
	height: 100%;
	background:
		radial-gradient(circle at 30% 22%, rgba(102, 137, 245, 0.42), transparent 52%),
		linear-gradient(135deg, #dfe6ff, #f3e3ff 54%, #ffe6f2);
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

/* 左下角胶囊轮播指示器：当前项白长条，其余圆点 */
.pa-hero-dots {
	position: absolute;
	z-index: 5;
	left: 16px;
	bottom: 11px;
	display: flex;
	align-items: center;
	gap: 5px;
	padding: 5px 8px;
	border-radius: 999px;
	border: 1px solid rgba(255, 255, 255, 0.40);
	background: rgba(255, 255, 255, 0.16);
	backdrop-filter: blur(14px) saturate(150%);
	-webkit-backdrop-filter: blur(14px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.30), 0 6px 16px rgba(20, 30, 90, 0.18);
}
.pa-hero-dots button {
	width: 6px;
	height: 6px;
	padding: 0;
	border: 0;
	border-radius: 999px;
	background: rgba(255, 255, 255, 0.58);
	cursor: pointer;
	transition: width 380ms cubic-bezier(0.22, 1, 0.36, 1), background-color 220ms ease, box-shadow 260ms ease, transform 220ms ease;
}
.pa-hero-dots button:hover { transform: scale(1.25); }
.pa-hero-dots button.active {
	width: 20px;
	background: #fff;
	box-shadow: 0 0 10px rgba(255, 255, 255, 0.65);
}

/* ---- 今日推荐毛玻璃卡片 ---- */
.pa-today-card {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
	padding: 14px 13px 12px;
	box-sizing: border-box;
	border-radius: 20px;
	border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-today-bg, rgba(255, 255, 255, 0.68));
	backdrop-filter: blur(22px) saturate(160%);
	-webkit-backdrop-filter: blur(22px) saturate(160%);
	box-shadow:
		inset 0 1px 0 rgba(255, 255, 255, 0.72),
		inset 1px 0 0 rgba(255, 255, 255, 0.38),
		0 12px 32px rgba(72, 84, 150, 0.16);
}
.sa-dark .pa-today-card {
	border-color: rgba(255, 255, 255, 0.14);
	box-shadow:
		inset 0 1px 0 rgba(255, 255, 255, 0.12),
		inset 1px 0 0 rgba(255, 255, 255, 0.05),
		0 14px 34px rgba(0, 0, 0, 0.36);
}
.pa-today-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 0 2px 2px;
	flex-shrink: 0;
}
.pa-today-title {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	font-size: 13.5px;
	font-weight: 800;
	color: var(--pastel-text, #252840);
	white-space: nowrap;
}
.pa-today-flame-badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	border-radius: 8px;
	color: #fff;
	background: linear-gradient(135deg, #F28BB8, #A78BFA);
	box-shadow: 0 4px 10px rgba(242, 139, 184, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.38);
}
.pa-today-more {
	display: inline-flex;
	align-items: center;
	gap: 1px;
	border: 0;
	background: transparent;
	padding: 2px 0;
	color: var(--pastel-primary, #6689F5);
	font-size: 11px;
	font-weight: 700;
	cursor: pointer;
	white-space: nowrap;
}
.pa-today-more:hover { color: var(--pastel-primary-hover, #5276E8); }
.pa-today-list {
	flex: 1;
	min-height: 0;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	gap: 6px;
}
.pa-today-item {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	min-width: 0;
	padding: 5px 6px;
	border: 1px solid transparent;
	border-radius: 13px;
	background: transparent;
	text-align: left;
	cursor: pointer;
	transition: background 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.pa-today-item:hover {
	background: rgba(255, 255, 255, 0.42);
	border-color: rgba(255, 255, 255, 0.55);
	transform: translateX(1px);
}
.sa-dark .pa-today-item:hover {
	background: rgba(255, 255, 255, 0.07);
	border-color: rgba(255, 255, 255, 0.10);
}
.pa-today-rank {
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	border-radius: 50%;
	font-size: 10.5px;
	font-weight: 800;
	color: #fff;
	line-height: 1;
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 3px 8px rgba(88, 96, 156, 0.20);
}
.pa-today-rank.is-1 { background: linear-gradient(135deg, #FF8AA4, #FF5E7E); }
.pa-today-rank.is-2 { background: linear-gradient(135deg, #FFC26E, #FFAD4D); }
.pa-today-rank.is-3 { background: linear-gradient(135deg, #84B4FF, #5B9BFF); }
.pa-today-thumb {
	flex-shrink: 0;
	width: 34px;
	height: 46px;
	border-radius: 8px;
	overflow: hidden;
	background: var(--pastel-bg-soft, #F0EFF8);
	box-shadow: 0 3px 8px rgba(60, 72, 140, 0.16);
}
.pa-today-thumb :deep(.t-cover) {
	width: 100%;
	height: 100%;
	border-radius: 8px;
	background-size: cover !important;
	background-position: center !important;
}
.pa-today-info {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 3px;
}
.pa-today-info strong {
	font-size: 12.5px;
	font-weight: 800;
	line-height: 1.25;
	color: var(--pastel-text, #252840);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.pa-today-info small {
	font-size: 10.5px;
	font-weight: 500;
	line-height: 1.25;
	color: var(--pastel-text-2, #747A98);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-dark .pa-today-info small { color: #a6accd; }
.pa-today-empty {
	flex: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 12px;
	text-align: center;
	font-size: 12px;
	color: var(--pastel-text-3, #A0A4B8);
}

/* ---- 工具栏：分类胶囊 + 排序/视图 ---- */
.pa-toolbar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-width: 0;
}
.pa-category-bar {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	overflow-x: auto;
	overflow-y: hidden;
	padding: 2px 2px 4px;
	scrollbar-width: none;
	-webkit-overflow-scrolling: touch;
}
.pa-category-bar::-webkit-scrollbar { display: none; }
.pa-category-bar .pa-pill {
	flex-shrink: 0;
	min-height: 34px;
	padding: 0 13px;
	background: var(--glass-card-bg, rgba(255, 255, 255, 0.78));
	border-color: var(--glass-card-border, rgba(255, 255, 255, 0.65));
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 4px 12px rgba(88, 96, 156, 0.08);
	backdrop-filter: blur(14px) saturate(150%);
	-webkit-backdrop-filter: blur(14px) saturate(150%);
}
.pa-category-bar .pa-pill.is-active {
	background: linear-gradient(135deg, #6689F5, #8EA8FF);
	border-color: rgba(255, 255, 255, 0.46);
	color: #fff;
	box-shadow: 0 6px 18px rgba(102, 137, 245, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.42);
}
.pa-category-bar .pa-pill :deep(.pastel-icon) { flex-shrink: 0; }
.pa-category-bar .pa-pill.is-cat-0 :deep(.pastel-icon) { color: #6689F5; }
.pa-category-bar .pa-pill.is-cat-1 :deep(.pastel-icon) { color: #6689F5; }
.pa-category-bar .pa-pill.is-cat-2 :deep(.pastel-icon) { color: #F28BB8; }
.pa-category-bar .pa-pill.is-cat-3 :deep(.pastel-icon) { color: #FFAD4D; }
.pa-category-bar .pa-pill.is-cat-4 :deep(.pastel-icon) { color: #5BC49B; }
.pa-category-bar .pa-pill.is-active :deep(.pastel-icon) { color: #fff; }
.pa-toolbar-actions {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-shrink: 0;
}
.pa-sort-wrap { position: relative; }
.pa-tool-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	height: 34px;
	padding: 0 11px;
	border-radius: 999px;
	border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-card-bg, rgba(255, 255, 255, 0.78));
	color: var(--pastel-text-2, #747A98);
	font-size: 12px;
	font-weight: 700;
	cursor: pointer;
	white-space: nowrap;
	backdrop-filter: blur(14px) saturate(150%);
	-webkit-backdrop-filter: blur(14px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 4px 12px rgba(88, 96, 156, 0.08);
	transition: all 160ms ease;
}
.pa-tool-btn:hover { color: var(--pastel-primary, #6689F5); border-color: rgba(102, 137, 245, 0.42); }
.pa-sort-menu {
	position: absolute;
	top: calc(100% + 8px);
	right: 0;
	z-index: 50;
	min-width: 136px;
	padding: 5px;
	border-radius: 16px;
	border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-today-bg, rgba(255, 255, 255, 0.82));
	backdrop-filter: blur(22px) saturate(160%);
	-webkit-backdrop-filter: blur(22px) saturate(160%);
	box-shadow: 0 14px 34px rgba(72, 84, 150, 0.20);
}
.sa-dark .pa-sort-menu { background: rgba(24, 28, 50, 0.88); }
.pa-sort-menu button {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	width: 100%;
	padding: 8px 10px;
	border: 0;
	border-radius: 10px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	font-size: 12.5px;
	font-weight: 600;
	cursor: pointer;
	text-align: left;
}
.pa-sort-menu button:hover { background: rgba(102, 137, 245, 0.10); color: var(--pastel-text, #252840); }
.pa-sort-menu button.active { background: rgba(102, 137, 245, 0.14); color: var(--pastel-primary, #6689F5); }
.pa-view-toggle {
	display: inline-flex;
	align-items: center;
	gap: 2px;
	height: 34px;
	padding: 3px;
	box-sizing: border-box;
	border-radius: 999px;
	border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
	background: var(--glass-card-bg, rgba(255, 255, 255, 0.78));
	backdrop-filter: blur(14px) saturate(150%);
	-webkit-backdrop-filter: blur(14px) saturate(150%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 4px 12px rgba(88, 96, 156, 0.08);
}
.pa-view-toggle button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 28px;
	height: 26px;
	padding: 0;
	border: 0;
	border-radius: 999px;
	background: transparent;
	color: var(--pastel-text-3, #A0A4B8);
	cursor: pointer;
	transition: all 160ms ease;
}
.pa-view-toggle button:hover { color: var(--pastel-primary, #6689F5); }
.pa-view-toggle button.active {
	background: linear-gradient(135deg, #6689F5, #8EA8FF);
	color: #fff;
	box-shadow: 0 3px 8px rgba(102, 137, 245, 0.30);
}

/* ---- Section ---- */
.pa-section { display: flex; flex-direction: column; gap: 13px; min-width: 0; scroll-margin-top: 12px; }
.pa-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pa-section-title { display: flex; align-items: center; gap: 9px; min-width: 0; flex-wrap: wrap; }
.pa-section-bar {
	width: 4px;
	height: 19px;
	border-radius: 999px;
	background: linear-gradient(180deg, #6689F5, #A78BFA);
	flex-shrink: 0;
}
.pa-section-bar.is-pink { background: linear-gradient(180deg, #F28BB8, #A78BFA); }
.pa-section-bar.is-purple { background: linear-gradient(180deg, #A78BFA, #6689F5); }
.pa-section-title h2 { margin: 0; font-size: 17.5px; font-weight: 800; color: var(--pastel-text, #252840); letter-spacing: -0.01em; text-shadow: 0 1px 10px rgba(255, 255, 255, 0.25); }
.sa-dark .pa-section-title h2 { text-shadow: 0 1px 12px rgba(0, 0, 0, 0.35); }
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
	grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
	gap: 12px;
	min-width: 0;
}
.pa-continue-grid > * { min-width: 0; }

/* 移动端窄屏「继续阅读」：保持原卡片尺寸，改为单行横向跟手滑动 */
@media (max-width: 767px) and (max-height: 1000px) {
	.pa-continue-grid {
		display: flex;
		flex-wrap: nowrap;
		grid-template-columns: none;
		gap: 9px;
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		-webkit-overflow-scrolling: touch;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scroll-padding-inline: 0;
		scrollbar-width: none;
		-ms-overflow-style: none;
		touch-action: pan-x pan-y;
		padding: 4px 0 10px;
		margin: -4px 0 -10px;
		box-sizing: border-box;
	}
	.pa-continue-grid::-webkit-scrollbar { display: none; width: 0; height: 0; }
	.pa-continue-grid > * {
		flex: 0 0 100%;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		scroll-snap-align: start;
	}
}

.pa-manga-grid {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 15px 14px;
	min-width: 0;
}
.pa-manga-grid > * { min-width: 0; }

/* 列表视图：紧凑横向玻璃卡片 */
.pa-manga-grid.is-list {
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 12px;
}
.pa-manga-grid.is-list :deep(.pa-manga-card) {
	flex-direction: row;
	align-items: center;
	gap: 10px;
	padding: 7px;
}
.pa-manga-grid.is-list :deep(.pa-manga-cover) {
	width: 78px;
	flex-shrink: 0;
	aspect-ratio: 2 / 3;
	border-radius: 10px;
}
.pa-manga-grid.is-list :deep(.pa-manga-info) {
	flex: 1;
	padding: 2px 2px 2px 0;
}
.pa-manga-grid.is-list :deep(.pa-manga-name) {
	white-space: normal;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
}

.pa-skeleton-grid { min-width: 0; }
.pa-skeleton-grid :deep(.pastel-skeleton-wrap) {
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 15px 14px;
}

/* 响应式列数：360~430 手机 2 列 / 600 3 列 / 768 4 列 / 1280 5 列 / 1440 6 列 / 1800 7 列 */
@media (min-width: 600px) {
	.pa-manga-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (min-width: 768px) {
	.pa-manga-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
	.pa-manga-grid.is-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 14px; }
}
@media (max-width: 1099px) {
	.pa-hero-row { grid-template-columns: minmax(0, 1fr); }
	.pa-hero { --hero-cover-w: 128px; height: 260px; }
	.pa-today-card { min-height: 0; }
	.pa-today-list { flex-direction: row; gap: 8px; }
	.pa-today-item { flex: 1; min-width: 0; }
	.pa-today-item:hover { transform: none; }
}
/* 平板/iPad 竖屏统一单栏 Hero + 下方横向今日推荐，避免窄卡片挤压标题 */
@media (min-width: 768px) and (max-width: 1099px) {
	.pa-today-card { height: auto; }
	.pa-today-item { padding: 7px 8px; }
}
/* 10.9 寸 iPad 竖屏：主区较窄时用 3 列避免卡片过瘦 */
@media (min-width: 768px) and (max-width: 899px) {
	.pa-manga-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.pa-manga-grid.is-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1100px) {
	.pa-hero-row { grid-template-columns: minmax(0, 1fr) 268px; gap: 18px; }
	.pa-hero { --hero-cover-w: 150px; height: 310px; }
	.pa-today-card { height: 310px; }
	.pa-today-item { flex: 1 1 0; min-height: 0; }
}
@media (min-width: 1280px) {
	.pa-manga-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(5, minmax(0, 1fr)); }
	.pa-hero { --hero-cover-w: clamp(182px, 12.8vw, 206px); height: clamp(340px, 24vw, 390px); }
	.pa-today-card { height: clamp(340px, 24vw, 390px); }
}
@media (min-width: 1440px) {
	.pa-manga-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px 14px; }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px 14px; }
}
@media (min-width: 1800px) {
	.pa-manga-grid { grid-template-columns: repeat(7, minmax(0, 1fr)); }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(7, minmax(0, 1fr)); }
}

@media (max-width: 767px) {
	.sa-home { gap: 16px; }
	.pa-hero { --hero-cover-w: 78px; height: clamp(215px, 56vw, 240px); border-radius: 18px; }
	.pa-hero-content {
		left: 14px;
		right: calc(var(--hero-cover-w) + 24px);
		top: 10px;
		bottom: 32px;
		transform: none;
		width: auto;
		max-height: none;
		justify-content: center;
		gap: 5px;
		overflow: hidden;
	}
	.pa-hero-eyebrow { padding: 2px 7px; font-size: 9px; gap: 4px; max-width: 100%; }
	.pa-hero-content h1 { font-size: clamp(17px, 5vw, 22px); line-height: 1.18; }
	.pa-hero-chips { gap: 4px; flex-wrap: nowrap; max-width: 100%; overflow: hidden; }
	.pa-hero-chip { padding: 2px 6px; font-size: 9px; gap: 3px; flex: 0 1 auto; }
	.pa-hero-chip span { min-width: 0; }
	.pa-hero-actions { gap: 6px; margin-top: 2px; }
	.pa-hero-cta { min-height: 30px; padding: 0 10px; font-size: 10.5px; gap: 4px; }
	.pa-hero-cta--shuffle { display: none; }
	.pa-hero-arrow { display: none; }
	.pa-hero-cover-card { right: 12px; border-radius: 12px; }
	.pa-hero-cover-frame { border-radius: 12px; box-shadow: 0 10px 24px rgba(26, 36, 100, 0.32); }
	.pa-hero-dots { left: 12px; bottom: 8px; padding: 4px 7px; gap: 4px; }
	.pa-hero-dots button { width: 5px; height: 5px; }
	.pa-hero-dots button.active { width: 16px; }
	.pa-hero-skeleton-title { left: 14px; width: 46%; height: 22px; }
	.pa-hero-skeleton-sub { left: 14px; width: 36%; height: 12px; }
	.pa-hero-skeleton-cover { right: 12px; border-radius: 12px; }
	.pa-hero-state { padding: 14px; }
	.pa-hero-state--error strong { font-size: 13px; }
	.pa-hero-state--error span { font-size: 10px; }
	.pa-today-card { padding: 11px; border-radius: 20px; gap: 7px; }
	.pa-today-list { flex-direction: column; gap: 5px; }
	.pa-today-item { padding: 4px 4px; }
	.pa-today-thumb { width: 30px; height: 40px; }
	.pa-today-info strong { font-size: 12px; }
	.pa-today-info small { font-size: 10px; }
	.pa-toolbar { gap: 8px; }
	.pa-toolbar-actions { gap: 6px; }
	.pa-tool-btn { padding: 0 9px; font-size: 11px; }
	.pa-view-toggle { display: none; }
	.pa-section { gap: 10px; }
	.pa-section-title h2 { font-size: 15.5px; }
	.pa-section-sub { display: none; }
	.pa-more-link { font-size: 11.5px; }
	.pa-manga-grid { gap: 14px 12px; }
	.pa-skeleton-grid :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px; }
	.pa-continue-grid { grid-template-columns: 1fr; gap: 9px; }
	.pa-manga-grid.is-list { grid-template-columns: 1fr; }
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
}

@media (max-width: 767px) and (max-width: 360px) {
	.pa-hero-content h1 { font-size: 17px; }
}

@media (max-height: 500px) and (orientation: landscape) {
	.pa-hero { --hero-cover-w: 100px; height: 196px; }
	.pa-hero-content { left: 16px; right: 104px; top: 10px; bottom: 28px; width: auto; transform: none; justify-content: center; gap: 4px; }
	.pa-hero-content h1 { font-size: 19px; }
	.pa-hero-arrow { display: none; }
}
@media (prefers-reduced-motion: reduce) {
	.pa-hero-cover-card { animation: none; }
	.pa-hero-slide,
	.pa-hero-bg,
	.pa-hero-glass,
	.pa-hero-content > *,
	.pa-hero-cover-frame,
	.pa-hero-arrow,
	.pa-hero-dots button {
		animation-duration: 1ms !important;
		animation-delay: 0ms !important;
		transition-duration: 1ms !important;
	}
}
</style>
