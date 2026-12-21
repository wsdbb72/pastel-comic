<template>
  <svg
    class="pastel-icon"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-for="(path, index) in paths" :key="index">
      <path v-if="path.d" :d="path.d" />
      <circle v-if="path.c" :cx="path.c[0]" :cy="path.c[1]" :r="path.c[2]" />
      <rect v-if="path.r" :x="path.r[0]" :y="path.r[1]" :width="path.r[2]" :height="path.r[3]" :rx="path.r[4] || 0" />
      <line v-if="path.l" :x1="path.l[0]" :y1="path.l[1]" :x2="path.l[2]" :y2="path.l[3]" />
      <polyline v-if="path.p" :points="path.p" />
    </template>
  </svg>
</template>

<script lang="ts" setup>
import { computed } from 'vue'

type Shape = { d?: string; c?: [number, number, number]; r?: [number, number, number, number, number?]; l?: [number, number, number, number]; p?: string }

const props = withDefaults(defineProps<{ name: string; size?: number | string; strokeWidth?: number }>(), {
  size: 18,
  strokeWidth: 1.8,
})

const ICONS: Record<string, Shape[]> = {
  home: [{ d: 'M3 10.5 12 3l9 7.5' }, { d: 'M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5' }, { d: 'M9.5 21v-6h5v6' }],
  compass: [{ c: [12, 12, 9.5] }, { p: '15.8 8.2 13.6 13.6 8.2 15.8 10.4 10.4 15.8 8.2' }],
  library: [{ d: 'M4 4h3v16H4z' }, { d: 'M9.5 4h3v16h-3z' }, { d: 'm15.5 5 3.6-1 4 15-3.6 1z' }],
  history: [{ d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }, { d: 'M3 4v4h4' }, { d: 'M12 7v5l3 2' }],
  user: [{ c: [12, 8, 4] }, { d: 'M4 21a8 8 0 0 1 16 0' }],
  search: [{ c: [11, 11, 7] }, { l: [16.2, 16.2, 21, 21] }],
  settings: [{ c: [12, 12, 3] }, { d: 'M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.09A1.7 1.7 0 0 0 9 19.35a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.63 15 1.7 1.7 0 0 0 3.09 14H3v-4h.09A1.7 1.7 0 0 0 4.65 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06L7.08 4.2l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1.03-1.52V3h4v.09A1.7 1.7 0 0 0 15 4.65a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.37 9 1.7 1.7 0 0 0 20.91 10H21v4h-.09A1.7 1.7 0 0 0 19.4 15z' }],
  bookmark: [{ d: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z' }],
  tags: [{ d: 'M20.6 13.4 12 22 2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z' }, { c: [7, 7, 1.5] }],
  folder: [{ d: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }],
  'book-open': [{ d: 'M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z' }, { d: 'M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z' }],
  sun: [{ c: [12, 12, 4] }, { d: 'M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4' }],
  moon: [{ d: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z' }],
  menu: [{ l: [3, 6, 21, 6] }, { l: [3, 12, 21, 12] }, { l: [3, 18, 21, 18] }],
  x: [{ l: [5, 5, 19, 19] }, { l: [19, 5, 5, 19] }],
  'chevron-down': [{ p: '6 9 12 15 18 9' }],
  'chevron-right': [{ p: '9 6 15 12 9 18' }],
  'chevron-left': [{ p: '15 6 9 12 15 18' }],
  'arrow-left': [{ d: 'M19 12H5' }, { p: '11 18 5 12 11 6' }],
  heart: [{ d: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8z' }],
  star: [{ p: '12 2.5 15 8.6 21.7 9.5 16.9 14.3 18 21 12 17.8 6 21 7.1 14.3 2.3 9.5 9 8.6 12 2.5' }],
  clock: [{ c: [12, 12, 9] }, { d: 'M12 7v5l3 2' }],
  download: [{ d: 'M12 3v12' }, { p: '7 10 12 15 17 10' }, { d: 'M4 19h16' }],
  list: [{ l: [8, 6, 21, 6] }, { l: [8, 12, 21, 12] }, { l: [8, 18, 21, 18] }, { l: [3, 6, 3.01, 6] }, { l: [3, 12, 3.01, 12] }, { l: [3, 18, 3.01, 18] }],
  grid: [{ r: [3, 3, 7, 7, 1] }, { r: [14, 3, 7, 7, 1] }, { r: [3, 14, 7, 7, 1] }, { r: [14, 14, 7, 7, 1] }],
  'more-horizontal': [{ c: [5, 12, 1] }, { c: [12, 12, 1] }, { c: [19, 12, 1] }],
  edit: [{ d: 'M12 20h9' }, { d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z' }],
  trash: [{ d: 'M3 6h18' }, { d: 'M8 6V4h8v2' }, { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }, { l: [10, 11, 10, 17] }, { l: [14, 11, 14, 17] }],
  plus: [{ l: [12, 5, 12, 19] }, { l: [5, 12, 19, 12] }],
  logout: [{ d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }, { p: '16 17 21 12 16 7' }, { d: 'M21 12H9' }],
  shield: [{ d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
  languages: [{ c: [12, 12, 9.5] }, { d: 'M2.5 12h19' }, { d: 'M12 2.5c2.5 2.6 4 6 4 9.5s-1.5 6.9-4 9.5c-2.5-2.6-4-6-4-9.5s1.5-6.9 4-9.5z' }],
  sliders: [{ l: [4, 21, 4, 14] }, { l: [4, 10, 4, 3] }, { l: [12, 21, 12, 12] }, { l: [12, 8, 12, 3] }, { l: [20, 21, 20, 16] }, { l: [20, 12, 20, 3] }, { l: [1, 14, 7, 14] }, { l: [9, 8, 15, 8] }, { l: [17, 16, 23, 16] }],
  check: [{ p: '20 6 9 17 4 12' }],
  wifi: [{ d: 'M5 12.5a10 10 0 0 1 14 0' }, { d: 'M8.5 16a5 5 0 0 1 7 0' }, { c: [12, 19.5, 1] }],
  play: [{ p: '7 4 20 12 7 20 7 4' }],
  sparkles: [{ d: 'm12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7z' }, { d: 'M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z' }],
  flame: [{ d: 'M12 22c4.4 0 7-2.9 7-6.7 0-3.1-2.1-5.6-4.2-7.5-.7 1.4-1.7 2-2.4 2.2.2-2.6-.8-5.3-3.4-7-1 2.2-4 5.1-4 10.3C5 18.4 8 22 12 22z' }],
  layers: [{ d: 'm12 2 9 5-9 5-9-5z' }, { p: '3 12 12 17 21 12' }, { p: '3 17 12 22 21 17' }],
  'log-in': [{ d: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4' }, { p: '10 17 15 12 10 7' }, { d: 'M15 12H3' }],
  info: [{ c: [12, 12, 9] }, { l: [12, 11, 12, 16] }, { l: [12, 8, 12.01, 8] }],
  refresh: [{ d: 'M21 12a9 9 0 0 1-15.5 6.2L3 16' }, { d: 'M3 21v-5h5' }, { d: 'M3 12a9 9 0 0 1 15.5-6.2L21 8' }, { d: 'M21 3v5h-5' }],
  'alert-triangle': [{ d: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' }, { l: [12, 9, 12, 13] }, { l: [12, 17, 12.01, 17] }],
}

const paths = computed<Shape[]>(() => ICONS[props.name] || ICONS.sparkles)
</script>

<style scoped>
.pastel-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
}
</style>
