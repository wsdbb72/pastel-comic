<template>
	<div class="style-a style-a-mobile" :class="{ 'sa-dark': isDarkMode }">
		<android-seat />
		<div class="pa-mobile-bg" aria-hidden="true"></div>
		<!-- 移动端紧凑顶部栏 -->
		<header
			class="sa-mobile-header"
			:class="{
				'sa-mobile-header--with-actions': route.meta.mobileHeaderActions,
				'sa-mobile-header--full-actions': route.meta.mobileHeaderActions === 'full',
			}"
		>
			<button
				v-if="route.meta.mobileHeaderActions !== 'full'"
				type="button"
				class="sa-menu-toggle"
				aria-label="打开导航"
				@click="toggleSidebar"
			>
				<PastelIcon name="menu" :size="20" />
			</button>
			<div v-if="!route.meta.mobileHeaderActions" class="sa-mobile-brand" @click="navigateTo('/')">
				<img src="@/assets/brand-logo.png" alt="宇宙漫画" class="sa-mobile-brand-logo" />
				<span class="sa-mobile-brand-text">
					<span class="sa-mobile-brand-name">宇宙漫画</span>
					<small class="sa-mobile-brand-sub">Pastel Comic</small>
				</span>
			</div>
			<div v-if="route.meta.mobileHeaderActions !== 'full' && route.name !== 't-home'" class="sa-mobile-page-title">
				<h1 v-if="route.meta.mobileHeaderActions" class="sa-mobile-page-title-text">{{ pageTitle }}</h1>
				<span v-else class="sa-mobile-page-sub">{{ pageTitle }}</span>
			</div>
			<div
				v-if="route.meta.mobileHeaderActions"
				ref="mobileHeaderActions"
				:class="{ 'sa-mobile-title': route.meta.mobileHeaderActions === 'full' }"
			/>
			<div v-else-if="!route.meta.mobileHeaderActions" class="sa-header-actions">
				<button type="button" class="sa-header-icon-btn sa-mobile-search-entry" aria-label="全屏搜索" title="搜索" @click="openSearchOverlay">
					<PastelIcon name="search" :size="18" />
				</button>
				<button
					type="button"
					class="sa-header-icon-btn"
					:title="isDarkMode ? '切换到亮色模式' : '切换到暗色模式'"
					:aria-label="isDarkMode ? '切换到亮色模式' : '切换到暗色模式'"
					@click="toggleDarkMode"
				>
					<PastelIcon :name="isDarkMode ? 'sun' : 'moon'" :size="18" />
				</button>
				<div class="sa-header-user">
					<button type="button" class="sa-header-user-trigger" aria-label="用户菜单" @click="toggleMobileUserDropdown">
						<span class="sa-avatar sa-avatar-sm">
							<img v-if="mobileAvatarBlobUrl" :src="mobileAvatarBlobUrl" class="sa-avatar-img" />
							<span v-else class="sa-avatar-text">{{ userInfo.userName?.charAt(0) || 'U' }}</span>
						</span>
					</button>
					<div v-if="showMobileUserDropdown" class="sa-header-user-dropdown">
						<button type="button" class="sa-user-dropdown-item" @click="goMobileSettings">
							<PastelIcon name="settings" :size="15" /><span>设置</span>
						</button>
						<button type="button" class="sa-user-dropdown-item" @click="openMineSheet(true)">
							<PastelIcon name="user" :size="15" /><span>我的中心</span>
						</button>
						<button type="button" class="sa-user-dropdown-item sa-user-dropdown-logout" @click="mobileLogout">
							<PastelIcon name="logout" :size="15" /><span>登出</span>
						</button>
					</div>
				</div>
			</div>
		</header>

		<!-- 侧边栏（抽屉式） -->
		<div v-if="showSidebar" class="sa-mobile-sidebar-backdrop pastel-backable" @click="showSidebar = false">
			<aside class="sa-mobile-sidebar" @click.stop>
				<android-seat />
				<div class="sa-sidebar-header">
					<div class="sa-logo" @click="navigateTo('/')">
						<img src="@/assets/brand-logo.png" alt="宇宙漫画" class="sa-logo-img" />
						<div class="sa-logo-text">宇宙漫画<small>Pastel Comic</small></div>
					</div>
					<button type="button" class="sa-close-sidebar" aria-label="关闭导航" @click="showSidebar = false">
						<PastelIcon name="x" :size="20" />
					</button>
				</div>

				<mobile-drawer-content
					:user-name="userInfo.userName"
					:avatar-url="mobileAvatarBlobUrl"
					:dark-mode="isDarkMode"
					@settings="goMobileSettings"
					@toggle-dark="toggleDarkMode"
					@logout="mobileLogout"
				>
					<template v-if="manageMode && isAdmin">
						<div class="sa-sec-title">
							<span>管理菜单</span>
							<button
								v-if="isAdmin"
								:class="['sa-manage-toggle', { active: manageMode }]"
								type="button"
								:title="manageMode ? '退出管理模式' : '管理模式'"
								@click="manageMode = !manageMode"
							>
								<PastelIcon name="shield" :size="15" />
							</button>
						</div>
						<nav class="sa-nav">
							<button v-for="item in adminMenu" :key="item.path" type="button" class="sa-nav-item" @click="navigateTo(item.path)">
								<span class="sa-nav-icon"><PastelIcon :name="iconForPath(item.path)" :size="17" /></span>
								<span class="sa-nav-label">{{ item.label }}</span>
							</button>
						</nav>
					</template>

					<template v-else>
						<div class="sa-sec-title">
							<span>主要导航</span>
							<button
								v-if="isAdmin"
								:class="['sa-manage-toggle', { active: manageMode }]"
								type="button"
								:title="manageMode ? '退出管理模式' : '管理模式'"
								@click="manageMode = !manageMode"
							>
								<PastelIcon name="shield" :size="15" />
							</button>
						</div>
						<nav class="sa-nav">
							<button v-for="item in drawerMainMenu" :key="item.path" type="button" class="sa-nav-item" @click="navigateTo(item.path)">
								<span class="sa-nav-icon"><PastelIcon :name="item.icon" :size="17" /></span>
								<span class="sa-nav-label">{{ item.label }}</span>
							</button>
						</nav>

						<div class="sa-sec-title">内容管理</div>
						<nav class="sa-nav">
							<button v-for="item in drawerContentMenu" :key="item.path" type="button" class="sa-nav-item" @click="navigateTo(item.path)">
								<span class="sa-nav-icon"><PastelIcon :name="item.icon" :size="17" /></span>
								<span class="sa-nav-label">{{ item.label }}</span>
							</button>
						</nav>

						<div class="sa-sec-title">系统</div>
						<nav class="sa-nav">
							<button type="button" class="sa-nav-item" @click="navigateTo('/setting/user')">
								<span class="sa-nav-icon"><PastelIcon name="settings" :size="17" /></span>
								<span class="sa-nav-label">设置</span>
							</button>
							<button type="button" class="sa-nav-item" @click="navigateTo('/wiki')">
								<span class="sa-nav-icon"><PastelIcon name="book-open" :size="17" /></span>
								<span class="sa-nav-label">帮助文档</span>
							</button>
							<OnlineDocsLink class="sa-nav-item" icon-class="sa-nav-icon" @click="showSidebar = false" />
						</nav>
					</template>

					<template v-if="userConfig.showSidebarMediaList !== false">
						<div class="sa-sec-title">
							<span>动态媒体库</span>
							<span class="sa-media-count">{{ sidebarMediaList.length }}</span>
						</div>
						<nav class="sa-nav">
							<button v-for="m in sidebarMediaList" :key="m.mediaId" type="button" class="sa-nav-item"
								@click="navigateToMedia(m.mediaId)">
								<span class="sa-nav-icon"><PastelIcon name="folder" :size="17" /></span>
								<span class="sa-nav-label">{{ m.mediaName || m.mediaId }}</span>
								<span class="sa-nav-count">{{ m.mangaCount || 0 }}</span>
							</button>
							<div v-if="sidebarMediaLoading && sidebarMediaList.length === 0" class="sa-nav-empty">加载中…</div>
							<div v-else-if="sidebarMediaList.length === 0" class="sa-nav-empty">暂无媒体库</div>
						</nav>
					</template>
				</mobile-drawer-content>
			</aside>
		</div>

		<!-- 主内容区 -->
		<main ref="mobileMainRef" class="sa-mobile-main">
			<router-view :key="mobileRefreshKey" />
		</main>

		<!-- 底部固定 5-Tab 导航 -->
		<nav class="sa-mobile-nav-bar" aria-label="主导航">
			<button
				v-for="item in bottomNav"
				:key="item.key"
				type="button"
				class="sa-nav-item"
				:class="{ active: isTabActive(item) }"
				:aria-current="isTabActive(item) ? 'page' : undefined"
				@click="handleTab(item.key)"
			>
				<span class="sa-nav-icon"><PastelIcon :name="item.icon" :size="20" /></span>
				<span class="sa-nav-label">{{ item.label }}</span>
			</button>
		</nav>

		<!-- 全屏搜索 -->
		<transition name="sa-overlay-fade">
			<section v-if="showSearch" class="sa-search-overlay pastel-backable" role="dialog" aria-modal="true" aria-label="全屏搜索">
				<header class="sa-search-head">
					<form class="sa-search-bar" @submit.prevent="submitMobileSearch">
						<PastelIcon name="search" :size="18" />
						<input
							ref="mobileSearchInput"
							v-model="searchKeyword"
							type="search"
							placeholder="搜索漫画、作者、标签…"
							enterkeyhint="search"
							autocomplete="off"
						/>
						<button v-if="searchKeyword" type="button" class="sa-search-clear" aria-label="清空" @click="clearMobileSearch">
							<PastelIcon name="x" :size="14" />
						</button>
					</form>
					<button type="button" class="sa-search-cancel pastel-back-close" @click="closeSearchOverlay">取消</button>
				</header>
				<div class="sa-search-body">
					<template v-if="!searchKeyword.trim()">
						<div class="sa-search-section">
							<div class="sa-search-section-head">
								<span>搜索历史</span>
								<button v-if="searchHistory.length" type="button" class="sa-link-btn" @click="clearHistory">清空</button>
							</div>
							<div v-if="searchHistory.length" class="sa-history-chips">
								<button v-for="word in searchHistory" :key="word" type="button" class="pa-pill" @click="applyHistory(word)">
									<PastelIcon name="clock" :size="13" />{{ word }}
								</button>
							</div>
							<p v-else class="sa-search-hint">输入关键词，实时搜索漫画、作者与标签。</p>
						</div>
						<div class="sa-search-section">
							<div class="sa-search-section-head"><span>快捷入口</span></div>
							<div class="sa-history-chips">
								<button type="button" class="pa-pill" @click="navigateTo('/tags')"><PastelIcon name="tags" :size="13" />标签</button>
								<button type="button" class="pa-pill" @click="navigateTo('/media')"><PastelIcon name="library" :size="13" />媒体库</button>
								<button type="button" class="pa-pill" @click="navigateTo('/collect')"><PastelIcon name="heart" :size="13" />收藏</button>
							</div>
						</div>
					</template>
					<template v-else>
						<div v-if="searchLoading" class="sa-search-loading">
							<PastelSkeleton :rows="6" />
						</div>
						<template v-else>
							<div v-if="searchTags.length" class="sa-search-section">
								<div class="sa-search-section-head"><span>标签</span></div>
								<div class="sa-search-tag-list">
									<button v-for="tag in searchTags" :key="tag.tagId" type="button" class="pa-pill" @click="searchTag(tag.tagName)">
										<PastelIcon name="tags" :size="13" />{{ tag.tagName }}
										<span v-if="tag.mangaCount !== undefined" class="sa-tag-count">{{ tag.mangaCount }}</span>
									</button>
								</div>
							</div>
							<div class="sa-search-section">
								<div class="sa-search-section-head"><span>漫画 / 作者</span></div>
								<PastelErrorState v-if="searchError" title="搜索失败" description="请检查网络后重试" @retry="retryRealtimeSearch" />
								<div v-else-if="searchResults.length" class="sa-search-results">
									<button v-for="item in searchResults" :key="item.mangaId" type="button" class="sa-search-result" @click="openSearchManga(item)">
										<span class="sa-search-result-cover">
											<MediaCover :file="item.mangaCover || ''" cover-kind="manga" :cover-id="Number(item.mangaId) || 0" :cover-version="item.updateTime" :seed="Number(item.mangaId) || 0" variant="A" fit="cover" />
										</span>
										<span class="sa-search-result-info">
											<strong>{{ displayMangaName(item) }}</strong>
											<small>{{ item.author ? `作者：${item.author}` : `${Number(item.chapterCount || 0)} 章节` }}</small>
										</span>
										<PastelIcon name="chevron-right" :size="16" />
									</button>
								</div>
								<PastelEmpty v-else title="没有找到相关内容" description="换个关键词试试，或前往搜索页查看章节结果" />
							</div>
						</template>
					</template>
				</div>
			</section>
		</transition>

		<!-- 我的中心 -->
		<transition name="sa-overlay-fade">
			<div v-if="showMine" class="sa-mine-backdrop pastel-backable" @click="showMine = false">
				<section class="sa-mine-sheet" role="dialog" aria-modal="true" aria-label="我的" @click.stop>
					<div class="sa-mine-handle" />
					<div class="sa-mine-user">
						<span class="sa-avatar">
							<img v-if="mobileAvatarBlobUrl" :src="mobileAvatarBlobUrl" class="sa-avatar-img" />
							<span v-else class="sa-avatar-text">{{ userInfo.userName?.charAt(0) || 'U' }}</span>
						</span>
						<div>
							<strong>{{ userInfo.userName || '未登录' }}</strong>
							<small>{{ isAdmin ? '管理员 · 在线' : '普通用户 · 在线' }}</small>
						</div>
					</div>
					<nav class="sa-mine-grid">
						<button type="button" class="sa-mine-item" @click="navigateTo('/media')">
							<PastelIcon name="library" :size="20" /><span>媒体库</span>
						</button>
						<button type="button" class="sa-mine-item" @click="navigateTo('/tags')">
							<PastelIcon name="tags" :size="20" /><span>标签</span>
						</button>
						<button type="button" class="sa-mine-item" @click="navigateTo('/setting/user')">
							<PastelIcon name="settings" :size="20" /><span>设置</span>
						</button>
						<button type="button" class="sa-mine-item" @click="navigateTo('/wiki')">
							<PastelIcon name="book-open" :size="20" /><span>帮助文档</span>
						</button>
						<button v-if="isAdmin" type="button" class="sa-mine-item" @click="navigateTo('/manage')">
							<PastelIcon name="shield" :size="20" /><span>管理中心</span>
						</button>
						<button type="button" class="sa-mine-item" @click="toggleDarkMode">
							<PastelIcon :name="isDarkMode ? 'sun' : 'moon'" :size="20" /><span>{{ isDarkMode ? '浅色模式' : '深色模式' }}</span>
						</button>
					</nav>
					<div class="sa-mine-actions">
						<button type="button" class="pa-btn pa-btn--ghost" @click="showMine = false">关闭</button>
						<button type="button" class="pa-btn pa-btn--danger" @click="mobileLogout">退出登录</button>
					</div>
				</section>
			</div>
		</transition>

		<theme-context-menu />
	</div>
