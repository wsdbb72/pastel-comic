import { nextTick, onMounted, onUnmounted } from 'vue'

const SWIPE_DISTANCE = 56
const SWIPE_AXIS_RATIO = 1.4
const DIRECTION_LOCK_DISTANCE = 8
const DIRECTION_LOCK_RATIO = 1.15
const MAX_DRAG_RATIO = 0.42
const OVER_DRAG_RESISTANCE = 0.2
const DRAG_SETTLE_DURATION = 180
const FOLLOW_UP_CLICK_TIMEOUT = 400
/** 左右各 30% 为上一页/下一页热区，中间 40% 用来切换控件。 */
export const TAP_SIDE_RATIO = 0.3
const DOUBLE_TAP_INTERVAL = 320
const DOUBLE_TAP_DISTANCE = 32
const DOUBLE_TAP_MAX_DURATION = 320

interface PagedReaderNavigationOptions {
	previous: () => boolean | void | Promise<boolean | void>
	next: () => boolean | void | Promise<boolean | void>
	canPrevious: () => boolean
	canNext: () => boolean
	toggleControls: () => void
	isReversed: () => boolean
	/** 双击图片切换 2x 缩放（桌面也可使用 Ctrl + 滚轮）。 */
	onDoubleTap?: () => void
	/** 放大后左右拖动改为平移画面，不再触发翻页滑动。 */
	isZoomed?: () => boolean
	onPan?: (deltaX: number, deltaY: number) => void
	onPanEnd?: () => void
}

/**
 * Paged-reader navigation with 30/40/30 tap zones.
 *
 * Taps on the outer 30% turn pages (direction-aware); the middle 40% toggles
 * reader chrome. Touch/pen horizontal swipes turn pages, double tap toggles
 * zoom, and while zoomed the surface pans instead of turning pages.
 */
