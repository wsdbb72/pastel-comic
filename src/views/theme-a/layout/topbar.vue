<template>
	<header class="sa-topbar">
		<div ref="searchWrapRef" class="sa-search-wrap">
			<form class="sa-search" role="search" @submit.prevent="onSearchSubmit">
				<span class="sa-search-icon"><PastelIcon name="search" :size="16" /></span>
				<input
					ref="searchInputRef"
					v-model="keyword"
					placeholder="搜索漫画、作者、标签…"
					aria-label="全局搜索"
					autocomplete="off"
					:aria-expanded="showSearchPopover"
					@focus="openSearchPopover"
					@keydown.down.prevent="moveSuggest(1)"
					@keydown.up.prevent="moveSuggest(-1)"
					@keydown.esc="closeSearchPopover(true)"
				/>
				<button v-if="keyword" type="button" class="sa-search-clear" aria-label="清空搜索" @click="clearSearchKeyword">
					<PastelIcon name="x" :size="13" />
				</button>
				<span class="sa-search-kbd">{{ shortcutLabel }}</span>
			</form>

			<!-- 即时液态玻璃搜索建议面板（Command Search Popover） -->
			<div v-if="showSearchPopover" class="sa-search-popover" role="listbox" aria-label="搜索建议">
				<template v-if="!keyword.trim()">
					<div v-if="searchHistory.length" class="sa-sp-section">
						<div class="sa-sp-head">
							<span>最近搜索</span>
							<button type="button" class="sa-sp-link" @click="clearSearchHistory">清空</button>
						</div>
						<div class="sa-sp-chips">
							<button v-for="word in searchHistory" :key="word" type="button" class="sa-sp-chip" @click="applyHistoryWord(word)">
								<PastelIcon name="clock" :size="12" />
								<span>{{ word }}</span>
							</button>
						</div>
					</div>
					<div class="sa-sp-section">
						<div class="sa-sp-head"><span>快捷导航</span></div>
						<div class="sa-sp-chips">
							<button type="button" class="sa-sp-chip" @click="quickJump('/ranking')"><PastelIcon name="flame" :size="12" /><span>热门排行榜</span></button>
							<button type="button" class="sa-sp-chip" @click="quickJump('/tags')"><PastelIcon name="tags" :size="12" /><span>标签筛选</span></button>
							<button type="button" class="sa-sp-chip" @click="quickJump('/history')"><PastelIcon name="history" :size="12" /><span>最近阅读</span></button>
							<button type="button" class="sa-sp-chip" @click="goRandomManga"><PastelIcon name="dice" :size="12" /><span>随机一册</span></button>
						</div>
					</div>
				</template>

				<template v-else>
					<div v-if="suggestTags.length" class="sa-sp-section">
						<div class="sa-sp-head"><span>匹配标签</span></div>
						<div class="sa-sp-chips">
							<button v-for="tag in suggestTags" :key="tag.tagId" type="button" class="sa-sp-chip" @click="pickSuggestTag(tag)">
								<PastelIcon name="tags" :size="12" />
								<span>{{ tag.tagName }}</span>
								<small v-if="tag.mangaCount !== undefined">{{ tag.mangaCount }}</small>
							</button>
						</div>
					</div>

					<div class="sa-sp-section">
						<div class="sa-sp-head">
							<span>漫画与作者</span>
							<span v-if="suggestLoading" class="sa-sp-muted">搜索中…</span>
						</div>
						<div v-if="suggestMangas.length" class="sa-sp-list">
							<button
								v-for="(item, idx) in suggestMangas"
								:key="item.mangaId"
								type="button"
								class="sa-sp-item"
								:class="{ 'is-active': idx === activeSuggestIndex }"
								@mouseenter="activeSuggestIndex = idx"
								@click="openSuggestManga(item)"
							>
								<span class="sa-sp-cover">
									<MediaCover
										:file="item.mangaCover || ''"
										cover-kind="manga"
										:cover-id="Number(item.mangaId) || 0"
										:cover-version="item.updateTime"
										:seed="Number(item.mangaId) || 0"
										variant="A"
										fit="cover"
									/>
								</span>
								<span class="sa-sp-info">
									<strong>{{ displayMangaName(item) }}</strong>
									<small>{{ item.author ? `${item.author} · ` : '' }}{{ Number(item.chapterCount || 0) }} 章</small>
								</span>
								<PastelIcon name="chevron-right" :size="14" />
							</button>
						</div>
						<div v-else-if="!suggestLoading" class="sa-sp-empty">未找到直接匹配漫画，按回车搜索章节与全文</div>
					</div>

					<button type="button" class="sa-sp-footer" @click="doSearch">
						<PastelIcon name="search" :size="13" />
						<span>查看「{{ keyword.trim() }}」的全部搜索结果</span>
						<kbd>↵</kbd>
					</button>
				</template>
			</div>
		</div>

		<div class="sa-top-actions">
			<MangaListLayoutToggle v-if="route.name === 't-manga-list'" class="sa-btn-ghost sa-top-action" />

			<button
				type="button"
				class="sa-btn-ghost sa-random-btn sa-top-action"
				:disabled="randomPicking"
				title="随机漫游一册漫画"
				aria-label="随机漫游一册漫画"
				@click="goRandomManga"
			>
				<PastelIcon name="dice" :size="16" />
				<span class="sa-action-label">随机一册</span>
			</button>

			<div v-if="showSortEntry" class="sa-sort-wrap" ref="sortWrapRef">
				<button type="button" class="sa-btn-ghost sa-sort-btn sa-top-action" :title="`排序：${currentSortLabel}`" @click="toggleSortDropdown">
					<PastelIcon name="sliders" :size="15" />
					<span class="sa-action-label">{{ currentSortLabel }}</span>
					<PastelIcon name="chevron-down" :size="13" />
				</button>
				<div v-if="showSortDropdown" class="sa-sort-dropdown">
					<div class="sa-sort-title">排序方式</div>
					<div
						v-for="item in currentSortOptions"
						:key="item.value"
						:class="['sa-sort-item', { active: item.value === currentSortValue }]"
						@click="selectSort(item.value)"
					>
						<span>{{ item.label }}</span>
						<PastelIcon v-if="item.value === currentSortValue" name="check" :size="14" />
					</div>
				</div>
			</div>

			<button
				type="button"
				class="sa-btn-ghost sa-theme-quick sa-top-action"
				:title="isDarkMode ? '切换到浅色模式' : '切换到深色模式'"
				:aria-label="isDarkMode ? '切换到浅色模式' : '切换到深色模式'"
				@click="toggleDarkMode"
			>
				<PastelIcon :name="isDarkMode ? 'sun' : 'moon'" :size="17" />
			</button>

			<button type="button" class="sa-btn-ghost sa-lang-btn sa-top-action" :title="`切换语言（当前：${currentLanguage}）`" @click="toggleLanguage">
				<PastelIcon name="languages" :size="16" />
				<span class="sa-action-label">{{ currentLanguage }}</span>
			</button>

			<button v-if="isAdmin" class="sa-btn-primary sa-create-media" type="button" @click="router.push({ path: '/media', query: { add: '1' } })">
				<PastelIcon name="plus" :size="15" />
				<span class="sa-action-label">新建媒体库</span>
			</button>

			<div class="sa-top-user" ref="userWrapRef">
				<button type="button" class="sa-top-user-trigger" title="用户操作" @click="showUserMenu = !showUserMenu">
					<span class="sa-top-avatar">{{ userInfo.userName?.charAt(0) || 'U' }}</span>
					<span class="sa-top-username">{{ userInfo.userName || '未登录' }}</span>
					<PastelIcon name="chevron-down" :size="13" />
				</button>
				<div v-if="showUserMenu" class="sa-user-menu">
					<button type="button" class="sa-user-menu-item" @click="goSettings">
						<PastelIcon name="settings" :size="15" /><span>用户设置</span>
					</button>
					<button v-if="isAdmin" type="button" class="sa-user-menu-item" @click="goManage">
						<PastelIcon name="shield" :size="15" /><span>管理中心</span>
					</button>
					<button type="button" class="sa-user-menu-item sa-user-menu-logout" @click="logout">
						<PastelIcon name="logout" :size="15" /><span>登出</span>
					</button>
				</div>
			</div>
		</div>
	</header>
