<template>
  <div class="ta-media-list pa-media-page">
    <div class="ta-page-head">
      <div class="pa-page-title">
        <h1>媒体库</h1>
        <p>按分类管理你的漫画收藏，共 {{ list.length }} 个媒体库</p>
      </div>
      <div class="pa-page-actions">
        <div class="pa-media-search">
          <PastelIcon name="search" :size="15" />
          <input v-model="keyword" type="search" placeholder="搜索媒体库名称或路径" aria-label="搜索媒体库" />
          <button v-if="keyword" type="button" :aria-label="'清空搜索'" @click="keyword = ''"><PastelIcon name="x" :size="12" /></button>
        </div>
        <select v-model="sortBy" class="pa-media-sort" aria-label="媒体库排序">
          <option value="default">默认排序</option>
          <option value="name">名称 A-Z</option>
          <option value="count">漫画数量</option>
          <option value="updateTime">最近更新</option>
        </select>
        <div class="pa-view-toggle" role="group" aria-label="视图切换">
          <button type="button" :class="{ active: viewMode === 'grid' }" aria-label="卡片视图" title="卡片视图" @click="setViewMode('grid')">
            <PastelIcon name="grid" :size="16" />
          </button>
          <button type="button" :class="{ active: viewMode === 'list' }" aria-label="列表视图" title="列表视图" @click="setViewMode('list')">
            <PastelIcon name="list" :size="16" />
          </button>
        </div>
        <button v-if="isAdmin" type="button" class="ta-btn-primary pa-create-btn" @click="showAdd = true">
          <PastelIcon name="plus" :size="15" />新建媒体库
        </button>
      </div>
    </div>

    <BatchToolbar :batch="batch" kind="media" :rows="filteredList" :refresh="loadData" />

    <div v-if="loading" class="pa-media-loading">
      <PastelSkeleton variant="card" :count="6" />
    </div>
    <PastelErrorState v-else-if="loadError" title="媒体库加载失败" description="无法获取媒体库列表，请稍后重试" @retry="loadData" />
    <PastelEmpty
      v-else-if="!filteredList.length"
      :title="keyword ? '没有找到匹配的媒体库' : '暂无媒体库'"
      :description="keyword ? '试试其他关键词' : (isAdmin ? '点击右上角新建媒体库开始使用' : '请联系管理员添加媒体库')"
    >
      <button v-if="isAdmin && !keyword" type="button" class="pa-btn" @click="showAdd = true"><PastelIcon name="plus" :size="15" />新建媒体库</button>
    </PastelEmpty>

    <div v-else class="ta-grid pa-media-grid" :class="{ 'is-list': viewMode === 'list' }">
      <article
        v-for="m in filteredList"
        v-batch-item="batch.item('media', m)"
        :key="m.mediaId"
        class="ta-media-card pa-media-card"
        @click="goMedia(m)"
        @contextmenu="openThemeContextMenu($event, 'media', m)"
      >
        <div class="ta-media-cover pa-media-cover">
          <img v-if="getMediaCover(m)" :src="getMediaCover(m)" alt="" loading="lazy" decoding="async" />
          <div v-else class="ta-media-placeholder pa-media-placeholder">
            <PastelIcon name="folder" :size="30" />
          </div>
          <div class="pa-media-hover-actions">
            <button type="button" class="pa-cover-action" title="编辑媒体库" aria-label="编辑媒体库" @click.stop="openEdit(m)">
              <PastelIcon name="edit" :size="15" />
            </button>
            <button type="button" class="pa-cover-action is-danger" title="删除媒体库" aria-label="删除媒体库" @click.stop="askDelete(m)">
              <PastelIcon name="trash" :size="15" />
            </button>
          </div>
          <button type="button" class="pa-media-menu-btn" aria-label="更多操作" @click.stop="openSheet(m)">
            <PastelIcon name="more-horizontal" :size="18" />
          </button>
        </div>
        <div class="ta-media-body pa-media-body">
          <div class="pa-media-title-row">
            <div class="ta-media-name">{{ m.mediaName || '未命名媒体库' }}</div>
            <span v-if="browseTypeLabel(m)" class="pa-media-type">{{ browseTypeLabel(m) }}</span>
          </div>
          <storage-availability-notice :availability="m.availability" compact />
          <div class="ta-media-meta pa-media-meta">
            <span><PastelIcon name="book-open" :size="12" />{{ m.mangaCount || 0 }} 部漫画</span>
            <span v-if="formatUpdateTime(m)"><PastelIcon name="clock" :size="12" />{{ formatUpdateTime(m) }}</span>
          </div>
          <div class="ta-media-path">{{ m.mediaPath || '未配置路径' }}</div>
        </div>
      </article>
    </div>

    <!-- 新建媒体库弹窗 -->
    <div v-if="showAdd && isAdmin" class="ta-modal pa-modal" @click.self="closeAdd">
      <div class="ta-modal-card pa-modal-card">
        <div class="pa-modal-head">
          <div>
            <div class="ta-modal-title">新建媒体库</div>
            <p class="pa-modal-sub">设置媒体库名称和本地存储路径</p>
          </div>
          <button type="button" class="pa-icon-btn pastel-back-close" aria-label="关闭" @click="closeAdd"><PastelIcon name="x" :size="18" /></button>
        </div>
        <div class="ta-form">
          <label class="ta-label" for="pa-media-name">名称</label>
          <input id="pa-media-name" v-model="form.mediaName" class="ta-input" placeholder="例如：少年漫画" />
          <label class="ta-label" for="pa-media-path">路径</label>
          <input id="pa-media-path" v-model="form.mediaPath" class="ta-input" placeholder="例如：D:\Manga" />
        </div>
        <div class="ta-modal-actions">
          <button type="button" class="ta-btn-ghost" @click="closeAdd">取消</button>
          <button type="button" class="ta-btn-primary" :disabled="submitting" @click="submitAdd">{{ submitting ? '创建中…' : '创建' }}</button>
        </div>
        <div v-if="error" class="ta-error">{{ error }}</div>
      </div>
    </div>

    <!-- 移动端底部操作抽屉 -->
    <Teleport to="body">
      <div v-if="sheetMedia" class="pa-media-sheet-backdrop pastel-backable" @click.self="closeSheet">
        <section class="pa-media-sheet" role="dialog" aria-modal="true" :aria-label="`${sheetMedia.mediaName || '媒体库'}操作`">
          <div class="pa-sheet-handle" />
          <div class="pa-sheet-title">{{ sheetMedia.mediaName || '未命名媒体库' }}</div>
          <button type="button" class="pa-sheet-action" @click="sheetEdit">
            <PastelIcon name="edit" :size="17" /><span>编辑媒体库</span>
          </button>
          <button type="button" class="pa-sheet-action is-danger" @click="sheetDelete">
            <PastelIcon name="trash" :size="17" /><span>删除媒体库</span>
          </button>
          <button type="button" class="pa-sheet-cancel pastel-back-close" @click="closeSheet">取消</button>
        </section>
      </div>
    </Teleport>

    <MediaEditDialog
      v-model:editMediaDialog="editVisible"
      edit-model="modify"
      :media-info="editingMedia || {}"
      @reload="loadData"
    />
  </div>
