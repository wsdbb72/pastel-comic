<template>
  <article
    class="pa-manga-card"
    v-long-press="() => openThemeActionSheet('manga', item)"
    @click="emit('click')"
    @contextmenu="emit('contextmenu', $event)"
  >
    <div class="pa-manga-cover">
      <div class="pa-manga-cover-inner">
        <MediaCover
          :file="item.mangaCover || ''"
          cover-kind="manga"
          :cover-id="Number(item.mangaId) || 0"
          :cover-version="item.updateTime"
          :seed="Number(item.mangaId) || 0"
          variant="A"
          fit="cover"
        />
      </div>
      <span v-if="rank" class="pa-manga-rank">#{{ rank }}</span>
      <span v-else-if="updateStatus" class="pa-manga-status">{{ updateStatus }}</span>
      <div v-if="progressPct > 0" class="pa-manga-progress-line" :aria-label="`阅读进度 ${progressPct}%`">
        <span :style="{ width: `${progressPct}%` }" />
      </div>
    </div>
    <div class="pa-manga-info">
      <div class="pa-manga-text">
        <h3 class="pa-manga-name" :title="mangaName">{{ mangaName }}</h3>
        <div class="pa-manga-chapter" :title="latestChapter">
          <span>{{ latestChapter }}</span>
        </div>
      </div>
      <button
        type="button"
        class="pa-collect-btn"
        :class="{ 'is-collected': collected }"
        :aria-label="collected ? '取消收藏' : '收藏漫画'"
        :title="collected ? '取消收藏' : '收藏漫画'"
        @click.stop="toggleCollect"
      >
        <PastelIcon name="bookmark" :size="15" />
      </button>
    </div>
  </article>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import MediaCover from '@/views/components/media-cover.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import { openThemeActionSheet } from '@/views/context-menu'
import { useCollectionStatusStore } from '@/views/stores/collection-status'
import collectApi from '@/api/collect'
import { useThemeToast } from '@/views/composables/use-theme-toast'
import { displayMangaName } from '@/utils/display'

const props = withDefaults(defineProps<{
  item: any
  progress?: number
  rank?: number
}>(), {
  progress: 0,
  rank: 0,
})

const emit = defineEmits<{
  click: []
  contextmenu: [event: MouseEvent]
  'collect-change': [collected: boolean]
}>()

const collectionStatus = useCollectionStatusStore()
const toast = useThemeToast()
void collectionStatus.ensureLoaded()

const mangaId = computed(() => Number(props.item?.mangaId) || 0)
const mangaName = computed(() => displayMangaName(props.item))
const progressPct = computed(() => {
  const fromProps = Number(props.progress)
  if (Number.isFinite(fromProps) && fromProps > 0) return Math.min(100, Math.max(0, Math.round(fromProps)))
  const latest = props.item?.latest
  const itemProgress = Number(props.item?.progress)
  if (Number.isFinite(itemProgress) && itemProgress > 0) {
    return Math.min(100, Math.round(itemProgress <= 1 ? itemProgress * 100 : itemProgress))
  }
  if (latest && Number(latest.count) > 0) {
    if (Number(latest.finish) > 0 || latest.finish === true) return 100
    return Math.min(100, Math.max(0, Math.round((Number(latest.page || 0) / Number(latest.count)) * 100)))
  }
  return 0
})

const latestChapter = computed(() => {
  const item = props.item || {}
  const fromLatest = item.latest?.chapterName || item.latestChapterName || item.lastChapterName || item.chapterName
  if (fromLatest) return String(fromLatest)
  const count = Number(item.chapterCount || 0)
  return count > 0 ? `共 ${count} 章` : '暂无章节信息'
})

const updateStatus = computed(() => {
  const raw = props.item?.updateTime
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  return diffDays <= 30 ? '更新' : ''
})

const collected = computed(() => {
  if (!mangaId.value) return false
  if (props.item?.isCollected === true || props.item?.collected === true || props.item?.isCollect === true) return true
  return collectionStatus.isMangaCollected(mangaId.value)
})

async function toggleCollect() {
  const id = mangaId.value
  if (!id) return
  const next = !collected.value
  try {
    if (next) {
      await collectApi.add_collect({ ...props.item, collectType: 'manga', mangaId: id })
      toast.success('已加入收藏')
    } else {
      await collectApi.remove_collect('manga', id)
      toast.info('已取消收藏')
    }
    emit('collect-change', next)
  } catch {
    toast.error('收藏操作失败，请重试')
  }
}
</script>

