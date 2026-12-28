import { defineStore } from 'pinia'
import pinia from '@/store/pinia'
import { userInfo } from '@/store'
import useBrowseStore from '@/store/browse'
import useImageStore from '@/store/image'
import { destroyReaderSession, resetReaderSessionCache } from '@/api/reader'
import { Cookies } from '@/utils'
import { clearSessionTagMatchMode } from '@/utils/tag-filter-mode'
import {
	COOKIE_KEYS,
	STORAGE_KEYS,
	getServerKey,
	localStorageCache,
	readScopedCookie,
	removeScopedCookie,
	removeServerKey,
	setServerKey,
	writeScopedCookie,
} from '@/utils/persistence'

export interface SessionProfile {
	userId: number
	userName: string
	header: string
	avatarPath: string
}

export interface LoginSessionPayload {
	userId?: number | string
	userName?: string
	header?: string
	avatarPath?: string
	serverKey?: string
	token?: string
	userRole?: string
}

function profileStorageKey(serverKey: string) {
	return serverKey ? `${STORAGE_KEYS.sessionProfile}.${serverKey}` : STORAGE_KEYS.sessionProfile
}

function readProfile(serverKey = getServerKey()): SessionProfile {
	const scopedKey = profileStorageKey(serverKey)
	let stored = localStorageCache.getJson<Partial<SessionProfile>>(scopedKey, {})

	// 兼容本次重构早期的未分服务 profile key。
	if (serverKey && Object.keys(stored).length === 0) {
		stored = localStorageCache.getJson<Partial<SessionProfile>>(STORAGE_KEYS.sessionProfile, {})
		if (Object.keys(stored).length > 0) {
			localStorageCache.setJson(scopedKey, stored)
			localStorageCache.remove(STORAGE_KEYS.sessionProfile)
		}
	}

	return {
		userId: Number(stored.userId ?? readScopedCookie(COOKIE_KEYS.userId, serverKey)) || 0,
		userName: String(stored.userName ?? readScopedCookie(COOKIE_KEYS.userName, serverKey) ?? ''),
		header: String(stored.header ?? readScopedCookie(COOKIE_KEYS.header, serverKey) ?? ''),
		avatarPath: String(stored.avatarPath ?? readScopedCookie(COOKIE_KEYS.avatarPath, serverKey) ?? ''),
	}
}

function syncLegacyUserInfo(profile: SessionProfile) {
	Object.assign(userInfo, profile)
}

const initialProfile = readProfile()
let sessionBlobs = new AbortController()

export function getSessionBlobSignal() {
	return sessionBlobs.signal
}

export const useSessionStore = defineStore('session', {
	state: () => ({
		...initialProfile,
		serverKey: getServerKey(),
		role: Cookies.getRole(),
		tokenValue: Cookies.getToken(),
	}),

	getters: {
		token: (state) => state.tokenValue,
		isAuthenticated(): boolean {
			return Boolean(this.token)
		},
		isAdmin(): boolean {
			return this.role === 'admin'
		},
		profile(state): SessionProfile {
			return {
				userId: state.userId,
				userName: state.userName,
				header: state.header,
				avatarPath: state.avatarPath,
			}
		},
	},

	actions: {
		hydrate() {
			const serverKey = getServerKey()
			const profile = readProfile(serverKey)
			this.$patch({
				...profile,
				serverKey,
				role: Cookies.getRole(),
				tokenValue: Cookies.getToken(),
			})
			syncLegacyUserInfo(profile)
		},

		start(payload: LoginSessionPayload, options: { remember?: boolean } = {}) {
			const serverKey = String(payload.serverKey || this.serverKey || '')
			// 已登录时直接打开登录页切号，也要先隔离上个账号的阅读数据。
			if (this.token && payload.token && this.token !== payload.token) this.logout()
			if (serverKey) setServerKey(serverKey)
			// 勾选「记住登录状态」保持 365 天持久化；取消勾选写入会话级 cookie（关闭浏览器失效）
			const cookieDays = options.remember === false ? 0 : 365

			const profile: SessionProfile = {
				userId: Number(payload.userId) || 0,
				userName: String(payload.userName || ''),
				header: String(payload.header || ''),
				avatarPath: String(payload.avatarPath || ''),
			}

			// 兼容旧主题；新版主题只从 session store 读取这些资料。
			writeScopedCookie(COOKIE_KEYS.userId, String(profile.userId || ''), serverKey, cookieDays)
			writeScopedCookie(COOKIE_KEYS.userName, profile.userName, serverKey, cookieDays)
			writeScopedCookie(COOKIE_KEYS.header, profile.header, serverKey, cookieDays)
			writeScopedCookie(COOKIE_KEYS.avatarPath, profile.avatarPath, serverKey, cookieDays)
			if (payload.token) Cookies.setToken(payload.token, cookieDays)
			if (payload.userRole) Cookies.setRole(payload.userRole, cookieDays)

			localStorageCache.setJson(profileStorageKey(serverKey), profile)
			this.$patch({
				...profile,
				serverKey,
				role: String(payload.userRole || Cookies.getRole() || ''),
				tokenValue: String(payload.token || Cookies.getToken() || ''),
			})
			syncLegacyUserInfo(profile)
		},

		updateProfile(patch: Partial<SessionProfile>) {
			const profile = { ...this.profile, ...patch }
			this.$patch(profile)
			localStorageCache.setJson(profileStorageKey(this.serverKey), profile)

			if (patch.userId !== undefined) writeScopedCookie(COOKIE_KEYS.userId, String(profile.userId || ''), this.serverKey)
			if (patch.userName !== undefined) writeScopedCookie(COOKIE_KEYS.userName, profile.userName, this.serverKey)
			if (patch.header !== undefined) writeScopedCookie(COOKIE_KEYS.header, profile.header, this.serverKey)
			if (patch.avatarPath !== undefined) writeScopedCookie(COOKIE_KEYS.avatarPath, profile.avatarPath, this.serverKey)
			syncLegacyUserInfo(profile)
		},

		logout() {
			// 阻止尚未返回的封面重新写入下一个账号的缓存。
			sessionBlobs.abort()
			sessionBlobs = new AbortController()
			// DELETE 需要携带原 token，必须在同步清理 Cookie 之前发出。
			if (Cookies.getToken()) void destroyReaderSession()
			else resetReaderSessionCache()
			useImageStore(pinia).clear()
			useBrowseStore(pinia).$reset()
			clearSessionTagMatchMode()
			// token/role 名称依赖 serverKey，必须先删它们，再删 serverKey。
			Cookies.removeToken()
			Cookies.removeRole()
			for (const key of [
				COOKIE_KEYS.userId,
				COOKIE_KEYS.userName,
				COOKIE_KEYS.header,
				COOKIE_KEYS.avatarPath,
				COOKIE_KEYS.editUser,
				COOKIE_KEYS.editMedia,
			]) {
				// 同时清理带前缀与旧版无前缀两种 cookie。
				removeScopedCookie(key, this.serverKey)
			}
			for (const key of ['smanga-userId', 'smanga-userName', 'token']) {
				Cookies.remove(key)
			}
			removeServerKey()
			localStorageCache.remove(profileStorageKey(this.serverKey))
			localStorageCache.remove(STORAGE_KEYS.sessionProfile)

			const empty: SessionProfile = { userId: 0, userName: '', header: '', avatarPath: '' }
			this.$patch({ ...empty, serverKey: '', role: '', tokenValue: '' })
			syncLegacyUserInfo(empty)
		},
	},
})

export const sessionStore = useSessionStore(pinia)
