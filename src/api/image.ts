import Axios, {type AxiosResponse} from 'axios';
import {watch} from 'vue';
import {url, ajax} from '@/api';
import {Cookies} from '@/utils';
import useImageStore from '@/store/image';
import {userConfig} from '@/store';
import pinia from '@/store/pinia';
import {
	createAbortError,
	isAbortError,
	RequestScheduler,
	type ScheduledTaskHandle,
} from '@/utils/request-scheduler';
import placeholder from '@/assets/s-blue-high.png';
import { coverCompressionSignature } from '@/utils/cover-compression';
import type { ReaderImageOptions, ReaderImageProfile } from '@/utils/reader-image-quality';

class EmptyImageError extends Error {}

const img = Axios.create({
	baseURL: url + '/image',
	timeout: 15 * 1000,
	method: 'post',
	responseType: 'blob',
	params: {},
	headers: {
		'Content-Type': 'application/json; charset=UTF-8',
	},
	transformRequest: [
		(data, headers) => {
			headers['token'] = Cookies.getToken();
			const timestamp = new Date().getTime();
			data = data || {};
			data = Object.assign(data, {timestamp});
			return JSON.stringify(data);
		},
	],
	transformResponse: [
		function (data, _headers, status) {
			if (status && status >= 400) return data;
			if (!(data instanceof Blob) || data.size === 0) {
				throw new EmptyImageError('图片响应为空或无效');
			}
			return data;
		},
	],
});

const imageCache = useImageStore(pinia);

function imageSource(response: AxiosResponse<Blob>, key?: string, signal?: AbortSignal) {
	if (signal?.aborted) throw createAbortError();
	if (key && response.headers['x-cover-cache'] !== 'stale') {
		return imageCache.set(key, response.data, Number(userConfig.imageCacheLimit) || 0);
	}

	// 未缓存的图片也会被多个调用方共用。返回随引用释放的 Data URL，避免悬空的 Object URL。
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		const abort = () => reader.abort();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error);
		reader.onabort = () => reject(createAbortError());
		reader.onloadend = () => signal?.removeEventListener('abort', abort);
		signal?.addEventListener('abort', abort, {once: true});
		reader.readAsDataURL(response.data);
	});
}

interface ImageGetOptions {
	file: string;
	profile?: ReaderImageProfile;
	width?: number;
	quality?: number;
	saveCache?: boolean;
	again?: boolean;
	priority?: number;
	signal?: AbortSignal;
}

interface CoverGetOptions extends Omit<ImageGetOptions, 'file' | 'profile'> {
	kind: 'manga' | 'chapter' | 'meta';
	id?: number | string;
	file?: string;
	version?: string;
	cacheOnly?: boolean;
}

interface ChapterImageRequest {
	page: number;
	chapterId: number;
	mangaId: number;
}

interface PendingImageRequest {
	file: string;
	saveCache: boolean;
	maxAttempts: number;
	priority: number;
	consumers: Set<symbol>;
	handle: ScheduledTaskHandle<string>;
}

const imageScheduler = new RequestScheduler(
	Number(userConfig.loadCoverConcurrency) || 1
);
const pendingImages = new Map<string, PendingImageRequest>();

watch(
	() => userConfig.loadCoverConcurrency,
	(concurrency) => imageScheduler.setConcurrency(Number(concurrency)),
	{immediate: true}
);

function waitForRetry(signal: AbortSignal, duration = 200) {
	return new Promise<void>((resolve, reject) => {
		if (signal.aborted) {
			reject(createAbortError());
			return;
		}

		const abort = () => {
			window.clearTimeout(timer);
			reject(createAbortError());
		};
		const timer = window.setTimeout(() => {
			signal.removeEventListener('abort', abort);
			resolve();
		}, duration);
		signal.addEventListener('abort', abort, {once: true});
	});
}

function consumeImageRequest(
	entry: PendingImageRequest,
	signal?: AbortSignal
): Promise<string> {
	if (signal?.aborted) return Promise.reject(createAbortError());

	const consumer = Symbol(entry.file);
	entry.consumers.add(consumer);

	return new Promise<string>((resolve, reject) => {
		let settled = false;

		const release = () => {
			entry.consumers.delete(consumer);
			if (entry.consumers.size === 0) {
				if (pendingImages.get(entry.file) === entry) {
					pendingImages.delete(entry.file);
				}
				entry.handle.cancel();
			}
		};
		const finish = (callback: (value: any) => void, value: any) => {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', abort);
			release();
			callback(value);
		};
		const abort = () => finish(reject, createAbortError());

		signal?.addEventListener('abort', abort, {once: true});
		entry.handle.promise.then(
			(value) => finish(resolve, value),
			(error) => finish(reject, error)
		);
	});
}

