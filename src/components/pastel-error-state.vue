<template>
  <div class="pastel-error-state" role="alert">
    <svg class="pastel-error-state__art" viewBox="0 0 132 108" fill="none" aria-hidden="true">
      <ellipse cx="66" cy="93" rx="44" ry="8" fill="currentColor" opacity=".1" />
      <path d="M66 20 102 82H30L66 20z" fill="#fff" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="M66 42v20M66 70v2" stroke="#E56B8C" stroke-width="4" stroke-linecap="round" />
      <circle cx="24" cy="30" r="6" fill="#A78BFA" opacity=".35" />
      <circle cx="108" cy="38" r="8" fill="#F28BB8" opacity=".32" />
    </svg>
    <div class="pastel-error-state__title">{{ title }}</div>
    <div v-if="description" class="pastel-error-state__desc">{{ description }}</div>
    <button type="button" class="pa-btn pa-btn--soft" @click="emit('retry')">
      <PastelIcon name="refresh" :size="15" />
      {{ retryText }}
    </button>
  </div>
</template>

<script lang="ts" setup>
import PastelIcon from './pastel-icon.vue'

withDefaults(defineProps<{ title?: string; description?: string; retryText?: string }>(), {
  title: '加载失败',
  description: '请检查网络连接后重试',
  retryText: '重新加载',
})
const emit = defineEmits<{ retry: [] }>()
</script>
