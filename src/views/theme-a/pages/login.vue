<template>
  <div class="ta-login" :class="{ 'sa-dark': isDark }">
    <!-- 全屏流动极光环境光 + 柔和景深光斑 -->
    <div class="ta-login-bg" aria-hidden="true">
      <div class="ta-aurora">
        <span class="ta-aurora-blob ta-aurora-blob--1"></span>
        <span class="ta-aurora-blob ta-aurora-blob--2"></span>
        <span class="ta-aurora-blob ta-aurora-blob--3"></span>
        <span class="ta-aurora-blob ta-aurora-blob--4"></span>
      </div>
      <span class="ta-bokeh ta-bokeh--1"></span>
      <span class="ta-bokeh ta-bokeh--2"></span>
      <span class="ta-bokeh ta-bokeh--3"></span>
      <span class="ta-bokeh ta-bokeh--4"></span>
      <span class="ta-bokeh ta-bokeh--5"></span>
      <span class="ta-bg-grid"></span>
    </div>

    <button
      type="button"
      class="ta-login-theme"
      :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
      :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
      @click="toggleLoginTheme"
    >
      <PastelIcon :name="isDark ? 'sun' : 'moon'" :size="16" />
      <span>{{ isDark ? '浅色' : '深色' }}</span>
    </button>

    <div class="ta-login-shell">
      <section class="ta-login-showcase" aria-hidden="true">
        <div class="ta-showcase-frame">
          <PastelHeroArt variant="sakura" />
        </div>
        <div class="ta-showcase-copy">
          <span class="ta-showcase-eyebrow"><PastelIcon name="sparkles" :size="13" /> Pastel Comic</span>
          <h1>漫画，让生活更有趣</h1>
          <p>发现喜欢的故事，收藏每一份精彩。<br />跨端同步你的阅读进度。</p>
        </div>
      </section>

      <div class="ta-login-card">
        <div class="ta-login-logo">
          <img src="@/assets/brand-logo.png" alt="宇宙漫画" class="ta-logo-img" />
          <div class="ta-login-brand">
            <div class="ta-logo-text">宇宙漫画</div>
            <span class="ta-logo-sub">Pastel Comic</span>
          </div>
        </div>
        <h2>欢迎回来</h2>
        <p class="ta-login-sub">登录你的账号，继续阅读旅程</p>
        <form @submit.prevent="doLogin">
          <div class="ta-form-group">
            <label for="ta-login-username">用户名</label>
            <div class="ta-input-wrap">
              <span class="ta-input-icon" aria-hidden="true"><PastelIcon name="user" :size="16" /></span>
              <input
                id="ta-login-username"
                v-model="username"
                type="text"
                placeholder="请输入用户名"
                autocomplete="username"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                enterkeyhint="next"
              />
            </div>
          </div>
          <div class="ta-form-group">
            <label for="ta-login-password">密码</label>
            <div class="ta-input-wrap">
              <span class="ta-input-icon" aria-hidden="true"><PastelIcon name="shield" :size="16" /></span>
              <input
                id="ta-login-password"
                v-model="password"
                type="password"
                placeholder="请输入密码"
                autocomplete="current-password"
                enterkeyhint="go"
              />
            </div>
          </div>
          <button class="ta-btn-login" type="submit" :disabled="loading">
            <span v-if="loading" class="ta-btn-spinner"></span>
            <span>{{ loading ? '登录中…' : '登录' }}</span>
          </button>
        </form>
        <p v-if="error" class="ta-error" role="alert">{{ error }}</p>
        <div class="ta-login-divider"><span>客户端</span></div>
        <p class="ta-apk-box">
          <a href="https://github.com/wsdbb72/pastel-comic-client/" target="_blank" rel="noopener noreferrer" @click.prevent="openDownloadPage">
            <PastelIcon name="download" :size="15" />下载应用
          </a>
        </p>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import loginApi from '@/api/login'
