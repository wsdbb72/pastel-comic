<template>
  <footer
    v-if="browse.pageCount > 0"
    class="lrf-bar"
    :class="{ 'is-controls-hidden': !visible }"
    :aria-hidden="!visible"
  >
      <button type="button" class="lrf-btn lrf-btn-warn" @click="triggerChapter('beforeChapter')">
        {{ $t('page.before') }}
      </button>

      <!-- 滑块 (flow 恒用滑块; 翻页模式跟随 userSlider 设置) -->
      <div v-if="useSlider" class="lrf-slider">
        <input
          v-model.number="localPage"
          class="lrf-range"
          type="range"
          :min="1"
          :max="browse.pageCount"
          :style="rangeFillStyle"
          @change="commitPage"
        />
        <span class="lrf-page">{{ localPage }} / {{ browse.pageCount }}</span>
      </div>

      <!-- 传统页码器 (翻页模式且关闭进度条时) -->
      <div v-else class="lrf-pager">
        <button type="button" class="lrf-step" :disabled="localPage <= 1" @click="stepPage(-1)">‹</button>
        <span class="lrf-page">{{ localPage }} / {{ browse.pageCount }}</span>
        <button type="button" class="lrf-step" :disabled="localPage >= browse.pageCount" @click="stepPage(1)">›</button>
      </div>

      <button type="button" class="lrf-btn lrf-btn-ok" @click="triggerChapter('nextChapter')">
        {{ $t('page.next') }}
      </button>
  </footer>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { config, userConfig } from '@/store'
import useBrowseStore from '@/store/browse'

const route = useRoute()
const browse = useBrowseStore()

const currentMode = computed(() => String(route.query.readerMode || 'flow'))

// 显隐: 与旧皮肤各自的开关语义对齐 (flow 底部条跟随 browseTop, 翻页模式跟随 browseFooter)
const visible = computed(() => {
  if (currentMode.value === 'flow') return config.browseTop
  if (currentMode.value === 'pdfView') return false
  return config.browseFooter
})

// flow 恒用滑块; 翻页模式尊重 userSlider 用户设置
const useSlider = computed(() => currentMode.value === 'flow' || userConfig.userSlider)

// 本地页码: 拖动中不回写, change 确认后触发跳页
const localPage = ref(browse.page || 1)
watch(() => browse.page, (val) => {
  localPage.value = val || 1
})

const rangeFillStyle = computed(() => {
  const max = browse.pageCount
  const pct = max > 1 ? ((localPage.value - 1) / (max - 1)) * 100 : 0
  return {
    background: `linear-gradient(to right, var(--reader-glass-accent, var(--theme-reader-topbar-accent, #6689F5)) ${pct}%, var(--reader-glass-track, rgba(102, 137, 245, 0.16)) ${pct}%)`,
  }
})

function commitPage() {
  const target = Math.min(Math.max(localPage.value || 1, 1), browse.pageCount)
  if (target !== browse.page) browse.trigger_jump_to_page(target)
}

function stepPage(delta: number) {
  const target = Math.min(Math.max(localPage.value + delta, 1), browse.pageCount)
  if (target === localPage.value) return
  localPage.value = target
  commitPage()
}

function triggerChapter(action: 'beforeChapter' | 'nextChapter') {
  browse.trigger_reader_action(action)
}
</script>

<style scoped lang="less">
.lrf-bar {
  position: fixed;
  left: max(1.2rem, env(safe-area-inset-left, 0px));
  right: max(1.2rem, env(safe-area-inset-right, 0px));
  bottom: calc(0.8rem + env(safe-area-inset-bottom, 0px));
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 1.2rem;
  padding: 0.8rem 1.2rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 22px;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.25s ease, opacity 0.25s ease;
  will-change: transform, opacity;
}

.lrf-bar.is-controls-hidden {
  transform: translate3d(0, 100%, 0);
  opacity: 0;
  pointer-events: none;
}

/* 章节按钮 */
.lrf-btn {
  flex-shrink: 0;
  height: 3.2rem;
  padding: 0 1.4rem;
  border: 1px solid var(--reader-glass-border-soft, rgba(102, 137, 245, 0.18));
  border-radius: 999px;
  font-size: 1.25rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
  white-space: nowrap;
}
.lrf-btn:hover { transform: translateY(-1px); }

.lrf-btn-warn {
  background: var(--reader-glass-warn-bg, rgba(233, 180, 92, 0.18));
  color: var(--reader-glass-warn, #A8751F);
}
.lrf-btn-warn:hover { background: var(--reader-glass-warn-bg, rgba(233, 180, 92, 0.28)); }

.lrf-btn-ok {
  background: var(--reader-glass-ok-bg, rgba(91, 196, 155, 0.16));
  color: var(--reader-glass-ok, #2E9A73);
}
.lrf-btn-ok:hover { background: var(--reader-glass-ok-bg, rgba(91, 196, 155, 0.26)); }

/* 滑块区 */
.lrf-slider {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 1.2rem;
}

.lrf-range {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 0.6rem;
  border-radius: 999px;
  background: var(--reader-glass-track, rgba(102, 137, 245, 0.16));
  outline: none;
  cursor: pointer;
}

.lrf-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  border: 0.3rem solid var(--reader-glass-accent, #6689F5);
  background: #fff;
  box-shadow: 0 0.2rem 0.8rem rgba(102, 137, 245, 0.36);
  transition: transform 0.15s ease;
}

.lrf-range::-webkit-slider-thumb:hover {
  transform: scale(1.15);
}

.lrf-range::-moz-range-thumb {
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  border: 0.3rem solid var(--reader-glass-accent, #6689F5);
  background: #fff;
  box-shadow: 0 0.2rem 0.8rem rgba(102, 137, 245, 0.36);
}

.lrf-page {
  flex-shrink: 0;
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
  color: var(--reader-glass-text-2, #747A98);
}

/* 传统页码器 */
.lrf-pager {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
}

.lrf-step {
  width: 3.2rem;
  height: 3.2rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 50%;
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  color: var(--reader-glass-text, #252840);
  font-size: 1.8rem;
  line-height: 1;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.lrf-step:hover:not(:disabled) {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
  color: var(--reader-glass-accent, #6689F5);
}

.lrf-step:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 手机模式仅保留阅读进度控件，章节切换入口放在章节菜单中。 */
@media (max-width: 767px) {
  .lrf-btn {
    display: none;
  }
}

</style>
