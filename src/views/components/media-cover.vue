<template>
	<div ref="rootEl" :class="['t-cover', `t-cover--${variant}`]" :style="styleObj">
		<span v-if="!src && !file && !coverId" class="t-cover__placeholder" aria-hidden="true">
			<PastelIcon name="folder" :size="34" />
		</span>
		<slot />
	</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import imageApi from '@/api/image'
import PastelIcon from '@/components/pastel-icon.vue'
import { coverCompressionSignature } from '@/utils/cover-compression'

const props = withDefaults(
	defineProps<{
		file?: string
		coverKind?: 'manga' | 'chapter'
		coverId?: number
		coverVersion?: string
		seed?: number
		variant?: 'A' | 'B' | 'D'
		fit?: 'contain' | 'cover'
	}>(),
	{
		file: '',
		seed: 0,
		variant: 'A',
		fit: 'contain',
	}
)

const rootEl = ref<HTMLElement | null>(null)
const src = ref<string>('')
let observer: IntersectionObserver | null = null
let requestController: AbortController | null = null
let loadSequence = 0

function cancelLoad() {
	loadSequence++
	requestController?.abort()
	requestController = null
}

async function load() {
	cancelLoad()
	if (!props.file && !props.coverId) {
		src.value = ''
		return
	}

	const file = props.file
	const sequence = loadSequence
	const controller = new AbortController()
	requestController = controller

	try {
		const options = {
			file,
			priority: 100,
			signal: controller.signal,
		}
		const nextSrc = props.coverKind
			? await imageApi.getCover({ ...options, kind: props.coverKind, id: props.coverId, version: props.coverVersion })
			: await imageApi.get(options)
		if (sequence === loadSequence && file === props.file) {
			src.value = nextSrc
			observer?.disconnect()
			observer = null
		}
	} catch (error) {
		if (!(error instanceof Error) || error.name !== 'AbortError') {
			console.warn('封面加载失败', error)
		}
	} finally {
		if (requestController === controller) requestController = null
	}
}

function startObserving() {
	if (!rootEl.value) return
	observer?.disconnect()
	observer = new IntersectionObserver((entries) => {
		for (const e of entries) {
			if (e.isIntersecting) {
				if (!src.value && !requestController) void load()
			} else if (!src.value) {
				cancelLoad()
			}
		}
	})
	observer.observe(rootEl.value)
}

onMounted(() => {
	startObserving()
})

onBeforeUnmount(() => {
	observer?.disconnect()
	observer = null
	cancelLoad()
})

watch(
	[() => props.file, () => props.coverKind, () => props.coverId, () => props.coverVersion],
	() => {
		cancelLoad()
		src.value = ''
		startObserving()
	}
)

watch(coverCompressionSignature, () => {
	if (!props.coverKind) return
	if (src.value) void load()
	else {
		cancelLoad()
		startObserving()
	}
})

const gradient = computed(() => {
	const n = Math.abs(Number(props.seed) || 0)
	const palette: [string, string][] = [
		['#FFB5A7', '#FEC89A'],
		['#A0C4FF', '#BDB2FF'],
		['#B9FBC0', '#A0E8AF'],
		['#FDCB82', '#F7B267'],
		['#CDB4DB', '#FFC8DD'],
		['#90DBF4', '#8EECF5'],
	]
	return palette[n % palette.length]
})

const styleObj = computed<Record<string, string>>(() => {
	const fallback = `linear-gradient(135deg, ${gradient.value[0]}, ${gradient.value[1]})`
	// 图片层加载失败时浏览器会透出下层渐变，避免封面出错变成空白块。
	const image = src.value ? `url("${src.value}"), ` : ''
	return {
		backgroundImage: `${image}${fallback}`,
		backgroundSize: props.fit,
		backgroundPosition: 'center',
		backgroundRepeat: 'no-repeat',
	}
})
</script>

<style scoped>
.t-cover {
	position: relative;
	width: 100%;
	height: 100%;
	overflow: hidden;
	border-radius: inherit;
	background-size: contain;
	background-position: center;
	background-repeat: no-repeat;
}

.t-cover--A {
	background-color: var(--pastel-bg-soft, #F0EFF8);
}

.t-cover--B {
	background-color: #f3f4f6;
}

.t-cover--D {
	background-color: var(--bg2);
}

.t-cover__placeholder {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: rgba(255, 255, 255, 0.82);
	pointer-events: none;
	text-shadow: 0 2px 10px rgba(52, 60, 120, 0.24);
}
</style>