</template>

<script lang="ts" setup>
import OnlineDocsLink from '@/layout/components/online-docs-link.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import PastelSkeleton from '@/components/pastel-skeleton.vue'
import PastelEmpty from '@/components/pastel-empty.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import MediaCover from '@/views/components/media-cover.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import MobileDrawerContent from '@/views/components/mobile-drawer-content.vue'
import ThemeContextMenu from '@/views/components/theme-context-menu.vue'
import androidSeat from '@/layout/components/android-seat.vue'
import { userConfig, userInfo } from '@/store'
import imageApi from '@/api/image'
import mediaStatsApi from '@/api/media-stats'
import searchApi from '@/api/search'
import tagApi, { type TagListItem } from '@/api/tag'
import { useSessionStore } from '@/store/session'
import { useThemeUiStore } from '@/store/theme-ui'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { provideMobileHeaderActions } from '@/views/composables/use-mobile-header-actions'
import { themeListKeys, useThemeListStateStore } from '@/views/stores/list-state'
import { adminNavMenu as adminMenu, getPageTitle } from '@/views/constants/menu'
import { useThemeSearchNavigation } from '@/views/composables/use-theme-search-page'
import { BACK_PRIORITIES, registerBackHandler } from '@/utils/native-bridge'
import { onMediaOperation } from '@/utils/cache'
import { displayMangaName } from '@/utils/display'
import '@/style/pastel-tokens.css'
import './dark-overrides.css'

