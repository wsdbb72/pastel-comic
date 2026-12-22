<template>
  <div class="download-page">
    <div class="dl-head">
      <div>
        <h1>下载中心</h1>
        <p>单章、整本与批量下载都在本机排队执行；取消后的任务可重新开始。</p>
      </div>
      <div class="dl-head-actions">
        <button type="button" class="dl-btn" @click="goLibrary">选择漫画下载</button>
        <button type="button" class="dl-btn dl-btn--ghost" :disabled="!hasFinished" @click="downloads.clearFinished()">清理已完成</button>
        <button v-if="failedCount" type="button" class="dl-btn dl-btn--primary" @click="downloads.retryFailed()">重试失败（{{ failedCount }}）</button>
      </div>
    </div>

    <section class="dl-summary" aria-label="下载队列概览">
      <span>等待中 {{ downloads.pendingCount }}</span>
      <span>下载中 {{ downloads.activeCount }}</span>
      <span>已完成 {{ doneCount }}</span>
      <span v-if="failedCount">失败 {{ failedCount }}</span>
    </section>

    <div v-if="!downloads.tasks.length" class="dl-empty">
      <strong>暂无下载任务</strong>
      <p>在漫画详情、章节列表或右键菜单中点击「下载本章 / 下载整本」，任务会显示在这里。</p>
    </div>

    <ul v-else class="dl-list">
      <li v-for="task in downloads.tasks" :key="task.id" class="dl-item" :class="`is-${task.status}`">
        <div class="dl-item-main">
          <div class="dl-item-title">
            <strong>{{ task.mangaName || '未知漫画' }}</strong>
            <span>{{ task.chapterName }}</span>
          </div>
          <div class="dl-progress" role="progressbar" :aria-valuenow="task.progress" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: `${task.progress}%` }" />
          </div>
          <div class="dl-item-meta">
            <span class="dl-status">{{ statusLabel(task) }}</span>
            <span v-if="task.total > 0">{{ formatBytes(task.loaded) }} / {{ formatBytes(task.total) }}</span>
            <span v-else-if="task.loaded > 0">{{ formatBytes(task.loaded) }}</span>
            <span v-if="task.error" class="dl-error">{{ task.error }}</span>
          </div>
        </div>
        <div class="dl-item-actions">
          <button v-if="task.status === 'queued' || task.status === 'downloading'" type="button" class="dl-btn dl-btn--ghost" @click="downloads.cancel(task.id)">取消</button>
          <button v-if="task.status === 'error' || task.status === 'canceled'" type="button" class="dl-btn dl-btn--primary" @click="downloads.retry(task.id)">重试</button>
          <button v-if="task.status !== 'downloading'" type="button" class="dl-btn dl-btn--ghost" @click="downloads.remove(task.id)">移除</button>
        </div>
      </li>
    </ul>

    <section v-if="isAdmin" class="dl-admin" aria-label="后台任务队列">
      <div class="dl-admin-head">
        <div>
          <h2>后台任务队列</h2>
          <p>扫描、同步、解压等后台任务（管理员可见）。</p>
        </div>
        <div class="dl-head-actions">
          <button type="button" class="dl-btn dl-btn--ghost" @click="reloadJobs">刷新任务</button>
          <button type="button" class="dl-btn dl-btn--ghost" @click="toggleFailed">{{ jobsFailedOnly ? '查看运行队列' : '查看失败任务' }}</button>
          <button v-if="!jobsFailedOnly" type="button" class="dl-btn dl-btn--primary" :disabled="!clearWaitingEnabled" @click="clearWaiting">清空等待中</button>
        </div>
      </div>
      <PastelErrorState v-if="jobsError" title="后台任务加载失败" description="请检查网络后重试" @retry="reloadJobs" />
      <div v-else-if="jobsLoading" class="dl-empty">任务加载中…</div>
      <div v-else-if="!jobs.length" class="dl-empty">暂无后台任务</div>
      <ul v-else class="dl-job-list">
        <li v-for="job in jobs" :key="String(job.id)" class="dl-job">
          <div>
            <strong>{{ job.name || '任务' }}</strong>
            <small>#{{ job.id }} · {{ job.finishedOn ? '已完成' : (job.failedReason ? '失败' : (job.processedOn ? '处理中' : '等待中')) }}</small>
            <small v-if="job.failedReason" class="dl-error">{{ job.failedReason }}</small>
          </div>
          <div class="dl-item-actions">
            <button v-if="jobsFailedOnly" type="button" class="dl-btn dl-btn--primary" @click="retryJob(job.id)">重试</button>
            <button v-else type="button" class="dl-btn dl-btn--ghost" @click="removeJob(job.id)">删除</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PastelErrorState from '@/components/pastel-error-state.vue'
import jobsApi, { supportsClearingWaitingJobs } from '@/api/jobs'
import { useSessionStore } from '@/store/session'
import { useDownloadsStore, type DownloadTask } from '@/store/downloads'
import { showThemeAlert, showThemeConfirm } from '@/views/components/theme-alert'

const router = useRouter()
const downloads = useDownloadsStore()
const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)

const failedCount = computed(() => downloads.tasks.filter(task => task.status === 'error' || task.status === 'canceled').length)
const doneCount = computed(() => downloads.tasks.filter(task => task.status === 'done').length)
const hasFinished = computed(() => downloads.tasks.some(task => !['queued', 'downloading'].includes(task.status)))

function statusLabel(task: DownloadTask) {
	if (task.status === 'queued') return '等待下载'
	if (task.status === 'downloading') return `下载中 ${task.progress}%`
	if (task.status === 'done') return '已完成'
	if (task.status === 'canceled') return '已取消'
	return '下载失败'
}

