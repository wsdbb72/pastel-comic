<template>
	<div class="right-sidebar">
		<el-drawer
			v-model="drawer"
			size="auto"
			:with-header="false"
			:before-close="close_sidebar"
			append-to-body
			:z-index="3000"
			modal-class="right-sidebar-drawer-modal"
			class="right-sidebar-drawer"
		>
			<android-seat />
			<el-menu class="right-sidebar-menu"
				@select="menu_select">
				<el-menu-item index="chapter-list">
					<i class="iconfont icon-menu" style="margin-right: 0.6rem;" />{{ $t('sidebar.chapterList') || '章节列表' }}
				</el-menu-item>
				<el-menu-item v-if="idDouble" index="remove-first">{{ removeFirstTitle }}</el-menu-item>
				<el-menu-item index="bookmark">{{ bookmarkTitle }}</el-menu-item>
				<el-menu-item v-if="idDouble" index="direction">{{ $t('option.direction') }} ({{ directionTitle }})</el-menu-item>
				<el-menu-item index="dwonload">{{ $t('option.dwonload') }}</el-menu-item>
				<el-menu-item index="jump">{{ $t('rightSidebar.jumpPageText') }}</el-menu-item>
				<el-menu-item index="setImageWidth">{{ $t('rightSidebar.setImageWidth') }}</el-menu-item>
				<li v-if="browse.browseType !== 'pdfView'" class="reader-quality-menu-item"><reader-quality-select /></li>
				<el-menu-item index="requestFullscreen">{{ $t('rightSidebar.requestFullscreen') }}</el-menu-item>
				<el-menu-item index="exitFullscreen">{{ $t('rightSidebar.exitFullscreen') }}</el-menu-item>
			</el-menu>
		</el-drawer>
	</div>
</template>

<script lang="ts" setup>
import { watch, ref, computed } from 'vue';
import { useRoute } from 'vue-router';
import { config } from '@/store';
import i18n from '@/i18n';
import useBrowseStore from '@/store/browse';
import androidSeat from '@/layout/components/android-seat.vue';
import ReaderQualitySelect from '@/components/reader-quality-select.vue';

const browse = useBrowseStore();

const { t } = i18n.global;

const route = useRoute();

const drawer = ref(false);

const props = defineProps({
	rightSidebar: null,
	direction: null,
	removeFirst: null,
});
const emit = defineEmits([
	'contextMenu',
	'direction',
	'remove_first',
	'dwonload',
	'jumpPageNumber',
	'set_image_width',
]);

const removeFirstTitle = computed(() => {
	return props.removeFirst
		? t('option.recoveryFirst')
		: t('option.removeFirst');
});

const bookmarkTitle = computed(() => {
	return browse.bookmarkShow
		? t('bookmarkManage.remove')
		: t('bookmarkManage.add');
});

const directionTitle = computed(() => {
	return props.direction ? t('option.rtl') : t('option.ltr');
});

const idDouble = computed(() => {
	return browse.browseType === 'double';
});

watch(
	() => config.rightSidebar,
	(val) => {
		drawer.value = val;
	}
);

function close_sidebar() {
	config.rightSidebar = false;
}

function menu_select(key: string) {
	switch (key) {
		case 'chapter-list':
			config.rightSidebar = false;
			(config as any).chapterList = true;
			return;
		case 'bookmark':
			browse.toggle_bookmark();
			break;
		case 'direction':
			emit('direction');
			break;
		case 'remove-first':
			emit('remove_first');
			break;
		case 'dwonload':
			emit('dwonload');
			break;
		case 'jump':
			emit('jumpPageNumber');
			break;
		case 'setImageWidth':
			emit('set_image_width');
			break;
		case 'requestFullscreen':
			{
				const docEl = document.documentElement as HTMLElement & {
					webkitRequestFullscreen?: () => Promise<void>;
					mozRequestFullScreen?: () => Promise<void>;
					msRequestFullscreen?: () => Promise<void>;
				};
				if (docEl.requestFullscreen) {
					docEl.requestFullscreen();
				} else if (docEl.webkitRequestFullscreen) {
					docEl.webkitRequestFullscreen();
				} else if (docEl.mozRequestFullScreen) {
					docEl.mozRequestFullScreen();
				} else if (docEl.msRequestFullscreen) {
					docEl.msRequestFullscreen();
				}
			}
			break;
		case 'exitFullscreen':
			if (document.fullscreenElement) {
				document.exitFullscreen();
			}
			break;
	}
	close_sidebar();
}

</script>

<style scoped lang="less">
.right-sidebar-menu {
	width: 32rem;
	max-width: 70vw;
	height: 100%;
	border-right: 1px solid var(--reader-glass-border, rgba(255, 255, 255, 0.62));
	background: var(--reader-glass-bg-strong, rgba(255, 255, 255, 0.84)) !important;
	color: var(--reader-glass-text, #252840) !important;
	box-shadow: var(--reader-glass-shadow, 0 18px 44px rgba(72, 80, 140, 0.20));
	backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
	-webkit-backdrop-filter: var(--reader-glass-blur, blur(22px) saturate(155%));
}

.right-sidebar-menu :deep(.el-menu-item) {
	color: var(--reader-glass-text-2, #747A98) !important;
	border-radius: 12px;
	margin: 2px 8px;
	background: transparent !important;
}

.right-sidebar-menu :deep(.el-menu-item:hover) {
	background: var(--reader-glass-surface-hover, rgba(102, 137, 245, 0.14)) !important;
	color: var(--reader-glass-accent, #6689F5) !important;
}

.right-sidebar-menu :deep(.el-menu-item.is-active) {
	background: var(--reader-glass-accent-gradient, linear-gradient(135deg, #6689F5, #829AFF)) !important;
	color: #fff !important;
}

.reader-quality-menu-item {
	padding: 0.7rem 1.2rem;
	color: var(--reader-glass-text-2, #747A98);
	--setting-label: var(--reader-glass-text-2, #747A98);
	--setting-control-text: var(--reader-glass-text, #252840);
	--setting-control-background: var(--reader-glass-surface, rgba(255, 255, 255, 0.56));
	--setting-card-border: var(--reader-glass-border, rgba(255, 255, 255, 0.62));
	--setting-control-radius: 999px;
	--reader-quality-font-size: 1.25rem;
}
</style>

<!-- append-to-body 后 el-drawer 挂到 body, 保证覆盖 imagesLoader 的 z-index:2000 -->
<style lang="less">
.right-sidebar-drawer-modal {
	z-index: 3000 !important;
}
.right-sidebar-drawer {
	z-index: 3001 !important;
	background: transparent !important;
	box-shadow: none;

	.el-drawer__body {
		padding: 0;
		overflow: hidden;
	}
}
</style>
