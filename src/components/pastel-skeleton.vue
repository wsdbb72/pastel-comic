<template>
  <div class="pastel-skeleton-wrap" :class="{ 'is-card': variant === 'card' }" aria-hidden="true">
    <template v-if="variant === 'card'">
      <div v-for="i in count" :key="i" class="pastel-skeleton-card">
        <div class="pastel-skeleton pastel-skeleton--cover" />
        <div class="pastel-skeleton pastel-skeleton--line" style="width: 86%" />
        <div class="pastel-skeleton pastel-skeleton--line" style="width: 54%" />
      </div>
    </template>
    <template v-else>
      <div v-for="i in rows" :key="i" class="pastel-skeleton pastel-skeleton--line" :style="{ width: i === rows ? '68%' : '100%' }" />
    </template>
  </div>
</template>

<script lang="ts" setup>
withDefaults(defineProps<{ rows?: number; count?: number; variant?: 'line' | 'card' }>(), {
  rows: 4,
  count: 6,
  variant: 'line',
})
</script>

<style scoped>
.pastel-skeleton-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}
.pastel-skeleton-wrap.is-card {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 18px;
}
.pastel-skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}
</style>
