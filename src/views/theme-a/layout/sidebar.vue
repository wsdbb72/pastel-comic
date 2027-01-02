<template>
	<aside class="sa-sidebar" :class="{ 'is-collapsed': collapsed, 'is-resizing': isResizing }" :style="{ '--sa-sidebar-w': `${sidebarWidth}px` }">
		<div class="sa-logo-wrap">
			<div class="sa-logo" title="宇宙漫画" @click="void router.push('/')">
				<img src="@/assets/brand-logo.png" alt="宇宙漫画" class="sa-logo-img" />
				<div v-if="!collapsed" class="sa-logo-text">
					<strong>宇宙漫画</strong>
					<small>Pastel Comic</small>
				</div>
			</div>
			<button class="sa-collapse-btn" type="button" :title="collapsed ? '展开侧边栏' : '折叠侧边栏'" :aria-label="collapsed ? '展开侧边栏' : '折叠侧边栏'" @click="toggleCollapse">
				<PastelIcon :name="collapsed ? 'chevron-right' : 'chevron-left'" :size="16" />
			</button>
		</div>

		<div class="sa-sidebar-scroll">
			<template v-if="manageMode && isAdmin">
				<div class="sa-sec-title"><span>管理菜单</span></div>
				<nav class="sa-nav">
					<router-link
						v-for="item in adminNavItems"
						:key="item.path"
						:to="item.path"
						class="sa-nav-item"
						:title="collapsed ? item.label : undefined"
						active-class="active"
					>
						<span class="sa-nav-icon"><PastelIcon :name="iconForPath(item.path)" :size="17" /></span>
						<span v-if="!collapsed" class="sa-nav-label">{{ item.label }}</span>
					</router-link>
				</nav>
			</template>

			<template v-else>
				<div class="sa-sec-title"><span>主要导航</span></div>
				<nav class="sa-nav">
					<router-link
						v-for="item in mainNav"
						:key="item.path"
						:to="item.path"
						class="sa-nav-item"
						:title="collapsed ? item.label : undefined"
						:active-class="item.exact ? '' : 'active'"
						exact-active-class="active"
					>
						<span class="sa-nav-icon"><PastelIcon :name="item.icon" :size="17" /></span>
						<span v-if="!collapsed" class="sa-nav-label">{{ item.label }}</span>
					</router-link>
				</nav>

				<div class="sa-sec-title"><span>内容管理</span></div>
				<nav class="sa-nav">
					<router-link
						v-for="item in contentNav"
						:key="item.path"
						:to="item.path"
						class="sa-nav-item"
						:title="collapsed ? item.label : undefined"
						active-class="active"
					>
						<span class="sa-nav-icon"><PastelIcon :name="item.icon" :size="17" /></span>
						<span v-if="!collapsed" class="sa-nav-label">{{ item.label }}</span>
					</router-link>
				</nav>

				<template v-if="userConfig.showSidebarMediaList !== false">
					<div class="sa-sec-title sa-media-title">
						<span>动态媒体库</span>
						<span v-if="!collapsed" class="sa-media-count">{{ mediaListData.length }}</span>
					</div>
					<div v-if="!collapsed && mediaListData.length >= 6" class="sa-media-filter">
						<PastelIcon name="search" :size="12" />
						<input v-model="mediaFilterKeyword" type="search" placeholder="筛选媒体库…" aria-label="筛选媒体库" autocomplete="off" />
						<button v-if="mediaFilterKeyword" type="button" class="sa-media-filter-clear" aria-label="清空媒体库筛选" @click="mediaFilterKeyword = ''">
							<PastelIcon name="x" :size="11" />
						</button>
					</div>
					<nav class="sa-nav sa-media-nav">
						<button
							v-for="m in filteredMediaList"
							:key="m.mediaId"
							type="button"
							class="sa-nav-item sa-media-item"
							:class="{ active: currentMediaId === m.mediaId }"
							:title="m.mediaName || String(m.mediaId)"
							@click="goMedia(m.mediaId)"
						>
							<span class="sa-nav-icon"><PastelIcon name="folder" :size="17" /></span>
							<span v-if="!collapsed" class="sa-nav-label">{{ m.mediaName || m.mediaId }}</span>
							<span v-if="!collapsed" class="sa-nav-count">{{ m.mangaCount || 0 }}</span>
						</button>
						<div v-if="mediaListData.length === 0" class="sa-nav-empty">{{ collapsed ? '—' : '暂无媒体库' }}</div>
						<div v-else-if="filteredMediaList.length === 0" class="sa-nav-empty">无匹配媒体库</div>
					</nav>
				</template>

				<div class="sa-sec-title"><span>系统</span></div>
				<nav class="sa-nav">
					<router-link to="/setting/user" class="sa-nav-item" active-class="active" :title="collapsed ? '设置' : undefined">
						<span class="sa-nav-icon"><PastelIcon name="settings" :size="17" /></span>
						<span v-if="!collapsed" class="sa-nav-label">设置</span>
					</router-link>
					<router-link to="/wiki" class="sa-nav-item" active-class="active" :title="collapsed ? '帮助文档' : undefined">
						<span class="sa-nav-icon"><PastelIcon name="book-open" :size="17" /></span>
						<span v-if="!collapsed" class="sa-nav-label">帮助文档</span>
					</router-link>
					<OnlineDocsLink class="sa-nav-item" icon-class="sa-nav-icon" :icon-only="collapsed" />
				</nav>
			</template>
		</div>

		<div class="sa-user" ref="userWrapRef">
			<div class="sa-user-trigger" :title="collapsed ? (userInfo.userName || 'User') : undefined" @click="toggleUserDropdown">
				<div class="sa-avatar">
					<img v-if="avatarBlobUrl" :src="avatarBlobUrl" class="sa-avatar-img" />
					<span v-else class="sa-avatar-text">{{ userInfo.userName?.charAt(0) || 'U' }}</span>
					<span class="sa-online-dot" title="在线"></span>
				</div>
				<div v-if="!collapsed" class="sa-user-info">
					<div class="sa-user-name">{{ userInfo.userName || 'User' }}</div>
					<div class="sa-user-role"><span class="sa-online-pill"></span>在线 · {{ session.isAdmin ? '管理员' : '普通用户' }}</div>
				</div>
				<span v-if="!collapsed" class="sa-user-arrow" :class="{ open: showUserDropdown }">▾</span>
			</div>
			<div v-if="showUserDropdown" class="sa-user-dropdown" :class="{ 'is-collapsed': collapsed }">
				<button class="sa-user-dropdown-item" type="button" @click="toggleTheme">
					<PastelIcon :name="isDarkMode ? 'sun' : 'moon'" :size="15" />
					<span>{{ isDarkMode ? '切换浅色' : '切换深色' }}</span>
				</button>
				<button v-if="isAdmin" class="sa-user-dropdown-item" type="button" @click="toggleManageMode">
					<PastelIcon name="shield" :size="15" />
					<span>{{ manageMode ? '退出管理模式' : '管理模式' }}</span>
				</button>
				<button class="sa-user-dropdown-item" type="button" @click="goSettings">
					<PastelIcon name="settings" :size="15" />
					<span>设置</span>
				</button>
				<button class="sa-user-dropdown-item sa-user-dropdown-logout" type="button" @click="userLogout">
					<PastelIcon name="logout" :size="15" />
					<span>登出</span>
				</button>
			</div>
		</div>
		<div
			v-if="!collapsed"
			class="sa-resize-handle"
			:class="{ 'is-dragging': isResizing }"
			role="separator"
			aria-orientation="vertical"
			aria-label="调整侧边栏宽度"
			:aria-valuemin="SIDEBAR_MIN"
			:aria-valuemax="maxSidebarWidth"
			:aria-valuenow="Math.round(sidebarWidth)"
			tabindex="0"
			@pointerdown="startResize"
			@dblclick="resetSidebarWidth"
			@keydown="onResizeKeydown"
		/>
	</aside>
