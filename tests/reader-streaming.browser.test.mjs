import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { build } from 'vite'

const fixturePath = 'tests/fixtures/reader-streaming.html'
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWioAAAAASUVORK5CYII=', 'base64')
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png' }

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  if (process.platform === 'win32') {
    return [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ].find(existsSync)
  }
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return 'chromium'
}

async function eventually(check, message, attempts = 240) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await check()) return
    await delay(50)
  }
  assert.fail(message)
}

function fixtureServer(outDir, requests) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname.startsWith('/api/')) {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      requests.push({ method: request.method, path: url.pathname + url.search })
      if (url.pathname === '/api/image' && request.method === 'POST') {
        response.writeHead(200, { 'content-type': 'image/png' }).end(pixel)
        return
      }
      if (url.pathname === '/api/image/cover/chapter/11') {
        response.writeHead(200, { 'content-type': 'image/png', 'x-cover-cache': 'stale' }).end(pixel)
        return
      }
      if (url.pathname === '/api/reader/session') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
          code: 200, data: { expiresAt: Date.now() + 3600_000 },
        }))
        return
      }
      if (url.pathname.startsWith('/api/reader/chapter/1/page/')) {
        response.writeHead(200, { 'content-type': 'image/png', etag: '"reader-fixture"' }).end(pixel)
        return
      }
      if (url.pathname.startsWith('/api/reader/chapter/2/page/')) {
        response.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 404, message: 'not found' }))
        return
      }
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, data: null }))
      return
    }
    try {
      const file = resolve(outDir, '.' + decodeURIComponent(url.pathname))
      if (relative(outDir, file).startsWith('..')) return response.writeHead(404).end()
      const content = await readFile(file)
      response.writeHead(200, { 'content-type': mime[extname(file).slice(1)] || 'application/octet-stream' }).end(content)
    } catch {
      response.writeHead(404).end()
    }
  })
}

