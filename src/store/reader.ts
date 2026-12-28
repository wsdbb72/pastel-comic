import { defineStore } from 'pinia'
import pinia from '@/store/pinia'
import { STORAGE_KEYS, localStorageCache } from '@/utils/persistence'
import {
	readerImagePreference,
	type ReaderImagePreference,
} from '@/utils/reader-image-quality'
import type { ReaderManifest, ReaderManifestStatus } from '@/api/reader'

export type ReaderBackgroundTone = 'auto' | 'black' | 'paper' | 'gray'
export type ReaderFitMode = 'contain' | 'width' | 'height' | 'original'
export type ReaderDirection = 'ltr' | 'rtl'
export type ReaderLoadStatus = 'idle' | 'loading' | ReaderManifestStatus | 'unsupported' | 'error'
export type ReaderCommandName = 'next' | 'prev' | 'first' | 'last' | 'jump'

interface StoredReaderPrefs {
	background?: unknown
	direction?: unknown
	fit?: unknown
	quality?: unknown
	customWidth?: unknown
	customQuality?: unknown
	flowGap?: unknown
	flowWidth?: unknown
}

export interface ReaderUiState {
	chromeVisible: boolean
	chapterDrawerOpen: boolean
	settingsOpen: boolean
	background: ReaderBackgroundTone
	direction: ReaderDirection | ''
	fit: ReaderFitMode
	zoom: number
	panX: number
	panY: number
	flowGap: number
	flowWidth: number
	quality: ReaderImagePreference
	customWidth: number
	customQuality: number
	pdfPageCount: number
	fullscreen: boolean
	loading: boolean
	status: ReaderLoadStatus
	errorMessage: string
	compressing: boolean
	manifest: ReaderManifest | null
	finishDismissed: boolean
	finished: boolean
	collecting: boolean
	collected: boolean
	commandSeq: number
	commandName: ReaderCommandName | ''
	commandPage: number
}

const backgrounds: ReaderBackgroundTone[] = ['auto', 'black', 'paper', 'gray']
const fits: ReaderFitMode[] = ['contain', 'width', 'height', 'original']

function readStoredPrefs(): StoredReaderPrefs {
	return localStorageCache.getJson<StoredReaderPrefs>(STORAGE_KEYS.readerPrefs, {}) || {}
}

function normalizeBackground(value: unknown): ReaderBackgroundTone {
	if (value === 'theme') return 'auto'
	return backgrounds.includes(value as ReaderBackgroundTone) ? value as ReaderBackgroundTone : 'auto'
}

function normalizeDirection(value: unknown): ReaderDirection | '' {
	return value === 'ltr' || value === 'rtl' ? value : ''
}

function normalizeFit(value: unknown): ReaderFitMode {
	return fits.includes(value as ReaderFitMode) ? value as ReaderFitMode : 'contain'
}

function normalizeFlowGap(value: unknown): number {
	const numeric = Number(value)
	if (!Number.isFinite(numeric)) return 0
	return Math.min(40, Math.max(0, Math.round(numeric)))
}

function normalizeFlowWidth(value: unknown): number {
	const numeric = Number(value)
	if (!Number.isFinite(numeric) || numeric <= 0) return 0
	return Math.min(100, Math.max(40, Math.round(numeric)))
}

function normalizeCustomWidth(value: unknown): number {
	const numeric = Number(value)
	if (!Number.isFinite(numeric) || numeric <= 0) return 1200
	return Math.min(3200, Math.max(400, Math.round(numeric)))
}

function normalizeCustomQuality(value: unknown): number {
	const numeric = Number(value)
	if (!Number.isFinite(numeric) || numeric <= 0) return 75
	return Math.min(95, Math.max(40, Math.round(numeric)))
}

