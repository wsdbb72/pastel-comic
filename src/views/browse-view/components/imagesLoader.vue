<template>
  <div class="reader-loader" aria-live="polite">
    <!-- 初始加载骨架：不再使用全屏遮罩阻断阅读 -->
    <div v-if="showSkeleton" class="reader-loading-skeleton" aria-hidden="true">
      <div class="rls-page">
        <span class="rls-line" />
        <span class="rls-line short" />
        <span class="rls-line" />
      </div>
      <div class="rls-hint">
        <span class="rls-spinner" />
        <span>{{ loadingText }}</span>
      </div>
    </div>

    <!-- 章节级失败：内联卡片 + 重试 -->
    <div v-else-if="showErrorCard" class="reader-load-error" role="alert">
      <div class="rle-card">
        <pastel-icon name="alert-triangle" :size="26" />
        <div class="rle-title">{{ errorMessage }}</div>
        <button type="button" class="rle-retry" @click="retryLoad">
          <pastel-icon name="refresh" :size="15" />
          <span>{{ $t('reader.retry') }}</span>
        </button>
      </div>
    </div>

    <!-- 部分页已可读但仍在后台解压：右上角液态玻璃胶囊 -->
    <transition name="reader-capsule">
      <div v-if="showCompressCapsule" class="reader-compress-capsule">
        <span class="rcc-spinner" aria-hidden="true" />
        <span>{{ $t('reader.decompressing') }}</span>
      </div>
    </transition>

    <!-- 已有页面但后台失败：紧凑重试胶囊 -->
    <div v-if="showErrorPill" class="reader-error-pill" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" @click="retryLoad">{{ $t('reader.retry') }}</button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import chapterApi from '@/api/chapter';
import i18n from '@/i18n';
import imageApi from '@/api/image';
import { ensureReaderSession, getReaderManifest, type ReaderManifest } from '@/api/reader';
import placeholder from '@/assets/s-blue-high.png';
import useBrowseStore from '@/store/browse';
import { useReaderUiStore } from '@/store/reader';

const route = useRoute();
const browseStore = useBrowseStore();
const readerUi = useReaderUiStore();

const errorMessage = ref('');
const waitTime = ref(0);
const maxWaitTime = 60;
const compressState = ref<'loadingImages' | 'compressing' | 'compressed' | 'failed'>('loadingImages');
let intervalId: ReturnType<typeof setInterval> | undefined;
let retryId: ReturnType<typeof setTimeout> | undefined;
let loadId = 0;
let loadController: AbortController | undefined;

const emit = defineEmits<{
  (e: 'page_change', page: number): void;
}>();

const hasPages = computed(() => browseStore.imagePathList.length > 0 || Boolean(browseStore.pdfPath));
const showSkeleton = computed(() => readerUi.loading && !hasPages.value && !errorMessage.value && !browseStore.imageLoaded);
const showErrorCard = computed(() => Boolean(errorMessage.value) && !hasPages.value);
const showErrorPill = computed(() => Boolean(errorMessage.value) && hasPages.value);
const showCompressCapsule = computed(() => !errorMessage.value && (readerUi.compressing || (readerUi.status === 'compressing' || readerUi.status === 'uncompressed')) && (hasPages.value || readerUi.loading));
const loadingText = computed(() => {
  if (readerUi.status === 'compressing' || readerUi.status === 'uncompressed') return i18nText('reader.decompressing');
  return i18nText('reader.loading');
});

function i18nText(key: string) {
  return i18n.global.t(key);
}

onMounted(() => {
  void chapter_images_load();
});
onBeforeUnmount(cancelLoad);

function cancelLoad() {
  // get_images 不支持取消，先让在途响应失效，避免超时后再次安排轮询。
  loadId++;
  loadController?.abort();
  loadController = undefined;
  stopTimers();
}

function stopTimers() {
  clearInterval(intervalId);
  clearTimeout(retryId);
  intervalId = undefined;
  retryId = undefined;
}

function retryLoad() {
  void chapter_images_load();
}

function startWaitTimer(current: number) {
  waitTime.value = 0;
  intervalId = setInterval(() => {
    if (current !== loadId) return;
    if (++waitTime.value >= maxWaitTime) fail_loader(i18nFallback('reader.timeout', '加载超时，请重试。'));
  }, 1000);
}

