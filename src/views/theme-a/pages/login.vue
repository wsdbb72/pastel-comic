<!-- 替换 src/assets/login-bg-light.jpg / src/assets/login-bg-dark.jpg 即可更换登录页主视觉插画 -->
<template>
  <div class="ta-login" :class="{ 'sa-dark': isDark }">
    <!-- 全屏单画布背景：独立插画 + 极光光斑 + 轻微樱花花瓣 + 轻柔对比遮罩 -->
    <div class="ta-login-bg" aria-hidden="true">
      <div class="ta-login-bg-image"></div>
      <div class="ta-aurora">
        <span class="ta-aurora-orb ta-aurora-orb--1"></span>
        <span class="ta-aurora-orb ta-aurora-orb--2"></span>
        <span class="ta-aurora-orb ta-aurora-orb--3"></span>
        <span class="ta-aurora-orb ta-aurora-orb--4"></span>
      </div>
      <div class="ta-sakura">
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
        <span class="ta-petal"></span>
      </div>
      <div class="ta-login-scrim"></div>
    </div>

    <!-- 右上主题切换（品牌组居中于左侧展示区） -->
    <header class="ta-login-top">
      <button
        type="button"
        class="ta-login-theme"
        :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
        :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
        @click="toggleLoginTheme"
      >
        <PastelIcon :name="isDark ? 'sun' : 'moon'" :size="18" />
      </button>
    </header>

    <main class="ta-login-stage">
      <!-- 左侧 60%：品牌组居中通透浮于插画上，无外框卡片 -->
      <section class="ta-login-left">
        <div class="ta-login-logo">
          <span class="ta-logo-glass">
            <img src="@/assets/brand-logo.png" alt="宇宙漫画" class="ta-logo-img" />
          </span>
          <div class="ta-login-brand">
            <div class="ta-logo-text">宇宙漫画</div>
            <span class="ta-logo-sub">Pastel Comic</span>
          </div>
        </div>
      </section>

      <!-- 右侧 40%：垂直居中毛玻璃登录卡片 -->
      <section class="ta-login-right">
        <div class="ta-login-card">
          <div class="ta-login-heading">
            <h2><PastelIcon name="sparkles" :size="18" /> 欢迎回来</h2>
            <p class="ta-login-sub">登录后即可畅享海量漫画资源</p>
          </div>

          <form @submit.prevent="doLogin">
            <div class="ta-form-group">
              <label for="ta-login-username" class="ta-label">用户名</label>
              <div class="ta-input-wrap">
                <span class="ta-input-icon" aria-hidden="true"><PastelIcon name="user" :size="17" /></span>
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
              <label for="ta-login-password" class="ta-label">密码</label>
              <div class="ta-input-wrap">
                <span class="ta-input-icon" aria-hidden="true"><PastelIcon name="lock" :size="17" /></span>
                <input
                  id="ta-login-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="ta-input-password"
                  placeholder="请输入密码"
                  autocomplete="current-password"
                  enterkeyhint="go"
                />
                <button
                  type="button"
                  class="ta-eye-toggle"
                  :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                  :title="showPassword ? '隐藏密码' : '显示密码'"
                  :aria-pressed="showPassword"
                  @click="showPassword = !showPassword"
                >
                  <PastelIcon :name="showPassword ? 'eye-off' : 'eye'" :size="18" />
                </button>
              </div>
            </div>

            <label class="ta-remember">
              <input v-model="remember" type="checkbox" />
              <span>记住登录状态</span>
            </label>

            <button class="ta-btn-login" type="submit" :disabled="loading">
              <span v-if="loading" class="ta-btn-spinner"></span>
              <span>{{ loading ? '登录中…' : '登录' }}</span>
              <PastelIcon v-if="!loading" name="chevron-right" :size="18" />
            </button>
          </form>

          <p v-if="error" class="ta-error" role="alert">
            <PastelIcon name="alert-triangle" :size="15" />
            <span>{{ error }}</span>
          </p>

          <div class="ta-login-divider"><span>客户端</span></div>
          <p class="ta-apk-box">
            <a href="https://github.com/wsdbb72/pastel-comic-client/" target="_blank" rel="noopener noreferrer" @click.prevent="openDownloadPage">
              <PastelIcon name="download" :size="15" />下载应用
            </a>
          </p>
        </div>
      </section>
    </main>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import loginApi from '@/api/login'
