<template>
  <div
    class="reader-page-image"
    :class="[containerClass, `is-fit-${fit}`, crop ? `is-crop is-crop-${crop}` : '', { 'is-loading': loading, 'is-failed': failed }]"
    :style="cropStyle"
  >
    <div v-if="loading && skeleton" class="rpi-skeleton" aria-hidden="true">
      <span class="rpi-skeleton-bar" />
      <span class="rpi-skeleton-bar short" />
    </div>

    <img
      v-if="displaySrc"
      ref="imageEl"
      :class="['reader-page-image__img', imgClass]"
      :style="imageStyle"
      :src="displaySrc"
      :alt="altText"
      :loading="eager ? 'eager' : 'lazy'"
      decoding="async"
      draggable="false"
      @load="handleLoad"
      @error="handleError"
      @dragstart.prevent
    />

    <div v-if="watermark && !failed" class="rpi-watermark" aria-hidden="true">
      <span>宇宙漫画</span>
      <span v-if="showWatermarkPage">· {{ page }}</span>
    </div>

    <div v-if="failed" class="rpi-error" role="alert">
      <pastel-icon name="alert-triangle" :size="20" />
      <div class="rpi-error-text">
        <strong>{{ $t('reader.imageFailed') }}</strong>
        <span>{{ reason || $t('reader.imageFailedReason') }}</span>
      </div>
      <button type="button" class="rpi-retry" @click.stop="retry">
        <pastel-icon name="refresh" :size="14" />
        <span>{{ $t('reader.retry') }}</span>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import imageApi from '@/api/image'
import { buildReaderPageUrl, normalizeReaderBaseUrl } from '@/api/reader'
import { url as apiBaseUrl } from '@/api'
import {
	readerImageRequestOptions,
	readerImageStreamOptions,
	type ReaderStreamFormat,
} from '@/utils/reader-image-quality'
import type { ReaderFitMode } from '@/store/reader'

type Props = {
	chapterId: number
	page: number
	file?: string
	mangaId?: number
	alt?: string
	imgClass?: string
	containerClass?: string | string[] | Record<string, boolean>
	crop?: '' | 'left' | 'right'
	fit?: ReaderFitMode | 'flow'
	skeleton?: boolean
	eager?: boolean
	watermark?: boolean
	showWatermarkPage?: boolean
	imageStyle?: Record<string, string>
}

const props = withDefaults(defineProps<Props>(), {
	file: '',
	mangaId: 0,
	alt: '',
	imgClass: '',
	containerClass: '',
	crop: '',
	fit: 'contain',
	skeleton: true,
	eager: false,
	watermark: true,
	showWatermarkPage: true,
	imageStyle: () => ({}),
})

const emit = defineEmits<{
	(e: 'loaded', value: { naturalWidth: number; naturalHeight: number }): void
	(e: 'error'): void
}>()

type Stage = 'primary' | 'jpeg' | 'legacy'

const stage = ref<Stage>('primary')
const retryTick = ref(0)
const loading = ref(true)
const failed = ref(false)
const reason = ref('')
const legacyUrl = ref('')
const naturalWidth = ref(0)
const naturalHeight = ref(0)
const imageEl = ref<HTMLImageElement | null>(null)
let loadToken = 0

const altText = computed(() => props.alt || `第 ${props.page} 页`)

const streamOptions = computed(() => readerImageStreamOptions.value)

const streamKey = computed(() => {
	const options = streamOptions.value
	return [props.chapterId, props.page, options.format, options.width, options.quality, options.preference].join('|')
})

const streamUrl = computed(() => {
	const options = streamOptions.value
	const format: ReaderStreamFormat = stage.value === 'jpeg' ? 'jpeg' : options.format
	const base = buildReaderPageUrl(normalizeReaderBaseUrl(apiBaseUrl), props.chapterId, props.page, {
		format,
		width: options.width,
		quality: options.quality,
	})
	return retryTick.value > 0 ? `${base}${base.includes('?') ? '&' : '?'}_r=${retryTick.value}` : base
})

const displaySrc = computed(() => {
	if (stage.value === 'legacy') return legacyUrl.value
	return streamUrl.value
})

const cropStyle = computed<Record<string, string>>(() => {
	if (!props.crop) return {}
	const defaultRatio = 0.36
	const hasNatural = naturalWidth.value > 0 && naturalHeight.value > 0
	const ratio = hasNatural
		? (naturalWidth.value / 2) / naturalHeight.value
		: defaultRatio
	const style: Record<string, string> = {
		aspectRatio: String(ratio),
		'--rpi-crop-ratio': String(ratio),
	}
	if (hasNatural) {
		style['--rpi-natural-width'] = `${Math.round(naturalWidth.value / 2)}px`
		style['--rpi-natural-height'] = `${Math.round(naturalHeight.value)}px`
	}
	return style
})

