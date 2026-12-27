import { useRoute, useRouter } from 'vue-router'
import i18n from '@/i18n'
import useBrowseStore from '@/store/browse'
import { useReaderUiStore, type ReaderCommandName } from '@/store/reader'
import { themeToast } from '@/views/composables/use-theme-toast'

const { t } = i18n.global

export type ReaderMode = 'flow' | 'single' | 'double' | 'half' | 'pdfView'

/** 章节切换、模式切换与返回详情在顶栏、底栏、章节抽屉和快捷键之间共用。 */
export function useReaderChapterActions() {
	const route = useRoute()
	const router = useRouter()
	const browseStore = useBrowseStore()
	const readerUi = useReaderUiStore()

	function mangaId() {
		return Number(route.query.mangaId) || Number(browseStore.mangaId) || 0
	}

	function goDetail() {
		const id = mangaId()
		if (id > 0) {
			void router.push(`/manga/${id}`)
			return
		}
		if (window.history.length > 1) router.back()
		else void router.push('/')
	}

	function switchChapter(chapterId: number) {
		const target = Number(chapterId)
		if (!Number.isFinite(target) || target <= 0) return
		if (target === Number(browseStore.chapterId)) return
		readerUi.closePanels()
		readerUi.resetChapter()
		browseStore.page = 1
		browseStore.pageImage = ''
		const isReaderRoute = route.name === 't-reader'
		void router.replace({
			name: isReaderRoute ? 't-reader' : (route.name as string),
			params: isReaderRoute ? { chapterId: target } : { ...route.params, chapterId: target },
			query: {
				...route.query,
				chapterId: String(target),
			},
		})
	}

	function stepChapter(delta: -1 | 1) {
		const list = browseStore.chapterList
		if (!list.length) return false
		const index = browseStore.currentChapterIndex
		const nextIndex = index + delta
		if (index < 0) return false
		if (nextIndex < 0) {
			themeToast.info(t('page.firstChapter'))
			return false
		}
		if (nextIndex >= list.length) {
			themeToast.info(t('page.lastChapter'))
			return false
		}
		switchChapter(list[nextIndex].chapterId)
		return true
	}

	function nextChapter() {
		return stepChapter(1)
	}

	function prevChapter() {
		return stepChapter(-1)
	}

	function changeMode(mode: ReaderMode) {
		if (String(route.query.readerMode || 'flow') === mode) return
		readerUi.closePanels()
		readerUi.resetZoom()
		readerUi.setFinished(false)
		readerUi.resetFinish()
		void router.replace({
			name: route.name as string,
			params: route.params,
			query: {
				...route.query,
				readerMode: mode,
			},
		})
	}

	return {
		mangaId,
		goDetail,
		switchChapter,
		stepChapter,
		nextChapter,
		prevChapter,
		changeMode,
		readerUi,
		browseStore,
	}
}

export interface ReaderCommandHandlers {
	next: () => void
	prev: () => void
	first: () => void
	last: () => void
	jump: (page: number) => void
}

/** 模式视图订阅共享底部栏/快捷键发出的命令。 */
export function dispatchReaderCommand(
	name: ReaderCommandName | '',
	page: number,
	handlers: ReaderCommandHandlers,
) {
	switch (name) {
		case 'next':
			handlers.next()
			break
		case 'prev':
			handlers.prev()
			break
		case 'first':
			handlers.first()
			break
		case 'last':
			handlers.last()
			break
		case 'jump':
			handlers.jump(page)
			break
	}
}