</template>

<script lang="ts" setup>
import PastelIcon from '@/components/pastel-icon.vue'
import PastelSkeleton from '@/components/pastel-skeleton.vue'
import PastelEmpty from '@/components/pastel-empty.vue'
import PastelErrorState from '@/components/pastel-error-state.vue'
import BatchToolbar from '@/views/components/batch-toolbar.vue'
import MediaEditDialog from '@/views/components/media-edit-dialog.vue'
import { useBatchSelection } from '@/views/composables/use-batch-selection'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import mediaApi from '@/api/media'
import mediaStatsApi from '@/api/media-stats'
import StorageAvailabilityNotice from '@/components/storage-availability-notice.vue'
import imageApi from '@/api/image'
import { openThemeActionSheet, openThemeContextMenu } from '@/views/context-menu'
import { useSessionStore } from '@/store/session'
import { showThemeConfirm } from '@/views/components/theme-alert'
import { useThemeToast } from '@/views/composables/use-theme-toast'

const router = useRouter()
const route = useRoute()
const toast = useThemeToast()
const list = ref<any[]>([])
const loading = ref(true)
const loadError = ref(false)
const showAdd = ref(false)
const submitting = ref(false)
const error = ref('')
const form = ref({ mediaName: '', mediaPath: '' })
const keyword = ref('')
const sortBy = ref<'default' | 'name' | 'count' | 'updateTime'>('default')
const viewMode = ref<'grid' | 'list'>('grid')
const sheetMedia = ref<any | null>(null)
const editVisible = ref(false)
const editingMedia = ref<any | null>(null)

