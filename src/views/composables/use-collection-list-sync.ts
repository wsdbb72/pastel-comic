import {onScopeDispose, type Ref} from 'vue';
import collectApi from '@/api/collect';

type CollectionType = 'manga' | 'chapter';

export function useCollectionListSync(
	list: Ref<any[]>,
	count: Ref<number>,
	activeType: () => CollectionType,
	reloadOnAdd?: () => void,
	reloadOnRemove?: () => void
) {
	const removeItem = (type: CollectionType, targetId: number) => {
		if (activeType() !== type) return;

		const idKey = type === 'manga' ? 'mangaId' : 'chapterId';
		const index = list.value.findIndex(
			(item) => Number(item?.[idKey]) === targetId
		);
		if (index < 0) return;

		list.value.splice(index, 1);
		count.value = Math.max(0, count.value - 1);
	};

	const unsubscribeManga = collectApi.on_manga_collection_changed(
		(mangaId, collected) => {
			if (!collected) {
				if (activeType() !== 'manga') return;
				removeItem('manga', mangaId);
				reloadOnRemove?.();
			} else if (activeType() === 'manga') reloadOnAdd?.();
		}
	);
	const unsubscribeChapter = collectApi.on_chapter_collection_changed(
		(chapterId, collected) => {
			if (!collected) {
				if (activeType() !== 'chapter') return;
				removeItem('chapter', chapterId);
				reloadOnRemove?.();
			} else if (activeType() === 'chapter') reloadOnAdd?.();
		}
	);

	onScopeDispose(() => {
		unsubscribeManga();
		unsubscribeChapter();
	});
}
