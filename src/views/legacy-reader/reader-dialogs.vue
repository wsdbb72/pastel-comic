<template>
  <!-- 跳页弹窗 -->
  <transition name="lrd-fade">
    <div v-if="jumpVisible" class="lrd-mask smanga-backable" @click.self="closeJump" @contextmenu.stop.prevent>
      <div class="lrd-card">
        <div class="lrd-title">{{ $t('browse.jumpPageTitle') }}</div>

        <div class="lrd-value">
          <button type="button" class="lrd-step" :disabled="targetPage <= 1" @click="targetPage--">−</button>
          <span class="lrd-value-text">{{ targetPage }} / {{ browse.pageCount }}</span>
          <button type="button" class="lrd-step" :disabled="targetPage >= browse.pageCount" @click="targetPage++">+</button>
        </div>

        <input
          v-model.number="targetPage"
          class="lrd-range"
          type="range"
          :min="1"
          :max="browse.pageCount"
          :style="rangeFillStyle(targetPage, 1, browse.pageCount)"
        />

        <div class="lrd-actions">
          <button type="button" class="lrd-btn" @click="closeJump">{{ $t('option.cancel') }}</button>
          <button type="button" class="lrd-btn is-primary" @click="confirmJump">{{ $t('option.confirm') }}</button>
        </div>
      </div>
    </div>
  </transition>

  <!-- 图宽设置弹窗 -->
  <transition name="lrd-fade">
    <div v-if="widthVisible" class="lrd-mask smanga-backable" @click.self="closeWidth" @contextmenu.stop.prevent>
      <div class="lrd-card">
        <div class="lrd-title">{{ $t('browse.title.setViewWidth') }}</div>

        <div class="lrd-row">
          <span class="lrd-label">{{ $t('browse.label.useAutoViewWidth') }}</span>
          <button
            type="button"
            class="lrd-switch"
            :class="{ 'is-on': browse.useAutoViewWidth }"
            role="switch"
            :aria-checked="browse.useAutoViewWidth"
            @click="browse.useAutoViewWidth = !browse.useAutoViewWidth"
          >
            <span class="lrd-switch-dot" />
          </button>
        </div>

        <template v-if="!browse.useAutoViewWidth">
          <div class="lrd-row">
            <span class="lrd-label">{{ $t('browse.label.setViewWidth') }}</span>
            <span class="lrd-value-text">{{ browse.viewWidthValue }}%</span>
          </div>
          <input
            v-model.number="browse.viewWidthValue"
            class="lrd-range"
            type="range"
            :min="0"
            :max="100"
            :style="rangeFillStyle(browse.viewWidthValue, 0, 100)"
          />
        </template>

        <div class="lrd-actions">
          <button type="button" class="lrd-btn" @click="closeWidth">{{ $t('option.cancel') }}</button>
          <button type="button" class="lrd-btn is-primary" @click="confirmWidth">{{ $t('option.confirm') }}</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { config } from '@/store'
import useBrowseStore from '@/store/browse'

const browse = useBrowseStore()

// ---- 跳页 ----
const jumpVisible = ref(false)
const targetPage = ref(1)
watch(() => (config as any).readerJumpPageDialog, (val) => {
  jumpVisible.value = !!val
  if (val) targetPage.value = browse.page || 1
})
watch(jumpVisible, (val) => { if (!val) (config as any).readerJumpPageDialog = false })

function closeJump() {
  jumpVisible.value = false
}

function confirmJump() {
  const target = Math.min(Math.max(targetPage.value || 1, 1), browse.pageCount)
  closeJump()
  if (target !== browse.page) browse.trigger_jump_to_page(target)
}

// ---- 图宽 ----
const widthVisible = ref(false)
watch(() => (config as any).readerViewWidthDialog, (val) => {
  widthVisible.value = !!val
})
watch(widthVisible, (val) => { if (!val) (config as any).readerViewWidthDialog = false })

