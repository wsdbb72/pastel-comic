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
const CHAPTER_ID = 1001
const MANGA_ID = 1
const PAGE_COUNT = 8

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
const pagePngCache = new Map()
function pagePng(page) {
  if (pagePngCache.has(page)) return pagePngCache.get(page)
  const width = 900
  const height = 1350
  const raw = Buffer.alloc((width * 3 + 1) * height)
  const palettes = [
    [[102, 137, 245], [242, 139, 184]],
    [[167, 139, 250], [125, 211, 252]],
    [[91, 196, 155], [102, 137, 245]],
    [[242, 139, 184], [233, 180, 92]],
  ]
  const [from, to] = palettes[(page - 1) % palettes.length]
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < width; x++) {
      const tx = x / (width - 1)
      const ty = y / (height - 1)
      for (let c = 0; c < 3; c++) {
        const horizontal = from[c] * (1 - tx) + to[c] * tx
        const vertical = from[c] * (1 - ty * 0.35) + 255 * ty * 0.18
        raw[row + 1 + x * 3 + c] = Math.max(0, Math.min(255, Math.round(horizontal * 0.75 + vertical * 0.25)))
      }
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
  pagePngCache.set(page, png)
  return png
}

const chapters = Array.from({ length: 6 }, (_, index) => ({
  chapterId: CHAPTER_ID + index,
  mangaId: MANGA_ID,
  mediaId: 1,
  chapterName: `第 ${index + 1} 话 · 星之旅程`,
  chapterType: 'directory',
  chapterPath: `chapter/${CHAPTER_ID + index}.cbz`,
  latest: index === 0 ? null : index < 3 ? { finish: 1, page: 8 } : null,
}))
const imageFiles = Array.from({ length: PAGE_COUNT }, (_, index) => `chapter/${CHAPTER_ID}/page-${String(index + 1).padStart(2, '0')}.png`)
const manifest = {
  chapterId: CHAPTER_ID,
  mangaId: MANGA_ID,
  mediaId: 1,
  chapterName: chapters[0].chapterName,
  mangaName: '星之轨迹',
  chapterType: 'directory',
  pageCount: PAGE_COUNT,
  complete: true,
  status: 'compressed',
  source: 'directory',
  pages: Array.from({ length: PAGE_COUNT }, (_, index) => ({ page: index + 1, url: imageFiles[index] })),
}
const state = {
  collected: false,
  bookmarks: [],
  theme: 'light',
}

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
  if (url.pathname.startsWith('/api/reader/chapter/') && url.pathname.includes('/page/')) {
    const page = Number(url.pathname.split('/page/')[1]) || 1
    response.writeHead(200, {
      'content-type': 'image/png',
      etag: `"reader-page-${page}"`,
      'cache-control': 'private, max-age=60',
    }).end(pagePng(page))
    return
  }
  if (endpoint === `reader/chapter/${CHAPTER_ID}/manifest`) return jsonResponse(response, manifest)
  if (endpoint === 'reader/session') {
    if (request.method === 'DELETE') return jsonResponse(response, null)
    return jsonResponse(response, { expiresAt: Date.now() + 6 * 24 * 3600 * 1000 })
  }
  if (endpoint.startsWith('reader/')) return jsonResponse(response, null)
  if (endpoint === 'deploy/status') return jsonResponse(response, { sql: { deploy: 1 } })
  if (endpoint === 'serve-config') {
    return jsonResponse(response, {
      imageCompress: { enabled: 1, defaultProfile: 'original', customWidth: 1200, customQuality: 75 },
      coverCompress: { enabled: 0 },
    })
  }
  if (endpoint === 'client-user-config') {
    return jsonResponse(response, {
      language: 'zhCn',
      theme: state.theme,
      readImageQuality: 'auto',
      readImageCustomWidth: 1200,
      readImageCustomQuality: 75,
      orderChapterByNumber: 1,
      loadCoverConcurrency: 4,
      loadAllFlowIamge: false,
      flowLoadStep: 2,
      showPageNumber: true,
      userSlider: true,
      pageTurningReverse: false,
      tagFilterMatchMode: 'union',
    })
  }
  if (endpoint === `manga/${MANGA_ID}`) {
    return jsonResponse(response, {
      mangaId: MANGA_ID,
      mediaId: 1,
      mangaName: '星之轨迹',
      mangaCover: 'cover.png',
      browseType: 'flow',
      direction: 0,
      chapterCount: chapters.length,
    })
  }
  if (endpoint === 'chapter') {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      code: 200, list: chapters, count: chapters.length,
    }))
    return
  }
  if (/^chapter\/\d+$/.test(endpoint)) {
    const cid = Number(endpoint.split('/')[1])
    const found = chapters.find((item) => item.chapterId === cid) || chapters[0]
    return jsonResponse(response, found)
  }
  if (endpoint.startsWith('chapter-images/')) {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      code: 200, data: imageFiles, count: imageFiles.length, status: 'compressed',
    }))
    return
  }
  if (endpoint === 'bookmark') {
    if (request.method === 'POST') {
      state.bookmarks.push({ bookmarkId: 1, chapterId: CHAPTER_ID, page: 1 })
      return jsonResponse(response, null)
    }
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      code: 200, list: state.bookmarks, count: state.bookmarks.length,
    }))
    return
  }
  if (endpoint.startsWith('bookmark/') && request.method === 'DELETE') {
    state.bookmarks = []
    return jsonResponse(response, null)
  }
  if (endpoint === `manga-iscollect/${MANGA_ID}`) return jsonResponse(response, state.collected)
  if (endpoint === `collect-manga/${MANGA_ID}`) {
    state.collected = request.method === 'POST'
    if (request.method !== 'POST' && request.method !== 'DELETE') return jsonResponse(response, null)
    return jsonResponse(response, {})
  }
  if (endpoint === 'history' && request.method === 'POST') return jsonResponse(response, null)
  if (endpoint === 'latest' && request.method === 'POST') return jsonResponse(response, null)
  if (endpoint.startsWith('image')) {
    response.writeHead(200, { 'content-type': 'image/png' }).end(pagePng(1))
    return
  }
  jsonResponse(response, null)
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