import { ensureReaderSession } from '@/api/reader'
import { useSessionStore } from '@/store/session'
import PastelIcon from '@/components/pastel-icon.vue'
import { useColorTheme } from '@/views/composables/use-color-theme'
import { openExternalUrl } from '@/utils/native-bridge'
import '@/style/pastel-tokens.css'

const DOWNLOAD_URL = 'https://github.com/wsdbb72/pastel-comic-client/'
const router = useRouter()
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const remember = ref(true)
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
      session.start(res, { remember: remember.value })
      await ensureReaderSession({ force: true }).catch(() => {})
      if (session.isAuthenticated) await router.push('/')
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
  /* 替换 src/assets/login-bg-light.jpg / src/assets/login-bg-dark.jpg 即可更换登录页主视觉插画 */
  --login-bg-image: url('../../../assets/login-bg-light.jpg');
  position: relative;
  width: 100%;
  min-height: 100vh;
  min-height: 100dvh;
  overflow-x: hidden;
  background-color: #f6f5fc;
  font-family: var(--pastel-font);
  color: var(--pastel-text, #252840);
}
.ta-login.sa-dark {
  --login-bg-image: url('../../../assets/login-bg-dark.jpg');
  background-color: #171827;
  color: #f0f0fa;
}

/* ---- 全屏背景层 ---- */
.ta-login-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}
.ta-login-bg-image {
  position: absolute;
  inset: 0;
  background-image: var(--login-bg-image);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

/* 极光光斑：克制通透，不遮挡插画主体 */
.ta-aurora { position: absolute; inset: -8%; }
.ta-aurora-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(96px);
  opacity: 0.34;
  will-change: transform;
  transform: translate3d(0, 0, 0);
  animation: ta-aurora-drift 26s ease-in-out infinite alternate;
}
.ta-aurora-orb--1 {
  width: 44vmax; height: 44vmax; top: -18vmax; left: -12vmax;
  background: radial-gradient(circle at 42% 42%, rgba(102, 137, 245, 0.52), transparent 68%);
}
.ta-aurora-orb--2 {
  width: 40vmax; height: 40vmax; right: -15vmax; bottom: -16vmax;
  background: radial-gradient(circle at 48% 48%, rgba(167, 139, 250, 0.46), transparent 68%);
  animation-duration: 32s; animation-delay: -8s;
}
.ta-aurora-orb--3 {
  width: 32vmax; height: 32vmax; top: 8%; right: 22%;
  background: radial-gradient(circle at 50% 50%, rgba(242, 139, 184, 0.36), transparent 68%);
  animation-duration: 36s; animation-delay: -14s;
}
.ta-aurora-orb--4 {
  width: 34vmax; height: 34vmax; left: 14%; bottom: -18%;
  background: radial-gradient(circle at 50% 50%, rgba(125, 211, 252, 0.36), transparent 68%);
  animation-duration: 30s; animation-delay: -19s;
}
@keyframes ta-aurora-drift {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(5vmax, 3vmax, 0) scale(1.08); }
  100% { transform: translate3d(-4vmax, 5vmax, 0) scale(0.96); }
}
.ta-login.sa-dark .ta-aurora-orb { opacity: 0.4; filter: blur(108px); }

