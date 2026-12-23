/**
 * PWA standalone 顶部安全区与设备形态自适应。
 * 仅在 standalone（含手动标记 html.is-pwa-standalone / html.pwa-standalone）时
 * 写入 data-ios-form 与 --pc-* 变量；普通浏览器与桌面端自动清理，避免双倍留白。
 */

type IosForm =
	| 'iphone-dynamic-island'
	| 'iphone-notch'
	| 'iphone-legacy'
	| 'ipad-mini'
	| 'ipad-standard'
	| 'ipad-pro-13'
	| 'mobile'
	| 'desktop'
	| ''

type Orientation = 'portrait' | 'landscape'

interface SafeAreaProfile {
	form: IosForm
	orientation: Orientation
	safeTop: number
	topPad: number
	bottomPad: number
	barHeight: number
	dpr: number
	device: 'iphone' | 'ipad' | 'mobile' | 'desktop'
}

const IPAD_MINI_KEYS = new Set(['744x1133'])
const IPAD_STANDARD_KEYS = new Set(['768x1024', '810x1080', '820x1180', '834x1194', '834x1210'])
const IPAD_PRO_KEYS = new Set(['1024x1366', '1032x1376'])
const IPHONE_DYNAMIC_ISLAND_KEYS = new Set(['393x852', '402x874', '420x912', '430x932', '440x956'])
const IPHONE_NOTCH_KEYS = new Set(['375x812', '390x844', '414x896', '428x926'])
const IPHONE_LEGACY_KEYS = new Set(['320x568', '375x667', '414x736'])

const HEADER_BAR_HEIGHT = 44

let probeEl: HTMLDivElement | null = null
let rafId = 0
let initialized = false
let lastSignature = ''
let observer: MutationObserver | null = null
let listening = false

function readSafeTop(): number {
	if (typeof document === 'undefined' || !document.body) return 0
	if (!probeEl) {
		probeEl = document.createElement('div')
		probeEl.setAttribute('aria-hidden', 'true')
		probeEl.style.cssText = [
			'position:fixed',
			'top:0',
			'left:0',
			'width:0',
			'height:0',
			'padding-top:env(safe-area-inset-top,0px)',
			'visibility:hidden',
			'pointer-events:none',
			'z-index:-1',
		].join(';')
		document.body.appendChild(probeEl)
	}
	const value = parseFloat(getComputedStyle(probeEl).paddingTop)
	return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0
}

function readStandalone(): boolean {
	const root = document.documentElement
	const media = typeof window.matchMedia === 'function'
		&& window.matchMedia('(display-mode: standalone)').matches
	const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
	return Boolean(
		media
		|| iosStandalone
		|| root.classList.contains('is-pwa-standalone')
		|| root.classList.contains('pwa-standalone'),
	)
}

function detectProfile(safeTop: number): SafeAreaProfile {
	const ua = navigator.userAgent || ''
	const platform = navigator.platform || ''
	const touchPoints = navigator.maxTouchPoints || 0
	const dpr = window.devicePixelRatio || 1
	const screenW = Math.round(Number(window.screen?.width) || 0)
	const screenH = Math.round(Number(window.screen?.height) || 0)
	const shortSide = Math.min(screenW, screenH)
	const longSide = Math.max(screenW, screenH)
	const screenKey = `${shortSide}x${longSide}`
	const innerW = window.innerWidth || document.documentElement.clientWidth || 0
	const innerH = window.innerHeight || document.documentElement.clientHeight || 0
	const orientation: Orientation = innerW > innerH ? 'landscape' : 'portrait'

	const isIPad = /iPad/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1)
	const isIPhone = /iPhone|iPod/i.test(ua)
	const isMobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (isIPad && touchPoints > 1)

	let form: IosForm = 'desktop'
	let device: SafeAreaProfile['device'] = 'desktop'

	if (isIPad) {
		device = 'ipad'
		if (IPAD_MINI_KEYS.has(screenKey) || (shortSide > 0 && shortSide <= 744)) {
			form = 'ipad-mini'
		} else if (IPAD_PRO_KEYS.has(screenKey) || shortSide >= 1000) {
			form = 'ipad-pro-13'
		} else {
			form = 'ipad-standard'
		}
	} else if (isIPhone) {
		device = 'iphone'
		if (IPHONE_DYNAMIC_ISLAND_KEYS.has(screenKey)) {
			form = 'iphone-dynamic-island'
		} else if (IPHONE_NOTCH_KEYS.has(screenKey)) {
			form = 'iphone-notch'
		} else if (IPHONE_LEGACY_KEYS.has(screenKey)) {
			form = 'iphone-legacy'
		} else if (safeTop >= 54) {
			form = 'iphone-dynamic-island'
		} else if (safeTop >= 40) {
			form = 'iphone-notch'
		} else if (shortSide >= 390 && longSide >= 844) {
			form = 'iphone-notch'
		} else {
			form = 'iphone-legacy'
		}
	} else if (isMobileUA || (touchPoints > 0 && Math.min(innerW, innerH) < 768)) {
		device = 'mobile'
		form = 'mobile'
	}

	let topPad = 0
	let bottomPad = 6
	if (form === 'iphone-dynamic-island') {
		topPad = safeTop + 2
		bottomPad = 4
	} else if (form === 'iphone-notch') {
		topPad = safeTop + 2
		bottomPad = 5
	} else if (form === 'iphone-legacy') {
		topPad = Math.max(safeTop, 6) + 2
		bottomPad = 6
	} else if (device === 'ipad') {
		topPad = safeTop > 0 ? safeTop + 2 : 6
		bottomPad = 6
	} else if (form === 'mobile') {
		topPad = safeTop > 0 ? safeTop + 2 : 6
		bottomPad = 6
	} else {
		topPad = 8
		bottomPad = 8
	}
	if (safeTop === 0 && topPad < 6) topPad = 6

	return {
		form,
		orientation,
		safeTop,
		topPad: Math.round(topPad * 100) / 100,
		bottomPad,
		barHeight: HEADER_BAR_HEIGHT,
		dpr: Math.round(dpr * 100) / 100,
		device,
	}
}

