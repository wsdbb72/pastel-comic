import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import useBrowseStore from '@/store/browse';
import ThemeLayout from '@/views/layout-wrapper.vue';
import ThemeBridge from '@/views/bridge.vue';
import LegacyReaderBridge from '@/views/legacy-reader-bridge.vue';
import LegacyMangaInfoBridge from '@/views/legacy-manga-info-bridge.vue';
import { url } from '@/api/index';
import { preferencesStore } from '@/store/preferences';
import { sessionStore } from '@/store/session';
import { recoverFromChunkError } from '@/views/resolver';

import NProgress from 'nprogress';
import 'nprogress/nprogress.css';
NProgress.configure({
	easing: 'ease', // 动画方式
	speed: 500, // 递增进度条的速度
	showSpinner: false, // 是否显示加载ico
	trickleSpeed: 200, // 自动递增间隔
	minimum: 0.3, // 初始化时的最小百分比,
});

// 打开进度条
export const start = () => {
	NProgress.start();
};

// 关闭进度条
export const close = () => {
	NProgress.done();
};

// deploy 状态缓存：unknown=尚未确认（网络异常保持此态可恢复），deployed=已部署，undeployed=明确未初始化部署
let deployState: 'unknown' | 'deployed' | 'undeployed' = 'unknown'
let deployRetryAfter = 0

const devRoutes: RouteRecordRaw[] = import.meta.env.DEV
	? [
		// 测试界面
		{
			path: '/test',
			name: 'test',
			meta: { sidebar: false, public: true },
			component: () => import('../views/test/index.vue'),
		},

		// UI 风格预览
		{
			path: '/ui-preview',
			name: 'ui-preview',
			meta: { sidebar: false, title: 'UI Preview', public: true },
			component: () => import('../views/ui-preview/index.vue'),
		},
	]
	: [];

const routes: RouteRecordRaw[] = [
	{
		path: '/init',
		name: 'init',
		meta: { sidebar: false, title: '初始化', public: true },
		component: () => import('../views/theme-a/pages/init.vue'),
	},
	...devRoutes,
	{
		path: '/',
		component: ThemeLayout,
		meta: { sidebar: false },
		children: [
			{ path: '', name: 't-home', component: ThemeBridge, props: { page: 'home' }, meta: { title: '首页' } },
			{ path: 'media', name: 't-media-list', component: ThemeBridge, props: { page: 'media' }, meta: { title: '媒体库' } },
			{ path: 'manga-browser', name: 't-manga-browser', component: ThemeBridge, props: { page: 'manga-browser' }, meta: { title: '目录浏览' } },
			{ path: 'media/:mediaId', name: 't-manga-list', component: ThemeBridge, props: { page: 'manga-list' }, meta: { title: '漫画列表', mobileHeaderActions: 'full' } },
			{ path: 'manga/:mangaId', name: 't-manga-info', component: LegacyMangaInfoBridge, meta: { title: '漫画详情' } },
			{ path: 'manga/:mangaId/chapters', name: 't-chapter-list', component: ThemeBridge, props: { page: 'chapter-list' }, meta: { title: '章节列表' } },
			{ path: 'history', name: 't-history', component: ThemeBridge, props: { page: 'history' }, meta: { title: '历史', mobileHeaderActions: 'full' } },
			{ path: 'bookmark', name: 't-bookmark', component: ThemeBridge, props: { page: 'bookmark' }, meta: { title: '书签', mobileHeaderActions: 'full' } },
			{ path: 'collect', name: 't-collect', component: ThemeBridge, props: { page: 'collect' }, meta: { title: '收藏', mobileHeaderActions: 'full' } },
			{ path: 'download', name: 't-download', component: ThemeBridge, props: { page: 'download' }, meta: { title: '下载', mobileHeaderActions: 'full' } },
			{ path: 'tasks', redirect: { name: 't-download' } },
			{ path: 'search', name: 't-search', component: ThemeBridge, props: { page: 'search' }, meta: { title: '搜索', mobileHeaderActions: 'full' } },
			{ path: 'tags', name: 't-tag-list', component: ThemeBridge, props: { page: 'tag-list' }, meta: { title: '标签', mobileHeaderActions: true } },
			{ path: 'wiki', name: 't-wiki', component: ThemeBridge, props: { page: 'manage-wiki' }, meta: { title: '帮助文档' } },
			{ path: 'ranking', name: 't-ranking', component: ThemeBridge, props: { page: 'ranking' }, meta: { title: '排行榜' } },
			{ path: 'setting/user', name: 't-user-setting', component: ThemeBridge, props: { page: 'user-setting' }, meta: { title: '用户设置' } },
			{ path: 'setting/serve', name: 't-serve-setting', component: ThemeBridge, props: { page: 'serve-setting' }, meta: { title: '服务器设置', onlyAdmin: true } },
			{ path: 'manage', name: 't-manage', component: ThemeBridge, props: { page: 'manage' }, meta: { title: '管理', onlyAdmin: true } },
			{ path: 'manage/users', name: 't-manage-users', component: ThemeBridge, props: { page: 'manage-users' }, meta: { title: '用户管理', onlyAdmin: true } },
			{ path: 'manage/media', name: 't-manage-media', component: ThemeBridge, props: { page: 'manage-media' }, meta: { title: '媒体库管理', onlyAdmin: true } },
			{ path: 'manage/manga', name: 't-manage-manga', component: ThemeBridge, props: { page: 'manage-manga' }, meta: { title: '漫画管理', onlyAdmin: true } },
			{ path: 'manage/chapters', name: 't-manage-chapters', component: ThemeBridge, props: { page: 'manage-chapters' }, meta: { title: '章节管理', onlyAdmin: true } },
			{ path: 'manage/paths', name: 't-manage-paths', component: ThemeBridge, props: { page: 'manage-paths' }, meta: { title: '路径管理', onlyAdmin: true } },
			{ path: 'manage/storage-roots', name: 't-manage-storage-roots', component: ThemeBridge, props: { page: 'manage-storage-roots' }, meta: { title: '存储根管理', onlyAdmin: true } },
			{ path: 'manage/bookmarks', name: 't-manage-bookmarks', component: ThemeBridge, props: { page: 'manage-bookmarks' }, meta: { title: '书签管理', onlyAdmin: true } },
			{ path: 'manage/tags', name: 't-manage-tags', component: ThemeBridge, props: { page: 'manage-tags' }, meta: { title: '标签管理', onlyAdmin: true } },
			{ path: 'manage/compress', name: 't-manage-compress', component: ThemeBridge, props: { page: 'manage-compress' }, meta: { title: '解压管理', onlyAdmin: true } },
			{ path: 'manage/jobs', name: 't-manage-jobs', component: ThemeBridge, props: { page: 'manage-jobs' }, meta: { title: '任务管理', onlyAdmin: true } },
			{ path: 'manage/system-tools', name: 't-manage-system-tools', component: ThemeBridge, props: { page: 'manage-system-tools' }, meta: { title: '系统工具', onlyAdmin: true } },
			{ path: 'manage/sync', name: 't-manage-sync', component: ThemeBridge, props: { page: 'manage-sync' }, meta: { title: '漫画同步', onlyAdmin: true } },
			{ path: 'manage/share', name: 't-manage-share', component: ThemeBridge, props: { page: 'manage-share' }, meta: { title: '漫画分享', onlyAdmin: true } },
			{ path: 'manage/server', name: 't-manage-server', component: ThemeBridge, props: { page: 'manage-server' }, meta: { title: '服务器设置', onlyAdmin: true } },
			{ path: 'manage/log', name: 't-manage-log', component: ThemeBridge, props: { page: 'manage-log' }, meta: { title: '系统日志', onlyAdmin: true } },
			{ path: 'manage/wiki', redirect: { name: 't-wiki' } },
		],
	},
	{
		path: '/login',
		name: 't-login',
		component: ThemeBridge,
		props: { page: 'login' },
		meta: { sidebar: false, title: '登录', public: true },
	},
	{
		path: '/reader/:chapterId',
		name: 't-reader',
		// 主题页面暂时复用成熟的旧阅读器，避免每套皮肤维护一套阅读组件。
		component: LegacyReaderBridge,
		meta: { sidebar: false, title: '阅读' },
	},

	{ path: '/log', redirect: { name: 't-manage-log' } },
	// 404
	{
		path: '/404',
		name: '404',
		meta: { sidebar: false, public: true },
		component: () => import('../views/404/index.vue'),
	},
	{
		path: '/:pathMatch(.*)',
		redirect: '/404',
		meta: { sidebar: false },
	},
];

