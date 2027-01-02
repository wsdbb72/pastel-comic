<template>
	<div class="main" id="app">
		<div class="view">
			<el-config-provider :locale="elLocale">
				<router-view />
			</el-config-provider>
			<ThemeAlertDialog />
			<!-- 全局单例 Toast / Confirm：挂载在根组件，确保 /reader、/login 等独立页面也可显示 -->
			<ThemeToast />
			<ThemeConfirm />
		</div>
	</div>
</template>

<script lang="ts" setup>
import { global_set_json, Cookies } from '@/utils';
import { config, pageSizeConfig, userConfig } from '@/store';
import { useRoute, useRouter } from 'vue-router';
import languages from '@/store/language';
import { computed, onBeforeUnmount, watch, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { set_theme } from '@/style/theme';
import userApi from './api/account';
import bookmarkApi from './api/bookmark';
import useBrowseStore from './store/browse';
import { sessionStore } from '@/store/session';
import { preferencesStore } from '@/store/preferences';
import { normalizeMobileMangaTitleLines, normalizeTagMatchMode, normalizeUserConfigPayload } from '@/utils/user-config';
import ThemeAlertDialog from '@/views/components/theme-alert-dialog.vue';
import ThemeToast from '@/views/components/theme-toast.vue';
import ThemeConfirm from '@/views/components/theme-confirm.vue';
import { readerCustomQuality, readerCustomWidth } from '@/utils/compression-estimate';
import { readerImagePreference, refreshReaderCompressionAvailability } from '@/utils/reader-image-quality';
import { useDarkUi } from '@/views/composables/use-dark-ui';
import { BACK_PRIORITIES, getNativeEnv, installNativeBackBridge, nativeBridge, refreshNativeEnv, registerBackHandler, setStatusBarStyle } from '@/utils/native-bridge';


const route = useRoute();
const router = useRouter();
const browse = useBrowseStore();
const { locale } = useI18n();
useDarkUi();

// Native WebView 适配：初始化环境、状态栏、返回优先级栈
refreshNativeEnv();
installNativeBackBridge();
watchEffect(() => {
	const dark = preferencesStore.shellTheme === 'D'
		? preferencesStore.themeDColor === 'dark'
		: preferencesStore.colorTheme === 'dark';
	setStatusBarStyle(dark ? 'dark' : 'light', dark ? '#171827' : '#F6F5FC');
});
onBeforeUnmount(registerBackHandler(() => {
	// 1. 关闭最上层弹窗 / 抽屉
	const overlays = Array.from(document.querySelectorAll<HTMLElement>('.pastel-backable'))
		.filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
		.filter((el) => !el.matches('.sa-mobile-sidebar-backdrop, .sa-search-overlay, .sa-mine-backdrop'));
	if (overlays.length) {
		const overlay = overlays[overlays.length - 1];
		const closer = overlay.querySelector<HTMLElement>('.pastel-back-close');
		(closer && closer.getClientRects().length > 0 ? closer : overlay).click();
		return true;
	}
	const elementClose = document.querySelector<HTMLElement>('.el-overlay .el-dialog__headerbtn, .el-overlay .el-message-box__headerbtn');
	if (elementClose && elementClose.getClientRects().length > 0) {
		elementClose.click();
		return true;
	}
	return false;
}, { priority: BACK_PRIORITIES.MODAL, id: 'global-modal-back' }));
onBeforeUnmount(registerBackHandler(() => {
	// 4. 章节列表 -> 漫画详情
	if (route.name === 't-chapter-list') {
		const mangaId = Number(route.params.mangaId) || 0;
		if (mangaId) { void router.push(`/manga/${mangaId}`); return true; }
	}
	return false;
}, { priority: BACK_PRIORITIES.MANGA_DETAIL, id: 'chapter-to-manga' }));
onBeforeUnmount(registerBackHandler(() => {
	// 5. 回上一页
	if (route.name === 't-reader' && route.query.mangaId) {
		void router.push(`/manga/${Number(route.query.mangaId)}`);
		return true;
	}
	if (route.name && route.name !== 't-home' && route.name !== 't-login' && route.name !== 'init') {
		if (window.history.length > 1) { router.back(); return true; }
		if (route.path !== '/') { void router.push('/'); return true; }
	}
	return false;
}, { priority: BACK_PRIORITIES.HISTORY, id: 'global-history-back' }));
void nativeBridge;


const elLocale = computed(() => {
	const index = userConfig.language;
	for (let i = 0; i < languages.length; i++) {
		if (languages[i].value === index) {
			return languages[i].components;
		}
	}
	return '';
});

// 此项必须在路由初始化前完成：Android 首屏可能是 /init 或 /login，
// 不能随着这些页面的业务初始化一同被跳过。
window.addEventListener('smanga-platform-ready', init_platform);
init_platform();
onBeforeUnmount(() => window.removeEventListener('smanga-platform-ready', init_platform));
sessionStore.hydrate();

let initializedToken = '';
let initSequence = 0;
// 首次直开首页时，路由 path 在导航完成前后都可能是 /。
watch([() => route.name, () => route.path], system_init, { immediate: true });

// 设置屏幕尺寸
set_screen_type();
window.addEventListener('resize', set_screen_type);
onBeforeUnmount(() => {
	initSequence++;
	window.removeEventListener('resize', set_screen_type);
});

async function system_init() {
	const sequence = ++initSequence;
	const token = Cookies.getToken();
	if (!token || route.name === 't-login') {
		initializedToken = '';
		browse.bookmarkList = [];
		return;
	}
	if (!route.name || route.name === 'init' || route.name === '404') return;

	void refreshReaderCompressionAvailability(token !== initializedToken);
	if (token === initializedToken) return;

	const isCurrent = () => sequence === initSequence && token === Cookies.getToken();
	initializedToken = '';
	try {
		const settings = await userApi.get_user_config();
		if (!isCurrent() || !apply_setting(settings)) return;

		// 在写入 store 前再次确认会话，避免旧请求覆盖新用户的书签。
		const bookmarks = await bookmarkApi.get();
		if (!isCurrent()) return;
		browse.bookmarkList = Array.isArray(bookmarks?.list) ? bookmarks.list : [];
		initializedToken = token;
	} catch (error) {
		if (isCurrent()) console.warn('加载用户设置或书签失败', error);
	}
}

function refreshCompressionOnFocus() {
	if (document.visibilityState === 'visible' && Cookies.getToken()) {
		void refreshReaderCompressionAvailability(true);
	}
}
document.addEventListener('visibilitychange', refreshCompressionOnFocus);
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refreshCompressionOnFocus));

