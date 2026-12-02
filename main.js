const { app, BrowserWindow, session, ipcMain, net, clipboard, shell, dialog, safeStorage, webContents: allContents } = require('electron')
const crypto = require('crypto')
const { pathToFileURL, fileURLToPath } = require('url')
const fs = require('fs')
const path = require('path')
let skinBoot = function () {}
try { skinBoot = require('./skin.js').skinBoot || skinBoot } catch (e) { console.warn('skin.js не найден — фон Google отключён') }
const { setupUpdater } = require('./updater.js')

app.setAppUserModelId('com.boost.browser')
// Плавность и скорость: ГПУ-растеризация, большой дисковый кэш (vsync включён — без разрывов кадра)
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('enable-smooth-scrolling')
app.commandLine.appendSwitch('disk-cache-size', String(512 * 1024 * 1024))
// Фоновые вкладки не «душим»: музыка и видео не должны замирать при сворачивании окна или смене вкладки
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')

// Одно окно браузера: ссылки из других программ открываются новой вкладкой в уже запущенном
function urlFromArgs(argv) {
  for (const a of (argv || []).slice(1)) {
    if (/^https?:\/\//i.test(a)) return a
    if (/\.(html?|xhtml|svg|pdf)$/i.test(a)) { try { if (fs.existsSync(a)) return pathToFileURL(a).href } catch (e) {} }
  }
  return ''
}
let pendingUrls = []
let rendererReady = false
const isWebUrl = (u) => { try { const p = new URL(String(u)).protocol; return p === 'http:' || p === 'https:' } catch (e) { return false } }
function openExternalUrl(u) {
  if (!u) return
  if (!isWebUrl(u) && !/^file:/i.test(String(u))) return   // из других программ принимаем только сайты и локальные файлы
  if (win && !win.isDestroyed() && rendererReady) {
    if (win.isMinimized()) win.restore()
    win.show(); win.focus()
    win.webContents.send('open-tab', u)
  } else pendingUrls.push(u)
}
if (!app.requestSingleInstanceLock()) { app.quit() }
else {
  app.on('second-instance', (e, argv) => openExternalUrl(urlFromArgs(argv)))
}
app.on('open-url', (e, u) => { e.preventDefault(); openExternalUrl(u) })
{ const u0 = urlFromArgs(process.argv); if (u0) pendingUrls.push(u0) }

// Правила: "домен" или "домен/путь" (путь — начало адреса)
const BLOCKED = [
  // Реклама: крупные сети
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'googletagservices.com',
  'adservice.google.com', 'amazon-adsystem.com', 'adnxs.com', 'rubiconproject.com', 'pubmatic.com',
  'adform.net', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'revcontent.com',
  'mgid.com', 'zemanta.com', 'adblade.com', 'advertising.com', '2mdn.net', 'serving-sys.com',
  'casalemedia.com', 'openx.net', 'openx.com', 'indexww.com', 'sharethrough.com', 'smartadserver.com',
  'spotxchange.com', 'teads.tv', 'triplelift.com', 'yieldmo.com', 'media.net', 'bidswitch.net',
  'lijit.com', 'sovrn.com', '33across.com', 'contextweb.com', 'adsrvr.org', 'adsafeprotected.com',
  'moatads.com', 'adroll.com', 'yieldlab.net', 'adition.com', 'smaato.net', 'ads.yahoo.com',
  'ads.linkedin.com', 'ads-twitter.com', 'ads.tiktok.com', 'adcolony.com', 'unityads.unity3d.com',
  // Реклама: всплывающие и «взрослые» сети
  'popads.net', 'popcash.net', 'propellerads.com', 'exoclick.com', 'juicyads.com', 'trafficjunky.net',
  'adsterra.com', 'hilltopads.net', 'clickadu.com',
  // Трекеры и аналитика
  'google-analytics.com', 'scorecardresearch.com', 'quantserve.com', 'quantcount.com', 'demdex.net',
  'bluekai.com', 'krxd.net', 'exelator.com', 'rlcdn.com', 'agkn.com', 'mathtag.com', 'everesttech.net',
  'rfihub.com', 'tapad.com', 'hotjar.com', 'hotjar.io', 'mouseflow.com', 'crazyegg.com', 'clarity.ms',
  'bat.bing.com', 'analytics.yahoo.com', 'analytics.tiktok.com', 'chartbeat.com', 'chartbeat.net',
  // Россия и СНГ
  'adriver.ru', 'adfox.ru', 'yandex.ru/ads', 'mc.yandex.ru', 'mc.yandex.com', 'an.yandex.ru', 'yabs.yandex.ru',
  'top-fwz1.mail.ru', 'top.mail.ru', 'counter.yadro.ru', 'tns-counter.ru', 'counter.rambler.ru',
  'relap.io', 'marketgid.com', 'begun.ru', 'smi2.ru', 'smi2.net', 'kadam.net', 'getintent.com',
  'buzzoola.com', 'segmento.ru', 'adhigh.net', 'otm-r.com', '24smi.net', '24smi.org', 'directadvert.ru',
  // Google и YouTube: рекламные запросы
  'google.com/pagead', 'youtube.com/pagead', 'youtube.com/api/stats/ads', 'youtube.com/get_midroll_info'
]
let win
let blockImages = false
let adblockOn = true
let adAllow = []   // сайты-исключения: на них реклама не блокируется

function isBlocked(urlStr) {
  try {
    const u = new URL(urlStr)
    const host = u.hostname.toLowerCase()
    const p = u.pathname.toLowerCase()
    return BLOCKED.some(rule => {
      const [domain, ...rest] = rule.split('/')
      const pathRule = rest.join('/')
      const dm = host === domain || host.endsWith('.' + domain)
      return dm && (!pathRule || p.startsWith('/' + pathRule))
    })
  } catch (e) { return false }
}

function pageAllowed(urlStr) {
  try {
    const h = new URL(String(urlStr)).hostname.toLowerCase().replace(/^www\./, '')
    return adAllow.some(d => h === d || h.endsWith('.' + d))
  } catch (e) { return false }
}

// Скрываем оставшиеся рекламные блоки на любых сайтах (то, что не удалось отрезать на уровне запросов)
const COSMETIC_CSS = [
  'ins.adsbygoogle', '.adsbygoogle', '.google-auto-placed', 'amp-ad', '[id^="google_ads_"]', '[id^="div-gpt-ad"]',
  'iframe[src*="googlesyndication.com"]', 'iframe[src*="doubleclick.net"]', 'iframe[id^="google_ads"]',
  '[data-ad-slot]', '[data-google-query-id]', '#tads', '#tadsb', '#bottomads',
  '.taboola', '[id^="taboola-"]', '.OUTBRAIN', '[id^="outbrain"]', '.ob-widget',
  '[id^="yandex_rtb_"]', '.yandex-rtb-block', '[id^="adfox_"]', '[class*="adfox-banner"]',
  '.advertisement', '.ad-banner', '.banner-ad', '.ad-slot', '.sponsored-ad'
].join(',') + '{display:none !important}'

// =====================================================================
//  Реклама на YouTube
//  Эта функция целиком выполняется ВНУТРИ страницы YouTube.
//  1) вырезает рекламу из ответов плеера, 2) прячет рекламные блоки,
//  3) если реклама всё же началась — мгновенно перематывает и жмёт «Пропустить».
// =====================================================================
function ytInject() {
  try {
    if (window.__bpYt) return
    if (!/(^|\.)youtube\.com$/.test(location.hostname)) return
    window.__bpYt = true

    const KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams']
    const prune = (o) => {
      try {
        if (o && typeof o === 'object') {
          KEYS.forEach(k => { if (k in o) delete o[k] })
          if (o.playerResponse) prune(o.playerResponse)
        }
      } catch (e) {}
      return o
    }

    const origParse = JSON.parse
    JSON.parse = function () { return prune(origParse.apply(this, arguments)) }

    const origJson = Response.prototype.json
    Response.prototype.json = function () { return origJson.apply(this, arguments).then(prune) }

    let ipr
    try {
      Object.defineProperty(window, 'ytInitialPlayerResponse', {
        configurable: true,
        get() { return ipr },
        set(v) { ipr = prune(v) }
      })
    } catch (e) {}

    const css = [
      '#masthead-ad', '#player-ads', 'ytd-ad-slot-renderer', 'ytd-in-feed-ad-layout-renderer',
      'ytd-banner-promo-renderer', 'ytd-statement-banner-renderer', 'ytd-display-ad-renderer',
      'ytd-promoted-sparkles-web-renderer', 'ytd-promoted-video-renderer', 'ytd-companion-slot-renderer',
      'ytd-action-companion-ad-renderer', 'ytd-player-legacy-desktop-watch-ads-renderer',
      '.ytp-ad-overlay-container', '.ytp-ad-overlay-slot', '.ytp-paid-content-overlay',
      'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
      'ytd-rich-section-renderer:has(ytd-statement-banner-renderer)',
      'ytd-rich-section-renderer:has(ytd-ad-slot-renderer)',
      'ytd-reel-video-renderer:has(ytd-ad-slot-renderer)',
      'ytd-mealbar-promo-renderer', 'yt-mealbar-promo-renderer'
    ].join(',') + '{display:none !important}'

    const addCss = () => {
      if (document.getElementById('__bp_yt_css')) return
      const root = document.head || document.documentElement
      if (!root) return
      const s = document.createElement('style')
      s.id = '__bp_yt_css'
      s.textContent = css
      root.appendChild(s)
    }
    addCss()

    const SKIP = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, ' +
      '.ytp-ad-skip-button-container button, .ytp-ad-overlay-close-button'
    let saved = null

    setInterval(() => {
      addCss()
      const player = document.querySelector('.html5-video-player')
      const video = player && (player.querySelector('video.html5-main-video') || player.querySelector('video'))
      const inAd = !!(player && (player.classList.contains('ad-showing') ||
        player.querySelector('.ytp-ad-player-overlay-layout, .ytp-ad-player-overlay')))

      if (video && inAd) {
        if (!saved) saved = { muted: video.muted, rate: video.playbackRate }
        video.muted = true
        try { video.playbackRate = 16 } catch (e) {}
        if (isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.2) {
          try { video.currentTime = video.duration } catch (e) {}
        }
      } else if (video && saved) {
        video.muted = saved.muted
        try { video.playbackRate = saved.rate || 1 } catch (e) {}
        saved = null
      }

      document.querySelectorAll(SKIP).forEach(b => { try { b.click() } catch (e) {} })

      // Окно «блокировщики рекламы нарушают правила» — убираем и продолжаем видео
      const enf = document.querySelector('ytd-enforcement-message-view-model')
      if (enf) {
        const dlg = enf.closest('tp-yt-paper-dialog') || enf
        try { dlg.remove() } catch (e) {}
        document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach(x => { try { x.remove() } catch (e) {} })
        if (video && video.paused) { try { video.play().catch(() => {}) } catch (e) {} }
      }
    }, 150)
  } catch (e) {}
}
const YT_SRC = '(' + ytInject.toString() + ')()'

// Скрипты ставятся в каждую вкладку ДО загрузки страницы (через отладчик Chromium):
//  1) блокировщик рекламы YouTube, 2) фон и частицы Google (чтобы не было чёрной вспышки и задержки)
const ytIds = new Map()
const skinIds = new Map()   // contents -> { id, ver }
let skinPayload = null
let skinSrc = ''

function setSkin(p) {
  skinPayload = p
  if (p && p.enabled) {
    // внутри страницы сразу проверяем адрес, чтобы на чужих сайтах скрипт не делал ничего
    skinSrc = '(function(){try{if(window!==window.top||!/(^|\\.)google\\./.test(location.hostname))return;' +
      '(' + skinBoot.toString() + ')(' + JSON.stringify(p) + ')}catch(e){}})()'
  } else skinSrc = ''
}

const dbgChain = new WeakMap()
function syncScripts(contents) {
  const prev = dbgChain.get(contents) || Promise.resolve()
  const next = prev.then(() => doSync(contents)).catch(() => {})
  dbgChain.set(contents, next)
  return next
}
async function doSync(contents) {
  if (contents.isDestroyed()) return
  try {
    if (!contents.debugger.isAttached()) {
      contents.debugger.attach('1.3')
      await contents.debugger.sendCommand('Page.enable')
    }
  } catch (err) { return }
  const dbg = contents.debugger
  // --- YouTube ---
  try {
    if (adblockOn && !ytIds.has(contents)) {
      const r = await dbg.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: YT_SRC })
      ytIds.set(contents, r.identifier)
    } else if (!adblockOn && ytIds.has(contents)) {
      await dbg.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: ytIds.get(contents) })
      ytIds.delete(contents)
    }
  } catch (err) {}
  // --- Фон и частицы Google ---
  try {
    const cur = skinIds.get(contents)
    const wantVer = skinSrc ? skinPayload.ver : null
    if (cur && cur.ver !== wantVer) {
      await dbg.sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: cur.id })
      skinIds.delete(contents)
    }
    if (skinSrc && !skinIds.has(contents)) {
      const r = await dbg.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: skinSrc })
      skinIds.set(contents, { id: r.identifier, ver: wantVer })
    }
  } catch (err) {}
}