export const useReaderUiStore = defineStore('reader-ui', {
	state: (): ReaderUiState => {
		const stored = readStoredPrefs()
		return {
			chromeVisible: false,
			chapterDrawerOpen: false,
			settingsOpen: false,
			background: normalizeBackground(stored.background),
			direction: normalizeDirection(stored.direction),
			fit: normalizeFit(stored.fit),
			zoom: 1,
			panX: 0,
			panY: 0,
			flowGap: normalizeFlowGap(stored.flowGap),
			flowWidth: normalizeFlowWidth(stored.flowWidth),
			quality: readerImagePreference(stored.quality ?? 'auto'),
			customWidth: normalizeCustomWidth(stored.customWidth),
			customQuality: normalizeCustomQuality(stored.customQuality),
			pdfPageCount: 0,
			fullscreen: false,
			loading: true,
			status: 'idle',
			errorMessage: '',
			compressing: false,
			manifest: null,
			finishDismissed: false,
			finished: false,
			collecting: false,
			collected: false,
			commandSeq: 0,
			commandName: '',
			commandPage: 0,
		}
	},
	getters: {
		effectiveDirection: (state): ReaderDirection => state.direction || 'ltr',
		hasChrome: (state) => state.chromeVisible,
	},
	actions: {
		persistPrefs() {
			localStorageCache.setJson(STORAGE_KEYS.readerPrefs, {
				background: this.background,
				direction: this.direction || undefined,
				fit: this.fit,
				quality: this.quality,
				customWidth: this.customWidth,
				customQuality: this.customQuality,
				flowGap: this.flowGap,
				flowWidth: this.flowWidth,
			})
		},
		ensureDirection(fallback: ReaderDirection) {
			if (!this.direction) this.direction = fallback === 'rtl' ? 'rtl' : 'ltr'
		},
		setDirection(direction: ReaderDirection) {
			this.direction = direction === 'rtl' ? 'rtl' : 'ltr'
			this.persistPrefs()
		},
		setBackground(background: ReaderBackgroundTone) {
			this.background = normalizeBackground(background)
			this.persistPrefs()
		},
		setFit(fit: ReaderFitMode) {
			this.fit = normalizeFit(fit)
			this.persistPrefs()
		},
		setQuality(quality: ReaderImagePreference) {
			this.quality = readerImagePreference(quality)
			this.persistPrefs()
		},
		setCustomImage(width: number, quality: number) {
			this.customWidth = normalizeCustomWidth(width)
			this.customQuality = normalizeCustomQuality(quality)
			this.persistPrefs()
		},
		setPdfPageCount(count: number) {
			const numeric = Number(count)
			this.pdfPageCount = Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0
		},
		setFlowGap(gap: number) {
			this.flowGap = normalizeFlowGap(gap)
			this.persistPrefs()
		},
		setFlowWidth(width: number) {
			this.flowWidth = normalizeFlowWidth(width)
			this.persistPrefs()
		},
		setZoom(zoom: number, panX = 0, panY = 0) {
			const next = Number(zoom)
			this.zoom = Number.isFinite(next) ? Math.min(4, Math.max(1, Math.round(next * 100) / 100)) : 1
			if (this.zoom <= 1) {
				this.panX = 0
				this.panY = 0
			} else {
				this.panX = panX
				this.panY = panY
			}
		},
		toggleZoom() {
			if (this.zoom > 1) this.setZoom(1)
			else this.setZoom(2)
		},
		resetZoom() {
			this.setZoom(1)
		},
		/** 放大后拖动平移，平移范围限制在放大后的可视溢出区域内。 */
		panBy(deltaX: number, deltaY: number) {
			if (this.zoom <= 1) return
			const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440
			const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900
			const maxX = Math.max(0, (viewportWidth * (this.zoom - 1)) / 2)
			const maxY = Math.max(0, (viewportHeight * (this.zoom - 1)) / 2)
			this.panX = Math.min(maxX, Math.max(-maxX, this.panX + deltaX))
			this.panY = Math.min(maxY, Math.max(-maxY, this.panY + deltaY))
		},
		setFinished(value: boolean) {
			this.finished = Boolean(value)
		},
		toggleChrome(force?: boolean) {
			this.chromeVisible = typeof force === 'boolean' ? force : !this.chromeVisible
		},
		hideChrome() {
			this.chromeVisible = false
		},
		openChapterDrawer() {
			this.chapterDrawerOpen = true
			this.settingsOpen = false
		},
		openSettings() {
			this.settingsOpen = true
			this.chapterDrawerOpen = false
		},
		closePanels() {
			this.chapterDrawerOpen = false
			this.settingsOpen = false
		},
		setLoading(status: ReaderLoadStatus, message = '') {
			this.status = status
			this.errorMessage = message
			this.loading = status === 'loading' || status === 'idle' || status === 'compressing' || status === 'uncompressed'
			this.compressing = status === 'compressing' || status === 'uncompressed'
		},
		resetChapter() {
			this.loading = true
			this.status = 'loading'
			this.errorMessage = ''
			this.compressing = false
			this.manifest = null
			this.pdfPageCount = 0
			this.finishDismissed = false
			this.finished = false
			this.chapterDrawerOpen = false
			this.settingsOpen = false
			this.chromeVisible = false
			this.setZoom(1)
			this.collected = false
		},
		async runCommand(name: ReaderCommandName, page = 0) {
			this.commandName = name
			this.commandPage = page
			this.commandSeq++
		},
		dismissFinish() {
			this.finishDismissed = true
		},
		resetFinish() {
			this.finishDismissed = false
		},
	},
})

export function readerBackgroundLabelKey(tone: ReaderBackgroundTone) {
	return `reader.backgroundTone.${tone}`
}

export default useReaderUiStore
