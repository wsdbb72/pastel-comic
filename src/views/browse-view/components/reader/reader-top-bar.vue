<template>
  <header class="reader-topbar" :class="{ 'is-visible': readerUi.chromeVisible }" :aria-hidden="!readerUi.chromeVisible">
    <div class="rtb-left">
      <button type="button" class="rtb-icon-btn" :aria-label="$t('reader.backToDetail')" :title="$t('reader.backToDetail')" @click="actions.goDetail()">
        <pastel-icon name="arrow-left" :size="20" />
      </button>
      <div class="rtb-title">
        <strong class="rtb-manga">{{ mangaName }}</strong>
        <span class="rtb-chapter">{{ chapterName }}</span>
      </div>
    </div>

    <div class="rtb-page" aria-live="polite">
      <span class="rtb-page-current">{{ currentPage }}</span>
      <span v-if="pageCount > 0" class="rtb-page-total">/ {{ pageCount }}</span>
    </div>

    <div class="rtb-actions">
      <button
        type="button"
        class="rtb-icon-btn"
        :class="{ 'is-active': browseStore.bookmarkShow }"
        :aria-label="$t('reader.bookmark')"
        :title="$t('reader.bookmark')"
        :aria-pressed="browseStore.bookmarkShow"
        @click="toggleBookmark"
      >
        <pastel-icon name="bookmark" :size="19" />
      </button>
      <button
        type="button"
        class="rtb-icon-btn"
        :class="{ 'is-active': collected, 'is-busy': collecting }"
        :aria-label="collected ? $t('reader.collected') : $t('reader.collect')"
        :title="collected ? $t('reader.collected') : $t('reader.collect')"
        :aria-pressed="collected"
        :disabled="collecting"
        @click="toggleCollect"
      >
        <pastel-icon name="heart" :size="19" />
      </button>
      <button
        type="button"
        class="rtb-icon-btn"
        :aria-label="$t('reader.chapterList')"
        :title="$t('reader.chapterList')"
        @click="readerUi.openChapterDrawer()"
      >
        <pastel-icon name="list" :size="19" />
      </button>
      <button
        type="button"
        class="rtb-icon-btn"
        :aria-label="$t('reader.settings')"
        :title="$t('reader.settings')"
        @click="readerUi.openSettings()"
      >
        <pastel-icon name="sliders" :size="19" />
      </button>
    </div>
  </header>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import i18n from '@/i18n'
import bookmarkApi from '@/api/bookmark'
import collectApi from '@/api/collect'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore } from '@/store/reader'
import { useReaderChapterActions } from '../../composables/use-reader-chapter'
import { themeToast } from '@/views/composables/use-theme-toast'

const props = withDefaults(defineProps<{ mangaName?: string }>(), { mangaName: '' })
const route = useRoute()
const browseStore = useBrowseStore()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()
const { t } = i18n.global

const collected = ref(false)
const collecting = ref(false)
let stopCollectionListener: (() => void) | undefined
let bookmarkLoading = false

const currentPage = computed(() => Math.max(1, Number(browseStore.page) || 1))
const pageCount = computed(() => Math.max(0, Number(browseStore.pageCount) || Number(readerUi.manifest?.pageCount) || 0))
const chapterName = computed(() => {
  const chapter = browseStore.currentChapter
    || browseStore.chapter
    || readerUi.manifest
  const name = (chapter as { chapterName?: string } | undefined)?.chapterName
  return name || ''
})
const mangaId = computed(() => Number(route.query.mangaId) || Number(browseStore.mangaId) || 0)

async function refreshCollected() {
  if (!mangaId.value) return
  try {
    collected.value = Boolean(await collectApi.is_collect('manga', mangaId.value))
    readerUi.collected = collected.value
  } catch {
    // 收藏状态查询失败不打断阅读。
  }
}

async function toggleBookmark() {
  if (bookmarkLoading) return
  bookmarkLoading = true
  try {
    if (browseStore.bookmarkShow) {
      await browseStore.toggle_bookmark()
    } else {
      await browseStore.toggle_bookmark()
    }
  } catch (error: unknown) {
    if (error instanceof Error) {
      // 书签接口错误保持轻提示。
    }
    if (browseStore.pageImage || browseStore.imagePathList.length) {
      themeToast.error(t('bookmarkManage.add'))
    }
  } finally {
    bookmarkLoading = false
  }
}

