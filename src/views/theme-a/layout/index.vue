<template>
	<div class="style-a" :class="{ 'sa-dark': isDark, 'android-top-seat': config.androidTopSeat }">
		<div class="pa-shell-bg" aria-hidden="true">
			<span class="pa-shell-bg__veil"></span>
		</div>
		<ta-sidebar />
		<div class="sa-body">
			<ta-topbar />
			<main class="sa-main">
				<div ref="mainInnerRef" class="sa-main-inner">
					<router-view :key="refreshKey" />
				</div>
			</main>
		</div>
		<theme-context-menu />
	</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import TaSidebar from './sidebar.vue'
import TaTopbar from './topbar.vue'
import ThemeContextMenu from '@/views/components/theme-context-menu.vue'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { provideCollectionTab } from '@/views/composables/use-collection-tab'
import { useThemeUiStore } from '@/store/theme-ui'
import { config } from '@/store'
import '@/style/pastel-tokens.css'
import './dark-overrides.css'

const themeUi = useThemeUiStore()
const router = useRouter()
const mainInnerRef = ref<HTMLElement | null>(null)
const recoveryRevision = ref(0)
const refreshKey = computed(() => `${themeUi.contentRevision}:${recoveryRevision.value}`)
provideCollectionTab()

const { isDarkMode: isDark } = useColorTheme()

let recoveryTimer: ReturnType<typeof setTimeout> | undefined
let recoveryAttempts = 0

function hasVisibleRouteContent() {
	const host = mainInnerRef.value
	if (!host) return false
	for (const el of Array.from(host.children)) {
		if (el.tagName === 'STYLE' || el.tagName === 'SCRIPT') continue
		const rect = el.getBoundingClientRect()
		if (rect.width > 0 || rect.height > 0 || (el.textContent || '').trim()) return true
	}
	return false
}

function scheduleRouteRecovery(delay = 260) {
	if (recoveryTimer !== undefined) clearTimeout(recoveryTimer)
	recoveryTimer = setTimeout(() => {
		recoveryTimer = undefined
		if (hasVisibleRouteContent()) {
			recoveryAttempts = 0
			return
		}
		if (recoveryAttempts >= 2) return
		recoveryAttempts += 1
		recoveryRevision.value += 1
		scheduleRouteRecovery(320)
	}, delay)
}

function resetRouteRecovery(delay = 260) {
	recoveryAttempts = 0
	scheduleRouteRecovery(delay)
}

function onHistoryPopState() {
	resetRouteRecovery(120)
}

function onPageShow(event: PageTransitionEvent) {
	if (event.persisted) resetRouteRecovery(80)
}

const removeAfterEach = router.afterEach(() => {
	resetRouteRecovery()
})

onMounted(() => {
	window.addEventListener('popstate', onHistoryPopState)
	window.addEventListener('pageshow', onPageShow)
	resetRouteRecovery(180)
})

onBeforeUnmount(() => {
	window.removeEventListener('popstate', onHistoryPopState)
	window.removeEventListener('pageshow', onPageShow)
	removeAfterEach()
	if (recoveryTimer !== undefined) clearTimeout(recoveryTimer)
})
</script>

<style scoped>
.style-a {
	--sa-sidebar-w: 200px;
	--tcm-bg: var(--pastel-card, #fff);
	--tcm-text: var(--pastel-text, #252840);
	--tcm-border: var(--pastel-border, #E5E4F3);
	--tcm-hover: var(--pastel-bg-soft, #F0EFF8);
	display: flex;
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	height: 100vh;
	height: 100dvh;
	max-height: 100dvh;
	box-sizing: border-box;
	overflow: hidden;
	padding-top: env(safe-area-inset-top, 0px);
	padding-left: env(safe-area-inset-left, 0px);
	padding-right: env(safe-area-inset-right, 0px);
	background: transparent;
	color: var(--pastel-text, #252840);
	font-size: 1.4rem;
	font-family: var(--pastel-font);
}

.style-a.sa-dark {
	--tcm-bg: #252840;
	--tcm-text: #F0F0FA;
	--tcm-border: #343754;
	--tcm-hover: #303450;
	background: transparent;
	color: #F0F0FA;
}

/* 全屏樱花蓝天 / 夜樱星空背景插画层 */
.pa-shell-bg {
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
.pa-shell-bg__veil {
	position: absolute;
	inset: 0;
	background: linear-gradient(120deg, rgba(255, 255, 255, 0.10) 0%, rgba(255, 255, 255, 0) 42%, rgba(255, 255, 255, 0.12) 100%);
}
.sa-dark .pa-shell-bg__veil {
	background: linear-gradient(120deg, rgba(8, 10, 26, 0.18) 0%, rgba(8, 10, 26, 0.02) 46%, rgba(8, 10, 26, 0.20) 100%);
}

.style-a > :is(ta-sidebar, .sa-sidebar, .sa-body) {
	position: relative;
	z-index: 1;
}

.style-a.android-top-seat {
	padding-top: max(3.2rem, env(safe-area-inset-top, 0px));
}

.sa-body {
	flex: 1;
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}

.sa-main {
	flex: 1;
	min-height: 0;
	padding: 28px 32px 36px;
	overflow: auto;
	overflow-x: hidden;
	background: transparent;
	overscroll-behavior: contain;
}
.sa-main-inner {
	width: 100%;
	max-width: 1920px;
	min-width: 0;
	margin: 0 auto;
}

@media (max-width: 1180px) {
	.sa-main { padding: 24px 24px 32px; }
}
@media (max-width: 900px) {
	.sa-main { padding: 20px 18px 28px; }
}
</style>
