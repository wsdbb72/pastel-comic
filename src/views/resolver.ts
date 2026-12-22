import { defineAsyncComponent, type Component } from 'vue'
import type { ThemeKey } from './store'
import { config } from '@/store'

type AsyncLoader = () => Promise<Component>

const asyncComponentCache = new Map<AsyncLoader, Component>()
const CHUNK_RELOAD_KEY = 'pastel-comic-chunk-reload'
const CHUNK_RELOAD_WINDOW = 8000
let lastChunkReloadAt = 0

export function recoverFromChunkError(error: unknown) {
  if (typeof window === 'undefined') return
  const message = error instanceof Error ? error.message : String(error || '')
  if (!/dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/i.test(message)) return
  const now = Date.now()
  let stored = 0
  try {
    stored = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0)
  } catch {
    stored = 0
  }
  const last = Math.max(lastChunkReloadAt, Number.isFinite(stored) ? stored : 0)
  if (now - last < CHUNK_RELOAD_WINDOW) return
  lastChunkReloadAt = now
  let persisted = false
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now))
    persisted = true
  } catch {
    try {
      const cookieKey = `${CHUNK_RELOAD_KEY}=`
      const cookie = document.cookie.split('; ').find(item => item.startsWith(cookieKey))
      const cookieLast = Number(cookie ? decodeURIComponent(cookie.slice(cookieKey.length)) : 0)
      if (Number.isFinite(cookieLast) && now - cookieLast < CHUNK_RELOAD_WINDOW) return
      document.cookie = `${cookieKey}${now}; path=/; max-age=60; SameSite=Lax`
      persisted = true
    } catch {
      persisted = false
    }
  }
  if (!persisted) return
  window.location.reload()
}

function asyncComponent(loader: AsyncLoader): Component {
  const cached = asyncComponentCache.get(loader)
  if (cached) return cached
  const component = defineAsyncComponent({
    loader,
    delay: 0,
    timeout: 30000,
    onError(error, retry, fail, attempts) {
      if (attempts <= 2) {
        window.setTimeout(retry, 160 * attempts)
        return
      }
      fail()
      recoverFromChunkError(error)
    },
  })
  asyncComponentCache.set(loader, component)
  return component
}

// ---------- Layouts ----------
const layouts: Record<ThemeKey, AsyncLoader> = {
  A: () => import('./theme-a/layout/index.vue'),
  B: () => import('./theme-b/layout/index.vue'),
  D: () => import('./theme-d/layout/index.vue'),
}

const mobileLayouts: Record<ThemeKey, AsyncLoader> = {
  A: () => import('./theme-a/layout/mobile.vue'),
  B: () => import('./theme-b/layout/mobile.vue'),
  D: () => import('./theme-d/layout/mobile.vue'),
}

const readerLayouts: Record<ThemeKey, AsyncLoader> = {
  A: () => import('./theme-a/reader/layout.vue'),
  B: () => import('./theme-b/reader/layout.vue'),
  D: () => import('./theme-d/reader/layout.vue'),
}

// ---------- 共享跨主题页面 ----------
// 设置页跨主题共用同一份实现,避免主题切换后功能不一致。
const sharedSettingsPages = {
  'user-setting': () => import('./pages/user-setting.vue'),
  'serve-setting': () => import('./pages/serve-setting.vue'),
  'manga-browser': () => import('./pages/manga-browser.vue'),
}

// 后台管理 & 标签列表 页面所有主题共用 theme-a 版本。
const sharedManagePages = {
  'tag-list': () => import('./pages/tag-list.vue'),
  'manage-users': () => import('./theme-a/pages/manage/users.vue'),
  'manage-media': () => import('./theme-a/pages/manage/media.vue'),
  'manage-manga': () => import('./theme-a/pages/manage/manga.vue'),
  'manage-chapters': () => import('./theme-a/pages/manage/chapters.vue'),
  'manage-paths': () => import('./theme-a/pages/manage/paths.vue'),
  'manage-storage-roots': () => import('./theme-a/pages/manage/storage-roots.vue'),
  'manage-bookmarks': () => import('./theme-a/pages/manage/bookmarks.vue'),
  'manage-tags': () => import('./theme-a/pages/manage/tags.vue'),
  'manage-compress': () => import('./theme-a/pages/manage/compress.vue'),
  'manage-jobs': () => import('./theme-a/pages/manage/jobs.vue'),
  'manage-system-tools': () => import('./theme-a/pages/manage/system-tools.vue'),
  'manage-sync': () => import('./theme-a/pages/manage/sync.vue'),
  'manage-share': () => import('./theme-a/pages/manage/share.vue'),
  'manage-server': () => import('./theme-a/pages/manage/server.vue'),
  'manage-log': () => import('./theme-a/pages/manage/log.vue'),
  'manage-wiki': () => import('./theme-a/pages/manage/wiki.vue'),
}