function i18nFallback(key: string, fallback: string) {
  const translated = i18nText(key);
  return translated || fallback;
}

function currentChapterId(override?: number) {
  const value = Number(override || route.query.chapterId || route.params.chapterId);
  return Number.isFinite(value) && value > 0 ? value : browseStore.chapterId;
}

function clampPage(page: number) {
  const count = browseStore.pageCount;
  if (!Number.isFinite(count) || count <= 0) return 1;
  return Math.min(Math.max(1, Math.floor(page || 1)), count);
}

function emitPageChange(page = browseStore.page || 1) {
  emit('page_change', clampPage(page));
}

function ensureChapterMeta() {
  if (!browseStore.chapterList.length) {
    void browseStore.load_chapter_list().catch(() => {});
  }
  if (!browseStore.bookmarkList.length) {
    void browseStore.load_bookmark_list().catch(() => {});
  }
  void browseStore.save_history().catch(() => {});
}

function applyList(list: string[], complete: boolean, partial = false) {
  const normalized = list.map((item) => item || '');
  const changed = normalized.length !== browseStore.imagePathList.length
    || normalized.some((item, index) => item !== browseStore.imagePathList[index]);
  if (changed) {
    browseStore.imagePathList = normalized;
    browseStore.imageFileList = [];
  }
  if (complete || partial) {
    if (normalized.length > 0 || complete) {
      browseStore.imageLoaded = true;
    }
  }
  if (changed || complete) {
    ensureChapterMeta();
    emitPageChange(browseStore.page || 1);
  }
}

function buildPaddedList(legacyList: string[], pageCountHint: number) {
  const hint = Number.isFinite(pageCountHint) ? Math.max(0, pageCountHint) : 0;
  const length = Math.max(hint, legacyList.length);
  return Array.from({ length }, (_, index) => legacyList[index] || '');
}

function finish_loader() {
  browseStore.imageLoaded = true;
  compressState.value = 'compressed';
  errorMessage.value = '';
  readerUi.setLoading('compressed');
  stopTimers();
}

function fail_loader(message: string) {
  cancelLoad();
  compressState.value = 'failed';
  errorMessage.value = message;
  readerUi.setLoading('failed', message);
  if (!browseStore.imagePathList.length && !browseStore.pdfPath) {
    browseStore.imageLoaded = false;
  }
}

async function applyPdf(src: string, current: number) {
  const pdf = await imageApi.get({ file: src, signal: loadController?.signal }).catch(() => '');
  if (current !== loadId) return;
  if (!pdf || pdf === placeholder) {
    fail_loader(i18nFallback('reader.loadFailed', '章节加载失败，请重试'));
    return;
  }
  browseStore.pdfPath = pdf;
  browseStore.imagePathList = [src];
  browseStore.imageFileList = [];
  finish_loader();
  emitPageChange(1);
}

async function pollLegacy(
  current: number,
  id: number,
  attempt: number,
  manifest: ReaderManifest | null,
) {
  if (current !== loadId) return;
  try {
    const result = await chapterApi.get_images(id, attempt);
    if (current !== loadId) return;
    const list: string[] = Array.isArray(result.list) ? result.list : [];
    const state = result.state;

    if (state === 'failed') {
      fail_loader(result.message || i18nFallback('reader.chapterDecompressFailed', '章节解压失败，请重试'));
      return;
    }

    const isPdf = manifest?.chapterType === 'pdf'
      || manifest?.source === 'pdf'
      || String(route.query.readerMode || '') === 'pdfView';
    if (isPdf) {
      if (state === 'compressed' && list.length > 0) {
        await applyPdf(list[0], current);
        return;
      }
      if (state === 'compressing') {
        readerUi.setLoading('compressing');
        retryId = setTimeout(() => void pollLegacy(current, id, attempt + 1, manifest), 2000);
        return;
      }
      fail_loader(i18nFallback('reader.noPages', '章节没有可读取的页面。'));
      return;
    }

    if (state === 'compressing') {
      compressState.value = 'compressing';
      readerUi.setLoading('compressing');
      if (list.length > 0) {
        // 部分解压页直接以真实文件名渲染，目录顺序由服务端自然排序保证。
        applyList(list, false, true);
        readerUi.setLoading('compressing');
      }
      retryId = setTimeout(() => void pollLegacy(current, id, attempt + 1, manifest), 2000);
      return;
    }

    if (state === 'compressed') {
      if (!list.length) {
        fail_loader(i18nFallback('reader.noPages', '章节没有可读取的页面。'));
        return;
      }
      // 保留服务端排序结果，同时用 manifest pageCount 对齐占位。
      const finalList = manifest && manifest.pageCount > list.length
        ? buildPaddedList(list, manifest.pageCount)
        : list;
      applyList(finalList, true);
      finish_loader();
      return;
    }

    if (list.length > 0) {
      applyList(list, true);
      finish_loader();
      return;
    }

    fail_loader(i18nFallback('reader.noPages', '章节没有可读取的页面。'));
  } catch (error: any) {
    if (current !== loadId) return;
    if (error?.name === 'AbortError' || error?.name === 'CanceledError') return;
    // manifest 轮询服务端解压进度，偶发网络失败继续重试直到超时。
    retryId = setTimeout(() => void pollLegacy(current, id, attempt + 1, manifest), 2000);
  }
}