<style scoped>
.pa-manga-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 6px;
  box-sizing: border-box;
  border-radius: 16px;
  border: 1px solid var(--glass-card-border, rgba(255, 255, 255, 0.65));
  background: var(--glass-card-bg, rgba(255, 255, 255, 0.78));
  backdrop-filter: blur(16px) saturate(150%);
  -webkit-backdrop-filter: blur(16px) saturate(150%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 10px 24px rgba(72, 84, 150, 0.14);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 200ms cubic-bezier(0.2, 0.7, 0.3, 1), box-shadow 200ms ease, background 200ms ease;
}
.pa-manga-card:hover {
  transform: translateY(-4px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 16px 34px rgba(72, 84, 150, 0.20);
}
:global(.sa-dark .pa-manga-card) {
  border-color: rgba(255, 255, 255, 0.14);
  background: var(--glass-card-bg, rgba(30, 34, 58, 0.74));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    inset 1px 0 0 rgba(255, 255, 255, 0.05),
    inset 0 -1px 0 rgba(130, 154, 255, 0.08),
    0 12px 28px rgba(0, 0, 0, 0.34);
}
:global(.sa-dark .pa-manga-card:hover) {
  border-color: rgba(154, 174, 255, 0.34);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 1px 0 0 rgba(255, 255, 255, 0.06),
    0 18px 38px rgba(0, 0, 0, 0.42),
    0 0 22px rgba(102, 137, 245, 0.14);
}

.pa-manga-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 4.4;
  border-radius: 12px;
  overflow: hidden;
  background: var(--pastel-bg-soft, #F0EFF8);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  transition: box-shadow 220ms ease;
}
.pa-manga-cover::after {
  content: "";
  position: absolute;
  z-index: 3;
  top: -20%;
  bottom: -20%;
  left: -70%;
  width: 46%;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 0%, rgba(255, 255, 255, 0.42) 46%, rgba(255, 255, 255, 0.68) 52%, transparent 100%);
  transform: translateX(0) rotate(8deg);
  opacity: 0;
  transition: transform 680ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity 220ms ease;
}
.pa-manga-card:hover .pa-manga-cover {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4), 0 10px 22px rgba(62, 76, 150, 0.18);
}
.pa-manga-card:hover .pa-manga-cover::after {
  transform: translateX(480%) rotate(8deg);
  opacity: 1;
}
.pa-manga-cover-inner {
  width: 100%;
  height: 100%;
  transition: transform 280ms cubic-bezier(0.2, 0.7, 0.3, 1);
}
.pa-manga-card:hover .pa-manga-cover-inner { transform: scale(1.045); }
.pa-manga-cover-inner :deep(.t-cover) {
  width: 100%;
  height: 100%;
  border-radius: 0;
  background-size: cover !important;
  background-position: top center !important;
  background-repeat: no-repeat !important;
}

.pa-manga-status,
.pa-manga-rank {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.02em;
  color: #fff;
  pointer-events: none;
  background: linear-gradient(135deg, #F28BB8, #A78BFA);
  box-shadow: 0 4px 10px rgba(196, 110, 178, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.36);
}
.pa-manga-rank {
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  background: linear-gradient(135deg, #F28BB8, #A78BFA);
}

.pa-manga-progress-line {
  position: absolute;
  z-index: 3;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: rgba(255, 255, 255, 0.35);
}
.pa-manga-progress-line span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #6689F5, #8EA8FF, #F28BB8);
}

.pa-manga-info {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 8px 4px 3px;
}
.pa-manga-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.pa-manga-name {
  margin: 0;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.35;
  color: var(--pastel-text, #252840);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pa-manga-chapter {
  display: flex;
  align-items: center;
  min-width: 0;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  color: var(--pastel-text-3, #A0A4B8);
}
.pa-manga-chapter span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pa-collect-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.58);
  color: var(--pastel-text-3, #A0A4B8);
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 2px 6px rgba(88, 96, 156, 0.08);
  transition: all 160ms ease;
}
.pa-collect-btn:hover {
  color: var(--pastel-accent, #F28BB8);
  transform: scale(1.08);
}
.pa-collect-btn.is-collected {
  color: #fff;
  border-color: transparent;
  background: linear-gradient(135deg, #F28BB8, #A78BFA);
  box-shadow: 0 4px 10px rgba(196, 110, 178, 0.28);
}
.pa-collect-btn.is-collected :deep(svg) { fill: currentColor; }
:global(.sa-dark .pa-collect-btn) {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.08);
  color: rgba(197, 202, 228, 0.78);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), 0 2px 8px rgba(0, 0, 0, 0.20);
}
:global(.sa-dark .pa-collect-btn:hover) {
  color: #c9d3ff;
  border-color: rgba(160, 178, 255, 0.42);
  background: rgba(130, 154, 255, 0.16);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 0 0 3px rgba(130, 154, 255, 0.10),
    0 4px 14px rgba(102, 137, 245, 0.28);
}
:global(.sa-dark .pa-collect-btn.is-collected) {
  color: #fff;
  border-color: rgba(190, 203, 255, 0.44);
  background: linear-gradient(135deg, rgba(102, 137, 245, 0.90), rgba(167, 139, 250, 0.88));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.30),
    0 0 0 3px rgba(130, 154, 255, 0.10),
    0 4px 14px rgba(110, 130, 255, 0.36);
}
:global(.sa-dark .pa-manga-name) { color: #f0f0fa; }
:global(.sa-dark .pa-manga-chapter) { color: #9ea4c6; }
.pa-manga-cover-inner :deep(.t-cover--A) { background-color: var(--pastel-bg-soft, #F0EFF8); }
@media (max-width: 600px) {
  .pa-manga-card { padding: 5px; border-radius: 15px; }
  .pa-manga-cover { border-radius: 11px; }
  .pa-manga-info { padding: 7px 2px 2px; gap: 6px; }
  .pa-manga-name { font-size: 12.5px; }
  .pa-manga-chapter { font-size: 10.5px; }
  .pa-collect-btn { width: 25px; height: 25px; }
  .pa-manga-status, .pa-manga-rank { top: 6px; left: 6px; height: 20px; font-size: 9.5px; padding: 0 7px; }
}
@media (prefers-reduced-motion: reduce) {
  .pa-manga-card,
  .pa-manga-card:hover { transform: none; }
  .pa-manga-cover::after { transition: none; }
  .pa-manga-cover-inner,
  .pa-manga-card:hover .pa-manga-cover-inner { transform: none; }
}

@media (max-width: 1180px), (hover: none), (pointer: coarse) {
  .pa-manga-card {
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    background: rgba(255, 255, 255, 0.92);
  }
  :global(.sa-dark .pa-manga-card) {
    background: rgba(30, 34, 58, 0.94);
  }
}
</style>
