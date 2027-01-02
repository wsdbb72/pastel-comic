/**
 * 设备检测、Safe Area 与 Android/iOS WebView Native Bridge 适配层。
 * 浏览器环境全部安全降级，不抛出异常。
 */

export type AppEnvironment =
  | 'desktop-browser'
  | 'mobile-browser'
  | 'android-webview'
  | 'ios-webview'

export type BackPriority = 1 | 2 | 3 | 4 | 5 | 6

export const BACK_PRIORITIES = {
  /** 1. 关闭弹窗 / 浮层 */
  MODAL: 1,
  /** 2. 关闭侧边栏 / 搜索层 */
  PANEL: 2,
  /** 3. 退出阅读器沉浸式 / 控件层 */
  READER: 3,
  /** 4. 回漫画详情 */
  MANGA_DETAIL: 4,
  /** 5. 回上一页 */
  HISTORY: 5,
  /** 6. 交回原生容器 */
  CONTAINER: 6,
} as const

export interface NativeEnvInfo {
  environment: AppEnvironment
  platform: 'android' | 'ios' | 'macos' | 'windows' | 'linux' | 'web'
  osVersion: string
  isWebView: boolean
  isMobile: boolean
  isAndroid: boolean
  isIOS: boolean
  isDesktop: boolean
  hasAndroidBridge: boolean
  hasIOSBridge: boolean
  userAgent: string
}

function getAndroidBridge(): any {
  if (typeof window === 'undefined') return null
  const w = window as any
  return w.javaObj || w.SmangaAndroid || w.AndroidBridge || null
}

function getIOSBridge(): any {
  if (typeof window === 'undefined') return null
  const w = window as any
  const handlers = w.webkit?.messageHandlers
  if (!handlers) return null
  return handlers.smanga || handlers.smangaBridge || handlers.app || handlers
}

function parseOSVersion(ua: string, platform: string): string {
  if (platform === 'ios') {
    const m = ua.match(/OS\s(\d+[_.]\d+(?:[_.]\d+)?)/i) || ua.match(/Version\/(\d+[_.]\d+(?:[_.]\d+)?)/i)
    return m ? m[1].replace(/_/g, '.') : ''
  }
  if (platform === 'android') {
    const m = ua.match(/Android\s(\d+(?:\.\d+)*)/i)
    return m ? m[1] : ''
  }
  if (platform === 'macos') {
    const m = ua.match(/Mac OS X\s(\d+[_.]\d+(?:[_.]\d+)?)/i)
    return m ? m[1].replace(/_/g, '.') : ''
  }
  if (platform === 'windows') {
    const m = ua.match(/Windows NT\s(\d+(?:\.\d+)*)/i)
    return m ? m[1] : ''
  }
  return ''
}

/**
 * 识别桌面浏览器 / 移动浏览器 / Android WebView / iOS WKWebView。
 * 兼容现有 SmangaAPK UA 与 window.javaObj 注入。
 */
export function detectNativeEnv(): NativeEnvInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      environment: 'desktop-browser',
      platform: 'web',
      osVersion: '',
      isWebView: false,
      isMobile: false,
      isAndroid: false,
      isIOS: false,
      isDesktop: true,
      hasAndroidBridge: false,
      hasIOSBridge: false,
      userAgent: '',
    }
  }

  const ua = navigator.userAgent || ''
  const androidBridge = getAndroidBridge()
  const iosBridge = getIOSBridge()
  const hasIOSHandlers = Boolean((window as any).webkit?.messageHandlers)
  const isAndroidUA = /Android/i.test(ua)
  const isIOSUA = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1)
  const isAndroidWebView = isAndroidUA && (
    Boolean(androidBridge) ||
    /SmangaAPK/i.test(ua) ||
    /\bwv\b/i.test(ua) ||
    /Version\/\d+\.\d+ Chrome\/[\d.]+ Mobile Safari/i.test(ua) && !/Chrome\/[\d.]+ Mobile Safari/i.test(ua) && /; wv\)/i.test(ua)
  )
  const isIOSWebView = isIOSUA && (hasIOSHandlers || /SmangaAPK|SmangaIOS/i.test(ua) || !/Safari/i.test(ua))
  const isMobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (isIOSUA && (navigator as any).maxTouchPoints > 1)
  const isStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
  const isMobile = isMobileUA || isAndroidWebView || isIOSWebView || window.innerWidth < 768

  let platform: NativeEnvInfo['platform'] = 'web'
  if (isIOSUA) platform = 'ios'
  else if (isAndroidUA || androidBridge) platform = 'android'
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macos'
  else if (/Windows/i.test(ua)) platform = 'windows'
  else if (/Linux/i.test(ua)) platform = 'linux'

  let environment: AppEnvironment = 'desktop-browser'
  if (isAndroidWebView) environment = 'android-webview'
  else if (isIOSWebView) environment = 'ios-webview'
  else if (isMobile || isStandalone && isMobileUA) environment = 'mobile-browser'

  return {
    environment,
    platform,
    osVersion: parseOSVersion(ua, platform),
    isWebView: isAndroidWebView || isIOSWebView,
    isMobile,
    isAndroid: platform === 'android',
    isIOS: platform === 'ios',
    isDesktop: !isMobile && environment === 'desktop-browser',
    hasAndroidBridge: Boolean(androidBridge),
    hasIOSBridge: hasIOSHandlers,
    userAgent: ua,
  }
}

