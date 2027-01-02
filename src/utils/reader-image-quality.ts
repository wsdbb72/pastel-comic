import { readerCustomQuality, readerCustomWidth } from './compression-estimate';
import { applyCoverCompressionConfig } from './cover-compression';
import { computed, ref } from 'vue';
import serveSettingApi from '@/api/serve-setting';
import { userConfig } from '@/store';

export const readerImageProfiles = ['original', 'high', 'balanced', 'compact', 'custom'] as const;
export type ReaderImageProfile = (typeof readerImageProfiles)[number];
/** auto：根据视口宽度与设备像素比自动选择流式宽度分档。 */
export type ReaderImagePreference = ReaderImageProfile | 'default' | 'auto';
export type ReaderStreamFormat = 'webp' | 'jpeg' | 'original';

export function isReaderImageProfile(value: unknown): value is ReaderImageProfile {
	return readerImageProfiles.some(profile => profile === value);
}

export function readerImagePreference(value: unknown): ReaderImagePreference {
	if (value === 'auto') return 'auto';
	return isReaderImageProfile(value) ? value : 'default';
}

export type ReaderImageOptions = { profile: ReaderImageProfile; width?: number; quality?: number };

export interface ReaderStreamOptions {
	preference: ReaderImagePreference;
	profile: ReaderImageProfile;
	format: ReaderStreamFormat;
	width?: number;
	quality?: number;
}

export const readerImageWidthBuckets = [960, 1280, 1600, 2048, 2560] as const;

/**
 * 自动画质宽度分档：视口宽度 × min(DPR, 2) 向上取整后吸附到最近的更大分档；
 * 超过 2560 时不再限制宽度（返回 undefined，由服务端按原图输出）。
 */
export function autoReaderImageWidth(
	viewportWidth: number,
	devicePixelRatio = 1,
): number | undefined {
	const width = Number(viewportWidth);
	const dpr = Number(devicePixelRatio);
	const target = Math.ceil((Number.isFinite(width) && width > 0 ? width : 1440) * Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, 2));
	if (target > readerImageWidthBuckets[readerImageWidthBuckets.length - 1]) return undefined;
	return readerImageWidthBuckets.find(bucket => bucket >= target) ?? undefined;
}

export interface ReaderStreamEnv {
	viewportWidth?: number;
	dpr?: number;
	serverProfile?: ReaderImageProfile | null;
	customWidth?: number;
	customQuality?: number;
}

export function buildReaderStreamOptions(
	preference: ReaderImagePreference,
	env: ReaderStreamEnv = {},
): ReaderStreamOptions {
	if (preference === 'auto') {
		return {
			preference,
			profile: 'original',
			format: 'webp',
			width: autoReaderImageWidth(env.viewportWidth ?? 1440, env.dpr ?? 1),
		};
	}
	const profile: ReaderImageProfile = preference === 'default'
		? (isReaderImageProfile(env.serverProfile) ? env.serverProfile : 'original')
		: preference;
	if (profile === 'original') {
		return { preference, profile: 'original', format: 'original' };
	}
	if (profile === 'custom') {
		return {
			preference,
			profile,
			format: 'webp',
			width: readerCustomWidth(env.customWidth),
			quality: readerCustomQuality(env.customQuality),
		};
	}
	if (profile === 'high') {
		return { preference, profile, format: 'webp', width: 2560, quality: 85 };
	}
	if (profile === 'compact') {
		return { preference, profile, format: 'webp', width: 1280, quality: 75 };
	}
	return { preference, profile: 'balanced', format: 'webp', width: 1600, quality: 80 };
}

export const readerImageQualityOverride = ref<ReaderImageOptions>();
/** 阅读器内设置面板选择的画质偏好（与旧主题的服务器画质选择并行兼容）。 */
export const readerImagePreferenceOverride = ref<ReaderImagePreference | ''>();
export const readerCompressionAvailable = ref<boolean>();
export const readerServerDefaultProfile = ref<ReaderImageProfile>();

export const readerServerCustomWidth = ref(1200);
export const readerServerCustomQuality = ref(75);

const readerViewportVersion = ref(0);