</template>

<script lang="ts" setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { userConfig, userInfo, mangaSortOrder, chapterSortOrder } from '@/store'
import languages from '@/store/language'
import { useSessionStore } from '@/store/session'
import { preferencesStore } from '@/store/preferences'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { useThemeSearchNavigation } from '@/views/composables/use-theme-search-page'
import { collectionTabKey } from '@/views/composables/use-collection-tab'
import MangaListLayoutToggle from '@/views/components/manga-list-layout-toggle.vue'
import MediaCover from '@/views/components/media-cover.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import searchApi from '@/api/search'
import tagApi, { type TagListItem } from '@/api/tag'
import mangaApi from '@/api/manga'
import mediaStatsApi from '@/api/media-stats'
import { displayMangaName } from '@/utils/display'
import { themeListKeys, useThemeListStateStore } from '@/views/stores/list-state'

const router = useRouter()
const route = useRoute()
const listState = useThemeListStateStore()
const { locale } = useI18n()
const keyword = ref('')
const navigateSearch = useThemeSearchNavigation()
const searchWrapRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement>()
const showSearchPopover = ref(false)
const suggestLoading = ref(false)
const suggestMangas = ref<any[]>([])
const suggestTags = ref<TagListItem[]>([])
const allTagsCache = ref<TagListItem[]>([])
const activeSuggestIndex = ref(-1)
const searchHistory = ref<string[]>([])
const randomPicking = ref(false)
const SEARCH_HISTORY_KEY = 'smanga.mobile.search.history'
let suggestTimer: number | undefined
let suggestSeq = 0
const showSortDropdown = ref(false)
const sortWrapRef = ref<HTMLElement | null>(null)
const showUserMenu = ref(false)
const userWrapRef = ref<HTMLElement | null>(null)