import { useSessionStore } from '@/store/session'
import PastelIcon from '@/components/pastel-icon.vue'
import PastelHeroArt from '../components/pastel-hero-art.vue'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { openExternalUrl } from '@/utils/native-bridge'
import '@/style/pastel-tokens.css'

const DOWNLOAD_URL = 'https://github.com/wsdbb72/pastel-comic-client/'
const router = useRouter()
const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const session = useSessionStore()
const { isDarkMode, applyColorTheme } = useColorTheme()

// 未手动保存主题时跟随系统 prefers-color-scheme
const explicitTheme = ref(false)
const systemDark = ref(false)
let mediaQuery: MediaQueryList | null = null

const isDark = computed(() => isDarkMode.value || (!explicitTheme.value && systemDark.value))

function syncExplicitTheme() {
  try {
    explicitTheme.value = Boolean(window.localStorage.getItem('theme'))
  } catch {
    explicitTheme.value = false
  }
}
function onSystemThemeChange(event: MediaQueryListEvent) {
  systemDark.value = event.matches
}
function toggleLoginTheme() {
  explicitTheme.value = true
  applyColorTheme(isDark.value ? 'light' : 'dark')
}

function openDownloadPage() {
  openExternalUrl(DOWNLOAD_URL)
}

async function doLogin() {
  if (loading.value) return
  const userName = username.value.trim()
  if (!userName || !password.value) {
    error.value = '请输入用户名和密码'
    return
  }
  error.value = ''
  loading.value = true
  try {
    const res = await loginApi.login({ userName, passWord: password.value })
    if (res?.token && res?.serverKey) {
      session.start(res)
      await router.push('/')
    } else {
      error.value = res && res.token === undefined ? '用户名或密码错误' : '登录失败，请重试'
    }
  } catch (e: any) {
    const status = Number(e?.response?.status || 0)
    const message = e?.response?.data?.message
    if (status === 401) error.value = typeof message === 'string' && message ? message : '用户名或密码错误'
    else error.value = '登录失败，请检查网络后重试'
  } finally {
    loading.value = false
  }
}

// Android APK 注入凭据自动登录
// APK 通过 window.javaObj 挂载 { hasCredentials, username, password, ... }
onMounted(() => {
  syncExplicitTheme()
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = mediaQuery.matches
    mediaQuery.addEventListener?.('change', onSystemThemeChange)
  }
  try {
    const jo = (window as any).javaObj
    if (jo && typeof jo === 'object' && jo.hasCredentials && jo.username && jo.password) {
      username.value = String(jo.username)
      password.value = String(jo.password)
      setTimeout(() => { doLogin() }, 0)
    }
  } catch (e) {
    // 忽略注入对象读取异常，回落到手动登录
  }
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener?.('change', onSystemThemeChange)
})
</script>