async function chapter_images_load(overrideChapterId?: number) {
  const id = currentChapterId(overrideChapterId);
  if (!id) {
    fail_loader(i18nFallback('reader.loadFailed', '章节加载失败，请重试'));
    return;
  }
  cancelLoad();
  const current = loadId;
  loadController = new AbortController();
  browseStore.pdfPath = '';
  browseStore.imageLoaded = false;
  errorMessage.value = '';
  compressState.value = 'loadingImages';
  readerUi.resetChapter();
  readerUi.setLoading('loading');
  startWaitTimer(current);

  // 先换取 HttpOnly 会话 Cookie；被浏览器策略拦截时，图片组件会自动回退旧 Blob 通道。
  void ensureReaderSession().catch(() => {});

  let manifest: ReaderManifest | null = null;
  try {
    manifest = await getReaderManifest(id, loadController.signal);
    if (current !== loadId) return;
    readerUi.manifest = manifest;
  } catch (error: any) {
    if (current !== loadId) return;
    if (error?.name === 'AbortError' || error?.name === 'CanceledError') return;
    manifest = null;
  }

  const isPdf = manifest?.chapterType === 'pdf'
    || manifest?.source === 'pdf'
    || String(route.query.readerMode || '') === 'pdfView';

  if (manifest && !isPdf) {
    // 读取旧文件清单（目录/ZIP 很快返回，用于下载与书签）；同时保留部分解压页。
    let legacyList: string[] = [];
    try {
      const legacy = await chapterApi.get_images(id, 0);
      if (current !== loadId) return;
      if (legacy.state === 'failed') {
        fail_loader(legacy.message || i18nFallback('reader.chapterDecompressFailed', '章节解压失败，请重试'));
        return;
      }
      legacyList = Array.isArray(legacy.list) ? legacy.list : [];
    } catch {
      if (current !== loadId) return;
    }

    const complete = Boolean(manifest.complete) || manifest.status === 'compressed';
    if (complete) {
      if (manifest.pageCount <= 0 && legacyList.length === 0) {
        fail_loader(i18nFallback('reader.noPages', '章节没有可读取的页面。'));
        return;
      }
      const pageCount = Math.max(manifest.pageCount, legacyList.length);
      const finalList = Array.from({ length: pageCount }, (_, index) => legacyList[index] || '');
      applyList(finalList, true);
      finish_loader();
      return;
    }

    if (manifest.status === 'failed' && legacyList.length === 0) {
      fail_loader(i18nFallback('reader.chapterDecompressFailed', '章节解压失败，请重试'));
      return;
    }

    if (legacyList.length > 0) {
      applyList(legacyList, false, true);
      readerUi.setLoading(manifest.status === 'failed' ? 'failed' : 'compressing');
      if (manifest.status === 'failed') {
        readerUi.errorMessage = i18nFallback('reader.chapterDecompressFailed', '章节解压失败，请重试');
      }
    } else {
      readerUi.setLoading(manifest.status === 'compressed' ? 'loading' : 'compressing');
    }

    // 后台解压：继续轮询旧接口拿到逐步解出的页面。
    retryId = setTimeout(() => void pollLegacy(current, id, 0, manifest), legacyList.length > 0 ? 2000 : 1000);
    return;
  }

  // 旧通道/PDF/清单接口不可用时的兼容流程。
  await pollLegacy(current, id, 0, manifest);
}