/* 极轻微樱花花瓣飘落 */
.ta-sakura { position: absolute; inset: 0; overflow: hidden; }
.ta-petal {
  position: absolute;
  top: -8vh;
  width: 10px;
  height: 10px;
  border-radius: 12px 0 12px 0;
  background: linear-gradient(135deg, rgba(255, 214, 230, 0.92), rgba(255, 168, 205, 0.78));
  box-shadow: 0 0 8px rgba(255, 190, 218, 0.35);
  opacity: 0;
  will-change: transform;
  animation: ta-petal-fall 17s linear infinite;
}
.ta-petal:nth-child(1) { left: 8%; animation-delay: -1s; animation-duration: 15s; }
.ta-petal:nth-child(2) { left: 19%; width: 8px; height: 8px; animation-delay: -6s; animation-duration: 19s; }
.ta-petal:nth-child(3) { left: 31%; animation-delay: -11s; animation-duration: 17s; }
.ta-petal:nth-child(4) { left: 44%; width: 7px; height: 7px; animation-delay: -3s; animation-duration: 21s; }
.ta-petal:nth-child(5) { left: 57%; animation-delay: -9s; animation-duration: 16s; }
.ta-petal:nth-child(6) { left: 69%; width: 9px; height: 9px; animation-delay: -13s; animation-duration: 20s; }
.ta-petal:nth-child(7) { left: 81%; animation-delay: -5s; animation-duration: 18s; }
.ta-petal:nth-child(8) { left: 93%; width: 8px; height: 8px; animation-delay: -15s; animation-duration: 22s; }
@keyframes ta-petal-fall {
  0% { transform: translate3d(0, -8vh, 0) rotate(0deg); opacity: 0; }
  10% { opacity: 0.5; }
  85% { opacity: 0.32; }
  100% { transform: translate3d(8vw, 110vh, 0) rotate(240deg); opacity: 0; }
}
.ta-login.sa-dark .ta-petal {
  background: linear-gradient(135deg, rgba(226, 214, 255, 0.78), rgba(190, 170, 248, 0.62));
  box-shadow: 0 0 8px rgba(176, 160, 255, 0.32);
}

/* 非常轻柔的左/右对比度渐隐遮罩 */
.ta-login-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(244, 247, 255, 0.20) 0%, rgba(244, 247, 255, 0.05) 26%, transparent 48%, transparent 56%, rgba(244, 247, 255, 0.10) 100%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.14) 0%, transparent 20%, transparent 68%, rgba(44, 48, 118, 0.18) 100%);
}
.ta-login.sa-dark .ta-login-scrim {
  background:
    linear-gradient(90deg, rgba(12, 14, 36, 0.24) 0%, rgba(12, 14, 36, 0.06) 28%, transparent 48%, transparent 56%, rgba(12, 14, 36, 0.14) 100%),
    linear-gradient(180deg, rgba(10, 12, 32, 0.20) 0%, transparent 22%, transparent 66%, rgba(8, 10, 28, 0.32) 100%);
}

/* ---- 右上主题切换 + 居中品牌组 ---- */
.ta-login-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: calc(env(safe-area-inset-top, 0px) + 24px) max(28px, env(safe-area-inset-right, 0px)) 0 max(32px, env(safe-area-inset-left, 0px));
  pointer-events: none;
}
.ta-login-top > * { pointer-events: auto; }
.ta-login-logo {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  text-align: center;
  min-width: 0;
}
.ta-logo-glass {
  width: 92px;
  height: 92px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.62);
  background: rgba(255, 255, 255, 0.24);
  backdrop-filter: blur(20px) saturate(155%);
  -webkit-backdrop-filter: blur(20px) saturate(155%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 16px 40px rgba(62, 72, 164, 0.26),
    0 4px 12px rgba(62, 72, 164, 0.16);
}
.ta-login.sa-dark .ta-logo-glass {
  border-color: rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.10);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 16px 40px rgba(0, 0, 0, 0.36);
}
.ta-logo-img {
  width: 64px;
  height: 64px;
  object-fit: contain;
  display: block;
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
}
.ta-login-brand { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; }
.ta-logo-text {
  font-size: clamp(38px, 3.6vw, 54px);
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1.1;
  color: #ffffff;
  /* 亮云天空下以柔和深蓝紫投影保证清晰锐利 */
  text-shadow:
    0 3px 24px rgba(44, 42, 118, 0.58),
    0 1px 6px rgba(40, 38, 104, 0.50),
    0 0 2px rgba(32, 32, 90, 0.40);
}
.ta-logo-sub {
  font-size: clamp(15px, 1.3vw, 19px);
  font-weight: 600;
  letter-spacing: 0.22em;
  color: rgba(255, 255, 255, 0.96);
  text-shadow: 0 2px 14px rgba(44, 42, 118, 0.52), 0 1px 4px rgba(38, 36, 100, 0.42);
}
.ta-login.sa-dark .ta-logo-text {
  color: #ffffff;
  text-shadow:
    0 0 20px rgba(186, 196, 255, 0.55),
    0 2px 20px rgba(124, 106, 255, 0.36),
    0 1px 3px rgba(0, 0, 0, 0.42);
}
.ta-login.sa-dark .ta-logo-sub {
  color: #e8ebff;
  text-shadow: 0 0 14px rgba(170, 184, 255, 0.42), 0 1px 4px rgba(0, 0, 0, 0.38);
}

