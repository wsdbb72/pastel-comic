<template>
  <div class="tb-login" :class="{ 'is-dark': isDark }">
    <!-- 全屏流动极光 + 景深光斑 -->
    <div class="tb-login-bg" aria-hidden="true">
      <span class="tb-bg-blob tb-bg-blob-1"></span>
      <span class="tb-bg-blob tb-bg-blob-2"></span>
      <span class="tb-bg-blob tb-bg-blob-3"></span>
      <span class="tb-bg-blob tb-bg-blob-4"></span>
      <span class="tb-bg-grid"></span>
    </div>

    <button
      type="button"
      class="tb-theme-toggle"
      :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
      :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
      @click="toggleLoginTheme"
    >
      <PastelIcon :name="isDark ? 'sun' : 'moon'" :size="16" />
      <span>{{ isDark ? '浅色' : '深色' }}</span>
    </button>

    <div class="tb-login-card">
      <div class="tb-login-brand">
        <img src="@/assets/brand-logo.png" alt="宇宙漫画" class="tb-login-logo" />
        <div>
          <h2>宇宙漫画</h2>
          <span class="tb-login-tagline">Pastel Comic</span>
        </div>
      </div>
      <p class="tb-login-sub">欢迎回来</p>
      <form @submit.prevent="doLogin">
        <div class="tb-input-wrap">
          <label for="tb-username">用户名</label>
          <span class="tb-input-icon"><PastelIcon name="user" :size="16" /></span>
          <input id="tb-username" v-model="username" type="text" placeholder="用户名" autocomplete="username" />
        </div>
        <div class="tb-input-wrap">
          <label for="tb-password">密码</label>
          <span class="tb-input-icon"><PastelIcon name="shield" :size="16" /></span>
          <input id="tb-password" v-model="password" type="password" placeholder="密码" autocomplete="current-password" />
        </div>
        <button type="submit" :disabled="loading">{{ loading ? '登录中…' : '登录' }}</button>
      </form>
      <p v-if="error" class="tb-error">{{ error }}</p>
      <p class="tb-apk-box">
        <a href="https://github.com/wsdbb72/pastel-comic-client/" target="_blank" rel="noopener noreferrer"><PastelIcon name="download" :size="15" />下载应用</a>
      </p>
    </div>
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

const router = useRouter()
const session = useSessionStore()
const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

const { isDarkMode, applyColorTheme } = useColorTheme()
const explicitTheme = ref(false)
const systemDark = ref(false)
let mediaQuery: MediaQueryList | null = null
const isDark = computed(() => isDarkMode.value || (!explicitTheme.value && systemDark.value))
function onSystemThemeChange(event: MediaQueryListEvent) { systemDark.value = event.matches }
function toggleLoginTheme() {
  explicitTheme.value = true
  applyColorTheme(isDark.value ? 'light' : 'dark')
}

async function doLogin(){
  if (loading.value) return
  const userName = username.value.trim()
  if (!userName || !password.value) {
    error.value = '请输入用户名和密码'
    return
  }
  error.value=''
  loading.value = true
  try {
    const r = await loginApi.login({ userName, passWord: password.value })
    if (r?.token && r?.serverKey) {
      session.start(r)
      await ensureReaderSession({ force: true }).catch(() => {})
      if (session.isAuthenticated) await router.push('/')
    } else {
      error.value = '登录失败'
    }
  } catch (e: any) {
    const status = Number(e?.response?.status || 0)
    const message = e?.response?.data?.message
    error.value = status === 401 && typeof message === 'string' && message ? message : '登录失败，请重试'
  } finally {
    loading.value = false
  }
}

