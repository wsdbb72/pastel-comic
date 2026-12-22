import type { ApiTag, ResType } from '@/type/api';
import type { TagMatchMode } from '@/type/tag';
import { ajax } from './index';

type tagParams = {
	tagId?: number;
	tagName: string;
	tagColor: string;
	description: string;
};

type tagItemType = {
	tagId: number;
	mangaTagId: number;
	tagName: string;
	tagColor: string;
	description: string;
	checked: boolean;
};

type TagListItem = Pick<ApiTag, 'tagId' | 'tagName' | 'tagColor' | 'description'> & {
	mangaCount?: number;
	readCount?: number;
};

export { tagParams, tagItemType, TagListItem };

function ensureSuccess(response: any, fallback = '操作失败，请稍后重试') {
	if (Number(response?.code) !== 200) {
		throw new Error(response?.message || fallback);
	}
	return response;
}

const tagApi = {
	/**
	 * @description: 获取标签
	 * @return {*}
	 */
	get: async function (
		page: number | undefined = undefined,
		pageSize: number | undefined = undefined,
		keyword?: string
	) {
		const res = ajax.get('tag', { params: { page, pageSize, keyword: keyword || undefined } });

		const resData: ResType = (await res).data;

		return {
			list: resData.list,
			count: resData.count,
		};
	},

	/**
	 * @description: 无分页模式下获取标签
	 * @return {*}
	 */
	get_nopage: async function (includeReadCount?: boolean, keyword?: string) {
		const res = ajax.get('tag', { params: { nopage: true, includeReadCount, keyword: keyword || undefined } });

		const resData: ResType<unknown, TagListItem> = (await res).data;

		return resData.list;
	},

	/**
	 * @description: 新增标签
	 * @param {string} tagName
	 * @param {string} tagColor
	 * @param {string} description
	 * @return {*}
	 */
	add: async function (tagName: string, tagColor: string, description: string) {
		const res = await ajax.post('tag', { tagName, tagColor, description });
		ensureSuccess(res.data, '标签新增失败');
	},

	/**
	 * @description: 获取漫画标签
	 * @param {number} mangaId
	 * @return {*}
	 */
	get_manga_tag: async function (mangaId: number) {
		const res = ajax.get(`manga-tag/${mangaId}`);

		const resData: ResType = (await res).data;

		return resData.list;
	},

	/**
	 * @description: 新增漫畫標簽
	 * @param {number} mangaId
	 * @param {*} tagIds
	 * @return {*}
	 */
	add_manga_tag: async function (mangaId: number, tags: tagItemType[], metaWriteJson: boolean = true) {
		const res = await ajax.put(`manga/${mangaId}/tags`, { mangaId, tags, metaWriteJson });
		ensureSuccess(res.data, '保存漫画标签失败');
	},

	/**
	 * @description: 移除漫画的标签
	 * @param {number} mangaTagId
	 * @return {*}
	 */
	remove_manga_tag: async function (mangaTagId: number) {
		const res = await ajax.delete(`manga-tag/${mangaTagId}`);
		ensureSuccess(res.data, '移除漫画标签失败');
	},

	/**
	 * @description: 修改标签
	 * @param {tagParams} data
	 * @return {*}
	 */
	update: async function (data: tagParams) {
		const res = await ajax.put(`tag/${data.tagId}`, { ...data });
		ensureSuccess(res.data, '标签修改失败');
	},

	/**
	 * @description: 删除标签
	 * @param {number} tagId
	 * @return {*}
	 */
	delete: async function (tagId: number) {
		const res = await ajax.delete(`tag/${tagId}`);
		ensureSuccess(res.data, '标签删除失败');
	},

	/**
	 * @description: 批量删除标签
	 * @param {number[]} tagIds
	 * @return {*}
	 */
	batch_delete: async function (tagIds: number[]) {
		const res = await ajax.delete(`tag/${tagIds.join(',')}/batch`, { data: { tagIds } });
		ensureSuccess(res.data, '标签批量删除失败');
	},

	/**
	 * @description: 根据标签ID获取漫画列表
	 * @param {string} tagIds 逗号分隔的标签ID
	 * @param {number} page
	 * @param {number} pageSize
	 * @param {string} order
	 * @param {TagMatchMode} match
	 * @return {*}
	 */
	get_manga_by_tags: async function (
		tagIds: string,
		page: number,
		pageSize: number,
		order = '',
		match?: TagMatchMode,
		signal?: AbortSignal
	) {
		const res = await ajax.get('tags-manga', { params: { tagIds, page, pageSize, order, match }, signal });
		return res.data;
	},

};

export default tagApi;
