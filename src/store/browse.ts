import bookmarkApi from '@/api/bookmark';
import { bookmarkType } from '@/type/bookmark';
import { defineStore } from 'pinia';
import { chapterType } from '@/type/chapter';
import chapterApi from '@/api/chapter';
import historyApi from '@/api/history';
import latestApi from '@/api/latest';
import { screenType } from '@/type/store';
import { config, userConfig } from '@/store';
import { mangaPageSize, chapterPageSize, manageListPageSizes } from '@/store/page-size';
import { ObjectFit } from '@/type/store';
import { mangaType } from '@/type/manga';
import { RouteLocationNormalizedLoaded } from 'vue-router';
import { preferencesStore } from '@/store/preferences';
import { useReaderUiStore } from '@/store/reader';
import { localStorageCache } from '@/utils/persistence';

type LatestProgress = Parameters<typeof latestApi.add>[0];
let latestSaveTimer: ReturnType<typeof setTimeout> | undefined;
let latestSavePending: LatestProgress | null = null;

function modePageCount(sourceCount: number, mode: string) {
	if (mode === 'double') return Math.ceil(sourceCount / 2);
	if (mode === 'half') return sourceCount * 2;
	return sourceCount;
}

interface ProgressSource {
	mangaId: number;
	chapterId: number;
	page: number;
	pageCount: number;
	browseType: string;
	imagePathList: string[];
}

function snapshotProgress(state: ProgressSource, lastImageShown: boolean): LatestProgress | null {
	const mangaId = Number(state.mangaId);
	const chapterId = Number(state.chapterId);
	const page = Number(state.page);
	const available = Number(state.pageCount);
	if (!state.imagePathList.length || ![mangaId, chapterId, page, available].every(value => Number.isFinite(value) && value > 0)) return null;
	// 解压初期可能只返回第一张图，临时列表的末页不能算作整章读完。
	const manifest = useReaderUiStore().manifest;
	const partial = manifest?.chapterId === chapterId && !manifest.complete && manifest.pageCount > state.imagePathList.length;
	const count = partial ? modePageCount(manifest.pageCount, state.browseType) : available;
	const finish = !partial && (lastImageShown || page >= count);
	// 普通章节刚打开时保留原进度，单页章节或已完整显示的短章仍需记录完结。
	if (page === 1 && !finish) return null;
	return { mangaId, chapterId, page, count, finish };
}

/**
 * 共用阅读器的状态，以及阅读内容组件仍依赖的兼容字段。
 *
 * 维护边界：
 * - 阅读内容与阅读器控件共用这里的页码、图片列表和阅读事件。
 * - 列表页的分页状态由 src/views/stores/list-state.ts 按业务上下文维护。
 *
 * 等旧阅读内容组件不再复用后，再将阅读器状态整体迁出；迁移前不要维护两套
 * page/imagePathList/readerActionTick，以免出现双向同步和页码覆盖问题。
 */