// Android APK 注入凭据自动登录
// APK 通过 window.javaObj 挂载 { hasCredentials, username, password, ... }
onMounted(() => {
  try { explicitTheme.value = Boolean(window.localStorage.getItem('theme')) } catch { explicitTheme.value = false }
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
  mediaQuery = null
})
</script>
<style scoped>
.tb-login {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(20px, env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px)) max(20px, env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px));
  box-sizing: border-box;
  background: linear-gradient(155deg, #fff5fa 0%, #eef4ff 52%, #f5ecff 100%);
  overflow: hidden;
  font-family: var(--pastel-font, Inter, "Noto Sans SC", system-ui, sans-serif);
}
.tb-login.is-dark { background: linear-gradient(155deg, #14152b 0%, #1b1c38 52%, #241c40 100%); }

.tb-login-bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.tb-bg-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(90px);
  opacity: 0.6;
  animation: tb-aurora 26s ease-in-out infinite alternate;
}
.tb-bg-blob-1 { width: 46vmax; height: 46vmax; top: -18vmax; left: -12vmax; background: radial-gradient(circle, rgba(102, 137, 245, 0.5), transparent 68%); }
.tb-bg-blob-2 { width: 40vmax; height: 40vmax; right: -16vmax; bottom: -16vmax; background: radial-gradient(circle, rgba(167, 139, 250, 0.48), transparent 68%); animation-duration: 32s; animation-delay: -9s; }
.tb-bg-blob-3 { width: 32vmax; height: 32vmax; left: 56%; top: -10vmax; background: radial-gradient(circle, rgba(242, 139, 184, 0.42), transparent 68%); animation-duration: 36s; animation-delay: -16s; }
.tb-bg-blob-4 { width: 34vmax; height: 34vmax; left: 18%; bottom: -16vmax; background: radial-gradient(circle, rgba(125, 211, 252, 0.4), transparent 68%); animation-duration: 30s; animation-delay: -21s; }
@keyframes tb-aurora {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  100% { transform: translate3d(5vmax, 4vmax, 0) scale(1.08); }
}
.tb-login.is-dark .tb-bg-blob { opacity: 0.4; }
.tb-bg-grid {
  position: absolute; inset: 0;
  background-image: radial-gradient(rgba(140, 148, 196, 0.2) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
  -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
}

.tb-theme-toggle {
  position: absolute;
  top: max(18px, env(safe-area-inset-top, 0px));
  right: max(18px, env(safe-area-inset-right, 0px));
  z-index: 4;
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
  transition: transform 180ms ease, box-shadow 180ms ease;
}
.tb-theme-toggle:hover { transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 12px 26px rgba(102, 137, 245, 0.2); }
.tb-login.is-dark .tb-theme-toggle {
  border-color: rgba(255, 255, 255, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.05));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.28);
  color: #e3e6ff;
}

.tb-login-card {
  position: relative;
  z-index: 1;
  width: 36rem;
  max-width: calc(100vw - 2.8rem);
  padding: 3.6rem 3.2rem 2.8rem;
  box-sizing: border-box;
  border: 1px solid rgba(255, 255, 255, 0.62);
  border-radius: 24px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.84), rgba(244, 243, 255, 0.58));
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.84),
    inset 1px 0 0 rgba(255, 255, 255, 0.5),
    inset 0 -1px 0 rgba(167, 139, 250, 0.14),
    0 26px 64px rgba(84, 92, 170, 0.22),
    0 8px 20px rgba(102, 137, 245, 0.12);
  text-align: left;
  animation: tb-card-rise 540ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}