export function usePagedReaderNavigation(options: PagedReaderNavigationOptions) {
	let pointerId: number | null = null
	let readerSurface: HTMLElement | null = null
	let startX = 0
	let startY = 0
	let lastPanX = 0
	let lastPanY = 0
	let pointerStartTime = 0
	let pointerType = ''
	let gestureAxis: 'pending' | 'horizontal' | 'vertical' | 'pan' = 'pending'
	let gestureTransitioning = false
	let activeExitAnimation: Animation | null = null
	let resetFrameId = 0
	let unmounted = false
	let suppressClick = false
	let suppressClickTimer = 0
	let lastTapTime = 0
	let lastTapX = 0
	let lastTapY = 0
	let pendingTapTimer = 0
	let pendingTapX = 0
	let pendingTapY = 0

	function turnLeft() {
		if (options.isReversed()) return options.next()
		return options.previous()
	}

	function canTurnLeft() {
		if (options.isReversed()) return options.canNext()
		return options.canPrevious()
	}

	function turnRight() {
		if (options.isReversed()) return options.previous()
		return options.next()
	}

	function canTurnRight() {
		if (options.isReversed()) return options.canPrevious()
		return options.canNext()
	}

	function zoomed() {
		return Boolean(options.isZoomed?.())
	}

	function clearPendingTap() {
		window.clearTimeout(pendingTapTimer)
		pendingTapTimer = 0
		lastTapTime = 0
	}

	function handleReaderPointerDown(event: PointerEvent) {
		if (gestureTransitioning) return
		if (!event.isPrimary) return
		// 跳过按钮、输入框等可交互元素（包括按钮内部 SVG 图标），避免吞掉裂图重试点击。
		if (isEditableTarget(event.target)) return
		const isTouch = event.pointerType === 'touch' || event.pointerType === 'pen'
		// 桌面端只有放大后才允许鼠标拖动平移；普通鼠标点击走 click 热区。
		if (!isTouch && !(event.pointerType === 'mouse' && zoomed() && event.button === 0)) return
		pointerId = event.pointerId
		pointerType = event.pointerType || 'mouse'
		pointerStartTime = Date.now()
		readerSurface = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
		startX = event.clientX
		startY = event.clientY
		lastPanX = event.clientX
		lastPanY = event.clientY
		gestureAxis = 'pending'
		if (!zoomed()) resetDragPosition()

		try {
			readerSurface?.setPointerCapture(event.pointerId)
		} catch {
			// Pointer capture is an enhancement; the gesture still works without it.
		}
	}

	function handleReaderPointerMove(event: PointerEvent) {
		if (pointerId !== event.pointerId || !readerSurface) return

		if (zoomed()) {
			const movedDistance = Math.max(Math.abs(event.clientX - startX), Math.abs(event.clientY - startY))
			if (gestureAxis !== 'pan') {
				if (movedDistance <= 6) return
				gestureAxis = 'pan'
				clearPendingTap()
				suppressFollowUpClick()
				readerSurface.classList.add('is-reader-dragging')
			}
			const deltaX = event.clientX - lastPanX
			const deltaY = event.clientY - lastPanY
			lastPanX = event.clientX
			lastPanY = event.clientY
			if (deltaX || deltaY) {
				event.preventDefault()
				options.onPan?.(deltaX, deltaY)
			}
			return
		}

		if (gestureAxis === 'vertical' || gestureAxis === 'pan') return
		const deltaX = event.clientX - startX
		const deltaY = event.clientY - startY
		const horizontalDistance = Math.abs(deltaX)
		const verticalDistance = Math.abs(deltaY)

		if (gestureAxis === 'pending') {
			if (Math.max(horizontalDistance, verticalDistance) < DIRECTION_LOCK_DISTANCE) return
			if (horizontalDistance > verticalDistance * DIRECTION_LOCK_RATIO) {
				gestureAxis = 'horizontal'
				clearPendingTap()
				readerSurface.classList.add('is-reader-dragging')
			} else if (verticalDistance > horizontalDistance * DIRECTION_LOCK_RATIO) {
				gestureAxis = 'vertical'
				clearPendingTap()
				return
			} else {
				return
			}
		}

		event.preventDefault()
		readerSurface.style.setProperty('--reader-drag-x', `${getResistedDrag(deltaX, readerSurface.clientWidth)}px`)
	}

	function handleReaderPointerUp(event: PointerEvent) {
		if (pointerId !== event.pointerId) return

		const deltaX = event.clientX - startX
		const deltaY = event.clientY - startY
		const horizontalDistance = Math.abs(deltaX)
		const verticalDistance = Math.abs(deltaY)
		const wasHorizontalDrag = gestureAxis === 'horizontal'
		const wasPan = gestureAxis === 'pan'
		const duration = Date.now() - pointerStartTime
		const isMoved = Math.max(horizontalDistance, verticalDistance) > 10

		if (wasPan || (zoomed() && isMoved)) {
			clearPendingTap()
			finishPointer(event.pointerId)
			suppressFollowUpClick()
			options.onPanEnd?.()
			return
		}

		const isSwipe = wasHorizontalDrag
			&& horizontalDistance >= SWIPE_DISTANCE
			&& horizontalDistance > verticalDistance * SWIPE_AXIS_RATIO
		if (!isSwipe) {
			const surface = finishPointer(event.pointerId)
			if (isMoved) {
				clearPendingTap()
				suppressFollowUpClick()
				return
			}
			if ((pointerType !== 'mouse' || zoomed()) && surface) {
				// 触屏点击及放大态桌面双击在 pointerup 统一处理；双击窗口内延迟单次点击，
				// 避免第一下就翻页或闪烁控件导致双击缩放/还原体验异常。
				suppressFollowUpClick()
				const now = Date.now()
				const isDoubleTap = duration <= DOUBLE_TAP_MAX_DURATION
					&& now - lastTapTime <= DOUBLE_TAP_INTERVAL
					&& Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) <= DOUBLE_TAP_DISTANCE
				if (isDoubleTap) {
					clearPendingTap()
					options.onDoubleTap?.()
					return
				}
				lastTapTime = now
				lastTapX = event.clientX
				lastTapY = event.clientY
				pendingTapX = event.clientX
				pendingTapY = event.clientY
				window.clearTimeout(pendingTapTimer)
				pendingTapTimer = window.setTimeout(() => {
					pendingTapTimer = 0
					if (!unmounted) applyTap(surface, pendingTapX, pendingTapY)
				}, DOUBLE_TAP_INTERVAL)
			}
			return
		}

		clearPendingTap()
		// Touch browsers may dispatch a click after pointerup. Consume it after
		// either a page swipe or a vertical scroll so neither toggles the controls.
		suppressFollowUpClick()
		const surface = finishPointer(event.pointerId, false)
		if (!surface) return

		const canTurn = deltaX < 0 ? canTurnRight() : canTurnLeft()
		const turnPage = deltaX < 0 ? turnRight : turnLeft
		if (!canTurn) {
			turnPage()
			resetDragPosition(surface)
			return
		}

		void settleCommittedSwipe(surface, deltaX, turnPage).catch((error) => {
			console.warn('Failed to change reader page after swipe', error)
		})
	}

	function handleReaderPointerCancel(event: PointerEvent) {
		if (pointerId === event.pointerId) {
			const wasPan = gestureAxis === 'pan' || zoomed()
			finishPointer(event.pointerId)
			if (wasPan) options.onPanEnd?.()
		}
	}

	function getResistedDrag(deltaX: number, surfaceWidth: number) {
		const maxDrag = Math.max(surfaceWidth * MAX_DRAG_RATIO, SWIPE_DISTANCE)
		const distance = Math.abs(deltaX)
		if (distance <= maxDrag) return deltaX

		const resistedDistance = maxDrag + (distance - maxDrag) * OVER_DRAG_RESISTANCE
		return Math.sign(deltaX) * Math.min(resistedDistance, surfaceWidth * 0.55)
	}

	function resetDragPosition(surface = readerSurface) {
		surface?.classList.remove('is-reader-dragging', 'is-reader-settling', 'is-reader-resetting')
		surface?.style.setProperty('--reader-drag-x', '0px')
	}

	function finishPointer(id: number, resetPosition = true) {
		const surface = readerSurface
		if (resetPosition) resetDragPosition(surface)

		try {
			if (surface?.hasPointerCapture(id)) surface.releasePointerCapture(id)
		} catch {
			// The browser may already have released capture after pointercancel.
		}

		pointerId = null
		readerSurface = null
		gestureAxis = 'pending'
		return surface
	}

	async function settleCommittedSwipe(
		surface: HTMLElement,
		deltaX: number,
		turnPage: () => boolean | void | Promise<boolean | void>,
	) {
		gestureTransitioning = true
		const pageElement = surface.querySelector<HTMLElement>('.single-page-img-box, .double-page-img-box, .half-page-img-box')
		const renderedOffset = Number.parseFloat(surface.style.getPropertyValue('--reader-drag-x'))
		const currentOffset = Number.isFinite(renderedOffset)
			? renderedOffset
			: getResistedDrag(deltaX, surface.clientWidth)
		const exitDistance = Math.max(surface.clientWidth, window.innerWidth) * Math.sign(deltaX)
		const remainingDistance = exitDistance - currentOffset
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		const exitAnimation = pageElement?.animate(
			[
				{ transform: 'translateX(0)' },
				{ transform: `translateX(${remainingDistance}px)` },
			],
			{
				duration: reducedMotion ? 0 : DRAG_SETTLE_DURATION,
				easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
				fill: 'forwards',
			},
		)
		activeExitAnimation = exitAnimation ?? null
		surface.classList.remove('is-reader-dragging')

		try {
			await exitAnimation?.finished
			if (unmounted) return
			// The outgoing page is now fully outside the viewport. Load the next
			// image without the reader's regular Vue transition, then reveal it at
			// the neutral position instead of sliding the old image back.
			await Promise.resolve(turnPage())
			if (unmounted) return
			await nextTick()
			if (unmounted) return
			surface.classList.add('is-reader-resetting')
			surface.style.setProperty('--reader-drag-x', '0px')
			exitAnimation?.cancel()
			void surface.offsetWidth
			resetFrameId = window.requestAnimationFrame(() => {
				resetFrameId = 0
				if (!unmounted) surface.classList.remove('is-reader-resetting')
			})
		} catch (error) {
			if (!unmounted && !(error instanceof DOMException && error.name === 'AbortError')) {
				throw error
			}
		} finally {
			if (activeExitAnimation === exitAnimation) activeExitAnimation = null
			exitAnimation?.cancel()
			surface.classList.remove('is-reader-dragging', 'is-reader-settling')
			surface.style.setProperty('--reader-drag-x', '0px')
			gestureTransitioning = false
		}
	}

	function suppressFollowUpClick() {
		suppressClick = true
		window.clearTimeout(suppressClickTimer)
		suppressClickTimer = window.setTimeout(() => {
			suppressClick = false
		}, FOLLOW_UP_CLICK_TIMEOUT)
	}

	function applyTap(surface: HTMLElement, clientX: number, _clientY: number) {
		if (gestureTransitioning) return
		const bounds = surface.getBoundingClientRect()
		if (!bounds.width) return
		if (zoomed()) {
			options.toggleControls()
			return
		}
		const tapRatio = (clientX - bounds.left) / bounds.width
		if (tapRatio < TAP_SIDE_RATIO) {
			turnLeft()
		} else if (tapRatio > 1 - TAP_SIDE_RATIO) {
			turnRight()
		} else {
			options.toggleControls()
		}
	}

	function handleReaderClick(event: MouseEvent) {
		if (suppressClick) {
			suppressClick = false
			window.clearTimeout(suppressClickTimer)
			event.preventDefault()
			event.stopPropagation()
			return
		}
		if (gestureTransitioning || event.button !== 0 || isEditableTarget(event.target)) return
		const surface = event.currentTarget
		if (!(surface instanceof HTMLElement)) return
		// 触屏点击已在 pointerup 处理并通过 suppressClick 吞掉合成 click。
		applyTap(surface, event.clientX, event.clientY)
	}

	function isEditableTarget(target: EventTarget | null) {
		if (!(target instanceof Element)) return false
		return (target instanceof HTMLElement && target.isContentEditable)
			|| Boolean(target.closest('a, input, textarea, select, button, [role="button"], [role="slider"]'))
	}

	onMounted(() => {
		// 键盘导航由 ReaderShell 统一接管（需与抽屉/设置/全屏分层协作）。
	})
	onUnmounted(() => {
		unmounted = true
		window.clearTimeout(suppressClickTimer)
		window.clearTimeout(pendingTapTimer)
		if (resetFrameId) {
			window.cancelAnimationFrame(resetFrameId)
			resetFrameId = 0
		}
		activeExitAnimation?.cancel()
		activeExitAnimation = null
		resetDragPosition()
	})

	return {
		handleReaderClick,
		handleReaderPointerDown,
		handleReaderPointerMove,
		handleReaderPointerUp,
		handleReaderPointerCancel,
	}
}