const { isDarkMode, toggleDarkMode } = useColorTheme()

const showSidebar = ref(false)
const showMine = ref(false)
const showMobileUserDropdown = ref(false)
const mobileAvatarBlobUrl = ref('')
const sidebarMediaList = ref<any[]>([])
const sidebarMediaLoading = ref(false)
const router = useRouter()
const route = useRoute()
const mobileHeaderActions = provideMobileHeaderActions(showSidebar)
const listState = useThemeListStateStore()
const themeUi = useThemeUiStore()
const manageMode = ref(false)

const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const pageTitle = computed(() => getPageTitle(route.name as string | undefined))

const drawerMainMenu = [
	{ path: '/', label: '首页', icon: 'home' },
	{ path: '/history', label: '最近阅读', icon: 'history' },
	{ path: '/collect', label: '收藏', icon: 'heart' },
	{ path: '/download', label: '下载', icon: 'download' },
]
const drawerContentMenu = [
	{ path: '/search', label: '发现 / 搜索', icon: 'compass' },
	{ path: '/tags', label: '标签', icon: 'tags' },
	{ path: '/bookmark', label: '书签', icon: 'bookmark' },
	{ path: '/media', label: '媒体库', icon: 'library' },
]

const pathIcons: Record<string, string> = {
	users: 'user', media: 'folder', manga: 'book-open', chapters: 'layers', paths: 'folder',
	'storage-roots': 'layers', bookmarks: 'bookmark', tags: 'tags', compress: 'download',
	jobs: 'history', 'system-tools': 'settings', sync: 'refresh', share: 'sparkles',
	server: 'settings',
}
function iconForPath(path: string) {
	const key = path.split('/').filter(Boolean).pop() || ''
	return pathIcons[key] || 'sparkles'
}

const bottomNav = [
	{ key: 'home', path: '/', label: '首页', icon: 'home' },
	{ key: 'discover', path: '/search', label: '发现', icon: 'compass' },
	{ key: 'shelf', path: '/collect', label: '书架', icon: 'library' },
	{ key: 'history', path: '/history', label: '历史', icon: 'history' },
	{ key: 'mine', path: '/setting/user', label: '我的', icon: 'user' },
]

function isTabActive(item: { key: string; path: string }) {
	if (item.key === 'mine') {
		return showMine.value || ['/setting/user', '/manage', '/tags', '/wiki', '/media', '/bookmark', '/manga-browser', '/download'].some(p => route.path.startsWith(p))
	}
	if (item.key === 'home') return route.path === '/'
	if (item.key === 'discover') return route.path.startsWith('/search')
	if (item.key === 'shelf') return route.path.startsWith('/collect')
	if (item.key === 'history') return route.path.startsWith('/history')
	return false
}

function handleTab(key: string) {
	if (key === 'mine') {
		openMineSheet()
		return
	}
	const item = bottomNav.find(tab => tab.key === key)
	if (item) navigateTo(item.path)
}

function openMineSheet(closeUserMenu = false) {
	if (closeUserMenu) showMobileUserDropdown.value = false
	showMine.value = true
}

function navigateTo(path: string) {
	void router.push(path)
	showSidebar.value = false
	showMine.value = false
	showMobileUserDropdown.value = false
}

async function toggleSidebar() {
	showSidebar.value = !showSidebar.value
	if (showSidebar.value && sidebarMediaList.value.length === 0) void loadSidebarMedia()
}

async function loadSidebarMedia() {
	if (sidebarMediaLoading.value) return
	sidebarMediaLoading.value = true
	try {
		sidebarMediaList.value = await mediaStatsApi.getMediaWithCounts()
	} catch {
		sidebarMediaList.value = []
	} finally {
		sidebarMediaLoading.value = false
	}
}

function navigateToMedia(mediaId: number) {
	listState.remove(themeListKeys.manga(mediaId))
	void router.push(`/media/${mediaId}`)
	showSidebar.value = false
	showMine.value = false
	showMobileUserDropdown.value = false
}