.tb-login.is-dark .tb-login-card {
  border-color: rgba(255, 255, 255, 0.13);
  background: linear-gradient(145deg, rgba(50, 54, 92, 0.82), rgba(27, 30, 56, 0.68));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 1px 0 0 rgba(255, 255, 255, 0.08),
    0 26px 64px rgba(0, 0, 0, 0.42);
}
@keyframes tb-card-rise {
  from { opacity: 0; transform: translateY(16px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.tb-login-brand { display: flex; align-items: center; gap: 1.2rem; margin-bottom: 1.6rem; }
.tb-login-logo {
  width: 4.6rem;
  height: 4.6rem;
  margin: 0;
  object-fit: contain;
  background: transparent;
  box-shadow: none;
  border: none;
  border-radius: 0;
  display: block;
  flex-shrink: 0;
}
.tb-login-card h2 { font-size: 2.1rem; color: #1d2242; margin: 0 0 0.3rem; font-weight: 800; letter-spacing: 0.01em; line-height: 1.2; }
.tb-login-tagline { font-size: 9px; font-weight: 700; letter-spacing: 0.14em; color: #6689F5; }
.tb-login.is-dark .tb-login-card h2 { color: #F3F4FF; }
.tb-login.is-dark .tb-login-tagline { color: #A9BBFF; }
.tb-login-sub { font-size: 1.3rem; color: #747A98; margin: 0 0 2.2rem; }
.tb-login.is-dark .tb-login-sub { color: #A5A9C2; }

.tb-input-wrap { position: relative; margin-bottom: 1.4rem; }
.tb-input-wrap label { display: block; font-size: 1.15rem; font-weight: 700; color: #747A98; margin-bottom: 0.6rem; }
.tb-login.is-dark .tb-input-wrap label { color: #A5A9C2; }
.tb-input-icon {
  position: absolute;
  left: 1.3rem;
  bottom: 1.3rem;
  display: inline-flex;
  color: #6689F5;
  opacity: 0.82;
  pointer-events: none;
}
.tb-login-card input {
  display: block;
  width: 100%;
  height: 4.6rem;
  padding: 0 1.4rem 0 4rem;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.54), rgba(255, 255, 255, 0.34));
  border: 1px solid rgba(255, 255, 255, 0.66);
  border-radius: 14px;
  color: #252840;
  font-size: 1.4rem;
  outline: none;
  box-sizing: border-box;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 1px 2px rgba(88, 96, 156, 0.05);
  backdrop-filter: blur(14px) saturate(150%);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  transition: border-color 0.2s, box-shadow 0.2s, background-color 0.2s;
}
.tb-login.is-dark .tb-login-card input {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.04));
  border-color: rgba(255, 255, 255, 0.12);
  color: #F0F0FA;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.tb-login-card input::placeholder { color: #A0A4B8; }
.tb-login-card input:focus {
  border-color: rgba(102, 137, 245, 0.72);
  background: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 0 0 4px rgba(102, 137, 245, 0.16), 0 0 22px rgba(167, 139, 250, 0.22);
}
.tb-login.is-dark .tb-login-card input:focus { background: rgba(46, 50, 86, 0.72); }

.tb-login-card button[type='submit'] {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 4.6rem;
  margin-top: 0.6rem;
  background: linear-gradient(135deg, #6689F5 0%, #7d7bf2 54%, #A78BFA 100%);
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 14px;
  color: #fff;
  font-size: 1.4rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 10px 24px rgba(102, 137, 245, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.44);
  transition: transform 0.2s, box-shadow 0.2s, filter 0.2s;
}
.tb-login-card button[type='submit']::after {
  content: "";
  position: absolute;
  top: -30%; bottom: -30%; left: -60%; width: 40%;
  background: linear-gradient(105deg, transparent, rgba(255, 255, 255, 0.6), transparent);
  transform: translateX(0) rotate(8deg);
  transition: transform 720ms cubic-bezier(0.2, 0.7, 0.3, 1);
}
.tb-login-card button[type='submit']:hover { transform: translateY(-1px); filter: brightness(1.03); box-shadow: 0 14px 30px rgba(102, 137, 245, 0.40), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
.tb-login-card button[type='submit']:hover::after { transform: translateX(520%) rotate(8deg); }
.tb-login-card button[type='submit']:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

.tb-error {
  margin-top: 1.2rem;
  padding: 0.9rem 1.2rem;
  border-radius: 12px;
  border: 1px solid rgba(229, 107, 140, 0.3);
  background: rgba(229, 107, 140, 0.10);
  color: #E56B8C;
  font-size: 1.25rem;
  font-weight: 600;
  text-align: center;
}
.tb-apk-box { margin: 1.8rem 0 0; text-align: center; }
.tb-apk-box a {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 3.8rem;
  padding: 0 1.6rem;
  border: 1px solid rgba(255, 255, 255, 0.62);
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.52), rgba(255, 255, 255, 0.32));
  font-size: 1.25rem;
  font-weight: 700;
  color: #747A98;
  text-decoration: none;
  transition: color 0.2s, transform 0.2s, box-shadow 0.2s;
}
.tb-apk-box a:hover { color: #6689F5; transform: translateY(-1px); box-shadow: 0 8px 20px rgba(102, 137, 245, 0.16); }
.tb-login.is-dark .tb-apk-box a { border-color: rgba(255, 255, 255, 0.12); background: linear-gradient(135deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.04)); color: #C3C8E4; }

@media (max-width: 480px) {
  .tb-login-card { padding: 2.8rem 2rem 2.2rem; border-radius: 22px; }
  .tb-theme-toggle { top: max(12px, env(safe-area-inset-top, 0px)); right: max(12px, env(safe-area-inset-right, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
  .tb-bg-blob,
  .tb-login-card { animation: none !important; }
  .tb-login-card button[type='submit']::after { transition: none; }
}
</style>
