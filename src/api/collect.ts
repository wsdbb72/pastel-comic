import {ajax} from './index';
import type { BatchRow } from '@/views/composables/use-batch-selection';

type MangaCollectionListener = (mangaId: number, collected: boolean) => void;
type ChapterCollectionListener = (chapterId: number, collected: boolean) => void;
const mangaCollectionListeners = new Set<MangaCollectionListener>();
const chapterCollectionListeners = new Set<ChapterCollectionListener>();

function notifyMangaCollectionChanged(mangaId: number, collected: boolean) {
	for (const listener of mangaCollectionListeners) {
		listener(mangaId, collected);
	}
}

function notifyChapterCollectionChanged(chapterId: number, collected: boolean) {
	for (const listener of chapterCollectionListeners) {
		listener(chapterId, collected);
	}
}

function ensureSuccess(response: any, fallback = '收藏操作失败，请稍后重试') {
	if (Number(response?.code) !== 200) {
		throw new Error(response?.message || fallback);
	}
	return response;
}

function resolveCollectTarget(collectType: string | undefined, row: any): { type: 'manga' | 'chapter'; id: number } | null {
	const type = collectType === 'chapter' ? 'chapter' : 'manga';
	if (type === 'chapter') {
		const chapterId = Number(row?.chapterId);
		return Number.isSafeInteger(chapterId) && chapterId > 0 ? { type, id: chapterId } : null;
	}
	const mangaId = Number(row?.mangaId);
	return Number.isSafeInteger(mangaId) && mangaId > 0 ? { type, id: mangaId } : null;
}

const collectApi = {
	async get_all() {
		const http = await ajax.get('collect', { params: { summary: true } });
		return http.data;
	},

	async get(mangaType: string, page: number, pageSize: number, order: string, signal?: AbortSignal) {
		const http = await ajax.get(`collect-${mangaType}`, {
			params: {page, pageSize, order},
			signal,
		});

		const response = http.data;

		return response;
	},
	/**
	 * @description: 查询漫画/章节 是否收藏
	 * @param {string} collectType
	 * @param {number} targetId
	 * @return {*}
	 */
	async is_collect(collectType: string, targetId: number) {
		const http = await ajax.get(`${collectType}-iscollect/${targetId}`, {
			params: {
				collectType,
				targetId,
			},
		});
		const response = http.data;
		return response.data;
	},
	/**
	 * @description: 移除漫画/章节 收藏
	 * @param {string} collectType
	 * @param {number} targetId
	 * @return {*}
	 */
	async remove_collect(collectType: string, targetId: number) {
		const res = ajax.delete(`collect-${collectType}/${targetId}`);
		const response = (await res).data;
		ensureSuccess(response, '取消收藏失败');
		if (collectType === 'manga') {
			notifyMangaCollectionChanged(targetId, false);
		} else if (collectType === 'chapter') {
			notifyChapterCollectionChanged(targetId, false);
		}
		return response;
	},

	async batch_remove(entries: [number, BatchRow][]) {
		const http = await ajax.post('collect/batch-delete', { collectIds: entries.map(([id]) => id) });
		const response = http.data;
		ensureSuccess(response, '批量取消收藏失败');
		for (const [, row] of entries) {
			const target = resolveCollectTarget((row as any)?.collectType, row);
			if (!target) continue;
			if (target.type === 'chapter') notifyChapterCollectionChanged(target.id, false);
			else notifyMangaCollectionChanged(target.id, false);
		}
		return response.data?.count || 0;
	},
	/**
	 * @description: 新增收藏
	 * @param {any} data
	 * @return {*}
	 */
	async add_collect(data: any) {
		const collectType = data.collectType === 'chapter' ? 'chapter' : 'manga';
		const targetId = Number(collectType === 'chapter' ? (data.chapterId ?? data.mangaId) : data.mangaId);
		if (!Number.isSafeInteger(targetId) || targetId <= 0) throw new Error('无效的收藏目标');
		const http = await ajax.post(
			`collect-${collectType}/${targetId}`,
			{ ...data, collectType, mangaId: Number(data.mangaId) || targetId }
		);
		const response = http.data;
		ensureSuccess(response, '收藏失败');
		if (collectType === 'chapter') {
			notifyChapterCollectionChanged(targetId, true);
		} else {
			notifyMangaCollectionChanged(Number(data.mangaId), true);
		}
		return response.data;
	},

	/**
	 * @description: 新增收藏
	 * @param {any} data
	 * @return {*}
	 */
	async add_chapter_collect(collectType: string, chapterId: number, data: any) {
		const http = await ajax.post(
			`collect-${collectType}/${chapterId}`,
			data
		);
		const response = http.data;
		ensureSuccess(response, '收藏章节失败');
		notifyChapterCollectionChanged(chapterId, true);
		return response.data;
	},

	on_manga_collection_changed(listener: MangaCollectionListener) {
		mangaCollectionListeners.add(listener);
		return () => mangaCollectionListeners.delete(listener);
	},

	on_chapter_collection_changed(listener: ChapterCollectionListener) {
		chapterCollectionListeners.add(listener);
		return () => chapterCollectionListeners.delete(listener);
	},
};

export default collectApi;