// 暴露方法 刷新页码
defineExpose({
  chapter_images_load,
  finish_loader,
});
</script>

<style scoped lang="less">
.reader-loader {
  pointer-events: none;
}

.reader-loading-skeleton {
  position: fixed;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2rem;
  padding: 8rem 6vw 6rem;
  pointer-events: none;
}

.rls-page {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1.4rem;
  width: min(56rem, 82vw);
  height: min(62vh, 54rem);
  padding: 2.4rem;
  border-radius: 2.4rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg, rgba(255, 255, 255, 0.68));
  box-shadow: var(--reader-glass-shadow-sm, 0 8px 22px rgba(72, 80, 140, 0.16));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  overflow: hidden;
  position: relative;
}

.rls-page::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    100deg,
    transparent 20%,
    var(--reader-skeleton-shine, rgba(255, 255, 255, 0.4)) 50%,
    transparent 80%
  );
  transform: translateX(-100%);
  animation: rls-shimmer 1.5s ease-in-out infinite;
}

.rls-line {
  height: 1.2rem;
  width: 82%;
  border-radius: 999px;
  background: var(--reader-skeleton-bar, rgba(120, 126, 160, 0.2));
}

.rls-line.short {
  width: 48%;
}

.rls-hint {
  display: inline-flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.6rem 1.4rem;
  border-radius: 999px;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg, rgba(255, 255, 255, 0.68));
  color: var(--reader-glass-text-2, #747A98);
  font-size: 1.25rem;
  box-shadow: var(--reader-glass-shadow-sm, 0 8px 22px rgba(72, 80, 140, 0.16));
}

.rls-spinner,
.rcc-spinner {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  border: 2px solid var(--reader-glass-track, rgba(102, 137, 245, 0.18));
  border-top-color: var(--reader-glass-accent, #6689F5);
  animation: reader-spin 0.9s linear infinite;
  flex-shrink: 0;
}

@keyframes rls-shimmer {
  to {
    transform: translateX(100%);
  }
}

@keyframes reader-spin {
  to {
    transform: rotate(360deg);
  }
}

.reader-load-error {
  position: fixed;
  inset: 0;
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6vw;
  pointer-events: auto;
}

.rle-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.2rem;
  max-width: min(42rem, 86vw);
  padding: 2.6rem 3rem;
  border-radius: 2.4rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.2));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  text-align: center;
}

.rle-title {
  font-size: 1.45rem;
  font-weight: 600;
  line-height: 1.5;
}

.rle-retry,
.reader-error-pill button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 3.2rem;
  padding: 0 1.6rem;
  border: none;
  border-radius: 999px;
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  color: #fff;
  font-size: 1.25rem;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(102, 137, 245, 0.28);
  pointer-events: auto;
}

.reader-compress-capsule,
.reader-error-pill {
  position: fixed;
  z-index: 26;
  top: calc(env(safe-area-inset-top, 0px) + 1.2rem);
  right: calc(env(safe-area-inset-right, 0px) + 1.2rem);
  display: inline-flex;
  align-items: center;
  gap: 0.7rem;
  max-width: min(30rem, 78vw);
  padding: 0.65rem 1.3rem;
  border-radius: 999px;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  font-size: 1.2rem;
  font-weight: 600;
  box-shadow: var(--reader-glass-shadow-sm, 0 8px 22px rgba(72, 80, 140, 0.16));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  pointer-events: auto;
  user-select: none;
}

.reader-error-pill {
  pointer-events: auto;
  gap: 0.9rem;
  color: var(--reader-glass-text, #252840);
}

.reader-error-pill button {
  min-height: 2.4rem;
  padding: 0 1rem;
  font-size: 1.1rem;
}

.reader-capsule-enter-active,
.reader-capsule-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.reader-capsule-enter-from,
.reader-capsule-leave-to {
  opacity: 0;
  transform: translateY(-0.6rem);
}

@media (max-width: 767px) {
  .reader-compress-capsule,
  .reader-error-pill {
    top: calc(env(safe-area-inset-top, 0px) + 5.8rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rls-page::after {
    animation: none;
  }
}
</style>
