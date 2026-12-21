<template>
	<header class="sa-topbar">
		<form class="sa-search" role="search" @submit.prevent="doSearch">
			<span class="sa-search-icon"><PastelIcon name="search" :size="16" /></span>
			<input
				ref="searchInputRef"
				v-model="keyword"
				placeholder="搜索漫画、作者、标签…"
				aria-label="全局搜索"
				autocomplete="off"
				@focus="searchFocused = true"
			/>
			<button v-if="keyword" type="button" class="sa-search-clear" aria-label="清空搜索" @click="keyword = ''">
				<PastelIcon name="x" :size="13" />
			</button>
			<span class="sa-search-kbd">{{ shortcutLabel }}</span>
		</form>

		<div class="sa-top-actions">
			<MangaListLayoutToggle v-if="route.name === 't-manga-list'" class="sa-btn-ghost sa-top-action" />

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
					<button type="button" class="sa-user-menu-item" @click="goManage">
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
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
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
import PastelIcon from '@/components/pastel-icon.vue'

const router = useRouter()
const route = useRoute()
const { locale } = useI18n()
const keyword = ref('')
const navigateSearch = useThemeSearchNavigation()
const searchFocused = ref(false)
const searchInputRef = ref<HTMLInputElement>()
const showSortDropdown = ref(false)
const sortWrapRef = ref<HTMLElement | null>(null)
const showUserMenu = ref(false)
const userWrapRef = ref<HTMLElement | null>(null)

const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const { isDarkMode, toggleDarkMode } = useColorTheme()

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
const shortcutLabel = isMac ? '⌘ K' : 'Ctrl K'

const currentLanguage = computed(() => {
	return languages.find((language) => language.value === userConfig.language)?.label || languages[0].label
})

const listRoutes = new Set([
	't-collect', 't-history', 't-bookmark', 't-chapter-list', 't-manga-info', 't-manga-list',
])
const showSortEntry = computed(() => listRoutes.has(String(route.name || '')))

function doSearch() {
	if (!keyword.value.trim()) return
	void navigateSearch(keyword.value)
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
	background: var(--glass-bg);
	backdrop-filter: var(--glass-blur);
	-webkit-backdrop-filter: var(--glass-blur);
	border-bottom: 1px solid var(--glass-border-color);
	box-shadow: var(--glass-border), 0 8px 26px rgba(88, 96, 156, 0.07);
}

.sa-search {
	flex: 1;
	max-width: 520px;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 9px;
	height: 40px;
	box-sizing: border-box;
	padding: 0 10px 0 14px;
	background: var(--glass-bg-subtle);
	border: 1px solid var(--glass-border-color);
	border-radius: 999px;
	box-shadow: var(--glass-border), inset 0 1px 2px rgba(88, 96, 156, 0.04);
	backdrop-filter: var(--glass-blur-soft);
	-webkit-backdrop-filter: var(--glass-blur-soft);
	transition: border-color var(--pastel-transition), background-color var(--pastel-transition), box-shadow var(--pastel-transition);
}
.sa-search:focus-within {
	background: var(--glass-bg-strong);
	border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 55%, var(--glass-border-color));
	box-shadow: var(--glass-border), 0 0 0 4px color-mix(in srgb, var(--pastel-primary, #6689F5) 14%, transparent), 0 8px 22px rgba(102, 137, 245, 0.14);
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
	padding: 3px 8px;
	font-size: 10.5px;
	font-weight: 600;
	color: var(--pastel-text-3, #A0A4B8);
	background: var(--pastel-card, #fff);
	border: 1px solid var(--pastel-border, #E5E4F3);
	border-radius: 7px;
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
	.sa-search { max-width: none; }
}
</style>
