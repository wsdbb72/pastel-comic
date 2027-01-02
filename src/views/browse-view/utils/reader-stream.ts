import { url as apiBaseUrl } from '@/api'
import { buildReaderPageUrl, normalizeReaderBaseUrl } from '@/api/reader'
import { readerImageStreamOptions } from '@/utils/reader-image-quality'

/** 生成与 ReaderPageImage 相同的流式页地址，用于下一页 3 张 / 上一页 1 张预取。 */
export function readerStreamPageUrl(chapterId: number, page: number, retryTick = 0) {
	const options = readerImageStreamOptions.value
	const base = buildReaderPageUrl(normalizeReaderBaseUrl(apiBaseUrl), chapterId, page, {
		format: options.format,
		width: options.width,
		quality: options.quality,
	})
	return retryTick > 0 ? `${base}${base.includes('?') ? '&' : '?'}_r=${retryTick}` : base
}

/** 阅读方向反转开关：方向设置与旧的“翻页方向调转”设置叠加。 */
export function isReaderNavigationReversed(direction: string, pageTurningReverse: boolean) {
	return (direction === 'rtl') !== Boolean(pageTurningReverse)
}

/** 半页模式的内部页码（1 起始）映射到原图页码。 */
export function readerHalfSourcePage(halfPage: number) {
	return Math.ceil(Math.max(1, Math.floor(Number(halfPage) || 1)) / 2)
}

/** 半页裁切：RTL 时奇数半页取右半、偶数取左半；LTR 时奇数半页取左半、偶数取右半。 */
export function readerHalfCropSide(halfPage: number, direction: string = 'rtl'): 'left' | 'right' {
	const isOdd = Math.max(1, Math.floor(Number(halfPage) || 1)) % 2 === 1
	if (direction === 'ltr') return isOdd ? 'left' : 'right'
	return isOdd ? 'right' : 'left'
}