function init_platform() {
	// APK 的 WebView 在页面脚本加载前已设置 User-Agent；javaObj 可能稍后才注入。
	const bridge = (window as typeof window & { javaObj?: { edgeToEdge?: boolean } }).javaObj;
	const userAgent = navigator.userAgent;
	config.android = Boolean(bridge) || userAgent.includes('SmangaAPK');
	// 原生层关闭延伸模式时已经使用 statusBarsPadding，网页不再重复占位。
	config.androidTopSeat = config.android && bridge?.edgeToEdge !== false
		&& !userAgent.includes('SmangaAPKNativeTopInset');
}

/**
 * 设置屏幕尺寸
 */
function set_screen_type() {
	const screen = window.innerWidth || document.documentElement.clientWidth || document.body.scrollWidth;

	if (screen < 390) {
		config.screenType = 'mini';
	} else if (screen < 768) {
		config.screenType = 'small';
	} else if (screen < 1200) {
		config.screenType = 'tablet';
	} else if (screen < 1920) {
		config.screenType = 'middle';
	} else if (screen < 2460) {
		config.screenType = 'large';
	} else if (screen < 4000) {
		config.screenType = '2k';
	} else {
		config.screenType = '4k';
	}

	// 手机横屏宽度会超过 768px，但 UA/WebView 已是移动端，继续使用移动端布局，
	// 避免旋转屏幕时移动端/桌面端布局来回切换并重建首页请求。
	config.isMobile = getNativeEnv().isMobile || screen < 768;
}

function apply_setting(res: unknown) {
	const configValue = normalizeUserConfigPayload(res);
	if (!configValue) return false;

	// 使用数据库用户设置，覆盖当前设置
	Object.assign(userConfig, configValue.userConfig, {
		mobileMangaTitleLines: normalizeMobileMangaTitleLines(configValue.userConfig.mobileMangaTitleLines),
		tagFilterMatchMode: normalizeTagMatchMode(configValue.userConfig.tagFilterMatchMode),
		readImageQuality: readerImagePreference(configValue.userConfig.readImageQuality),
		readImageCustomWidth: readerCustomWidth(configValue.userConfig.readImageCustomWidth),
		readImageCustomQuality: readerCustomQuality(configValue.userConfig.readImageCustomQuality),
	});
	Object.assign(pageSizeConfig, configValue.pageSizeConfig);

	preferencesStore.refreshLegacyValues();
	if (userConfig?.mangaPageSize != 0) {
		browse.mangaListPageSizeCache = preferencesStore.mangaPageSize;
	}
	if (userConfig?.chapterPageSize != 0) {
		browse.chapterListPageSizeCache = preferencesStore.chapterPageSize;
	}

	// 对于功能页面 优先从缓存中加载用户配置
	global_set_json('userConfig', userConfig);
	global_set_json('pageSizeConfig', pageSizeConfig);

	// 设置语言
	preferencesStore.setLanguage(userConfig.language);
	locale.value = userConfig.language;

	// 设置主题
	set_theme(userConfig.theme);

	return true;
}
</script>

<style lang="less">
.main {
	min-height: 100vh;
}
</style>
