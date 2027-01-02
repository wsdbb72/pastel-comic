<template>
  <transition name="rsd-fade">
    <div v-if="readerUi.settingsOpen" class="rsd-root">
      <div class="rsd-mask" aria-hidden="true" @click="readerUi.closePanels()" />
      <aside
        class="rsd-panel"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('reader.settings')"
      >
        <header class="rsd-header">
          <div class="rsd-heading">
            <pastel-icon name="sliders" :size="18" />
            <strong>{{ $t('reader.settings') }}</strong>
          </div>
          <button
            type="button"
            class="rsd-close"
            :aria-label="$t('reader.close')"
            :title="$t('reader.close')"
            @click="readerUi.closePanels()"
          >
            <pastel-icon name="x" :size="18" />
          </button>
        </header>

        <div class="rsd-body">
          <section v-if="currentMode !== 'pdfView'" class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.readingMode') }}</h3>
            <div class="rsd-grid rsd-grid-4">
              <button
                v-for="mode in modes"
                :key="mode"
                type="button"
                class="rsd-chip"
                :class="{ 'is-active': currentMode === mode }"
                :aria-pressed="currentMode === mode"
                @click="actions.changeMode(mode)"
              >
                <pastel-icon :name="modeIcon(mode)" :size="16" />
                <span>{{ $t(`reader.mode${mode[0].toUpperCase()}${mode.slice(1)}`) }}</span>
              </button>
            </div>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.direction') }}</h3>
            <div class="rsd-grid rsd-grid-2">
              <button
                type="button"
                class="rsd-chip"
                :class="{ 'is-active': readerUi.effectiveDirection === 'ltr' }"
                :aria-pressed="readerUi.effectiveDirection === 'ltr'"
                @click="setDirection('ltr')"
              >
                <pastel-icon name="arrow-right" :size="15" />
                <span>{{ $t('reader.ltr') }}</span>
              </button>
              <button
                type="button"
                class="rsd-chip"
                :class="{ 'is-active': readerUi.effectiveDirection === 'rtl' }"
                :aria-pressed="readerUi.effectiveDirection === 'rtl'"
                @click="setDirection('rtl')"
              >
                <pastel-icon name="arrow-left" :size="15" />
                <span>{{ $t('reader.rtl') }}</span>
              </button>
            </div>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.fitMode') }}</h3>
            <div class="rsd-grid rsd-grid-4">
              <button
                v-for="fit in fits"
                :key="fit"
                type="button"
                class="rsd-chip"
                :class="{ 'is-active': readerUi.fit === fit }"
                :aria-pressed="readerUi.fit === fit"
                @click="readerUi.setFit(fit)"
              >
                {{ $t(`reader.fit${fit[0].toUpperCase()}${fit.slice(1)}`) }}
              </button>
            </div>
            <div class="rsd-zoom-row">
              <span class="rsd-zoom-label">{{ $t('reader.zoom') }}</span>
              <button type="button" class="rsd-step" :aria-label="$t('reader.zoomOut')" :title="$t('reader.zoomOut')" :disabled="readerUi.zoom <= 1" @click="stepZoom(-0.25)">
                <pastel-icon name="zoom-out" :size="16" />
              </button>
              <span class="rsd-zoom-value">{{ zoomPercent }}%</span>
              <button type="button" class="rsd-step" :aria-label="$t('reader.zoomIn')" :title="$t('reader.zoomIn')" :disabled="readerUi.zoom >= 4" @click="stepZoom(0.25)">
                <pastel-icon name="zoom-in" :size="16" />
              </button>
              <button type="button" class="rsd-pill-btn" :disabled="readerUi.zoom <= 1" @click="readerUi.resetZoom()">
                <pastel-icon name="rotate-ccw" :size="14" />
                <span>{{ $t('reader.zoomReset') }}</span>
              </button>
            </div>
            <p class="rsd-hint">{{ $t('reader.zoomHint') }}</p>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.quality') }}</h3>
            <label class="rsd-select-wrap">
              <span class="rsd-sr-only">{{ $t('reader.quality') }}</span>
              <select class="rsd-select" :value="readerUi.quality" @change="onQualityChange">
                <option value="auto">{{ $t('reader.qualityAuto') }}</option>
                <option value="default">{{ $t('reader.qualityDefault') }}</option>
                <option value="original">{{ $t('reader.qualityOriginal') }}</option>
                <option value="high">{{ $t('reader.qualityHigh') }}</option>
                <option value="balanced">{{ $t('reader.qualityBalanced') }}</option>
                <option value="compact">{{ $t('reader.qualityCompact') }}</option>
                <option value="custom">{{ $t('reader.qualityCustom') }}</option>
              </select>
              <pastel-icon name="chevron-down" :size="16" />
            </label>
            <div v-if="streamSummary" class="rsd-stream-summary">{{ streamSummary }}</div>
            <div v-if="readerUi.quality === 'custom'" class="rsd-custom">
              <label class="rsd-field">
                <span>{{ $t('reader.flowWidth') }} / px</span>
                <input
                  v-model="customWidthInput"
                  class="rsd-number"
                  type="number"
                  min="400"
                  max="3200"
                  step="40"
                  inputmode="numeric"
                  @blur="commitCustom"
                  @keydown.enter.prevent="commitCustom"
                />
              </label>
              <label class="rsd-field">
                <span>{{ $t('reader.quality') }}</span>
                <input
                  v-model="customQualityInput"
                  class="rsd-number"
                  type="number"
                  min="40"
                  max="95"
                  step="5"
                  inputmode="numeric"
                  @blur="commitCustom"
                  @keydown.enter.prevent="commitCustom"
                />
              </label>
            </div>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.flowSpacing') }} / {{ $t('reader.flowWidth') }}</h3>
            <div class="rsd-range-row">
              <span class="rsd-range-label">{{ $t('reader.flowSpacing') }}</span>
              <input
                class="rsd-range"
                type="range"
                min="0"
                max="40"
                step="1"
                :value="readerUi.flowGap"
                :aria-label="$t('reader.flowSpacing')"
                @input="onGapInput"
              />
              <span class="rsd-range-value">{{ readerUi.flowGap }}px</span>
            </div>
            <div class="rsd-range-row">
              <span class="rsd-range-label">{{ $t('reader.flowWidth') }}</span>
              <input
                class="rsd-range"
                :class="{ 'is-auto': readerUi.flowWidth === 0 }"
                type="range"
                min="40"
                max="100"
                step="1"
                :value="flowWidthDisplay"
                :aria-label="$t('reader.flowWidth')"
                @input="onFlowWidthInput"
              />
              <span class="rsd-range-value">{{ readerUi.flowWidth === 0 ? $t('reader.flowWidthAuto') : `${readerUi.flowWidth}%` }}</span>
            </div>
            <div class="rsd-grid rsd-grid-2">
              <button
                type="button"
                class="rsd-pill-btn"
                :class="{ 'is-active': readerUi.flowWidth === 0 }"
                :aria-pressed="readerUi.flowWidth === 0"
                @click="readerUi.setFlowWidth(0)"
              >
                {{ $t('reader.flowWidthAuto') }}
              </button>
              <button
                type="button"
                class="rsd-pill-btn"
                :class="{ 'is-active': readerUi.flowWidth > 0 }"
                :aria-pressed="readerUi.flowWidth > 0"
                @click="enableManualFlowWidth"
              >
                {{ $t('reader.qualityCustom') }}
              </button>
            </div>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.background') }}</h3>
            <div class="rsd-grid rsd-grid-4">
              <button
                v-for="tone in tones"
                :key="tone"
                type="button"
                class="rsd-tone"
                :class="[`tone-${tone}`, { 'is-active': readerUi.background === tone }]"
                :aria-pressed="readerUi.background === tone"
                @click="readerUi.setBackground(tone)"
              >
                <span class="rsd-tone-swatch" aria-hidden="true" />
                <span class="rsd-tone-label">{{ $t(readerBackgroundLabelKey(tone)) }}</span>
              </button>
            </div>
          </section>

          <section class="rsd-section">
            <h3 class="rsd-title">{{ $t('reader.shortcutHelp') }}</h3>
            <dl class="rsd-shortcuts">
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.turn') }}</dt>
                <dd><kbd>←</kbd><kbd>→</kbd><kbd>A</kbd><kbd>D</kbd><kbd>PageUp</kbd><kbd>PageDown</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.scroll') }}</dt>
                <dd><kbd>↑</kbd><kbd>↓</kbd><kbd>Space</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.firstLast') }}</dt>
                <dd><kbd>Home</kbd><kbd>End</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.chapter') }}</dt>
                <dd><kbd>[</kbd><kbd>]</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.fullscreen') }}</dt>
                <dd><kbd>F</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.chrome') }}</dt>
                <dd><kbd>M</kbd></dd>
              </div>
              <div class="rsd-shortcut">
                <dt>{{ $t('reader.shortcutKeys.escape') }}</dt>
                <dd><kbd>Esc</kbd></dd>
              </div>
            </dl>
            <p class="rsd-hint">{{ $t('reader.tapHint') }}</p>
          </section>
        </div>
      </aside>
    </div>
  </transition>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import i18n from '@/i18n'
