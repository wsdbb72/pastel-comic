/*
 * @Author: 梁楷文 lkw199711@163.com
 * @Date: 2024-04-05 03:53:27
 * @LastEditors: lkw199711 lkw199711@163.com
 * @LastEditTime: 2025-03-14 21:07:21
 * @FilePath: \pastel-comic\src\api\latest.ts
 */
import { ajax } from './index';
import type { latestType } from '@/type/latest';

function pickList(payload: any): any[] {
	if (!payload) return [];
	if (Array.isArray(payload)) return payload;
	if (Array.isArray(payload.list)) return payload.list;
	if (Array.isArray(payload.records)) return payload.records;
	if (Array.isArray(payload.data)) return payload.data;
	if (Array.isArray(payload.data?.list)) return payload.data.list;
	if (Array.isArray(payload.data?.records)) return payload.data.records;
	return [];
}

/**
 * @description: 上次阅读记录
 * @return {*}
 */
const latestApi = {
	/**
	 * @description: 获取漫画最后阅读记录
	 * @param {number} mangaId
	 * @return {*}
	 */
	async get_latest(mangaId: number) {
		const res = await ajax({
			url: `latest/${mangaId}`,
			data: { mangaId },
		});

		return res.data?.data || false;
	},

	/**
	 * @description: 更新最终阅读记录
	 * @param {number} page
	 * @param {number} chapterId
	 * @param {number} mangaId
	 * @return {*}
	 */
	async add({ chapterId, mangaId, page, count, finish }: { chapterId: number; mangaId: number; page: number; count: number; finish: boolean }) {
		const res = await ajax<{ code: number; message?: string; data: latestType }>({
			url: 'latest',
			method: 'post',
			data: { page, count, chapterId, mangaId, finish: Number(finish) },
		});
		if (Number(res.data?.code) !== 200) {
			throw new Error(res.data?.message || '更新阅读进度失败');
		}
		return res.data.data;
	},

	async delete(chapterId: number) {
		const http = await ajax.delete(`latest/${chapterId}`);
		if (Number(http.data?.code) !== 200) {
			throw new Error(http.data?.message || '删除阅读进度失败');
		}
		return http.data;
	},

	/**
	 * @description: 获取最终阅读记录
	 * @param {number} page
	 * @param {number} pageSize
	 * @return {*}
	 */
	async get(page = 1, pageSize = 10) {
		const res = await ajax.get('latest', { params: { page, pageSize }, timeout: 15 * 1000 });
		return pickList(res?.data);
	},

	/**
	 * 获取首页继续阅读列表，返回应继续阅读的章节及页码。
	 */
	async get_progress(page = 1, pageSize = 6) {
		const res = await ajax.get('latest/progress', { params: { page, pageSize }, timeout: 15 * 1000 });
		return pickList(res?.data);
	},
};

export default latestApi;