async function connectDebugger(browser, profile) {
  let debuggerUrl
  await eventually(async () => {
    if (browser.exitCode !== null) assert.fail('Chrome exited before opening its debugger')
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim()
      if (!/^\d+$/.test(port)) return false
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(500) })
      if (!response.ok) return false
      const tabs = await response.json()
      debuggerUrl = tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl
      return Boolean(debuggerUrl)
    } catch { return false }
  }, 'Chrome DevTools did not respond')
  const socket = new WebSocket(debuggerUrl)
  await once(socket, 'open')
  let id = 0
  const pending = new Map()
  const errors = []
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data)
    if (reply.id) {
      const waiter = pending.get(reply.id)
      if (!waiter) return
      pending.delete(reply.id)
      if (reply.error) waiter.reject(new Error(reply.error.message))
      else waiter.resolve(reply.result)
      return
    }
    if (reply.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${reply.params.exceptionDetails.exception?.description || reply.params.exceptionDetails.text}`)
    }
    if (reply.method === 'Runtime.consoleAPICalled' && reply.params.type === 'error') {
      errors.push(`console.error: ${reply.params.args.map(a => a.value ?? a.description ?? '').join(' ')}`)
    }
  })
  const send = (method, params = {}) => new Promise((resolve_, reject) => {
    pending.set(++id, { resolve: resolve_, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
    return reply.result.value
  }
  return { send, evaluate, errors, close: () => socket.close() }
}

test('reader streaming URL, auto DPR bucket, fallback, half crop and prefetch window', { timeout: 120_000 }, async t => {
  const executable = chromePath()
  assert.ok(executable, 'Set CHROME_PATH to Chrome, Chromium, or Edge')
  const temp = await mkdtemp(join(tmpdir(), 'smanga-reader-streaming-'))
  const outDir = join(temp, 'site')
  const profile = join(temp, 'browser')
  const requests = []
  const server = fixtureServer(outDir, requests)
  let browser
  let dbg
  try {
    await build({
      configFile: false,
      logLevel: 'error',
      plugins: [
        {
          name: 'test-router',
          resolveId: id => id === '@/router' ? '\0fixture-router' : undefined,
          load: id => id === '\0fixture-router' ? 'export default { currentRoute: { value: {} }, push() {} }' : undefined,
        },
        vue(),
        Components({ dts: false, resolvers: [ElementPlusResolver()] }),
      ],
      resolve: { alias: { '@': resolve('src') } },
      css: { preprocessorOptions: { less: { additionalData: '@import "@/style/public.less";' } } },
      define: { 'import.meta.env.VITE_APP_PATH': JSON.stringify('/api') },
      build: { target: 'esnext', outDir, rollupOptions: { input: fixturePath }, minify: false },
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    browser = spawn(executable, [
      '--headless', '--disable-gpu', '--no-first-run', '--disable-extensions',
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    dbg = await connectDebugger(browser, profile)
    const { send, evaluate } = dbg
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/${fixturePath}` })
    await eventually(() => evaluate('Boolean(window.__readerFixture)'), 'Reader fixture did not load')

    await t.test('builds token-free streaming URLs with format, width and quality', async () => {
      assert.equal(await evaluate('window.__readerFixture.normalizeBase("http://localhost/api///")'), 'http://localhost/api')
      assert.equal(
        await evaluate('window.__readerFixture.buildUrl(5, 3, { format: "webp", width: 1600, quality: 80, version: "abc" })'),
        'http://localhost/api/reader/chapter/5/page/3?format=webp&width=1600&quality=80&v=abc',
      )
      assert.equal(
        await evaluate('window.__readerFixture.buildUrl(5, 1, { format: "original" })'),
        'http://localhost/api/reader/chapter/5/page/1',
      )
      assert.equal(
        await evaluate('window.__readerFixture.buildUrl(5, 2, { format: "jpeg", width: 1280.4, quality: 75.2 })'),
        'http://localhost/api/reader/chapter/5/page/2?format=jpeg&width=1280&quality=75',
      )
    })

    await t.test('maps viewport width and DPR to the smallest sufficient cache bucket', async () => {
      assert.equal(await evaluate('window.__readerFixture.autoWidth(390, 3)'), 960)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(800, 1)'), 960)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(1280, 1)'), 1280)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(1440, 1)'), 1600)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(1080, 2)'), 2560)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(1440, 2)'), undefined)
      assert.equal(await evaluate('window.__readerFixture.autoWidth(1600, 2)'), undefined)
      assert.deepEqual(
        await evaluate('window.__readerFixture.autoStream(390, 3)'),
        { preference: 'auto', profile: 'original', format: 'webp', width: 960 },
      )
    })

    await t.test('maps half pages to source page and CSS crop side', async () => {
      assert.deepEqual(await evaluate('[1, 2, 3, 4].map(page => ({ source: window.__readerFixture.halfSource(page), crop: window.__readerFixture.halfCrop(page) }))'), [
        { source: 1, crop: 'right' },
        { source: 1, crop: 'left' },
        { source: 2, crop: 'right' },
        { source: 2, crop: 'left' },
      ])
    })

    await t.test('prefetches next 3 and previous 1 with abort on page changes', async () => {
      assert.deepEqual(await evaluate('window.__readerFixture.prefetchPages(1, 5, 3, 1)'), [2, 3, 4])
      assert.deepEqual(await evaluate('window.__readerFixture.prefetchPages(3, 5, 3, 1)'), [2, 4, 5])
      assert.deepEqual(await evaluate('window.__readerFixture.prefetchPages(5, 5, 3, 1)'), [4])
      assert.deepEqual(await evaluate('window.__readerFixture.prefetchPages(5, 10, 3, 1)'), [4, 6, 7, 8])
      const run = await evaluate('window.__readerFixture.runPrefetch()')
      assert.deepEqual(run.calls, [
        'page-4', 'page-6', 'page-7', 'page-8',
        'page-5', 'page-7', 'page-8', 'page-9',
      ])
      assert.deepEqual(run.aborts, [
        'page-4', 'page-6', 'page-7', 'page-8',
        'page-5', 'page-7', 'page-8', 'page-9',
      ])
    })

    await t.test('renders native streaming img, CSS half crop and watermark without tokens', async () => {
      await evaluate('window.__readerFixture.setQuality("auto")')
      await evaluate('window.__readerFixture.setReaderImage({ chapterId: 1, page: 1, file: "chapter-1/page-1.png", crop: "left" })')
      await eventually(async () => {
        const state = await evaluate(`(() => {
          const img = document.querySelector('.reader-page-image__img')
          return img ? { complete: img.complete, width: img.naturalWidth } : null
        })()`)
        return Boolean(state?.complete && state?.width > 0)
      }, 'Streaming image did not load')
      const info = await evaluate(`(() => {
        const root = document.querySelector('.reader-page-image')
        const img = root.querySelector('.reader-page-image__img')
        return {
          className: root.className,
          src: img.getAttribute('src') || '',
          objectPosition: getComputedStyle(img).objectPosition,
          aspectRatio: root.style.aspectRatio,
          watermark: root.querySelector('.rpi-watermark')?.textContent || '',
          error: Boolean(root.querySelector('.rpi-error')),
        }
      })()`)
      assert.match(info.className, /is-crop-left/)
      assert.match(info.src, /\/api\/reader\/chapter\/1\/page\/1\?format=webp&width=1600/)
      assert.ok(!info.src.includes('token'))
      assert.equal(info.objectPosition, '0% 50%')
      assert.match(info.aspectRatio, /^0\.5(?:\s*\/\s*1)?$/)
      assert.match(info.watermark, /宇宙漫画/)
      assert.equal(info.error, false)
    })

    await t.test('falls back WebP to JPEG then legacy Blob without breaking the page', async () => {
      await evaluate('window.__readerFixture.setQuality("auto")')
      await evaluate('window.__readerFixture.setReaderImage({ chapterId: 2, page: 1, file: "chapter-2/page-1.png", crop: "" })')
      await eventually(async () => {
        const state = await evaluate(`(() => {
          const img = document.querySelector('.reader-page-image__img')
          return img ? { complete: img.complete, width: img.naturalWidth, src: img.getAttribute('src') || '' } : null
        })()`)
        return Boolean(state?.complete && state?.width > 0 && state.src.startsWith('blob:'))
      }, 'Legacy Blob fallback did not load')
      const info = await evaluate(`(() => {
        const root = document.querySelector('.reader-page-image')
        const img = root.querySelector('.reader-page-image__img')
        return { src: img.getAttribute('src') || '', error: Boolean(root.querySelector('.rpi-error')), srcAttr: img.getAttribute('src') }
      })()`)
      assert.ok(info.src.startsWith('blob:'))
      assert.ok(!info.srcAttr.includes('/api/reader/'))
      assert.equal(info.error, false)
      const chapterTwo = requests.filter(r => r.path.startsWith('/api/reader/chapter/2/page/1'))
      assert.ok(chapterTwo.some(r => r.path.includes('format=webp')), 'WebP attempt missing')
      assert.ok(chapterTwo.some(r => r.path.includes('format=jpeg')), 'JPEG fallback attempt missing')
      assert.ok(requests.some(r => r.method === 'POST' && r.path === '/api/image'), 'Legacy /api/image fallback missing')
      assert.ok(requests.every(r => !r.path.includes('token')), 'Reader/image URLs must not contain login token')
    })

    await t.test('keeps the newest legacy URL decodable with unlimited and tiny cache limits', async () => {
      const results = await evaluate(`(async () => {
        const { imageApi, imageCache, setImageCacheLimit } = window.__readerFixture
        const results = []
        for (const limit of [0, 1, 0.5]) {
          imageCache.clear()
          setImageCacheLimit(limit)
          const load = async page => {
            const url = await imageApi.chapter_img('page-' + page + '.png', page, 2, 1, 'original')
            const img = new Image()
            img.src = url
            await img.decode()
            return url
          }
          const first = await load(1)
          const second = await load(2)
          const firstStillLive = await fetch(first).then(() => true, () => false)
          results.push({
            limit, firstStillLive, size: imageCache.order.length,
            secondCached: second === await load(2),
            firstReused: first === await load(1),
          })
        }
        return results
      })()`)
      assert.deepEqual(results, [
        { limit: 0, firstStillLive: true, size: 2, secondCached: true, firstReused: true },
        { limit: 1, firstStillLive: false, size: 1, secondCached: true, firstReused: false },
        { limit: 0.5, firstStillLive: false, size: 1, secondCached: true, firstReused: false },
      ])
    })

    await t.test('bounds temporary Blob URLs without reusing stale or uncached responses', async () => {
      const result = await evaluate(`(async () => {
        const { imageApi, imageCache, setImageCacheLimit } = window.__readerFixture
        imageCache.clear()
        setImageCacheLimit(0)
        const urls = []
        for (let i = 0; i < 4; i++) {
          urls.push(await imageApi.chapter_img('legacy.png', 1, 2, 1))
          urls.push(await imageApi.get({ file: 'uncached.png', saveCache: false }))
          urls.push(await imageApi.getCover({ kind: 'chapter', id: 11 }))
        }
        const canFetch = url => fetch(url).then(() => true, () => false)
        const live = await Promise.all(urls.map(canFetch))
        imageCache.clear()
        const cleared = await Promise.all(urls.map(canFetch))
        return { distinct: new Set(urls).size, blobs: urls.every(u => u.startsWith('blob:')), live, cleared }
      })()`)
      assert.equal(result.distinct, 12)
      assert.equal(result.blobs, true)
      assert.deepEqual(result.live, [...Array(4).fill(false), ...Array(8).fill(true)])
      assert.ok(result.cleared.every(live => !live))
    })
    assert.deepEqual(dbg.errors, [])
  } finally {
    dbg?.close()
    if (browser?.pid && browser.exitCode === null) {
      const done = once(browser, 'close')
      browser.kill()
      await Promise.race([done, delay(1000)])
    }
    if (server.listening) {
      const closed = new Promise(resolve => server.close(resolve))
      server.closeAllConnections()
      await Promise.race([closed, delay(1000)])
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 5 })
  }
})