.ta-login-theme {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.62);
  background: rgba(255, 255, 255, 0.42);
  backdrop-filter: blur(18px) saturate(165%);
  -webkit-backdrop-filter: blur(18px) saturate(165%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 8px 22px rgba(60, 70, 160, 0.18);
  color: #3a4166;
  cursor: pointer;
  transition: transform 180ms ease, box-shadow 180ms ease, background 180ms ease;
}
.ta-login-theme:hover {
  transform: translateY(-1px);
  background: rgba(255, 255, 255, 0.62);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 12px 26px rgba(102, 137, 245, 0.22);
}
.ta-login-theme:active { transform: scale(0.96); }
.ta-login.sa-dark .ta-login-theme {
  border-color: rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 8px 22px rgba(0, 0, 0, 0.30);
  color: #e3e6ff;
}

/* ---- 桌面端 60% / 40% 无边框分栏 ---- */
.ta-login-stage {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 60% 40%;
  align-items: stretch;
  min-height: 100vh;
  min-height: 100dvh;
  box-sizing: border-box;
}
.ta-login-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-width: 0;
  padding: 0 clamp(24px, 4vw, 64px);
  background: transparent;
  border: none;
  box-shadow: none;
  pointer-events: none;
}

.ta-login-right {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: calc(env(safe-area-inset-top, 0px) + 96px) clamp(24px, 4vw, 64px) max(40px, calc(env(safe-area-inset-bottom, 0px) + 24px)) 8px;
  box-sizing: border-box;
}

/* ---- 毛玻璃登录卡片 ---- */
.ta-login-card {
  position: relative;
  width: 100%;
  max-width: 390px;
  box-sizing: border-box;
  padding: 32px 30px 26px;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.75);
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(28px) saturate(165%);
  -webkit-backdrop-filter: blur(28px) saturate(165%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    inset 1px 0 0 rgba(255, 255, 255, 0.4),
    0 26px 64px rgba(84, 88, 150, 0.22),
    0 8px 22px rgba(102, 137, 245, 0.12);
  display: flex;
  flex-direction: column;
  animation: ta-login-rise 540ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}