const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const { isDarkMode, toggleDarkMode } = useColorTheme()

const shortcutLabel = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '')
	? '⌘K'
	: 'Ctrl+K'

const currentLanguage = computed(() => {
	return languages.find((language) => language.value === userConfig.language)?.label || languages[0].label
})

const listRoutes = new Set([
	't-collect', 't-history', 't-bookmark', 't-chapter-list', 't-manga-info', 't-manga-list',
])
const showSortEntry = computed(() => listRoutes.has(String(route.name || '')))

function readSearchHistory() {
	try {
		const raw = JSON.parse(window.localStorage.getItem(SEARCH_HISTORY_KEY) || '[]')
		searchHistory.value = Array.isArray(raw) ? raw.filter((v: unknown) => typeof v === 'string').slice(0, 8) : []
	} catch {
		searchHistory.value = []
	}
}

function saveSearchHistory(word: string) {
	const q = word.trim()
	if (!q) return
	searchHistory.value = [q, ...searchHistory.value.filter(item => item !== q)].slice(0, 8)
	try { window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory.value)) } catch { /* ignore */ }
}

function clearSearchHistory() {
	searchHistory.value = []
	try { window.localStorage.removeItem(SEARCH_HISTORY_KEY) } catch { /* ignore */ }
}

function openSearchPopover() {
	readSearchHistory()
	showSearchPopover.value = true
	if (keyword.value.trim()) void runSuggest(keyword.value)
}

function closeSearchPopover(blur = false) {
	showSearchPopover.value = false
	activeSuggestIndex.value = -1
	if (blur) searchInputRef.value?.blur()
}

function clearSearchKeyword() {
	keyword.value = ''
	suggestMangas.value = []
	suggestTags.value = []
	activeSuggestIndex.value = -1
	searchInputRef.value?.focus()
}

function applyHistoryWord(word: string) {
	keyword.value = word
	void doSearch()
}

function quickJump(path: string) {
	closeSearchPopover()
	void router.push(path)
}