// =====================================================================
//  Разрешения сайтов (запоминаются в файле)
// =====================================================================
const permFile = () => path.join(app.getPath('userData'), 'permissions.json')
let permStore = {}
function loadPerms() {
  try {
    const d = JSON.parse(fs.readFileSync(permFile(), 'utf8'))
    if (d && typeof d === 'object') permStore = d
  } catch (e) {}
}
function savePerms() { try { fs.writeFileSync(permFile(), JSON.stringify(permStore)) } catch (e) {} }

// Безобидные вещи, о которых не нужно спрашивать
// Ключ «сайта»: без www; все google.* (google.com, google.es ...) считаются одним сайтом,
// чтобы вопрос не повторялся на каждом домене и поддомене
function permKey(origin, permission) {
  let host = ''
  try { host = new URL(origin).hostname.toLowerCase().replace(/^www\./, '') } catch (e) { host = origin }
  if (/^([a-z0-9-]+\.)*google\.[a-z.]{2,6}$/.test(host)) host = 'google'
  return host + '|' + permission
}
const AUTO_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'keyboardLock'])
const pending = new Map() // key -> { id, cbs: [] }
let permSeq = 0

// =====================================================================
//  Загрузки и полноэкранный режим
// =====================================================================
const toUI = (ch, data) => { try { if (win && !win.isDestroyed()) win.webContents.send(ch, data) } catch (e) {} }
const dlItems = new Map()
let dlSeq = 0
function dlDir() { return app.getPath('downloads') }
function uniquePath(dir, name) {
  const ext = path.extname(name), base = path.basename(name, ext)
  let p = path.join(dir, name), n = 0
  while (fs.existsSync(p) && n < 999) { n++; p = path.join(dir, base + ' (' + n + ')' + ext) }
  return p
}
function insideDownloads(p) {
  try {
    const r = path.resolve(String(p || '')), d = path.resolve(dlDir())
    return r.toLowerCase().startsWith((d + path.sep).toLowerCase())
  } catch (e) { return false }
}
async function savePdf(c) {
  try {
    const buf = await c.printToPDF({ printBackground: true })
    let title = ''
    try { title = c.getTitle() } catch (e) {}
    const safe = String(title || 'page').replace(/[<>:"\/\\|?*\x00-\x1f]/g, '_').slice(0, 80).trim() || 'page'
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(dlDir(), safe + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    if (r.canceled || !r.filePath) return
    fs.writeFileSync(r.filePath, buf)
    toUI('toast', 'PDF сохранён: ' + path.basename(r.filePath))
  } catch (e) { toUI('toast', 'Не удалось сохранить PDF') }
}
let f11 = false, htmlFs = false
function sendFs() { toUI('fs-state', { f11: f11, html: htmlFs }) }
function toggleF11() {
  if (!win || win.isDestroyed()) return
  f11 = !f11
  win.setFullScreen(f11 || htmlFs)
  sendFs()
}

function createWindow () {
  win = new BrowserWindow({
    width: 1280, height: 800,
    minWidth: 640, minHeight: 420,
    frame: false,                 // своя шапка с кнопками, как в Python-версии
    backgroundColor: '#121317',
    show: false,                  // показываем окно, когда оно готово — без белой вспышки
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { nodeIntegration: true, contextIsolation: false, webviewTag: true, backgroundThrottling: false }
  })
  // Вкладки (webview): жёстко задаём безопасные настройки, чужой preload и странные адреса не пропускаем
  win.webContents.on('will-attach-webview', (ev, webPreferences, params) => {
    let okPre = false
    try {
      const pp = path.resolve(fileURLToPath(params.preload))
      okPre = path.basename(pp) === 'webview-preload.js' && pp.toLowerCase().startsWith(path.resolve(__dirname).toLowerCase())
    } catch (e) {}
    if (!okPre) { delete webPreferences.preload; delete params.preload }
    webPreferences.nodeIntegration = false
    webPreferences.nodeIntegrationInSubFrames = false
    webPreferences.contextIsolation = true
    webPreferences.sandbox = true
    webPreferences.webSecurity = true
    webPreferences.allowRunningInsecureContent = false
    webPreferences.experimentalFeatures = false
    if (params.src && !/^(https?:|file:|about:blank)/i.test(String(params.src))) ev.preventDefault()
  })
  // Интерфейс браузера (с доступом к Node) не должен переходить на другие страницы и открывать окна
  win.webContents.on('will-navigate', (ev) => ev.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.loadFile('index.html')
  win.once('ready-to-show', () => win.show())
  setTimeout(() => { if (win && !win.isDestroyed() && !win.isVisible()) win.show() }, 3000)
  // Для отладки раскомментируй следующую строку (убери два слеша):
  // win.webContents.openDevTools({ mode: 'detach' })
  rendererReady = false
  win.webContents.on('did-finish-load', () => {
    rendererReady = true
    const list = pendingUrls; pendingUrls = []
    list.forEach(u => win.webContents.send('open-tab', u))
  })
  // Кнопки «назад/вперёд» на мыши и мультимедийных клавиатурах
  win.on('app-command', (e, cmd) => {
    if (cmd === 'browser-backward') win.webContents.send('nav-cmd', 'back')
    else if (cmd === 'browser-forward') win.webContents.send('nav-cmd', 'forward')
  })
  win.on('minimize', () => win.webContents.send('minimized'))
  win.on('restore', () => win.webContents.send('restored'))
  win.on('leave-full-screen', () => { f11 = false; htmlFs = false; sendFs() })
  // F11, когда фокус в интерфейсе браузера (а не внутри страницы)
  win.webContents.on('before-input-event', (ev, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { ev.preventDefault(); if (!input.isAutoRepeat) toggleF11() }
  })
}

app.whenReady().then(() => {
  loadPerms()
  const ses = session.defaultSession

  // Блокировка рекламы + (в эко-режиме) картинок
  ses.webRequest.onBeforeRequest((details, cb) => {
    if (adblockOn && isBlocked(details.url)) {
      let pageUrl = ''
      try { pageUrl = details.webContents ? details.webContents.getURL() : '' } catch (e) {}
      if (!(pageUrl && pageAllowed(pageUrl))) return cb({ cancel: true })
    }
    if (blockImages && details.resourceType === 'image' && !details.url.startsWith('file:')) {
      return cb({ cancel: true })
    }
    cb({})
  })

  // Запросы разрешений (камера, микрофон, геолокация...) — карточка в окне браузера
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (AUTO_ALLOW.has(permission)) return callback(true)
    let origin = ''
    try { origin = new URL((details && details.requestingUrl) || wc.getURL()).origin } catch (e) {}
    if (!origin || origin === 'null') return callback(false)

    const key = permKey(origin, permission)
    if (permStore[key] === 'allow') return callback(true)
    if (permStore[key] === 'deny') return callback(false)
    if (!win || win.isDestroyed()) return callback(false)

    const ex = pending.get(key)
    if (ex) { ex.cbs.push(callback); return }
    const id = ++permSeq
    pending.set(key, { id: id, cbs: [callback] })
    win.webContents.send('perm-ask', {
      id: id, origin: origin, permission: permission,
      mediaTypes: (details && details.mediaTypes) || []
    })
  })

  ipcMain.on('perm-answer', (e, id, choice) => {
    for (const [key, p] of pending) {
      if (p.id !== id) continue
      pending.delete(key)
      const allow = choice === 'once' || choice === 'always'
      if (choice === 'always') { permStore[key] = 'allow'; savePerms() }
      else if (choice === 'deny' || choice === 'dismiss') { permStore[key] = 'deny'; savePerms() }
      p.cbs.forEach(cb => { try { cb(allow) } catch (err) {} })
      break
    }
  })
  ipcMain.on('perm-reset', () => { permStore = {}; savePerms() })

  // Загрузки: файл сразу идёт в папку «Загрузки», прогресс показывается в окне браузера
  ses.on('will-download', (ev, item) => {
    const name = path.basename(String(item.getFilename() || 'download')).replace(/[<>:"\/\\|?*\x00-\x1f]/g, '_').trim() || 'download'
    const dest = uniquePath(dlDir(), name)
    try { item.setSavePath(dest) } catch (e) {}
    const id = Date.now().toString(36) + '-' + (++dlSeq)
    dlItems.set(id, item)
    toUI('dl-start', { id: id, name: path.basename(dest), path: dest, total: item.getTotalBytes(), t: Date.now() })
    let last = 0, lastPaused = false
    item.on('updated', (e2, state) => {
      const now = Date.now(), paused = item.isPaused()
      if (now - last < 250 && paused === lastPaused) return
      last = now; lastPaused = paused
      toUI('dl-update', { id: id, received: item.getReceivedBytes(), total: item.getTotalBytes(), state: state, paused: paused })
    })
    item.once('done', (e2, state) => {
      dlItems.delete(id)
      toUI('dl-done', { id: id, state: state, received: item.getReceivedBytes(), total: item.getTotalBytes(), path: item.getSavePath() || dest })
    })
  })
  ipcMain.on('dl-action', (e, id, action, p) => {
    const item = dlItems.get(String(id))
    try {
      if (action === 'cancel' && item) item.cancel()
      else if (action === 'pause' && item) item.pause()
      else if (action === 'resume' && item && item.canResume()) item.resume()
      else if (action === 'open' && insideDownloads(p)) shell.openPath(path.resolve(String(p)))
      else if (action === 'show' && insideDownloads(p)) shell.showItemInFolder(path.resolve(String(p)))
      else if (action === 'folder') shell.openPath(dlDir())
    } catch (err) {}
  })

  // Очистка кэша / куки и данных сайтов
  ipcMain.handle('clear-data', async (e, what) => {
    try {
      if (what === 'cache') {
        await ses.clearCache()
        try { await ses.clearCodeCaches({}) } catch (er) {}
        try { await ses.clearAuthCache() } catch (er) {}
      } else if (what === 'site') {
        await ses.clearStorageData({ storages: ['cookies', 'filesystem', 'indexdb', 'localstorage', 'shadercache', 'websql', 'serviceworkers', 'cachestorage'] })
      } else return false
      return true
    } catch (err) { return false }
  })

  // Перенос настроек в файл и обратно
  ipcMain.handle('export-file', async (e, text) => {
    try {
      const stamp = new Date().toISOString().slice(0, 10)
      const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'boost-browser-' + stamp + '.json'), filters: [{ name: 'JSON', extensions: ['json'] }] })
      if (r.canceled || !r.filePath) return null
      fs.writeFileSync(r.filePath, String(text), 'utf8')
      return path.basename(r.filePath)
    } catch (err) { return false }
  })
  ipcMain.handle('import-file', async () => {
    try {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] })
      if (r.canceled || !r.filePaths[0]) return null
      if (fs.statSync(r.filePaths[0]).size > 20 * 1024 * 1024) return false
      return fs.readFileSync(r.filePaths[0], 'utf8')
    } catch (err) { return false }
  })


  // =====================================================================
  //  Менеджер паролей: пароли шифруются средствами системы (Windows DPAPI через safeStorage)
  // =====================================================================
  const pwFile = () => path.join(app.getPath('userData'), 'passwords.json')
  let pwData = { items: [], never: [] }
  try {
    const d = JSON.parse(fs.readFileSync(pwFile(), 'utf8'))
    if (d && Array.isArray(d.items)) {
      pwData = {
        items: d.items.filter(i => i && typeof i.id === 'string' && typeof i.host === 'string' && typeof i.p === 'string'),
        never: Array.isArray(d.never) ? d.never.filter(x => typeof x === 'string') : []
      }
    }
  } catch (e) {}
  const savePw = () => {
    try { const tmp = pwFile() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(pwData)); fs.renameSync(tmp, pwFile()) } catch (e) {}
  }
  const pwOk = () => { try { return safeStorage.isEncryptionAvailable() } catch (e) { return false } }
  const pwEnc = (t) => safeStorage.encryptString(String(t)).toString('base64')
  const pwDec = (b) => { try { return safeStorage.decryptString(Buffer.from(String(b), 'base64')) } catch (e) { return null } }
  const normHost = (h) => String(h || '').toLowerCase().replace(/^www\./, '').slice(0, 200)
  const cleanCred = (d) => ({
    host: normHost(d && d.host),
    user: String((d && d.user) || '').slice(0, 200),
    pass: String((d && d.pass) || '').slice(0, 500)
  })

  ipcMain.handle('pw-state', () => ({ ok: pwOk(), count: pwData.items.length }))
  ipcMain.handle('pw-check', (e, d) => {
    const c = cleanCred(d)
    if (!c.host || !c.pass) return 'skip'
    if (pwData.never.includes(c.host)) return 'never'
    if (!pwOk()) return 'off'
    const it = pwData.items.find(i => i.host === c.host && i.user === c.user)
    if (!it) return 'new'
    return pwDec(it.p) === c.pass ? 'same' : 'update'
  })
  ipcMain.handle('pw-save', (e, d) => {
    const c = cleanCred(d)
    if (!c.host || !c.pass || !pwOk()) return false
    try {
      const enc = pwEnc(c.pass)
      const idx = pwData.items.findIndex(i => i.host === c.host && i.user === c.user)
      const id = idx >= 0 ? pwData.items[idx].id : crypto.randomBytes(8).toString('hex')
      if (idx >= 0) pwData.items.splice(idx, 1)
      pwData.items.unshift({ id: id, host: c.host, user: c.user, p: enc })
      if (pwData.items.length > 2000) pwData.items.length = 2000
      savePw()
      return true
    } catch (err) { return false }
  })
  ipcMain.handle('pw-get', (e, host) => {
    const h = normHost(host)
    if (!h || !pwOk()) return []
    return pwData.items.filter(i => i.host === h)
      .map(i => ({ user: i.user, pass: pwDec(i.p) }))
      .filter(c => typeof c.pass === 'string')
  })
  ipcMain.handle('pw-list', () => pwData.items.map(i => ({ id: i.id, host: i.host, user: i.user })))
  ipcMain.handle('pw-reveal', (e, id) => {
    const it = pwData.items.find(i => i.id === String(id))
    return it ? pwDec(it.p) : null
  })
  ipcMain.handle('pw-delete', (e, id) => {
    const n = pwData.items.length
    pwData.items = pwData.items.filter(i => i.id !== String(id))
    if (pwData.items.length !== n) savePw()
    return true
  })
  ipcMain.handle('pw-clear', () => { pwData.items = []; savePw(); return true })
  ipcMain.handle('pw-never', (e, host) => {
    const h = normHost(host)
    if (h && !pwData.never.includes(h)) { pwData.never.push(h); savePw() }
    return true
  })

  // =====================================================================
  //  Перевод на русский (бесплатный переводчик Google; текст страницы уходит в Google)
  // =====================================================================
  async function gtr(text) {
    const base = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t'
    let r = null
    try {
      r = await net.fetch(base, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'q=' + encodeURIComponent(text),
        signal: AbortSignal.timeout(15000)
      })
    } catch (err) { r = null }
    if ((!r || !r.ok) && encodeURIComponent(text).length < 6500) {
      r = await net.fetch(base + '&q=' + encodeURIComponent(text), { signal: AbortSignal.timeout(15000) })
    }
    if (!r || !r.ok) throw new Error('translate failed')
    const d = await r.json()
    const segs = Array.isArray(d && d[0]) ? d[0].filter(x => Array.isArray(x) && typeof x[0] === 'string') : []
    return { segs: segs, lang: typeof (d && d[2]) === 'string' ? d[2] : '' }
  }
  ipcMain.handle('translate', async (e, texts) => {
    try {
      if (!Array.isArray(texts) || !texts.length || texts.length > 80) return null
      const lines = texts.map(t => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, 3000))
      if (lines.reduce((a, t) => a + t.length, 0) > 9000) return null
      const first = await gtr(lines.join('\n'))
      const out = []
      let cT = '', cO = ''
      first.segs.forEach(sg => {
        cT += sg[0]; cO += (typeof sg[1] === 'string' ? sg[1] : '')
        if (/\n$/.test(cO)) { out.push(cT.replace(/\n+$/, '')); cT = ''; cO = '' }
      })
      if (cO || cT) out.push(cT.replace(/\n+$/, ''))
      if (out.length === lines.length) return { out: out, lang: first.lang }
      // Строки «съехали» — переводим по одной (медленнее, но точно)
      const res = new Array(lines.length).fill(null)
      let i = 0
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (i < lines.length) {
          const k = i++
          if (!lines[k]) { res[k] = ''; continue }
          try { res[k] = (await gtr(lines[k])).segs.map(x => x[0]).join('') } catch (er) {}
        }
      }))
      return { out: res, lang: first.lang }
    } catch (err) { return null }
  })

  // Сайты-исключения для блокировщика рекламы
  ipcMain.on('adblock-allow', (e, list) => {
    adAllow = Array.isArray(list)
      ? list.map(x => String(x).toLowerCase().replace(/^www\./, '')).filter(x => /^[a-z0-9.-]+$/.test(x)).slice(0, 500)
      : []
  })

  ipcMain.on('eco', (e, noImages) => { blockImages = !!noImages })

  // Настройки фона/частиц Google от окна браузера
  ipcMain.on('skin', (e, payload) => {
    setSkin(payload && typeof payload === 'object' ? payload : null)
    const { webContents } = require('electron')
    webContents.getAllWebContents().forEach(c => { if (c.getType() === 'webview') syncScripts(c) })
  })

  // Заранее открываем соединение с сайтом (DNS + TLS), пока человек ещё печатает адрес
  ipcMain.on('preconnect', (e, url) => {
    try {
      const u = new URL(String(url))
      if (u.protocol === 'https:' || u.protocol === 'http:') ses.preconnect({ url: u.origin, numSockets: 2 })
    } catch (err) {}
  })

  ipcMain.on('adblock', (e, on) => {
    adblockOn = !!on
    const { webContents } = require('electron')
    webContents.getAllWebContents().forEach(c => { if (c.getType() === 'webview') syncScripts(c) })
  })

  // Навигация вкладки (через navigationHistory — работает и в новых версиях Electron)
  const hist = (c) => c.navigationHistory || c
  ipcMain.handle('nav', async (e, id, action) => {
    const c = allContents.fromId(id)
    if (!c || c.isDestroyed()) return false
    const h = hist(c)
    try {
      if (action === 'canBack') return !!h.canGoBack()
      if (action === 'canForward') return !!h.canGoForward()
      if (action === 'back') { if (h.canGoBack()) { h.goBack(); return true } return false }
      if (action === 'forward') { if (h.canGoForward()) { h.goForward(); return true } return false }
    } catch (err) {}
    return false
  })

  // Действия из меню правой кнопки
  ipcMain.on('ctx-action', (e, id, action, data) => {
    const c = allContents.fromId(id)
    if (!c || c.isDestroyed()) return
    try {
      switch (action) {
        case 'copy': c.copy(); break
        case 'cut': c.cut(); break
        case 'paste': c.paste(); break
        case 'selectAll': c.selectAll(); break
        case 'copyImage': c.copyImageAt(data.x, data.y); break
        case 'saveImage': c.downloadURL(String(data.url)); break
        case 'saveLink': c.downloadURL(String(data.url)); break
        case 'copyText': clipboard.writeText(String(data.text || '')); break
        case 'reload': c.reload(); break
        case 'print': c.print({ printBackground: true }); break
        case 'pdf': savePdf(c); break
        case 'devtools': if (c.isDevToolsOpened()) c.closeDevTools(); else c.openDevTools({ mode: 'detach' }); break
        case 'inspect': c.inspectElement(Math.round(Number((data || {}).x) || 0), Math.round(Number((data || {}).y) || 0)); break
      }
    } catch (err) {}
  })

  // Папка для своих звуков клавиш
  ipcMain.handle('sounds-dir', () => {
    const d = path.join(app.getPath('userData'), 'sounds')
    try { fs.mkdirSync(d, { recursive: true }) } catch (e) {}
    return d
  })

  // Кнопки окна (свернуть / развернуть / закрыть)
  ipcMain.on('win', (e, action) => {
    if (!win) return
    if (action === 'min') win.minimize()
    else if (action === 'max') { win.isMaximized() ? win.unmaximize() : win.maximize() }
    else if (action === 'close') win.close()
  })

  // Подсказки Google для поиска
  ipcMain.handle('suggest', async (e, q) => {
    try {
      const r = await net.fetch('https://suggestqueries.google.com/complete/search?client=firefox&q=' + encodeURIComponent(String(q).slice(0, 200)))
      const d = await r.json()
      return Array.isArray(d) && Array.isArray(d[1]) ? d[1].slice(0, 6) : []
    } catch (err) { return [] }
  })

  // Иконка сайта (возвращаем как data: URL, чтобы можно было вычислить цвет)
  ipcMain.handle('favicon', async (e, host) => {
    try {
      if (!/^[a-z0-9.\-]+$/i.test(String(host))) return null
      const r = await net.fetch('https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64')
      if (!r.ok) return null
      const buf = Buffer.from(await r.arrayBuffer())
      const type = r.headers.get('content-type') || 'image/png'
      return 'data:' + type + ';base64,' + buf.toString('base64')
    } catch (err) { return null }
  })

  createWindow()
  setupUpdater(() => win)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Ссылки с target=_blank открываем в новой вкладке нашего браузера