let cachedEnv: NativeEnvInfo | null = null
/** 获取当前环境（缓存；bridge 可能在脚本后注入，可调用 refreshNativeEnv 刷新） */
export function getNativeEnv(force = false): NativeEnvInfo {
  if (!cachedEnv || force) cachedEnv = detectNativeEnv()
  return cachedEnv
}
export function refreshNativeEnv(): NativeEnvInfo {
  return getNativeEnv(true)
}

export function getPlatformInfo() {
  const env = getNativeEnv()
  return {
    environment: env.environment,
    platform: env.platform,
    osVersion: env.osVersion,
    isWebView: env.isWebView,
    isMobile: env.isMobile,
    isIOS: env.isIOS,
    isAndroid: env.isAndroid,
  }
}

/** 同步状态栏样式（浅色/深色文字与背景） */
export function setStatusBarStyle(style: 'light' | 'dark', color?: string) {
  const env = getNativeEnv()
  const bg = color || (style === 'dark' ? '#171827' : '#F6F5FC')
  try {
    const android = getAndroidBridge()
    if (android) {
      const payload = JSON.stringify({ style, color: bg })
      if (typeof android.setStatusBarStyle === 'function') android.setStatusBarStyle(style, bg)
      else if (typeof android.setSystemBarStyle === 'function') android.setSystemBarStyle(style, bg)
      else if (typeof android.postMessage === 'function') android.postMessage('setStatusBarStyle', payload)
    }
    const ios = getIOSBridge()
    if (ios && typeof ios.postMessage === 'function') {
      ios.postMessage({ action: 'setStatusBarStyle', style, color: bg })
    }
  } catch {
    /* 浏览器环境安全忽略 */
  }
  if (typeof document !== 'undefined') {
    const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    if (metas.length === 0) {
      const meta = document.createElement('meta')
      meta.name = 'theme-color'
      meta.content = bg
      document.head.append(meta)
    } else {
      // 同步更新所有 theme-color 标签（含带 media="(prefers-color-scheme: ...)" 的标签），确保 iOS Safari/PWA 状态栏立即跟随应用内明暗主题
      for (const meta of metas) {
        meta.content = bg
      }
    }
  }
  return { environment: env.environment, style, color: bg }
}

/** 控制沉浸式模式（隐藏/恢复系统状态栏与导航栏） */
export function setImmersive(enabled: boolean) {
  try {
    const android = getAndroidBridge()
    if (android) {
      if (typeof android.setImmersive === 'function') android.setImmersive(Boolean(enabled))
      else if (typeof android.setFullscreen === 'function') android.setFullscreen(Boolean(enabled))
      else if (typeof android.postMessage === 'function') android.postMessage('setImmersive', JSON.stringify({ enabled: Boolean(enabled) }))
    }
    const ios = getIOSBridge()
    if (ios && typeof ios.postMessage === 'function') {
      ios.postMessage({ action: 'setImmersive', enabled: Boolean(enabled) })
    }
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('smanga-immersive', Boolean(enabled))
  }
  return Boolean(enabled)
}

/* ------------------------------ 原生返回优先级栈 ------------------------------ */

interface BackHandlerEntry {
  id: string
  priority: BackPriority
  order: number
  handler: () => boolean | void | Promise<boolean | void>
}