const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const mediaCoverCache = ref<{ [key: string]: string }>({})

try {
  const savedView = window.localStorage.getItem('smanga.media-list-view')
  if (savedView === 'list' || savedView === 'grid') viewMode.value = savedView
} catch { /* ignore */ }

function setViewMode(mode: 'grid' | 'list') {
  viewMode.value = mode
  try { window.localStorage.setItem('smanga.media-list-view', mode) } catch { /* ignore */ }
}

const browseTypeMap: Record<string, string> = {
  flow: '条漫', single: '单页', double: '双页', half: '半页',
}
function browseTypeLabel(m: any) {
  return browseTypeMap[String(m?.browseType || '')] || ''
}

const filteredList = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const filtered = q
    ? list.value.filter((m: any) =>
      String(m?.mediaName || '').toLowerCase().includes(q) ||
      String(m?.mediaPath || '').toLowerCase().includes(q))
    : [...list.value]
  const sorted = [...filtered]
  if (sortBy.value === 'name') sorted.sort((a, b) => String(a.mediaName || '').localeCompare(String(b.mediaName || '')))
  else if (sortBy.value === 'count') sorted.sort((a, b) => Number(b.mangaCount || 0) - Number(a.mangaCount || 0))
  else if (sortBy.value === 'updateTime') {
    sorted.sort((a, b) => {
      const ta = new Date(a.updateTime || a.createTime || 0).getTime() || 0
      const tb = new Date(b.updateTime || b.createTime || 0).getTime() || 0
      return tb - ta
    })
  }
  return sorted
})

function formatUpdateTime(m: any) {
  const value = m?.updateTime || m?.createTime
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `更新于 ${date.toLocaleDateString()}`
}

async function loadData() {
  loading.value = true
  loadError.value = false
  try {
    const res = await mediaApi.get(1, 999)
    const items = pickMediaList(res).map((item: any) => ({ ...item }))
    let counts: any[] = []
    try {
      mediaStatsApi.clearCache()
      counts = await mediaStatsApi.getMediaWithCounts()
    } catch { counts = [] }
    const countMap = new Map<number, number>()
    for (const item of counts || []) countMap.set(Number(item.mediaId), Number(item.mangaCount || 0))
    list.value = items.map((item: any) => ({
      ...item,
      mangaCount: item.mangaCount !== undefined && item.mangaCount !== null
        ? item.mangaCount
        : (countMap.get(Number(item.mediaId)) || 0),
      availability: item.availability ?? (counts || []).find((c: any) => Number(c.mediaId) === Number(item.mediaId))?.availability,
    }))
    list.value.forEach((item: any) => {
      if (item.mediaCover) void loadMediaCover(item)
    })
  } catch {
    loadError.value = true
    list.value = []
  } finally {
    loading.value = false
  }
}

async function loadMediaCover(item: any) {
  if (!item?.mediaCover) return
  try {
    const blobUrl = await imageApi.get({ file: item.mediaCover })
    if (blobUrl) mediaCoverCache.value[item.mediaId] = blobUrl
  } catch (e) {
    console.warn('Failed to load media cover:', item.mediaName, e)
  }
}
function getMediaCover(media: any) {
  return mediaCoverCache.value[media.mediaId] || ''
}

onMounted(loadData)

watch(
  () => route.query.add,
  (v) => {
    if (v === '1' && isAdmin.value) showAdd.value = true
  },
  { immediate: true },
)

function pickMediaList(payload: any): any[] {
  if (!payload) return []
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload.list)) return payload.list
  if (Array.isArray(payload.data)) return payload.data
  if (Array.isArray(payload.data?.list)) return payload.data.list
  return []
}

function goMedia(m: any) {
  router.push(`/media/${m.mediaId}`)
}

function openSheet(m: any) {
  sheetMedia.value = m
}
function closeSheet() {
  sheetMedia.value = null
}
function openEdit(m: any) {
  sheetMedia.value = null
  editingMedia.value = m
  editVisible.value = true
}
function sheetEdit() {
  if (sheetMedia.value) openEdit(sheetMedia.value)
}
async function askDelete(m: any) {
  sheetMedia.value = null
  try {
    const confirmed = await showThemeConfirm(`确定要删除媒体库「${m.mediaName || m.mediaId}」吗？此操作不可恢复。`)
    if (!confirmed) return
    await mediaApi.delete_media(m.mediaId)
    toast.success('媒体库已删除')
    mediaStatsApi.clearCache()
    await loadData()
  } catch {
    toast.error('删除失败，请稍后重试')
  }
}
function sheetDelete() {
  if (sheetMedia.value) void askDelete(sheetMedia.value)
}