app.on('web-contents-created', (e, contents) => {
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (win && isWebUrl(url)) win.webContents.send('open-tab', url)   // javascript:, file:, data: и т.п. не открываем
      return { action: 'deny' }
    })
    // Страница сама не может уйти на file:, data: и прочие нестандартные адреса
    const guardNav = (ev, url) => {
      if (isWebUrl(url) || url === 'about:blank') return
      let cur = ''
      try { cur = contents.getURL() } catch (e) {}
      if (/^file:/i.test(url) && /^file:/i.test(cur)) return
      ev.preventDefault()
    }
    contents.on('will-navigate', guardNav)
    contents.on('will-redirect', guardNav)
    contents.once('destroyed', () => { ytIds.delete(contents); skinIds.delete(contents) })
    // Полный экран из страницы (кнопка на видео YouTube и т.п.): окно целиком, панели браузера прячутся
    contents.on('enter-html-full-screen', () => {
      htmlFs = true
      if (win && !win.isDestroyed() && !win.isFullScreen()) win.setFullScreen(true)
      sendFs()
    })
    contents.on('leave-html-full-screen', () => {
      htmlFs = false
      if (win && !win.isDestroyed() && !f11 && win.isFullScreen()) win.setFullScreen(false)
      sendFs()
    })
    // Правая кнопка внутри страницы → своё меню в окне браузера
    contents.on('context-menu', (ev, p) => {
      if (!win || win.isDestroyed()) return
      win.webContents.send('page-ctx', {
        id: contents.id, x: p.x, y: p.y,
        link: p.linkURL || '', mediaType: p.mediaType, src: p.srcURL || '', text: p.selectionText || '',
        editable: !!p.isEditable, flags: p.editFlags || {}, pageUrl: p.pageURL || ''
      })
    })
    // Горячие клавиши работают, даже когда фокус внутри страницы
    contents.on('before-input-event', (ev, input) => {
      if (input.type !== 'keyDown' || !win || win.isDestroyed()) return
      if (input.key === 'F11') { ev.preventDefault(); if (!input.isAutoRepeat) toggleF11(); return }
      if (!input.isAutoRepeat) win.webContents.send('keysound', { key: input.key, mod: !!(input.control || input.alt || input.meta) })
      if (!(input.control || input.alt || input.meta || input.key === 'F5' || input.key === 'F12')) return
      const k = input.key
      const key = k.length === 1 ? k.toUpperCase() : k
      const fixed = (input.control && !input.alt && !input.shift && (key === 'T' || key === 'W' || key === 'L' || key === 'F' || key === 'P')) ||
        key === 'F5' || key === 'F12' || (input.alt && (key === 'ArrowLeft' || key === 'ArrowRight')) ||
        (input.control && input.shift && key === 'T')
      if (fixed) ev.preventDefault()
      win.webContents.send('hotkey', { key: key, ctrl: !!input.control, alt: !!input.alt, shift: !!input.shift, meta: !!input.meta })
    })
    syncScripts(contents)
    // запасной вариант, если скрипт не успел встать до загрузки страницы
    contents.on('dom-ready', () => {
      let cur = ''
      try { cur = contents.getURL() } catch (e) {}
      if (adblockOn && !pageAllowed(cur)) contents.insertCSS(COSMETIC_CSS).catch(() => {})
      if (adblockOn) contents.executeJavaScript(YT_SRC).catch(() => {})
    })
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