<style scoped>
.ta-login {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(20px, env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px)) max(20px, env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px));
  box-sizing: border-box;
  overflow: hidden;
  background: linear-gradient(155deg, #F7F5FF 0%, #F1F6FF 48%, #FFF2FA 100%);
  font-family: var(--pastel-font);
  color: var(--pastel-text, #252840);
}
.ta-login.sa-dark {
  background: linear-gradient(155deg, #131428 0%, #1A1B35 50%, #211A38 100%);
  color: #F0F0FA;
}

/* ---- 背景：流动极光 + 景深光斑 ---- */
.ta-login-bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.ta-aurora { position: absolute; inset: -8%; }
.ta-aurora-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(92px);
  opacity: 0.62;
  will-change: transform;
  transform: translate3d(0, 0, 0);
  animation: ta-aurora-drift 24s ease-in-out infinite alternate;
}
.ta-aurora-blob--1 {
  width: 46vmax; height: 46vmax; top: -18vmax; left: -12vmax;
  background: radial-gradient(circle at 42% 42%, rgba(102, 137, 245, 0.55), transparent 68%);
}
.ta-aurora-blob--2 {
  width: 42vmax; height: 42vmax; right: -16vmax; bottom: -16vmax;
  background: radial-gradient(circle at 48% 48%, rgba(167, 139, 250, 0.50), transparent 68%);
  animation-duration: 30s; animation-delay: -8s;
}
.ta-aurora-blob--3 {
  width: 34vmax; height: 34vmax; top: 10%; right: 24%;
  background: radial-gradient(circle at 50% 50%, rgba(242, 139, 184, 0.42), transparent 68%);
  animation-duration: 34s; animation-delay: -14s;
}
.ta-aurora-blob--4 {
  width: 36vmax; height: 36vmax; left: 16%; bottom: -18%;
  background: radial-gradient(circle at 50% 50%, rgba(125, 211, 252, 0.42), transparent 68%);
  animation-duration: 28s; animation-delay: -19s;
}
@keyframes ta-aurora-drift {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(5vmax, 3vmax, 0) scale(1.08); }
  100% { transform: translate3d(-4vmax, 5vmax, 0) scale(0.96); }
}
.ta-login.sa-dark .ta-aurora-blob { opacity: 0.42; filter: blur(104px); }
.ta-login.sa-dark .ta-aurora-blob--1 { background: radial-gradient(circle at 42% 42%, rgba(102, 137, 245, 0.62), transparent 68%); }
.ta-login.sa-dark .ta-aurora-blob--2 { background: radial-gradient(circle at 48% 48%, rgba(167, 139, 250, 0.58), transparent 68%); }
.ta-login.sa-dark .ta-aurora-blob--3 { background: radial-gradient(circle at 50% 50%, rgba(242, 139, 184, 0.40), transparent 68%); }
.ta-login.sa-dark .ta-aurora-blob--4 { background: radial-gradient(circle at 50% 50%, rgba(125, 211, 252, 0.42), transparent 68%); }

.ta-bokeh {
  position: absolute;
  border-radius: 50%;
  filter: blur(2px);
  opacity: 0.5;
  background: radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.92), rgba(255, 255, 255, 0.12) 62%, transparent 72%);
  box-shadow: 0 0 28px rgba(255, 255, 255, 0.45);
  animation: ta-bokeh-float 9s ease-in-out infinite alternate;
}
.ta-bokeh--1 { width: 84px; height: 84px; top: 12%; left: 16%; animation-delay: -1s; }
.ta-bokeh--2 { width: 46px; height: 46px; top: 28%; right: 18%; animation-delay: -3s; }
.ta-bokeh--3 { width: 112px; height: 112px; bottom: 10%; left: 28%; opacity: 0.34; animation-delay: -5s; }
.ta-bokeh--4 { width: 60px; height: 60px; bottom: 22%; right: 12%; opacity: 0.42; animation-delay: -2s; }
.ta-bokeh--5 { width: 34px; height: 34px; top: 46%; left: 48%; opacity: 0.38; animation-delay: -6s; }
.ta-login.sa-dark .ta-bokeh { opacity: 0.18; box-shadow: 0 0 28px rgba(140, 160, 255, 0.28); }
@keyframes ta-bokeh-float {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(14px, -18px, 0) scale(1.08); }
}
.ta-bg-grid {
  position: absolute; inset: 0;
  background-image: radial-gradient(color-mix(in srgb, var(--pastel-text-3, #A0A4B8) 22%, transparent) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
  -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
  opacity: 0.55;
}

/* ---- 主题切换玻璃胶囊 ---- */
.ta-login-theme {
  position: absolute;
  top: max(18px, env(safe-area-inset-top, 0px));
  right: max(18px, env(safe-area-inset-right, 0px));
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 13px;
  border: 1px solid rgba(255, 255, 255, 0.62);
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.68), rgba(255, 255, 255, 0.38));
  backdrop-filter: blur(18px) saturate(165%);
  -webkit-backdrop-filter: blur(18px) saturate(165%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 8px 22px rgba(88, 96, 156, 0.14);
  color: #3a4166;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.ta-login-theme:hover {
  transform: translateY(-1px);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.82), rgba(255, 255, 255, 0.52));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 12px 26px rgba(102, 137, 245, 0.20);
}
.ta-login-theme:active { transform: scale(0.96); }
.ta-login.sa-dark .ta-login-theme {
  border-color: rgba(255, 255, 255, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.05));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.28);
  color: #e3e6ff;
}

