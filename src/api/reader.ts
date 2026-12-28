import { ajax, url as apiBaseUrl } from '@/api';

export type ReaderStreamFormat = 'webp' | 'jpeg' | 'original';
export type ReaderManifestStatus = 'compressed' | 'compressing' | 'uncompressed' | 'failed';
export type ReaderManifestSource = 'directory' | 'zip' | 'archive' | 'pdf';

export interface ReaderManifestPage {
	page: number;
	url: string;
}

export interface ReaderManifest {
	chapterId: number;
	mangaId: number;
	mediaId: number;
	chapterName: string;
	mangaName: string | null;
	chapterType: string;
	pageCount: number;
	complete: boolean;
	status: ReaderManifestStatus;
	source: ReaderManifestSource;
	pages: ReaderManifestPage[];
}

export interface ReaderPageUrlOptions {
	format?: ReaderStreamFormat;
	width?: number;
	quality?: number;
	version?: string | number;
}

export class ReaderApiError extends Error {
	status: number;
	retryAfterSeconds?: number;

	constructor(message: string, status = 0, retryAfterSeconds?: number) {
		super(message);
		this.name = 'ReaderApiError';
		this.status = status;
		this.retryAfterSeconds = retryAfterSeconds;
	}
}

/** 浏览器只保存 HttpOnly 会话 Cookie，前端仅记录到期时间用于提前续期。 */
let sessionExpiresAt = 0;
let sessionRequest: { controller: AbortController; promise: Promise<void> } | null = null;
let pendingDestroy: Promise<unknown> | null = null;

function readApiPayload(payload: any) {
	if (!payload || typeof payload !== 'object') return null;
	return payload as { code?: number; message?: string; data?: any };
}

function extractError(error: any, fallback: string): ReaderApiError {
	const response = error?.response;
	const payload = readApiPayload(response?.data);
	const status = Number(response?.status) || 0;
	const retryAfter = Number(response?.headers?.['retry-after']);
	return new ReaderApiError(
		payload?.message || error?.message || fallback,
		status,
		Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
	);
}

function normalizeExpiresAt(value: unknown): number {
	const numeric = Number(value);
	if (!Number.isFinite(numeric) || numeric <= 0) return Date.now() + 6 * 24 * 60 * 60 * 1000;
	return numeric < 1e12 ? numeric * 1000 : numeric;
}

export function resetReaderSessionCache() {
	sessionExpiresAt = 0;
	sessionRequest?.controller.abort();
	sessionRequest = null;
}

async function requestReaderSession(signal: AbortSignal) {
	// 快速切号时先等上个账号的 DELETE 完成，避免它清掉新签发的 Cookie。
	if (pendingDestroy) await pendingDestroy;
	const response = await ajax.post('reader/session', undefined, { signal }).catch((error) => {
		throw extractError(error, '阅读器会话创建失败');
	});
	const payload = readApiPayload(response.data);
	if (Number(payload?.code) !== 200) {
		throw new ReaderApiError(payload?.message || '阅读器会话创建失败', Number(payload?.code) || 0);
	}
	if (!signal.aborted) sessionExpiresAt = normalizeExpiresAt(payload?.data?.expiresAt);
}

/** 用当前登录 token 换取同源 HttpOnly 阅读器会话；并发调用共享同一次请求。 */
export function ensureReaderSession({ force = false }: { force?: boolean } = {}): Promise<void> {
	if (force) resetReaderSessionCache();
	if (sessionExpiresAt > Date.now() + 30_000) return Promise.resolve();
	if (sessionRequest) return sessionRequest.promise;

	const controller = new AbortController();
	const promise = requestReaderSession(controller.signal).finally(() => {
		if (sessionRequest?.controller === controller) sessionRequest = null;
	});
	sessionRequest = { controller, promise };
	return promise;
}

/** 退出登录或会话失效时清除服务端 Cookie，不阻塞调用方。 */
export async function destroyReaderSession() {
	resetReaderSessionCache();
	pendingDestroy ??= ajax.delete('reader/session')
		.catch(() => { /* Cookie 清理失败不影响页面退出流程。 */ })
		.finally(() => { pendingDestroy = null; });
	await pendingDestroy;
}

export async function getReaderManifest(chapterId: number, signal?: AbortSignal): Promise<ReaderManifest> {
	try {
		const response = await ajax.get(`reader/chapter/${chapterId}/manifest`, { signal, timeout: 20_000 });
		const payload = readApiPayload(response.data);
		if (Number(payload?.code) !== 200 || !payload?.data) {
			throw new ReaderApiError(payload?.message || '章节信息加载失败', Number(payload?.code) || 0);
		}
		const manifest = payload.data as ReaderManifest;
		return {
			...manifest,
			chapterId: Number(manifest.chapterId) || chapterId,
			pageCount: Math.max(0, Number(manifest.pageCount) || 0),
			pages: Array.isArray(manifest.pages) ? manifest.pages : [],
		};
	} catch (error) {
		if (error instanceof ReaderApiError) throw error;
		throw extractError(error, '章节信息加载失败');
	}
}

export function normalizeReaderBaseUrl(base = apiBaseUrl): string {
	const normalized = String(base ?? '').trim();
	if (!normalized) return '';
	return normalized.replace(/\/+$/, '');
}

/**
 * 生成同源 Cookie 授权页地址；地址中绝不包含登录 token。
 */
export function buildReaderPageUrl(base: string, chapterId: number, page: number, options: ReaderPageUrlOptions = {}): string {
	const root = normalizeReaderBaseUrl(base);
	const query: string[] = [];
	const format = options.format || 'original';
	if (format !== 'original') query.push(`format=${format === 'jpeg' ? 'jpeg' : 'webp'}`);
	if (Number.isFinite(options.width) && Number(options.width) > 0) {
		query.push(`width=${Math.round(Number(options.width))}`);
	}
	if (Number.isFinite(options.quality) && Number(options.quality) > 0) {
		query.push(`quality=${Math.round(Number(options.quality))}`);
	}
	if (options.version !== undefined && options.version !== null && String(options.version) !== '') {
		query.push(`v=${encodeURIComponent(String(options.version))}`);
	}
	const suffix = query.length ? `?${query.join('&')}` : '';
	return `${root}/reader/chapter/${Math.max(1, Math.floor(chapterId))}/page/${Math.max(1, Math.floor(page))}${suffix}`;
}

export function readerPageUrl(chapterId: number, page: number, options: ReaderPageUrlOptions = {}): string {
	return buildReaderPageUrl(apiBaseUrl, chapterId, page, options);
}

export default {
	ensureReaderSession,
	destroyReaderSession,
	getReaderManifest,
	readerPageUrl,
};
