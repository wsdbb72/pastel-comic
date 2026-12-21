<template>
    <div class="page-number" v-if="userConfig.showPageNumber">{{ props.page + '/' + props.count }}</div>
</template>

<script setup lang="ts">
import { userConfig } from "@/store";
const props = defineProps(['page', 'count']);
</script>

<style scoped lang="less">
// 显示页码（液态玻璃胶囊）
.page-number {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: 8rem;
    padding: 0.35rem 1.1rem;
    border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
    border-radius: 999px;
    background: var(--reader-glass-bg, rgba(255, 255, 255, 0.68));
    color: var(--reader-glass-text, #252840);
    box-shadow: var(--reader-glass-shadow-sm, 0 8px 22px rgba(72, 80, 140, 0.16));
    backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
    -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
    font-size: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
}
</style>