const useBrowseStore = defineStore('browse', {
	state: () => ({
		pulling: false,
		// 旧版列表位置缓存。当前列表页使用 theme-list-state。
		mangaListPage: 1,
		mangaListPageSizeCache: 0,
		chapterListPage: 1,
		chapterListPageSizeCache: 0,
		manageListPage: 1,
		manageListPageSizeCache: 0,
		browseType: 'flow',
		mediaId: -1,
		mangaId: -1,
		chapterId: -1,
		manga: <mangaType>{},
		chapter: <chapterType>{},
		pdfPath: '',
		// 旧阅读器会话状态；新主题仅可通过 legacy reader 兼容层间接使用。
		// 当前页码
		page: 1,
		// 模式切换前的精确位置，以半页为单位，切章时清空。
		modeAnchorHalfPage: 0,
		// 当前图片路径 用于书签 与 下载图片
		pageImage: '',
		// 获取书签列表
		bookmarkList: <bookmarkType[]>[],
		// 章节列表
		chapterList: <chapterType[]>[],
		// 图片路径列表
		imagePathList: <string[]>[],
		// 图片文件列表
		imageFileList: <string[]>[],
		/**
		 * 用于存储上一个有效的 pageCount
		 * 条漫跳页的过程中 pageCount 的变化到导致闪烁
		 * 如果在跳页的过程中 pageCount 为 0 则使 pageCount 保持上一个有效值
		 */
		lastPageCount: 0,
		useAutoViewWidth: true,
		viewWidthValue: 50,
		dialogViewWidth: false,
		imageLoaded: false,
		// 排序方式
		mangaOrder: 'chapterUpdateDesc',
		chapterOrder: 'number',
		route: <RouteLocationNormalizedLoaded | null>null,
		// 阅读器操作触发计数器(control-panel 与阅读器视图之间的解耦通道)
		// 视图 watch 对应计数器,每次 +1 视图执行本地对应逻辑
		readerActionTick: {
			download: 0,
			jumpPage: 0,
			jumpToPage: 0,
			setImageWidth: 0,
			toggleDirection: 0,
			toggleRemoveFirst: 0,
			changeChapter: 0,
			beforeChapter: 0,
			nextChapter: 0,
		} as Record<string, number>,
		// 阅读器状态镜像(供 control-panel 直接读取显示)
		readerFlags: {
			direction: false, // double 模式的翻页方向
			removeFirst: false, // double 模式是否移除首张
		},
		// 章节切换目标(配合 changeChapter tick 使用)
		pendingChangeChapterId: 0,
		// 跳页目标页码(配合 jumpToPage tick 使用)
		pendingJumpPage: 0,
	}),
	getters: {
		orderBy: (state) => {
			const mangaOrderBy = userConfig.order;
			const chapterOrderBy = userConfig.chapterOrder;
			const routeName = state.route?.name;

			switch (routeName) {
				case 'manga-info':
				case 't-manga-info':
					return chapterOrderBy;
				case 'chapter-list':
				case 't-chapter-list':
					return chapterOrderBy;
				case 'bookmark':
				case 't-bookmark':
					return chapterOrderBy;
				default:
					return mangaOrderBy;
			}
		},
		/**
		 * @description: 当前章节
		 * @return {*}
		 */
		currentChapter: (state) => {
			return state.chapterList.find((chapter) => chapter.chapterId === state.chapterId);
		},
		/**
		 * 当前章节坐标
		 * @param state 
		 * @returns 
		 */
		currentChapterIndex: (state) => {
			return state.chapterList.findIndex((chapter) => chapter.chapterId === state.chapterId);
		},
		/**
		 * 页码总数
		 * @param state 
		 * @returns 
		 */
		pageCount: (state) => {
			if (state.browseType === 'double') {
				const length = state.imagePathList.length;
				if (length <= 0) return 0;
				return state.readerFlags.removeFirst ? Math.floor(length / 2) + 1 : Math.ceil(length / 2);
			}
			if (state.browseType === 'flow') {
				const length = state.imagePathList.length;
				if (length === 0) {
					return state.lastPageCount;
				} else {
					state.lastPageCount = length;
				}
			}

			return modePageCount(state.imagePathList.length, state.browseType);
		},

		/** 书签和模式切换共用从 1 起算的原图页码，双页取跨页中的第一张。 */
		sourcePage: (state) => {
			const page = Math.max(1, Math.floor(Number(state.page) || 1));
			if (state.browseType === 'double') {
				return state.readerFlags.removeFirst ? (page <= 1 ? 1 : (page - 1) * 2) : page * 2 - 1;
			}
			if (state.browseType === 'half') return Math.ceil(page / 2);
			return page;
		},

		currentBookmark(): bookmarkType | undefined {
			return this.bookmarkList.find(bookmark =>
				Number(bookmark.chapterId) === Number(this.chapterId) && Number(bookmark.page) === this.sourcePage);
		},

		bookmarkShow(): boolean {
			return Boolean(this.currentBookmark);
		},

		flowViewStyle: (state) => {
			if (state.useAutoViewWidth) {
				return { width: 'auto' };
			} else {
				return { width: state.viewWidthValue + '%' };
			}
		},

		singleViewStyle: (state) => {
			if (state.useAutoViewWidth) {
				return { width: 'auto' };
			} else {
				return { width: state.viewWidthValue + '%', maxWidth: 'none', maxHeight: 'none', 'object-fit': 'cover' as ObjectFit };
			}
		},

		doubleViewStyle: (state) => {
			if (state.useAutoViewWidth) {
				return { width: 'auto' };
			} else {
				return { width: state.viewWidthValue / 2 + '%', maxWidth: 'none', maxHeight: 'none', 'object-fit': 'cover' as ObjectFit };
			}
		},

		viewWidth: (state) => {
			if (state.useAutoViewWidth) {
				return 'auto';
			} else {
				return state.viewWidthValue + '%';
			}
		},
		mangaListPageSize: (state) => {
			if (preferencesStore.mangaPageSize) {
				return preferencesStore.mangaPageSize;
			}

			// 获取页面尺寸类型
			const screen: screenType = config.screenType;
			if (state.mangaListPageSizeCache === 0) {
				return mangaPageSize[screen][0];
			} else {
				return state.mangaListPageSizeCache;
			}
		},
		mangaListPageSizes: (state) => {
			if (preferencesStore.mangaPageSize) {
				return [preferencesStore.mangaPageSize];
			}

			// 获取页面尺寸类型
			const screen: screenType = config.screenType;
			return mangaPageSize[screen];
		},
		chapterListPageSize: (state) => {
			if (preferencesStore.chapterPageSize) {
				return preferencesStore.chapterPageSize;
			}

			const screen: screenType = config.screenType;
			if (state.chapterListPageSizeCache === 0) {
				return chapterPageSize[screen][0];
			} else {
				return state.chapterListPageSizeCache;
			}
		},
		chapterListPageSizes: (state) => {
			if (preferencesStore.chapterPageSize) {
				return [preferencesStore.chapterPageSize];
			}

			const screen: screenType = config.screenType;
			return chapterPageSize[screen];
		},
		manageListPageSize: (state) => {
			if (state.manageListPageSizeCache === 0) {
				return manageListPageSizes[0];
			} else {
				return state.manageListPageSizeCache;
			}
		}
	},
	actions: {
		/**
		 * @description: 保存书签
		 * @return {*}
		 */
		async toggle_bookmark() {
			const bookmark = this.currentBookmark;
			if (bookmark) {
				await bookmarkApi.delete(bookmark.bookmarkId);
			} else {
				const page = this.sourcePage;
				let pageImage = this.pageImage;
				if (!pageImage) {
					const index = page - 1;
					pageImage = this.imagePathList?.[index] || '';
				}
				if (!pageImage) return;
				this.pageImage = pageImage;
				// 添加书签
				await bookmarkApi.add({
					page: page,
					pageImage: pageImage,
					browseType: this.browseType,
					mediaId: this.mediaId,
					mangaId: this.mangaId,
					chapterId: this.chapterId,
				});
			}

			// 更新书签状态
			await this.load_bookmark_list();
		},

		/**
		 * @description: 更新书签列表
		 */
		async load_bookmark_list() {
			this.bookmarkList = (await bookmarkApi.get())?.list || [];
		},

		/**
		 * @description: 加载章节列表
		 * @return {*}
		 */
		async load_chapter_list() {
			this.chapterList = (await chapterApi.get({ mangaId: this.mangaId })).list;
		},

		/**
		 * @description: 读取路由参数
		 * @param {*} route
		 * @return {*}
		 */
		load_route_params(route: any) {
			if (!route) return;
			// 主题阅读器沿用旧阅读内容，但模式存放在 query 中，避免与 /reader 路由名耦合。
			this.browseType = route.name === 't-reader' ? String(route.query.readerMode || 'flow') : route.name;
			this.mediaId = Number(route.query.mediaId);
			this.mangaId = Number(route.query.mangaId);
			// 主题阅读器的章节 ID 本来就在路径参数中。query 只用于兼容旧阅读器，
			// 路由归一化尚未完成时必须回退到 params，避免 latest 请求把 NaN 序列化成 null。
			const queryChapterId = Number(route.query.chapterId);
			const pathChapterId = Number(route.params?.chapterId);
			this.chapterId = queryChapterId > 0 ? queryChapterId : pathChapterId;
		},

		/**
		 * @description: 保存历史记录
		 */
		async save_history() {
			await historyApi.add({
				mediaId: this.mediaId,
				mangaId: this.mangaId,
				chapterId: this.chapterId
			});
		},

		/**
		 * @description: 保存最近阅读
		 */
		async save_latest(lastImageShown: boolean = false) {
			const progress = snapshotProgress(this, lastImageShown);
			if (progress) await latestApi.add(progress);
		},

		/**
		 * 防抖保存最近阅读进度：连续翻页时只保留最后一次进度，并在空闲 650ms 后同步。
		 */
		schedule_save_latest(lastImageShown: boolean = false) {
			const progress = snapshotProgress(this, lastImageShown);
			if (!progress) return;
			if (latestSavePending) {
				if (latestSavePending.mangaId !== progress.mangaId || latestSavePending.chapterId !== progress.chapterId) {
					void this.flush_save_latest();
				} else {
					progress.finish ||= latestSavePending.finish;
				}
			}
			latestSavePending = progress;
			if (latestSaveTimer) clearTimeout(latestSaveTimer);
			latestSaveTimer = setTimeout(() => void this.flush_save_latest(), 650);
		},

		async flush_save_latest() {
			if (latestSaveTimer) {
				clearTimeout(latestSaveTimer);
				latestSaveTimer = undefined;
			}
			const pending = latestSavePending;
			latestSavePending = null;
			if (!pending) return;
			try {
				await latestApi.add(pending);
			} catch { /* ignore */ }
		},

		set_view_width(browseType: string) {
			const varName = `${browseType}ViewWidthValue`;
			if (this.useAutoViewWidth) {
				localStorageCache.set(varName, 'auto');
			} else {
				localStorageCache.set(varName, this.viewWidthValue.toString());
			}

			this.dialogViewWidth = false;
		},

		load_view_width(browseType: string) {
			const varName = `${browseType}ViewWidthValue`;
			const viewWidthValue = localStorageCache.get(varName);

			if (!viewWidthValue || viewWidthValue === 'auto') {
				this.useAutoViewWidth = true;
			} else {
				this.useAutoViewWidth = false;
				this.viewWidthValue = Number(viewWidthValue);
			}
		},

		/**
		 * @description: 阅读器操作触发器
		 * control-panel 调用 → 视图 watch 计数器 → 视图执行本地实现
		 */
		trigger_reader_action(action: 'download' | 'jumpPage' | 'setImageWidth' | 'toggleDirection' | 'toggleRemoveFirst' | 'beforeChapter' | 'nextChapter') {
			this.readerActionTick[action] = (this.readerActionTick[action] || 0) + 1;
		},

		/**
		 * @description: 切换章节触发器
		 * control-panel 传入目标 chapterId → 视图执行 change_chapter
		 */
		trigger_change_chapter(chapterId: number) {
			this.pendingChangeChapterId = chapterId;
			this.readerActionTick.changeChapter = (this.readerActionTick.changeChapter || 0) + 1;
		},

		/**
		 * @description: 跳页触发器
		 * control-panel 传入目标页码 → 视图执行本地跳页实现(jump_page/page_change)
		 */
		trigger_jump_to_page(page: number) {
			this.pendingJumpPage = page;
			this.readerActionTick.jumpToPage = (this.readerActionTick.jumpToPage || 0) + 1;
		}
	},
});

export default useBrowseStore;
