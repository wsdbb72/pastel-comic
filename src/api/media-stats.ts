import { ajax } from './index';
import mangaApi from './manga';

// 简单的缓存机制，缓存5分钟
let cache: any[] | null = null;
let cacheTime: number = 0;
let pending: Promise<any[]> | null = null;
const CACHE_DURATION = 5 * 60 * 1000; // 5分钟

/**
 * 兼容后端不同包装层级的列表返回：
 * 顶层 { list } / { records }，或包在 data 中的 { data: { list } }。
 */
function pickList(payload: any): any[] {
	if (!payload) return [];
	if (Array.isArray(payload)) return payload;
	if (Array.isArray(payload.list)) return payload.list;
	if (Array.isArray(payload.records)) return payload.records;
	if (Array.isArray(payload.rows)) return payload.rows;
	if (payload.data && Array.isArray(payload.data.list)) return payload.data.list;
	if (payload.data && Array.isArray(payload.data.records)) return payload.data.records;
	if (payload.data && Array.isArray(payload.data.rows)) return payload.data.rows;
	if (payload.data && Array.isArray(payload.data.data?.list)) return payload.data.data.list;
	return [];
}

function pickCount(payload: any, fallback = 0): number {
	if (Array.isArray(payload)) return payload.length;
	const raw = payload?.count ?? payload?.total ?? payload?.data?.count ?? payload?.data?.total;
	const value = Number(raw);
	return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function normalizeMedia(item: any): any {
	const mediaId = Number(item?.mediaId ?? item?.id ?? 0) || 0;
	const mediaName = String(item?.mediaName ?? item?.name ?? (mediaId ? `媒体库 ${mediaId}` : ''));
	const rawCount = item?.mangaCount ?? item?.count;
	const mangaCount = rawCount === undefined || rawCount === null || Number.isNaN(Number(rawCount))
		? null
		: Number(rawCount);
	return {
		...item,
		mediaId,
		mediaName,
		mediaPath: String(item?.mediaPath ?? item?.path ?? ''),
		mangaCount,
	};
}

async function fetchMediaList(): Promise<any[]> {
	// ajax 的响应拦截器返回后端响应体（通常为 { code, list, count }），
	// 不能只读 mediaRes.data.list，否则真实环境会永远得到空数组。
	const res = await ajax.get('media', { params: { page: 1, pageSize: 999 } });
	return pickList(res?.data).map(normalizeMedia);
}

async function fetchOnce(): Promise<any[]> {
	const mediaList = await fetchMediaList();

	const mediaWithCounts = await Promise.all(
		mediaList
			.filter((media: any) => Number.isFinite(media.mediaId) && media.mediaId > 0)
			.map(async (media: any) => {
				try {
					const mangaRes = await mangaApi.get(media.mediaId, 1, 1);
					const count = pickCount(mangaRes, media.mangaCount ?? 0);
					return {
						...media,
						mangaCount: count,
					};
				} catch {
					return {
						...media,
						mangaCount: media.mangaCount ?? 0,
					};
				}
			})
	);

	// 仅缓存有效的非空结果，避免登录/网络抖动返回空数组后被缓存 5 分钟。
	if (mediaWithCounts.length > 0) {
		cache = mediaWithCounts;
		cacheTime = Date.now();
	}

	return mediaWithCounts;
}

const mediaStatsApi = {
	/**
	 * @description: 获取媒体库列表及其漫画数量
	 * @return {*}
	 */
	async getMediaWithCounts() {
		try {
			const now = Date.now();
			if (cache && cache.length > 0 && now - cacheTime < CACHE_DURATION) {
				return cache;
			}
			if (pending) return await pending;

			pending = fetchOnce();
			try {
				return await pending;
			} finally {
				pending = null;
			}
		} catch (e) {
			console.error('获取媒体库漫画数量失败:', e);
			return [];
		}
	},

	/**
	 * @description: 清除缓存
	 * @return {*}
	 */
	clearCache() {
		cache = null;
		cacheTime = 0;
		pending = null;
	},
};

export default mediaStatsApi;