function pickSuggestTag(tag: TagListItem) {
	closeSearchPopover()
	listState.setTagFilter([tag.tagId], listState.tagFilter.orderBy)
	void router.push('/tags')
}

function openSuggestManga(item: any) {
	const id = Number(item?.mangaId)
	if (!id) return
	saveSearchHistory(keyword.value || displayMangaName(item))
	closeSearchPopover()
	void router.push(`/manga/${id}`)
}

function moveSuggest(delta: number) {
	if (!showSearchPopover.value) openSearchPopover()
	const len = suggestMangas.value.length
	if (!len) return
	if (activeSuggestIndex.value < 0) {
		activeSuggestIndex.value = delta > 0 ? 0 : len - 1
	} else {
		activeSuggestIndex.value = (activeSuggestIndex.value + delta + len) % len
	}
}

function onSearchSubmit() {
	if (showSearchPopover.value && activeSuggestIndex.value >= 0 && suggestMangas.value[activeSuggestIndex.value]) {
		openSuggestManga(suggestMangas.value[activeSuggestIndex.value])
		return
	}
	doSearch()
}

function doSearch() {
	const q = keyword.value.trim()
	if (!q) return
	saveSearchHistory(q)
	closeSearchPopover()
	void navigateSearch(q)
}

async function runSuggest(raw: string) {
	const q = raw.trim()
	const seq = ++suggestSeq
	activeSuggestIndex.value = -1
	if (!q) {
		suggestMangas.value = []
		suggestTags.value = []
		suggestLoading.value = false
		return
	}
	suggestLoading.value = true
	if (!allTagsCache.value.length) {
		tagApi.get_nopage().then((list) => {
			if (Array.isArray(list)) allTagsCache.value = list
		}).catch(() => undefined)
	}
	suggestTags.value = allTagsCache.value
		.filter(t => String(t.tagName || '').toLowerCase().includes(q.toLowerCase()))
		.slice(0, 6)
	try {
		const res = await searchApi.get(q, 'manga', 1, 6)
		if (seq !== suggestSeq) return
		const list = res?.list || res?.data?.list || []
		suggestMangas.value = Array.isArray(list) ? list.slice(0, 6) : []
	} catch {
		if (seq === suggestSeq) suggestMangas.value = []
	} finally {
		if (seq === suggestSeq) suggestLoading.value = false
	}
}

watch(keyword, (val) => {
	if (!showSearchPopover.value) return
	if (suggestTimer) window.clearTimeout(suggestTimer)
	if (!val.trim()) {
		suggestMangas.value = []
		suggestTags.value = []
		suggestLoading.value = false
		return
	}
	suggestTimer = window.setTimeout(() => { void runSuggest(val) }, 180)
})

watch(() => route.fullPath, () => {
	closeSearchPopover()
})

async function goRandomManga() {
	if (randomPicking.value) return
	randomPicking.value = true
	closeSearchPopover()
	try {
		const pool: number[] = []
		try {
			const libs = await mediaStatsApi.getMediaWithCounts()
			const validLibs = (Array.isArray(libs) ? libs : []).filter((m: any) => Number(m?.mangaCount) > 0)
			if (validLibs.length) {
				const pickedLib = validLibs[Math.floor(Math.random() * validLibs.length)]
				const count = Math.max(1, Number(pickedLib.mangaCount) || 1)
				const pageSize = 20
				const maxPage = Math.max(1, Math.ceil(count / pageSize))
				const randPage = Math.floor(Math.random() * maxPage) + 1
				const res = await mangaApi.get(Number(pickedLib.mediaId), randPage, pageSize, 'idDesc')
				const list = res?.list || res?.data?.list || []
				for (const item of list) {
					const id = Number(item?.mangaId)
					if (id > 0) pool.push(id)
				}
			}
		} catch { /* fallback below */ }
		if (!pool.length) {
			const latestRes: any = await mangaApi.get_latest(1, 24, 'chapterUpdateDesc')
			const latest = latestRes?.list || latestRes?.data?.list || (Array.isArray(latestRes) ? latestRes : [])
			for (const item of Array.isArray(latest) ? latest : []) {
				const id = Number(item?.mangaId)
				if (id > 0) pool.push(id)
			}
		}
		const currentId = Number(route.params.mangaId) || 0
		const candidates = pool.filter(id => id !== currentId)
		const finalPool = candidates.length ? candidates : pool
		if (finalPool.length) {
			const targetId = finalPool[Math.floor(Math.random() * finalPool.length)]
			await router.push(`/manga/${targetId}`)
		}
	} catch {
		/* ignore */
	} finally {
		randomPicking.value = false
	}
}