</template>

<script lang="ts" setup>
import OnlineDocsLink from '@/layout/components/online-docs-link.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { config, userConfig, userInfo } from '@/store'
import mediaStatsApi from '@/api/media-stats'
import imageApi from '@/api/image'
import { useSessionStore } from '@/store/session'
import { adminNavMenu as adminNavItems } from '@/views/constants/menu'
import { themeListKeys, useThemeListStateStore } from '@/views/stores/list-state'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { onMediaOperation } from '@/utils/cache'
import { classifyMediaLibrary, sortMediaLibraries } from '@/utils/media-categories'

const router = useRouter()
const route = useRoute()
const listState = useThemeListStateStore()
const { isDarkMode, toggleDarkMode } = useColorTheme()

const SIDEBAR_WIDTH_KEY = 'pastel-comic-sidebar-width'
const SIDEBAR_DEFAULT = 200
const SIDEBAR_MIN = 200
const SIDEBAR_MAX = 420
const SIDEBAR_MAX_RATIO = 0.45
const SIDEBAR_DESKTOP_MIN_WIDTH = 768

const viewportWidth = ref(typeof window === 'undefined' ? 1440 : window.innerWidth)
const maxSidebarWidth = computed(() => Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, Math.floor(viewportWidth.value * SIDEBAR_MAX_RATIO))))

