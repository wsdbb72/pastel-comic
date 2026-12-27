import { onBeforeUnmount } from 'vue'

/** 计算当前页前后需要预取的页码（下一页 3 张、上一页 1 张）。 */
export function readerPrefetchPages(
	currentPage: number,
	pageCount: number,
	nextCount = 3,
	previousCount = 1,
): number[] {
	const current = Math.floor(Number(currentPage) || 1)
	const total = Math.floor(Number(pageCount) || 0)
	if (current < 1 || total < 1) return []
	const pages: number[] = []
	for (let delta = 1; delta <= previousCount; delta++) {
		const page = current - delta
		if (page >= 1) pages.push(page)
	}
	for (let delta = 1; delta <= nextCount; delta++) {
		const page = current + delta
		if (page <= total) pages.push(page)
	}
	return [...new Set(pages)]
}

export interface ReaderPrefetcherOptions {
	nextCount?: number
	previousCount?: number
	load?: (url: string, signal: AbortSignal) => Promise<void>
}

async function fetchReaderPage(url: string, signal: AbortSignal) {
	try {
		const response = await fetch(url, { signal, credentials: 'same-origin' })
		if (!response.ok) return
		// 读取并丢弃响应体，让浏览器 HTTP 缓存拿到完整条目。
		await response.arrayBuffer()
	} catch {
		// 预取失败不打断阅读，用户真正翻页时组件会再次请求并给出重试入口。
	}
}

export function createReaderPrefetcher(options: ReaderPrefetcherOptions = {}) {
	const nextCount = options.nextCount ?? 3
	const previousCount = options.previousCount ?? 1
	const load = options.load ?? fetchReaderPage
	let controller: AbortController | null = null

	function cancel() {
		controller?.abort()
		controller = null
	}

	function prefetchList(
		pages: number[],
		urlFor: (page: number) => string,
	) {
		cancel()
		const unique = [...new Set(pages.filter((page) => Number.isFinite(page) && page > 0))]
		if (!unique.length) return
		controller = new AbortController()
		const signal = controller.signal
		for (const page of unique) {
			const url = urlFor(page)
			if (!url) continue
			void load(url, signal)
		}
	}

	function prefetch(
		urlFor: (page: number) => string,
		currentPage: number,
		pageCount: number,
	) {
		prefetchList(readerPrefetchPages(currentPage, pageCount, nextCount, previousCount), urlFor)
	}

	return { prefetch, prefetchList, cancel }
}

/** 阅读器视图统一的下一页 3 张 / 上一页 1 张预取，切章或卸载时中断。 */
export function useReaderPrefetch(options: ReaderPrefetcherOptions = {}) {
	const prefetcher = createReaderPrefetcher(options)
	onBeforeUnmount(() => prefetcher.cancel())
	return prefetcher
}