/* ---- 用户下拉 ---- */
function toggleMobileUserDropdown() {
	showMobileUserDropdown.value = !showMobileUserDropdown.value
}
function goMobileSettings() {
	showMobileUserDropdown.value = false
	showSidebar.value = false
	showMine.value = false
	void router.push('/setting/user')
}
function mobileLogout() {
	session.logout()
	showMobileUserDropdown.value = false
	showSidebar.value = false
	showMine.value = false
	void router.push('/login')
}
function onSidebarClick(e: MouseEvent) {
	const target = e.target as HTMLElement | null
	if (!target) return
	if (target.closest('.sa-header-user-dropdown')) return
	if (target.closest('.sa-header-user-trigger')) return
	showMobileUserDropdown.value = false
}

/* ---- 全屏搜索 ---- */
const showSearch = ref(false)
const mobileSearchInput = ref<HTMLInputElement | null>(null)
const searchKeyword = ref('')
const searchLoading = ref(false)
const searchError = ref(false)
const searchResults = ref<any[]>([])
const navigateSearch = useThemeSearchNavigation()
const searchTags = ref<TagListItem[]>([])
const allTags = ref<TagListItem[]>([])
const searchHistory = ref<string[]>([])
const HISTORY_KEY = 'smanga.mobile.search.history'
let searchTimer: number | undefined
let searchSequence = 0

function readHistory() {
	try {
		const saved = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || '[]')
		searchHistory.value = Array.isArray(saved) ? saved.filter((x: unknown) => typeof x === 'string').slice(0, 10) : []
	} catch {
		searchHistory.value = []
	}
}
function saveHistory(word: string) {
	const q = word.trim()
	if (!q) return
	searchHistory.value = [q, ...searchHistory.value.filter(item => item !== q)].slice(0, 10)
	try { window.localStorage.setItem(HISTORY_KEY, JSON.stringify(searchHistory.value)) } catch { /* ignore */ }
}
function clearHistory() {
	searchHistory.value = []
	try { window.localStorage.removeItem(HISTORY_KEY) } catch { /* ignore */ }
}

async function loadAllTags() {
	if (allTags.value.length) return
	try {
		const list = await tagApi.get_nopage()
		allTags.value = Array.isArray(list) ? list : []
	} catch {
		allTags.value = []
	}
}

function openSearchOverlay() {
	readHistory()
	showSearch.value = true
	void nextTick(() => { mobileSearchInput.value?.focus() })
}
function resetRealtimeSearch() {
	if (searchTimer) {
		window.clearTimeout(searchTimer)
		searchTimer = undefined
	}
	searchSequence += 1
	searchLoading.value = false
	searchError.value = false
	searchResults.value = []
	searchTags.value = []
}
function closeSearchOverlay() {
	showSearch.value = false
	searchKeyword.value = ''
	resetRealtimeSearch()
}
function clearMobileSearch() {
	searchKeyword.value = ''
	resetRealtimeSearch()
}
function applyHistory(word: string) {
	searchKeyword.value = word
	void runRealtimeSearch(word)
}
function searchTag(tagName: string) {
	saveHistory(tagName)
	closeSearchOverlay()
	void navigateSearch(tagName)
}
function openSearchManga(item: any) {
	const id = Number(item?.mangaId)
	if (!id) return
	saveHistory(searchKeyword.value)
	closeSearchOverlay()
	void router.push(`/manga/${id}`)
}
function submitMobileSearch() {
	const q = searchKeyword.value.trim()
	if (!q) return
	saveHistory(q)
	closeSearchOverlay()
	void navigateSearch(q)
}
function retryRealtimeSearch() {
	void runRealtimeSearch(searchKeyword.value)
}

async function runRealtimeSearch(raw: string) {
	const q = raw.trim()
	const sequence = ++searchSequence
	searchError.value = false
	if (!q) {
		searchResults.value = []
		searchTags.value = []
		searchLoading.value = false
		return
	}
	searchLoading.value = true
	await loadAllTags()
	if (sequence !== searchSequence) return
	searchTags.value = allTags.value
		.filter(tag => (tag.tagName || '').toLowerCase().includes(q.toLowerCase()))
		.slice(0, 12)
	try {
		const res = await searchApi.get(q, 'manga', 1, 12)
		if (sequence !== searchSequence) return
		const list = res?.list || res?.data?.list || []
		searchResults.value = Array.isArray(list) ? list : []
		searchError.value = false
	} catch {
		if (sequence !== searchSequence) return
		searchResults.value = []
		searchError.value = true
	} finally {
		if (sequence === searchSequence) searchLoading.value = false
	}
}

watch(searchKeyword, (value) => {
	if (!showSearch.value) return
	if (searchTimer) window.clearTimeout(searchTimer)
	searchTimer = window.setTimeout(() => { void runRealtimeSearch(value) }, 220)
})

watch(showSearch, (open) => {
	if (!open) resetRealtimeSearch()
})

watch(() => route.fullPath, () => {
	showSidebar.value = false
	showMine.value = false
	showMobileUserDropdown.value = false
	if (showSearch.value) closeSearchOverlay()
})

/* ---- 头像 ---- */
let avatarLoadSeq = 0
async function loadMobileAvatar() {
	const seq = ++avatarLoadSeq
	if (!userInfo.avatarPath) {
		mobileAvatarBlobUrl.value = ''
		return
	}
	try {
		const blobUrl = await imageApi.get({ file: userInfo.avatarPath })
		if (seq === avatarLoadSeq) mobileAvatarBlobUrl.value = typeof blobUrl === 'string' ? blobUrl : ''
	} catch {
		if (seq === avatarLoadSeq) mobileAvatarBlobUrl.value = ''
	}
}
watch(() => userInfo.avatarPath, loadMobileAvatar, { immediate: true })

/* ---- 原生返回优先级：2. 关闭侧边栏 / 搜索层 / 我的 ---- */
onBeforeUnmount(registerBackHandler(() => {
	if (showSearch.value) { closeSearchOverlay(); return true }
	if (showMine.value) { showMine.value = false; return true }
	if (showSidebar.value) { showSidebar.value = false; return true }
	if (showMobileUserDropdown.value) { showMobileUserDropdown.value = false; return true }
	return false
}, { priority: BACK_PRIORITIES.PANEL, id: 'theme-a-mobile-panel-back' }))

/* ---- 移动端后退 / bfcache 白屏自愈 ---- */
const mobileMainRef = ref<HTMLElement | null>(null)
const mobileRecoveryRevision = ref(0)
const mobileRefreshKey = computed(() => `${themeUi.contentRevision}:${mobileRecoveryRevision.value}`)
let mobileRecoveryTimer: ReturnType<typeof setTimeout> | undefined
let mobileRecoveryAttempts = 0

function hasVisibleMobileContent() {
	const host = mobileMainRef.value
	if (!host) return false
	for (const el of Array.from(host.children)) {
		if (el.tagName === 'STYLE' || el.tagName === 'SCRIPT') continue
		const rect = el.getBoundingClientRect()
		if (rect.width > 0 || rect.height > 0 || (el.textContent || '').trim()) return true
	}
	return false
}