function clampSidebarWidth(value: number) {
	if (!Number.isFinite(value)) return SIDEBAR_DEFAULT
	return Math.min(maxSidebarWidth.value, Math.max(SIDEBAR_MIN, Math.round(value)))
}

function readStoredSidebarWidth() {
	if (typeof window === 'undefined') return SIDEBAR_DEFAULT
	try {
		const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY)
		if (raw === null) return SIDEBAR_DEFAULT
		return clampSidebarWidth(Number(raw))
	} catch {
		return SIDEBAR_DEFAULT
	}
}

const sidebarWidth = ref(readStoredSidebarWidth())
const isResizing = ref(false)
let resizeStartX = 0
let resizeStartWidth = SIDEBAR_DEFAULT
let resizePointerId: number | null = null

function applySidebarWidth(value: number) {
	sidebarWidth.value = clampSidebarWidth(value)
}

function persistSidebarWidth() {
	try {
		window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(sidebarWidth.value)))
	} catch {
		/* ignore */
	}
}

function startResize(event: PointerEvent) {
	if (collapsed.value || window.innerWidth < SIDEBAR_DESKTOP_MIN_WIDTH || event.button !== 0) return
	if (isResizing.value) stopResize()
	resizeStartX = event.clientX
	resizeStartWidth = sidebarWidth.value
	resizePointerId = event.pointerId
	isResizing.value = true
	try {
		(event.currentTarget as HTMLElement | null)?.setPointerCapture(event.pointerId)
	} catch {
		/* 某些环境不支持 pointer capture */
	}
	document.documentElement.classList.add('sa-sidebar-resizing')
	window.addEventListener('pointermove', onResizeMove, { passive: false })
	window.addEventListener('pointerup', stopResize)
	window.addEventListener('pointercancel', stopResize)
	window.addEventListener('blur', stopResize)
}

function onResizeMove(event: PointerEvent) {
	if (!isResizing.value) return
	event.preventDefault()
	applySidebarWidth(resizeStartWidth + event.clientX - resizeStartX)
}

