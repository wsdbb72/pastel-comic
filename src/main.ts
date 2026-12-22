import {createApp} from 'vue';
import App from './App.vue';
import router from './router';
import './interface';
import i18n from '@/i18n';

import 'reset-css';
import './style/public.less';
import './views/dark-shared.css';
import './style/pastel-tokens.css';
import './assets/icon/iconfont.css';
import './assets/colour/iconfont.css';
import 'default-passive-events';

import pinia from '@/store/pinia';
import {initTheme} from '@/style/theme';
import {registerDirectives} from '@/utils/directives';
// 初始化主题
initTheme();

const appVue = createApp(App);

appVue.use(pinia).use(router).use(i18n);
registerDirectives(appVue);

appVue.mount('#app');

// 标记 PWA standalone 模式，供安全区与底部导航样式精调
try {
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) document.documentElement.classList.add('pwa-standalone');
} catch { /* 忽略不支持的环境 */ }

// 仅生产环境注册轻量 Service Worker，任何异常都静默降级
const registerServiceWorker = () => {
  if (!import.meta.env.PROD || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const RELOAD_FLAG = 'pastel-pwa-reloaded';
  const clearReloadFlag = () => {
    try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* 忽略隐私模式限制 */ }
  };
  window.addEventListener('load', () => {
    clearReloadFlag();
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      try {
        if (sessionStorage.getItem(RELOAD_FLAG) === '1') return;
        sessionStorage.setItem(RELOAD_FLAG, '1');
      } catch {
        return;
      }
      refreshing = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((registration) => {
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          // 新版本安装完成；由 controllerchange 统一处理单次刷新。
        });
      });
    }).catch(() => { /* 注册失败不影响应用 */ });
  });
};

registerServiceWorker();

// 为了Vite兼容性，导出应用实例（可选）
export default appVue;