function closeAdd() {
  showAdd.value = false
  error.value = ''
  form.value = { mediaName: '', mediaPath: '' }
  if (route.query.add === '1') {
    const q = { ...route.query }
    delete (q as any).add
    router.replace({ path: route.path, query: q })
  }
}

async function submitAdd() {
  if (!form.value.mediaName.trim() || !form.value.mediaPath.trim()) {
    error.value = '请填写名称和路径'
    return
  }
  submitting.value = true
  error.value = ''
  try {
    const res = await mediaApi.add_media({
      mediaName: form.value.mediaName.trim(),
      mediaPath: form.value.mediaPath.trim(),
    })
    if (res) {
      closeAdd()
      toast.success('媒体库创建成功')
      mediaStatsApi.clearCache()
      await loadData()
      return
    }
    error.value = '创建失败'
  } catch {
    error.value = '创建失败'
  } finally {
    submitting.value = false
  }
}

const batch = useBatchSelection()
void openThemeActionSheet
</script>

<style scoped>
.pa-media-page { display: flex; flex-direction: column; gap: 18px; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
.ta-page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}
.pa-page-title { min-width: 0; max-width: 100%; }
.pa-page-title h1 { margin: 0; font-size: 22px; font-weight: 800; color: var(--pastel-text, #252840); letter-spacing: -0.01em; }
.pa-page-title p { margin: 4px 0 0; font-size: 12.5px; color: var(--pastel-text-3, #A0A4B8); }
.pa-page-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  padding: 6px;
  border-radius: 18px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.42));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.66)), 0 8px 22px rgba(88, 96, 156, 0.10);
  backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
  -webkit-backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
}
.pa-media-search {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  width: min(240px, 62vw);
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 0 10px 0 12px;
  border: 1px solid var(--pastel-border, #E5E4F3);
  border-radius: 999px;
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.46));
  color: var(--pastel-text-3, #A0A4B8);
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.62));
  transition: border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.pa-media-search:focus-within {
  border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 55%, var(--glass-border-color, rgba(255, 255, 255, 0.62)));
  background: var(--glass-bg, rgba(255, 255, 255, 0.64));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.7)), 0 0 0 3px color-mix(in srgb, var(--pastel-primary, #6689F5) 13%, transparent);
}
.pa-media-search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font-size: 13px; color: var(--pastel-text, #252840); }
.pa-media-search button { display: inline-flex; border: 0; background: transparent; color: inherit; cursor: pointer; padding: 2px; }
.pa-media-sort {
  height: 38px;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 0 10px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  border-radius: 12px;
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.46));
  color: var(--pastel-text-2, #747A98);
  font-size: 12.5px;
  font-weight: 600;
  outline: none;
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.62));
}
.pa-media-sort:focus { border-color: var(--pastel-primary, #6689F5); }
.pa-view-toggle {
  display: inline-flex;
  flex-shrink: 0;
  max-width: 100%;
  box-sizing: border-box;
  padding: 3px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  border-radius: 12px;
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.46));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.62));
  gap: 2px;
}
.pa-view-toggle button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--pastel-text-3, #A0A4B8);
  cursor: pointer;
}
.pa-view-toggle button.active {
  background: linear-gradient(135deg, rgba(102, 137, 245, 0.88), rgba(167, 139, 250, 0.84));
  color: #fff;
  box-shadow: 0 3px 10px rgba(102, 137, 245, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.42);
}