function stopResize() {
	if (!isResizing.value) return
	isResizing.value = false
	if (resizePointerId !== null) {
		try {
			document.querySelector('.sa-resize-handle')?.releasePointerCapture(resizePointerId)
		} catch {
			/* ignore */
		}
		resizePointerId = null
	}
	document.documentElement.classList.remove('sa-sidebar-resizing')
	window.removeEventListener('pointermove', onResizeMove)
	window.removeEventListener('pointerup', stopResize)
	window.removeEventListener('pointercancel', stopResize)
	window.removeEventListener('blur', stopResize)
	persistSidebarWidth()
}

function resetSidebarWidth() {
	if (collapsed.value) return
	applySidebarWidth(SIDEBAR_DEFAULT)
	persistSidebarWidth()
}

function onResizeKeydown(event: KeyboardEvent) {
	if (collapsed.value) return
	const step = event.shiftKey ? 32 : 16
	if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
		event.preventDefault()
		applySidebarWidth(sidebarWidth.value - step)
		persistSidebarWidth()
	} else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
		event.preventDefault()
		applySidebarWidth(sidebarWidth.value + step)
		persistSidebarWidth()
	} else if (event.key === 'Home' || event.key === 'Enter') {
		event.preventDefault()
		resetSidebarWidth()
	}
}

function handleWindowResize() {
	viewportWidth.value = window.innerWidth
	if (!collapsed.value && sidebarWidth.value > maxSidebarWidth.value) {
		applySidebarWidth(maxSidebarWidth.value)
	}
}

const showUserDropdown = ref(false)
const userWrapRef = ref<HTMLElement | null>(null)
const avatarBlobUrl = ref('')
const manageMode = ref(false)
const collapsed = ref(Boolean(config.sidebarCollapse))

const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const currentMediaId = computed(() => Number(route.params.mediaId) || 0)

const mainNav = [
	{ path: '/', label: '首页', icon: 'home', exact: true },
	{ path: '/history', label: '最近阅读', icon: 'history' },
	{ path: '/collect', label: '收藏', icon: 'heart' },
	{ path: '/download', label: '下载', icon: 'download' },
]