import { userConfig } from '@/store'
import { useReaderUiStore, readerBackgroundLabelKey, type ReaderBackgroundTone, type ReaderFitMode } from '@/store/reader'
import {
  readerImagePreference,
  readerImageQualityOverride,
  readerImageStreamOptions,
  type ReaderImagePreference,
} from '@/utils/reader-image-quality'
import { useReaderChapterActions, type ReaderMode } from '../../composables/use-reader-chapter'

const route = useRoute()
const readerUi = useReaderUiStore()
const actions = useReaderChapterActions()

const modes: ReaderMode[] = ['flow', 'single', 'double', 'half']
const fits: ReaderFitMode[] = ['contain', 'width', 'height', 'original']
const tones: ReaderBackgroundTone[] = ['auto', 'black', 'paper', 'gray']

const currentMode = computed(() => String(route.query.readerMode || 'flow'))
const zoomPercent = computed(() => Math.round(readerUi.zoom * 100))
const lastManualFlowWidth = ref(readerUi.flowWidth > 0 ? readerUi.flowWidth : 80)
const flowWidthDisplay = computed(() => (readerUi.flowWidth > 0 ? readerUi.flowWidth : lastManualFlowWidth.value))

const customWidthInput = ref(String(readerUi.customWidth || Number(userConfig.readImageCustomWidth) || 1200))
const customQualityInput = ref(String(readerUi.customQuality || Number(userConfig.readImageCustomQuality) || 75))