.ta-btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 38px;
  padding: 0 15px;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, var(--pastel-primary, #6689F5), color-mix(in srgb, var(--pastel-primary, #6689F5) 72%, var(--pastel-secondary, #A78BFA)));
  border: none;
  border-radius: 12px;
  cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--pastel-primary, #6689F5) 24%, transparent);
}
.ta-btn-primary:disabled { opacity: 0.6; cursor: default; }
.ta-btn-ghost {
  height: 40px;
  padding: 0 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--pastel-text-2, #747A98);
  background: var(--pastel-card, #fff);
  border: 1px solid var(--pastel-border, #E5E4F3);
  border-radius: 12px;
  cursor: pointer;
}

.pa-media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 18px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.pa-media-grid > * { min-width: 0; }
.ta-media-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  background: var(--glass-bg, rgba(255, 255, 255, 0.56));
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  border-radius: 18px;
  overflow: hidden;
  cursor: pointer;
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.66)), var(--glass-shadow, 0 10px 26px rgba(88, 96, 156, 0.12));
  backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
  -webkit-backdrop-filter: var(--glass-blur-soft, blur(14px) saturate(150%));
  transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease, background 200ms ease;
}
.ta-media-card:hover {
  border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 40%, var(--glass-border-color, rgba(255, 255, 255, 0.62)));
  background: var(--glass-bg-strong, rgba(255, 255, 255, 0.72));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.72)), var(--glass-shadow-hover, 0 18px 42px rgba(88, 96, 156, 0.20));
  transform: translateY(-3px);
}
.pa-media-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--pastel-bg-soft, #F0EFF8);
}
.pa-media-cover img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  transition: transform 260ms ease;
}
.ta-media-card:hover .pa-media-cover img { transform: scale(1.045); }
.ta-media-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--pastel-primary, #6689F5);
  background: linear-gradient(135deg, var(--pastel-primary-soft, #E9EEFF), var(--pastel-secondary-soft, #F0EAFF));
}
.pa-media-hover-actions {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  display: flex;
  gap: 6px;
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 180ms ease, transform 180ms ease;
}
.ta-media-card:hover .pa-media-hover-actions { opacity: 1; transform: translateY(0); }
.pa-cover-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.86);
  color: #525879;
  backdrop-filter: blur(8px);
  cursor: pointer;
}
.pa-cover-action:hover { background: #fff; color: #6689F5; }
.pa-cover-action.is-danger:hover { color: #E56B8C; }
.pa-media-menu-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
  display: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.55);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.82);
  color: #525879;
  backdrop-filter: blur(8px);
  cursor: pointer;
}