function clearStandaloneVars(root: HTMLElement) {
	root.classList.remove('is-pwa-standalone', 'pwa-standalone')
	for (const key of [
		'--pc-safe-top',
		'--pc-header-top-pad',
		'--pc-header-bottom-pad',
		'--pc-header-bar-height',
		'--pc-header-total',
		'--pastel-mobile-header-top',
		'--pastel-mobile-header-bottom',
		'--pastel-mobile-header-bar',
		'--pastel-mobile-header-total',
	]) {
		root.style.removeProperty(key)
	}
	delete root.dataset.iosForm
	delete root.dataset.pcOrientation
	delete root.dataset.pcDevice
	delete root.dataset.pcDpr
}

function applyProfile(root: HTMLElement, profile: SafeAreaProfile) {
	const signature = [
		profile.form,
		profile.orientation,
		profile.safeTop,
		profile.topPad,
		profile.bottomPad,
		profile.barHeight,
		profile.dpr,
		profile.device,
	].join('|')
	if (signature === lastSignature && root.classList.contains('is-pwa-standalone')) return
	lastSignature = signature

	root.classList.add('is-pwa-standalone', 'pwa-standalone')
	root.dataset.iosForm = profile.form
	root.dataset.pcOrientation = profile.orientation
	root.dataset.pcDevice = profile.device
	root.dataset.pcDpr = String(profile.dpr)

	const total = profile.topPad + profile.barHeight + profile.bottomPad
	root.style.setProperty('--pc-safe-top', `${profile.safeTop}px`)
	root.style.setProperty('--pc-header-top-pad', `${profile.topPad}px`)
	root.style.setProperty('--pc-header-bottom-pad', `${profile.bottomPad}px`)
	root.style.setProperty('--pc-header-bar-height', `${profile.barHeight}px`)
	root.style.setProperty('--pc-header-total', `${total}px`)
	root.style.setProperty('--pastel-mobile-header-top', `${profile.topPad}px`)
	root.style.setProperty('--pastel-mobile-header-bottom', `${profile.bottomPad}px`)
	root.style.setProperty('--pastel-mobile-header-bar', `${profile.barHeight}px`)
	root.style.setProperty('--pastel-mobile-header-total', `${total}px`)
}

export function syncPwaStandaloneSafeArea() {
	if (typeof window === 'undefined' || typeof document === 'undefined') return
	const root = document.documentElement
	if (!readStandalone()) {
		lastSignature = ''
		clearStandaloneVars(root)
		return
	}
	const profile = detectProfile(readSafeTop())
	applyProfile(root, profile)
}

function scheduleSync() {
	if (typeof window === 'undefined') return
	if (rafId) return
	rafId = window.requestAnimationFrame(() => {
		rafId = 0
		syncPwaStandaloneSafeArea()
	})
}

export function initPwaStandaloneSafeArea() {
	if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return
	initialized = true
	lastSignature = ''
	syncPwaStandaloneSafeArea()

	if (!listening) {
		listening = true
		window.addEventListener('resize', scheduleSync, { passive: true })
		window.addEventListener('orientationchange', () => {
			scheduleSync()
			window.setTimeout(scheduleSync, 120)
			window.setTimeout(scheduleSync, 360)
		})
		window.addEventListener('pageshow', scheduleSync)
		window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true })
		const standaloneMedia = window.matchMedia?.('(display-mode: standalone)')
		standaloneMedia?.addEventListener?.('change', scheduleSync)
		observer = new MutationObserver(() => scheduleSync())
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
	}
}