function getOrCreateImageRequest({
	file,
	key = file,
	coverUrl,
	profile,
	width,
	quality,
	chapter,
	saveCache = true,
	again = true,
	priority = 0,
}: Omit<ImageGetOptions, 'signal'> & {key?: string; coverUrl?: string; chapter?: ChapterImageRequest}) {
	const existing = pendingImages.get(key);
	if (existing) {
		existing.saveCache ||= saveCache;
		existing.maxAttempts = Math.max(existing.maxAttempts, again ? 2 : 1);
		existing.priority = Math.max(existing.priority, Number(priority) || 0);
		existing.handle.promote(existing.priority);
		return existing;
	}

	const handle = imageScheduler.schedule(
		async (signal) => {
			const cached = imageCache.get(key);
			if (cached) return cached;

			for (let attempt = 0; attempt < entry.maxAttempts; attempt++) {
				if (signal.aborted) throw createAbortError();

				try {
					const response = coverUrl
						? await img({url: coverUrl, signal})
						: await img({data: {file, profile, ...chapter, ...(profile === 'custom' && {width, quality})}, signal});
					return imageSource(response, entry.saveCache ? key : undefined, signal);
				} catch (error) {
					if (signal.aborted || Axios.isCancel(error) || isAbortError(error)) {
						throw createAbortError();
					}
					if (error instanceof EmptyImageError) throw error;
					if (coverUrl && Axios.isAxiosError(error) && [400, 401, 403, 404].includes(error.response?.status ?? 0)) break;

					if (attempt + 1 < entry.maxAttempts) {
						await waitForRetry(signal);
					}
				}
			}

			return coverUrl ? '' : placeholder;
		},
		{priority}
	);

	const entry: PendingImageRequest = {
		file: key,
		saveCache,
		maxAttempts: again ? 2 : 1,
		priority: Number(priority) || 0,
		consumers: new Set(),
		handle,
	};
	pendingImages.set(key, entry);

	const cleanup = () => {
		if (pendingImages.get(key) === entry) pendingImages.delete(key);
	};
	handle.promise.then(cleanup, cleanup);

	return entry;
}

const imageApi = {
	async get({
		file,
		profile = 'original',
		width,
		quality,
		saveCache = true,
		again = true,
		priority = 0,
		signal,
	}: ImageGetOptions, chapter?: ChapterImageRequest): Promise<any> {
		if (!file) return false;
		if (signal?.aborted) throw createAbortError();

		const key = JSON.stringify(['image', file, profile, ...(profile === 'custom' ? [width ?? null, quality ?? null] : [])]);
		const cached = imageCache.get(key);
		if (cached) return cached;

		const entry = getOrCreateImageRequest({
			file,
			key,
			profile,
			width,
			quality,
			chapter,
			saveCache,
			again,
			priority,
		});
		return consumeImageRequest(entry, signal);
	},

	async getCover({kind, id, file = '', version, cacheOnly = false, signal, ...options}: CoverGetOptions): Promise<string> {
		const coverId = Number(id);
		if (!Number.isSafeInteger(coverId) || coverId <= 0) return this.get({file, signal, ...options});
		if (signal?.aborted) throw createAbortError();
		const key = JSON.stringify(['cover', kind, coverId, file, version, cacheOnly, kind === 'meta' ? undefined : coverCompressionSignature.value]);
		const cached = imageCache.get(key);
		if (cached) return cached;
		const entry = getOrCreateImageRequest({
			file,
			key,
			coverUrl: `cover/${kind}/${coverId}${cacheOnly ? '?cacheOnly=1' : ''}`,
			...options,
		});
		return consumeImageRequest(entry, signal);
	},

	async get_from({file, origin, again = true}: any): Promise<any> {
		if (!file) return false;

		const cached = imageCache.get(file);
		if (cached) return cached;

		const [res, err] = await img({
			url: `${origin}/file`,
			data: {file},
			method: 'get',
			params: {file},
		})
			.then((response) => [response, null])
			.catch((error) => [null, error]);

		if (res) return imageSource(res, file);
		if (err instanceof EmptyImageError) throw err;

		if (err && again) {
			return this.get_from({file, origin, again: false});
		}

		return placeholder;
	},

	async chapter_img(
		file: string,
		page: number,
		chapterId: number,
		mangaId: number,
		options?: ReaderImageProfile | ReaderImageOptions,
		signal?: AbortSignal,
	) {
		if (!file) return false;
		if (options !== undefined) {
			const settings = typeof options === 'string' ? {profile: options} : options;
			return this.get({file, ...settings, signal}, {page, chapterId, mangaId});
		}
		const res = await img({data: {file, page, chapterId, mangaId}, signal});
		return imageSource(res, undefined, signal);
	},

	async downloadOriginal(file: string) {
		if (!file) return;
		const { data } = await img({data: {file, profile: 'original'}});
		const link = document.createElement('a');
		link.download = file.split(/[\\/]/).pop() || 'pastel-comic-image';
		const objectUrl = URL.createObjectURL(data);
		try {
			link.href = objectUrl;
			link.click();
		} finally {
			window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
		}
	},

	async upload({
		file,
		chapterId = '',
		mangaId = '',
		mediaId = '',
	}: {
		file: File;
		chapterId?: string;
		mangaId?: string;
		mediaId?: string;
	}) {
		const formData = new FormData();
		formData.append('image', file);
		formData.append('chapterId', chapterId);
		formData.append('mangaId', mangaId);
		formData.append('mediaId', mediaId);

		const res = ajax({
			url: 'image/upload',
			method: 'post',
			data: formData,
			headers: {
				'Content-Type': 'multipart/form-data',
			},
		});

		return (await res).data?.data?.filePath || '';
	},
};

export default imageApi;
