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
      <span v-else-if="updateStatus" class="pa-manga-status">
        <PastelIcon name="sparkles" :size="11" />{{ updateStatus }}
      </span>
      <span v-if="unread > 0" class="pa-manga-unread">{{ unread }}</span>
    </div>
    <div class="pa-manga-info">
      <h3 class="pa-manga-name" :title="mangaName">{{ mangaName }}</h3>
      <div class="pa-manga-chapter" :title="latestChapter">
        <PastelIcon name="book-open" :size="12" />
        <span>{{ latestChapter }}</span>
      </div>
      <div class="pa-manga-foot">
        <div class="pa-manga-progress" :aria-label="`阅读进度 ${progressPct}%`">
          <div class="pa-manga-progress-track">
            <div class="pa-manga-progress-bar" :style="{ width: `${progressPct}%` }" />
          </div>
          <span>{{ progressPct }}%</span>
        </div>
        <button
          type="button"
          class="pa-collect-btn"
          :class="{ 'is-collected': collected }"
          :aria-label="collected ? '取消收藏' : '收藏漫画'"
          :title="collected ? '取消收藏' : '收藏漫画'"
          @click.stop="toggleCollect"
        >
          <PastelIcon name="heart" :size="15" />
        </button>
      </div>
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
const mangaName = computed(() => String(props.item?.mangaName || props.item?.title || '未知漫画'))
const unread = computed(() => {
  const n = Number(props.item?.unWatched || props.item?.unread || 0)
  return Number.isFinite(n) && n > 0 ? n : 0
})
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
  if (diffDays <= 0) return '今日更新'
  if (diffDays <= 7) return `${diffDays}天前`
  return ''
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
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 200ms cubic-bezier(0.2, 0.7, 0.3, 1);
}
.pa-manga-card:hover { transform: translateY(-5px); }

.pa-manga-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 2 / 3;
  border-radius: 16px;
  overflow: hidden;
  background: var(--pastel-bg-soft, #F0EFF8);
  box-shadow:
    0 0 0 1px var(--glass-border-color, rgba(255, 255, 255, 0.62)),
    inset 0 1px 0 rgba(255, 255, 255, 0.5),
    var(--glass-shadow, 0 8px 22px rgba(88, 96, 156, 0.12));
  transition: box-shadow 220ms ease, transform 220ms ease;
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
  background: linear-gradient(105deg, transparent 0%, rgba(255, 255, 255, 0.46) 46%, rgba(255, 255, 255, 0.74) 52%, transparent 100%);
  transform: translateX(0) rotate(8deg);
  opacity: 0;
  transition: transform 680ms cubic-bezier(0.2, 0.7, 0.3, 1), opacity 220ms ease;
}
.pa-manga-card:hover .pa-manga-cover {
  box-shadow:
    0 0 0 1px var(--glass-border-color, rgba(255, 255, 255, 0.72)),
    inset 0 1px 0 rgba(255, 255, 255, 0.6),
    var(--glass-shadow-hover, 0 16px 38px rgba(88, 96, 156, 0.20));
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
.pa-manga-card:hover .pa-manga-cover-inner { transform: scale(1.05); }
.pa-manga-cover-inner :deep(.t-cover) {
  width: 100%;
  height: 100%;
  border-radius: 0;
}

.pa-manga-status,
.pa-manga-rank,
.pa-manga-unread {
  position: absolute;
  top: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  pointer-events: none;
}
.pa-manga-status {
  left: 8px;
  gap: 3px;
  padding: 4px 7px;
  border-radius: 999px;
  color: #fff;
  background: linear-gradient(135deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
  box-shadow: 0 3px 8px rgba(82, 100, 190, 0.28);
}
.pa-manga-rank {
  left: 8px;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 8px;
  color: #fff;
  background: linear-gradient(135deg, var(--pastel-accent, #F28BB8), var(--pastel-secondary, #A78BFA));
  box-shadow: 0 3px 8px rgba(190, 100, 160, 0.25);
}
.pa-manga-unread {
  right: 8px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--pastel-card, #fff) 92%, transparent);
  color: var(--pastel-accent, #F28BB8);
  box-shadow: var(--pastel-shadow-xs);
}

.pa-manga-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin-top: 8px;
  padding: 9px 9px 8px;
  border-radius: 14px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.6));
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.42));
  backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
  -webkit-backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.6)), 0 6px 16px rgba(88, 96, 156, 0.07);
  transition: background 200ms ease, box-shadow 200ms ease;
}
.pa-manga-card:hover .pa-manga-info {
  background: var(--glass-bg, rgba(255, 255, 255, 0.62));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.68)), 0 10px 22px rgba(88, 96, 156, 0.11);
}
.pa-manga-name {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--pastel-text, #252840);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.pa-manga-chapter {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 11.5px;
  color: var(--pastel-text-3, #A0A4B8);
}
.pa-manga-chapter span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pa-manga-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
  min-width: 0;
}
.pa-manga-progress {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 600;
  color: var(--pastel-text-3, #A0A4B8);
  font-variant-numeric: tabular-nums;
}
.pa-manga-progress-track {
  flex: 1;
  height: 4px;
  border-radius: 999px;
  background: var(--pastel-bg-soft, #F0EFF8);
  overflow: hidden;
}
.pa-manga-progress-bar {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--pastel-primary, #6689F5), var(--pastel-secondary, #A78BFA));
  transition: width 200ms ease;
}
.pa-collect-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--pastel-border, #E5E4F3);
  border-radius: 50%;
  background: var(--pastel-card, #fff);
  color: var(--pastel-text-3, #A0A4B8);
  cursor: pointer;
  transition: all 160ms ease;
}
.pa-collect-btn:hover {
  color: var(--pastel-accent, #F28BB8);
  border-color: color-mix(in srgb, var(--pastel-accent, #F28BB8) 50%, var(--pastel-border, #E5E4F3));
  transform: scale(1.08);
}
.pa-collect-btn.is-collected {
  color: #fff;
  border-color: transparent;
  background: linear-gradient(135deg, var(--pastel-accent, #F28BB8), var(--pastel-secondary, #A78BFA));
}
.pa-collect-btn.is-collected :deep(svg) { fill: currentColor; }
@media (prefers-reduced-motion: reduce) {
  .pa-manga-card,
  .pa-manga-card:hover { transform: none; }
  .pa-manga-cover::after { transition: none; }
  .pa-manga-cover-inner,
  .pa-manga-card:hover .pa-manga-cover-inner { transform: none; }
}
</style>