.ta-login-shell {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(330px, 408px);
  width: min(1060px, 100%);
  gap: 26px;
  align-items: stretch;
}

/* ---- 左侧品牌展示 ---- */
.ta-login-showcase {
  position: relative;
  overflow: hidden;
  min-height: 540px;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.56);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.66), 0 24px 60px rgba(76, 84, 170, 0.22);
  background: linear-gradient(145deg, #DDE5FF, #E9DBFF 55%, #FFE3F0);
}
.ta-showcase-frame { position: absolute; inset: 0; }
.ta-showcase-frame :deep(.pastel-hero-art) { opacity: 0.95; }
.ta-login-showcase::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(120deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0.08) 22%, transparent 42%);
}
.ta-showcase-copy {
  position: absolute;
  z-index: 2;
  left: 32px;
  top: 34px;
  max-width: 66%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ta-showcase-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.76), rgba(255, 255, 255, 0.44));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 4px 12px rgba(102, 137, 245, 0.12);
  backdrop-filter: blur(12px) saturate(150%);
  -webkit-backdrop-filter: blur(12px) saturate(150%);
  color: #5775ea;
  font-size: 11px;
  font-weight: 800;
}
.ta-showcase-copy h1 {
  margin: 0;
  font-size: clamp(25px, 3vw, 38px);
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #1d2242;
}
.ta-showcase-copy p {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: #414869;
}

/* 深色模式左侧插画板：深邃极光紫蓝底 + 高对比文案与层次 */
.ta-login.sa-dark .ta-login-showcase {
  border-color: rgba(255, 255, 255, 0.12);
  background: linear-gradient(155deg, #212542 0%, #2F2954 52%, #1E2845 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 1px 0 0 rgba(255, 255, 255, 0.06),
    0 24px 60px rgba(0, 0, 0, 0.44);
}
.ta-login.sa-dark .ta-showcase-frame { opacity: 0.82; }
.ta-login.sa-dark .ta-showcase-frame :deep(.pastel-hero-art) { opacity: 0.88; }
.ta-login.sa-dark .ta-showcase-frame :deep(.pastel-hero-art svg) {
  filter: brightness(0.56) saturate(1.42) hue-rotate(8deg) contrast(1.06);
}
.ta-login.sa-dark .ta-login-showcase::after {
  background:
    radial-gradient(circle at 78% 16%, rgba(167, 139, 250, 0.34), transparent 46%),
    radial-gradient(circle at 14% 88%, rgba(102, 137, 245, 0.30), transparent 48%),
    linear-gradient(160deg, rgba(33, 37, 66, 0.70) 0%, rgba(47, 41, 84, 0.28) 46%, rgba(30, 40, 69, 0.80) 100%),
    linear-gradient(120deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 22%, transparent 42%);
}
.ta-login.sa-dark .ta-showcase-eyebrow {
  border-color: rgba(255, 255, 255, 0.20);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.17), rgba(255, 255, 255, 0.06));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 4px 12px rgba(0, 0, 0, 0.26);
  color: #dbe3ff;
}
.ta-login.sa-dark .ta-showcase-copy h1 {
  color: #f7f8ff;
  text-shadow: 0 2px 18px rgba(10, 12, 30, 0.62);
}
.ta-login.sa-dark .ta-showcase-copy p {
  color: #d3d9f4;
  text-shadow: 0 1px 8px rgba(10, 12, 30, 0.45);
}