const contentNav = [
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

function toggleCollapse() {
	collapsed.value = !collapsed.value
	if (!collapsed.value) applySidebarWidth(sidebarWidth.value)
	config.sidebarCollapse = collapsed.value
	try { window.localStorage.setItem('smanga.sidebar.collapsed', collapsed.value ? '1' : '0') } catch { /* ignore */ }
}

let avatarLoadSeq = 0
async function loadAvatar() {
	const seq = ++avatarLoadSeq
	if (!userInfo.avatarPath) {
		avatarBlobUrl.value = ''
		return
	}
	try {
		const blobUrl = await imageApi.get({ file: userInfo.avatarPath })
		if (seq === avatarLoadSeq) avatarBlobUrl.value = typeof blobUrl === 'string' ? blobUrl : ''
	} catch {
		if (seq === avatarLoadSeq) avatarBlobUrl.value = ''
	}
}

watch(() => userInfo.avatarPath, loadAvatar, { immediate: true })

function toggleUserDropdown() {
	showUserDropdown.value = !showUserDropdown.value
}

function goSettings() {
	showUserDropdown.value = false
	void router.push('/setting/user')
}

function toggleTheme() {
	toggleDarkMode()
	showUserDropdown.value = false
}

function toggleManageMode() {
	manageMode.value = !manageMode.value
	showUserDropdown.value = false
	if (manageMode.value) void router.push('/manage')
}

function userLogout() {
	session.logout()
	showUserDropdown.value = false
	void router.push('/login')
}

function onGlobalClick(e: MouseEvent) {
	const target = e.target as HTMLElement | null
	if (!target) return
	if (target.closest('.sa-user-dropdown')) return
	if (target.closest('.sa-user-trigger')) return
	showUserDropdown.value = false
}

const mediaListData = ref<any[]>([])
const mediaFilterKeyword = ref('')
const filteredMediaList = computed(() => {
	const sorted = sortMediaLibraries(mediaListData.value)
	const q = mediaFilterKeyword.value.trim().toLowerCase()
	if (!q) return sorted
	return sorted.filter((m: any) => {
		const cls = classifyMediaLibrary(m)
		return (
			String(m?.mediaName || m?.mediaId || '').toLowerCase().includes(q) ||
			cls.meta.label.toLowerCase().includes(q)
		)
	})
})

async function loadMediaList() {
	try {
		mediaListData.value = await mediaStatsApi.getMediaWithCounts()
	} catch {
		mediaListData.value = []
	}
}

let stopMediaOperation: (() => void) | undefined
let sidebarDisposed = false
onMounted(async () => {
	viewportWidth.value = window.innerWidth
	try {
		const saved = window.localStorage.getItem('smanga.sidebar.collapsed')
		if (saved !== null) {
			collapsed.value = saved === '1'
			config.sidebarCollapse = collapsed.value
		}
	} catch { /* ignore */ }
	if (!collapsed.value) applySidebarWidth(readStoredSidebarWidth())
	window.addEventListener('resize', handleWindowResize)
	window.addEventListener('click', onGlobalClick)
	stopMediaOperation = onMediaOperation(async () => {
		if (sidebarDisposed) return
		mediaStatsApi.clearCache()
		await loadMediaList()
	})
	await loadMediaList()
})

onBeforeUnmount(() => {
	sidebarDisposed = true
	window.removeEventListener('click', onGlobalClick)
	window.removeEventListener('resize', handleWindowResize)
	if (isResizing.value) stopResize()
	stopMediaOperation?.()
	stopMediaOperation = undefined
})

function goMedia(mediaId: number) {
	listState.remove(themeListKeys.manga(mediaId))
	void router.push(`/media/${mediaId}`)
}
</script>

<style scoped>
.sa-sidebar {
	position: relative;
	flex: 0 0 auto;
	width: var(--sa-sidebar-w, 200px);
	min-width: var(--sa-sidebar-w, 200px);
	max-width: min(420px, 45vw);
	height: 100%;
	max-height: 100%;
	min-height: 0;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	background: var(--glass-sidebar-bg, rgba(255, 255, 255, 0.42));
	backdrop-filter: blur(20px) saturate(160%);
	-webkit-backdrop-filter: blur(20px) saturate(160%);
	border-right: 1px solid rgba(255, 255, 255, 0.48);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), 8px 0 28px rgba(88, 96, 156, 0.06);
	transition: width 200ms ease, min-width 200ms ease, max-width 200ms ease;
	padding: 16px 12px max(12px, env(safe-area-inset-bottom, 0px));
	padding-left: max(12px, env(safe-area-inset-left, 0px));
	overflow: visible;
}

.sa-sidebar.is-resizing {
	transition: none !important;
}

.sa-sidebar.is-collapsed {
	width: 74px;
	min-width: 74px;
	max-width: 74px;
	padding-inline: 10px;
}