function revokeLegacy() {
	if (legacyUrl.value) {
		URL.revokeObjectURL(legacyUrl.value)
		legacyUrl.value = ''
	}
}

function resetState() {
	loadToken++
	revokeLegacy()
	stage.value = 'primary'
	loading.value = true
	failed.value = false
	reason.value = ''
	naturalWidth.value = 0
	naturalHeight.value = 0
}

function handleLoad() {
	if (stage.value === 'legacy' && !legacyUrl.value) return
	const image = imageEl.value
	const width = image?.naturalWidth || 0
	const height = image?.naturalHeight || 0
	// 忽略浏览器在 src 清空或切换时触发的空加载。
	if (width <= 0 || height <= 0) return
	naturalWidth.value = width
	naturalHeight.value = height
	loading.value = false
	failed.value = false
	emit('loaded', { naturalWidth: width, naturalHeight: height })
}

async function handleError() {
	if (loading.value === false && failed.value) return
	const token = ++loadToken
	const options = streamOptions.value
	if (stage.value === 'primary' && options.format === 'webp') {
		// 浏览器不支持 WebP/服务端编码失败时先尝试 JPEG，再回退旧的 Blob 通道。
		stage.value = 'jpeg'
		loading.value = true
		return
	}
	if (stage.value === 'primary' || stage.value === 'jpeg') {
		await fallbackToLegacy(token)
		return
	}
	fail()
}

async function fallbackToLegacy(token: number) {
	if (!props.file) {
		fail()
		return
	}
	stage.value = 'legacy'
	loading.value = true
	try {
		const result = await imageApi.chapter_img(
			props.file,
			props.page,
			props.chapterId,
			props.mangaId,
			readerImageRequestOptions.value,
		)
		if (token !== loadToken) return
		const url = typeof result === 'string' ? result : ''
		if (!url || !url.startsWith('blob:')) {
			fail()
			return
		}
		legacyUrl.value = url
		loading.value = true
		failed.value = false
		// 等 img 的 load/error 回调决定最终状态。
		const probe = new Image()
		probe.onload = () => {
			if (token !== loadToken || stage.value !== 'legacy') return
			naturalWidth.value = probe.naturalWidth
			naturalHeight.value = probe.naturalHeight
			loading.value = false
			failed.value = false
			emit('loaded', { naturalWidth: probe.naturalWidth, naturalHeight: probe.naturalHeight })
		}
		probe.onerror = () => {
			if (token === loadToken) fail()
		}
		probe.src = url
	} catch {
		if (token === loadToken) fail()
	}
}

function fail() {
	loading.value = false
	failed.value = true
	reason.value = ''
	emit('error')
}

function retry() {
	resetState()
	retryTick.value++
}

watch(
	() => [props.chapterId, props.page, props.file, streamKey.value],
	() => {
		resetState()
	},
)

// 运行中切换画质/宽度后如果已经失败，允许重新尝试。
watch(streamOptions, () => {
	if (failed.value) retry()
})

onBeforeUnmount(() => {
	loadToken++
	revokeLegacy()
})

defineExpose({ retry })
</script>

<style scoped>
.reader-page-image {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	max-width: 100%;
	min-width: 0;
	line-height: 0;
	overflow: hidden;
}

.reader-page-image.is-fit-flow {
	display: block;
	width: 100%;
	overflow: visible;
	background: var(--reader-page-placeholder, rgba(120, 126, 160, 0.08));
}

.reader-page-image.is-fit-flow .reader-page-image__img {
	width: 100%;
	max-width: 100%;
	height: auto;
	max-height: none;
}

.reader-page-image.is-fit-contain {
	width: 100%;
	height: 100%;
	max-width: 100%;
	max-height: 100%;
}

.reader-page-image.is-fit-contain .reader-page-image__img {
	width: 100%;
	height: 100%;
	max-width: 100%;
	max-height: 100%;
	object-fit: contain;
}

.reader-page-image.is-fit-width {
	width: 100%;
	height: auto;
	max-width: 100%;
}

.reader-page-image.is-fit-width .reader-page-image__img {
	width: 100%;
	max-width: 100%;
	height: auto;
	max-height: none;
	object-fit: contain;
}

.reader-page-image.is-fit-height {
	height: 100%;
	max-height: 100%;
	width: auto;
	max-width: 100%;
}

.reader-page-image.is-fit-height .reader-page-image__img {
	height: 100%;
	width: auto;
	max-height: 100%;
	max-width: 100%;
	object-fit: contain;
}