/* ---- 登录卡片：核心 Liquid Glass ---- */
.ta-login-card {
  position: relative;
  z-index: 1;
  width: 100%;
  box-sizing: border-box;
  padding: 34px 32px 28px;
  border-radius: 24px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  background: var(--glass-bg-strong, linear-gradient(135deg, rgba(255, 255, 255, 0.86), rgba(244, 243, 255, 0.62)));
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  box-shadow:
    var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.82), inset 1px 0 0 rgba(255, 255, 255, 0.52), inset 0 -1px 0 rgba(167, 139, 250, 0.12)),
    0 26px 64px rgba(84, 92, 170, 0.22),
    0 8px 20px rgba(102, 137, 245, 0.12);
  display: flex;
  flex-direction: column;
  justify-content: center;
  animation: ta-login-rise 540ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}
.ta-login-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.10) 20%, transparent 38%),
    radial-gradient(circle at 88% 6%, rgba(167, 139, 250, 0.16), transparent 34%);
  opacity: 0.8;
}
.ta-login-card > * { position: relative; z-index: 1; }
@keyframes ta-login-rise {
  from { opacity: 0; transform: translateY(16px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.ta-login-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}
.ta-logo-img {
  width: 46px;
  height: 46px;
  object-fit: contain;
  background: transparent;
  box-shadow: none;
  border: none;
  border-radius: 0;
  display: block;
  flex-shrink: 0;
}
.ta-login-brand { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ta-logo-text {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--pastel-text, #252840);
  line-height: 1.15;
}
.ta-logo-sub {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: color-mix(in srgb, var(--pastel-primary, #6689F5) 78%, var(--pastel-text-3, #A0A4B8));
}

.ta-login-card h2 {
  font-size: 23px;
  font-weight: 800;
  color: var(--pastel-text, #252840);
  margin: 0 0 6px;
  letter-spacing: -0.01em;
}
.ta-login-sub {
  font-size: 12.5px;
  color: var(--pastel-text-3, #A0A4B8);
  margin: 0 0 22px;
}

.ta-form-group { margin-bottom: 14px; }
.ta-form-group label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: var(--pastel-text-2, #747A98);
  margin-bottom: 6px;
}
.ta-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.ta-input-icon {
  position: absolute;
  left: 13px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--pastel-primary, #6689F5);
  opacity: 0.82;
  pointer-events: none;
  transition: opacity 180ms ease, transform 180ms ease;
}
.ta-input-wrap input {
  width: 100%;
  height: 46px;
  padding: 0 14px 0 40px;
  font-size: 14px;
  color: var(--pastel-text, #252840);
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.48));
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  border-radius: 14px;
  outline: none;
  box-sizing: border-box;
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.68)), inset 0 1px 2px rgba(88, 96, 156, 0.05);
  backdrop-filter: blur(14px) saturate(150%);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  transition: border-color 180ms ease, box-shadow 180ms ease, background-color 180ms ease;
}
.ta-input-wrap input::placeholder { color: var(--pastel-text-3, #A0A4B8); }
.ta-input-wrap:focus-within .ta-input-icon { opacity: 1; transform: scale(1.05); }
.ta-input-wrap input:focus {
  border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 62%, rgba(255, 255, 255, 0.5));
  background: var(--glass-bg, rgba(255, 255, 255, 0.72));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 0 0 4px color-mix(in srgb, var(--pastel-primary, #6689F5) 16%, transparent),
    0 0 22px color-mix(in srgb, var(--pastel-secondary, #A78BFA) 22%, transparent);
}

.ta-btn-login {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: #fff;
  background: linear-gradient(135deg, #6689F5 0%, #7d7bf2 54%, #A78BFA 100%);
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 14px;
  cursor: pointer;
  box-shadow: 0 10px 24px rgba(102, 137, 245, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.44);
  transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}
.ta-btn-login::after {
  content: "";
  position: absolute;
  top: -30%;
  bottom: -30%;
  left: -60%;
  width: 40%;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 0%, rgba(255, 255, 255, 0.42) 48%, rgba(255, 255, 255, 0.68) 54%, transparent 100%);
  transform: translateX(0) rotate(8deg);
  transition: transform 720ms cubic-bezier(0.2, 0.7, 0.3, 1);
}
.ta-btn-login:hover {
  transform: translateY(-1px);
  filter: brightness(1.03);
  box-shadow: 0 14px 30px rgba(102, 137, 245, 0.40), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.ta-btn-login:hover::after { transform: translateX(520%) rotate(8deg); }
.ta-btn-login:active { transform: scale(0.98); }
.ta-btn-login:disabled { opacity: 0.62; cursor: not-allowed; transform: none; }
.ta-btn-spinner {
  width: 15px;
  height: 15px;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: ta-spin 0.8s linear infinite;
}
@keyframes ta-spin { to { transform: rotate(360deg); } }

.ta-error {
  margin-top: 12px;
  padding: 10px 13px;
  border-radius: 13px;
  border: 1px solid color-mix(in srgb, var(--pastel-danger, #E56B8C) 32%, rgba(255, 255, 255, 0.4));
  font-size: 12.5px;
  font-weight: 600;
  color: var(--pastel-danger, #E56B8C);
  background: color-mix(in srgb, var(--pastel-danger, #E56B8C) 10%, rgba(255, 255, 255, 0.35));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  text-align: center;
}

.ta-login-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 20px 0 12px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--pastel-text-3, #A0A4B8);
  letter-spacing: 0.08em;
}
.ta-login-divider::before,
.ta-login-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--pastel-border, #E5E4F3), transparent);
}

.ta-apk-box { margin: 0; text-align: center; }
.ta-apk-box a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 38px;
  padding: 0 17px;
  border-radius: 999px;
  border: 1px solid var(--glass-border-color, rgba(255, 255, 255, 0.62));
  background: var(--glass-bg-subtle, rgba(255, 255, 255, 0.46));
  box-shadow: var(--glass-border, inset 0 1px 0 rgba(255, 255, 255, 0.66));
  backdrop-filter: blur(12px) saturate(150%);
  -webkit-backdrop-filter: blur(12px) saturate(150%);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--pastel-text-2, #747A98);
  text-decoration: none;
  transition: color 160ms ease, border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}
.ta-apk-box a:hover {
  color: var(--pastel-primary, #6689F5);
  border-color: color-mix(in srgb, var(--pastel-primary, #6689F5) 45%, var(--glass-border-color, rgba(255, 255, 255, 0.62)));
  transform: translateY(-1px);
  box-shadow: var(--glass-border, none), 0 8px 20px rgba(102, 137, 245, 0.16);
}

@media (max-width: 900px) {
  .ta-login {
    align-items: center;
    justify-content: flex-start;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .ta-login-shell { grid-template-columns: 1fr; width: min(440px, 100%); margin-block: auto; }
  .ta-login-showcase { display: none; }
}
@media (max-width: 480px) {
  .ta-login {
    padding: max(56px, calc(env(safe-area-inset-top, 0px) + 46px)) max(14px, env(safe-area-inset-right, 0px)) max(18px, env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px));
  }
  .ta-login-card { padding: 24px 18px 20px; border-radius: 24px; }
  .ta-login-theme { top: max(12px, env(safe-area-inset-top, 0px)); right: max(12px, env(safe-area-inset-right, 0px)); height: 34px; padding: 0 11px; }
  /* 16px 防止 iOS 聚焦输入框时自动放大页面 */
  .ta-input-wrap input { height: 48px; font-size: 16px; scroll-margin-top: 80px; }
  .ta-btn-login { height: 48px; font-size: 15px; }
  .ta-apk-box a { min-height: 42px; }
}

@media (prefers-reduced-motion: reduce) {
  .ta-aurora-blob,
  .ta-bokeh,
  .ta-login-card,
  .ta-btn-spinner {
    animation: none !important;
  }
  .ta-btn-login::after { transition: none; }
}
</style>
