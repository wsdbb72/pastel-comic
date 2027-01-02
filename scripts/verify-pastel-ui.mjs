import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { deflateSync } from 'node:zlib'

const ROOT = resolve('.')
const DIST = resolve(ROOT, 'dist/docker')
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ? resolve(process.env.SCREENSHOT_DIR) : ''
const VIEWPORTS = [
  [1920, 1080, 'light'],
  [1440, 900, 'light'],
  [1280, 720, 'light'],
  [1280, 800, 'light'],
  [768, 1024, 'light'],
  [820, 1180, 'light'],
  [1180, 820, 'light'],
  [1024, 1366, 'light'],
  [1366, 1024, 'light'],
  [390, 844, 'light'],
  [360, 800, 'light'],
  [1440, 900, 'dark'],
  [390, 844, 'dark'],
]

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  if (process.platform === 'win32') {
    return ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
  }
  return 'chromium'
}

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i]
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}
function makePng(width, height, top, bottom) {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < width; x++) {
      const t = y / Math.max(1, height - 1)
      for (let c = 0; c < 3; c++) raw[row + 1 + x * 3 + c] = Math.round(top[c] * (1 - t) + bottom[c] * t)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

const coverPng = makePng(120, 180, [102, 137, 245], [242, 139, 184])

const media = [
  { mediaId: 1, mediaName: '漫画·完结精选合集', mediaPath: '/manga/shounen', mediaCover: 'media-1.png', browseType: 'flow', updateTime: '2026-12-20 10:00:00', mangaCount: 24 },
  { mediaId: 2, mediaName: '漫画·连载中每日更新', mediaPath: '/manga/shoujo', mediaCover: 'media-2.png', browseType: 'single', updateTime: '2026-12-18 09:00:00', mangaCount: 18 },
  { mediaId: 3, mediaName: '治愈日常', mediaPath: '/manga/iyashi', mediaCover: '', browseType: 'double', updateTime: '2026-12-12 08:00:00', mangaCount: 12 },
]
const latest = Array.from({ length: 36 }, (_, i) => {
  const id = i + 1
  return {
    mangaId: id, mediaId: (i % 3) + 1, mangaName: `星之轨迹 ${id}`,
    mangaCover: `cover-${id}.png`, chapterCount: 12 + id,
    updateTime: '2026-12-20 12:00:00', unWatched: id % 5,
    chapterName: `第 ${id} 话`,
  }
})
const continueList = latest.slice(0, 6).map((item, i) => ({
  ...item, chapterId: 100 + i + 1, chapterName: `第 ${i + 3} 话`, page: i + 2,
  count: 24, finish: 0,
}))
const searchList = latest.slice(0, 12).map(item => ({ ...item, author: `作者 ${item.mangaId}` }))
const tags = [
  { tagId: 1, tagName: '校园', tagColor: '#6689F5', mangaCount: 12, readCount: 30 },
  { tagId: 2, tagName: '奇幻', tagColor: '#A78BFA', mangaCount: 9, readCount: 21 },
  { tagId: 3, tagName: '日常', tagColor: '#F28BB8', mangaCount: 7, readCount: 15 },
]

const mime = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css',
  png: 'image/png', svg: 'image/svg+xml', json: 'application/json', ico: 'image/x-icon',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
}

function jsonResponse(response, data, status = 200) {
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ code: status, data }))
}

function mockApi(request, response, url) {
  const endpoint = url.pathname.replace(/^\/api\//, '')
  if (endpoint.startsWith('image')) {
    response.writeHead(200, { 'content-type': 'image/png' }).end(coverPng)
    return
  }
  if (endpoint === 'deploy/status') return jsonResponse(response, { sql: { deploy: 1 } })
  if (endpoint === 'client-user-config') return jsonResponse(response, { tagFilterMatchMode: 'union' })
  if (endpoint === 'user-config') return jsonResponse(response, { userConfig: {} })
  if (endpoint === 'media') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: media, count: media.length }))
    return
  }
  if (endpoint === 'manga') {
    const mediaId = Number(url.searchParams.get('mediaId') || 1)
    const item = media.find(m => m.mediaId === mediaId) || media[0]
    const list = latest.filter(x => Number(x.mediaId) === mediaId)
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      code: 200, list, count: item.mangaCount, mediaName: item.mediaName,
    }))
    return
  }
  if (endpoint === 'latest/progress') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: continueList, count: continueList.length }))
    return
  }
  if (endpoint === 'latest') {
    const page = Number(url.searchParams.get('page') || 1)
    const size = Math.min(36, Number(url.searchParams.get('pageSize') || 12))
    const start = (page - 1) * size
    const list = latest.slice(start, start + size)
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list, count: latest.length }))
    return
  }
  if (endpoint === 'chart-count') {
    return jsonResponse(response, { mangaCount: 1280, chapterCount: 34210, mangaWeekAdd: 12, chapterWeekAdd: 86, readToday: 6, readThisWeek: 37 })
  }
  if (endpoint === 'chart-ranking') {
    return jsonResponse(response, latest.slice(0, 10).map((item, index) => ({ ...item, mangaId: item.mangaId, mangaName: item.mangaName, count: 1000 - index * 30, readerCount: 8 - (index % 5), readCount: 1000 - index * 30, collectCount: Math.max(1, 6 - index), heat: 1200 - index * 80 })))
  }
  if (endpoint === 'collect') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: [], count: 0 }))
    return
  }
  if (endpoint === 'collect-manga') {
    const list = latest.slice(0, 10).map((item, index) => ({ ...item, collectId: 500 + index, collectType: 'manga' }))
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list, count: list.length }))
    return
  }
  if (endpoint === 'collect-chapter') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: [], count: 0 }))
    return
  }
  if (endpoint === 'search-mangas') {
    const q = url.searchParams.get('searchText') || ''
    const list = searchList.filter(item => !q || item.mangaName.includes(q) || String(item.author).includes(q))
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list, count: list.length }))
    return
  }
  if (endpoint === 'search-chapters') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: [], count: 0 }))
    return
  }
  if (endpoint === 'history') {
    const list = continueList.map((item, i) => ({ ...item, createTime: new Date(Date.now() - i * 3600_000).toISOString() }))
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list, count: list.length }))
    return
  }
  if (endpoint === 'bookmark') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: [], count: 0 }))
    return
  }
  if (endpoint === 'tag') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: tags, count: tags.length }))
    return
  }
  if (endpoint === 'tags-manga') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: latest.slice(0, 12), count: 12 }))
    return
  }
  if (endpoint.startsWith('collect-')) {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list: [], count: 0 }))
    return
  }
  return jsonResponse(response, null)
}

async function startServer() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    if (url.pathname.startsWith('/api/')) {
      request.resume()
      mockApi(request, response, url)
      return
    }
    if (url.pathname === '/favicon.ico') {
      response.writeHead(204).end()
      return
    }
    try {
      const path = decodeURIComponent(url.pathname)
      const file = resolve(DIST, '.' + path)
      if (!file.startsWith(DIST)) return response.writeHead(404).end()
      const content = await readFile(file)
      response.writeHead(200, { 'content-type': mime[extname(file).slice(1)] || 'application/octet-stream' }).end(content)
    } catch {
      try {
        const html = await readFile(join(DIST, 'index.html'))
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html)
      } catch {
        response.writeHead(404).end()
      }
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return server
}

async function eventually(check, message, attempts = 200) {
  for (let i = 0; i < attempts; i++) {
    if (await check()) return
    await delay(50)
  }
  throw new Error(message)
}

async function connectDebugger(browser, profile) {
  let port = ''
  await eventually(async () => {
    if (browser.exitCode !== null) throw new Error('Chrome exited before opening devtools')
    try {
      port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
      return Boolean(port)
    } catch { return false }
  }, 'DevTools port did not open')
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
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
    if (reply.method === 'Log.entryAdded' && reply.params.entry.level === 'error') {
      errors.push(`log: ${reply.params.entry.text}`)
    }
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
    return reply.result.value
  }
  return { send, evaluate, errors, close: () => socket.close() }
}

