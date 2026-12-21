<template>
  <div class="pastel-empty" role="status">
    <svg class="pastel-empty__art" viewBox="0 0 132 108" fill="none" aria-hidden="true">
      <ellipse cx="66" cy="92" rx="46" ry="9" fill="currentColor" opacity=".1" />
      <rect x="26" y="22" width="54" height="66" rx="10" fill="#fff" stroke="currentColor" stroke-width="2" opacity=".95" />
      <path d="M54 22v66" stroke="currentColor" stroke-width="2" />
      <path d="M34 36h13M34 46h13M62 36h10M62 46h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".55" />
      <circle cx="96" cy="34" r="14" fill="#F28BB8" opacity=".35" />
      <path d="M86 48c4-5 16-5 20 0v18H86z" fill="#A78BFA" opacity=".35" />
      <path d="M90 28c2-3 8-3 10 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <path d="M75 70l7 7-7 7M68 77h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".5" />
    </svg>
    <div class="pastel-empty__title">{{ title }}</div>
    <div v-if="description" class="pastel-empty__desc">{{ description }}</div>
    <slot />
  </div>
</template>

<script lang="ts" setup>
withDefaults(defineProps<{ title?: string; description?: string }>(), {
  title: '暂无内容',
  description: '',
})
</script>