function toggleLanguage() {
	const currentIndex = languages.findIndex((language) => language.value === userConfig.language)
	const next = languages[(currentIndex + 1) % languages.length]
	userConfig.language = next.value
	locale.value = userConfig.language
	preferencesStore.setLanguage(userConfig.language)
}

function onKeydown(e: KeyboardEvent) {
	if (e.key.toLowerCase() !== 'k') return
	if (!(e.ctrlKey || e.metaKey)) return
	e.preventDefault()
	searchInputRef.value?.focus()
}

/* ---- 排序（列表页快捷入口） ---- */
const sortOrderLabels: Record<string, string> = {
	id: 'ID', idDesc: 'ID 倒序',
	number: '章节号', numberDesc: '章节号 倒序',
	name: '名称 A-Z', nameDesc: '名称 Z-A',
	createTime: '入库时间', createTimeDesc: '最近添加',
	updateTime: '更新时间', updateTimeDesc: '最近更新',
	chapterUpdate: '章节更新时间', chapterUpdateDesc: '章节更新时间 倒序',
}

const collectionTab = inject(collectionTabKey)
const sortType = computed<'manga' | 'chapter'>(() => {
	switch (route.name) {
		case 't-collect':
			return collectionTab?.value ?? 'manga'
		case 't-manga-info':
		case 't-chapter-list':
		case 't-bookmark':
			return 'chapter'
		default:
			return 'manga'
	}
})

const currentSortOptions = computed(() => {
	const list = sortType.value === 'chapter' ? chapterSortOrder : mangaSortOrder
	return list.map((v: string) => ({ value: v, label: sortOrderLabels[v] || v }))
})
const currentSortValue = computed(() =>
	sortType.value === 'chapter' ? userConfig.chapterOrder : userConfig.order
)
const currentSortLabel = computed(() => sortOrderLabels[currentSortValue.value] || currentSortValue.value)

function toggleSortDropdown() {
	showSortDropdown.value = !showSortDropdown.value
	showUserMenu.value = false
}

function selectSort(value: string) {
	if (sortType.value === 'chapter') userConfig.chapterOrder = value
	else userConfig.order = value
	showSortDropdown.value = false
}

function onGlobalClick(e: MouseEvent) {
	const target = e.target as HTMLElement | null
	if (!target) return
	if (!target.closest('.sa-sort-wrap')) showSortDropdown.value = false
	if (!target.closest('.sa-top-user')) showUserMenu.value = false
	if (!target.closest('.sa-search-wrap')) closeSearchPopover()
}

function onSortClickOutside(e: MouseEvent) {
	if (sortWrapRef.value && !sortWrapRef.value.contains(e.target as Node)) {
		showSortDropdown.value = false
	}
}

function goSettings() {
	showUserMenu.value = false
	router.push('/setting/user')
}
function goManage() {
	showUserMenu.value = false
	router.push('/manage')
}
function logout() {
	showUserMenu.value = false
	session.logout()
	router.push('/login')
}

onMounted(() => {
	window.addEventListener('keydown', onKeydown)
	window.addEventListener('click', onGlobalClick)
	document.addEventListener('click', onSortClickOutside)
})
onBeforeUnmount(() => {
	if (suggestTimer) window.clearTimeout(suggestTimer)
	window.removeEventListener('keydown', onKeydown)
	window.removeEventListener('click', onGlobalClick)
	document.removeEventListener('click', onSortClickOutside)
})
</script>

