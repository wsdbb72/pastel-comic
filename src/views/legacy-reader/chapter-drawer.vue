<template>
  <el-drawer
    v-model="visible"
    size="auto"
    direction="ltr"
    :with-header="false"
    append-to-body
    :z-index="3000"
    modal-class="theme-chapter-drawer-modal"
    class="theme-chapter-drawer"
  >
    <div class="tcd-panel">
      <android-seat />

      <!-- 标题 -->
      <div class="tcd-header">
        <span class="tcd-title">{{ $t('sidebar.chapterList') }}</span>
        <span class="tcd-count">{{ browse.chapterList.length }}</span>
      </div>

      <!-- 章节列表 -->
      <div class="tcd-list" ref="listRef">
        <button
          v-for="(chapter, index) in browse.chapterList"
          :key="chapter.chapterId"
          type="button"
          class="tcd-item"
          :class="{ 'is-active': index === browse.currentChapterIndex }"
          :data-index="index"
          @click="goChapter(chapter.chapterId)"
        >
          <span class="tcd-name">{{ chapter.chapterName }}</span>
          <i v-if="chapter.latest?.finish" class="iconfont icon-success-fill tcd-read" />
        </button>
      </div>

      <!-- 上一章 / 下一章 -->
      <div class="tcd-actions">
        <button type="button" class="tcd-btn tcd-btn-warn" @click="triggerAction('beforeChapter')">
          {{ $t('page.before') }}
        </button>
        <button type="button" class="tcd-btn tcd-btn-ok" @click="triggerAction('nextChapter')">
          {{ $t('page.next') }}
        </button>
      </div>
    </div>
  </el-drawer>
</template>

<script lang="ts" setup>
import { ref, watch, nextTick } from 'vue'
import { config } from '@/store'
import useBrowseStore from '@/store/browse'
import androidSeat from '@/layout/components/android-seat.vue'

const browse = useBrowseStore()

// 抽屉可见状态: 与 config.chapterDrawer 双向同步
const visible = ref(!!(config as any).chapterDrawer)
watch(() => (config as any).chapterDrawer, (val) => {
  visible.value = !!val
  if (val) nextTick(() => scrollCurrentChapterIntoView())
})
watch(visible, (val) => { if (!val) (config as any).chapterDrawer = false })

function close() {
  ;(config as any).chapterDrawer = false
}

// 打开后滚动到当前章节
const listRef = ref<HTMLElement | null>(null)
function scrollCurrentChapterIntoView() {
  const container = listRef.value
  if (!container) return
  const idx = browse.currentChapterIndex
  if (idx < 0) return
  const el = container.querySelector<HTMLElement>(`[data-index="${idx}"]`)
  if (el) el.scrollIntoView({ block: 'center' })
}

// 切换章节: 与 control-panel 一致, 走 browse store 触发器
function goChapter(chapterId: number) {
  if (chapterId === browse.chapterId) {
    close()
    return
  }
  browse.trigger_change_chapter(chapterId)
  close()
}

function triggerAction(action: 'beforeChapter' | 'nextChapter') {
  browse.trigger_reader_action(action)
  close()
}
</script>

<style scoped lang="less">
.tcd-panel {
  display: flex;
  flex-direction: column;
  width: 60rem;
  max-width: 78vw;
  height: 100%;
  border-right: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
}

.tcd-header {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 1.6rem 1.8rem 1rem;
  font-size: 1.5rem;
  font-weight: 700;
}

.tcd-title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tcd-count {
  flex-shrink: 0;
  padding: 0.1rem 0.8rem;
  border: 1px solid var(--reader-glass-border-soft, rgba(102, 137, 245, 0.18));
  border-radius: 999px;
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  color: var(--reader-glass-accent, #6689F5);
  font-size: 1.15rem;
  font-weight: 600;
}

.tcd-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.4rem 1rem 1rem;
  -webkit-overflow-scrolling: touch;
}

.tcd-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  padding: 1.1rem 1.2rem;
  border: 1px solid transparent;
  border-radius: 14px;
  background: transparent;
  color: var(--reader-glass-text, #252840);
  font-size: 1.3rem;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.tcd-item:hover {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
  border-color: var(--reader-glass-border-soft, rgba(102, 137, 245, 0.18));
  color: var(--reader-glass-accent, #6689F5);
}

.tcd-item.is-active {
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  border-color: transparent;
  color: #fff;
  font-weight: 600;
  box-shadow: 0 8px 20px rgba(102, 137, 245, 0.30);
}

.tcd-name {
  flex: 1;
  overflow: hidden;
  white-space: break-spaces;
  word-break: break-all;
}

.tcd-read {
  flex-shrink: 0;
  color: var(--reader-glass-ok, #2E9A73);
  font-size: 1.5rem;
}

.tcd-item.is-active .tcd-read { color: #fff; }

.tcd-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
  padding: 1rem 1.4rem calc(1.4rem + env(safe-area-inset-bottom));
  border-top: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
}

.tcd-btn {
  height: 3.8rem;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 1.3rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;
}
.tcd-btn:hover { transform: translateY(-1px); }

.tcd-btn-warn {
  background: var(--reader-glass-warn-bg, rgba(233, 180, 92, 0.18));
  color: var(--reader-glass-warn, #A8751F);
}
.tcd-btn-warn:hover { background: var(--reader-glass-warn-bg, rgba(233, 180, 92, 0.30)); }

.tcd-btn-ok {
  background: var(--reader-glass-ok-bg, rgba(91, 196, 155, 0.16));
  color: var(--reader-glass-ok, #2E9A73);
}
.tcd-btn-ok:hover { background: var(--reader-glass-ok-bg, rgba(91, 196, 155, 0.28)); }
</style>

<!-- append-to-body 后 el-drawer 挂到 body, 保证覆盖 imagesLoader 的 z-index:2000 遮罩 -->
<style lang="less">
.theme-chapter-drawer-modal {
  z-index: 3000 !important;
}
.theme-chapter-drawer {
  z-index: 3001 !important;

  /* 去除 el-drawer 默认白底与内边距, 由 .tcd-panel 全权接管观感 */
  background: transparent !important;
  box-shadow: none;

  .el-drawer__body {
    padding: 0;
    overflow: hidden;
  }
}
</style>