.ta-media-body { padding: 13px 15px 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; box-sizing: border-box; }
.pa-media-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; min-width: 0; }
.ta-media-name {
  font-size: 15px;
  font-weight: 800;
  color: var(--pastel-text, #252840);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.pa-media-type {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--pastel-primary, #6689F5);
  background: var(--pastel-primary-soft, #E9EEFF);
}
.pa-media-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--pastel-text-2, #747A98);
}
.pa-media-meta span { display: inline-flex; align-items: center; gap: 4px; }
.ta-media-path {
  font-size: 11px;
  color: var(--pastel-text-3, #A0A4B8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 列表视图 */
.pa-media-grid.is-list { grid-template-columns: 1fr; gap: 10px; }
.pa-media-grid.is-list .ta-media-card { flex-direction: row; align-items: stretch; }
.pa-media-grid.is-list .pa-media-cover { width: 190px; flex-shrink: 0; aspect-ratio: 16 / 9; }
.pa-media-grid.is-list .ta-media-body { flex: 1; justify-content: center; }

/* 新建弹窗 */
.ta-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(37, 40, 64, 0.32);
}
.ta-modal-card {
  width: min(500px, 100%);
  box-sizing: border-box;
  background: var(--pastel-card, #fff);
  border: 1px solid var(--pastel-border, #E5E4F3);
  border-radius: 18px;
  box-shadow: var(--pastel-shadow-lg);
}
.ta-modal-title { font-size: 17px; font-weight: 800; color: var(--pastel-text, #252840); }
.pa-modal { backdrop-filter: blur(6px); }
.pa-modal-card { padding: 20px; border-radius: 18px; }
.pa-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.pa-modal-sub { margin: 4px 0 0; font-size: 12px; color: var(--pastel-text-3, #A0A4B8); }
.pa-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 0; border-radius: 10px; background: var(--pastel-bg-soft, #F0EFF8); color: var(--pastel-text-2, #747A98); cursor: pointer; }
.ta-form { display: grid; gap: 8px; }
.ta-label { font-size: 12px; font-weight: 700; color: var(--pastel-text-2, #747A98); margin-top: 4px; }
.ta-input { height: 42px; padding: 0 12px; border: 1px solid var(--pastel-border, #E5E4F3); border-radius: 12px; outline: none; font-size: 13.5px; background: var(--pastel-input, #F7F6FC); color: var(--pastel-text, #252840); }
.ta-input:focus { border-color: var(--pastel-primary, #6689F5); background: var(--pastel-card, #fff); }
.ta-modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
.ta-error { margin-top: 10px; font-size: 12px; color: var(--pastel-danger, #E56B8C); }

/* 底部操作抽屉 */
.pa-media-sheet-backdrop { position: fixed; inset: 0; z-index: 3050; display: flex; align-items: flex-end; background: rgba(37, 40, 64, 0.42); backdrop-filter: blur(4px); }
.pa-media-sheet {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  border-radius: 20px 20px 0 0;
  background: var(--pastel-card, #fff);
  box-shadow: var(--pastel-shadow-lg);
}
.pa-sheet-handle { width: 36px; height: 4px; margin: 0 auto 12px; border-radius: 999px; background: var(--pastel-border-strong, #D8D7EB); }
.pa-sheet-title { padding: 0 4px 10px; font-size: 14px; font-weight: 800; color: var(--pastel-text, #252840); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pa-sheet-action {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 0 12px;
  border: 0; border-radius: 12px; background: transparent; color: var(--pastel-text, #252840);
  font-size: 14px; font-weight: 600; text-align: left; cursor: pointer;
}
.pa-sheet-action:active { background: var(--pastel-bg-soft, #F0EFF8); }
.pa-sheet-action.is-danger { color: var(--pastel-danger, #E56B8C); }
.pa-sheet-cancel { width: 100%; min-height: 46px; margin-top: 8px; border: 0; border-radius: 12px; background: var(--pastel-bg-soft, #F0EFF8); color: var(--pastel-text-2, #747A98); font-size: 14px; font-weight: 700; cursor: pointer; }

@media (max-width: 767px) {
  .pa-media-page { gap: 12px; width: 100%; max-width: 100%; overflow-x: clip; }
  .pa-page-title h1 { font-size: 19px; }
  .pa-page-title p { display: none; }
  .pa-page-actions { width: 100%; max-width: 100%; gap: 7px; }
  .pa-page-actions > * { min-width: 0; max-width: 100%; }
  .pa-media-search { flex: 1 1 120px; width: auto; min-width: 0; height: 36px; }
  .pa-media-sort { flex: 0 1 auto; height: 36px; max-width: 108px; min-width: 0; }
  .pa-create-btn { display: none; }
  .pa-media-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; width: 100%; }
  .pa-media-grid.is-list { grid-template-columns: 1fr; gap: 8px; }
  .pa-media-grid.is-list .pa-media-cover { width: 118px; max-width: 45%; }
  .pa-media-cover { border-radius: 0; }
  .ta-media-card { border-radius: 14px; }
  .ta-media-body { padding: 10px 10px 11px; gap: 5px; }
  .ta-media-name { font-size: 13px; overflow-wrap: anywhere; }
  .pa-media-title-row { min-width: 0; }
  .pa-media-type { flex-shrink: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .pa-media-meta { gap: 6px; font-size: 10.5px; min-width: 0; }
  .pa-media-meta span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .pa-media-meta span:last-child { display: none; }
  .ta-media-path { display: none; }
  .pa-media-hover-actions { display: none; }
  .pa-media-menu-btn { display: inline-flex; }
  .ta-modal { align-items: flex-end; }
  .ta-modal-card { width: 100%; border-radius: 20px 20px 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px)); }
  .pa-media-loading :deep(.pastel-skeleton-wrap) { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
}

@media (min-width: 900px) and (max-width: 1279px) {
  .pa-media-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .pa-media-grid.is-list { grid-template-columns: 1fr; }
}
@media (max-width: 1180px), (hover: none), (pointer: coarse) {
  .ta-media-card { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(255, 255, 255, 0.94); }
}
@media (max-width: 375px) {
  .pa-media-page { gap: 10px; }
  .pa-page-actions { gap: 6px; }
  .pa-media-search { padding-inline: 9px; gap: 5px; }
  .pa-media-sort { max-width: 96px; padding-inline: 7px; font-size: 12px; }
  .pa-view-toggle { padding: 2px; }
  .pa-view-toggle button { width: 28px; }
  .pa-media-grid { gap: 8px; }
  .ta-media-body { padding: 8px 8px 9px; }
  .ta-media-name { font-size: 12.5px; }
}
</style>