const backHandlers = new Map<symbol, BackHandlerEntry>()
let backOrderSeed = 0
let dispatchingBack = false

export interface BackHandlerOptions {
  priority?: BackPriority
  id?: string
}

/** 注册返回处理器；返回 true 表示已消费该次返回事件 */
export function registerBackHandler(
  handler: () => boolean | void | Promise<boolean | void>,
  options: BackHandlerOptions = {},
): () => void {
  const token = Symbol(options.id || `back-${++backOrderSeed}`)
  backHandlers.set(token, {
    id: options.id || String(token.description || 'handler'),
    priority: options.priority ?? BACK_PRIORITIES.HISTORY,
    order: ++backOrderSeed,
    handler,
  })
  return () => { backHandlers.delete(token) }
}

export function clearBackHandlers() {
  backHandlers.clear()
}

export function hasBackHandlers() {
  return backHandlers.size > 0
}

/**
 * 派发返回事件。按优先级 1→6 依次询问，同优先级后注册者优先。
 * 全部未处理时返回 false，交回原生容器处理。
 */
export async function dispatchNativeBack(): Promise<boolean> {
  if (dispatchingBack) return true
  dispatchingBack = true
  try {
    const entries = [...backHandlers.values()].sort((a, b) => a.priority - b.priority || b.order - a.order)
    for (const entry of entries) {
      try {
        const handled = await entry.handler()
        if (handled) return true
      } catch (error) {
        console.warn('[native-bridge] back handler failed:', entry.id, error)
      }
    }
    return false
  } finally {
    dispatchingBack = false
  }
}

/**
 * 同步派发返回事件：专供 Android WebView.evaluateJavascript 立即拿到 boolean 返回值，
 * 避免 Chromium 不 await Promise 导致原生返回键永远误判为未处理。
 */
export function dispatchNativeBackSync(): boolean {
  if (dispatchingBack) return true
  dispatchingBack = true
  try {
    const entries = [...backHandlers.values()].sort((a, b) => a.priority - b.priority || b.order - a.order)
    for (const entry of entries) {
      try {
        const result = entry.handler()
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          void Promise.resolve(result).catch((error) => {
            console.warn('[native-bridge] async back handler failed:', entry.id, error)
          })
          return true
        }
        if (result) return true
      } catch (error) {
        console.warn('[native-bridge] back handler failed:', entry.id, error)
      }
    }
    return false
  } finally {
    dispatchingBack = false
  }
}

let backBridgeInstalled = false
/** 安装全局原生返回入口，供 Android/iOS 容器调用 */
export function installNativeBackBridge() {
  if (backBridgeInstalled || typeof window === 'undefined') return
  backBridgeInstalled = true
  const w = window as any
  const handleFromNative = async () => {
    const handled = await dispatchNativeBack()
    return handled
  }
  w.smangaNativeBackSync = dispatchNativeBackSync
  w.smangaNativeBack = handleFromNative
  w.onBackPressed = handleFromNative
  w.onAndroidBackPressed = handleFromNative
  window.addEventListener('smanga:native-back', (event) => {
    const detail = (event as CustomEvent<{ preventDefault?: () => void }>).detail
    void handleFromNative().then((handled) => { if (handled) detail?.preventDefault?.() })
  })
}

/* ------------------------------ 原生能力封装 ------------------------------ */

export function openExternalUrl(url: string) {
  if (!url) return false
  const android = getAndroidBridge()
  try {
    if (android) {
      if (typeof android.openExternal === 'function') { android.openExternal(url); return true }
      if (typeof android.openUrl === 'function') { android.openUrl(url); return true }
      if (typeof android.postMessage === 'function') { android.postMessage('openExternal', JSON.stringify({ url })); return true }
    }
    const ios = getIOSBridge()
    if (ios && typeof ios.postMessage === 'function') {
      ios.postMessage({ action: 'openExternal', url })
      return true
    }
  } catch {
    /* fall through */
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer')
    return true
  }
  return false
}

export interface DownloadPayload {
  url?: string
  filename?: string
  blob?: Blob
  data?: string
}