function scheduleMobileRecovery(delay = 900) {
	if (mobileRecoveryTimer !== undefined) clearTimeout(mobileRecoveryTimer)
	mobileRecoveryTimer = setTimeout(() => {
		mobileRecoveryTimer = undefined
		if (hasVisibleMobileContent()) {
			mobileRecoveryAttempts = 0
			return
		}
		if (mobileRecoveryAttempts >= 2) return
		mobileRecoveryAttempts += 1
		mobileRecoveryRevision.value += 1
		scheduleMobileRecovery(800)
	}, delay)
}

function resetMobileRecovery(delay = 900) {
	mobileRecoveryAttempts = 0
	scheduleMobileRecovery(delay)
}

function onMobilePopState() {
	resetMobileRecovery(400)
}

function onMobilePageShow(event: PageTransitionEvent) {
	if (event.persisted) resetMobileRecovery(300)
}

const removeMobileAfterEach = router.afterEach(() => {
	resetMobileRecovery()
})

/* ---- 生命周期 ---- */
let stopMediaOperation: (() => void) | undefined
onMounted(async () => {
	readHistory()
	window.addEventListener('click', onSidebarClick)
	window.addEventListener('popstate', onMobilePopState)
	window.addEventListener('pageshow', onMobilePageShow)
	resetMobileRecovery(800)
	stopMediaOperation = onMediaOperation(async () => {
		mediaStatsApi.clearCache()
		await loadSidebarMedia()
	})
	await loadSidebarMedia()
})

onBeforeUnmount(() => {
	window.removeEventListener('click', onSidebarClick)
	window.removeEventListener('popstate', onMobilePopState)
	window.removeEventListener('pageshow', onMobilePageShow)
	removeMobileAfterEach()
	if (mobileRecoveryTimer !== undefined) clearTimeout(mobileRecoveryTimer)
	if (searchTimer) window.clearTimeout(searchTimer)
	stopMediaOperation?.()
})
</script>