function closeWidth() {
  widthVisible.value = false
}

function confirmWidth() {
  // browse.browseType 在 t-reader 路由下即 readerMode (flow/single/...)
  browse.set_view_width(browse.browseType)
  closeWidth()
}

// 滑块已滑过部分填充主题色
function rangeFillStyle(value: number, min: number, max: number) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0
  return {
    background: `linear-gradient(to right, var(--reader-glass-accent, var(--theme-reader-topbar-accent, #6689F5)) ${pct}%, var(--reader-glass-track, rgba(102, 137, 245, 0.16)) ${pct}%)`,
  }
}
</script>

<style scoped lang="less">
.lrd-mask {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: var(--reader-glass-mask, rgba(37, 40, 64, 0.34));
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
}

.lrd-card {
  width: min(40rem, 92vw);
  padding: 2rem 2rem 1.6rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 24px;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.lrd-title {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 1.8rem;
}

.lrd-value {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
  margin-bottom: 1.4rem;
}

.lrd-value-text {
  font-size: 1.4rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--reader-glass-accent, #6689F5);
}

.lrd-step {
  width: 3.4rem;
  height: 3.4rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 50%;
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  color: var(--reader-glass-text, #252840);
  font-size: 1.8rem;
  line-height: 1;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.lrd-step:hover:not(:disabled) {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
  color: var(--reader-glass-accent, #6689F5);
}
.lrd-step:disabled { opacity: 0.35; cursor: not-allowed; }

.lrd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.2rem;
  font-size: 1.3rem;
}

.lrd-label { color: var(--reader-glass-text-2, #747A98); }

.lrd-switch {
  position: relative;
  width: 4.4rem;
  height: 2.4rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 999px;
  background: var(--reader-glass-track, rgba(102, 137, 245, 0.16));
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
  flex-shrink: 0;
}
.lrd-switch.is-on {
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  border-color: transparent;
  box-shadow: 0 4px 12px rgba(102, 137, 245, 0.30);
}
.lrd-switch-dot {
  position: absolute;
  top: 0.3rem;
  left: 0.3rem;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px rgba(37, 40, 64, 0.22);
  transition: transform 0.2s ease;
}
.lrd-switch.is-on .lrd-switch-dot { transform: translateX(2rem); }

.lrd-range {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 0.6rem;
  margin: 0.6rem 0 0.4rem;
  border-radius: 999px;
  background: var(--reader-glass-track, rgba(102, 137, 245, 0.16));
  outline: none;
  cursor: pointer;
}
.lrd-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 0.3rem solid var(--reader-glass-accent, #6689F5);
  background: #fff;
  box-shadow: 0 0.2rem 0.8rem rgba(102, 137, 245, 0.36);
  transition: transform 0.15s ease;
}
.lrd-range::-webkit-slider-thumb:hover { transform: scale(1.15); }
.lrd-range::-moz-range-thumb {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 0.3rem solid var(--reader-glass-accent, #6689F5);
  background: #fff;
  box-shadow: 0 0.2rem 0.8rem rgba(102, 137, 245, 0.36);
}

.lrd-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.8rem;
  margin-top: 1.8rem;
}
.lrd-btn {
  height: 3.6rem;
  padding: 0 1.8rem;
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 999px;
  background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
  color: var(--reader-glass-text-2, #747A98);
  font-size: 1.3rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
}
.lrd-btn:hover {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14));
  color: var(--reader-glass-accent, #6689F5);
  transform: translateY(-1px);
}
.lrd-btn.is-primary {
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF));
  border-color: transparent;
  color: #fff;
  box-shadow: 0 8px 20px rgba(102, 137, 245, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.42);
}
.lrd-btn.is-primary:hover { filter: brightness(1.06); color: #fff; }

.lrd-fade-enter-active,
.lrd-fade-leave-active { transition: opacity 0.2s ease; }
.lrd-fade-enter-from,
.lrd-fade-leave-to { opacity: 0; }
</style>
