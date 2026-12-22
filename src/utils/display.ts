const INVALID_DISPLAY_TEXT = /^(?:null|undefined|nan|\[object object\])$/i

export function cleanDisplayText(value: unknown): string {
	if (value === null || value === undefined) return ''
	const text = String(value).replace(/\u0000/g, '').trim()
	if (!text || INVALID_DISPLAY_TEXT.test(text)) return ''
	return text
}

function pathBaseName(raw: unknown): string {
	const text = cleanDisplayText(raw).replace(/\\/g, '/')
	const segment = text.split('/').filter(Boolean).pop() || ''
	return cleanDisplayText(segment)
}

export function displayMangaName(item: any, fallback = '未知漫画'): string {
	if (!item || typeof item !== 'object') return cleanDisplayText(item) || fallback
	const subtitle = cleanDisplayText(item.subTitle).split('/').map(part => cleanDisplayText(part)).find(Boolean)
	const name = cleanDisplayText(item.mangaName)
		|| cleanDisplayText(item.title)
		|| subtitle
		|| pathBaseName(item.mangaPath)
		|| pathBaseName(item.parentPath)
	const id = Number(item.mangaId)
	return name || (Number.isFinite(id) && id > 0 ? (fallback ? `${fallback} ${id}` : String(id)) : fallback)
}

export function displayChapterName(item: any, fallback = '未知章节'): string {
	if (!item || typeof item !== 'object') return cleanDisplayText(item) || fallback
	const subtitle = cleanDisplayText(item.subTitle).split('/').map(part => cleanDisplayText(part)).find(Boolean)
	const name = cleanDisplayText(item.chapterName)
		|| subtitle
		|| pathBaseName(item.chapterPath)
	const id = Number(item.chapterId)
	return name || (Number.isFinite(id) && id > 0 ? (fallback ? `${fallback} ${id}` : String(id)) : fallback)
}