const streamSummary = computed(() => {
  const { t } = i18n.global
  const options = readerImageStreamOptions.value
  const width = options.width && options.width > 0 ? `${options.width}px` : t('reader.streamOriginalWidth')
  const quality = options.quality && options.quality > 0 ? ` · Q${options.quality}` : ''
  const format = options.format === 'original' ? t('reader.qualityOriginal') : options.format.toUpperCase()
  return t('reader.streamSummary', { format, width, quality })
})

function modeIcon(mode: ReaderMode) {
  if (mode === 'flow') return 'arrow-down'
  if (mode === 'single') return 'book-open'
  if (mode === 'double') return 'columns'
  return 'panel-right'
}

function setDirection(direction: 'ltr' | 'rtl') {
  readerUi.setDirection(direction)
  // 双页左右顺序与阅读方向保持一致。
  actions.browseStore.readerFlags.direction = direction === 'rtl'
}

function stepZoom(delta: number) {
  readerUi.setZoom(readerUi.zoom + delta)
}

function onQualityChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  readerUi.setQuality(readerImagePreference(value))
}

function onGapInput(event: Event) {
  readerUi.setFlowGap(Number((event.target as HTMLInputElement).value))
}

function onFlowWidthInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value) && value > 0) {
    lastManualFlowWidth.value = Math.min(100, Math.max(40, Math.round(value)))
  }
  readerUi.setFlowWidth(value)
}

function enableManualFlowWidth() {
  if (readerUi.flowWidth > 0) return
  readerUi.setFlowWidth(lastManualFlowWidth.value)
}

function parseClamped(raw: string | number, min: number, max: number, fallback: number) {
  const text = String(raw ?? '').trim()
  const numeric = Number(text)
  if (!text || !Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, Math.round(numeric)))
}

function commitCustom() {
  const width = parseClamped(customWidthInput.value, 400, 3200, readerUi.customWidth || 1200)
  const quality = parseClamped(customQualityInput.value, 40, 95, readerUi.customQuality || 75)
  customWidthInput.value = String(width)
  customQualityInput.value = String(quality)
  readerUi.setCustomImage(width, quality)
  if (readerUi.quality === 'custom') {
    readerImageQualityOverride.value = { profile: 'custom', width, quality }
  }
}

watch(() => readerUi.flowWidth, (width) => {
  if (width > 0) lastManualFlowWidth.value = width
})

