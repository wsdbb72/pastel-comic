export type MediaCategoryGroupKey = 'general' | 'doujin' | 'adult' | 'photo' | 'other'

export interface MediaCategoryGroupMeta {
  key: MediaCategoryGroupKey
  label: string
  shortLabel: string
  order: number
}

export const MEDIA_CATEGORY_GROUPS: Record<MediaCategoryGroupKey, MediaCategoryGroupMeta> = {
  general: { key: 'general', label: '常规漫画', shortLabel: '常规', order: 1 },
  doujin: { key: 'doujin', label: '同人画集', shortLabel: '同人', order: 2 },
  adult: { key: 'adult', label: '成人精选', shortLabel: '成人', order: 3 },
  photo: { key: 'photo', label: '写真摄影', shortLabel: '写真', order: 4 },
  other: { key: 'other', label: '其他分类', shortLabel: '其他', order: 5 },
}

const ORDERED_NAME_PRIORITY: Array<{ match: RegExp; group: MediaCategoryGroupKey; rank: number }> = [
  { match: /日漫.*经典|经典/i, group: 'general', rank: 10 },
  { match: /漫画.*连载.*一般向/i, group: 'general', rank: 11 },
  { match: /漫画.*完结.*一般向/i, group: 'general', rank: 12 },
  { match: /^国漫|国漫/i, group: 'general', rank: 13 },
  { match: /^韩漫|韩漫/i, group: 'general', rank: 14 },
  { match: /同人.*一般向/i, group: 'doujin', rank: 20 },
  { match: /画集|设定集|插画/i, group: 'doujin', rank: 21 },
  { match: /漫画.*连载.*成人向/i, group: 'adult', rank: 30 },
  { match: /漫画.*完结.*成人向/i, group: 'adult', rank: 31 },
  { match: /商业单行本|单行本.*成人|长篇.*成人/i, group: 'adult', rank: 32 },
  { match: /同人.*成人向|本子/i, group: 'adult', rank: 33 },
  { match: /寫真|写真|cos/i, group: 'photo', rank: 40 },
]

export function classifyMediaLibrary(media: { mediaName?: string; mediaPath?: string } | null | undefined): {
  group: MediaCategoryGroupKey
  meta: MediaCategoryGroupMeta
  rank: number
} {
  const name = String(media?.mediaName || '').trim()
  const path = String(media?.mediaPath || '').trim()
  const probe = `${name} ${path}`

  for (const rule of ORDERED_NAME_PRIORITY) {
    if (rule.match.test(name) || rule.match.test(probe)) {
      return {
        group: rule.group,
        meta: MEDIA_CATEGORY_GROUPS[rule.group],
        rank: rule.rank,
      }
    }
  }

  if (/成人|18\+|R18|里番|工口/i.test(probe)) {
    return { group: 'adult', meta: MEDIA_CATEGORY_GROUPS.adult, rank: 39 }
  }
  if (/同人|画集|设定/i.test(probe)) {
    return { group: 'doujin', meta: MEDIA_CATEGORY_GROUPS.doujin, rank: 29 }
  }
  if (/寫真|写真|cos|摄影|图集/i.test(probe)) {
    return { group: 'photo', meta: MEDIA_CATEGORY_GROUPS.photo, rank: 49 }
  }
  if (/漫画|日漫|国漫|韩漫|美漫|条漫/i.test(probe)) {
    return { group: 'general', meta: MEDIA_CATEGORY_GROUPS.general, rank: 19 }
  }
  return { group: 'other', meta: MEDIA_CATEGORY_GROUPS.other, rank: 90 }
}

export function sortMediaLibraries<T extends { mediaId?: number; mediaName?: string; mediaPath?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ca = classifyMediaLibrary(a)
    const cb = classifyMediaLibrary(b)
    if (ca.rank !== cb.rank) return ca.rank - cb.rank
    const nameCmp = String(a?.mediaName || '').localeCompare(String(b?.mediaName || ''), 'zh-Hans-CN')
    if (nameCmp !== 0) return nameCmp
    return (Number(a?.mediaId) || 0) - (Number(b?.mediaId) || 0)
  })
}
