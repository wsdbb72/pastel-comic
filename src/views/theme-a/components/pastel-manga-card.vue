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
      <span v-if="rank" class="pa-manga-rank" :class="`is-rank-${rank <= 3 ? rank : 'n'}`">#{{ rank }}</span>
      <span v-else-if="updateStatus" class="pa-manga-status">{{ updateStatus }}</span>
      <span v-if="progressPct > 0" class="pa-manga-progress-pill">{{ progressPct >= 100 ? '已读完' : `${progressPct}%` }}</span>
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
        <div v-if="heatText" class="pa-manga-heat" :title="heatText">{{ heatText }}</div>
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
import { computed, ref } from 'vue'
import MediaCover from '@/views/components/media-cover.vue'
import PastelIcon from '@/components/pastel-icon.vue'
import { openThemeActionSheet } from '@/views/context-menu'
import { useCollectionStatusStore } from '@/views/stores/collection-status'
import collectApi from '@/api/collect'
import { useThemeToast } from '@/views/composables/use-theme-toast'
import { displayMangaName } from '@/utils/display'
import { parseFlexibleTime } from '@/utils/time'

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
const collecting = ref(false)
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

const heatText = computed(() => {
  const item = props.item || {}
  const parts: string[] = []
  const readerRaw = item.readerCount
  const collectRaw = item.collectCount
  if (readerRaw !== undefined && readerRaw !== null && Number.isFinite(Number(readerRaw)) && Number(readerRaw) > 0) {
    parts.push(`${Number(readerRaw).toLocaleString('zh-CN')} 人在看`)
  }
  if (collectRaw !== undefined && collectRaw !== null && Number.isFinite(Number(collectRaw)) && Number(collectRaw) > 0) {
    parts.push(`${Number(collectRaw).toLocaleString('zh-CN')} 收藏`)
  }
  return parts.join(' · ')
})

const latestChapter = computed(() => {
  const item = props.item || {}
  const fromLatest = item.latest?.chapterName || item.latestChapterName || item.lastChapterName || item.chapterName
  if (fromLatest) return String(fromLatest)
  const count = Number(item.chapterCount || 0)
  return count > 0 ? `共 ${count} 章` : '暂无章节信息'
})

const updateStatus = computed(() => {
  const raw = props.item?.chapterUpdate || props.item?.updateTime
  if (!raw) return ''
  const ts = parseFlexibleTime(raw)
  if (!ts) return ''
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000)
  return diffDays >= 0 && diffDays <= 30 ? '更新' : ''
})

const collected = computed(() => {
  if (!mangaId.value) return false
  // collectionStatus 已加载时以全局响应式收藏集合为准，避免 item.isCollected 静态字段在取消收藏后卡住
  if (collectionStatus.loaded) return collectionStatus.isMangaCollected(mangaId.value)
  if (props.item?.isCollected === true || props.item?.collected === true || props.item?.isCollect === true) return true
  return collectionStatus.isMangaCollected(mangaId.value)
})

async function toggleCollect() {
  const id = mangaId.value
  if (!id || collecting.value) return
  collecting.value = true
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
  } finally {
    collecting.value = false
  }
}
</script>

<style scoped>
.pa-manga-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 7px;
  box-sizing: border-box;
  border-radius: 17px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  /* 珠光高透渐变瓷面替代每张卡独立 backdrop-filter，消除几十个实时模糊合成层，滚动满帧且封面更通透 */
  background: linear-gradient(165deg, rgba(255, 255, 255, 0.90) 0%, rgba(246, 245, 254, 0.80) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    inset 1px 0 0 rgba(255, 255, 255, 0.55),
    0 10px 26px rgba(72, 84, 150, 0.11),
    0 2px 6px rgba(88, 96, 156, 0.06);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, border-color 200ms ease;
}
.pa-manga-card:hover {
  transform: translateY(-4px);
  border-color: rgba(130, 154, 255, 0.62);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.96),
    0 18px 36px rgba(72, 84, 150, 0.18),
    0 4px 12px rgba(102, 137, 245, 0.12);
}
:global(.sa-dark .pa-manga-card) {
  border-color: rgba(255, 255, 255, 0.13);
  background: linear-gradient(165deg, rgba(40, 45, 76, 0.88) 0%, rgba(26, 30, 54, 0.82) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    inset 1px 0 0 rgba(255, 255, 255, 0.05),
    inset 0 -1px 0 rgba(130, 154, 255, 0.08),
    0 12px 28px rgba(0, 0, 0, 0.34);
}
:global(.sa-dark .pa-manga-card:hover) {
  border-color: rgba(154, 174, 255, 0.40);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 18px 38px rgba(0, 0, 0, 0.44),
    0 0 22px rgba(102, 137, 245, 0.15);
}

.pa-manga-cover {
  position: relative;
  width: 100%;
  /* 回归标准竖版漫画黄金比例 2:3，完整展现漫画封面构图 */
  aspect-ratio: 2 / 3;
  border-radius: 12px;
  overflow: hidden;
  background: var(--pastel-bg-soft, #F0EFF8);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(60, 72, 140, 0.08);
  transition: box-shadow 220ms ease;
}
/* 精细立体书脊微高光 + 底部轻柔护角 */
.pa-manga-cover::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.04) 4%, transparent 9%),
    linear-gradient(180deg, transparent 72%, rgba(18, 22, 44, 0.28) 100%);
}
.pa-manga-cover::after {
  content: "";
  position: absolute;
  z-index: 3;
  top: -20%;
  bottom: -20%;
  left: -75%;
  width: 44%;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 0%, rgba(255, 255, 255, 0.36) 46%, rgba(255, 255, 255, 0.62) 52%, transparent 100%);
  transform: translateX(0) rotate(8deg);
  opacity: 0;
  transition: transform 640ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
}
.pa-manga-card:hover .pa-manga-cover {
  box-shadow: inset 0 0 0 1px rgba(102, 137, 245, 0.14), 0 10px 22px rgba(62, 76, 150, 0.16);
}
.pa-manga-card:hover .pa-manga-cover::after {
  transform: translateX(500%) rotate(8deg);
  opacity: 1;
}
.pa-manga-cover-inner {
  width: 100%;
  height: 100%;
  transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}
