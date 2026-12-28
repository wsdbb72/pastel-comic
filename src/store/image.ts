import { defineStore } from 'pinia'

const TEMPORARY_IMAGE_LIMIT = 8

function revokeBlobUrl(url: string) {
	if (url.startsWith('blob:')) URL.revokeObjectURL(url)
}

/**
 * 图片 Object URL 的进程内 LRU 缓存。
 *
 * 缓存负责创建、替换和释放共享 URL。使用方只能借用，解码失败时按 URL 失效。
 */
const useImageStore = defineStore('image-cache', {
	state: () => ({
		urls: {} as Record<string, string>,
		order: [] as string[],
		temporarySlot: 0,
	}),

	actions: {
		get(file: string) {
			const url = this.urls[file]
			if (!url) return ''
			this.order = this.order.filter((key) => key !== file)
			this.order.push(file)
			return url
		},

		set(file: string, blob: Blob, limit = 0) {
			const url = URL.createObjectURL(blob)
			const previous = this.urls[file]
			this.urls[file] = url
			if (previous) revokeBlobUrl(previous)
			this.order = this.order.filter((key) => key !== file)
			this.order.push(file)

			// 0 表示无限制。正数至少保留刚写入的这一项。
			while (limit > 0 && this.order.length > Math.max(1, limit)) {
				this.remove(this.order[0])
			}
			return url
		},

		setTemporary(blob: Blob, limit = 0) {
			// 临时图片与普通图片共用 LRU 额度，但不能按文件名命中（例如过期封面）。
			// 循环使用有限个槽位，避免用户关闭缓存上限时无限保留一次性 URL。
			const key = JSON.stringify(['temporary', this.temporarySlot])
			this.temporarySlot = (this.temporarySlot + 1) % TEMPORARY_IMAGE_LIMIT
			return this.set(key, blob, limit)
		},

		remove(file: string) {
			const url = this.urls[file]
			delete this.urls[file]
			this.order = this.order.filter((key) => key !== file)
			if (url) revokeBlobUrl(url)
		},

		invalidate(url: string) {
			// 旧请求的 error 回调不能删掉同一文件后来加载的新 URL。
			const file = this.order.find((key) => this.urls[key] === url)
			if (file) this.remove(file)
		},

		clear() {
			const urls = Object.values(this.urls as Record<string, string>)
			this.urls = {}
			this.order = []
			this.temporarySlot = 0
			for (const url of urls) revokeBlobUrl(url)
		},
	},
})

export default useImageStore