<style scoped>
.style-a-mobile {
	height: 100vh;
	height: 100dvh;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	box-sizing: border-box;
	background: transparent;
	color: var(--pastel-text, #252840);
	font-size: 1.4rem;
	font-family: var(--pastel-font);
}

.pa-mobile-bg {
	position: fixed;
	inset: 0;
	z-index: 0;
	pointer-events: none;
	background-color: var(--pastel-bg, #F6F5FC);
	background-image: var(--shell-bg-image);
	background-size: cover;
	background-position: center;
	background-repeat: no-repeat;
}

/* 移动端顶部栏 */
.sa-mobile-header {
	--pastel-mobile-header-hit-inset: calc((var(--pastel-mobile-header-bar, 4.4rem) - 44px) / 2);
	position: relative;
	z-index: 50;
	isolation: isolate;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	box-sizing: border-box;
	gap: 1.2rem;
	min-height: var(--pastel-mobile-header-total, calc(var(--pastel-mobile-header-top, max(1.2rem, calc(env(safe-area-inset-top, 0px) + 0.4rem))) + var(--pastel-mobile-header-bar, 4.4rem) + var(--pastel-mobile-header-bottom, 0.9rem)));
	padding: 0.9rem 1.6rem;
	padding-top: var(--pastel-mobile-header-top, max(1.2rem, calc(env(safe-area-inset-top, 0px) + 0.4rem)));
	padding-bottom: var(--pastel-mobile-header-bottom, 0.9rem);
	padding-left: max(1.6rem, env(safe-area-inset-left, 0px));
	padding-right: max(1.6rem, env(safe-area-inset-right, 0px));
	background: transparent;
	/* 毛玻璃仅放在独立背景层，避免 iPad/iOS WebKit 对父容器子文字叠 blur 发糊发暗 */
	backdrop-filter: none;
	-webkit-backdrop-filter: none;
	border-bottom: 0;
	box-shadow: none;
}
.sa-mobile-header::before {
	content: '';
	position: absolute;
	inset: 0;
	z-index: 0;
	pointer-events: none;
	background: var(--glass-topbar-bg, rgba(255, 255, 255, 0.34));
	backdrop-filter: blur(18px) saturate(160%);
	-webkit-backdrop-filter: blur(18px) saturate(160%);
	border-bottom: 1px solid rgba(255, 255, 255, 0.42);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 2px 8px rgba(88, 96, 156, 0.05);
}
.sa-mobile-header > * {
	position: relative;
	z-index: 1;
}

.sa-mobile-header--with-actions {
	gap: 0.4rem;
	padding-left: max(0.8rem, env(safe-area-inset-left, 0px));
	padding-right: max(0.8rem, env(safe-area-inset-right, 0px));
}
.sa-mobile-header--full-actions {
	padding-top: var(--pastel-mobile-header-top, max(1.2rem, calc(env(safe-area-inset-top, 0px) + 0.4rem)));
	padding-bottom: var(--pastel-mobile-header-bottom, 0.7rem);
}

/* 兼容 teleport 到移动端顶栏的列表页菜单按钮与共享头部 */
.sa-mobile-header :deep(.sa-menu-toggle) {
	position: relative;
	width: var(--pastel-mobile-header-bar, 4.4rem);
	height: var(--pastel-mobile-header-bar, 4.4rem);
	min-height: var(--pastel-mobile-header-bar, 4.4rem);
	border: none;
	background: transparent;
	font-size: 2rem;
	cursor: pointer;
	border-radius: 12px;
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	color: var(--pastel-text-2, #747A98);
}
.sa-mobile-header :deep(.sa-menu-toggle)::after,
.sa-header-icon-btn::after,
.sa-header-user-trigger::after {
	content: '';
	position: absolute;
	inset: var(--pastel-mobile-header-hit-inset, 0px);
}
.sa-mobile-header :deep(.sa-menu-toggle:active) {
	background: var(--pastel-bg-soft, #F0EFF8);
}
.sa-mobile-header--with-actions.sa-mobile-header--full-actions {
	padding-top: var(--pastel-mobile-header-top, max(1.2rem, calc(env(safe-area-inset-top, 0px) + 0.4rem)));
}
@media (max-width: 359px) {
	.sa-mobile-header--with-actions {
		gap: 0.3rem;
		padding-left: max(0.5rem, env(safe-area-inset-left, 0px));
		padding-right: max(0.5rem, env(safe-area-inset-right, 0px));
	}
	.sa-mobile-header--with-actions :deep(.sa-menu-toggle) {
		width: 3.2rem;
		height: 3.2rem;
		min-height: 3.2rem;
	}
}

.sa-mobile-brand {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	cursor: pointer;
	flex-shrink: 0;
}
.sa-mobile-brand-logo {
	width: 30px;
	height: 30px;
	object-fit: contain;
	background: transparent;
	box-shadow: none;
	border: none;
	display: block;
	flex-shrink: 0;
}
.sa-mobile-brand-text {
	display: flex;
	flex-direction: column;
	min-width: 0;
	line-height: 1.15;
}
.sa-mobile-brand-name {
	font-size: 15px;
	font-weight: 800;
	letter-spacing: 0.01em;
	color: var(--pastel-text, #252840);
	white-space: nowrap;
}
.sa-mobile-brand-sub {
	font-size: 8.5px;
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: none;
	color: var(--pastel-primary, #6689F5);
	white-space: nowrap;
}

.sa-mobile-page-title {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	overflow: hidden;
}
.sa-mobile-page-title h1 {
	margin: 0;
	font-size: 1.8rem;
	font-weight: 700;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-mobile-page-sub {
	font-size: 12px;
	font-weight: 600;
	color: var(--pastel-text-3, #A0A4B8);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.sa-mobile-title {
	flex: 1;
	min-width: 0;
}
.sa-mobile-title h1 {
	margin: 0;
	font-size: 1.8rem;
	font-weight: 600;
}

.sa-header-actions {
	display: flex;
	align-items: center;
	gap: 2px;
	flex-shrink: 0;
	margin-left: auto;
}
.sa-header-icon-btn {
	position: relative;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: var(--pastel-mobile-header-bar, 4.4rem);
	height: var(--pastel-mobile-header-bar, 4.4rem);
	padding: 0;
	border: none;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	border-radius: 12px;
	font-size: 1.8rem;
	line-height: 1;
	cursor: pointer;
	transition: background 0.2s ease, transform 0.2s ease, color 0.2s ease;
	-webkit-tap-highlight-color: transparent;
}
.sa-header-icon-btn:hover,
.sa-header-icon-btn:active {
	background: var(--pastel-bg-soft, #F0EFF8);
	color: var(--pastel-primary, #6689F5);
}
.sa-header-icon-btn:active { transform: scale(0.94); }

.sa-header-user { position: relative; flex-shrink: 0; }
.sa-header-user-trigger {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 0.6rem;
	box-sizing: border-box;
	padding: 0;
	border: none;
	background: transparent;
	border-radius: 999px;
	cursor: pointer;
	min-height: var(--pastel-mobile-header-bar, 4.4rem);
	min-width: var(--pastel-mobile-header-bar, 4.4rem);
}
.sa-header-user-trigger:active { background: var(--pastel-bg-soft, #F0EFF8); }

.sa-avatar.sa-avatar-sm { width: 32px; height: 32px; }
.sa-header-user-name {
	font-size: 1.3rem;
	font-weight: 500;
	max-width: 8rem;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: inherit;
}
.sa-header-user-dropdown {
	position: absolute;
	top: 100%;
	right: 0;
	min-width: 148px;
	margin-top: 6px;
	padding: 6px;
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border: 1px solid var(--glass-border-color);
	border-radius: 18px;
	box-shadow: var(--glass-border), var(--glass-shadow-hover);
	z-index: 60;
}
.sa-header-user-dropdown .sa-user-dropdown-item {
	padding: 9px 10px;
	border-radius: 10px;
}

.sa-menu-toggle {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	width: 4rem;
	height: 4rem;
	padding: 0;
	border: none;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	border-radius: 12px;
}
.sa-menu-toggle:active { background: var(--pastel-bg-soft, #F0EFF8); }

/* 侧边栏抽屉 */
.sa-mobile-sidebar-backdrop {
	position: fixed;
	inset: 0;
	z-index: 110;
	background: rgba(37, 40, 64, 0.42);
	backdrop-filter: blur(4px);
}
.sa-mobile-sidebar {
	--mobile-drawer-padding: 0.4rem;
	--mobile-drawer-text: var(--pastel-text, #252840);
	--mobile-drawer-muted: var(--pastel-text-3, #A0A4B8);
	--mobile-drawer-surface: var(--pastel-card, #fff);
	--mobile-drawer-border: var(--pastel-border, #E5E4F3);
	--mobile-drawer-hover: var(--pastel-bg-soft, #F0EFF8);
	--mobile-drawer-accent: var(--pastel-primary, #6689F5);
	--mobile-drawer-danger: var(--pastel-danger, #E56B8C);
	--mobile-drawer-avatar: linear-gradient(135deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
	position: absolute;
	top: 0;
	left: 0;
	width: 28rem;
	max-width: 82vw;
	height: 100%;
	height: 100dvh;
	max-height: 100dvh;
	box-sizing: border-box;
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur-strong);
	-webkit-backdrop-filter: var(--glass-blur-strong);
	padding-top: env(safe-area-inset-top, 0px);
	padding-left: env(safe-area-inset-left, 0px);
	display: flex;
	flex-direction: column;
	overflow: hidden;
	animation: slideIn 0.25s ease;
	border-radius: 0 22px 22px 0;
	border-right: 1px solid var(--glass-border-color);
	box-shadow: var(--glass-border), var(--glass-shadow-hover);
}
@keyframes slideIn {
	from { transform: translateX(-100%); }
	to { transform: translateX(0); }
}

.sa-sidebar-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-shrink: 0;
	padding: 1.2rem 1.2rem 1.2rem 1.6rem;
	gap: 0.8rem;
}
.sa-manage-toggle {
	width: 3.2rem;
	height: 3.2rem;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 1px solid var(--pastel-border, #E5E4F3);
	border-radius: 10px;
	background: var(--pastel-card, #fff);
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	transition: all 0.15s;
	flex-shrink: 0;
	order: 1;
}
.sa-manage-toggle.active {
	background: var(--pastel-primary, #6689F5);
	border-color: var(--pastel-primary, #6689F5);
	color: #fff;
}
.sa-close-sidebar {
	width: 3.6rem;
	height: 3.6rem;
	border: none;
	background: transparent;
	font-size: 2.8rem;
	cursor: pointer;
	color: var(--pastel-text-3, #A0A4B8);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 10px;
}

.sa-logo {
	display: flex;
	align-items: center;
	gap: 1rem;
	cursor: pointer;
}
.sa-logo-img {
	width: 3.4rem;
	height: 3.4rem;
	object-fit: contain;
	background: transparent;
	box-shadow: none;
	border: none;
	border-radius: 0;
	display: block;
	flex-shrink: 0;
}
.sa-logo-text {
	display: flex;
	flex-direction: column;
	line-height: 1.15;
	font-size: 1.6rem;
	font-weight: 800;
	color: var(--pastel-text, #252840);
}
.sa-logo-text small {
	font-size: 0.82rem;
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: none;
	color: var(--pastel-primary, #6689F5);
}

.sa-sec-title {
	padding: 12px 10px 6px;
	display: flex;
	align-items: center;
	gap: 6px;
	font-size: 10.5px;
	font-weight: 700;
	color: var(--pastel-text-3, #A0A4B8);
	text-transform: uppercase;
	letter-spacing: 0.08em;
}
.sa-sec-title span:first-child { flex: 1; }
.sa-media-count {
	padding: 1px 7px;
	border-radius: 999px;
	font-size: 10px;
	background: color-mix(in srgb, var(--pastel-primary, #6689F5) 14%, transparent);
	color: var(--pastel-primary, #6689F5);
}

.sa-nav {
	display: flex;
	flex-direction: column;
	gap: 2px;
}
.sa-nav-item {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	min-height: 42px;
	box-sizing: border-box;
	padding: 8px 12px;
	border: 0;
	border-radius: 12px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	transition: all 0.15s;
	font: inherit;
	font-size: 13.5px;
	font-weight: 600;
	text-align: left;
	text-decoration: none;
	user-select: none;
	-webkit-user-select: none;
	-webkit-tap-highlight-color: transparent;
}
.sa-nav-item:active,
.sa-nav-item.active {
	background: var(--pastel-primary-soft, #E9EEFF);
	color: var(--pastel-primary, #6689F5);
}
.sa-nav-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	flex-shrink: 0;
}
.sa-nav-label {
	flex: 1;
	min-width: 0;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-nav-count {
	margin-left: auto;
	padding: 2px 8px;
	font-size: 11px;
	color: var(--pastel-text-3, #A0A4B8);
	background: var(--pastel-bg-soft, #F0EFF8);
	border-radius: 999px;
}

/* 通用：头像 */
.sa-avatar {
	position: relative;
	width: 3.6rem;
	height: 3.6rem;
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	background: linear-gradient(135deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
	color: #fff;
	font-weight: 600;
	border-radius: 50%;
	overflow: hidden;
}
.sa-avatar-img {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
}
.sa-avatar-text { font-size: 1.5rem; }

.sa-user-arrow {
	color: var(--pastel-text-3, #A0A4B8);
	font-size: 1.2rem;
	transition: transform 0.2s;
}
.sa-user-arrow.open { transform: rotate(180deg); }
.sa-user-dropdown-item {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 0.8rem 0;
	border: 0;
	background: transparent;
	font-size: 1.3rem;
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	text-align: left;
}
.sa-user-dropdown-item:active { color: var(--pastel-text); }
.sa-user-dropdown-logout { color: var(--pastel-danger, #E56B8C); }

.sa-nav-empty {
	padding: 0.8rem 1.2rem;
	font-size: 1.2rem;
	color: var(--pastel-text-3, #A0A4B8);
}

/* 主内容区 */
.sa-mobile-main {
	position: relative;
	z-index: 1;
	flex: 1;
	width: 100%;
	max-width: 100%;
	min-width: 0;
	min-height: 0;
	box-sizing: border-box;
	overflow-y: auto;
	overflow-x: hidden;
	padding: 1.6rem;
	padding-left: max(1.6rem, env(safe-area-inset-left, 0px));
	padding-right: max(1.6rem, env(safe-area-inset-right, 0px));
	/* 底栏高度 + 贴底偏移 + 少量余量，避免最后内容被底栏遮挡 */
	padding-bottom: calc(var(--pastel-mobile-nav-clearance, 6.2rem) + var(--pastel-mobile-nav-offset, calc(8px + env(safe-area-inset-bottom, 0px))));
	background: transparent;
	overscroll-behavior: contain;
	-webkit-overflow-scrolling: touch;
}

/* 底部导航栏：浮岛式液态玻璃 */
.sa-mobile-nav-bar {
	position: fixed;
	bottom: var(--pastel-mobile-nav-offset, calc(8px + env(safe-area-inset-bottom, 0px)));
	left: calc(10px + env(safe-area-inset-left, 0px));
	right: calc(10px + env(safe-area-inset-right, 0px));
	z-index: 100;
	display: flex;
	align-items: stretch;
	justify-content: space-around;
	box-sizing: border-box;
	min-height: var(--pastel-mobile-nav-height, 5.2rem);
	padding: 0.25rem 0.45rem;
	border-radius: 22px;
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border: 1px solid var(--glass-border-color);
	box-shadow: var(--glass-border), 0 14px 34px rgba(72, 80, 140, 0.18), 0 4px 10px rgba(102, 137, 245, 0.10);
}
.sa-mobile-nav-bar .sa-nav-item {
	flex: 1;
	min-width: 44px;
	min-height: 44px;
	flex-direction: column;
	justify-content: center;
	gap: 2px;
	padding: 3px 4px;
	border-radius: 14px;
	text-align: center;
	color: var(--pastel-text-3, #A0A4B8);
	font-weight: 600;
}
.sa-mobile-nav-bar .sa-nav-item .sa-nav-icon { width: auto; height: auto; }
.sa-mobile-nav-bar .sa-nav-label {
	flex: none;
	font-size: 10.5px;
	font-weight: 700;
	line-height: 1.1;
}
.sa-mobile-nav-bar .sa-nav-item.active {
	background: linear-gradient(135deg, rgba(102, 137, 245, 0.20), rgba(167, 139, 250, 0.16));
	color: var(--pastel-primary, #6689F5);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 4px 12px rgba(102, 137, 245, 0.14);
}
.sa-mobile-nav-bar .sa-nav-item.active .sa-nav-icon {
	transform: translateY(-1px);
}
.sa-mobile-nav-bar .sa-nav-item:active {
	background: var(--pastel-primary-soft, #E9EEFF);
	transform: scale(0.96);
}

/* 全屏搜索 */
.sa-search-overlay {
	position: fixed;
	inset: 0;
	z-index: 220;
	display: flex;
	flex-direction: column;
	background:
		radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--ambient-blob-1, #6689F5) 22%, transparent), transparent 46%),
		radial-gradient(circle at 88% 82%, color-mix(in srgb, var(--ambient-blob-2, #A78BFA) 18%, transparent), transparent 46%),
		color-mix(in srgb, var(--pastel-bg, #F6F5FC) 88%, transparent);
	backdrop-filter: var(--glass-blur-strong);
	-webkit-backdrop-filter: var(--glass-blur-strong);
	color: var(--pastel-text, #252840);
	padding-top: env(safe-area-inset-top, 0px);
	padding-bottom: env(safe-area-inset-bottom, 0px);
	padding-left: env(safe-area-inset-left, 0px);
	padding-right: env(safe-area-inset-right, 0px);
}
.sa-search-head {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 12px 14px;
	background: var(--glass-bg);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border-bottom: 1px solid var(--glass-border-color);
	flex-shrink: 0;
}
.sa-search-bar {
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	height: 42px;
	padding: 0 12px;
	border-radius: 999px;
	background: var(--glass-bg-subtle);
	border: 1px solid var(--glass-border-color);
	box-shadow: var(--glass-border);
	color: var(--pastel-text-3, #A0A4B8);
}
.sa-search-bar:focus-within {
	border-color: var(--pastel-primary, #6689F5);
	box-shadow: 0 0 0 3px color-mix(in srgb, var(--pastel-primary, #6689F5) 14%, transparent);
}
.sa-search-bar input {
	flex: 1;
	min-width: 0;
	border: none;
	outline: none;
	background: transparent;
	font-size: 16px;
	color: var(--pastel-text, #252840);
}
.sa-search-bar input::placeholder { color: var(--pastel-text-3, #A0A4B8); }
.sa-search-cancel {
	flex-shrink: 0;
	min-height: 40px;
	padding: 0 8px;
	border: 0;
	background: transparent;
	color: var(--pastel-primary, #6689F5);
	font-size: 13.5px;
	font-weight: 700;
	cursor: pointer;
}
.sa-search-body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	padding: 14px;
	display: flex;
	flex-direction: column;
	gap: 16px;
}
.sa-search-section {
	display: flex;
	flex-direction: column;
	gap: 10px;
}
.sa-search-section-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-size: 12px;
	font-weight: 700;
	color: var(--pastel-text-3, #A0A4B8);
	letter-spacing: 0.04em;
}
.sa-link-btn {
	border: 0;
	background: transparent;
	color: var(--pastel-primary, #6689F5);
	font-size: 12px;
	font-weight: 600;
	cursor: pointer;
}
.sa-history-chips,
.sa-search-tag-list {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.sa-tag-count {
	font-size: 10.5px;
	opacity: 0.72;
}
.sa-search-hint {
	margin: 4px 0 0;
	font-size: 12.5px;
	color: var(--pastel-text-3, #A0A4B8);
	line-height: 1.6;
}
.sa-search-results {
	display: flex;
	flex-direction: column;
	gap: 8px;
}
.sa-search-result {
	display: flex;
	align-items: center;
	gap: 11px;
	width: 100%;
	padding: 9px;
	border: 1px solid var(--glass-border-color);
	border-radius: 16px;
	background: var(--glass-bg-subtle);
	backdrop-filter: var(--glass-blur-soft);
	-webkit-backdrop-filter: var(--glass-blur-soft);
	color: var(--pastel-text, #252840);
	text-align: left;
	cursor: pointer;
	box-shadow: var(--glass-border), var(--glass-shadow);
}
.sa-search-result:active { transform: scale(0.99); background: var(--pastel-bg-soft, #F0EFF8); }
.sa-search-result-cover {
	display: block;
	width: 42px;
	height: 58px;
	flex-shrink: 0;
	border-radius: 8px;
	overflow: hidden;
}
.sa-search-result-cover :deep(.t-cover) { width: 100%; height: 100%; }
.sa-search-result-info {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 3px;
}
.sa-search-result-info strong {
	font-size: 13.5px;
	font-weight: 700;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.sa-search-result-info small {
	font-size: 11.5px;
	color: var(--pastel-text-3, #A0A4B8);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* 我的中心 */
.sa-mine-backdrop {
	position: fixed;
	inset: 0;
	z-index: 230;
	display: flex;
	align-items: flex-end;
	background: rgba(37, 40, 64, 0.42);
	backdrop-filter: blur(4px);
}
.sa-mine-sheet {
	width: 100%;
	box-sizing: border-box;
	padding: 10px max(18px, env(safe-area-inset-right, 0px)) calc(18px + env(safe-area-inset-bottom, 0px)) max(18px, env(safe-area-inset-left, 0px));
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur-strong);
	-webkit-backdrop-filter: var(--glass-blur-strong);
	border: 1px solid var(--glass-border-color);
	border-bottom: 0;
	border-radius: 24px 24px 0 0;
	box-shadow: var(--glass-border), var(--glass-shadow-hover);
	animation: mineUp 0.22s ease;
}
@keyframes mineUp {
	from { transform: translateY(30px); opacity: 0; }
	to { transform: translateY(0); opacity: 1; }
}
.sa-mine-handle {
	width: 38px;
	height: 4px;
	margin: 0 auto 14px;
	border-radius: 999px;
	background: var(--pastel-border-strong, #D8D7EB);
}
.sa-mine-user {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 4px 4px 16px;
}
.sa-mine-user strong {
	display: block;
	font-size: 15px;
	color: var(--pastel-text, #252840);
}
.sa-mine-user small {
	display: block;
	margin-top: 2px;
	font-size: 11.5px;
	color: var(--pastel-text-3, #A0A4B8);
}
.sa-mine-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 10px;
}
.sa-mine-item {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 7px;
	min-height: 78px;
	padding: 10px 6px;
	border: 1px solid var(--glass-border-color);
	border-radius: 18px;
	background: var(--glass-bg-subtle);
	box-shadow: var(--glass-border);
	color: var(--pastel-text-2, #747A98);
	font-size: 12px;
	font-weight: 700;
	cursor: pointer;
}
.sa-mine-item:active { transform: scale(0.97); color: var(--pastel-primary, #6689F5); }
.sa-mine-actions {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 10px;
	margin-top: 16px;
}

.sa-overlay-fade-enter-active,
.sa-overlay-fade-leave-active { transition: opacity 0.18s ease; }
.sa-overlay-fade-enter-from,
.sa-overlay-fade-leave-to { opacity: 0; }

.sa-mobile-header :deep(button),
.sa-mobile-nav-bar .sa-nav-item,
.sa-nav-item {
	touch-action: manipulation;
}

@media (max-width: 380px) {
	.sa-mobile-header {
		padding-left: 1.2rem;
		padding-right: 1.2rem;
		padding-top: var(--pastel-mobile-header-top, max(1.2rem, calc(env(safe-area-inset-top, 0px) + 0.4rem)));
		padding-bottom: var(--pastel-mobile-header-bottom, 0.8rem);
	}
	.sa-mobile-main {
		padding-top: 1.3rem;
		padding-left: max(1.3rem, env(safe-area-inset-left, 0px));
		padding-right: max(1.3rem, env(safe-area-inset-right, 0px));
		padding-bottom: calc(var(--pastel-mobile-nav-clearance, 6.2rem) + var(--pastel-mobile-nav-offset, calc(8px + env(safe-area-inset-bottom, 0px))));
	}
	.sa-header-icon-btn { width: var(--pastel-mobile-header-bar, 4.4rem); height: var(--pastel-mobile-header-bar, 4.4rem); }
	.sa-mobile-brand { gap: 6px; }
	.sa-mobile-brand-logo { width: 28px; height: 28px; }
	.sa-mobile-brand-name { font-size: 14px; }
}

@media (max-height: 500px) and (orientation: landscape) {
	.sa-mobile-header {
		padding-top: var(--pastel-mobile-header-top, max(0.6rem, calc(env(safe-area-inset-top, 0px) + 2px)));
		padding-bottom: var(--pastel-mobile-header-bottom, 0.5rem);
	}
	.sa-mobile-nav-bar { min-height: 4.8rem; padding: 0.2rem 0.45rem; border-radius: 20px; }
	.sa-mobile-nav-bar .sa-nav-item { flex-direction: row; gap: 4px; min-height: 42px; padding: 4px 6px; }
	.sa-mobile-nav-bar .sa-nav-label { font-size: 11px; }
	.sa-mobile-main { padding-top: 1.2rem; }
}

@media (prefers-reduced-motion: reduce) {
	.sa-mobile-sidebar,
	.sa-mine-sheet { animation: none; }
}
</style>