<style scoped>
.sa-topbar {
	position: relative;
	z-index: 100;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	height: 64px;
	box-sizing: border-box;
	padding: 0 28px;
	padding-right: max(28px, env(safe-area-inset-right, 0px));
	background: var(--glass-topbar-bg, rgba(255, 255, 255, 0.34));
	backdrop-filter: blur(18px) saturate(160%);
	-webkit-backdrop-filter: blur(18px) saturate(160%);
	border-bottom: 1px solid rgba(255, 255, 255, 0.42);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 8px 26px rgba(88, 96, 156, 0.06);
}

.sa-search-wrap {
	position: relative;
	flex: 1;
	max-width: 520px;
	min-width: 0;
}

.sa-search {
	width: 100%;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 9px;
	height: 40px;
	box-sizing: border-box;
	padding: 0 9px 0 14px;
	background: rgba(255, 255, 255, 0.58);
	border: 1px solid rgba(255, 255, 255, 0.72);
	border-radius: 999px;
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.82), 0 4px 14px rgba(88, 96, 156, 0.07);
	backdrop-filter: blur(14px) saturate(155%);
	-webkit-backdrop-filter: blur(14px) saturate(155%);
	transition: border-color var(--pastel-transition), background-color var(--pastel-transition), box-shadow var(--pastel-transition);
}