function formatBytes(value: number) {
	if (!Number.isFinite(value) || value <= 0) return '0 B'
	if (value < 1024) return `${value} B`
	if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
	return `${(value / 1024 / 1024).toFixed(1)} MB`
}

function goLibrary() {
	void router.push('/media')
}

const jobs = ref<any[]>([])
const jobsLoading = ref(false)
const jobsError = ref(false)
const jobsFailedOnly = ref(false)
const clearWaitingEnabled = ref(false)
let jobsRequestSeq = 0

async function loadJobs() {
	if (!isAdmin.value) return
	const seq = ++jobsRequestSeq
	jobsLoading.value = true
	jobsError.value = false
	try {
		const res: any = jobsFailedOnly.value ? await jobsApi.failed() : await jobsApi.get()
		if (seq !== jobsRequestSeq) return
		clearWaitingEnabled.value = supportsClearingWaitingJobs(res)
		jobs.value = Array.isArray(res?.list) ? res.list : []
	} catch {
		if (seq !== jobsRequestSeq) return
		jobs.value = []
		jobsError.value = true
	} finally {
		if (seq === jobsRequestSeq) jobsLoading.value = false
	}
}
function reloadJobs() { return loadJobs() }
function toggleFailed() {
	jobsFailedOnly.value = !jobsFailedOnly.value
	void loadJobs()
}
async function retryJob(id: number | string) {
	try {
		await jobsApi.retry(id)
		await loadJobs()
	} catch (error: any) {
		showThemeAlert(error?.response?.data?.message || error?.message || '重试失败')
	}
}
async function removeJob(id: number | string) {
	if (!(await showThemeConfirm('确定删除此任务吗？'))) return
	try {
		await jobsApi.delete(Number(id))
		await loadJobs()
	} catch (error: any) {
		showThemeAlert(error?.response?.data?.message || error?.message || '删除失败')
	}
}
async function clearWaiting() {
	if (!clearWaitingEnabled.value) return
	if (!(await showThemeConfirm('确定清空所有等待中的后台任务吗？'))) return
	try {
		await jobsApi.clear()
		await loadJobs()
	} catch (error: any) {
		showThemeAlert(error?.response?.data?.message || error?.message || '清空失败')
	}
}

onMounted(() => {
	if (isAdmin.value) void loadJobs()
})
</script>

<style scoped>
.download-page { max-width: 98rem; margin: 0 auto; padding: 2.4rem 1.6rem 4rem; color: var(--pastel-text, #252840); }
.dl-head, .dl-admin-head { display: flex; justify-content: space-between; gap: 1.6rem; flex-wrap: wrap; align-items: flex-start; margin-bottom: 1.6rem; }
.dl-head h1, .dl-admin-head h2 { margin: 0 0 .4rem; }
.dl-head p, .dl-admin-head p { margin: 0; color: var(--pastel-text-3, #7b819a); font-size: 1.3rem; }
.dl-head-actions { display: flex; gap: .8rem; flex-wrap: wrap; }
.dl-btn { border: 0; border-radius: 1rem; padding: .8rem 1.3rem; font-size: 1.3rem; cursor: pointer; background: #6689f5; color: #fff; }
.dl-btn--ghost { background: rgba(102, 137, 245, .12); color: var(--pastel-text, #252840); }
.dl-btn--primary { background: linear-gradient(135deg, #6689f5, #a78bfa); }
.dl-btn:disabled { opacity: .45; cursor: not-allowed; }
.dl-summary { display: flex; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.6rem; font-size: 1.2rem; color: var(--pastel-text-2, #747a98); }
.dl-summary span { padding: .4rem .9rem; border-radius: 999px; background: rgba(102, 137, 245, .1); }
.dl-empty { padding: 3rem 1.6rem; text-align: center; border: 1px dashed rgba(102, 137, 245, .28); border-radius: 1.4rem; color: var(--pastel-text-2, #747a98); }
.dl-empty p { margin: .6rem 0 0; font-size: 1.2rem; }
.dl-list, .dl-job-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 1rem; }
.dl-item, .dl-job { display: flex; justify-content: space-between; gap: 1.2rem; align-items: center; padding: 1.2rem 1.4rem; border-radius: 1.4rem; border: 1px solid rgba(255, 255, 255, .55); background: var(--glass-card-bg, rgba(255, 255, 255, .72)); }
.dl-item-main { flex: 1; min-width: 0; }
.dl-item-title { display: flex; gap: .8rem; align-items: baseline; flex-wrap: wrap; font-size: 1.4rem; }
.dl-item-title span { color: var(--pastel-text-2, #747a98); font-size: 1.2rem; }
.dl-progress { height: .7rem; border-radius: 999px; background: rgba(102, 137, 245, .14); margin: .8rem 0 .5rem; overflow: hidden; }
.dl-progress span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #6689f5, #a78bfa); transition: width .2s ease; }
.dl-item.is-error .dl-progress span { background: #ef4444; }
.dl-item.is-done .dl-progress span { background: #10b981; }
.dl-item-meta { display: flex; gap: .8rem; flex-wrap: wrap; font-size: 1.2rem; color: var(--pastel-text-3, #7b819a); }
.dl-error { color: #ef4444; }
.dl-item-actions { display: flex; gap: .6rem; flex-shrink: 0; }
.dl-admin { margin-top: 3.2rem; padding-top: 2rem; border-top: 1px solid rgba(102, 137, 245, .16); }
.dl-job strong { display: block; }
.dl-job small { display: block; margin-top: .3rem; color: var(--pastel-text-3, #7b819a); font-size: 1.2rem; }
@media (max-width: 48rem) {
  .dl-item, .dl-job { flex-direction: column; align-items: stretch; }
  .dl-item-actions { justify-content: flex-end; }
}
</style>