.pa-manga-card:hover .pa-manga-cover-inner { transform: scale(1.038); }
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
  z-index: 4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 21px;
  padding: 0 8.5px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: 0.02em;
  color: #fff;
  pointer-events: none;
  background: linear-gradient(135deg, rgba(102, 137, 245, 0.92), rgba(167, 139, 250, 0.92));
  border: 1px solid rgba(255, 255, 255, 0.38);
  box-shadow: 0 4px 10px rgba(72, 84, 160, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.36);
}
.pa-manga-rank {
  min-width: 24px;
  height: 23px;
  padding: 0 7px;
  background: linear-gradient(135deg, rgba(64, 74, 128, 0.88), rgba(44, 50, 92, 0.90));
}
.pa-manga-rank.is-rank-1 { background: linear-gradient(135deg, #FF7B9C, #F25C84); }
.pa-manga-rank.is-rank-2 { background: linear-gradient(135deg, #FFB85C, #F59738); }
.pa-manga-rank.is-rank-3 { background: linear-gradient(135deg, #6E9BFF, #5276E8); }

.pa-manga-progress-pill {
  position: absolute;
  left: 7px;
  bottom: 8px;
  z-index: 4;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  color: #fff;
  background: rgba(22, 26, 48, 0.68);
  border: 1px solid rgba(255, 255, 255, 0.26);
  pointer-events: none;
}

.pa-manga-progress-line {
  position: absolute;
  z-index: 4;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(255, 255, 255, 0.30);
}
.pa-manga-progress-line span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #6689F5, #A78BFA, #F28BB8);
}

.pa-manga-info {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 9px 3px 3px;
}
.pa-manga-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2.5px;
}
.pa-manga-heat {
  font-size: 10px;
  font-weight: 650;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
  color: var(--pastel-text-3, #8a90aa);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
:global(.sa-dark .pa-manga-heat) { color: #a6accd; }
.pa-manga-name {
  margin: 0;
  font-size: 13px;
  font-weight: 750;
  line-height: 1.36;
  letter-spacing: -0.005em;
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
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  line-height: 1.32;
  color: var(--pastel-text-2, #747A98);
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
  border: 1px solid rgba(116, 126, 180, 0.18);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.72);
  color: var(--pastel-text-3, #A0A4B8);
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 2px 6px rgba(88, 96, 156, 0.07);
  transition: transform 160ms ease, color 160ms ease, background-color 160ms ease, border-color 160ms ease;
}
.pa-collect-btn:hover {
  color: var(--pastel-accent, #F28BB8);
  border-color: rgba(242, 139, 184, 0.45);
  background: #fff;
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
:global(.sa-dark .pa-manga-chapter) { color: #a5accb; }
.pa-manga-cover-inner :deep(.t-cover--A) { background-color: var(--pastel-bg-soft, #F0EFF8); }
@media (max-width: 600px) {
  .pa-manga-card { padding: 5px; border-radius: 15px; }
  .pa-manga-cover { border-radius: 11px; }
  .pa-manga-info { padding: 7px 2px 2px; gap: 6px; }
  .pa-manga-name { font-size: 12.5px; }
  .pa-manga-chapter { font-size: 10.5px; }
  .pa-collect-btn { width: 26px; height: 26px; }
  .pa-manga-status, .pa-manga-rank { top: 6px; left: 6px; height: 20px; font-size: 9.5px; padding: 0 7px; }
}
@media (prefers-reduced-motion: reduce) {
  .pa-manga-card,
  .pa-manga-card:hover { transform: none; }
  .pa-manga-cover::after { transition: none; }
  .pa-manga-cover-inner,
  .pa-manga-card:hover .pa-manga-cover-inner { transform: none; }
}
</style>
