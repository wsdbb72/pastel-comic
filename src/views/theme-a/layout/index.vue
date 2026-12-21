<template>
	<div class="style-a" :class="{ 'sa-dark': isDark, 'android-top-seat': config.androidTopSeat }">
		<div class="pa-ambient" aria-hidden="true">
			<span class="pa-ambient__blob pa-ambient__blob--1"></span>
			<span class="pa-ambient__blob pa-ambient__blob--2"></span>
			<span class="pa-ambient__blob pa-ambient__blob--3"></span>
			<span class="pa-ambient__blob pa-ambient__blob--4"></span>
		</div>
		<ta-sidebar />
		<div class="sa-body">
			<ta-topbar />
			<main class="sa-main">
				<div class="sa-main-inner">
					<router-view :key="refreshKey" />
				</div>
			</main>
		</div>
		<theme-context-menu />
	</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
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
const refreshKey = computed(() => themeUi.contentRevision)
provideCollectionTab()

const { isDarkMode: isDark } = useColorTheme()
</script>

<style scoped>
.style-a {
	--tcm-bg: var(--pastel-card, #fff);
	--tcm-text: var(--pastel-text, #252840);
	--tcm-border: var(--pastel-border, #E5E4F3);
	--tcm-hover: var(--pastel-bg-soft, #F0EFF8);
	display: flex;
	height: 100vh;
	height: 100dvh;
	box-sizing: border-box;
	overflow: hidden;
	padding-top: env(safe-area-inset-top, 0px);
	padding-left: env(safe-area-inset-left, 0px);
	padding-right: env(safe-area-inset-right, 0px);
	background: var(--pastel-bg, #F6F5FC);
	color: var(--pastel-text, #252840);
	font-size: 1.4rem;
	font-family: var(--pastel-font);
}

.style-a.sa-dark {
	--tcm-bg: #252840;
	--tcm-text: #F0F0FA;
	--tcm-border: #343754;
	--tcm-hover: #303450;
	background: #171827;
	color: #F0F0FA;
}

.style-a > :is(ta-sidebar, .sa-sidebar, .sa-body) {
	position: relative;
	z-index: 1;
}

.style-a.android-top-seat {
	padding-top: max(3.2rem, env(safe-area-inset-top, 0px));
	background-clip: content-box;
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