export function downloadFile(payload: string | DownloadPayload) {
  const options: DownloadPayload = typeof payload === 'string' ? { url: payload } : payload
  const android = getAndroidBridge()
  try {
    if (android && options.url) {
      if (typeof android.download === 'function') { android.download(options.url, options.filename || ''); return true }
      if (typeof android.postMessage === 'function') { android.postMessage('download', JSON.stringify({ url: options.url, filename: options.filename || '' })); return true }
    }
    const ios = getIOSBridge()
    if (ios && options.url && typeof ios.postMessage === 'function') {
      ios.postMessage({ action: 'download', ...options })
      return true
    }
  } catch {
    /* fall through */
  }
  if (typeof document === 'undefined') return false
  const href = options.blob
    ? URL.createObjectURL(options.blob)
    : options.data || options.url || ''
  if (!href) return false
  const link = document.createElement('a')
  link.href = href
  if (options.filename) link.download = options.filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  if (options.blob) window.setTimeout(() => URL.revokeObjectURL(href), 1000)
  return true
}

export interface SharePayload {
  title?: string
  text?: string
  url?: string
}

export async function shareContent(payload: SharePayload) {
  const android = getAndroidBridge()
  try {
    if (android) {
      if (typeof android.share === 'function') {
        android.share(payload.title || '', payload.text || '', payload.url || '')
        return { shared: true, method: 'android' as const }
      }
      if (typeof android.postMessage === 'function') {
        android.postMessage('share', JSON.stringify(payload))
        return { shared: true, method: 'android' as const }
      }
    }
    const ios = getIOSBridge()
    if (ios && typeof ios.postMessage === 'function') {
      ios.postMessage({ action: 'share', ...payload })
      return { shared: true, method: 'ios' as const }
    }
  } catch {
    /* fall through */
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share(payload)
      return { shared: true, method: 'web-share' as const }
    }
  } catch {
    return { shared: false, method: 'cancelled' as const }
  }
  const text = [payload.title, payload.text, payload.url].filter(Boolean).join('\n')
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText && text) {
      await navigator.clipboard.writeText(text)
      return { shared: true, method: 'clipboard' as const }
    }
  } catch {
    /* ignore */
  }
  return { shared: false, method: 'unsupported' as const }
}

export interface PickFileOptions {
  accept?: string
  multiple?: boolean
  capture?: string
}

/** 原生文件选择器；浏览器环境使用隐藏 input 降级 */
export function pickFile(options: PickFileOptions = {}): Promise<File[]> {
  const android = getAndroidBridge()
  try {
    if (android && typeof android.pickFile === 'function') {
      const result = android.pickFile(JSON.stringify(options))
      if (result && typeof result.then === 'function') {
        return result.then((value: unknown) => normalizePickedFiles(value))
      }
      return Promise.resolve(normalizePickedFiles(result))
    }
    if (android && typeof android.requestFilePicker === 'function') {
      android.requestFilePicker(options.accept || '*/*', Boolean(options.multiple))
      return Promise.resolve([])
    }
  } catch {
    /* fall through to browser picker */
  }
  if (typeof document === 'undefined') return Promise.resolve([])
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    if (options.accept) input.accept = options.accept
    if (options.multiple) input.multiple = true
    if (options.capture) input.setAttribute('capture', options.capture)
    input.style.position = 'fixed'
    input.style.left = '-9999px'
    let settled = false
    const finish = (files: File[]) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(files)
    }
    input.addEventListener('change', () => finish(Array.from(input.files || [])))
    input.addEventListener('cancel', () => finish([]))
    document.body.append(input)
    input.click()
  })
}

function normalizePickedFiles(value: unknown): File[] {
  if (!value) return []
  if (Array.isArray(value)) return value.filter((item): item is File => item instanceof File)
  if (typeof File !== 'undefined' && value instanceof File) return [value]
  return []
}

/** 供组件与布局统一调用的桥接实例 */
export const nativeBridge = {
  detectEnv: detectNativeEnv,
  getEnv: getNativeEnv,
  refreshEnv: refreshNativeEnv,
  getPlatformInfo,
  setStatusBarStyle,
  setImmersive,
  registerBackHandler,
  dispatchBack: dispatchNativeBack,
  dispatchBackSync: dispatchNativeBackSync,
  clearBackHandlers,
  installBackBridge: installNativeBackBridge,
  openExternal: openExternalUrl,
  download: downloadFile,
  share: shareContent,
  pickFile,
}

export default nativeBridge
