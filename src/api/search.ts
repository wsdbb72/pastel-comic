/*
 * @Author: lkw199711 lkw199711@163.com
 * @Date: 2023-04-04 00:30:31
 * @LastEditors: 梁楷文 lkw199711@163.com
 * @LastEditTime: 2024-08-08 14:42:32
 * @FilePath: \pastel-comic\src\api\search.ts
 */
import {ajax} from './index';

export function search(
	searchText: string,
	searchType: string,
	page: number,
	pageSize: number,
	order = '',
	mediaId?: number
) {
	return ajax({
		url: searchType === 'chapter' || searchType === 'chapters' ? 'search-chapters' : 'search-mangas',
		params: {searchText, searchType, page, pageSize, order, mediaId},
	});
}

const searchApi = {
	async get(
		searchText: string,
		searchType: string,
		page: number,
		pageSize: number,
		order = '',
		mediaId?: number,
		signal?: AbortSignal
	) {
		const http = await ajax.get(
			searchType === 'manga' ? 'search-mangas' : 'search-chapters',
			{
				params: {searchText, searchType, page, pageSize, order, mediaId},
				signal,
			}
		);

		const response = http.data;
		return response;
	},
};

export default searchApi;