export function refreshReaderViewport() {
	readerViewportVersion.value++;
}

function effectiveReaderPreference(): ReaderImagePreference {
	if (readerImagePreferenceOverride.value) return readerImagePreferenceOverride.value;
	return readerImagePreference(userConfig.readImageQuality);
}

export const readerImageRequestOptions = computed<ReaderImageOptions>((previous) => {
	const override = readerImageQualityOverride.value;
	const preference = effectiveReaderPreference();
	// auto 仅用于流式请求；旧 /api/image 兜底与下载按原图处理。
	const resolvedProfile: ReaderImageProfile = preference === 'auto'
		? 'original'
		: isReaderImageProfile(preference)
			? preference
			: readerServerDefaultProfile.value ?? 'original';
	const profile = readerCompressionAvailable.value === false
		? 'original'
		: override?.profile ?? resolvedProfile;
	const followingServer = preference === 'default';
	const width = profile === 'custom'
		? readerCustomWidth(override?.width ?? (followingServer ? readerServerCustomWidth.value : userConfig.readImageCustomWidth))
		: undefined;
	const quality = profile === 'custom'
		? readerCustomQuality(override?.quality ?? (followingServer ? readerServerCustomQuality.value : userConfig.readImageCustomQuality))
		: undefined;
	if (previous?.profile === profile && previous.width === width && previous.quality === quality) return previous;
	return { profile, width, quality };
});

export const readerImageStreamOptions = computed<ReaderStreamOptions>((previous) => {
	// 视口变化时重新读取窗口尺寸。
	readerViewportVersion.value;
	const preference = effectiveReaderPreference();
	const override = readerImageQualityOverride.value;
	if (readerCompressionAvailable.value === false) {
		const original: ReaderStreamOptions = { preference, profile: 'original', format: 'original' };
		if (previous
			&& previous.preference === original.preference
			&& previous.profile === original.profile
			&& previous.format === original.format
			&& previous.width === undefined
			&& previous.quality === undefined) {
			return previous;
		}
		return original;
	}
	const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
	const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
	const next = buildReaderStreamOptions(preference, {
		viewportWidth,
		dpr,
		serverProfile: override?.profile ?? readerServerDefaultProfile.value ?? null,
		customWidth: override?.width ?? (preference === 'default' ? readerServerCustomWidth.value : userConfig.readImageCustomWidth),
		customQuality: override?.quality ?? (preference === 'default' ? readerServerCustomQuality.value : userConfig.readImageCustomQuality),
	});
	if (previous
		&& previous.preference === next.preference
		&& previous.profile === next.profile
		&& previous.format === next.format
		&& previous.width === next.width
		&& previous.quality === next.quality) {
		return previous;
	}
	return next;
});

export const readerImageProfile = computed(() => readerImageRequestOptions.value.profile);

let capabilityRequest: Promise<void> | undefined;
let lastConfigLoad = 0;

export function applyReaderCompressionConfig(config?: { enabled?: unknown; defaultProfile?: unknown; customWidth?: unknown; customQuality?: unknown }) {
	readerCompressionAvailable.value = config?.enabled === 1 || config?.enabled === true;
	const profile = config?.defaultProfile;
	readerServerDefaultProfile.value = isReaderImageProfile(profile) ? profile : undefined;
	readerServerCustomWidth.value = readerCustomWidth(config?.customWidth);
	readerServerCustomQuality.value = readerCustomQuality(config?.customQuality);
}

export function refreshReaderCompressionAvailability(force = false) {
	if (capabilityRequest && !force) return capabilityRequest;
	if (!force && Date.now() - lastConfigLoad < 15_000) return Promise.resolve();
	const request: Promise<void> = serveSettingApi.get().then((settings) => {
		if (capabilityRequest !== request) return;
		applyReaderCompressionConfig(settings?.imageCompress);
		applyCoverCompressionConfig(settings?.coverCompress);
		lastConfigLoad = Date.now();
	}).catch(() => {
		// Keep the last known capability during transient connection failures.
	}).finally(() => {
		if (capabilityRequest === request) capabilityRequest = undefined;
	});
	capabilityRequest = request;
	return request;
}