.ta-login.sa-dark .ta-login-card {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(27, 30, 54, 0.62);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 26px 64px rgba(0, 0, 0, 0.42),
    0 8px 20px rgba(0, 0, 0, 0.22);
}
.ta-login-card::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0.08) 20%, transparent 38%),
    radial-gradient(circle at 88% 6%, rgba(167, 139, 250, 0.14), transparent 34%);
  opacity: 0.8;
}
.ta-login.sa-dark .ta-login-card::before {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.12) 0%, transparent 34%);
}
.ta-login-card > * { position: relative; z-index: 1; }
@keyframes ta-login-rise {
  from { opacity: 0; transform: translateY(16px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.ta-login-heading { margin-bottom: 20px; }
.ta-login-heading h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 6px;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--pastel-text, #252840);
}
.ta-login-heading h2 .pastel-icon { color: #7d7bf2; }
.ta-login.sa-dark .ta-login-heading h2 .pastel-icon { color: #b7b0ff; }
.ta-login-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--pastel-text-3, #8b90a8);
}
.ta-login.sa-dark .ta-login-heading h2 { color: #f3f4ff; }
.ta-login.sa-dark .ta-login-sub { color: #a5a9c2; }

.ta-form-group { margin-bottom: 14px; }
.ta-label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--pastel-text-2, #747a98);
}
.ta-login.sa-dark .ta-label { color: #a5a9c2; }
.ta-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.ta-input-icon {
  position: absolute;
  left: 14px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--pastel-primary, #6689f5);
  opacity: 0.85;
  pointer-events: none;
  transition: opacity 180ms ease, transform 180ms ease;
}
.ta-login.sa-dark .ta-input-icon { color: #a9bbff; }
.ta-input-wrap input {
  width: 100%;
  height: 46px;
  padding: 0 16px 0 42px;
  font-size: 14px;
  color: var(--pastel-text, #252840);
  background: rgba(255, 255, 255, 0.52);
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 999px;
  outline: none;
  box-sizing: border-box;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 1px 2px rgba(88, 96, 156, 0.05);
  transition: border-color 180ms ease, box-shadow 180ms ease, background-color 180ms ease;
}
.ta-input-wrap input.ta-input-password { padding-right: 48px; }
.ta-input-wrap input::placeholder { color: var(--pastel-text-3, #9aa0b8); }
.ta-input-wrap:focus-within .ta-input-icon { opacity: 1; transform: scale(1.05); }
.ta-input-wrap input:focus {
  border-color: color-mix(in srgb, var(--pastel-primary, #6689f5) 62%, rgba(255, 255, 255, 0.5));
  background: rgba(255, 255, 255, 0.78);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.8),
    0 0 0 4px color-mix(in srgb, var(--pastel-primary, #6689f5) 16%, transparent),
    0 0 22px color-mix(in srgb, var(--pastel-secondary, #a78bfa) 20%, transparent);
}
.ta-login.sa-dark .ta-input-wrap input {
  color: #f0f2ff;
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.ta-login.sa-dark .ta-input-wrap input::placeholder { color: #8d93b4; }
.ta-login.sa-dark .ta-input-wrap input:focus {
  background: rgba(255, 255, 255, 0.13);
  border-color: rgba(169, 187, 255, 0.6);
}
.ta-eye-toggle {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  width: 38px;
  height: 38px;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--pastel-text-3, #8b90a8);
  cursor: pointer;
  transition: background 160ms ease, color 160ms ease;
}
.ta-eye-toggle:hover { background: rgba(255, 255, 255, 0.5); color: var(--pastel-primary, #6689f5); }
.ta-login.sa-dark .ta-eye-toggle { color: #9aa1c6; }
.ta-login.sa-dark .ta-eye-toggle:hover { background: rgba(255, 255, 255, 0.1); color: #dbe3ff; }

.ta-remember {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  margin: 2px 0 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--pastel-text-2, #747a98);
  cursor: pointer;
  user-select: none;
}
.ta-remember input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: #7b86f5;
  cursor: pointer;
}
.ta-login.sa-dark .ta-remember { color: #a5a9c2; }

.ta-btn-login {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: #fff;
  background: linear-gradient(135deg, #6f8eff 0%, #8a86f5 50%, #a78bfa 100%);
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 10px 24px rgba(111, 142, 255, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.44);
  transition: transform 180ms ease, box-shadow 180ms ease, filter 180ms ease;
}
.ta-btn-login:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: brightness(1.03);
  box-shadow: 0 14px 30px rgba(111, 142, 255, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.ta-btn-login:active:not(:disabled) { transform: scale(0.98); }
.ta-btn-login:disabled { opacity: 0.62; cursor: not-allowed; }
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
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 12px 0 0;
  padding: 10px 13px;
  border-radius: 13px;
  border: 1px solid color-mix(in srgb, var(--pastel-danger, #e56b8c) 32%, rgba(255, 255, 255, 0.4));
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--pastel-danger, #e56b8c);
  background: color-mix(in srgb, var(--pastel-danger, #e56b8c) 10%, rgba(255, 255, 255, 0.35));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.ta-error .pastel-icon { flex-shrink: 0; margin-top: 1px; }
.ta-login.sa-dark .ta-error {
  color: #ff9ab2;
  background: rgba(229, 107, 140, 0.14);
  border-color: rgba(255, 154, 178, 0.3);
}

.ta-login-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 20px 0 12px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--pastel-text-3, #9aa0b8);
}
.ta-login-divider::before,
.ta-login-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(160, 164, 190, 0.42), transparent);
}
.ta-login.sa-dark .ta-login-divider { color: #8d93b4; }
.ta-login.sa-dark .ta-login-divider::before,
.ta-login.sa-dark .ta-login-divider::after {
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.16), transparent);
}

.ta-apk-box { margin: 0; text-align: center; }
.ta-apk-box a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background: rgba(255, 255, 255, 0.46);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.68);
  font-size: 12.5px;
  font-weight: 700;
  color: var(--pastel-text-2, #747a98);
  text-decoration: none;
  transition: color 160ms ease, border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}
.ta-apk-box a:hover {
  color: var(--pastel-primary, #6f8eff);
  border-color: color-mix(in srgb, var(--pastel-primary, #6f8eff) 45%, rgba(255, 255, 255, 0.72));
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(102, 137, 245, 0.16);
}
.ta-login.sa-dark .ta-apk-box a {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.07);
  color: #c3c8e4;
}
.ta-login.sa-dark .ta-apk-box a:hover { color: #e3e6ff; }

/* ---- 移动端：上插画 + 下毛玻璃卡片 ---- */
@media (max-width: 768px) {
  .ta-login {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    min-height: 100dvh;
  }
  .ta-login-top {
    padding: calc(env(safe-area-inset-top, 0px) + 14px) calc(env(safe-area-inset-right, 0px) + 16px) 0 calc(env(safe-area-inset-left, 0px) + 16px);
  }
  .ta-login-logo { gap: 10px; }
  .ta-logo-glass { width: 68px; height: 68px; border-radius: 20px; }
  .ta-logo-img { width: 48px; height: 48px; }
  .ta-logo-text { font-size: 30px; }
  .ta-logo-sub { font-size: 13px; letter-spacing: 0.2em; }
  .ta-login-theme { width: 44px; height: 44px; }

  .ta-login-stage {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    min-height: 100dvh;
    padding-top: 0;
  }
  .ta-login-left {
    height: clamp(220px, 30vh, 260px);
    flex: none;
    justify-content: center;
    padding: 0 calc(env(safe-area-inset-right, 0px) + 20px) 0 calc(env(safe-area-inset-left, 0px) + 20px);
  }

  .ta-login-right {
    flex: 1;
    display: block;
    padding: 0 calc(env(safe-area-inset-right, 0px) + 16px) calc(env(safe-area-inset-bottom, 0px) + 28px) calc(env(safe-area-inset-left, 0px) + 16px);
  }
  .ta-login-card {
    max-width: 440px;
    margin: 0 auto;
    padding: 24px 20px 20px;
  }
  .ta-login-heading { margin-bottom: 16px; }
  .ta-login-heading h2 { font-size: 20px; }
  /* 16px 防止 iOS 聚焦输入框时自动放大页面 */
  .ta-input-wrap input { height: 50px; font-size: 16px; }
  .ta-input-wrap input.ta-input-password { padding-right: 52px; }
  .ta-eye-toggle { width: 44px; height: 44px; right: 3px; }
  .ta-remember { min-height: 44px; font-size: 13px; }
  .ta-btn-login { height: 50px; font-size: 15.5px; }
  .ta-apk-box a { min-height: 44px; padding: 0 20px; }
}

@media (prefers-reduced-motion: reduce) {
  .ta-aurora-orb,
  .ta-petal,
  .ta-login-card,
  .ta-btn-spinner {
    animation: none !important;
  }
  .ta-petal { display: none; }
}
</style>
