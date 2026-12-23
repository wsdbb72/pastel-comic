/* Pastel Comic PWA service worker: minimal app-shell cache with strict boundaries. */
const CACHE_PREFIX = 'pastel-pwa-';
const CACHE_VERSION = 'v3';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/favicon.ico',
];

const OFFLINE_HTML =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<title>宇宙漫画</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;' +
  'justify-content:center;background:#F6F5FC;color:#252840;font:15px/1.6 -apple-system,BlinkMacSystemFont,' +
  '"PingFang SC",sans-serif;padding:24px;box-sizing:border-box}main{max-width:320px;text-align:center}' +
  'h1{font-size:20px;margin:0 0 8px}p{margin:0;color:#747A98}</style></head><body><main>' +
  '<h1>宇宙漫画</h1><p>当前处于离线状态，请检查网络后重试。</p></main></body></html>';

function isCacheableResponse(response) {
  return Boolean(response) && response.status === 200 && response.type === 'basic' && !response.redirected;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(PRECACHE_URLS.map((url) =>
        cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
      )))
      .then(() => self.skipWaiting())
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .catch(() => undefined)
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // 仅缓存同源 GET；非 GET、跨域请求完全放行。
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API、OPDS、鉴权、进度、下载与图片接口一律不拦截、不缓存。
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  // HTML 导航：network-first，离线回退缓存壳。
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        // HTML 入口强制绕过 HTTP 缓存，确保升级后立即拿到引用新哈希资源的新壳。
        const fresh = await fetch(request, { cache: 'no-store' });
        if (isCacheableResponse(fresh) && url.pathname === '/') {
          const copy = fresh.clone();
          cache.put('/index.html', copy).catch(() => undefined);
        }
        return fresh;
      } catch {
        const cached = (await cache.match('/index.html')) || (await cache.match('/')) || (await cache.match(url.pathname, { ignoreSearch: true }));
        if (cached) return cached;
        return new Response(OFFLINE_HTML, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
    })());
    return;
  }

  // 带内容哈希的静态构建产物：cache-first；其余资源交给网络。
  const isHashedAsset = url.pathname.startsWith('/assets/');
  const isAppIcon = url.pathname.startsWith('/icons/');
  const isManifest = url.pathname === '/manifest.webmanifest';
  const isFavicon = url.pathname === '/favicon.ico';

  // 漫画图片 / 大文件流（非图标）绝不缓存，避免撑爆 iOS Safari 配额。
  if (!isHashedAsset && !isAppIcon && !isManifest && !isFavicon) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) {
      if (isHashedAsset) return cached;
      // manifest / 图标：后台刷新（stale-while-revalidate）。
      event.waitUntil(fetch(request).then((response) => {
        if (isCacheableResponse(response)) return cache.put(request, response.clone());
        return undefined;
      }).catch(() => undefined));
      return cached;
    }
    try {
      const response = await fetch(request);
      if (isCacheableResponse(response)) {
        cache.put(request, response.clone()).catch(() => undefined);
      }
      return response;
    } catch {
      return cached || Response.error();
    }
  })());
});
