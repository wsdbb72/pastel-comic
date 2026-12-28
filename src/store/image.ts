import { defineStore } from 'pinia'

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

			while (limit > 0 && this.order.length > Math.max(1, limit)) {
				this.remove(this.order[0])
			}
			return url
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
			for (const url of urls) revokeBlobUrl(url)
		},
	},
})

export default useImageStore
