import { defineStore } from 'pinia'
import chapterApi from '@/api/chapter'
import { displayChapterName, displayMangaName } from '@/utils/display'

export type DownloadStatus = 'queued' | 'downloading' | 'done' | 'error' | 'canceled'

export interface DownloadTask {
	id: string
	chapterId: number
	chapterName: string
	mangaId: number
	mangaName: string
	status: DownloadStatus
	progress: number
	loaded: number
	total: number
	error: string
	createdAt: number
	finishedAt?: number
}

interface DownloadChapterInput {
	chapterId: number
	chapterName?: string
	mangaId?: number
	mangaName?: string
}

const MAX_CONCURRENCY = 2
const activeControllers = new Map<string, AbortController>()
const activeTasks = new Set<string>()
let nextTaskId = 1

function isCancelError(error: any) {
	return error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError' || error?.name === 'AbortError'
}

function errorMessage(error: any) {
	const message = error?.response?.data?.message || error?.message || '下载失败'
	return String(message || '下载失败').slice(0, 200)
}

function filenameFromHeaders(headers: any, fallback: string) {
	const raw = String(headers?.['content-disposition'] || headers?.['Content-Disposition'] || '')
	const utf8 = raw.match(/filename\*=UTF-8''([^;]+)/i)
	if (utf8?.[1]) {
		try { return decodeURIComponent(utf8[1]) } catch { /* ignore */ }
	}
	const plain = raw.match(/filename="?([^";]+)"?/i)
	if (plain?.[1]) {
		try { return decodeURIComponent(plain[1]) } catch { return plain[1] }
	}
	return fallback
}

function safeFilename(name: string) {
	const trimmed = String(name || 'chapter').replace(/[\\/:*?"<>|]/g, '_').trim()
	return trimmed || 'chapter'
}

function saveBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = filename
	document.body.appendChild(link)
	link.click()
	link.remove()
	window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const useDownloadsStore = defineStore('downloads', {
	state: () => ({
		tasks: [] as DownloadTask[],
	}),
	getters: {
		activeCount: (state) => state.tasks.filter(task => task.status === 'downloading').length,
		pendingCount: (state) => state.tasks.filter(task => task.status === 'queued').length,
		hasActive(): boolean {
			return this.pendingCount > 0 || this.activeCount > 0
		},
	},
	actions: {
		enqueueChapter(input: DownloadChapterInput) {
			const chapterId = Number(input?.chapterId)
			if (!Number.isSafeInteger(chapterId) || chapterId <= 0) return null
			const existing = this.tasks.find(task =>
				task.chapterId === chapterId && (task.status === 'queued' || task.status === 'downloading'))
			if (existing) return existing
			const task: DownloadTask = {
				id: `download-${Date.now()}-${nextTaskId++}`,
				chapterId,
				chapterName: displayChapterName({
					chapterId,
					chapterName: input.chapterName,
				}, '章节'),
				mangaId: Number(input.mangaId) || 0,
				mangaName: displayMangaName({
					mangaId: input.mangaId,
					mangaName: input.mangaName,
				}, ''),
				status: 'queued',
				progress: 0,
				loaded: 0,
				total: 0,
				error: '',
				createdAt: Date.now(),
			}
			this.tasks.unshift(task)
			void this.pump()
			return task
		},

		enqueueChapters(items: DownloadChapterInput[]) {
			let count = 0
			const seen = new Set(
				this.tasks
					.filter(task => task.status === 'queued' || task.status === 'downloading')
					.map(task => task.chapterId)
			)
			for (const item of items || []) {
				const chapterId = Number(item?.chapterId)
				if (!Number.isSafeInteger(chapterId) || chapterId <= 0 || seen.has(chapterId)) continue
				seen.add(chapterId)
				if (this.enqueueChapter(item)) count += 1
			}
			return count
		},

		async enqueueManga(item: { mangaId?: number; mangaName?: string }) {
			const mangaId = Number(item?.mangaId)
			if (!Number.isSafeInteger(mangaId) || mangaId <= 0) return 0
			const res = await chapterApi.get({ mangaId, page: 0, pageSize: 0, order: 'number' })
			const chapters = Array.isArray(res?.list) ? res.list : []
			const mangaName = displayMangaName(item, '')
			return this.enqueueChapters(chapters.map((chapter: any) => ({
				chapterId: Number(chapter.chapterId),
				chapterName: chapter.chapterName,
				mangaId,
				mangaName: chapter.mangaName || mangaName,
			})))
		},

		async pump() {
			while (activeTasks.size < MAX_CONCURRENCY) {
				const next = this.tasks.find(task => task.status === 'queued')
				if (!next) break
				activeTasks.add(next.id)
				void this.runTask(next)
			}
		},

		async runTask(task: DownloadTask) {
			if (task.status !== 'queued') return
			const controller = new AbortController()
			activeControllers.set(task.id, controller)
			task.status = 'downloading'
			task.error = ''
			task.progress = 0
			task.loaded = 0
			task.total = 0
			try {
				const response = await chapterApi.download_chapter(task.chapterId, {
					signal: controller.signal,
					onProgress: (loaded, total) => {
						if (task.status !== 'downloading') return
						task.loaded = loaded
						task.total = total
						if (total > 0) task.progress = Math.min(99, Math.round((loaded / total) * 100))
					},
				})
				if (controller.signal.aborted) throw Object.assign(new Error('已取消'), { name: 'AbortError' })
				const blob = response.data instanceof Blob
					? response.data
					: new Blob([response.data || new Uint8Array()])
				const fallbackExt = String(response.headers?.['content-type'] || '').includes('pdf') ? '.pdf' : '.cbz'
				const fallbackName = `${safeFilename(task.chapterName)}${fallbackExt}`
				const filename = filenameFromHeaders(response.headers, fallbackName)
				saveBlob(blob, filename)
				task.total = blob.size
				task.loaded = blob.size
				task.progress = 100
				task.status = 'done'
				task.finishedAt = Date.now()
			} catch (error: any) {
				if (isCancelError(error) || controller.signal.aborted) {
					task.status = 'canceled'
					task.error = ''
				} else {
					task.status = 'error'
					task.error = errorMessage(error)
				}
				task.finishedAt = Date.now()
			} finally {
				activeControllers.delete(task.id)
				activeTasks.delete(task.id)
				void this.pump()
			}
		},

		cancel(id: string) {
			const task = this.tasks.find(item => item.id === id)
			if (!task) return
			if (task.status === 'queued') {
				task.status = 'canceled'
				task.finishedAt = Date.now()
				return
			}
			if (task.status === 'downloading') {
				activeControllers.get(id)?.abort()
			}
		},

		retry(id: string) {
			const task = this.tasks.find(item => item.id === id)
			if (!task || !['error', 'canceled'].includes(task.status)) return
			task.status = 'queued'
			task.progress = 0
			task.loaded = 0
			task.total = 0
			task.error = ''
			task.finishedAt = undefined
			void this.pump()
		},

		remove(id: string) {
			const task = this.tasks.find(item => item.id === id)
			if (!task) return
			if (task.status === 'downloading') activeControllers.get(id)?.abort()
			this.tasks = this.tasks.filter(item => item.id !== id)
		},

		clearFinished() {
			this.tasks = this.tasks.filter(task => task.status === 'queued' || task.status === 'downloading')
		},

		retryFailed() {
			for (const task of this.tasks) {
				if (['error', 'canceled'].includes(task.status)) this.retry(task.id)
			}
		},
	},
})