const router = createRouter({
	history: createWebHistory(),
	routes,
});

router.onError((error) => {
	close()
	recoverFromChunkError(error)
})

router.beforeEach(async (to) => {
	start();

	// 首次导航（或上次网络异常冷却期过后）检查部署状态；
	// 严禁把网络超时/临时 5xx 误标为“未初始化部署”导致已部署站点后续路由锁死跳 /init。
	if (deployState === 'unknown' && Date.now() >= deployRetryAfter) {
		const controller = new AbortController()
		const timeout = window.setTimeout(() => controller.abort(), 5000)
		try {
			const res = await fetch(`${url}/deploy/status`, { signal: controller.signal })
			const json = await res.json()
			if (res.ok && json?.code === 200 && json?.data?.sql) {
				deployState = json.data.sql.deploy ? 'deployed' : 'undeployed'
			} else {
				deployRetryAfter = Date.now() + 8000
			}
		} catch {
			deployRetryAfter = Date.now() + 8000
		} finally {
			window.clearTimeout(timeout)
		}
	}

	// 仅当后端明确返回数据库未初始化部署（deploy=0）时拦截跳 /init
	if (deployState === 'undeployed' && to.path !== '/init') {
		close()
		return '/init'
	}
	const isPublic = Boolean(to.meta.public)
	const onlyAdmin = to.matched.some((record) => Boolean(record.meta.onlyAdmin))
	if (!isPublic || onlyAdmin) {
		sessionStore.hydrate()
		if (!sessionStore.isAuthenticated) {
			close()
			return { name: 't-login' }
		}
		if (onlyAdmin && !sessionStore.isAdmin) {
			close()
			return { name: 't-home' }
		}
	}
});

router.afterEach((to) => {
	close();
	preferencesStore.refreshLegacyValues();
	sessionStore.hydrate();
	const browseStore = useBrowseStore();
	browseStore.route = to;
});

export default router;