.sa-search-popover {
	position: absolute;
	top: calc(100% + 10px);
	left: 0;
	right: 0;
	z-index: 350;
	padding: 12px;
	border-radius: 20px;
	border: 1px solid rgba(255, 255, 255, 0.74);
	background: rgba(255, 255, 255, 0.86);
	backdrop-filter: blur(26px) saturate(175%);
	-webkit-backdrop-filter: blur(26px) saturate(175%);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 22px 52px rgba(64, 74, 144, 0.22);
	display: flex;
	flex-direction: column;
	gap: 12px;
	max-height: min(520px, 72vh);
	overflow-y: auto;
}
:global(.sa-dark) .sa-search-popover {
	background: rgba(28, 32, 58, 0.90);
	border-color: rgba(255, 255, 255, 0.14);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 24px 56px rgba(0, 0, 0, 0.48);
}
.sa-sp-section { display: flex; flex-direction: column; gap: 7px; }
.sa-sp-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0 4px;
	font-size: 11px;
	font-weight: 700;
	letter-spacing: 0.04em;
	color: var(--pastel-text-3, #A0A4B8);
}
.sa-sp-link {
	border: 0;
	padding: 0;
	background: transparent;
	font-size: 11px;
	font-weight: 600;
	color: var(--pastel-primary, #6689F5);
	cursor: pointer;
}
.sa-sp-muted { font-weight: 500; }
.sa-sp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sa-sp-chip {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	height: 28px;
	padding: 0 10px;
	border-radius: 999px;
	border: 1px solid rgba(116, 126, 180, 0.18);
	background: rgba(255, 255, 255, 0.72);
	color: var(--pastel-text-2, #747A98);
	font-size: 12px;
	font-weight: 600;
	cursor: pointer;
	transition: all 140ms ease;
}
.sa-sp-chip:hover {
	color: var(--pastel-primary, #6689F5);
	border-color: rgba(102, 137, 245, 0.45);
	background: #fff;
}
.sa-sp-chip small { font-size: 10.5px; opacity: 0.72; font-variant-numeric: tabular-nums; }
:global(.sa-dark) .sa-sp-chip {
	background: rgba(255, 255, 255, 0.07);
	border-color: rgba(255, 255, 255, 0.12);
	color: #C9CCE0;
}
:global(.sa-dark) .sa-sp-chip:hover {
	background: rgba(130, 154, 255, 0.18);
	border-color: rgba(130, 154, 255, 0.45);
	color: #fff;
}
.sa-sp-list { display: flex; flex-direction: column; gap: 4px; }
.sa-sp-item {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	padding: 6px 8px;
	border: 1px solid transparent;
	border-radius: 13px;
	background: transparent;
	color: var(--pastel-text, #252840);
	text-align: left;
	cursor: pointer;
	transition: background-color 140ms ease, border-color 140ms ease;
}
.sa-sp-item:hover,
.sa-sp-item.is-active {
	background: rgba(102, 137, 245, 0.10);
	border-color: rgba(102, 137, 245, 0.24);
}
:global(.sa-dark) .sa-sp-item { color: #F0F0FA; }
:global(.sa-dark) .sa-sp-item:hover,
:global(.sa-dark) .sa-sp-item.is-active {
	background: rgba(130, 154, 255, 0.14);
	border-color: rgba(130, 154, 255, 0.30);
}
.sa-sp-cover {
	width: 34px;
	height: 48px;
	border-radius: 8px;
	overflow: hidden;
	flex-shrink: 0;
	background: var(--pastel-bg-soft, #F0EFF8);
	box-shadow: 0 3px 8px rgba(60, 72, 140, 0.14);
}
.sa-sp-cover :deep(.t-cover) {
	width: 100%;
	height: 100%;
	border-radius: 8px;
	background-size: cover !important;
	background-position: top center !important;
}
.sa-sp-info {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 2px;
}
.sa-sp-info strong {
	font-size: 13px;
	font-weight: 700;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-sp-info small {
	font-size: 11px;
	color: var(--pastel-text-3, #A0A4B8);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-sp-empty {
	padding: 12px 6px;
	font-size: 12px;
	color: var(--pastel-text-3, #A0A4B8);
	text-align: center;
}
.sa-sp-footer {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 8px 10px;
	border: 1px solid rgba(102, 137, 245, 0.22);
	border-radius: 12px;
	background: rgba(102, 137, 245, 0.08);
	color: var(--pastel-primary, #6689F5);
	font-size: 12px;
	font-weight: 700;
	cursor: pointer;
	text-align: left;
}
.sa-sp-footer span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sa-sp-footer kbd {
	padding: 1px 6px;
	border-radius: 6px;
	font-size: 11px;
	background: rgba(255, 255, 255, 0.72);
	border: 1px solid rgba(102, 137, 245, 0.24);
}
:global(.sa-dark) .sa-sp-footer {
	background: rgba(130, 154, 255, 0.14);
	border-color: rgba(130, 154, 255, 0.28);
	color: #B7C6FF;
}
:global(.sa-dark) .sa-sp-footer kbd {
	background: rgba(255, 255, 255, 0.10);
	border-color: rgba(255, 255, 255, 0.16);
}
.sa-search:focus-within {
	background: rgba(255, 255, 255, 0.78);
	border-color: rgba(102, 137, 245, 0.58);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 0 0 4px rgba(102, 137, 245, 0.14), 0 8px 22px rgba(102, 137, 245, 0.14);
}
.sa-search-icon {
	display: inline-flex;
	color: var(--pastel-text-3, #A0A4B8);
	flex-shrink: 0;
}
.sa-search input {
	flex: 1;
	min-width: 0;
	border: none;
	outline: none;
	background: transparent;
	font-size: 13.5px;
	color: var(--pastel-text, #252840);
}
.sa-search input::placeholder { color: var(--pastel-text-3, #A0A4B8); }
.sa-search-clear {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	padding: 0;
	border: 0;
	border-radius: 50%;
	background: color-mix(in srgb, var(--pastel-text-3, #A0A4B8) 16%, transparent);
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
}
.sa-search-kbd {
	flex-shrink: 0;
	padding: 2px 6px;
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.01em;
	color: var(--pastel-text-2, #747A98);
	background: rgba(255, 255, 255, 0.76);
	border: 1px solid rgba(116, 126, 180, 0.20);
	border-bottom-width: 2px;
	border-radius: 6px;
	box-shadow: 0 1px 0 rgba(255, 255, 255, 0.55);
	white-space: nowrap;
}

.sa-top-actions {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 6px;
	flex-shrink: 0;
	min-width: 0;
}

.sa-btn-ghost {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 38px;
	padding: 0 11px;
	border: 1px solid transparent;
	border-radius: 12px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	font-size: 13px;
	font-weight: 600;
	cursor: pointer;
	white-space: nowrap;
	transition: background-color var(--pastel-transition), color var(--pastel-transition), transform var(--pastel-transition);
}
.sa-btn-ghost:hover {
	background: var(--glass-bg);
	color: var(--pastel-text, #252840);
	box-shadow: var(--glass-border), 0 6px 16px rgba(88, 96, 156, 0.10);
}
.sa-btn-ghost:active { transform: scale(0.96); }

.sa-top-action { flex-shrink: 0; }

.sa-theme-quick {
	width: 38px;
	padding: 0;
	border-radius: 12px;
}

.sa-btn-primary {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 38px;
	padding: 7px 14px;
	font-size: 13px;
	font-weight: 700;
	color: #fff;
	background: linear-gradient(135deg, var(--pastel-primary, #6689F5), color-mix(in srgb, var(--pastel-primary, #6689F5) 74%, var(--pastel-secondary, #A78BFA)));
	border: none;
	border-radius: 12px;
	cursor: pointer;
	box-shadow: 0 6px 16px color-mix(in srgb, var(--pastel-primary, #6689F5) 26%, transparent);
	transition: transform var(--pastel-transition), box-shadow var(--pastel-transition), filter var(--pastel-transition);
}
.sa-btn-primary:hover {
	transform: translateY(-1px);
	filter: brightness(1.03);
	box-shadow: 0 8px 20px color-mix(in srgb, var(--pastel-primary, #6689F5) 34%, transparent);
}

.sa-sort-wrap { position: relative; }

.sa-sort-dropdown,
.sa-user-menu {
	position: absolute;
	top: calc(100% + 8px);
	right: 0;
	min-width: 190px;
	padding: 6px;
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border: 1px solid var(--glass-border-color);
	border-radius: 18px;
	box-shadow: var(--glass-border), var(--glass-shadow-hover);
	z-index: 300;
	max-height: 380px;
	overflow-y: auto;
}
.sa-sort-title {
	padding: 6px 10px 4px;
	font-size: 10.5px;
	font-weight: 700;
	color: var(--pastel-text-3, #A0A4B8);
	letter-spacing: 0.06em;
}
.sa-sort-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 10px;
	padding: 8px 11px;
	border-radius: 10px;
	font-size: 12.5px;
	font-weight: 600;
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	white-space: nowrap;
	transition: background-color 140ms ease, color 140ms ease;
}
.sa-sort-item:hover { background: var(--pastel-bg-soft, #F0EFF8); color: var(--pastel-text, #252840); }
.sa-sort-item.active { background: var(--pastel-primary-soft, #E9EEFF); color: var(--pastel-primary, #6689F5); }

.sa-top-user { position: relative; flex-shrink: 0; }
.sa-top-user-trigger {
	display: inline-flex;
	align-items: center;
	gap: 7px;
	height: 38px;
	padding: 0 8px 0 4px;
	border: 1px solid transparent;
	border-radius: 999px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	font-size: 12.5px;
	font-weight: 600;
	cursor: pointer;
}
.sa-top-user-trigger:hover { background: var(--glass-bg); box-shadow: var(--glass-border); color: var(--pastel-text); }
.sa-top-avatar {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 30px;
	height: 30px;
	border-radius: 50%;
	background: linear-gradient(135deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
	color: #fff;
	font-size: 12px;
	font-weight: 700;
	flex-shrink: 0;
}
.sa-top-username { max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sa-user-menu { min-width: 168px; }
.sa-user-menu-item {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 9px 10px;
	border: 0;
	border-radius: 10px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	font-size: 12.5px;
	font-weight: 600;
	cursor: pointer;
	text-align: left;
}
.sa-user-menu-item:hover { background: var(--pastel-bg-soft, #F0EFF8); color: var(--pastel-text); }
.sa-user-menu-logout { color: var(--pastel-danger, #E56B8C); }

@media (max-width: 1280px) {
	.sa-topbar { padding-inline: 22px; gap: 10px; }
	.sa-action-label { display: none; }
	.sa-lang-btn { width: 38px; padding: 0; }
	.sa-top-username { display: none; }
}
@media (max-width: 980px) {
	.sa-create-media { display: none; }
	.sa-search-wrap { max-width: none; }
}
</style>