async function eventually(check, message, attempts = 240) {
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

function verifySw() {
  const sw = readFileSync(join(DIST, 'sw.js'), 'utf8')
  assert.match(sw, /CACHE_VERSION\s*=\s*'v9'/, 'sw.js CACHE_VERSION must be v9')
  assert.ok(sw.includes("startsWith('/api/')"), 'sw.js API exclusion missing')
}

async function main() {
  assert.ok(existsSync(join(DIST, 'index.html')), 'Run npm run build-docker first')
  verifySw()
  const executable = chromePath()
  assert.ok(executable && existsSync(executable), 'Chrome executable not found')
  if (SCREENSHOT_DIR) await mkdir(SCREENSHOT_DIR, { recursive: true })
  const server = await startServer()
  const base = `http://127.0.0.1:${server.address().port}`
  const temp = await mkdtemp(join(tmpdir(), 'smanga-reader-ui-'))
  const profile = join(temp, 'browser')
  const browser = spawn(executable, [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-extensions',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' })
  let dbg
  const results = []
  let navCounter = 0
  try {
    dbg = await connectDebugger(browser, profile)
    const { send, evaluate, errors } = dbg
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Log.enable')

    const captureScreenshot = async (filename) => {
      if (!SCREENSHOT_DIR) return
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false })
      await writeFile(join(SCREENSHOT_DIR, filename), Buffer.from(shot.data, 'base64'))
    }
    const clickAt = async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
      await delay(30)
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
      await delay(120)
    }
    const domClick = async (selector) => {
      await evaluate(`(() => {
        const node = document.querySelector(${JSON.stringify(selector)})
        if (!node) throw new Error('missing selector ' + ${JSON.stringify(selector)})
        node.click()
      })()`)
      await delay(180)
    }
    const key = async (keyName, code = keyName) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code: keyName })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code: keyName })
      await delay(160)
    }
    const swipe = async (x1, y1, x2, y2) => {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1, id: 1, radiusX: 1, radiusY: 1, force: 1 }] })
      for (let i = 1; i <= 6; i++) {
        await send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x1 + (x2 - x1) * i / 6, y: y1 + (y2 - y1) * i / 6, id: 1, radiusX: 1, radiusY: 1, force: 1 }],
        })
        await delay(14)
      }
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await delay(260)
    }
    const overflowAudit = async (label) => {
      const report = await evaluate(`(() => {
        const doc = document.documentElement
        const body = document.body
        const shell = document.querySelector('.reader-shell')
        const images = [...document.querySelectorAll('.reader-page-image__img')].filter(el => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && el.complete && el.naturalWidth > 0
        }).map(el => {
          const root = el.closest('.reader-page-image')
          const r = el.getBoundingClientRect()
          const natural = el.naturalWidth / el.naturalHeight
          const rendered = r.width / r.height
          return {
            src: el.getAttribute('src') || '',
            crop: root?.classList.contains('is-crop') || false,
            natural,
            rendered,
            objectFit: getComputedStyle(el).objectFit,
          }
        })
        return {
          docOverflow: doc.scrollWidth - doc.clientWidth,
          bodyOverflow: body.scrollWidth - body.clientWidth,
          shellOverflow: shell ? shell.scrollWidth - shell.clientWidth : 0,
          images,
          brand: body.innerText,
        }
      })()`)
      assert.ok(report.docOverflow <= 1, `${label}: document horizontal overflow ${report.docOverflow}px`)
      assert.ok(report.bodyOverflow <= 1, `${label}: body horizontal overflow ${report.bodyOverflow}px`)
      assert.ok(report.shellOverflow <= 1, `${label}: shell horizontal overflow ${report.shellOverflow}px`)
      assert.ok(report.images.length > 0, `${label}: no reader page image loaded`)
      for (const image of report.images) {
        assert.ok(!image.src.includes('token='), `${label}: token leaked in image URL ${image.src}`)
        assert.match(image.src, /\/api\/reader\/chapter\/\d+\/page\/\d+/, `${label}: unexpected page src ${image.src}`)
        if (!image.crop && !['contain', 'cover'].includes(image.objectFit)) {
          const diff = Math.abs(image.natural - image.rendered) / image.natural
          assert.ok(diff <= 0.06, `${label}: page image ratio distorted natural=${image.natural.toFixed(3)} rendered=${image.rendered.toFixed(3)}`)
        }
      }
      assert.ok(!/旧品牌|legacy brand/i.test(report.brand), `${label}: stale brand copy`)
      return report
    }
    const colorLuminance = (color) => {
      const nums = (String(color).match(/[\d.]+/g) || []).map(Number)
      if (nums.length < 3) return Number.NaN
      return 0.2126 * nums[0] + 0.7152 * nums[1] + 0.0722 * nums[2]
    }
    const assertThemeClass = async (label, theme) => {
      const expected = theme === 'dark'
      await eventually(
        () => evaluate(`document.documentElement.classList.contains('pastel-dark-ui') === ${expected}`),
        `${label}: main theme dark class mismatch`,
      )
    }
    const assertThemeSurface = async (label, theme, selector) => {
      const info = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)})
        if (!el) return null
        const cs = getComputedStyle(el)
        return { bg: cs.backgroundColor, color: cs.color }
      })()`)
      assert.ok(info, `${label}: ${selector} missing`)
      const lum = colorLuminance(info.bg)
      if (theme === 'dark') {
        assert.ok(lum < 80, `${label}: ${selector} should be dark (bg=${info.bg}, lum=${lum.toFixed(1)})`)
      } else {
        assert.ok(lum > 180, `${label}: ${selector} should be light (bg=${info.bg}, lum=${lum.toFixed(1)})`)
      }
    }
    const assertPageFillHeight = async (mode, label) => {
      const report = await evaluate(`(() => {
        const roots = [...document.querySelectorAll('.reader-shell.mode-${mode} .reader-page-image')]
        return {
          innerHeight: window.innerHeight,
          images: roots.map((root) => {
            const img = root.querySelector('.reader-page-image__img')
            if (!img) return null
            const r = img.getBoundingClientRect()
            const cs = getComputedStyle(img)
            return {
              width: r.width,
              height: r.height,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
              objectFit: cs.objectFit,
              crop: root.classList.contains('is-crop'),
            }
          }).filter(Boolean),
        }
      })()`)
      assert.ok(report.images.length > 0, `${label}: ${mode} has no rendered page image`)
      for (const image of report.images) {
        assert.ok(image.height >= report.innerHeight * 0.8, `${label}: ${mode} contain image height ${image.height.toFixed(1)} < 80% of viewport ${report.innerHeight}`)
        assert.ok(Math.abs(image.naturalWidth - 900) <= 1 && Math.abs(image.naturalHeight - 1350) <= 1,
          `${label}: mock page natural size should be 900x1350 (${image.naturalWidth}x${image.naturalHeight})`)
        if (!image.crop) assert.equal(image.objectFit, 'contain', `${label}: ${mode} contain object-fit ${image.objectFit}`)
      }
    }
    const assertMobileModeButtons = async (label) => {
      const buttons = await evaluate(`[...document.querySelectorAll('.rbb-modes .rbb-mode')].map((btn) => {
        const icon = btn.querySelector('.pastel-icon')
        const ir = icon?.getBoundingClientRect()
        const br = btn.getBoundingClientRect()
        const cs = getComputedStyle(btn)
        const ics = icon ? getComputedStyle(icon) : null
        return {
          active: btn.classList.contains('is-active'),
          width: br.width,
          height: br.height,
          iconWidth: ir?.width || 0,
          iconHeight: ir?.height || 0,
          iconDisplay: ics?.display || 'missing',
          iconOpacity: Number(ics?.opacity ?? 0),
          color: cs.color,
          backgroundImage: cs.backgroundImage,
        }
      })`)
      assert.equal(buttons.length, 4, `${label}: expected 4 mobile mode buttons, got ${buttons.length}`)
      for (const button of buttons) {
        assert.ok(button.width >= 24 && button.height >= 24, `${label}: mode button too small ${button.width}x${button.height}`)
        assert.ok(button.iconWidth >= 10 && button.iconHeight >= 10, `${label}: mode icon has zero size ${button.iconWidth}x${button.iconHeight}`)
        assert.notEqual(button.iconDisplay, 'none', `${label}: mode icon display none`)
        assert.ok(button.iconOpacity >= 0.8, `${label}: mode icon opacity ${button.iconOpacity}`)
        const rgb = (button.color.match(/[\d.]+/g) || []).map(Number)
        assert.ok(rgb.length >= 3 && (rgb[3] ?? 1) > 0.5, `${label}: mode button color transparent ${button.color}`)
        if (button.active) {
          assert.ok(rgb[0] > 180 && rgb[1] > 180 && rgb[2] > 180, `${label}: active mode color not high contrast: ${button.color}`)
          assert.ok(button.backgroundImage.includes('gradient'), `${label}: active mode background missing gradient`)
        }
      }
    }
    const assertToneControls = async (label) => {
      const report = await evaluate(`[...document.querySelectorAll('.rsd-tone')].map((btn) => {
        const labelNode = btn.querySelector('.rsd-tone-label')
        const lr = labelNode?.getBoundingClientRect()
        const br = btn.getBoundingClientRect()
        return {
          text: labelNode?.textContent?.trim() || '',
          labelWidth: lr?.width || 0,
          labelHeight: lr?.height || 0,
          labelScrollWidth: labelNode?.scrollWidth || 0,
          labelClientWidth: labelNode?.clientWidth || 0,
          buttonLeft: br.left,
          buttonRight: br.right,
          buttonTop: br.top,
          buttonBottom: br.bottom,
          buttonWidth: br.width,
          buttonHeight: br.height,
        }
      })`)
      assert.equal(report.length, 4, `${label}: expected 4 background tone buttons`)
      assert.deepEqual(report.map(item => item.text), ['跟随主题', '纯黑', '暖纸', '浅灰'], `${label}: background tone labels wrong`)
      for (const item of report) {
        assert.ok(!item.text.startsWith('reader.'), `${label}: raw i18n key shown ${item.text}`)
        assert.ok(item.labelWidth > 0 && item.labelHeight > 0, `${label}: tone label has zero size`)
        assert.ok(item.labelWidth <= item.buttonWidth + 0.5, `${label}: tone label wider than button (${item.labelWidth} > ${item.buttonWidth})`)
        assert.ok(item.labelScrollWidth <= item.labelClientWidth + 1, `${label}: tone label truncated (${item.text})`)
      }
      for (let i = 0; i < report.length; i++) {
        for (let j = i + 1; j < report.length; j++) {
          const a = report[i]
          const b = report[j]
          const overlapX = Math.min(a.buttonRight, b.buttonRight) - Math.max(a.buttonLeft, b.buttonLeft)
          const overlapY = Math.min(a.buttonBottom, b.buttonBottom) - Math.max(a.buttonTop, b.buttonTop)
          assert.ok(!(overlapX > 1 && overlapY > 1), `${label}: tone buttons overlap (${a.text} / ${b.text})`)
        }
      }
    }
    const waitReaderReady = async (mode, label) => {
      await eventually(async () => {
        try {
          return await evaluate(`(() => {
            const shell = document.querySelector('.reader-shell.mode-${mode}')
            if (!shell) return false
            if (document.querySelector('.reader-loading-skeleton')) return false
            const imgs = [...shell.querySelectorAll('.reader-page-image__img')]
            return imgs.length > 0 && imgs.some(img => img.complete && img.naturalWidth > 0)
          })()`)
        } catch { return false }
      }, `${label}: reader ${mode} did not load pages`)
      await delay(260)
    }
    const resetSession = async (theme) => {
      state.theme = theme
      navCounter++
      await send('Page.navigate', { url: `${base}/login?seed=${navCounter}` })
      await eventually(() => evaluate('document.readyState === "complete"'), 'seed page not ready')
      await evaluate(`(() => {
        localStorage.setItem('smanga.server-key', 'verify')
        document.cookie = 'verify-smanga-token=verify-token; path=/'
        document.cookie = 'verify-smanga-role=admin; path=/'
        localStorage.setItem('theme', ${JSON.stringify(theme)})
        // 每个用例前都重置为跟随主站主题的默认背景，避免沿用上一个用例切过的 paper。
        localStorage.setItem('smanga.reader.prefs', JSON.stringify({ background: 'theme' }))
        return true
      })()`)
      state.collected = false
      state.bookmarks = []
      errors.length = 0
    }
    const navigateReader = async (mode) => {
      navCounter++
      await send('Page.navigate', {
        url: `${base}/reader/${CHAPTER_ID}?mangaId=${MANGA_ID}&mediaId=1&chapterId=${CHAPTER_ID}&readerMode=${mode}&verify=${navCounter}`,
      })
    }
    const openChrome = async (x, y) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        await clickAt(x, y)
        await delay(200)
        const visible = await evaluate(`Boolean(document.querySelector('.reader-topbar.is-visible') && document.querySelector('.reader-bottombar.is-visible'))`)
        if (visible) {
          await delay(120)
          return
        }
      }
      throw new Error('chrome did not reveal')
    }
    const openChapterDrawer = async () => {
      await domClick('.reader-topbar .rtb-actions button[title="章节列表"]')
      await eventually(() => evaluate(`Boolean(document.querySelector('.rcd-panel'))`), 'chapter drawer did not open')
      await delay(260)
    }
    const closePanel = async (selector) => {
      await domClick(selector)
      await eventually(() => evaluate(`!document.querySelector('.rcd-panel') && !document.querySelector('.rsd-panel')`), 'panel did not close')
      await delay(220)
    }
    const openSettings = async () => {
      await domClick('.reader-topbar .rtb-actions button[title="阅读设置"]')
      await eventually(() => evaluate(`Boolean(document.querySelector('.rsd-panel'))`), 'settings did not open')
      await delay(260)
    }

    const combos = [
      { tag: 'desktop-1440', width: 1440, height: 900, mobile: false, theme: 'light' },
      { tag: 'desktop-1440', width: 1440, height: 900, mobile: false, theme: 'dark' },
      { tag: 'mobile-390', width: 390, height: 844, mobile: true, theme: 'light' },
      { tag: 'mobile-390', width: 390, height: 844, mobile: true, theme: 'dark' },
    ]

    for (const combo of combos) {
      const { tag, width, height, mobile, theme } = combo
      const label = `${tag} ${theme}`
      await send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile,
      })
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile })
      await resetSession(theme)
      const centerX = width / 2
      const centerY = height / 2

      // 条漫模式：窗口化挂载、离屏卸载、点击中央唤出控件、目录与设置面板。
      await navigateReader('flow')
      await waitReaderReady('flow', label)
      await assertThemeClass(label, theme)
      await assertThemeSurface(`${label} shell`, theme, '.reader-shell')
      assert.equal(await evaluate(`Boolean(document.querySelector('.reader-topbar.is-visible'))`), false, `${label}: topbar should be hidden by default`)
      const flowInitial = await evaluate(`(() => ({
        pages: document.querySelectorAll('.flow-page').length,
        mounted: document.querySelectorAll('.flow-page .reader-page-image').length,
      }))()`)
      assert.equal(flowInitial.pages, PAGE_COUNT, `${label}: flow page placeholders mismatch`)
      assert.ok(flowInitial.mounted < PAGE_COUNT, `${label}: flow should window offscreen pages (${flowInitial.mounted}/${PAGE_COUNT})`)
      await overflowAudit(`${label} flow`)
      await captureScreenshot(`${tag}-${theme}-flow.png`)
      await openChrome(centerX, centerY)
      await assertThemeSurface(`${label} topbar`, theme, '.reader-topbar')
      await assertThemeSurface(`${label} bottombar`, theme, '.rbb-island')
      await captureScreenshot(`${tag}-${theme}-flow-controls.png`)
      await openChapterDrawer()
      await assertThemeSurface(`${label} chapter drawer`, theme, '.rcd-panel')
      await evaluate(`(() => {
        const input = document.querySelector('.rcd-search-input')
        input.value = '第 2 话'
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`)
      await delay(160)
      assert.equal(await evaluate(`document.querySelectorAll('.rcd-item').length`), 1, `${label}: chapter search did not filter`)
      await domClick('.rcd-search-clear')
      await domClick('.rcd-pill-btn')
      const firstSorted = await evaluate(`document.querySelector('.rcd-item .rcd-item-name')?.textContent || ''`)
      assert.match(firstSorted, /第 6 话/, `${label}: chapter sort desc failed (${firstSorted})`)
      await captureScreenshot(`${tag}-${theme}-chapter-drawer.png`)
      await closePanel('.rcd-mask')
      await openSettings()
      await assertThemeSurface(`${label} settings panel`, theme, '.rsd-panel')
      await assertToneControls(`${label} settings`)
      await captureScreenshot(`${tag}-${theme}-settings.png`)
      await evaluate(`(() => {
        const tone = document.querySelector('.rsd-tone.tone-paper')
        tone?.click()
        return Boolean(tone)
      })()`)
      await eventually(() => evaluate(`Boolean(document.querySelector('.reader-shell.tone-paper'))`), `${label}: background tone did not apply immediately`)
      await evaluate(`document.querySelector('.rsd-tone.tone-auto')?.click()`)
      await eventually(() => evaluate(`Boolean(document.querySelector('.reader-shell.tone-auto'))`), `${label}: background tone did not restore to theme`)
      await assertThemeSurface(`${label} settings panel after restore`, theme, '.rsd-panel')
      await captureScreenshot(`${tag}-${theme}-settings-theme.png`)
      await closePanel('.rsd-mask')
      // 滚动到底部验证离屏卸载并出现读完卡片。
      await evaluate(`window.scrollTo(0, document.documentElement.scrollHeight)`)
      await delay(420)
      const flowEnd = await evaluate(`(() => ({
        mountedPages: [...document.querySelectorAll('.flow-page .reader-page-image')].map(el => Number(el.closest('.flow-page').dataset.flowPage)),
      }))()`)
      assert.ok(flowEnd.mountedPages.length > 0, `${label}: flow did not mount pages near end`)
      assert.ok(!flowEnd.mountedPages.includes(1), `${label}: flow did not unload offscreen page 1 (${flowEnd.mountedPages.join(',')})`)
      errors.length = 0

      // 单页模式：点击热区、读完后衔接卡片、键盘与缩放。
      await navigateReader('single')
      await waitReaderReady('single', label)
      await assertThemeClass(label, theme)
      await assertThemeSurface(`${label} single shell`, theme, '.reader-shell')
      await assertPageFillHeight('single', label)
      await overflowAudit(`${label} single`)
      await captureScreenshot(`${tag}-${theme}-single.png`)
      await clickAt(width * 0.86, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '2'`), `${label}: single right tap zone did not go next`)
      await clickAt(width * 0.14, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: single left tap zone did not go prev`)
      if (mobile) {
        await swipe(width * 0.72, centerY, width * 0.24, centerY)
        await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '2'`), `${label}: single swipe did not go next`)
        await swipe(width * 0.28, centerY, width * 0.76, centerY)
        await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: single swipe did not go prev`)
      }
      if (!mobile) {
        await key('ArrowRight')
        await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '2'`), `${label}: keyboard ArrowRight did not go next`)
        await key('ArrowLeft')
        await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: keyboard ArrowLeft did not go prev`)
        await send('Input.dispatchMouseEvent', {
          type: 'mouseWheel', x: centerX, y: centerY, deltaX: 0, deltaY: -180, modifiers: 2,
        })
        await delay(180)
        assert.equal(await evaluate(`Boolean(document.querySelector('.reader-shell.is-zoomed'))`), true, `${label}: ctrl+wheel zoom did not apply`)
        await send('Input.dispatchMouseEvent', {
          type: 'mouseWheel', x: centerX, y: centerY, deltaX: 0, deltaY: 360, modifiers: 2,
        })
        await delay(180)
        if (theme === 'light') {
          await key('End')
          await eventually(() => evaluate(`Boolean(document.querySelector('.reader-finish-card'))`), `${label}: finish card did not show on last page`)
          const finishText = await evaluate(`document.querySelector('.reader-finish-card').innerText`)
          assert.ok(finishText.includes('本章已读完') && finishText.includes('第 2 话'), `${label}: finish card content wrong: ${finishText}`)
          await captureScreenshot(`${tag}-${theme}-finish-card.png`)
          await key('Home')
          await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: Home key did not return to first page`)
        }
      }
      await openChrome(centerX, centerY)
      await assertThemeSurface(`${label} single bottombar`, theme, '.rbb-island')
      if (mobile) await assertMobileModeButtons(label)
      await captureScreenshot(`${tag}-${theme}-single-controls.png`)
      if (!mobile && theme === 'light') {
        await domClick('.reader-topbar .rtb-actions button[title="书签"]')
        await eventually(() => evaluate(`Boolean(document.querySelector('.reader-topbar .rtb-actions button[title="书签"].is-active'))`), `${label}: bookmark toggle did not activate`)
        await domClick('.reader-topbar .rtb-actions button[title="收藏"]')
        await eventually(() => evaluate(`Boolean(document.querySelector('.reader-topbar .rtb-actions button[title="已收藏"].is-active'))`), `${label}: collect toggle did not activate`)
      }
      await openChapterDrawer()
      await captureScreenshot(`${tag}-${theme}-single-chapter-drawer.png`)
      await closePanel('.rcd-mask')
      await openSettings()
      await assertThemeSurface(`${label} single settings`, theme, '.rsd-panel')
      if (!mobile && theme === 'light') {
        const clickFit = async (text) => {
          await evaluate(`(() => {
            const btn = [...document.querySelectorAll('.rsd-chip')].find(el => el.textContent.trim() === ${JSON.stringify(text)})
            if (!btn) throw new Error('fit chip missing: ' + ${JSON.stringify(text)})
            btn.click()
          })()`)
          await delay(220)
        }
        const readFit = () => evaluate(`(() => {
          const root = document.querySelector('.reader-page-image')
          const img = root?.querySelector('.reader-page-image__img')
          const surface = document.querySelector('.reader-surface')
          const r = img?.getBoundingClientRect()
          const cs = img ? getComputedStyle(img) : null
          return {
            className: root?.className || '',
            width: r?.width || 0,
            height: r?.height || 0,
            naturalWidth: img?.naturalWidth || 0,
            naturalHeight: img?.naturalHeight || 0,
            objectFit: cs?.objectFit || '',
            overflowY: surface ? getComputedStyle(surface).overflowY : '',
          }
        })()`)
        await clickFit('适应宽度')
        const fitWidth = await readFit()
        assert.match(fitWidth.className, /is-fit-width/, `${label}: fit width class missing`)
        assert.ok(fitWidth.width >= width * 0.9, `${label}: fit width image not filling width (${fitWidth.width})`)
        assert.ok(fitWidth.height > height * 1.1, `${label}: fit width image should keep ratio and scroll (${fitWidth.height})`)
        assert.equal(fitWidth.overflowY, 'auto', `${label}: fit width surface should scroll`)
        await clickFit('适应高度')
        const fitHeight = await readFit()
        assert.match(fitHeight.className, /is-fit-height/, `${label}: fit height class missing`)
        assert.ok(fitHeight.height >= height * 0.8, `${label}: fit height image too small (${fitHeight.height})`)
        await clickFit('原始尺寸')
        const fitOriginal = await readFit()
        assert.match(fitOriginal.className, /is-fit-original/, `${label}: fit original class missing`)
        assert.ok(Math.abs(fitOriginal.width - 900) <= 1 && Math.abs(fitOriginal.height - 1350) <= 1,
          `${label}: original size mismatch ${fitOriginal.width}x${fitOriginal.height}`)
        await clickFit('适应屏幕')
        const fitContain = await readFit()
        assert.match(fitContain.className, /is-fit-contain/, `${label}: fit contain class missing`)
        assert.equal(fitContain.objectFit, 'contain', `${label}: fit contain object-fit ${fitContain.objectFit}`)
        assert.ok(fitContain.height >= height * 0.8, `${label}: fit contain image height too small (${fitContain.height})`)
      }
      await captureScreenshot(`${tag}-${theme}-single-settings.png`)
      await closePanel('.rsd-mask')
      // Esc 分层：面板关闭后继续隐藏沉浸控件。
      await openChapterDrawer()
      await key('Escape')
      await eventually(() => evaluate(`!document.querySelector('.rcd-panel')`), `${label}: Escape did not close chapter drawer`)
      assert.equal(await evaluate(`Boolean(document.querySelector('.reader-topbar.is-visible'))`), true, `${label}: Escape closed chrome together with drawer`)
      await key('Escape')
      await eventually(() => evaluate(`!document.querySelector('.reader-topbar.is-visible')`), `${label}: Escape did not hide chrome`)
      const syncBackAvailable = await evaluate(`typeof window.smangaNativeBackSync === 'function'`)
      assert.equal(syncBackAvailable, true, `${label}: sync native back handler bridge missing`)
      errors.length = 0

      // 双页模式：左右页映射、方向反转与页码热区。
      await navigateReader('double')
      await waitReaderReady('double', label)
      await assertThemeClass(label, theme)
      await assertThemeSurface(`${label} double shell`, theme, '.reader-shell')
      await assertPageFillHeight('double', label)
      await overflowAudit(`${label} double`)
      const doubleSrc = await evaluate(`[...document.querySelectorAll('.reader-page-image__img')].map(img => img.getAttribute('src') || '')`)
      assert.equal(doubleSrc.length, 2, `${label}: double mode should render 2 pages`)
      assert.match(doubleSrc[0], /\/page\/1(\?|$)/, `${label}: double first page wrong ${doubleSrc[0]}`)
      assert.match(doubleSrc[1], /\/page\/2(\?|$)/, `${label}: double second page wrong ${doubleSrc[1]}`)
      await captureScreenshot(`${tag}-${theme}-double.png`)
      await clickAt(width * 0.86, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '2'`), `${label}: double next tap failed`)
      await clickAt(width * 0.14, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: double prev tap failed`)
      await openChrome(centerX, centerY)
      await assertThemeSurface(`${label} double bottombar`, theme, '.rbb-island')
      if (mobile) await assertMobileModeButtons(label)
      await captureScreenshot(`${tag}-${theme}-double-controls.png`)
      if (!mobile && theme === 'light') {
        await openSettings()
        await evaluate(`(() => {
          const btn = [...document.querySelectorAll('.rsd-chip')].find(el => el.textContent.includes('从右到左'))
          btn?.click()
          return Boolean(btn)
        })()`)
        await closePanel('.rsd-mask')
        await eventually(() => evaluate(`Boolean(document.querySelector('.double-page-img-box.is-rtl'))`), `${label}: RTL class did not apply to double pages`)
        const positions = await evaluate(`[...document.querySelectorAll('.double-page-slot')].map(el => el.getBoundingClientRect().left)`)
        assert.ok(positions[0] > positions[1], `${label}: RTL double order wrong (${positions.join(',')})`)
        await openSettings()
        await evaluate(`(() => {
          const btn = [...document.querySelectorAll('.rsd-chip')].find(el => el.textContent.includes('从左到右'))
          btn?.click()
          return Boolean(btn)
        })()`)
        await closePanel('.rsd-mask')
        await eventually(() => evaluate(`!document.querySelector('.double-page-img-box.is-rtl')`), `${label}: LTR restore failed`)
      }
      errors.length = 0

      // 半页模式：方向感知裁切（当前为 LTR：第 1 页取左半、第 2 页取右半；切 RTL 后第 1 页取右半），均由 CSS 裁切不重编码。
      await navigateReader('half')
      await waitReaderReady('half', label)
      await assertThemeClass(label, theme)
      await assertThemeSurface(`${label} half shell`, theme, '.reader-shell')
      await assertPageFillHeight('half', label)
      await overflowAudit(`${label} half`)
      const halfFirst = await evaluate(`(() => {
        const root = document.querySelector('.reader-page-image')
        const img = root?.querySelector('.reader-page-image__img')
        return root ? {
          className: root.className,
          objectPosition: img ? getComputedStyle(img).objectPosition : '',
        } : null
      })()`)
      assert.ok(halfFirst && /is-crop-left/.test(halfFirst.className), `${label}: LTR half page 1 should crop left half`)
      assert.equal(halfFirst.objectPosition, '0% 50%', `${label}: LTR half page 1 object-position wrong`)
      await captureScreenshot(`${tag}-${theme}-half.png`)
      await clickAt(width * 0.86, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '2'`), `${label}: half next tap failed`)
      const halfSecond = await evaluate(`(() => {
        const root = document.querySelector('.reader-page-image')
        const img = root?.querySelector('.reader-page-image__img')
        return root ? {
          className: root.className,
          objectPosition: img ? getComputedStyle(img).objectPosition : '',
          canvas: document.querySelectorAll('canvas').length,
        } : null
      })()`)
      assert.ok(halfSecond && /is-crop-right/.test(halfSecond.className), `${label}: LTR half page 2 should crop right half`)
      assert.equal(halfSecond.objectPosition, '100% 50%', `${label}: LTR half page 2 object-position wrong`)
      assert.equal(halfSecond.canvas, 0, `${label}: half mode must not create crop canvas`)
      await clickAt(width * 0.14, centerY)
      await eventually(() => evaluate(`document.querySelector('.rtb-page-current')?.textContent === '1'`), `${label}: half prev tap failed`)
      await openChrome(centerX, centerY)
      await assertThemeSurface(`${label} half bottombar`, theme, '.rbb-island')
      if (mobile) await assertMobileModeButtons(label)
      await captureScreenshot(`${tag}-${theme}-half-controls.png`)
      await openSettings()
      await assertThemeSurface(`${label} half settings`, theme, '.rsd-panel')
      await assertToneControls(`${label} half settings`)
      // 验收条漫宽度滑块在“自动”模式下仍可直接拖动（不再 disabled）
      const flowSliderDisabled = await evaluate(`(() => {
        const ranges = [...document.querySelectorAll('.rsd-range')]
        return ranges.length >= 2 ? ranges[1].disabled : true
      })()`)
      assert.equal(flowSliderDisabled, false, `${label}: flow width slider must stay enabled in auto mode`)
      // 桌面浅色下切回 RTL，验证半页自动变为右半优先且底栏进度条应用 direction: rtl
      if (!mobile && theme === 'light') {
        await evaluate(`(() => {
          const btn = [...document.querySelectorAll('.rsd-chip')].find(el => el.textContent.includes('从右到左'))
          btn?.click()
        })()`)
        await closePanel('.rsd-mask')
        await eventually(() => evaluate(`Boolean(document.querySelector('.reader-page-image.is-crop-right'))`), `${label}: RTL half page 1 should crop right half`)
        const rtlRangeDir = await evaluate(`(() => {
          const range = document.querySelector('.rbb-range.is-rtl')
          return range ? getComputedStyle(range).direction : ''
        })()`)
        assert.equal(rtlRangeDir, 'rtl', `${label}: RTL progress slider must have direction: rtl`)
        await openSettings()
        await evaluate(`(() => {
          const btn = [...document.querySelectorAll('.rsd-chip')].find(el => el.textContent.includes('从左到右'))
          btn?.click()
        })()`)
      }
      await captureScreenshot(`${tag}-${theme}-half-settings.png`)
      await closePanel('.rsd-mask')
      await overflowAudit(`${label} half final`)

      assert.deepEqual(errors, [], `${label}: console/runtime errors: ${errors.join(' | ')}`)
      results.push(`${label}: PASS`)
      console.log(`✓ ${label}`)
    }

    console.log(`\nReader UI acceptance passed (${results.length} viewport/theme combinations).`)
    if (SCREENSHOT_DIR) console.log(`Screenshots: ${SCREENSHOT_DIR}`)
  } finally {
    dbg?.close()
    if (browser?.pid && browser.exitCode === null) {
      const done = once(browser, 'close')
      browser.kill()
      await Promise.race([done, delay(1000)])
    }
    if (server.listening) {
      const closed = new Promise(resolve_ => server.close(resolve_))
      server.closeAllConnections()
      await Promise.race([closed, delay(1000)])
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 5 })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