const sharedPages = {
  ...sharedSettingsPages,
  download: () => import('./pages/download.vue'),
  ...sharedManagePages,
  history: () => import('./pages/history.vue'),
  bookmark: () => import('./pages/bookmark.vue'),
  collect: () => import('./pages/collect.vue'),
  search: () => import('./pages/search.vue'),
  ranking: () => import('./theme-a/pages/ranking.vue'),
}

// ---------- 各主题特有页面 ----------
const themePages: Record<ThemeKey, Record<string, AsyncLoader>> = {
  A: {
    home: () => import('./theme-a/pages/home.vue'),
    'media-list': () => import('./theme-a/pages/media-list.vue'),
    'manga-list': () => import('./theme-a/pages/manga-list.vue'),
    media: () => import('./theme-a/pages/media.vue'),
    'chapter-list': () => import('./theme-a/pages/chapter-list.vue'),
    manage: () => import('./theme-a/pages/manage.vue'),
    login: () => import('./theme-a/pages/login.vue'),
  },
  B: {
    home: () => import('./theme-b/pages/home.vue'),
    'media-list': () => import('./theme-b/pages/media-list.vue'),
    'manga-list': () => import('./theme-b/pages/manga-list.vue'),
    media: () => import('./theme-b/pages/media.vue'),
    'chapter-list': () => import('./theme-b/pages/chapter-list.vue'),
    manage: () => import('./theme-b/pages/manage.vue'),
    login: () => import('./theme-b/pages/login.vue'),
  },
  D: {
    home: () => import('./theme-d/pages/home.vue'),
    'media-list': () => import('./theme-d/pages/media-list.vue'),
    'manga-list': () => import('./theme-d/pages/manga-list.vue'),
    media: () => import('./theme-d/pages/media.vue'),
    'chapter-list': () => import('./theme-d/pages/chapter-list.vue'),
    manage: () => import('./theme-d/pages/manage.vue'),
    login: () => import('./theme-d/pages/login.vue'),
  },
}

// 合并 特有 + 共享
const pages: Record<ThemeKey, Record<string, AsyncLoader>> = {
  A: { ...themePages.A, ...sharedPages },
  B: { ...themePages.B, ...sharedPages },
  D: { ...themePages.D, ...sharedPages },
}

// ---------- Reader modes ----------
const readerModes: Record<ThemeKey, Record<string, AsyncLoader>> = {
  A: {
    single: () => import('./theme-a/reader/single.vue'),
    flow: () => import('./theme-a/reader/flow.vue'),
    double: () => import('./theme-a/reader/double.vue'),
  },
  B: {
    single: () => import('./theme-b/reader/single.vue'),
    flow: () => import('./theme-b/reader/flow.vue'),
    double: () => import('./theme-b/reader/double.vue'),
  },
  D: {
    single: () => import('./theme-d/reader/single.vue'),
    flow: () => import('./theme-d/reader/flow.vue'),
    double: () => import('./theme-d/reader/double.vue'),
  },
}

// ---------- 对外 API ----------
export function resolveLayout(theme: ThemeKey): Component {
  const loader = config.isMobile ? mobileLayouts[theme] : layouts[theme]
  return asyncComponent(loader || layouts.A)
}

export function resolveReaderLayout(theme: ThemeKey): Component {
  return asyncComponent(readerLayouts[theme] || readerLayouts.A)
}

export function resolvePage(theme: ThemeKey, page: string): Component {
  const loader = pages[theme]?.[page]
  if (!loader) {
    console.warn(`[Theme] Page "${page}" not found for theme "${theme}"`)
    return asyncComponent(pages['A']['home'])
  }
  return asyncComponent(loader)
}

export function resolveReader(theme: ThemeKey, mode: string): Component {
  const loader = readerModes[theme]?.[mode]
  if (!loader) {
    return asyncComponent(readerModes[theme]?.['single'] || readerModes.A.single)
  }
  return asyncComponent(loader)
}