.sa-resize-handle {
	position: absolute;
	top: 0;
	right: 0;
	bottom: 0;
	width: 10px;
	z-index: 6;
	cursor: col-resize;
	touch-action: none;
	background: transparent;
	outline: none;
}
.sa-resize-handle::before {
	content: '';
	position: absolute;
	top: 14px;
	bottom: 14px;
	right: 1px;
	width: 2px;
	border-radius: 999px;
	background: linear-gradient(180deg, rgba(102, 137, 245, 0), rgba(102, 137, 245, 0.55) 18%, rgba(167, 139, 250, 0.55) 82%, rgba(167, 139, 250, 0));
	opacity: 0;
	transition: opacity 160ms ease, box-shadow 160ms ease;
}
.sa-resize-handle:hover,
.sa-resize-handle:focus-visible,
.sa-resize-handle.is-dragging {
	background: linear-gradient(90deg, transparent, rgba(130, 154, 255, 0.08));
}
.sa-resize-handle:hover::before,
.sa-resize-handle:focus-visible::before,
.sa-resize-handle.is-dragging::before {
	opacity: 1;
	background: linear-gradient(180deg, rgba(102, 137, 245, 0), #6689F5 18%, #A78BFA 82%, rgba(167, 139, 250, 0));
	box-shadow: 0 0 10px rgba(130, 154, 255, 0.55);
}
.sa-sidebar.is-collapsed .sa-resize-handle { display: none; }
@media (max-width: 767px) {
	.sa-resize-handle { display: none; }
}

.sa-logo-wrap {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px;
	padding: 2px 2px 16px;
	flex: 0 0 auto;
	flex-shrink: 0;
	box-sizing: border-box;
}
.sa-logo {
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;
	cursor: pointer;
}

.sa-logo-img {
	width: 36px;
	height: 36px;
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
	min-width: 0;
	max-width: 100%;
	overflow: hidden;
	line-height: 1.2;
}

.sa-logo-text strong {
	font-size: 16px;
	font-weight: 800;
	color: var(--pastel-text, #252840);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	max-width: 100%;
	letter-spacing: 0.01em;
}

.sa-logo-text small {
	font-size: 9.5px;
	font-weight: 600;
	letter-spacing: 0.04em;
	text-transform: none;
	color: var(--pastel-primary, #6689F5);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	max-width: 100%;
}

.sa-collapse-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 26px;
	height: 26px;
	padding: 0;
	border: 1px solid transparent;
	border-radius: 8px;
	background: transparent;
	color: var(--pastel-text-3, #A0A4B8);
	cursor: pointer;
	flex-shrink: 0;
}
.sa-collapse-btn:hover {
	background: var(--pastel-card, #fff);
	color: var(--pastel-primary, #6689F5);
	border-color: var(--pastel-border, #E5E4F3);
}
.sa-sidebar.is-collapsed .sa-logo-wrap {
	flex-direction: column;
	gap: 8px;
	padding-bottom: 12px;
}
.sa-sidebar.is-collapsed .sa-collapse-btn {
	width: 34px;
	height: 24px;
}

.sa-sidebar-scroll {
	flex: 1 1 auto;
	min-height: 0;
	overflow-y: auto;
	overflow-x: hidden;
	scrollbar-width: none;
	padding-right: 2px;
	overscroll-behavior: contain;
}
.sa-sidebar-scroll::-webkit-scrollbar { display: none; }

.sa-sec-title {
	padding: 12px 8px 6px;
	display: flex;
	align-items: center;
	gap: 6px;
	font-size: 10.5px;
	font-weight: 700;
	color: var(--pastel-text-3, #A0A4B8);
	text-transform: uppercase;
	letter-spacing: 0.08em;
	white-space: nowrap;
}
.sa-sec-title span:first-child { flex: 1; }
.sa-sidebar.is-collapsed .sa-sec-title {
	justify-content: center;
	padding-inline: 0;
	overflow: hidden;
}
.sa-sidebar.is-collapsed .sa-sec-title span { font-size: 0; }
.sa-sidebar.is-collapsed .sa-sec-title::before {
	content: '';
	width: 18px;
	height: 1px;
	background: var(--pastel-border, #E5E4F3);
}
.sa-media-count {
	flex: none;
	min-width: 18px;
	padding: 1px 6px;
	border-radius: 999px;
	font-size: 10px;
	font-variant-numeric: tabular-nums;
	text-align: center;
	background: color-mix(in srgb, var(--pastel-primary, #6689F5) 14%, transparent);
	color: var(--pastel-primary, #6689F5);
}

.sa-media-filter {
	display: flex;
	align-items: center;
	gap: 6px;
	height: 30px;
	margin: 0 4px 6px;
	padding: 0 8px;
	border-radius: 10px;
	border: 1px solid rgba(255, 255, 255, 0.52);
	background: rgba(255, 255, 255, 0.42);
	color: var(--pastel-text-3, #A0A4B8);
	transition: border-color 160ms ease, background-color 160ms ease;
}
.sa-media-filter:focus-within {
	background: rgba(255, 255, 255, 0.72);
	border-color: rgba(102, 137, 245, 0.48);
	color: var(--pastel-primary, #6689F5);
}
.sa-media-filter input {
	flex: 1;
	min-width: 0;
	border: 0;
	outline: none;
	padding: 0;
	background: transparent;
	color: var(--pastel-text, #252840);
	font-size: 12px;
}
.sa-media-filter input::placeholder { color: var(--pastel-text-3, #A0A4B8); }
.sa-media-filter-clear {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 16px;
	height: 16px;
	padding: 0;
	border: 0;
	border-radius: 50%;
	background: rgba(116, 122, 152, 0.16);
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
}
:global(.sa-dark) .sa-media-filter {
	background: rgba(255, 255, 255, 0.06);
	border-color: rgba(255, 255, 255, 0.10);
}
:global(.sa-dark) .sa-media-filter:focus-within {
	background: rgba(255, 255, 255, 0.10);
	border-color: rgba(130, 154, 255, 0.45);
}
:global(.sa-dark) .sa-media-filter input {
	color: #F0F0FA !important;
	background: transparent !important;
}

.sa-nav {
	display: flex;
	flex-direction: column;
	gap: 3px;
}
.sa-media-nav { overflow: visible; }

.sa-nav-item {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	min-height: 40px;
	padding: 8px 10px;
	box-sizing: border-box;
	border: 1px solid transparent;
	border-radius: 12px;
	background: transparent;
	color: var(--pastel-text-2, #747A98);
	font: inherit;
	font-size: 13px;
	font-weight: 600;
	text-align: left;
	text-decoration: none;
	cursor: pointer;
	transition: background-color var(--pastel-transition), color var(--pastel-transition), transform var(--pastel-transition);
}

.sa-nav-item:hover {
	background: rgba(255, 255, 255, 0.34);
	color: var(--pastel-text, #252840);
	transform: translateX(1px);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 4px 12px rgba(88, 96, 156, 0.06);
}

.sa-nav-item.active,
.sa-nav-item.router-link-active {
	background: linear-gradient(135deg, #6689F5, #8EA8FF);
	color: #fff;
	border-color: rgba(255, 255, 255, 0.36);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 8px 20px rgba(102, 137, 245, 0.32);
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
	flex: none;
	white-space: nowrap;
	margin-left: auto;
	padding: 1px 7px;
	font-size: 10.5px;
	font-variant-numeric: tabular-nums;
	color: var(--pastel-text-3, #A0A4B8);
	background: color-mix(in srgb, var(--pastel-text-3, #A0A4B8) 12%, transparent);
	border-radius: 999px;
}

.sa-media-item {
	min-width: 0;
}
.sa-media-item .sa-nav-icon {
	flex: 0 0 auto;
}
.sa-media-item .sa-nav-label {
	flex: 1 1 auto;
	min-width: 0;
}
.sa-media-item .sa-nav-count {
	flex: 0 0 auto;
}

.sa-media-item .sa-nav-icon { color: var(--pastel-secondary, #A78BFA); }
.sa-nav-item:hover .sa-nav-icon { color: var(--pastel-primary, #6689F5); }
.sa-nav-item.active .sa-nav-icon,
.sa-nav-item.router-link-active .sa-nav-icon { color: #fff; }
.sa-nav-item.active .sa-nav-count,
.sa-nav-item.router-link-active .sa-nav-count {
	color: #fff;
	background: rgba(255, 255, 255, 0.24);
}

.sa-sidebar.is-collapsed .sa-nav-item {
	justify-content: center;
	padding-inline: 0;
}
.sa-sidebar.is-collapsed :deep(.online-docs-link) {
	justify-content: center;
	padding-inline: 0;
	font-size: 0;
}
.sa-sidebar.is-collapsed :deep(.online-docs-link) span:first-child {
	font-size: 15px;
}

.sa-nav-empty {
	padding: 10px 8px;
	font-size: 12px;
	color: var(--pastel-text-3, #A0A4B8);
	text-align: center;
}

.sa-user {
	position: relative;
	flex: 0 0 auto;
	flex-shrink: 0;
	margin-top: 10px;
	padding-top: 10px;
	padding-bottom: 0;
	box-sizing: border-box;
	border-top: 1px solid color-mix(in srgb, var(--pastel-border, #E5E4F3) 80%, transparent);
}

.sa-user-trigger {
	display: flex;
	align-items: center;
	gap: 9px;
	padding: 8px;
	border-radius: 12px;
	cursor: pointer;
	transition: background-color var(--pastel-transition);
}
.sa-user-trigger:hover { background: var(--glass-bg-subtle); box-shadow: var(--glass-border); }

.sa-avatar {
	position: relative;
	width: 34px;
	height: 34px;
	display: flex;
	align-items: center;
	justify-content: center;
	background: linear-gradient(135deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
	color: #fff;
	font-weight: 700;
	border-radius: 50%;
	font-size: 14px;
	overflow: visible;
	flex-shrink: 0;
}
.sa-avatar-img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	border-radius: 50%;
}
.sa-avatar-text {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: 100%;
}
.sa-online-dot,
.sa-online-pill {
	display: inline-block;
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--pastel-success, #5BC49B);
	box-shadow: 0 0 0 2px var(--pastel-sidebar, #EEEFFC);
}
.sa-online-dot {
	position: absolute;
	right: -1px;
	bottom: -1px;
	border: 2px solid var(--pastel-sidebar, #EEEFFC);
	width: 10px;
	height: 10px;
}
.sa-online-pill {
	width: 6px;
	height: 6px;
	margin-right: 4px;
	box-shadow: none;
	vertical-align: middle;
}

.sa-user-info { min-width: 0; flex: 1; }
.sa-user-name {
	font-weight: 700;
	font-size: 13px;
	color: var(--pastel-text, #252840);
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.sa-user-role {
	display: flex;
	align-items: center;
	margin-top: 2px;
	font-size: 10.5px;
	color: var(--pastel-text-3, #A0A4B8);
	white-space: nowrap;
}

.sa-user-arrow {
	margin-left: auto;
	font-size: 11px;
	color: var(--pastel-text-3, #A0A4B8);
	transition: transform 160ms ease;
}
.sa-user-arrow.open { transform: rotate(180deg); }

.sa-user-dropdown {
	position: absolute;
	bottom: calc(100% + 8px);
	left: 0;
	right: 0;
	min-width: 160px;
	padding: 6px;
	background: var(--glass-bg-strong);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border: 1px solid var(--glass-border-color);
	border-radius: 18px;
	box-shadow: var(--glass-border), var(--glass-shadow-hover);
	z-index: 300;
}
.sa-user-dropdown.is-collapsed {
	left: 0;
	right: auto;
	width: 176px;
}

.sa-user-dropdown-item {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 9px 11px;
	border: 0;
	border-radius: 10px;
	background: transparent;
	font-size: 12.5px;
	font-weight: 600;
	color: var(--pastel-text-2, #747A98);
	cursor: pointer;
	text-align: left;
	transition: background-color 140ms ease, color 140ms ease;
}
.sa-user-dropdown-item:hover {
	background: var(--pastel-bg-soft, #F0EFF8);
	color: var(--pastel-text, #252840);
}
.sa-user-dropdown-logout { color: var(--pastel-danger, #E56B8C); }
.sa-user-dropdown-logout:hover { background: color-mix(in srgb, var(--pastel-danger, #E56B8C) 12%, transparent); }

</style>