async function toggleCollect() {
  if (collecting.value || !mangaId.value) return
  collecting.value = true
  readerUi.collecting = true
  try {
    if (collected.value) {
      await collectApi.remove_collect('manga', mangaId.value)
      collected.value = false
    } else {
      const manga = browseStore.manga || {}
      await collectApi.add_collect({
        ...manga,
        collectType: 'manga',
        mangaId: mangaId.value,
        mediaId: Number(route.query.mediaId) || Number(browseStore.mediaId) || 0,
        mangaName: props.mangaName || (manga as { mangaName?: string }).mangaName || '',
      })
      collected.value = true
    }
    readerUi.collected = collected.value
  } catch (error: unknown) {
    themeToast.error((error instanceof Error && error.message) || t('reader.collectFailed'))
  } finally {
    collecting.value = false
    readerUi.collecting = false
  }
}

onMounted(() => {
  void refreshCollected()
  stopCollectionListener = collectApi.on_manga_collection_changed((id, value) => {
    if (id === mangaId.value) collected.value = value
  })
})

watch(mangaId, () => {
  collected.value = false
  void refreshCollected()
})

onBeforeUnmount(() => {
  stopCollectionListener?.()
})
void bookmarkApi
</script>

<style scoped>
.reader-topbar {
  position: fixed;
  z-index: 40;
  top: calc(env(safe-area-inset-top, 0px) + 1.2rem);
  left: calc(env(safe-area-inset-left, 0px) + 1.4rem);
  right: calc(env(safe-area-inset-right, 0px) + 1.4rem);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 1.2rem;
  min-height: 5.6rem;
  padding: 0.7rem 1.2rem;
  border-radius: 2.2rem;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
  opacity: 0;
  transform: translateY(calc(-100% - 2rem));
  pointer-events: none;
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.reader-topbar.is-visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.rtb-left {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}

.rtb-title {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}

.rtb-manga,
.rtb-chapter {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.rtb-manga {
  font-size: 1.4rem;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.rtb-chapter {
  color: var(--reader-glass-text-2);
  font-size: 1.15rem;
}

.rtb-page {
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  padding: 0.4rem 1.3rem;
  border-radius: 999px;
  border: 1px solid var(--reader-glass-border-soft);
  background: var(--reader-glass-surface);
  font-size: 1.3rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rtb-page-current {
  font-weight: 700;
  color: var(--reader-glass-accent);
}

.rtb-page-total {
  color: var(--reader-glass-text-2);
}

.rtb-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.6rem;
}

.rtb-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 4rem;
  height: 4rem;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--reader-glass-text-2);
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}

.rtb-icon-btn:hover {
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text);
}

.rtb-icon-btn:active {
  transform: scale(0.94);
}

.rtb-icon-btn.is-active {
  background: var(--reader-glass-accent-gradient);
  color: #fff;
  box-shadow: 0 6px 16px rgba(102, 137, 245, 0.32);
}

.rtb-icon-btn.is-busy {
  opacity: 0.65;
}

.rtb-icon-btn:focus-visible {
  outline: 2px solid var(--reader-glass-accent);
  outline-offset: 2px;
}

@media (max-width: 767px) {
  .reader-topbar {
    top: calc(env(safe-area-inset-top, 0px) + 0.8rem);
    left: calc(env(safe-area-inset-left, 0px) + 0.8rem);
    right: calc(env(safe-area-inset-right, 0px) + 0.8rem);
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.6rem;
    min-height: 5.2rem;
    padding: 0.5rem 0.8rem;
    border-radius: 1.9rem;
  }

  .rtb-page {
    display: none;
  }

  .rtb-title .rtb-manga {
    font-size: 1.3rem;
  }

  .rtb-title .rtb-chapter {
    font-size: 1.05rem;
  }

  .rtb-icon-btn {
    width: 3.6rem;
    height: 3.6rem;
  }

  .rtb-actions {
    gap: 0.2rem;
  }
}
</style>