.reader-page-image.is-fit-original {
	width: auto;
	height: auto;
	max-width: none;
	max-height: none;
	overflow: visible;
}

.reader-page-image.is-fit-original .reader-page-image__img {
	width: auto;
	height: auto;
	max-width: none;
	max-height: none;
	object-fit: none;
}

.reader-page-image.is-crop {
	width: min(100%, calc((100dvh - var(--reader-top-inset, 0px)) * var(--rpi-crop-ratio, 0.36)));
	height: auto;
	max-height: 100%;
	overflow: hidden;
}

.reader-page-image.is-crop.is-fit-width {
	width: 100%;
}

.reader-page-image.is-crop.is-fit-height {
	width: min(100%, calc((100dvh - var(--reader-top-inset, 0px)) * var(--rpi-crop-ratio, 0.36)));
	height: auto;
}

.reader-page-image.is-crop.is-fit-original {
	width: var(--rpi-natural-width, auto);
	height: var(--rpi-natural-height, auto);
	max-height: none;
}

.reader-page-image.is-crop .reader-page-image__img {
	width: 100%;
	height: 100%;
	max-width: none;
	max-height: none;
	object-fit: cover;
}

.reader-page-image.is-crop-left .reader-page-image__img {
	object-position: left center;
}

.reader-page-image.is-crop-right .reader-page-image__img {
	object-position: right center;
}

.reader-page-image__img {
	display: block;
	user-select: none;
	-webkit-user-drag: none;
	background: transparent;
}

.reader-page-image.is-failed {
	width: 100%;
	min-height: 24rem;
	background: var(--reader-page-placeholder, rgba(120, 126, 160, 0.08));
}

.rpi-skeleton {
	position: absolute;
	inset: 0;
	z-index: 1;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 1.2rem;
	min-height: 100%;
	background: var(--reader-skeleton-bg, rgba(120, 126, 160, 0.10));
	overflow: hidden;
}

.reader-page-image.is-fit-flow .rpi-skeleton {
	min-height: 42vh;
}

.rpi-skeleton::after {
	content: '';
	position: absolute;
	inset: 0;
	background: linear-gradient(
		100deg,
		transparent 20%,
		var(--reader-skeleton-shine, rgba(255, 255, 255, 0.42)) 50%,
		transparent 80%
	);
	transform: translateX(-100%);
	animation: rpi-shimmer 1.5s ease-in-out infinite;
}

.rpi-skeleton-bar {
	width: 46%;
	height: 1.2rem;
	border-radius: 999px;
	background: var(--reader-skeleton-bar, rgba(120, 126, 160, 0.18));
}

.rpi-skeleton-bar.short {
	width: 24%;
}

@keyframes rpi-shimmer {
	to {
		transform: translateX(100%);
	}
}

.rpi-watermark {
	position: absolute;
	right: 1rem;
	bottom: 0.8rem;
	z-index: 2;
	display: flex;
	align-items: center;
	gap: 0.3rem;
	padding: 0.25rem 0.7rem;
	border-radius: 999px;
	background: rgba(15, 18, 32, 0.28);
	color: rgba(255, 255, 255, 0.82);
	font-size: 1rem;
	line-height: 1.4;
	letter-spacing: 0.08rem;
	pointer-events: none;
	backdrop-filter: blur(6px);
	-webkit-backdrop-filter: blur(6px);
	user-select: none;
}

.rpi-error {
	position: absolute;
	inset: 0;
	z-index: 3;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 1rem;
	padding: 1.6rem;
	background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
	color: var(--reader-glass-text, #252840);
	line-height: 1.5;
	text-align: center;
}

.rpi-error-text {
	display: flex;
	flex-direction: column;
	gap: 0.2rem;
	font-size: 1.25rem;
}

.rpi-error-text strong {
	font-size: 1.35rem;
	font-weight: 700;
}

.rpi-error-text span {
	color: var(--reader-glass-text-2, #747A98);
	font-size: 1.15rem;
}

.rpi-retry {
	display: inline-flex;
	align-items: center;
	gap: 0.5rem;
	min-height: 3.2rem;
	padding: 0 1.6rem;
	border: 1px solid var(--reader-glass-border-soft, rgba(102, 137, 245, 0.18));
	border-radius: 999px;
	background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
	color: #fff;
	font-size: 1.25rem;
	font-weight: 600;
	line-height: 1;
	cursor: pointer;
	box-shadow: 0 6px 18px rgba(102, 137, 245, 0.28);
}

@media (prefers-reduced-motion: reduce) {
	.rpi-skeleton::after {
		animation: none;
	}
}
</style>
