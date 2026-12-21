<template>
  <div class="chapter-list-menu">
    <el-drawer
      v-model="popup"
      size="auto"
      direction="ltr"
      :with-header="false"
      append-to-body
      :z-index="3000"
      modal-class="chapter-list-drawer-modal"
      class="chapter-list-drawer"
    >
      <div class="top-seat" v-if="config.androidTopSeat"></div>
      <el-menu class="chapter-list" active-text-color="#ee0a24" :default-active="String(browse.currentChapterIndex)"
        @select="change_chapter">
        <el-menu-item v-for="(chapter, index) in browse.chapterList" :index="String(index)" :key="chapter.chapterId">{{ chapter.chapterName }}
          <i class="iconfont icon-success-fill icon-is-read" v-if="chapter.latest?.finish" />
        </el-menu-item>
        <seat height="4rem" />
      </el-menu>

      <div class="btn-box" v-show="popup">
        <el-button class="btn" type="warning" plain @click.stop="before">{{ $t('page.before') }}</el-button>
        <el-button class="btn" type="success" plain @click.stop="next">{{ $t('page.next') }}</el-button>
      </div>
    </el-drawer>

    <div
      v-show="config.browseTop && !hideLegacyBtn"
      class="show-menu-btn"
      @click.stop="button_click"
    >
      <i class="colour colour-mulu" />
    </div>
  </div>
</template>

<script lang="ts">
export default { name: 'chapter-list-menu' };
</script>
<script setup lang='ts'>
import { ref, watch, computed } from 'vue';
import { useRoute } from 'vue-router';
import { config } from "@/store";
import Seat from "@/components/seat.vue";
import useBrowseStore from '@/store/browse';
const browse = useBrowseStore();
const route = useRoute();

const emit = defineEmits(['change_chapter', 'before_chapter', 'next_chapter']);

let popup = ref(false);

// 走 legacy-reader-bridge (路由 t-reader) 的阅读页, 顶栏统一入口, 隐藏自身左侧圆按钮
const hideLegacyBtn = computed(() => route.name === 't-reader');

// 外部 (topbar / right-sidebar / control-panel) 通过 config.chapterList 唤起
watch(
  () => (config as any).chapterList,
  (val) => {
    popup.value = !!val;
  }
);
watch(popup, (val) => {
  if (!val) (config as any).chapterList = false;
});

function change_chapter(index: string) {
  emit('change_chapter', browse.chapterList[index].chapterId);
}
function before() {
  emit('before_chapter');
}
function next() {
  emit('next_chapter');
}
function button_click() {
  popup.value = true;
}
</script>

<style scoped lang='less'>
.top-seat {
  height: 4rem;
  background: transparent;
}

:deep(.el-drawer__body) {
  overflow-y: auto;
}

.chapter-list {
  width: 60rem;
  max-width: 70vw;
  min-height: 100vh;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84)) !important;
  color: var(--reader-glass-text, #252840);
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
}

:deep(.el-menu-item) {
  line-height: initial;
  white-space: break-spaces;
  color: var(--reader-glass-text-2, #747A98) !important;
  border-radius: 12px;
  margin: 2px 8px;
}

:deep(.el-menu-item:hover) {
  background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14)) !important;
  color: var(--reader-glass-accent, #6689F5) !important;
}

:deep(.is-active) {
  background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF)) !important;
  color: #fff !important;
}

.btn-box {
  position: fixed;
  bottom: 0;
  display: flex;
  gap: 0.8rem;
  width: 60rem;
  max-width: 70vw;
  padding: 0.8rem 1rem calc(0.8rem + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  border-top: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  transition: .15s;

  .btn {
    margin: 0;
    width: 50%;
    height: 4rem;
    border-radius: 999px !important;
  }
}

.show-menu-btn {
  position: fixed;
  top: calc(10rem + env(safe-area-inset-top));
  left: 4rem;
  width: 5rem;
  height: 5rem;
  line-height: 5rem;
  text-align: center;
  background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84));
  color: var(--reader-glass-text, #252840);
  border: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
  border-radius: 100%;
  box-shadow: var(--reader-glass-shadow-sm, 0 8px 22px rgba(72, 80, 140, 0.16));
  backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  -webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
  opacity: .88;
  z-index: 1;

  i {
    color: var(--reader-glass-accent, #6689F5);
    font-size: 2.6rem;
  }
}

.icon-is-read {
  margin-left: 2.4rem;
  transform: translateY(.1rem);
  color: var(--reader-glass-ok, #2E9A73);
}
</style>

<!-- append-to-body 后 el-drawer 挂到 body, 保证覆盖 imagesLoader 的 z-index:2000 遮罩 -->
<style lang="less">
.chapter-list-drawer-modal {
  z-index: 3000 !important;
  background: var(--reader-glass-mask, rgba(37, 40, 64, 0.34)) !important;
}
.chapter-list-drawer {
  z-index: 3001 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.chapter-list-drawer .el-drawer__body {
  padding: 0;
}
</style>
