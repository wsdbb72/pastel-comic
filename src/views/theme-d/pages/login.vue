<template>
  <div class="td-login" :class="{ 'is-dark': isDark }">
    <div class="td-login-bg" aria-hidden="true">
      <span class="td-bg-blob td-bg-blob-1"></span>
      <span class="td-bg-blob td-bg-blob-2"></span>
      <span class="td-bg-blob td-bg-blob-3"></span>
      <span class="td-bg-blob td-bg-blob-4"></span>
      <span class="td-bg-grid"></span>
    </div>

    <button
      type="button"
      class="td-theme-toggle"
      :title="isDark ? '切换到浅色模式' : '切换到深色模式'"
      :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
      @click="toggleLoginTheme"
    >
      <PastelIcon :name="isDark ? 'sun' : 'moon'" :size="16" />
      <span>{{ isDark ? '浅色' : '深色' }}</span>
    </button>

    <div class="td-login-card">
      <div class="td-login-brand">
        <img src="@/assets/brand-logo.png" alt="宇宙漫画" class="td-login-logo" />
        <div>
          <h1 class="td-login-title">宇宙漫画</h1>
          <span class="td-login-tagline">Pastel Comic</span>
        </div>
      </div>
      <p class="td-login-sub">登录以继续</p>
      <div class="td-form-group">
        <label for="td-username">用户名</label>
        <div class="td-input-wrap">
          <span class="td-input-icon"><PastelIcon name="user" :size="16" /></span>
          <input id="td-username" class="td-input" v-model="form.username" placeholder="用户名" autocomplete="username" @keyup.enter="login" />
        </div>
      </div>
      <div class="td-form-group">
        <label for="td-password">密码</label>
        <div class="td-input-wrap">
          <span class="td-input-icon"><PastelIcon name="shield" :size="16" /></span>
          <input id="td-password" class="td-input" type="password" v-model="form.password" placeholder="密码" autocomplete="current-password" @keyup.enter="login" />
        </div>
      </div>
      <button class="td-btn-login" :disabled="loading" @click="login">{{ loading ? '登录中…' : '登录' }}</button>
      <p v-if="error" class="td-error">{{ error }}</p>
      <p class="td-apk-box">
        <a href="https://github.com/wsdbb72/pastel-comic-client/" target="_blank" rel="noopener noreferrer"><PastelIcon name="download" :size="15" />下载应用</a>
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import loginApi from '@/api/login'
import { ensureReaderSession } from '@/api/reader'
import { useSessionStore } from '@/store/session'
import PastelIcon from '@/components/pastel-icon.vue'
import { useColorTheme } from '@/views/composables/use-color-theme'

const router = useRouter()
const session = useSessionStore()
const form = reactive({ username: '', password: '' })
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