function readPngDims(file) {
  const buf = readFileSync(file)
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file}: invalid PNG signature`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] }
}

function verifyPwaArtifacts() {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8')
  assert.ok(html.includes('viewport-fit=cover'), 'index.html: viewport-fit=cover missing')
  assert.ok(html.includes('rel="manifest"') && html.includes('/manifest.webmanifest'), 'index.html: manifest link missing')
  assert.ok(html.includes('rel="apple-touch-icon"') && html.includes('/icons/apple-touch-icon.png'), 'index.html: apple-touch-icon missing')
  assert.ok(html.includes('name="apple-mobile-web-app-capable"') && html.includes('content="yes"'), 'index.html: apple-mobile-web-app-capable missing')
  assert.ok(html.includes('name="mobile-web-app-capable"'), 'index.html: mobile-web-app-capable missing')
  assert.ok(html.includes('name="apple-mobile-web-app-title"') && html.includes('宇宙漫画'), 'index.html: apple-mobile-web-app-title missing')
  assert.ok(html.includes('name="apple-mobile-web-app-status-bar-style"'), 'index.html: status-bar-style missing')
  assert.ok(html.includes('prefers-color-scheme: light') && html.includes('prefers-color-scheme: dark'), 'index.html: theme-color media meta missing')

  const manifestPath = join(DIST, 'manifest.webmanifest')
  assert.ok(existsSync(manifestPath), 'dist: manifest.webmanifest missing')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(manifest.name, '宇宙漫画 · Pastel Comic')
  assert.equal(manifest.short_name, '宇宙漫画')
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.scope, '/')
  assert.equal(manifest.id, '/')
  assert.equal(manifest.display, 'standalone')
  assert.deepEqual(manifest.display_override, ['standalone'])
  assert.equal(manifest.theme_color, '#6689F5')
  assert.equal(manifest.background_color, '#F6F5FC')
  assert.equal(manifest.lang, 'zh-CN')
  assert.equal(manifest.icons.length, 3)
  assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'))

  const swPath = join(DIST, 'sw.js')
  assert.ok(existsSync(swPath), 'dist: sw.js missing')
  const sw = readFileSync(swPath, 'utf8')
  assert.ok(sw.includes("startsWith('/api/')"), 'sw.js: API exclusion boundary missing')
  assert.ok(sw.includes("request.method !== 'GET'"), 'sw.js: non-GET boundary missing')
  assert.ok(sw.includes('self.skipWaiting') && sw.includes('caches.keys()'), 'sw.js: lifecycle handling missing')

  const expectedIcons = [
    ['icons/icon-192.png', 192],
    ['icons/icon-512.png', 512],
    ['icons/icon-maskable-512.png', 512],
    ['icons/apple-touch-icon.png', 180],
  ]
  for (const [rel, size] of expectedIcons) {
    const file = join(DIST, rel)
    assert.ok(existsSync(file), `dist: ${rel} missing`)
    const dims = readPngDims(file)
    assert.equal(dims.width, size, `${rel}: width ${dims.width} != ${size}`)
    assert.equal(dims.height, size, `${rel}: height ${dims.height} != ${size}`)
    if (rel.includes('apple-touch-icon')) assert.equal(dims.colorType, 2, `${rel}: apple touch icon must be opaque RGB PNG`)
  }
}

async function main() {
  assert.ok(existsSync(join(DIST, 'index.html')), 'Run vite build --mode docker first')
  verifyPwaArtifacts()
  const executable = chromePath()
  assert.ok(executable && existsSync(executable), 'Chrome executable not found')
  if (SCREENSHOT_DIR) await mkdir(SCREENSHOT_DIR, { recursive: true })
  const server = await startServer()
  const base = `http://127.0.0.1:${server.address().port}`
  const temp = await mkdtemp(join(tmpdir(), 'smanga-pastel-ui-'))
  const profile = join(temp, 'browser')
  const browser = spawn(executable, [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-extensions',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' })
  let dbg
  const results = []
  try {
    dbg = await connectDebugger(browser, profile)
    const { send, evaluate, errors } = dbg
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Log.enable')
    const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 768,
    })
    const captureScreenshot = async (filename) => {
      if (!SCREENSHOT_DIR) return
      const shot = await send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
        captureBeyondViewport: false,
      })
      await writeFile(join(SCREENSHOT_DIR, filename), Buffer.from(shot.data, 'base64'))
    }
    const navigate = async (path, waitSelector, timeoutAttempts = 240) => {
      await send('Page.navigate', { url: base + path })
      await eventually(async () => {
        try {
          return await evaluate(`(() => {
            const el = document.querySelector(${JSON.stringify(waitSelector)})
            return Boolean(el && el.getBoundingClientRect().width > 0)
          })()`)
        } catch { return false }
      }, `${path} did not render ${waitSelector}`, timeoutAttempts)
      await delay(450)
    }

    const routeContentAudit = async (label) => {
      const report = await evaluate(`(() => {
        const host = document.querySelector('.sa-main-inner') || document.querySelector('.sa-mobile-main')
        if (!host) return { missing: true }
        const root = host.firstElementChild
        const rect = root?.getBoundingClientRect()
        return {
          missing: false,
          tag: root?.tagName || '',
          htmlLength: host.innerHTML.length,
          textLength: (host.innerText || '').trim().length,
          width: rect?.width || 0,
          height: rect?.height || 0,
          url: location.pathname + location.search,
        }
      })()`)
      assert.equal(report.missing, false, `${label}: main content host missing`)
      assert.ok(report.tag && report.tag !== 'SCRIPT' && report.tag !== 'STYLE' && report.tag !== 'TEMPLATE', `${label}: no rendered route element (${report.tag})`)
      assert.ok(report.htmlLength > 100, `${label}: route DOM content too small (${report.htmlLength})`)
      assert.ok(report.textLength > 0, `${label}: route text content empty at ${report.url}`)
      assert.ok(report.width > 0 || report.height > 0, `${label}: route content has zero size`)
      return report
    }

    const goHistory = async (delta, label, timeoutAttempts = 240) => {
      const history = await send('Page.getNavigationHistory')
      const target = history.entries[history.currentIndex + delta]
      assert.ok(target, `${label}: history entry ${delta} missing`)
      await send('Page.navigateToHistoryEntry', { entryId: target.id })
      const expected = (() => {
        const url = new URL(target.url)
        return url.origin === new URL(base).origin ? url.pathname + url.search : target.url
      })()
      await eventually(async () => {
        try {
          return await evaluate(`(() => {
            const current = location.pathname + location.search
            if (current !== ${JSON.stringify(expected)}) return false
            const host = document.querySelector('.sa-main-inner') || document.querySelector('.sa-mobile-main')
            const root = host?.firstElementChild
            if (!host || !root || root.tagName === 'SCRIPT' || root.tagName === 'STYLE') return false
            const rect = root.getBoundingClientRect()
            return host.innerHTML.length > 100 && (host.innerText || '').trim().length > 0 && (rect.width > 0 || rect.height > 0)
          })()`)
        } catch { return false }
      }, `${label}: blank page after history ${delta > 0 ? 'forward' : 'back'}`, timeoutAttempts)
      await delay(200)
      return routeContentAudit(label)
    }

    const spaHistoryAudit = async (label, mobile) => {
      if (mobile) {
        const clicked = await evaluate(`(() => {
          const btn = [...document.querySelectorAll('.sa-mobile-nav-bar .sa-nav-item')].find(el => (el.textContent || '').includes('历史'))
          if (!btn) return false
          btn.click()
          return true
        })()`)
        assert.equal(clicked, true, `${label}: mobile SPA navigation trigger missing`)
        await eventually(() => evaluate(`location.pathname === '/history'`), `${label}: mobile SPA navigation failed`)
      } else {
        const clicked = await evaluate(`(() => {
          const link = [...document.querySelectorAll('.sa-sidebar a')].find(el => el.getAttribute('href') === '/media')
          if (!link) return false
          link.click()
          return true
        })()`)
        assert.equal(clicked, true, `${label}: desktop SPA navigation trigger missing`)
        await eventually(() => evaluate(`location.pathname === '/media'`), `${label}: desktop SPA navigation failed`)
      }
      await delay(180)
      await routeContentAudit(`${label} SPA target`)
      await goHistory(-1, `${label} goBack`)
      await goHistory(+1, `${label} goForward`)
      await goHistory(-1, `${label} goBack again`)
      await delay(120)
    }

    const dragSidebarHandle = async (delta, label) => {
      const start = await evaluate(`(() => {
        const sidebar = document.querySelector('.sa-sidebar')
        const handle = sidebar?.querySelector('.sa-resize-handle')
        if (!sidebar || !handle) return null
        const h = handle.getBoundingClientRect()
        const s = sidebar.getBoundingClientRect()
        const label = sidebar.querySelector('.sa-media-item .sa-nav-label')
        return { x: h.left + h.width / 2, y: h.top + h.height / 2, width: s.width, labelWidth: label?.clientWidth || 0 }
      })()`)
      assert.ok(start, `${label}: sidebar resize handle missing`)
      const endX = start.x + delta
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: start.x, y: start.y, button: 'left', buttons: 1, clickCount: 1 })
      await delay(30)
      const steps = 4
      for (let i = 1; i <= steps; i++) {
        await send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: start.x + (endX - start.x) * i / steps,
          y: start.y,
          buttons: 1,
        })
        await delay(18)
      }
      const dragging = await evaluate(`(() => {
        const sidebar = document.querySelector('.sa-sidebar')
        const rootStyle = getComputedStyle(document.documentElement)
        const sidebarStyle = sidebar ? getComputedStyle(sidebar) : null
        return {
          classOn: document.documentElement.classList.contains('sa-sidebar-resizing'),
          userSelect: rootStyle.userSelect || rootStyle.webkitUserSelect || '',
          width: sidebar?.getBoundingClientRect().width || 0,
          transitionDuration: sidebarStyle?.transitionDuration || '',
          isResizing: Boolean(sidebar?.classList.contains('is-resizing')),
        }
      })()`)
      assert.equal(dragging.classOn, true, `${label}: drag did not disable text selection`)
      assert.equal(dragging.isResizing, true, `${label}: drag state class missing`)
      assert.ok(dragging.userSelect.includes('none'), `${label}: user-select not disabled while dragging (${dragging.userSelect})`)
      assert.ok(Math.abs(dragging.width - start.width) > 0.5, `${label}: sidebar width did not update during drag`)
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: endX, y: start.y, button: 'left', buttons: 0, clickCount: 1 })
      await delay(220)
      const after = await evaluate(`(() => {
        const sidebar = document.querySelector('.sa-sidebar')
        const body = document.querySelector('.sa-body')
        const s = sidebar.getBoundingClientRect()
        const b = body.getBoundingClientRect()
        const label = sidebar.querySelector('.sa-media-item .sa-nav-label')
        return {
          width: s.width,
          right: s.right,
          bodyLeft: b.left,
          labelWidth: label?.clientWidth || 0,
          classOn: document.documentElement.classList.contains('sa-sidebar-resizing'),
          isResizing: sidebar.classList.contains('is-resizing'),
          stored: localStorage.getItem('pastel-comic-sidebar-width'),
        }
      })()`)
      assert.equal(after.classOn, false, `${label}: resizing class leaked after release`)
      assert.equal(after.isResizing, false, `${label}: resizing state leaked after release`)
      assert.ok(Math.abs(after.bodyLeft - after.right) <= 1, `${label}: main content misaligned after resize (${after.bodyLeft} vs ${after.right})`)
      assert.equal(after.stored, String(Math.round(after.width)), `${label}: sidebar width not persisted (${after.stored} vs ${after.width})`)
      return { ...after, labelWidthBefore: start.labelWidth }
    }

    const overflowAudit = async (label) => {
      const report = await evaluate(`(() => {
        const doc = document.documentElement
        const body = document.body
        const scrollers = [...document.querySelectorAll('.sa-main, .sa-mobile-main, .sa-search-body, .sa-mine-sheet')]
          .filter(el => el.getClientRects().length)
          .map(el => ({ cls: el.className, over: el.scrollWidth - el.clientWidth }))
        const images = [...document.querySelectorAll('img, svg')].filter(el => el.getClientRects().length)
        const distorted = []
        const inverted = []
        for (const el of images) {
          const style = getComputedStyle(el)
          if (/invert|hue-rotate\\(180/.test(style.filter)) inverted.push(el.className || el.tagName)
          if (el.tagName === 'IMG' && style.objectFit === 'fill' && el.naturalWidth > 1 && el.naturalHeight > 1) {
            const rect = el.getBoundingClientRect()
            const natural = el.naturalWidth / el.naturalHeight
            const rendered = rect.width / rect.height
            if (Math.abs(natural - rendered) / natural > 0.15) distorted.push({ src: el.src.slice(-30), natural, rendered })
          }
        }
        const covers = [...document.querySelectorAll('.pa-manga-cover')].slice(0, 6).map(el => {
          const r = el.getBoundingClientRect()
          return r.height ? r.width / r.height : 0
        })
        return {
          docOverflow: doc.scrollWidth - doc.clientWidth,
          bodyOverflow: body.scrollWidth - body.clientWidth,
          scrollers,
          distorted,
          inverted,
          covers,
        }
      })()`)
      assert.ok(report.docOverflow <= 1, `${label}: document horizontal overflow ${report.docOverflow}px`)
      assert.ok(report.bodyOverflow <= 1, `${label}: body horizontal overflow ${report.bodyOverflow}px`)
      for (const item of report.scrollers) assert.ok(item.over <= 1, `${label}: ${item.cls} horizontal overflow ${item.over}px`)
      assert.deepEqual(report.distorted, [], `${label}: distorted images`)
      assert.deepEqual(report.inverted, [], `${label}: inverted images/svg`)
      return report
    }

    const mobileNavAudit = async (label) => {
      const report = await evaluate(`(() => {
        const nav = document.querySelector('.sa-mobile-nav-bar')
        const main = document.querySelector('.sa-mobile-main')
        if (!nav || !main) return { missing: true }
        const navRect = nav.getBoundingClientRect()
        const items = [...nav.querySelectorAll('.sa-nav-item')].map(el => {
          const r = el.getBoundingClientRect()
          return { w: r.width, h: r.height, label: el.textContent.trim() }
        })
        const mainStyle = getComputedStyle(main)
        const paddingBottom = parseFloat(mainStyle.paddingBottom) || 0
        return {
          missing: false,
          navBottom: navRect.bottom,
          navTop: navRect.top,
          navHeight: navRect.height,
          innerHeight,
          items,
          paddingBottom,
          mainScrollable: main.scrollHeight > main.clientHeight
        }
      })()`)
      assert.equal(report.missing, false, `${label}: missing mobile nav/main`)
      const resizeHandles = await evaluate(`document.querySelectorAll('.sa-resize-handle').length`)
      assert.equal(resizeHandles, 0, `${label}: desktop resize handle leaked into mobile layout`)
      assert.ok(report.items.length === 5, `${label}: expected 5 tabs, got ${report.items.length}`)
      for (const item of report.items) {
        assert.ok(item.w >= 44 && item.h >= 44, `${label}: tab ${item.label} touch area ${item.w}x${item.h}`)
      }
      assert.ok(report.navBottom <= report.innerHeight + 1, `${label}: nav overflows viewport bottom`)
      assert.ok(report.navHeight >= 48 && report.navHeight <= 90, `${label}: nav height ${report.navHeight}`)
      assert.ok(report.paddingBottom >= report.navHeight - 4, `${label}: main padding-bottom ${report.paddingBottom} < nav ${report.navHeight}`)
      // 滚到底部检查最后内容不被底栏遮挡
      const covered = await evaluate(`(() => {
        const main = document.querySelector('.sa-mobile-main')
        const nav = document.querySelector('.sa-mobile-nav-bar')
        if (!main || !nav) return false
        const root = main.firstElementChild
        if (!root) return false
        main.scrollTop = main.scrollHeight
        const blocks = [...root.children].filter(el => el.getBoundingClientRect().height > 0)
        const last = blocks[blocks.length - 1]
        if (!last) return false
        const lastRect = last.getBoundingClientRect()
        const navRect = nav.getBoundingClientRect()
        return lastRect.bottom > navRect.top + 2
      })()`)
      assert.equal(covered, false, `${label}: bottom navigation covers page content`)
    }

    const desktopLayoutAudit = async (label, expectWidth) => {
      const report = await evaluate(`(() => {
        const sidebar = document.querySelector('.sa-sidebar')
        const topbar = document.querySelector('.sa-topbar')
        const main = document.querySelector('.sa-main')
        if (!sidebar || !topbar || !main) return { missing: true }
        const s = sidebar.getBoundingClientRect()
        const t = topbar.getBoundingClientRect()
        const user = sidebar.querySelector('.sa-user')
        const u = user ? user.getBoundingClientRect() : null
        const mediaItems = document.querySelectorAll('.sa-sidebar .sa-media-item').length
        const subtitle = document.querySelector('.sa-sidebar .sa-logo-text small')?.textContent.trim() || ''
        const handle = sidebar.querySelector('.sa-resize-handle')
        const hs = handle ? handle.getBoundingClientRect() : null
        const hcs = handle ? getComputedStyle(handle) : null
        const mediaRows = [...sidebar.querySelectorAll('.sa-media-item')].map(el => {
          const label = el.querySelector('.sa-nav-label')?.getBoundingClientRect()
          const icon = el.querySelector('.sa-nav-icon')?.getBoundingClientRect()
          const count = el.querySelector('.sa-nav-count')?.getBoundingClientRect()
          return {
            title: el.getAttribute('title') || '',
            text: (el.querySelector('.sa-nav-label')?.textContent || '').trim(),
            labelWidth: label?.width || 0,
            iconWidth: icon?.width || 0,
            countWidth: count?.width || 0,
          }
        })
        return {
          missing: false,
          sidebarWidth: s.width,
          topbarHeight: t.height,
          mediaItems,
          subtitle,
          innerHeight,
          sidebarTop: s.top,
          sidebarBottom: s.bottom,
          userBottom: u ? u.bottom : null,
          handle: handle && hs ? {
            role: handle.getAttribute('role'),
            orientation: handle.getAttribute('aria-orientation'),
            cursor: hcs.cursor,
            width: hs.width,
            height: hs.height,
          } : null,
          mediaRows,
        }
      })()`)
      assert.equal(report.missing, false, `${label}: desktop layout regions missing`)
      assert.ok(Math.abs(report.sidebarWidth - 200) <= 1, `${label}: sidebar width ${report.sidebarWidth}`)
      assert.ok(Math.abs(report.topbarHeight - 64) <= 1, `${label}: topbar height ${report.topbarHeight}`)
      assert.ok(report.mediaItems >= 3, `${label}: sidebar dynamic media list empty (${report.mediaItems})`)
      assert.equal(report.subtitle, 'Pastel Comic', `${label}: sidebar brand subtitle changed (${report.subtitle})`)
      assert.ok(report.sidebarTop >= -1 && report.sidebarBottom <= report.innerHeight + 1, `${label}: sidebar overflows viewport (${report.sidebarTop}..${report.sidebarBottom} vs ${report.innerHeight})`)
      assert.ok(report.userBottom !== null && report.userBottom <= report.innerHeight - 8, `${label}: sidebar user card clipped (${report.userBottom} vs ${report.innerHeight})`)
      assert.ok(report.handle, `${label}: sidebar resize handle missing`)
      assert.equal(report.handle.role, 'separator', `${label}: resize handle role ${report.handle.role}`)
      assert.equal(report.handle.orientation, 'vertical', `${label}: resize handle orientation ${report.handle.orientation}`)
      assert.equal(report.handle.cursor, 'col-resize', `${label}: resize handle cursor ${report.handle.cursor}`)
      assert.ok(report.handle.width >= 4 && report.handle.width <= 12 && report.handle.height > 100, `${label}: resize handle size ${report.handle.width}x${report.handle.height}`)
      for (const row of report.mediaRows) {
        assert.ok(row.title && row.title === row.text, `${label}: dynamic media title missing/mismatch (${row.title} vs ${row.text})`)
        assert.ok(row.labelWidth > 20, `${label}: dynamic media label squeezed (${row.labelWidth})`)
        assert.ok(row.iconWidth >= 18, `${label}: dynamic media icon squeezed (${row.iconWidth})`)
        assert.ok(row.countWidth > 0, `${label}: dynamic media count badge squeezed (${row.countWidth})`)
      }
      const longMedia = report.mediaRows.find(row => row.title.length > 8)
      assert.ok(longMedia, `${label}: expected long dynamic media name fixture`)
    }

    const homeAudit = async (label, width) => {
      await eventually(
        () => evaluate(`(() => {
          const img = document.querySelector('.pa-hero-slide.is-active img.pa-hero-bg')
          return Boolean(img && img.complete && img.naturalWidth > 0)
        })()`),
        `${label}: active hero background image not loaded`,
        160,
      )
      const report = await evaluate(`(() => {
        const hero = document.querySelector('.pa-hero')
        const h = hero?.getBoundingClientRect()
        const style = hero ? getComputedStyle(hero) : null
        const active = document.querySelector('.pa-hero-slide.is-active')
        const title = active?.querySelector('.pa-hero-content h1')?.textContent.trim()
        const chips = [...(active?.querySelectorAll('.pa-hero-chip') || [])].map(el => el.textContent.trim()).filter(Boolean)
        const coverCard = active?.querySelector('.pa-hero-cover-card')
        const coverRect = coverCard?.getBoundingClientRect()
        const prevArrowRect = document.querySelector('.pa-hero-arrow.is-prev')?.getBoundingClientRect()
        const nextArrowRect = document.querySelector('.pa-hero-arrow.is-next')?.getBoundingClientRect()
        const coverInner = coverCard?.querySelector('.t-cover')
        const coverImg = coverCard?.querySelector('img.pa-hero-cover-img')
        const brandSub = document.querySelector('.sa-sidebar .sa-logo-text small')?.textContent.trim()
          || document.querySelector('.sa-mobile-brand-sub')?.textContent.trim() || ''
        const bgEl = active?.querySelector('.pa-hero-bg')
        const bgStyle = bgEl ? getComputedStyle(bgEl) : null
        const bgImg = active?.querySelector('img.pa-hero-bg')
        const blurLayers = [...(active?.querySelectorAll('.pa-hero-blur') || [])].map(el => {
          const cs = getComputedStyle(el)
          return {
            backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
            mask: cs.maskImage || cs.webkitMaskImage || '',
          }
        })
        const cards = [...document.querySelectorAll('.pa-manga-grid .pa-manga-card')].slice(0, 12).map(el => {
          const r = el.getBoundingClientRect()
          return { top: Math.round(r.top), left: r.left, width: r.width }
        })
        const columns = new Set(cards.filter(c => c.top === cards[0]?.top).map(c => Math.round(c.left))).size
        const todayCard = document.querySelector('.pa-today-card')
        const tr = todayCard?.getBoundingClientRect()
        const todayTitle = todayCard?.querySelector('.pa-today-info strong')
        const ttr = todayTitle?.getBoundingClientRect()
        return {
          heroHeight: h?.height, heroLeft: h?.left, heroRight: h?.right, heroBottom: h?.bottom, radius: style?.borderRadius, title, chips, columns,
          todayCard: tr ? { top: tr.top, left: tr.left, right: tr.right, bottom: tr.bottom, width: tr.width, height: tr.height } : null,
          todayTitle: todayTitle && ttr ? {
            text: (todayTitle.textContent || '').trim(),
            width: ttr.width,
            height: ttr.height,
            clientWidth: todayTitle.clientWidth,
            scrollWidth: todayTitle.scrollWidth,
          } : null,
          prevArrow: prevArrowRect ? { left: prevArrowRect.left, right: prevArrowRect.right, top: prevArrowRect.top, bottom: prevArrowRect.bottom } : null,
          nextArrow: nextArrowRect ? { left: nextArrowRect.left, right: nextArrowRect.right, top: nextArrowRect.top, bottom: nextArrowRect.bottom } : null,
          cards: document.querySelectorAll('.pa-manga-grid .pa-manga-card').length,
          dots: document.querySelectorAll('.pa-hero-dots button').length,
          dotsBackdrop: document.querySelector('.pa-hero-dots') ? (getComputedStyle(document.querySelector('.pa-hero-dots')).backdropFilter || '') : '',
          arrows: document.querySelectorAll('.pa-hero-arrow').length,
          brandSub,
          mediaPills: document.querySelectorAll('.pa-category-bar .pa-pill').length,
          cover: coverRect ? {
            w: coverRect.width,
            h: coverRect.height,
            left: coverRect.left,
            right: coverRect.right,
            hasCover: Boolean(coverInner),
            coverImgLoaded: Boolean(coverImg && coverImg.complete && coverImg.naturalWidth > 0),
          } : null,
          bgFit: bgStyle?.objectFit || '', bgImg: Boolean(bgImg),
          bgImgLoaded: bgImg ? (bgImg.complete && bgImg.naturalWidth > 0) : false,
          blurLayers,
          activeIndex: [...document.querySelectorAll('.pa-hero-slide')].findIndex(el => el.classList.contains('is-active')),
          slideCount: document.querySelectorAll('.pa-hero-slide').length,
        }
      })()`)
      assert.ok(report.title && report.title.length > 0, `${label}: hero title missing`)
      assert.notEqual(report.title, '欢迎来到宇宙漫画', `${label}: expected real manga slides, got fallback`)
      // 新版紧凑 Hero 仅保留标题 + 元信息胶囊 + 操作按钮，简介改为可选
      assert.ok(report.chips.length >= 2, `${label}: expected author/media/chapter chips, got ${report.chips.length}`)
      assert.ok(report.dots >= 2 && report.dots <= 6, `${label}: expected 2-6 carousel dots, got ${report.dots}`)
      assert.equal(report.arrows, 2, `${label}: expected prev/next arrows`)
      assert.ok(report.dotsBackdrop.includes('blur('), `${label}: glass dots missing backdrop-filter (${report.dotsBackdrop})`)
      assert.ok(report.cover && report.cover.hasCover, `${label}: hero cover card missing`)
      assert.ok(report.cover.coverImgLoaded, `${label}: hero right cover image not loaded`)
      assert.ok(Math.abs(report.cover.w / report.cover.h - 2 / 3) < 0.03, `${label}: hero cover ratio ${report.cover.w / report.cover.h}`)
      assert.equal(report.brandSub, 'Pastel Comic', `${label}: brand English subtitle changed (${report.brandSub})`)
      assert.ok(report.mediaPills >= 4, `${label}: dynamic media category pills missing (${report.mediaPills})`)
      assert.ok(report.bgImg && report.bgImgLoaded, `${label}: hero background cover image not loaded`)
      assert.equal(report.bgFit, 'cover', `${label}: hero background object-fit ${report.bgFit}`)
      assert.ok(report.blurLayers.length >= 3, `${label}: expected progressive blur layers, got ${report.blurLayers.length}`)
      for (const layer of report.blurLayers) {
        assert.ok(layer.backdrop.includes('blur('), `${label}: blur layer missing backdrop-filter (${layer.backdrop})`)
        assert.ok(layer.mask.includes('gradient'), `${label}: blur layer missing mask-image gradient (${layer.mask})`)
      }
      const blurValues = report.blurLayers.map(l => Number((l.backdrop.match(/blur\(([\d.]+)px\)/) || [])[1] || 0))
      assert.ok(blurValues.some(v => v >= 20), `${label}: expected heavy blur layer >=20px, got ${blurValues.join(',')}`)
      assert.ok(blurValues.some(v => v > 0 && v <= 6), `${label}: expected light blur layer <=6px, got ${blurValues.join(',')}`)
      if (width >= 1800) assert.ok(report.columns >= 6, `${label}: expected 6-7 columns, got ${report.columns}`)
      else if (width >= 1440) assert.ok(report.columns >= 5, `${label}: expected 5-6 columns, got ${report.columns}`)
      else if (width >= 1280) assert.ok(report.columns >= 4, `${label}: expected 4-5 columns, got ${report.columns}`)
      else if (width >= 768) assert.ok(report.columns >= 3, `${label}: expected 3-4 columns, got ${report.columns}`)
      else assert.equal(report.columns, 2, `${label}: expected two columns on mobile, got ${report.columns}`)
      if (width >= 1280) {
        assert.ok(report.heroHeight >= 340 && report.heroHeight <= 390, `${label}: desktop hero height ${report.heroHeight}`)
      } else if (width >= 1100) {
        assert.ok(report.heroHeight >= 300 && report.heroHeight <= 320, `${label}: small desktop hero height ${report.heroHeight}`)
      } else if (width >= 768) {
        assert.ok(report.heroHeight >= 250 && report.heroHeight <= 270, `${label}: tablet hero height ${report.heroHeight}`)
      } else {
        assert.ok(report.heroHeight >= 215 && report.heroHeight <= 240, `${label}: mobile hero height ${report.heroHeight}`)
      }
      if (width >= 768) {
        assert.ok(report.radius === '20px' || report.radius === '22px', `${label}: desktop hero radius ${report.radius}`)
        assert.ok(report.prevArrow && report.nextArrow, `${label}: hero arrows missing`)
        // 翻页键位于 Banner 左右边缘对称居中，且右箭头在封面右侧、不重叠
        assert.ok(report.prevArrow.left - report.heroLeft <= 24, `${label}: prev arrow not at hero left edge (${report.prevArrow.left - report.heroLeft})`)
        assert.ok(report.heroRight - report.nextArrow.right <= 24, `${label}: next arrow not at hero right edge (${report.heroRight - report.nextArrow.right})`)
        assert.ok(report.nextArrow.left > report.cover.right + 8, `${label}: next arrow should be right of cover (arrow ${report.nextArrow.left} vs cover ${report.cover.right})`)
        assert.ok(Math.abs((report.prevArrow.top + report.prevArrow.bottom) / 2 - (report.nextArrow.top + report.nextArrow.bottom) / 2) <= 2, `${label}: hero arrows not vertically aligned`)
      } else {
        assert.ok(report.radius === '16px' || report.radius === '18px' || report.radius === '20px', `${label}: mobile hero radius ${report.radius}`)
      }
      assert.ok(report.todayCard && report.todayCard.width > 0 && report.todayCard.height > 0, `${label}: today card missing`)
      assert.ok(report.todayTitle && report.todayTitle.text.length > 0, `${label}: today pick title missing`)
      assert.ok(report.todayTitle.width >= 36 && report.todayTitle.height >= 12, `${label}: today pick title squeezed (${report.todayTitle.width}x${report.todayTitle.height})`)
      if (width < 1100) {
        assert.ok(report.todayCard.top >= report.heroBottom - 1, `${label}: today card should stack below hero (${report.todayCard.top} < ${report.heroBottom})`)
      } else {
        assert.ok(report.todayCard.left >= report.heroRight - 1, `${label}: today card should sit right of hero on desktop`)
      }
      assert.ok(report.cards > 0, `${label}: no manga cards rendered`)
      return report
    }

    const readHeroState = () => evaluate(`(() => {
      const hero = document.querySelector('.pa-hero')
      if (!hero) return { missing: true }
      const slides = [...hero.querySelectorAll('.pa-hero-slide')]
      const active = hero.querySelector('.pa-hero-slide.is-active')
      const leaving = hero.querySelector('.pa-hero-slide.is-leaving')
      const dots = [...hero.querySelectorAll('.pa-hero-dots button')]
      const activeDot = dots.findIndex(btn => btn.classList.contains('active'))
      const activeComp = active ? getComputedStyle(active) : null
      const leavingComp = leaving ? getComputedStyle(leaving) : null
      const peer = hero.querySelector('.pa-hero-slide.is-drag-peer')
      const peerComp = peer ? getComputedStyle(peer) : null
      const dotWidths = dots.map(btn => btn.getBoundingClientRect().width)
      const heroRect = hero.getBoundingClientRect()
      return {
        missing: false,
        slideCount: slides.length,
        activeIndex: slides.indexOf(active),
        activeCount: slides.filter(el => el.classList.contains('is-active')).length,
        leavingIndex: leaving ? slides.indexOf(leaving) : -1,
        animating: hero.classList.contains('is-animating'),
        dragging: hero.classList.contains('is-dragging'),
        snapping: hero.classList.contains('is-snapping'),
        peerCount: hero.querySelectorAll('.pa-hero-slide.is-drag-peer').length,
        activeTransform: activeComp?.transform || '',
        peerTransform: peerComp?.transform || '',
        dir: hero.dataset.heroDir || '',
        animName: activeComp?.animationName || '',
        leaveAnimName: leavingComp?.animationName || '',
        animDuration: activeComp?.animationDuration || '',
        transitionDuration: activeComp?.transitionDuration || '',
        touchAction: getComputedStyle(hero).touchAction || '',
        dotsCount: dots.length,
        dotActive: activeDot,
        dotWidths,
        heroWidth: heroRect.width,
        center: { x: heroRect.left + heroRect.width / 2, y: heroRect.top + heroRect.height / 2 },
      }
    })()`)

    const heroPointerStart = async (useTouch, x, y) => {
      if (useTouch) {
        await send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y, id: 1, radiusX: 1, radiusY: 1, force: 1 }],
        })
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
      }
      await delay(24)
    }
    const heroPointerMove = async (useTouch, x, y) => {
      if (useTouch) {
        await send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y, id: 1, radiusX: 1, radiusY: 1, force: 1 }],
        })
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 1 })
      }
      await delay(14)
    }
    const heroPointerEnd = async (useTouch, x, y) => {
      if (useTouch) {
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
      }
    }
    const dragHeroOnce = async (useTouch, dx, dy = 0) => {
      const before = await readHeroState()
      const { x, y } = before.center
      await heroPointerStart(useTouch, x, y)
      const steps = 6
      for (let i = 1; i <= steps; i++) {
        await heroPointerMove(useTouch, x + (dx * i) / steps, y + (dy * i) / steps)
      }
      await delay(16)
      const during = await readHeroState()
      await heroPointerEnd(useTouch, x + dx, y + dy)
      await delay(32)
      const after = await readHeroState()
      return { before, during, after, x, y }
    }

    const bannerAudit = async (label, mobile) => {
      await eventually(async () => {
        try {
          return await evaluate(`(() => {
            const slides = document.querySelectorAll('.pa-hero .pa-hero-slide')
            return slides.length >= 2 && Boolean(document.querySelector('.pa-hero-slide.is-active'))
          })()`)
        } catch { return false }
      }, `${label}: banner slides did not render`, 260)
      await delay(420)
      errors.length = 0
      let state = await readHeroState()
      assert.equal(state.missing, false, `${label}: hero missing`)
      assert.ok(state.slideCount >= 2, `${label}: need >=2 hero slides, got ${state.slideCount}`)
      assert.equal(state.activeCount, 1, `${label}: expected one active hero slide`)
      assert.equal(state.dotsCount, state.slideCount, `${label}: dots count mismatch`)
      assert.ok(state.touchAction.includes('pan-y'), `${label}: hero touch-action missing pan-y (${state.touchAction})`)
      assert.ok(state.dotActive >= 0, `${label}: no active hero dot`)
      const inactiveDot = state.dotWidths.find((w, i) => i !== state.dotActive) || 0
      assert.ok((state.dotWidths[state.dotActive] || 0) > inactiveDot + 3, `${label}: active dot not stretched`)

      if (state.activeIndex !== 0) {
        await evaluate(`document.querySelectorAll('.pa-hero-dots button')[0]?.click()`)
        await delay(720)
        state = await readHeroState()
      }
      const ensureIndex = async (index) => {
        const current = await readHeroState()
        if (current.activeIndex === index) return current
        await evaluate(`document.querySelectorAll('.pa-hero-dots button')[${index}]?.click()`)
        await delay(720)
        return readHeroState()
      }

      if (!mobile) {
        // 下一张：旧项向左滑出 + 新项从右滑入
        await evaluate(`document.querySelector('.pa-hero-arrow.is-next')?.click()`)
        await delay(36)
        let nextState = await readHeroState()
        assert.equal(nextState.dir, 'next', `${label}: next arrow dir ${nextState.dir}`)
        assert.equal(nextState.animating, true, `${label}: next arrow missing is-animating`)
        assert.equal(nextState.activeIndex, 1, `${label}: next arrow activeIndex ${nextState.activeIndex}`)
        assert.equal(nextState.leavingIndex, 0, `${label}: next arrow leavingIndex ${nextState.leavingIndex}`)
        assert.ok(nextState.animName.includes('pa-hero-enter-next'), `${label}: next enter animation ${nextState.animName}`)
        assert.ok(nextState.leaveAnimName.includes('pa-hero-leave-next'), `${label}: next leave animation ${nextState.leaveAnimName}`)
        assert.ok(nextState.animDuration !== '0s', `${label}: next animation has zero duration`)
        await delay(720)
        nextState = await readHeroState()
        assert.equal(nextState.animating, false, `${label}: next animation state leaked`)
        assert.equal(nextState.leavingIndex, -1, `${label}: leaving slide not cleared`)
        assert.equal(nextState.activeIndex, 1, `${label}: next arrow settled at ${nextState.activeIndex}`)

        // 上一张：方向相反
        await evaluate(`document.querySelector('.pa-hero-arrow.is-prev')?.click()`)
        await delay(36)
        let prevState = await readHeroState()
        assert.equal(prevState.dir, 'prev', `${label}: prev arrow dir ${prevState.dir}`)
        assert.equal(prevState.animating, true, `${label}: prev arrow missing is-animating`)
        assert.equal(prevState.activeIndex, 0, `${label}: prev arrow activeIndex ${prevState.activeIndex}`)
        assert.equal(prevState.leavingIndex, 1, `${label}: prev arrow leavingIndex ${prevState.leavingIndex}`)
        assert.ok(prevState.animName.includes('pa-hero-enter-prev'), `${label}: prev enter animation ${prevState.animName}`)
        assert.ok(prevState.leaveAnimName.includes('pa-hero-leave-prev'), `${label}: prev leave animation ${prevState.leaveAnimName}`)
        await delay(720)
        prevState = await readHeroState()
        assert.equal(prevState.animating, false, `${label}: prev animation state leaked`)
        assert.equal(prevState.activeIndex, 0, `${label}: prev arrow settled at ${prevState.activeIndex}`)
      }

      // 指示点切换 + 激活态伸展
      const dotIndex = 1
      await evaluate(`document.querySelectorAll('.pa-hero-dots button')[${dotIndex}]?.click()`)
      await delay(36)
      let dotState = await readHeroState()
      assert.equal(dotState.activeIndex, dotIndex, `${label}: dot switch activeIndex ${dotState.activeIndex}`)
      assert.equal(dotState.animating, true, `${label}: dot switch missing animation state`)
      assert.equal(dotState.dir, 'next', `${label}: dot switch dir ${dotState.dir}`)
      assert.ok(dotState.animName.includes('pa-hero-enter-next'), `${label}: dot switch animation ${dotState.animName}`)
      await delay(720)
      dotState = await readHeroState()
      const dotActiveWidth = dotState.dotWidths[dotState.dotActive] || 0
      const dotInactiveWidth = dotState.dotWidths.find((w, i) => i !== dotState.dotActive) || 0
      assert.equal(dotState.animating, false, `${label}: dot animation state leaked`)
      assert.ok(dotActiveWidth > dotInactiveWidth + 3, `${label}: dot active not stretched (${dotActiveWidth} vs ${dotInactiveWidth})`)

      // 拖拽切换（横向跟手 + 越过阈值）：下一张
      await ensureIndex(0)
      const beforeDrag = await readHeroState()
      const dragDx = -Math.min(Math.max(120, beforeDrag.heroWidth * 0.34), 180)
      const pan = await dragHeroOnce(mobile, dragDx, 0)
      assert.equal(pan.during.dragging, true, `${label}: drag missing is-dragging during move`)
      assert.equal(pan.during.peerCount, 1, `${label}: drag peer slide missing during move`)
      assert.equal(pan.during.animating, false, `${label}: drag should not animate during move`)
      assert.ok(pan.during.activeIndex === pan.before.activeIndex, `${label}: active slid during drag`)
      assert.ok(pan.during.activeTransform && pan.during.activeTransform !== 'none', `${label}: active drag transform invalid (${pan.during.activeTransform})`)
      assert.ok(pan.during.peerTransform && pan.during.peerTransform !== 'none', `${label}: peer drag transform invalid (${pan.during.peerTransform})`)
      assert.ok(pan.after.activeIndex === (pan.before.activeIndex + 1) % pan.before.slideCount, `${label}: drag did not advance slide (${pan.before.activeIndex} -> ${pan.after.activeIndex})`)
      assert.equal(pan.after.dir, 'next', `${label}: drag advance dir ${pan.after.dir}`)
      assert.equal(pan.after.animating, true, `${label}: drag advance missing is-animating`)
      assert.equal(pan.after.dragging, false, `${label}: drag state leaked after release`)
      assert.ok(pan.after.animName.includes('pa-hero-enter-next'), `${label}: drag advance enter animation ${pan.after.animName}`)
      assert.ok(pan.after.leaveAnimName.includes('pa-hero-leave-next'), `${label}: drag advance leave animation ${pan.after.leaveAnimName}`)
      await delay(720)
      let settled = await readHeroState()
      assert.equal(settled.animating, false, `${label}: drag animation state leaked`)

      // 小幅拖拽未达阈值 -> 回弹且不切换
      const beforeSmall = await readHeroState()
      const small = await dragHeroOnce(mobile, 20, 0)
      assert.equal(small.during.dragging, true, `${label}: small drag missing drag state`)
      assert.equal(small.after.activeIndex, beforeSmall.activeIndex, `${label}: small drag wrongly changed slide`)
      assert.equal(small.after.animating, false, `${label}: small drag started slide transition`)
      assert.equal(small.after.snapping, true, `${label}: small drag missing snap-back state`)
      await delay(540)
      settled = await readHeroState()
      assert.equal(settled.snapping, false, `${label}: snap-back state leaked`)
      assert.equal(settled.activeIndex, beforeSmall.activeIndex, `${label}: snap-back changed active slide`)

      // 纵向手势方向锁：不进入横向拖拽、不切页
      const beforeVertical = await readHeroState()
      const vertical = await dragHeroOnce(mobile, 4, 42)
      assert.equal(vertical.during.dragging, false, `${label}: vertical gesture wrongly entered horizontal drag`)
      assert.equal(vertical.during.peerCount, 0, `${label}: vertical gesture rendered drag peer`)
      assert.equal(vertical.after.activeIndex, beforeVertical.activeIndex, `${label}: vertical gesture switched slide`)
      assert.equal(vertical.after.animating, false, `${label}: vertical gesture triggered animation`)

      // prefers-reduced-motion：过渡时长被压缩
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      await delay(30)
      const reduced = await readHeroState()
      assert.ok(reduced.transitionDuration === '0.001s' || reduced.transitionDuration === '1ms', `${label}: reduced-motion transition ${reduced.transitionDuration}`)
      await send('Emulation.setEmulatedMedia', { features: [] })
      await delay(30)
      assert.deepEqual(errors, [], `${label}: console/runtime errors:\n${errors.join('\n')}`)
      results.push(`${label}: PASS`)
      console.log(`✓ ${label}`)
    }

    const continueRailAudit = async (label) => {
      await eventually(async () => {
        try {
          return await evaluate(`document.querySelectorAll('.pa-continue-grid > *').length >= 2`)
        } catch { return false }
      }, `${label}: continue-reading items not ready`, 260)
      await delay(160)
      const report = await evaluate(`(() => {
        const grid = document.querySelector('.pa-continue-grid')
        if (!grid) return { missing: true }
        const cs = getComputedStyle(grid)
        const gr = grid.getBoundingClientRect()
        const items = [...grid.children]
        const rects = items.map(el => el.getBoundingClientRect())
        const covers = items.map(el => {
          const cover = el.querySelector('.t-continue-item__cover')
          const r = cover?.getBoundingClientRect()
          return r ? { w: r.width, h: r.height } : null
        })
        const titles = items.map(el => (el.querySelector('.t-continue-item__title')?.textContent || '').trim())
        return {
          missing: false,
          display: cs.display,
          flexWrap: cs.flexWrap,
          flexDirection: cs.flexDirection,
          overflowX: cs.overflowX,
          overflowY: cs.overflowY,
          scrollSnapType: cs.scrollSnapType || cs.webkitScrollSnapType || '',
          webkitOverflowScrolling: cs.webkitOverflowScrolling || '',
          scrollbarWidth: cs.scrollbarWidth || '',
          clientWidth: grid.clientWidth,
          scrollWidth: grid.scrollWidth,
          rectWidth: gr.width,
          itemCount: items.length,
          tops: rects.map(r => Math.round(r.top)),
          heights: rects.map(r => Math.round(r.height)),
          widths: rects.map(r => Math.round(r.width)),
          covers,
          hasTitles: titles.every(Boolean),
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          bodyOverflow: document.body.scrollWidth - document.body.clientWidth,
          sectionOverflow: (() => {
            const section = grid.closest('.pa-section')
            return section ? section.scrollWidth - section.clientWidth : 0
          })(),
        }
      })()`)
      assert.equal(report.missing, false, `${label}: continue grid missing`)
      assert.equal(report.display, 'flex', `${label}: continue grid display ${report.display}`)
      assert.equal(report.flexWrap, 'nowrap', `${label}: continue grid flex-wrap ${report.flexWrap}`)
      assert.equal(report.flexDirection, 'row', `${label}: continue grid direction ${report.flexDirection}`)
      assert.ok(report.overflowX === 'auto' || report.overflowX === 'scroll', `${label}: continue grid overflow-x ${report.overflowX}`)
      assert.ok(report.scrollSnapType.includes('x'), `${label}: continue grid snap type ${report.scrollSnapType}`)
      assert.ok(report.webkitOverflowScrolling === 'touch' || report.webkitOverflowScrolling === '', `${label}: continue grid momentum scrolling invalid (${report.webkitOverflowScrolling})`)
      assert.ok(report.scrollbarWidth === 'none' || report.scrollbarWidth === '', `${label}: continue grid scrollbar visible (${report.scrollbarWidth})`)
      assert.ok(report.itemCount >= 2, `${label}: continue grid items ${report.itemCount}`)
      assert.ok(report.scrollWidth > report.clientWidth + 10, `${label}: continue grid not horizontally scrollable (${report.scrollWidth} <= ${report.clientWidth})`)
      for (const top of report.tops) assert.ok(Math.abs(top - report.tops[0]) <= 1, `${label}: continue cards stacked instead of single row (${report.tops.join(',')})`)
      for (const w of report.widths) assert.ok(Math.abs(w - report.rectWidth) <= 1.5, `${label}: continue card width changed (${w} vs ${report.rectWidth})`)
      for (const h of report.heights) assert.ok(Math.abs(h - report.heights[0]) <= 1 && h > 80, `${label}: continue card height mismatch (${report.heights.join(',')})`)
      for (const cover of report.covers) {
        assert.ok(cover, `${label}: continue card cover missing`)
        assert.ok(Math.abs(cover.w - 70) <= 2 && Math.abs(cover.h - 96) <= 2, `${label}: continue card cover size changed (${cover.w}x${cover.h})`)
      }
      assert.equal(report.hasTitles, true, `${label}: continue card titles missing`)
      assert.ok(report.docOverflow <= 1, `${label}: document overflow from continue rail (${report.docOverflow})`)
      assert.ok(report.bodyOverflow <= 1, `${label}: body overflow from continue rail (${report.bodyOverflow})`)
      assert.ok(report.sectionOverflow <= 1, `${label}: continue section overflow (${report.sectionOverflow})`)
      const scrolled = await evaluate(`(() => {
        const grid = document.querySelector('.pa-continue-grid')
        grid.scrollLeft = Math.max(0, grid.scrollWidth - grid.clientWidth)
        return { left: grid.scrollLeft, docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
      })()`)
      assert.ok(scrolled.left > 0, `${label}: continue rail did not scroll horizontally`)
      assert.ok(scrolled.docOverflow <= 1, `${label}: horizontal page scroll appeared after rail scroll`)
      results.push(`${label}: PASS`)
      console.log(`✓ ${label}`)
    }

    const readHeaderState = () => evaluate(`(() => {
      const root = document.documentElement
      const cs = getComputedStyle(root)
      const header = document.querySelector('.sa-mobile-header')
      const topbar = document.querySelector('.sa-topbar')
      const main = document.querySelector('.sa-mobile-main') || document.querySelector('.sa-main')
      const first = header?.querySelector('.sa-menu-toggle, .sa-mobile-brand, .sa-header-actions')
      const brandLogo = header?.querySelector('.sa-mobile-brand-logo')
      const brandText = header?.querySelector('.sa-mobile-brand-text')
      const hr = header?.getBoundingClientRect()
      const mr = main?.getBoundingClientRect()
      const controls = header
        ? [...header.querySelectorAll('.sa-menu-toggle, .sa-header-icon-btn, .sa-header-user-trigger')].map(el => {
          const r = el.getBoundingClientRect()
          const after = getComputedStyle(el, '::after')
          const l = parseFloat(after.left) || 0
          const rr = parseFloat(after.right) || 0
          const t = parseFloat(after.top) || 0
          const b = parseFloat(after.bottom) || 0
          return { w: r.width, h: r.height, hitW: r.width - l - rr, hitH: r.height - t - b, top: r.top }
        })
        : []
      return {
        form: root.dataset.iosForm || '',
        orientation: root.dataset.pcOrientation || '',
        device: root.dataset.pcDevice || '',
        dpr: root.dataset.pcDpr || '',
        standaloneClass: root.classList.contains('is-pwa-standalone'),
        legacyClass: root.classList.contains('pwa-standalone'),
        inlineTop: root.style.getPropertyValue('--pc-header-top-pad'),
        inlineSafe: root.style.getPropertyValue('--pc-safe-top'),
        inlineBar: root.style.getPropertyValue('--pc-header-bar-height'),
        inlineBottom: root.style.getPropertyValue('--pc-header-bottom-pad'),
        inlineTotal: root.style.getPropertyValue('--pc-header-total'),
        headerExists: Boolean(header),
        headerRectTop: hr ? hr.top : null,
        headerHeight: hr ? hr.height : null,
        headerPadTop: header ? parseFloat(getComputedStyle(header).paddingTop) || 0 : 0,
        headerPadBottom: header ? parseFloat(getComputedStyle(header).paddingBottom) || 0 : 0,
        contentTop: first ? first.getBoundingClientRect().top : null,
        brandTop: brandLogo ? brandLogo.getBoundingClientRect().top : null,
        brandBottom: brandLogo ? brandLogo.getBoundingClientRect().bottom : null,
        brandTextBottom: brandText ? brandText.getBoundingClientRect().bottom : null,
        controls,
        mainTop: mr ? mr.top : null,
        mainPadTop: main ? parseFloat(getComputedStyle(main).paddingTop) || 0 : 0,
        topbarTop: topbar ? topbar.getBoundingClientRect().top : null,
        htmlPadTop: parseFloat(cs.paddingTop) || 0,
        docOverflow: root.scrollWidth - root.clientWidth,
        bodyOverflow: document.body.scrollWidth - document.body.clientWidth,
        innerWidth,
        innerHeight,
      }
    })()`)

    const standaloneDeviceAudit = async () => {
      const iphoneUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
      const ipadUA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
      const cases = [
        { name: 'iPhone 灵动岛 竖屏', form: 'iphone-dynamic-island', device: 'iphone', width: 393, height: 852, dpr: 3, safeTop: 59, ua: iphoneUA, platform: 'iPhone', bottom: 34 },
        { name: 'iPhone 灵动岛 横屏', form: 'iphone-dynamic-island', device: 'iphone', width: 852, height: 393, dpr: 3, safeTop: 0, ua: iphoneUA, platform: 'iPhone', bottom: 21 },
        { name: 'iPhone 刘海屏 竖屏', form: 'iphone-notch', device: 'iphone', width: 390, height: 844, dpr: 3, safeTop: 47, ua: iphoneUA, platform: 'iPhone', bottom: 34 },
        { name: 'iPhone 刘海屏 横屏', form: 'iphone-notch', device: 'iphone', width: 844, height: 390, dpr: 3, safeTop: 0, ua: iphoneUA, platform: 'iPhone', bottom: 21 },
        { name: 'iPhone 传统屏 竖屏', form: 'iphone-legacy', device: 'iphone', width: 375, height: 667, dpr: 2, safeTop: 20, ua: iphoneUA, platform: 'iPhone', bottom: 0 },
        { name: 'iPhone 传统屏 横屏', form: 'iphone-legacy', device: 'iphone', width: 667, height: 375, dpr: 2, safeTop: 0, ua: iphoneUA, platform: 'iPhone', bottom: 0 },
        { name: 'iPad mini 竖屏', form: 'ipad-mini', device: 'ipad', width: 744, height: 1133, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
        { name: 'iPad mini 横屏', form: 'ipad-mini', device: 'ipad', width: 1133, height: 744, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
        { name: 'iPad 标准 竖屏', form: 'ipad-standard', device: 'ipad', width: 820, height: 1180, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
        { name: 'iPad 标准 横屏', form: 'ipad-standard', device: 'ipad', width: 1180, height: 820, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
        { name: 'iPad Pro 竖屏', form: 'ipad-pro-13', device: 'ipad', width: 1024, height: 1366, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
        { name: 'iPad Pro 横屏', form: 'ipad-pro-13', device: 'ipad', width: 1366, height: 1024, dpr: 2, safeTop: 24, ua: ipadUA, platform: 'MacIntel', bottom: 20 },
      ]
      let supported = true
      try {
        await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
      } catch {
        supported = false
      }
      if (!supported) {
        console.log('! safe-area-inset override unavailable; skipped standalone device matrix')
        return
      }
      for (const item of cases) {
        const label = `standalone ${item.name}`
        await send('Emulation.setDeviceMetricsOverride', {
          width: item.width, height: item.height, screenWidth: item.width, screenHeight: item.height,
          deviceScaleFactor: item.dpr, mobile: true,
        })
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
        await send('Emulation.setUserAgentOverride', { userAgent: item.ua, platform: item.platform })
        await send('Emulation.setSafeAreaInsetsOverride', {
          insets: { top: item.safeTop, bottom: item.bottom, left: 0, right: 0 },
        })
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] })
        await send('Page.navigate', { url: base + '/?device=' + encodeURIComponent(item.name) })
        await eventually(async () => {
          try {
            return await evaluate(`Boolean(document.querySelector('.sa-mobile-header'))`)
          } catch { return false }
        }, `${label}: mobile layout did not render`, 260)
        // headless CDP 的 display-mode 模拟不稳定：直接标记 pwa-standalone，由运行时模块接管变量刷新
        await evaluate(`document.documentElement.classList.add('pwa-standalone')`)
        await eventually(async () => {
          try {
            return await evaluate(`Boolean(document.documentElement.dataset.iosForm)`)
          } catch { return false }
        }, `${label}: standalone device profile did not apply`, 120)
        await delay(180)
        const report = await readHeaderState()
        const expectedTopPad = item.form === 'iphone-dynamic-island' || item.form === 'iphone-notch'
          ? item.safeTop
          : (item.safeTop > 0 ? item.safeTop : 4)
        assert.equal(report.form, item.form, `${label}: data-ios-form ${report.form}`)
        assert.equal(report.device, item.device, `${label}: data-pc-device ${report.device}`)
        assert.equal(report.orientation, item.width > item.height ? 'landscape' : 'portrait', `${label}: orientation ${report.orientation}`)
        assert.equal(report.standaloneClass, true, `${label}: is-pwa-standalone class missing`)
        assert.equal(report.legacyClass, true, `${label}: pwa-standalone class missing`)
        assert.equal(report.inlineTop, `${expectedTopPad}px`, `${label}: inline top pad ${report.inlineTop} expected ${expectedTopPad}px`)
        assert.equal(report.inlineBar, '34px', `${label}: header bar variable ${report.inlineBar}`)
        assert.equal(report.inlineBottom, '4px', `${label}: header bottom pad variable ${report.inlineBottom}`)
        assert.equal(report.inlineTotal, `${expectedTopPad + 38}px`, `${label}: header total variable ${report.inlineTotal}`)
        assert.equal(report.headerExists, true, `${label}: mobile header missing`)
        assert.ok(Math.abs(report.headerPadTop - expectedTopPad) <= 0.5, `${label}: header padding-top ${report.headerPadTop} expected ${expectedTopPad}`)
        assert.ok(report.headerPadTop >= item.safeTop - 0.5, `${label}: header padding-top ${report.headerPadTop} overlaps safe area ${item.safeTop}`)
        assert.ok(report.headerPadTop <= item.safeTop + 4, `${label}: header padding-top ${report.headerPadTop} wastes space (safe ${item.safeTop})`)
        assert.ok(report.headerPadBottom >= 3.5 && report.headerPadBottom <= 4.5, `${label}: header padding-bottom ${report.headerPadBottom} missing bottom breathing (expected 4)`)
        assert.ok(report.contentTop >= item.safeTop - 0.5, `${label}: header content overlaps status bar (${report.contentTop} < ${item.safeTop})`)
        assert.ok(report.contentTop <= report.headerPadTop + 2.5, `${label}: header content pushed down (${report.contentTop} vs pad ${report.headerPadTop})`)
        assert.ok(report.brandTop >= item.safeTop - 0.5, `${label}: brand overlaps status bar (${report.brandTop} < ${item.safeTop})`)
        assert.ok(report.brandTop <= report.headerPadTop + 4, `${label}: brand still too low (${report.brandTop} vs pad ${report.headerPadTop})`)
        assert.ok(report.headerHeight >= 38 && report.headerHeight <= report.headerPadTop + 39, `${label}: header height ${report.headerHeight}`)
        const headerBottom = report.headerRectTop + report.headerHeight
        const contentCenter = report.headerRectTop + report.headerPadTop + 17
        assert.ok(headerBottom - report.brandBottom >= 5.5, `${label}: brand hugs header bottom edge (gap ${headerBottom - report.brandBottom})`)
        assert.ok(headerBottom - report.brandTextBottom >= 6.5, `${label}: brand text hugs header bottom edge (gap ${headerBottom - report.brandTextBottom})`)
        for (const control of report.controls) {
          assert.ok(control.w >= 33.5 && control.w <= 34.5 && control.h >= 33.5 && control.h <= 34.5, `${label}: header control not compact (${control.w}x${control.h})`)
          assert.ok(control.hitW >= 43.5 && control.hitH >= 43.5, `${label}: header control hit area ${control.hitW}x${control.hitH} < 44`)
          const bottomGap = headerBottom - (control.top + control.h)
          assert.ok(bottomGap >= 3.5 && bottomGap <= 4.5, `${label}: header control bottom gap ${bottomGap} (expected ~4px)`)
          assert.ok(Math.abs(control.top + control.h / 2 - contentCenter) <= 1, `${label}: header control vertically off-center`)
        }
        assert.ok(report.mainTop >= report.headerRectTop + report.headerHeight - 1, `${label}: main overlaps header (${report.mainTop})`)
        assert.ok(report.docOverflow <= 1, `${label}: document overflow ${report.docOverflow}`)
        assert.ok(report.bodyOverflow <= 1, `${label}: body overflow ${report.bodyOverflow}`)
        results.push(`${label}: PASS`)
        console.log(`✓ ${label} (${report.form}, pad ${report.headerPadTop}/${report.headerPadBottom}, bar ${report.inlineBar}, safe ${item.safeTop})`)
      }

      // 普通 Safari 浏览器（非 standalone）不得叠加双倍留白
      const normalCases = [
        { name: 'normal iPhone Safari', width: 390, height: 844, safeTop: 47, ua: iphoneUA, platform: 'iPhone', mobile: true },
        { name: 'normal iPhone Safari no-notch', width: 375, height: 667, safeTop: 0, ua: iphoneUA, platform: 'iPhone', mobile: true },
      ]
      for (const item of normalCases) {
        const label = item.name
        await send('Emulation.setDeviceMetricsOverride', {
          width: item.width, height: item.height, screenWidth: item.width, screenHeight: item.height,
          deviceScaleFactor: 3, mobile: true,
        })
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
        await send('Emulation.setUserAgentOverride', { userAgent: item.ua, platform: item.platform })
        await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: item.safeTop, bottom: 34, left: 0, right: 0 } })
        await send('Emulation.setEmulatedMedia', { features: [] })
        await send('Page.navigate', { url: base + '/?normal=' + encodeURIComponent(item.name) })
        await eventually(async () => {
          try { return await evaluate(`Boolean(document.querySelector('.sa-mobile-header'))`) } catch { return false }
        }, `${label}: mobile header did not render`, 260)
        await delay(180)
        const report = await readHeaderState()
        assert.equal(report.standaloneClass, false, `${label}: standalone class leaked in normal browser`)
        assert.equal(report.legacyClass, false, `${label}: legacy standalone class leaked`)
        assert.equal(report.form, '', `${label}: data-ios-form leaked (${report.form})`)
        assert.equal(report.inlineTop, '', `${label}: inline standalone top pad leaked (${report.inlineTop})`)
        assert.equal(report.inlineSafe, '', `${label}: inline safe top leaked`)
        assert.ok(report.headerPadTop >= item.safeTop && report.headerPadTop <= item.safeTop + (item.safeTop === 0 ? 14 : 8), `${label}: unexpected padding-top ${report.headerPadTop} (safe ${item.safeTop})`)
        assert.ok(report.contentTop >= item.safeTop - 0.5, `${label}: header content overlaps status bar`)
        assert.ok(report.docOverflow <= 1, `${label}: document overflow ${report.docOverflow}`)
        results.push(`${label}: PASS`)
        console.log(`✓ ${label} (pad ${report.headerPadTop}, safe ${item.safeTop})`)
      }
      // 桌面普通浏览器与桌面 PWA standalone 均不得产生额外留白
      for (const standalone of [false, true]) {
        const label = standalone ? 'desktop PWA standalone' : 'desktop normal browser'
        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, screenWidth: 1440, screenHeight: 900, deviceScaleFactor: 1, mobile: false })
        await send('Emulation.setTouchEmulationEnabled', { enabled: false })
        await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', platform: 'MacIntel' })
        await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
        await send('Emulation.setEmulatedMedia', { features: standalone ? [{ name: 'display-mode', value: 'standalone' }] : [] })
        await send('Page.navigate', { url: base + '/?desktop=' + (standalone ? 'standalone' : 'browser') })
        await eventually(async () => {
          try { return await evaluate(`Boolean(document.querySelector('.sa-topbar'))`) } catch { return false }
        }, `${label}: desktop topbar did not render`, 260)
        if (standalone) {
          await evaluate(`document.documentElement.classList.add('pwa-standalone')`)
          await eventually(async () => {
            try { return await evaluate(`document.documentElement.dataset.iosForm === 'desktop'`) } catch { return false }
          }, `${label}: desktop profile did not apply`, 120)
        }
        await delay(160)
        const report = await readHeaderState()
        assert.equal(report.standaloneClass, standalone, `${label}: standalone class state`)
        assert.equal(report.form, standalone ? 'desktop' : '', `${label}: data-ios-form ${report.form}`)
        assert.equal(report.htmlPadTop, 0, `${label}: html extra padding ${report.htmlPadTop}`)
        assert.ok(Math.abs((report.topbarTop ?? 0)) <= 0.5, `${label}: topbar shifted down (${report.topbarTop})`)
        assert.ok(report.docOverflow <= 1, `${label}: document overflow ${report.docOverflow}`)
        results.push(`${label}: PASS`)
        console.log(`✓ ${label} (topbar ${report.topbarTop})`)
      }

      // 恢复默认环境
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
      await send('Emulation.setEmulatedMedia', { features: [] })
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }

    const glassAudit = async (label, mobile, width, themeMode) => {
      const glass = await evaluate(`(() => {
        const pick = (selector, pseudo) => {
          const el = document.querySelector(selector)
          if (!el) return null
          const cs = getComputedStyle(el, pseudo || undefined)
          return {
            backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
            bg: (cs.backgroundImage && cs.backgroundImage !== 'none') ? cs.backgroundImage : (cs.backgroundColor || ''),
            filter: cs.filter || 'none',
            opacity: cs.opacity || '1',
            color: cs.color || '',
          }
        }
        const shellBg = document.querySelector('.pa-shell-bg, .pa-mobile-bg')
        const shellBgStyle = shellBg ? getComputedStyle(shellBg) : null
        const header = document.querySelector('.sa-mobile-header')
        const headerBrand = header?.querySelector('.sa-mobile-brand-name')
        const headerBrandCs = headerBrand ? getComputedStyle(headerBrand) : null
        return {
          shellBg: shellBg ? {
            position: shellBgStyle.position,
            pointerEvents: shellBgStyle.pointerEvents,
            bgImg: shellBgStyle.backgroundImage || '',
          } : null,
          topbar: pick('.sa-topbar'),
          sidebar: pick('.sa-sidebar'),
          today: pick('.pa-today-card'),
          card: pick('.pa-manga-card'),
          mobileHeader: pick('.sa-mobile-header'),
          mobileHeaderBefore: pick('.sa-mobile-header', '::before'),
          mobileHeaderContent: header ? {
            filter: getComputedStyle(header).filter || 'none',
            opacity: headerBrandCs?.opacity || '1',
            brandFilter: headerBrandCs?.filter || 'none',
            brandColor: headerBrandCs?.color || '',
            brandText: (headerBrand?.textContent || '').trim(),
          } : null,
          mobileNav: pick('.sa-mobile-nav-bar'),
        }
      })()`)
      assert.ok(glass.shellBg, `${label}: shell illustration background missing`)
      assert.equal(glass.shellBg.position, 'fixed', `${label}: shell background not fixed`)
      assert.equal(glass.shellBg.pointerEvents, 'none', `${label}: shell background intercepts pointer events`)
      assert.ok(glass.shellBg.bgImg.includes('url('), `${label}: shell background image missing (${glass.shellBg.bgImg})`)
      if (mobile) {
        assert.ok(glass.mobileHeader, `${label}: mobile header missing for glass audit`)
        assert.ok(!glass.mobileHeader.backdrop.includes('blur('), `${label}: header parent must not own backdrop blur (${glass.mobileHeader.backdrop})`)
        assert.ok(glass.mobileHeaderBefore && glass.mobileHeaderBefore.backdrop.includes('blur('), `${label}: header ::before backdrop blur missing`)
        assert.ok(glass.mobileHeaderBefore.bg && glass.mobileHeaderBefore.bg !== 'none', `${label}: header ::before glass background missing`)
        assert.equal(glass.mobileHeaderContent.filter, 'none', `${label}: header filter blur leaked onto content`)
        assert.equal(glass.mobileHeaderContent.brandFilter, 'none', `${label}: brand filter blur leaked onto text`)
        assert.equal(glass.mobileHeaderContent.opacity, '1', `${label}: brand opacity reduced (${glass.mobileHeaderContent.opacity})`)
        assert.equal(glass.mobileHeaderContent.brandText, '宇宙漫画', `${label}: brand text mismatch`)
        const rgb = (glass.mobileHeaderContent.brandColor.match(/\d+/g) || []).map(Number)
        const lum = rgb.length >= 3 ? (rgb[0] + rgb[1] + rgb[2]) / 3 : 0
        if (themeMode === 'dark') assert.ok(lum >= 200, `${label}: dark header brand contrast too low (${glass.mobileHeaderContent.brandColor})`)
        else assert.ok(lum <= 120, `${label}: light header brand contrast too low (${glass.mobileHeaderContent.brandColor})`)
        assert.ok(glass.mobileNav.backdrop.includes('blur('), `${label}: mobile nav missing backdrop-filter`)
        assert.ok(glass.mobileNav.bg && glass.mobileNav.bg !== 'none', `${label}: mobile nav missing glass background`)
      } else {
        const targets = [['topbar', glass.topbar], ['sidebar', glass.sidebar], ['today card', glass.today]]
        for (const [name, item] of targets) {
          assert.ok(item, `${label}: ${name} missing for glass audit`)
          assert.ok(item.backdrop.includes('blur('), `${label}: ${name} missing backdrop-filter (${item.backdrop})`)
          assert.ok(item.bg && item.bg !== 'none', `${label}: ${name} missing glass background`)
        }
      }
      assert.ok(glass.card && glass.card.bg && glass.card.bg !== 'none', `${label}: manga card missing background`)
      if (width <= 1180 || mobile) {
        assert.ok(!glass.card.backdrop.includes('blur('), `${label}: card backdrop blur should be disabled on touch/tablet (${glass.card.backdrop})`)
      }
    }

    for (const [width, height, themeMode] of VIEWPORTS) {
      const mobile = width < 768
      const label = `${width}x${height} ${themeMode}`
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile })
      await send('Page.navigate', { url: base + '/' })
      await eventually(async () => {
        try { return await evaluate('document.readyState === "complete"') } catch { return false }
      }, `${label}: initial load failed`)
      await evaluate(`(() => {
        localStorage.setItem('smanga.server-key', 'verify')
        document.cookie = 'verify-smanga-token=verify-token; path=/'
        document.cookie = 'verify-smanga-role=admin; path=/'
        localStorage.setItem('theme', ${JSON.stringify(themeMode)})
      })()`)
      errors.length = 0

      // useColorTheme/preferences 初始化时只读取一次 localStorage('theme')，
      // 设置后必须完整导航（使用带 query 的 URL 确保同地址也会重新加载文档）以应用深色模式。
      // colorTheme 的实际存储 key 为 STORAGE_KEYS.colorTheme('theme')
      await evaluate(`window.localStorage.setItem('theme', ${JSON.stringify(themeMode)})`)
      await navigate('/?theme=' + themeMode, mobile ? '.style-a-mobile .pa-hero' : '.style-a .pa-hero')
      const rootSelector = mobile ? '.style-a-mobile' : '.style-a'
      const darkPresent = () => evaluate(`Boolean(document.querySelector(${JSON.stringify(rootSelector + '.sa-dark')}))`)
      if (themeMode === 'dark') {
        if (!(await darkPresent())) {
          // 兜底：通过顶栏主题切换按钮切入深色（preferencesStore 写回 'theme'）
          await evaluate(`(() => {
            const btn = document.querySelector('.sa-theme-quick')
              || document.querySelector('.sa-header-actions button[title*="暗色"], .sa-header-actions button[aria-label*="暗色"], .sa-header-actions button[title*="深色"], .sa-header-actions button[aria-label*="深色"]')
            if (btn) btn.click()
            return Boolean(btn)
          })()`)
          await delay(220)
        }
        await eventually(darkPresent, `${label}: dark class missing`)
        const colors = await evaluate(`(() => {
          const root = document.querySelector(${JSON.stringify(rootSelector)})
          const bgLayer = document.querySelector('.pa-shell-bg, .pa-mobile-bg') || root
          const card = document.querySelector('.pa-manga-card, .pa-today-card')
          return {
            bg: getComputedStyle(root).backgroundColor,
            bgImg: getComputedStyle(bgLayer).backgroundImage || '',
            cardBg: card ? (() => { const cs = getComputedStyle(card); return (cs.backgroundImage && cs.backgroundImage !== 'none') ? cs.backgroundImage : cs.backgroundColor })() : ''
          }
        })()`)
        assert.ok(colors.bgImg.includes('url(') || colors.bg === 'rgb(23, 24, 39)', `${label}: dark page bg missing (${colors.bg} / ${colors.bgImg})`)
        assert.ok(colors.cardBg && colors.cardBg !== 'none', `${label}: dark glass card background missing (${colors.cardBg})`)
      } else {
        if (await darkPresent()) {
          await evaluate(`document.querySelector('.sa-theme-quick')?.click()`)
          await delay(200)
        }
        const lightInfo = await evaluate(`(() => {
          const root = document.querySelector(${JSON.stringify(rootSelector)})
          const bgLayer = document.querySelector('.pa-shell-bg, .pa-mobile-bg') || root
          return {
            bg: getComputedStyle(root).backgroundColor,
            bgImg: getComputedStyle(bgLayer).backgroundImage || ''
          }
        })()`)
        assert.ok(lightInfo.bgImg.includes('url(') || lightInfo.bg === 'rgb(246, 245, 252)', `${label}: light page bg missing (${lightInfo.bg} / ${lightInfo.bgImg})`)
      }

      if (!mobile) {
        await desktopLayoutAudit(label + ' home', 200)
        const macReport = await evaluate(`(() => {
          const root = document.documentElement
          root.classList.add('is-macos-client')
          root.style.setProperty('--mac-titlebar-safe-top', '38px')
          const sidebar = document.querySelector('.sa-sidebar')
          const user = sidebar?.querySelector('.sa-user')
          const s = sidebar?.getBoundingClientRect()
          const u = user?.getBoundingClientRect()
          const htmlPad = parseFloat(getComputedStyle(root).paddingTop) || 0
          const logoPad = parseFloat(getComputedStyle(sidebar.querySelector('.sa-logo-wrap')).paddingTop) || 0
          root.classList.remove('is-macos-client')
          root.style.removeProperty('--mac-titlebar-safe-top')
          return s && u ? { innerHeight, htmlPad, logoPad, sidebarTop: s.top, sidebarBottom: s.bottom, userBottom: u.bottom } : null
        })()`)
        assert.ok(macReport, `${label}: macOS client sidebar measurement missing`)
        assert.ok(macReport.htmlPad <= 1, `${label}: macOS class leaks padding onto html (${macReport.htmlPad}px)`)
        assert.ok(macReport.logoPad >= 37, `${label}: macOS logo safe top not applied (${macReport.logoPad}px)`)
        assert.ok(macReport.sidebarTop >= -1 && macReport.sidebarBottom <= macReport.innerHeight + 1, `${label}: macOS sidebar overflows viewport (${macReport.sidebarBottom} > ${macReport.innerHeight})`)
        assert.ok(macReport.userBottom <= macReport.innerHeight - 8, `${label}: macOS sidebar user card clipped (${macReport.userBottom} vs ${macReport.innerHeight})`)
      }
      const homeReport = await homeAudit(label + ' home', width)
      if (width === 820 && height === 1180) assert.equal(homeReport.columns, 3, `${label}: iPad 10.9 portrait expected 3 columns, got ${homeReport.columns}`)
      if (width === 1024 && height === 1366) assert.equal(homeReport.columns, 4, `${label}: iPad 12.9 portrait expected 4 columns, got ${homeReport.columns}`)
      if (width === 1180 && height === 820) assert.equal(homeReport.columns, 4, `${label}: iPad 10.9 landscape expected 4 columns, got ${homeReport.columns}`)
      if (width === 1366 && height === 1024) assert.equal(homeReport.columns, 5, `${label}: iPad 12.9 landscape expected 5 columns, got ${homeReport.columns}`)
      await glassAudit(label + ' home', mobile, width, themeMode)
      await overflowAudit(label + ' home')
      const coverRatios = await evaluate(`[...document.querySelectorAll('.pa-manga-cover')].slice(0, 8).map(el => {
        const r = el.getBoundingClientRect(); return r.height ? r.width / r.height : 0
      })`)
      for (const ratio of coverRatios) assert.ok(ratio >= 0.62 && ratio <= 1.05, `${label}: cover ratio ${ratio}`)
      if (mobile) await mobileNavAudit(label + ' home')
      await spaHistoryAudit(label + ' home', mobile)
      // 截图前重置窗口与所有滚动容器，确保首屏包含顶部 Header 与 Hero Banner
      await evaluate(`(() => {
        window.scrollTo(0, 0)
        const scrollers = new Set([document.scrollingElement, document.documentElement, document.body])
        document.querySelectorAll('*').forEach((el) => {
          if (el && el.scrollTop > 0) scrollers.add(el)
        })
        scrollers.forEach((el) => { if (el) el.scrollTop = 0 })
        return true
      })()`)
      await delay(120)
      if (width === 1440 && height === 900 && themeMode === 'light') await captureScreenshot('desktop-1440-home-light.png')
      if (width === 1440 && height === 900 && themeMode === 'dark') await captureScreenshot('desktop-1440-home-dark.png')
      if (width === 390 && height === 844 && themeMode === 'light') await captureScreenshot('mobile-390-home-light.png')
      if (width === 390 && height === 844 && themeMode === 'dark') await captureScreenshot('mobile-390-home-dark.png')
      await evaluate(`localStorage.getItem('theme') === ${JSON.stringify(themeMode)} ? true : (() => { throw new Error('theme not persisted') })()`)

      // 真实路由 /media 渲染 theme-a/pages/media.vue（根节点 .ta-media）
      await navigate('/media', mobile ? '.style-a-mobile .ta-media' : '.style-a .ta-media')
      await overflowAudit(label + ' media')
      const mediaCards = await evaluate(`document.querySelectorAll('.ta-media-card').length`)
      assert.ok(mediaCards === 3, `${label}: expected 3 media cards, got ${mediaCards}`)
      const coverRatio = await evaluate(`(() => { const el = document.querySelector('.ta-media-cover'); if (!el) return 0; const r = el.getBoundingClientRect(); return r.height ? r.width / r.height : 0 })()`)
      if (width >= 768) assert.ok(coverRatio > 1, `${label}: media cover missing or invalid ratio ${coverRatio}`)
      if (width === 1440 && height === 900 && themeMode === 'light') await captureScreenshot('desktop-1440-media-light.png')
      if (!mobile && width === 1440 && height === 900 && themeMode === 'light') {
        await eventually(() => evaluate(`Boolean(document.querySelector('.sa-sidebar .sa-media-item'))`), `${label}: sidebar media item not ready`)
        await evaluate(`document.querySelector('.sa-sidebar .sa-media-item')?.click()`)
        await eventually(() => evaluate(`/^\\/media\\/\\d+$/.test(location.pathname) && document.querySelectorAll('.t-manga-card, .ta-manga-card').length > 0`), `${label}: media -> manga list SPA navigation failed`)
        await delay(180)
        await routeContentAudit(label + ' manga-list')
        await evaluate(`document.querySelector('.ta-manga-card, .t-manga-card')?.click()`)
        await eventually(() => evaluate(`/^\\/manga\\/\\d+$/.test(location.pathname)`), `${label}: manga list -> detail SPA navigation failed`)
        await delay(220)
        await routeContentAudit(label + ' manga-detail')
        await captureScreenshot('desktop-1440-manga-detail-light.png')
        await goHistory(-1, label + ' detail goBack 1')
        await goHistory(-1, label + ' detail goBack 2')
        await goHistory(+1, label + ' detail goForward 1')
        await goHistory(+1, label + ' detail goForward 2')
      }
      if (mobile) await mobileNavAudit(label + ' media')

      await navigate('/search?q=' + encodeURIComponent('星之轨迹'), mobile ? '.style-a-mobile .search-page' : '.style-a .search-page')
      await overflowAudit(label + ' search')
      await eventually(() => evaluate(`document.querySelectorAll('.search-grid .t-manga-card').length > 0`), `${label}: search results missing`)
      if (mobile) await mobileNavAudit(label + ' search')

      await navigate('/setting/user', mobile ? '.style-a-mobile .setting-page' : '.style-a .setting-page')
      await overflowAudit(label + ' settings')
      if (mobile) await mobileNavAudit(label + ' settings')

      if (mobile) {
        await navigate('/', '.style-a-mobile .pa-hero')
        await evaluate(`document.querySelector('.sa-mobile-search-entry')?.click()`)
        await eventually(() => evaluate(`Boolean(document.querySelector('.sa-search-overlay'))`), `${label}: mobile search overlay did not open`)
        await overflowAudit(label + ' mobile search')
        await evaluate(`(() => { const input = document.querySelector('.sa-search-overlay input'); if (!input) return; input.value = '星'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`)
        await eventually(() => evaluate(`document.querySelectorAll('.sa-search-result').length > 0 || document.querySelectorAll('.sa-search-tag-list .pa-pill').length > 0`), `${label}: mobile realtime search returned nothing`)
        await evaluate(`document.querySelector('.sa-search-cancel')?.click()`)
        await delay(150)
        // 打开「我的」中心
        const mineTab = await evaluate(`(() => {
          const items = [...document.querySelectorAll('.sa-mobile-nav-bar .sa-nav-item')]
          const mine = items.find(el => el.textContent.includes('我的'))
          if (!mine) return false
          mine.click()
          return true
        })()`)
        assert.equal(mineTab, true, `${label}: mine tab missing`)
        await eventually(() => evaluate(`Boolean(document.querySelector('.sa-mine-sheet'))`), `${label}: mine sheet did not open`)
        await overflowAudit(label + ' mine sheet')
        await evaluate(`document.querySelector('.sa-mine-actions .pa-btn--ghost')?.click()`)
      } else if (width === 1440) {
        if (height === 900 && themeMode === 'light') {
          const initial = await evaluate(`(() => {
            const sidebar = document.querySelector('.sa-sidebar')
            const label = sidebar?.querySelector('.sa-media-item .sa-nav-label')
            return { width: sidebar?.getBoundingClientRect().width || 0, labelWidth: label?.clientWidth || 0 }
          })()`)
          assert.ok(Math.abs(initial.width - 200) <= 1, `${label}: initial sidebar width ${initial.width}`)
          const widened = await dragSidebarHandle(140, label + ' resize widen')
          assert.ok(widened.width >= initial.width + 130 && widened.width <= initial.width + 150, `${label}: sidebar drag width ${widened.width}`)
          assert.ok(widened.labelWidth > initial.labelWidth + 80, `${label}: long media name width did not grow (${initial.labelWidth} -> ${widened.labelWidth})`)
          const maxWidth = Math.min(420, Math.floor(width * 0.45))
          const maxed = await dragSidebarHandle(800, label + ' resize max')
          assert.ok(Math.abs(maxed.width - maxWidth) <= 1, `${label}: sidebar max width ${maxed.width} != ${maxWidth}`)
          const minned = await dragSidebarHandle(-900, label + ' resize min')
          assert.ok(Math.abs(minned.width - 200) <= 1, `${label}: sidebar min width ${minned.width}`)
          const persisted = await dragSidebarHandle(120, label + ' resize persist')
          assert.ok(Math.abs(persisted.width - 320) <= 2, `${label}: persisted sidebar width ${persisted.width}`)
          assert.equal(persisted.stored, String(Math.round(persisted.width)), `${label}: persisted localStorage ${persisted.stored}`)
          await send('Page.reload')
          await eventually(() => evaluate(`(() => {
            const host = document.querySelector('.sa-main-inner')
            const sidebar = document.querySelector('.sa-sidebar')
            return Boolean(host && sidebar && host.innerHTML.length > 100 && sidebar.getBoundingClientRect().width > 100)
          })()`), `${label}: reload after sidebar resize failed`, 240)
          await delay(350)
          const restored = await evaluate(`(() => {
            const sidebar = document.querySelector('.sa-sidebar')
            const body = document.querySelector('.sa-body')
            const s = sidebar.getBoundingClientRect()
            const b = body.getBoundingClientRect()
            return { width: s.width, right: s.right, bodyLeft: b.left, stored: localStorage.getItem('pastel-comic-sidebar-width') }
          })()`)
          assert.ok(Math.abs(restored.width - persisted.width) <= 1, `${label}: sidebar width not restored after refresh (${restored.width} vs ${persisted.width})`)
          assert.equal(restored.stored, String(Math.round(persisted.width)), `${label}: sidebar localStorage lost after refresh`)
          assert.ok(Math.abs(restored.bodyLeft - restored.right) <= 1, `${label}: layout misaligned after refresh`)
          await overflowAudit(label + ' resized sidebar')
          await evaluate(`document.querySelector('.sa-resize-handle')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`)
          await eventually(() => evaluate(`Math.abs((document.querySelector('.sa-sidebar')?.getBoundingClientRect().width || 0) - 200) <= 1`), `${label}: double click did not reset sidebar width`)
          await delay(240)
          const reset = await evaluate(`({ width: document.querySelector('.sa-sidebar')?.getBoundingClientRect().width || 0, stored: localStorage.getItem('pastel-comic-sidebar-width') })`)
          assert.ok(Math.abs(reset.width - 200) <= 1, `${label}: sidebar reset width ${reset.width}`)
          assert.equal(reset.stored, '200', `${label}: sidebar reset not persisted (${reset.stored})`)
        }
        // 折叠侧边栏检查 Tooltip(原生 title) 与宽度
        await evaluate(`document.querySelector('.sa-collapse-btn')?.click()`)
        await eventually(() => evaluate(`document.querySelector('.sa-sidebar')?.getBoundingClientRect().width <= 80`), `${label}: sidebar did not collapse`)
        const collapsedHandle = await evaluate(`Boolean(document.querySelector('.sa-sidebar .sa-resize-handle'))`)
        assert.equal(collapsedHandle, false, `${label}: resize handle should be hidden when collapsed`)
        const tooltip = await evaluate(`Boolean(document.querySelector('.sa-sidebar .sa-nav-item')?.getAttribute('title'))`)
        assert.equal(tooltip, true, `${label}: collapsed sidebar missing tooltips`)
        await evaluate(`document.querySelector('.sa-collapse-btn')?.click()`)
        await eventually(() => evaluate(`Math.abs((document.querySelector('.sa-sidebar')?.getBoundingClientRect().width || 0) - 200) <= 1`), `${label}: sidebar did not expand`)
        // 全站搜索快捷键 Ctrl/Cmd+K 聚焦
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'k', code: 'KeyK', modifiers: 4, windowsVirtualKeyCode: 75 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'k', code: 'KeyK', modifiers: 4, windowsVirtualKeyCode: 75 })
        const focused = await evaluate(`document.activeElement === document.querySelector('.sa-search input')`)
        assert.equal(focused, true, `${label}: Ctrl/Cmd+K did not focus global search`)
      }

      // 登录页浅/深色独立验收（首尾分辨率各测一次）
      if ((width === 1440 && themeMode === 'light') || (width === 390 && themeMode === 'light')) {
        await navigate('/login', '.ta-login .ta-login-card')
        await overflowAudit(label + ' login')
        const loginInfo = await evaluate(`(() => {
          const card = document.querySelector('.ta-login-card')
          const cs = getComputedStyle(card)
          const blobs = [...document.querySelectorAll('.ta-aurora-orb')]
          const toggle = document.querySelector('.ta-login-theme')
          const bgLayer = document.querySelector('.ta-login-bg-image')
          return {
            href: document.querySelector('.ta-apk-box a')?.getAttribute('href'),
            logo: Boolean(document.querySelector('.ta-login-logo img[src*="brand-logo"]')),
            title: document.querySelector('.ta-logo-text')?.textContent.trim(),
            subtitle: document.querySelector('.ta-logo-sub')?.textContent.trim() || '',
            radius: cs.borderRadius,
            backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '',
            blobs: blobs.length,
            blobAnimation: blobs[0] ? getComputedStyle(blobs[0]).animationName : '',
            toggleBackdrop: toggle ? (getComputedStyle(toggle).backdropFilter || getComputedStyle(toggle).webkitBackdropFilter || '') : '',
            bgImage: bgLayer ? getComputedStyle(bgLayer).backgroundImage : '',
            rememberChecked: Boolean(document.querySelector('.ta-remember input:checked')),
            eyeToggle: Boolean(document.querySelector('.ta-eye-toggle')),
          }
        })()`)
        assert.equal(loginInfo.href, 'https://github.com/wsdbb72/pastel-comic-client/', `${label}: download link changed`)
        assert.equal(loginInfo.logo, true, `${label}: brand logo missing`)
        assert.equal(loginInfo.title, '宇宙漫画', `${label}: brand title changed`)
        assert.equal(loginInfo.subtitle, 'Pastel Comic', `${label}: login subtitle changed`) 
        assert.equal(loginInfo.radius, '24px', `${label}: login card radius ${loginInfo.radius}`)
        assert.ok(loginInfo.backdrop.includes('blur(28px)'), `${label}: login card backdrop-filter ${loginInfo.backdrop}`)
        assert.ok(loginInfo.backdrop.includes('saturate('), `${label}: login card saturation ${loginInfo.backdrop}`)
        assert.ok(loginInfo.blobs >= 4, `${label}: login aurora orbs missing`)
        assert.ok(loginInfo.blobAnimation.includes('ta-aurora-drift'), `${label}: login aurora animation missing (${loginInfo.blobAnimation})`)
        assert.ok(loginInfo.toggleBackdrop.includes('blur('), `${label}: login theme toggle glass missing`)
        assert.ok(loginInfo.bgImage.includes('login-bg-light'), `${label}: login light background missing (${loginInfo.bgImage})`)
        assert.equal(loginInfo.rememberChecked, true, `${label}: remember login not checked by default`)
        assert.equal(loginInfo.eyeToggle, true, `${label}: password visibility toggle missing`)
        if (width === 1440) await captureScreenshot('desktop-1440-login-light.png')
        else if (width === 390) await captureScreenshot('mobile-390-login-light.png')
        // 登录页主题切换
        await evaluate(`document.querySelector('.ta-login-theme')?.click()`)
        await eventually(() => evaluate(`document.querySelector('.ta-login')?.classList.contains('sa-dark')`), `${label}: login theme toggle failed`)
        await overflowAudit(label + ' login dark')
        if (width === 1440 || width === 390) {
          if (width === 1440) await captureScreenshot('desktop-1440-login-dark.png')
          else await captureScreenshot('mobile-390-login-dark.png')
          const darkLogin = await evaluate(`(() => {
            const root = document.querySelector('.ta-login')
            const card = document.querySelector('.ta-login-card')
            const bgLayer = document.querySelector('.ta-login-bg-image')
            const pickBg = (el) => {
              const cs = getComputedStyle(el)
              return cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor
            }
            return {
              cardBg: pickBg(card),
              rootBg: pickBg(root),
              bgImage: bgLayer ? getComputedStyle(bgLayer).backgroundImage : '',
            }
          })()`)
          assert.ok(darkLogin.cardBg && darkLogin.cardBg !== 'none', `${label}: dark login card background missing`)
          assert.ok(darkLogin.rootBg && darkLogin.rootBg !== 'none', `${label}: dark login background missing`)
          assert.ok(darkLogin.bgImage.includes('login-bg-dark'), `${label}: login dark background missing (${darkLogin.bgImage})`)
        }
        await evaluate(`document.querySelector('.ta-login-theme')?.click()`)
        await delay(120)
      }

      await delay(200)
      assert.deepEqual(errors, [], `${label}: console errors:\n${errors.join('\n')}`)
      results.push(`${width}x${height} ${themeMode}: PASS`)
      console.log(`✓ ${width}x${height} ${themeMode}`)
    }
    // iPhone 灵动岛 / Home Indicator 安全区模拟（standalone 下顶栏抬高、底栏贴底且不遮挡）
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    let safeAreaOverride = true
    try {
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34, left: 0, right: 0 } })
    } catch {
      safeAreaOverride = false
    }
    let standaloneMedia = true
    try {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] })
    } catch {
      standaloneMedia = false
    }
    await send('Page.navigate', { url: base + '/?safearea=1' })
    await eventually(async () => {
      try {
        return await evaluate(`Boolean(document.querySelector('.style-a-mobile .pa-hero'))`)
      } catch { return false }
    }, 'iPhone safe-area page did not render')
    if (safeAreaOverride) {
      await evaluate(`document.documentElement.classList.add('pwa-standalone')`)
      const safeReport = await evaluate(`(() => {
        const header = document.querySelector('.sa-mobile-header')
        const nav = document.querySelector('.sa-mobile-nav-bar')
        const main = document.querySelector('.sa-mobile-main')
        if (!header || !nav || !main) return { missing: true }
        const h = header.getBoundingClientRect()
        const n = nav.getBoundingClientRect()
        const hcs = getComputedStyle(header)
        const first = header.querySelector('.sa-menu-toggle, .sa-mobile-brand, .sa-header-actions')
        return {
          missing: false,
          headerPaddingTop: parseFloat(hcs.paddingTop) || 0,
          headerPaddingBottom: parseFloat(hcs.paddingBottom) || 0,
          headerTop: h.top,
          headerHeight: h.height,
          headerContentTop: first ? first.getBoundingClientRect().top : h.top,
          navTop: n.top,
          navBottom: n.bottom,
          navHeight: n.height,
          navGap: innerHeight - n.bottom,
          mainPaddingBottom: parseFloat(getComputedStyle(main).paddingBottom) || 0,
          navItems: [...nav.querySelectorAll('.sa-nav-item')].map(el => {
            const r = el.getBoundingClientRect()
            return { w: r.width, h: r.height }
          }),
          brandTop: header.querySelector('.sa-mobile-brand-logo')?.getBoundingClientRect().top ?? h.top,
          headerButtons: [...header.querySelectorAll('button')].map(el => {
            const r = el.getBoundingClientRect()
            const after = getComputedStyle(el, '::after')
            const l = parseFloat(after.left) || 0
            const rr = parseFloat(after.right) || 0
            const t = parseFloat(after.top) || 0
            const b = parseFloat(after.bottom) || 0
            return { w: r.width, h: r.height, top: r.top, hitW: r.width - l - rr, hitH: r.height - t - b }
          }),
          innerWidth, innerHeight,
        }
      })()`)
      assert.equal(safeReport.missing, false, 'iPhone safe-area: missing mobile header/nav/main')
      assert.ok(safeReport.headerPaddingTop >= 59 && safeReport.headerPaddingTop <= 59.5, `iPhone safe-area: header padding-top ${safeReport.headerPaddingTop} not tight to safe area 59`)
      assert.ok(safeReport.headerPaddingBottom >= 3.5 && safeReport.headerPaddingBottom <= 4.5, `iPhone safe-area: header padding-bottom ${safeReport.headerPaddingBottom} missing bottom breathing (expected 4)`)
      assert.ok(safeReport.headerContentTop >= 59, `iPhone safe-area: header content overlaps status bar (${safeReport.headerContentTop})`)
      assert.ok(safeReport.headerHeight >= 59 + 38 - 1 && safeReport.headerHeight <= 59 + 39 + 1, `iPhone safe-area: header total ${safeReport.headerHeight} not ~98 (59+34+4+1)`)
      assert.ok(safeReport.brandTop >= 59 && safeReport.brandTop <= 59 + 4, `iPhone safe-area: brand visual top ${safeReport.brandTop} still low`)
      const safeHeaderBottom = safeReport.headerTop + safeReport.headerHeight
      assert.ok(safeReport.navGap >= 16 && safeReport.navGap <= 24, `iPhone safe-area: standalone nav gap ${safeReport.navGap} not compact/lowered`)
      assert.ok(safeReport.navHeight >= 44 && safeReport.navHeight <= 58, `iPhone safe-area: standalone nav height ${safeReport.navHeight}`)
      assert.ok(safeReport.mainPaddingBottom >= safeReport.navHeight + safeReport.navGap - 2, `iPhone safe-area: main padding-bottom ${safeReport.mainPaddingBottom} too small`)
      for (const item of safeReport.navItems) assert.ok(item.w >= 44 && item.h >= 44, `iPhone safe-area: nav item ${item.w}x${item.h}`)
      for (const btn of safeReport.headerButtons) {
        assert.ok(btn.w >= 33.5 && btn.h >= 33.5 && btn.w <= 34.5 && btn.h <= 34.5, `iPhone safe-area: header button not compact ${btn.w}x${btn.h}`)
        assert.ok(btn.hitW >= 43.5 && btn.hitH >= 43.5, `iPhone safe-area: header button hit area ${btn.hitW}x${btn.hitH} < 44`)
        const bp = safeHeaderBottom - (btn.top + btn.h)
        assert.ok(bp >= 3.5 && bp <= 4.5, `iPhone safe-area: header button bottom gap ${bp} (expected ~4px)`)
      }
    } else {
      console.log('! safe-area-inset override unavailable; skipped runtime DOM check')
    }
    try { await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } }) } catch { /* ignore */ }
    try { await send('Emulation.setEmulatedMedia', { features: [] }) } catch { /* ignore */ }

    // standalone 设备矩阵：刘海/灵动岛/传统屏 + 三类 iPad 横竖屏 + 普通浏览器/桌面不双倍留白
    const defaultUserAgent = await evaluate('navigator.userAgent')
    const defaultPlatform = await evaluate('navigator.platform')
    await standaloneDeviceAudit()
    await send('Emulation.setUserAgentOverride', { userAgent: defaultUserAgent, platform: defaultPlatform })
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
    await send('Emulation.setEmulatedMedia', { features: [] })

    // 移动端首页：继续阅读单行横滑 + Banner 手势/指示点动画
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, screenWidth: 390, screenHeight: 844, deviceScaleFactor: 2, mobile: true,
    })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } })
    await send('Emulation.setEmulatedMedia', { features: [] })
    await send('Page.navigate', { url: base + '/?verify=mobile' })
    await eventually(async () => {
      try { return await evaluate(`Boolean(document.querySelector('.style-a-mobile .pa-hero-slide.is-active'))`) } catch { return false }
    }, 'mobile verify page did not render', 260)
    await delay(280)
    errors.length = 0
    await continueRailAudit('mobile continue rail')
    await bannerAudit('mobile banner motion', true)

    // 桌面端：Banner 箭头/指示点过渡 + 继续阅读原有网格布局
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, screenWidth: 1280, screenHeight: 800, deviceScaleFactor: 1, mobile: false,
    })
    await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } })
    await send('Emulation.setEmulatedMedia', { features: [] })
    await send('Page.navigate', { url: base + '/?verify=desktop' })
    await eventually(async () => {
      try { return await evaluate(`Boolean(document.querySelector('.style-a .pa-hero-slide.is-active'))`) } catch { return false }
    }, 'desktop verify page did not render', 260)
    await delay(280)
    errors.length = 0
    await bannerAudit('desktop banner motion', false)
    const desktopContinue = await evaluate(`(() => {
      const grid = document.querySelector('.pa-continue-grid')
      if (!grid) return { missing: true }
      const cs = getComputedStyle(grid)
      const gr = grid.getBoundingClientRect()
      const items = [...grid.children].map(el => el.getBoundingClientRect())
      const columns = new Set(items.filter(r => Math.abs(r.top - items[0].top) <= 1).map(r => Math.round(r.left))).size
      return { missing: false, display: cs.display, overflowX: cs.overflowX, columns, itemCount: items.length, width: gr.width, firstWidth: items[0]?.width || 0 }
    })()`)
    assert.equal(desktopContinue.missing, false, 'desktop continue grid missing')
    assert.equal(desktopContinue.display, 'grid', `desktop continue grid display ${desktopContinue.display}`)
    assert.ok(desktopContinue.columns >= 2, `desktop continue grid should keep multi-column layout (${desktopContinue.columns})`)
    assert.ok(desktopContinue.overflowX !== 'auto' && desktopContinue.overflowX !== 'scroll', `desktop continue grid overflow-x ${desktopContinue.overflowX}`)
    assert.ok(desktopContinue.itemCount >= 2, `desktop continue items ${desktopContinue.itemCount}`)
    assert.ok(desktopContinue.firstWidth < desktopContinue.width - 10, `desktop continue card unexpectedly full width (${desktopContinue.firstWidth}/${desktopContinue.width})`)
    results.push('desktop continue grid unchanged: PASS')
    console.log(`✓ desktop continue grid unchanged (${desktopContinue.columns} columns)`)

    // Service Worker 缓存版本与入口刷新策略
    const swSource = await readFile(join(DIST, 'sw.js'), 'utf8')
    assert.ok(swSource.includes("CACHE_VERSION = 'v9'"), 'service worker cache version not bumped to v9')
    assert.ok(swSource.includes("cache: 'no-store'"), 'service worker navigation fetch not bypassing HTTP cache')
    results.push('service worker cache refresh: PASS')
    console.log('✓ service worker cache refresh (v9 + no-store navigation)')
  } finally {
    dbg?.close()
    if (browser?.pid && browser.exitCode === null) {
      const done = once(browser, 'close')
      browser.kill()
      await Promise.race([done, delay(1000)])
    }
    if (server.listening) await new Promise(resolve => server.close(resolve))
    await rm(temp, { recursive: true, force: true, maxRetries: 5 })
  }
  console.log(`\nPastel UI acceptance passed (${results.length} viewport/theme combinations).`)
}


main().catch((error) => {
  console.error(error)
  process.exit(1)
})