watch(() => readerUi.quality, (quality, previous) => {
  const preference: ReaderImagePreference = readerImagePreference(quality)
  if (preference === 'custom') {
    customWidthInput.value = String(readerUi.customWidth)
    customQualityInput.value = String(readerUi.customQuality)
    readerImageQualityOverride.value = {
      profile: 'custom',
      width: readerUi.customWidth,
      quality: readerUi.customQuality,
    }
  } else if (previous === 'custom' || readerImageQualityOverride.value?.profile === 'custom') {
    readerImageQualityOverride.value = undefined
  }
}, { immediate: true })

watch([() => readerUi.customWidth, () => readerUi.customQuality], ([width, quality]) => {
  customWidthInput.value = String(width)
  customQualityInput.value = String(quality)
})

watch(() => readerUi.settingsOpen, (open, wasOpen) => {
  if (wasOpen && !open && readerUi.quality === 'custom') {
    commitCustom()
  }
})
</script>

<style scoped>
.rsd-root {
  position: fixed;
  inset: 0;
  z-index: 72;
  display: flex;
  justify-content: flex-end;
}

.rsd-mask {
  position: absolute;
  inset: 0;
  background: var(--reader-glass-mask);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.rsd-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(44rem, 94vw);
  height: calc(100dvh - 3.2rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  margin: calc(env(safe-area-inset-top, 0px) + 1.6rem) calc(env(safe-area-inset-right, 0px) + 1.6rem) 0 0;
  border-radius: 2.6rem;
  border: 1px solid var(--reader-glass-border);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  box-shadow: var(--reader-glass-shadow);
  backdrop-filter: var(--reader-glass-blur);
  -webkit-backdrop-filter: var(--reader-glass-blur);
  overflow: hidden;
}

.rsd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.6rem 1.6rem 0.8rem;
}

.rsd-heading {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.5rem;
}

.rsd-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.4rem;
  height: 3.4rem;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--reader-glass-text-2);
  cursor: pointer;
}

.rsd-close:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.rsd-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.4rem 1.6rem 2.2rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.rsd-section {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1.1rem 1.2rem;
  border-radius: 1.8rem;
  border: 1px solid var(--reader-glass-border-soft);
  background: var(--reader-glass-surface);
}

.rsd-title {
  margin: 0;
  color: var(--reader-glass-text-2);
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.rsd-grid {
  display: grid;
  gap: 0.5rem;
}

.rsd-grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.rsd-grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.rsd-grid-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.rsd-chip,
.rsd-tone {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 3.5rem;
  padding: 0 0.7rem;
  border: 1px solid var(--reader-glass-border-soft);
  border-radius: 1.2rem;
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text-2);
  font-size: 1.15rem;
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}

.rsd-chip:hover,
.rsd-tone:hover {
  background: var(--reader-glass-surface-hover);
  color: var(--reader-glass-text);
}

.rsd-chip:active,
.rsd-tone:active {
  transform: scale(0.96);
}

.rsd-chip.is-active,
.rsd-tone.is-active {
  border-color: transparent;
  background: var(--reader-glass-accent-gradient);
  color: #fff;
  box-shadow: 0 6px 16px rgba(102, 137, 245, 0.28);
}

.rsd-zoom-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.rsd-zoom-label {
  margin-right: auto;
  color: var(--reader-glass-text-2);
  font-size: 1.2rem;
}

.rsd-step,
.rsd-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 3rem;
  padding: 0 0.9rem;
  border: 1px solid var(--reader-glass-border-soft);
  border-radius: 999px;
  background: var(--reader-glass-surface);
  color: var(--reader-glass-text);
  font-size: 1.15rem;
  font-weight: 600;
  cursor: pointer;
}

.rsd-step {
  width: 3rem;
  padding: 0;
}

.rsd-step:disabled,
.rsd-pill-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.rsd-pill-btn.is-active {
  border-color: transparent;
  background: var(--reader-glass-accent-gradient);
  color: #fff;
}