async function login() {
  if (loading.value) return
  const userName = form.username.trim()
  if (!userName || !form.password) {
    error.value = '请输入用户名和密码'
    return
  }
  error.value = ''
  loading.value = true
  try {
    const r = await loginApi.login({ userName, passWord: form.password })
    if (r?.token && r?.serverKey) {
      session.start(r)
      await ensureReaderSession({ force: true }).catch(() => {})
      if (session.isAuthenticated) await router.push('/')
    } else {
      error.value = '用户名或密码错误'
    }
  } catch (e: any) {
    const status = Number(e?.response?.status || 0)
    const message = e?.response?.data?.message
    error.value = status === 401 && typeof message === 'string' && message ? message : '登录失败，请检查网络后重试'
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
      form.username = String(jo.username)
      form.password = String(jo.password)
      setTimeout(() => { login() }, 0)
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
/* 登录页脱离主题布局渲染，统一使用液态玻璃配色变量与 fallback 链 */
.td-login {
  --td-accent: var(--accent, var(--sd-primary, #6689F5));
  --td-fg: var(--fg, var(--sd-text, #252840));
  --td-fg2: var(--fg2, var(--sd-text-muted, #747A98));

  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(20px, env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px)) max(20px, env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px));
  box-sizing: border-box;
  overflow: hidden;
  background: linear-gradient(155deg, #f4f7ff 0%, #eef4ff 50%, #f7f0ff 100%);
  font-family: var(--pastel-font, Inter, "Noto Sans SC", system-ui, sans-serif);
  color: var(--td-fg);
}
.td-login.is-dark { background: linear-gradient(155deg, #14152b 0%, #1b1c38 52%, #251d40 100%); color: #F0F0FA; }

.td-login-bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.td-bg-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(92px);
  opacity: 0.58;
  animation: td-aurora 26s ease-in-out infinite alternate;
}
.td-bg-blob-1 { width: 46vmax; height: 46vmax; top: -18vmax; left: -12vmax; background: radial-gradient(circle, rgba(102, 137, 245, 0.5), transparent 68%); }
.td-bg-blob-2 { width: 40vmax; height: 40vmax; right: -16vmax; bottom: -16vmax; background: radial-gradient(circle, rgba(167, 139, 250, 0.48), transparent 68%); animation-duration: 32s; animation-delay: -9s; }
.td-bg-blob-3 { width: 32vmax; height: 32vmax; left: 55%; top: -10vmax; background: radial-gradient(circle, rgba(242, 139, 184, 0.40), transparent 68%); animation-duration: 36s; animation-delay: -16s; }
.td-bg-blob-4 { width: 34vmax; height: 34vmax; left: 16%; bottom: -16vmax; background: radial-gradient(circle, rgba(125, 211, 252, 0.40), transparent 68%); animation-duration: 30s; animation-delay: -21s; }
@keyframes td-aurora {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  100% { transform: translate3d(5vmax, 4vmax, 0) scale(1.08); }
}
.td-login.is-dark .td-bg-blob { opacity: 0.4; }
.td-bg-grid {
  position: absolute; inset: 0;
  background-image: radial-gradient(rgba(140, 148, 196, 0.2) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
  -webkit-mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.5), transparent 76%);
}

.td-theme-toggle {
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
.td-theme-toggle:hover { transform: translateY(-1px); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 12px 26px rgba(102, 137, 245, 0.2); }
.td-login.is-dark .td-theme-toggle {
  border-color: rgba(255, 255, 255, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.13), rgba(255, 255, 255, 0.05));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.28);
  color: #e3e6ff;
}

.td-login-card {
  position: relative;
  z-index: 1;
  width: 36rem;
  max-width: calc(100vw - 2.8rem);
  box-sizing: border-box;
  padding: 3.6rem 3.2rem 2.8rem;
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
  animation: td-card-rise 540ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}
.td-login.is-dark .td-login-card {
  border-color: rgba(255, 255, 255, 0.13);
  background: linear-gradient(145deg, rgba(50, 54, 92, 0.82), rgba(27, 30, 56, 0.68));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 1px 0 0 rgba(255, 255, 255, 0.08), 0 26px 64px rgba(0, 0, 0, 0.42);
}
@keyframes td-card-rise {
  from { opacity: 0; transform: translateY(16px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.td-login-brand { display: flex; align-items: center; gap: 1.2rem; margin-bottom: 1.6rem; }
.td-login-logo {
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
.td-login-title {
  font-size: 2.1rem;
  font-weight: 800;
  color: #1d2242;
  margin: 0 0 0.3rem;
  line-height: 1.2;
  letter-spacing: 0.01em;
}
.td-login.is-dark .td-login-title { color: #F3F4FF; }
.td-login-tagline { font-size: 9px; font-weight: 700; letter-spacing: 0.14em; color: #6689F5; }
.td-login.is-dark .td-login-tagline { color: #A9BBFF; }
.td-login-sub { font-size: 1.3rem; color: #747A98; margin: 0 0 2.2rem; }
.td-login.is-dark .td-login-sub { color: #A5A9C2; }

.td-form-group { margin-bottom: 1.4rem; }
.td-form-group label { display: block; font-size: 1.15rem; font-weight: 700; color: #747A98; margin-bottom: 0.6rem; }
.td-login.is-dark .td-form-group label { color: #A5A9C2; }
.td-input-wrap { position: relative; display: flex; align-items: center; }
.td-input-icon { position: absolute; left: 1.3rem; display: inline-flex; color: #6689F5; opacity: 0.82; pointer-events: none; }
.td-input {
  width: 100%;
  height: 4.6rem;
  padding: 0 1.4rem 0 4rem;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.66);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.54), rgba(255, 255, 255, 0.34));
  color: #252840;
  font-size: 1.4rem;
  outline: none;
  box-sizing: border-box;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 1px 2px rgba(88, 96, 156, 0.05);
  backdrop-filter: blur(14px) saturate(150%);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  transition: border-color 0.2s, box-shadow 0.2s, background-color 0.2s;
}
.td-login.is-dark .td-input {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.04));
  border-color: rgba(255, 255, 255, 0.12);
  color: #F0F0FA;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}
.td-input::placeholder { color: #A0A4B8; }
.td-input:focus {
  border-color: rgba(102, 137, 245, 0.72);
  background: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 0 0 4px rgba(102, 137, 245, 0.16), 0 0 22px rgba(167, 139, 250, 0.22);
}
.td-login.is-dark .td-input:focus { background: rgba(46, 50, 86, 0.72); }

.td-btn-login {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 4.6rem;
  margin-top: 0.8rem;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.34);
  background: linear-gradient(135deg, #6689F5 0%, #7d7bf2 54%, #A78BFA 100%);
  color: #fff;
  font-size: 1.4rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 10px 24px rgba(102, 137, 245, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.44);
  transition: transform 0.2s, box-shadow 0.2s, filter 0.2s;
}
.td-btn-login::after {
  content: "";
  position: absolute;
  top: -30%; bottom: -30%; left: -60%; width: 40%;
  background: linear-gradient(105deg, transparent, rgba(255, 255, 255, 0.6), transparent);
  transform: translateX(0) rotate(8deg);
  transition: transform 720ms cubic-bezier(0.2, 0.7, 0.3, 1);
}
.td-btn-login:hover { transform: translateY(-1px); filter: brightness(1.03); box-shadow: 0 14px 30px rgba(102, 137, 245, 0.40), inset 0 1px 0 rgba(255, 255, 255, 0.5); }
.td-btn-login:hover::after { transform: translateX(520%) rotate(8deg); }
.td-btn-login:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

.td-error {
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
.td-apk-box { margin: 1.8rem 0 0; text-align: center; }
.td-apk-box a {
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
.td-apk-box a:hover { color: #6689F5; transform: translateY(-1px); box-shadow: 0 8px 20px rgba(102, 137, 245, 0.16); }
.td-login.is-dark .td-apk-box a { border-color: rgba(255, 255, 255, 0.12); background: linear-gradient(135deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.04)); color: #C3C8E4; }

@media (max-width: 480px) {
  .td-login-card { padding: 2.8rem 2rem 2.2rem; border-radius: 22px; }
  .td-theme-toggle { top: max(12px, env(safe-area-inset-top, 0px)); right: max(12px, env(safe-area-inset-right, 0px)); }
}
@media (prefers-reduced-motion: reduce) {
  .td-bg-blob,
  .td-login-card { animation: none !important; }
  .td-btn-login::after { transition: none; }
}
</style>
