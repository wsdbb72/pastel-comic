import {
	computed,
	onBeforeUnmount,
	onMounted,
	ref,
	unref,
	watch,
	type MaybeRefOrGetter,
	type Ref,
} from 'vue'
import { useRoute } from 'vue-router'
import { themeListKeys } from '@/views/stores/list-state'
import { type PageSizeKind } from './use-page-size'
import { useThemeListPagination } from './use-list-state'
import { useAutoPageSize } from './use-auto-page-size'

export interface ListPageResult<T> {
	list: T[]
	count: number
}

export type ListPageLoader<T> = (params: {
	page: number
	pageSize: number
	signal: AbortSignal
}) => Promise<ListPageResult<T>>

export interface UseListPageOptions<T> {
	/** 加载函数，返回 { list, count }。 */
	loader: ListPageLoader<T>
	/**
	 * 分页大小类型，默认 chapter。
	 * 可传 ref 支持动态切换，例如收藏页的漫画/章节 Tab。
	 */
	kind?: PageSizeKind | Ref<PageSizeKind>
	/** 是否在 onMounted 时自动加载，默认 true。 */
	immediate?: boolean
	/** 这些依赖变化时回到第一页并重新加载。 */
	resetDeps?: Array<Ref<any> | (() => any)>
	/**
	 * 新主题分页缓存键。未提供时使用当前路由名。
	 * 带业务上下文的列表应显式传入，例如 manga:${mediaId}。
	 */
	cacheKey?: MaybeRefOrGetter<string>
	/** Rendered grid/list whose real item and layout sizes drive automatic capacity. */
	container?: Ref<HTMLElement | null>
	layoutHeader?: Ref<HTMLElement | null>
	useItemEstimate?: boolean
	/** Space kept below the list for its pager. */
	bottomReserve?: MaybeRefOrGetter<number>
	/** Row-height model used while the real list is still behind the skeleton. */
	estimatedItemHeight?: MaybeRefOrGetter<number>
}

/**
 * 新主题通用列表分页。
 *
 * 接口结果仍属于页面局部数据；page/pageSize 由 theme-list-state 管理，
 * 因此离开列表再返回时可以恢复位置，同时不会污染旧主题的 browse store。
 */
export function useListPage<T = any>(options: UseListPageOptions<T>) {
	const { loader, kind = 'chapter', immediate = true, resetDeps = [] } = options
	const route = useRoute()

	const kindRef = computed(() => unref(kind))

	const inferredCacheKey = computed(() => themeListKeys.route(route.name || route.path))
	const autoSizing = options.container
		? useAutoPageSize(options.container, {
			kind: kindRef,
			layoutHeader: options.layoutHeader,
			useItemEstimate: options.useItemEstimate,
			bottomReserve: options.bottomReserve,
			estimatedItemHeight: options.estimatedItemHeight,
		})
		: undefined
	const autoPageSize = autoSizing?.autoPageSize
	const {
		page,
		pageSize,
		pageSizes,
		reset: resetPagination,
		setPage,
	} = useThemeListPagination(options.cacheKey || inferredCacheKey, kindRef, autoPageSize)

	// 保留完整 Ref 类型，让 Vue 模板正确解包泛型数组。
	const list = ref<T[]>([]) as Ref<T[]>
	const count = ref(0)
	const loading = ref(Boolean(options.container))
	const error = ref(false)
	const errorMessage = ref('')
	let loadSequence = 0
	let activeController: AbortController | null = null
	let mounted = false
	let pendingLoad = false
	let requestedPageSize = 0

	function isCanceledError(err: any) {
		return err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.message === 'canceled'
	}

	function isTransientError(err: any) {
		const status = Number(err?.response?.status || 0)
		return status === 0 || status === 408 || status === 429 || status >= 500
	}

	function errorText(err: any) {
		const status = Number(err?.response?.status || 0)
		if (status === 0) return '网络连接不稳定，请检查网络后重试'
		return String(err?.response?.data?.message || err?.message || '加载失败，请稍后重试')
	}

	async function load() {
		const sequence = ++loadSequence
		activeController?.abort()
		const controller = new AbortController()
		activeController = controller
		list.value = []
		count.value = 0
		loading.value = true
		error.value = false
		errorMessage.value = ''
		if (autoSizing && !autoSizing.measurementReady.value) {
			pendingLoad = true
			return
		}

		pendingLoad = false
		requestedPageSize = pageSize.value
		let succeeded = false
		try {
			for (let attempt = 0; attempt < 2; attempt++) {
				try {
					const result = await loader({ page: page.value, pageSize: pageSize.value, signal: controller.signal })
					if (sequence !== loadSequence || controller.signal.aborted) return
					list.value = result?.list || []
					count.value = Number(result?.count || 0)
					succeeded = true
					break
				} catch (err: any) {
					if (sequence !== loadSequence) return
					if (isCanceledError(err) || controller.signal.aborted) {
						list.value = []
						count.value = 0
						return
					}
					if (attempt === 0 && isTransientError(err)) {
						await new Promise<void>((resolve) => window.setTimeout(resolve, 320))
						if (sequence !== loadSequence || controller.signal.aborted) return
						continue
					}
					list.value = []
					count.value = 0
					error.value = true
					errorMessage.value = errorText(err)
					break
				}
			}
			if (!succeeded && !error.value && sequence === loadSequence && !controller.signal.aborted) {
				error.value = true
				errorMessage.value = '加载失败，请稍后重试'
			}
		} finally {
			if (sequence === loadSequence) {
				loading.value = false
				if (activeController === controller) activeController = null
			}
		}
	}

	async function pageChange(nextPage = 1, nextPageSize = pageSize.value) {
		if (nextPage < 1) return
		setPage(nextPage, nextPageSize)
		await load()
	}

	async function reset(remeasure = false) {
		if (remeasure) autoSizing?.recalculate()
		resetPagination()
		await load()
	}

	if (resetDeps.length) {
		watch(resetDeps as any, () => reset())
	}

	onMounted(() => {
		mounted = true
		if (immediate) void load()
	})

	onBeforeUnmount(() => {
		loadSequence += 1
		activeController?.abort()
		activeController = null
	})

	if (autoSizing) {
		watch(
			[pageSize, autoSizing.measurementReady],
			([value, ready]) => {
				if (!mounted || !ready) return
				if (pendingLoad || ((immediate || requestedPageSize > 0) && value !== requestedPageSize)) {
					void load()
				}
			},
			{ flush: 'post' },
		)
	}

	watch(
		kindRef,
		() => {
			if (autoSizing) {
				pendingLoad = true
				loading.value = true
				autoSizing.recalculate()
			}
		},
		{ flush: 'sync' },
	)

	return {
		page,
		pageSize,
		pageSizes,
		autoPageSize,
		measurementReady: autoSizing?.measurementReady,
		list,
		count,
		loading,
		error,
		errorMessage,
		retry: load,
		load,
		pageChange,
		reset,
	}
}