.rsd-zoom-value {
  min-width: 4.2rem;
  text-align: center;
  font-size: 1.25rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

.rsd-hint {
  margin: 0;
  color: var(--reader-glass-text-3);
  font-size: 1.05rem;
  line-height: 1.5;
}

.rsd-select-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.rsd-select {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  min-height: 3.8rem;
  padding: 0 3.2rem 0 1.1rem;
  border: 1px solid var(--reader-glass-border-soft);
  border-radius: 1.3rem;
  outline: none;
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  font-size: 1.3rem;
  cursor: pointer;
}

.rsd-select-wrap .pastel-icon {
  position: absolute;
  right: 1rem;
  color: var(--reader-glass-text-2);
  pointer-events: none;
}

.rsd-stream-summary {
  color: var(--reader-glass-text-2);
  font-size: 1.1rem;
}

.rsd-custom {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
}

.rsd-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  color: var(--reader-glass-text-2);
  font-size: 1.05rem;
}

.rsd-number {
  min-height: 3.2rem;
  padding: 0 0.8rem;
  border: 1px solid var(--reader-glass-border-soft);
  border-radius: 1rem;
  outline: none;
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  font-size: 1.25rem;
}

.rsd-range-row {
  display: grid;
  grid-template-columns: 8rem minmax(0, 1fr) 5.2rem;
  align-items: center;
  gap: 0.7rem;
}

.rsd-range-label {
  color: var(--reader-glass-text-2);
  font-size: 1.1rem;
}

.rsd-range {
  appearance: none;
  -webkit-appearance: none;
  width: 100%;
  height: 0.5rem;
  margin: 0;
  border-radius: 999px;
  background: var(--reader-glass-track);
  outline: none;
  cursor: pointer;
}

.rsd-range:disabled {
  opacity: 0.45;
  cursor: default;
}

.rsd-range::-webkit-slider-thumb {
  appearance: none;
  -webkit-appearance: none;
  width: 1.7rem;
  height: 1.7rem;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--reader-glass-accent);
  box-shadow: 0 2px 8px rgba(102, 137, 245, 0.35);
}

.rsd-range-value {
  color: var(--reader-glass-text-2);
  font-size: 1.1rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.rsd-tone {
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
  min-height: 5.6rem;
  padding: 0.5rem 0.3rem;
  border-radius: 1.4rem;
  font-size: 1.05rem;
  overflow: hidden;
}

.rsd-tone-label {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: inherit;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rsd-tone-swatch {
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 50%;
  border: 1px solid var(--reader-glass-border-soft);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4);
}

.rsd-tone.tone-auto .rsd-tone-swatch {
  background: linear-gradient(135deg, #f6f5fc 0%, #e7e4ff 48%, #1b1f3a 52%, #0f1220 100%);
}

.rsd-tone.tone-black .rsd-tone-swatch {
  background: #000;
}

.rsd-tone.tone-paper .rsd-tone-swatch {
  background: #f3ead8;
}

.rsd-tone.tone-gray .rsd-tone-swatch {
  background: #e6e7eb;
}

.rsd-tone.is-active .rsd-tone-swatch {
  border-color: #fff;
}

.rsd-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.rsd-shortcuts {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
}

.rsd-shortcut {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 1.12rem;
}

.rsd-shortcut dt {
  color: var(--reader-glass-text-2);
}

.rsd-shortcut dd {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.3rem;
  margin: 0;
}

.rsd-shortcut kbd {
  padding: 0.12rem 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid var(--reader-glass-border-soft);
  background: var(--reader-glass-bg-strong);
  color: var(--reader-glass-text);
  font-family: inherit;
  font-size: 1.02rem;
  font-weight: 600;
  box-shadow: 0 1px 0 var(--reader-glass-border-soft);
}

.rsd-fade-enter-active,
.rsd-fade-leave-active {
  transition: opacity 0.2s ease;
}

.rsd-fade-enter-active .rsd-panel,
.rsd-fade-leave-active .rsd-panel {
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.rsd-fade-enter-from,
.rsd-fade-leave-to {
  opacity: 0;
}

.rsd-fade-enter-from .rsd-panel,
.rsd-fade-leave-to .rsd-panel {
  transform: translateX(2.4rem);
}

@media (max-width: 767px) {
  .rsd-root {
    align-items: flex-end;
  }

  .rsd-panel {
    width: 100%;
    height: min(82dvh, 68rem);
    margin: 0;
    border-radius: 2.6rem 2.6rem 0 0;
    border-bottom: none;
  }

  .rsd-body {
    padding-bottom: calc(2.2rem + env(safe-area-inset-bottom, 0px));
  }

  .rsd-grid-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .rsd-fade-enter-from .rsd-panel,
  .rsd-fade-leave-to .rsd-panel {
    transform: translateY(100%);
  }
}
</style>
