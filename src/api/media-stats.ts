import { ajax } from './index';
import mangaApi from './manga';
import { getServerKey, readScopedCookie } from '@/utils/persistence';

// 简单的缓存机制，缓存5分钟
let cache: any[] | null = null;
let cacheTime: number = 0;
let cacheScope = '';
let pending: Promise<any[]> | null = null;
let pendingScope = '';
let generation = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5分钟
const COUNT_FETCH_CONCURRENCY = 3;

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
	const rawCount = item?.mangaCount ?? item?._count?.mangas ?? item?.count;
	const mangaCount = rawCount === undefined || rawCount === null || rawCount === '' || Number.isNaN(Number(rawCount))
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

function currentScope() {
	return `${getServerKey()}|${readScopedCookie('userId')}`;
}

async function fetchMediaList(): Promise<any[]> {
	// ajax 的响应拦截器返回后端响应体（通常为 { code, list, count }），
	// 不能只读 mediaRes.data.list，否则真实环境会永远得到空数组。
	const res = await ajax.get('media', { params: { page: 1, pageSize: 999 } });
	return pickList(res?.data).map(normalizeMedia);
}

async function mapWithConcurrency<T, R>(list: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
	const results = new Array<R>(list.length);
	let cursor = 0;
	const runners = Array.from({ length: Math.min(Math.max(1, limit), list.length) }, async () => {
		while (cursor < list.length) {
			const index = cursor++;
			results[index] = await worker(list[index]);
		}
	});
	await Promise.all(runners);
	return results;
}

async function fetchOnce(scope: string, epoch: number): Promise<any[]> {
	const listFromServer = await fetchMediaList();

	// 后端 /media 已返回每个媒体库的 mangaCount；仅在缺失时才补查单个媒体库数量，
	// 并限制并发，避免登录后首页首屏瞬间并发几十条 /manga 查询挤占连接池/超时。
	const needsCount = listFromServer.filter((media: any) => media.mangaCount === null && media.mediaId > 0);
	const counts = new Map<number, number>();
	if (needsCount.length) {
		await mapWithConcurrency(needsCount, COUNT_FETCH_CONCURRENCY, async (media: any) => {
			try {
				const mangaRes = await mangaApi.get(media.mediaId, 1, 1);
				counts.set(media.mediaId, pickCount(mangaRes, 0));
			} catch {
				counts.set(media.mediaId, 0);
			}
			return null;
		});
	}

	const mediaWithCounts = listFromServer.map((media: any) => ({
		...media,
		mangaCount: media.mangaCount === null ? (counts.get(media.mediaId) ?? 0) : media.mangaCount,
	}));

	// 仅缓存当前登录作用域的有效非空结果，避免登录/网络抖动返回空数组后被缓存 5 分钟。
	if (epoch === generation && mediaWithCounts.length > 0 && scope === currentScope()) {
		cache = mediaWithCounts;
		cacheTime = Date.now();
		cacheScope = scope;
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
			const scope = currentScope();
			if (cache && cacheScope !== scope) {
				cache = null;
				cacheTime = 0;
			}
			if (cache && cache.length > 0 && now - cacheTime < CACHE_DURATION) {
				return cache;
			}
			if (pending && pendingScope === scope) return await pending;

			const epoch = ++generation;
			const request = fetchOnce(scope, epoch);
			pending = request;
			pendingScope = scope;
			try {
				return await request;
			} finally {
				if (pending === request) {
					pending = null;
					pendingScope = '';
				}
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
		generation++;
		cache = null;
		cacheTime = 0;
		cacheScope = '';
		pending = null;
		pendingScope = '';
	},
};

export default mediaStatsApi;
