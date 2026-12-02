const { ipcRenderer, webUtils } = require('electron');
let skinBoot = function () {};
try { skinBoot = require('./skin.js').skinBoot || skinBoot; } catch (e) {}
const $ = (id) => document.getElementById(id);
const nodeFs = require('fs'), nodePath = require('path');
const { pathToFileURL } = require('url');

// =====================================================================
//  Хранилище и настройки
// =====================================================================
const MAX_SHORTCUTS = 12;
const loadData = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return (v === null || v === undefined) ? d : v; } catch (e) { return d; } };
const saveData = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

const DEFAULT_CFG = {
  theme: 'dark', custom_color: '#ff2e55', bg_image: '', bg_dim: 45,
  particles_enabled: true, particles_type: 'dots', particles_count: 85, particles_speed: 4,
  particles_size: 2, particles_color: '#dbeafe', particles_auto: true, particles_opacity: 70, particles_glow: true,
  eco_mode: false, eco_no_images: false, freeze_on_minimize: false, restore_session: true, auto_sleep: true, sleep_minutes: 20,
  hotkey_reopen: 'Ctrl+Shift+T', shortcuts: [], google_skin: true, adblock: true,
  adblock_allow: '', passwords_on: true, translate_offer: true,
  keysound_on: false, keysound_id: 'click', keysound_vol: 60, keysound_ms: 160, custom_sounds: []
};
let cfg = Object.assign({}, DEFAULT_CFG, loadData('cfg', {}));
if (!Array.isArray(cfg.shortcuts)) cfg.shortcuts = [];
// Однократная миграция: раньше сон вкладок был включён по умолчанию и перезагружал страницы
if (!loadData('migr_nosleep', false)) { cfg.freeze_on_minimize = false; saveData('cfg', cfg); saveData('migr_nosleep', true); }
cfg.shortcuts = cfg.shortcuts.filter(s => s && typeof s === 'object' && s.url);
if (!Array.isArray(cfg.custom_sounds)) cfg.custom_sounds = [];
cfg.custom_sounds = cfg.custom_sounds.filter(s => s && s.id && s.file);
let histItems = loadData('histItems', []);
if (!Array.isArray(histItems)) histItems = [];
const closedTabs = [];

const ECO_CSS = '*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;' +
  'animation-iteration-count:1!important;transition-duration:.001s!important;transition-delay:0s!important;scroll-behavior:auto!important}';

// =====================================================================
//  Иконки
// =====================================================================
const ICONS = {
  back: '<polyline points="15 18 9 12 15 6"></polyline>',
  forward: '<polyline points="9 18 15 12 9 6"></polyline>',
  reload: '<polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
  close: '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>',
  minimize: '<line x1="5" y1="12" x2="19" y2="12"></line>',
  maximize: '<rect x="4" y="4" width="16" height="16" rx="2"></rect>',
  globe: '<circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>',
  volume_off: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line>',
  search: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
  history: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>',
  settings: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>'
};
ICONS.download = '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>';
ICONS.lock = '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>';
ICONS.warn = '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>';
ICONS.up = '<polyline points="18 15 12 9 6 15"></polyline>';
ICONS.down = '<polyline points="6 9 12 15 18 9"></polyline>';
ICONS.alert = '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>';
function svg(name, size) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = svg(el.dataset.icon, Number(el.dataset.size) || 16); });

// =====================================================================
//  Цветовые утилиты
// =====================================================================
function hex2rgb(h) {
  h = String(h || '').trim();
  if (!/^#?[0-9a-f]{6}$/i.test(h)) return null;
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgb2hex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function validColor(h, fallback) { const c = hex2rgb(h); return c ? rgb2hex(c[0], c[1], c[2]) : fallback; }
function mix(a, b, t) { // t — доля цвета a (0..1)
  const A = hex2rgb(a), B = hex2rgb(b);
  return rgb2hex(A[0] * t + B[0] * (1 - t), A[1] * t + B[1] * (1 - t), A[2] * t + B[2] * (1 - t));
}
function isBright(h) { const c = hex2rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 165; }
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6; if (h < 0) h += 1;
  }
  return { h: h, s: mx === 0 ? 0 : d / mx, v: mx, gray: d === 0 };
}
function hsv2hex(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  let r, g, b;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; default: r = v; g = p; b = q;
  }
  return rgb2hex(r * 255, g * 255, b * 255);
}
function autoParticleColor(theme, customHex) {
  if (theme === 'light') return '#3b82f6';
  if (theme === 'custom') {
    const base = validColor(customHex, '#ff2e55');
    const c = hex2rgb(base), hsv = rgb2hsv(c[0], c[1], c[2]);
    if (hsv.gray) return '#e2e8f0';
    if (isBright(base)) return hsv2hex(hsv.h, Math.min(1, Math.max(0.55, hsv.s * 1.1)), 0.32);
    return hsv2hex(hsv.h, Math.max(0.24, hsv.s * 0.42), 1.0);
  }
  return '#dbeafe';
}
// Самый заметный цвет иконки сайта (для подсветки активной вкладки)
function dominantColor(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0, 12, 12);
        const data = cx.getImageData(0, 0, 12, 12).data;
        const buckets = {};
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 140) continue;
          const hsv = rgb2hsv(data[i], data[i + 1], data[i + 2]);
          if (hsv.gray || hsv.s < 0.35 || hsv.v < 0.3) continue;
          const w = hsv.s * hsv.v, k = Math.floor(hsv.h * 12) % 12;
          const a = buckets[k] || (buckets[k] = [0, 0, 0, 0]);
          a[0] += w; a[1] += data[i] * w; a[2] += data[i + 1] * w; a[3] += data[i + 2] * w;
        }
        let best = null;
        Object.keys(buckets).forEach(k => { if (!best || buckets[k][0] > best[0]) best = buckets[k]; });
        if (!best || best[0] < 3.0) return resolve(null);
        const h = rgb2hsv(best[1] / best[0], best[2] / best[0], best[3] / best[0]);
        resolve(hsv2hex(h.h, Math.max(h.s, 0.6), Math.max(h.v, 0.75)));
      } catch (e) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

// =====================================================================
//  Темы
// =====================================================================
let pal = null;
function getPalette(c) {
  const theme = c.theme;
  const custom = validColor(c.custom_color, '#ff2e55');
  if (theme === 'custom') {
    const light = isBright(custom);
    let p;
    if (light) {
      const strip = mix(custom, '#e5e7eb', 0.42);
      p = { light: true, strip: strip, nav: mix(custom, '#ffffff', 0.25), win: mix(custom, '#f8fafc', 0.20),
        input: mix(custom, '#ffffff', 0.14), hover: mix('#000000', custom, 0.10), border: mix(custom, '#cbd5e1', 0.45),
        icon: '#111827', winBtn: '#111827', text: '#111827', closeIcon: '#111827',
        tabBase: mix('#ffffff', strip, 0.72), tabAmount: 0.24, tabHover: mix('#000000', strip, 0.10),
        tabBorder: 'rgba(0,0,0,0.16)', tabBtnHover: 'rgba(0,0,0,0.10)', txtOn: '#111827', txtOff: '#374151' };
    } else {
      const strip = mix(custom, '#0b0c0f', 0.34);
      p = { light: false, strip: strip, nav: mix(custom, '#141519', 0.26), win: mix(custom, '#121317', 0.20),
        input: mix(custom, '#202228', 0.22), hover: mix('#ffffff', custom, 0.14), border: mix(custom, '#2f3340', 0.45),
        icon: '#f8fafc', winBtn: '#e5e7eb', text: '#f3f4f6', closeIcon: '#ffffff',
        tabBase: mix('#0f1116', strip, 0.65), tabAmount: 0.45, tabHover: mix('#ffffff', strip, 0.12),
        tabBorder: 'rgba(255,255,255,0.16)', tabBtnHover: 'rgba(255,255,255,0.14)', txtOn: '#ffffff', txtOff: '#cbd5e1' };
    }
    p.accent = custom; p.focus = custom;
    p.stripBorder = p.border; p.navBorder = p.border; p.inputBorder = p.border; p.inputFocus = p.input;
    p.addBg = p.input; p.addBorder = p.border; p.addHover = p.hover; p.wbHover = p.hover;
    p.popBg = p.nav; p.popBorder = p.border; p.popText = p.text; p.popHover = p.hover;
    return p;
  }
  if (theme === 'light') {
    return { light: true, accent: '#ff2e55', focus: '#1a73e8', strip: '#e3e7ed', stripBorder: '#d1d5db', nav: '#ffffff', navBorder: '#e5e7eb',
      win: '#ffffff', input: '#f1f3f4', inputBorder: '#e0e3e7', inputFocus: '#ffffff', hover: '#f1f3f4', icon: '#202124', text: '#202124',
      addBg: 'transparent', addBorder: 'transparent', addHover: '#d1d5db', wbHover: '#d1d5db', winBtn: '#202124', closeIcon: '#202124',
      tabBase: '#ffffff', tabAmount: 0.16, tabHover: '#d3d8df', tabBorder: 'rgba(0,0,0,0.14)', tabBtnHover: 'rgba(0,0,0,0.09)',
      txtOn: '#111827', txtOff: '#4b5563',
      popBg: '#ffffff', popBorder: '#e5e7eb', popText: '#1f2937', popHover: '#f3f4f6' };
  }
  return { light: false, accent: '#ff2e55', focus: '#ff2e55', strip: '#0b0c0f', stripBorder: '#1e2026', nav: '#141519', navBorder: '#23252c',
    win: '#121317', input: '#202228', inputBorder: '#2f323b', inputFocus: '#262930', hover: '#22242b', icon: '#e8eaed', text: '#e8eaed',
    addBg: '#191b22', addBorder: '#282b34', addHover: '#262934', wbHover: '#22242a', winBtn: '#d1d5db', closeIcon: '#ff4d6d',
    tabBase: '#121317', tabAmount: 0.55, tabHover: '#191a1e', tabBorder: 'rgba(255,255,255,0.12)', tabBtnHover: 'rgba(255,255,255,0.14)',
    txtOn: '#ffffff', txtOff: '#9ca3af',
    popBg: '#15171d', popBorder: '#2e323e', popText: '#e5e7eb', popHover: '#232630' };
}

function fileUrl(p) {
  return encodeURI('file:///' + String(p).replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F');
}

function getStartPalette(c, p) {
  const theme = c.theme;
  const custom = validColor(c.custom_color, '#ff2e55');
  const o = { focus: theme === 'custom' ? custom : '#ff2e55', bg: '' };
  if (theme === 'custom' && c.bg_image) {
    const dim = (Number(c.bg_dim) || 0) / 100;
    o.bg = 'linear-gradient(rgba(0,0,0,' + dim + '),rgba(0,0,0,' + dim + ')), url("' + fileUrl(c.bg_image) + '") center center / cover no-repeat';
    Object.assign(o, { inputBg: 'rgba(24,26,32,0.85)', inputBorder: 'rgba(255,255,255,0.22)', inputColor: '#ffffff',
      dropBg: 'rgba(18,20,26,0.96)', dropBorder: 'rgba(255,255,255,0.16)', dropHover: 'rgba(255,255,255,0.12)', dropText: '#f3f4f6',
      tileBg: 'rgba(24,26,32,0.62)', tileBorder: 'rgba(255,255,255,0.14)', tileHover: 'rgba(40,43,54,0.85)', tileText: '#f3f4f6', h1: '#fff' });
  } else if (theme === 'custom') {
    let pageBg;
    if (isBright(custom)) {
      pageBg = mix(custom, '#f8fafc', 0.35);
      const ib = mix(custom, '#cbd5e1', 0.35);
      Object.assign(o, { inputBg: mix(custom, '#ffffff', 0.14), inputBorder: ib, inputColor: '#111827', dropBg: '#ffffff', dropBorder: ib,
        dropHover: mix(custom, '#f1f5f9', 0.18), dropText: '#111827', tileBg: mix(custom, '#ffffff', 0.14), tileBorder: ib,
        tileHover: mix(custom, '#ffffff', 0.26), tileText: '#111827' });
    } else {
      pageBg = mix(custom, '#0d0f14', 0.28);
      const ib = mix(custom, '#2f3340', 0.40);
      Object.assign(o, { inputBg: mix(custom, '#181a22', 0.22), inputBorder: ib, inputColor: '#f3f4f6', dropBg: mix(custom, '#15171e', 0.20),
        dropBorder: ib, dropHover: mix(custom, '#252936', 0.35), dropText: '#f3f4f6', tileBg: mix(custom, '#181a22', 0.22), tileBorder: ib,
        tileHover: mix(custom, '#252936', 0.35), tileText: '#f3f4f6' });
    }
    o.bg = 'radial-gradient(circle at 50% 25%, ' + mix(custom, pageBg, 0.32) + ', ' + pageBg + ' 72%)';
  } else if (theme === 'light') {
    Object.assign(o, { bg: '#f8f9fa', inputBg: '#ffffff', inputBorder: '#dfe1e5', inputColor: '#202124', dropBg: '#ffffff', dropBorder: '#e5e7eb',
      dropHover: '#f3f4f6', dropText: '#1f2937', tileBg: '#ffffff', tileBorder: '#e5e7eb', tileHover: '#f1f3f4', tileText: '#1f2937' });
  } else {
    Object.assign(o, { bg: '#101115', inputBg: '#1b1d24', inputBorder: '#2f3340', inputColor: '#e8eaed', dropBg: '#16181f', dropBorder: '#2a2e3a',
      dropHover: '#242834', dropText: '#e5e7eb', tileBg: '#1b1d24', tileBorder: '#2a2e3a', tileHover: '#242834', tileText: '#e5e7eb' });
  }
  return o;
}

function applyTheme() {
  pal = getPalette(cfg);
  const r = document.documentElement.style;
  const set = (k, v) => r.setProperty(k, v);
  set('--strip', pal.strip); set('--strip-border', pal.stripBorder); set('--nav', pal.nav); set('--nav-border', pal.navBorder);
  set('--win', pal.win); set('--input', pal.input); set('--input-border', pal.inputBorder); set('--input-focus-bg', pal.inputFocus);
  set('--focus', pal.focus); set('--hover', pal.hover); set('--icon', pal.icon); set('--text', pal.text); set('--accent', pal.accent);
  set('--add-bg', pal.addBg); set('--add-border', pal.addBorder); set('--add-hover', pal.addHover);
  set('--wb-hover', pal.wbHover); set('--win-btn', pal.winBtn); set('--close-icon', pal.closeIcon);
  set('--tab-hover', pal.tabHover); set('--tab-border', pal.tabBorder); set('--tab-btn-hover', pal.tabBtnHover);
  set('--txt-on', pal.txtOn); set('--txt-off', pal.txtOff);
  set('--pop-bg', pal.popBg); set('--pop-border', pal.popBorder); set('--pop-text', pal.popText); set('--pop-hover', pal.popHover);
  // Диалог истории подстраивается под светлую тему
  if (pal.light) {
    set('--panel', '#ffffff'); set('--panel-text', '#111827'); set('--panel-muted', '#6b7280'); set('--panel-border', '#e5e7eb');
    set('--panel-row', '#f3f4f6'); set('--panel-row-hover', '#eef0f3');
  } else {
    set('--panel', '#15161b'); set('--panel-text', '#f3f4f6'); set('--panel-muted', '#9ca3af'); set('--panel-border', '#2b2e38');
    set('--panel-row', '#1d1f26'); set('--panel-row-hover', '#252832');
  }
  // Диалоги настроек и выбора цвета всегда тёмные, но с акцентом браузера
  $('settings').style.setProperty('--accent', pal.accent);
  $('picker').style.setProperty('--accent', pal.accent);
  $('history').style.setProperty('--accent', pal.accent);
  document.body.style.background = pal.win;
  tabs.forEach(renderTab);
  sendSkin();
  applyStartStyle();
}

function applyStartStyle() {
  if (!pal) return;
  const sp = getStartPalette(cfg, pal);
  const st = $('start');
  st.style.background = sp.bg;
  st.style.setProperty('--s-input-bg', sp.inputBg); st.style.setProperty('--s-input-border', sp.inputBorder);
  st.style.setProperty('--s-input-color', sp.inputColor); st.style.setProperty('--s-focus', sp.focus);
  st.style.setProperty('--s-drop-bg', sp.dropBg); st.style.setProperty('--s-drop-border', sp.dropBorder);
  st.style.setProperty('--s-drop-hover', sp.dropHover); st.style.setProperty('--s-drop-text', sp.dropText);
  st.style.setProperty('--s-tile-bg', sp.tileBg); st.style.setProperty('--s-tile-border', sp.tileBorder);
  st.style.setProperty('--s-tile-hover', sp.tileHover); st.style.setProperty('--s-tile-text', sp.tileText);
  if (st.classList.contains('show')) startParticles();
}

// =====================================================================
//  Частицы (работают только пока видна стартовая страница)
// =====================================================================
let particleStop = null;
function stopParticles() { if (particleStop) { particleStop(); particleStop = null; } }
function startParticles() {
  stopParticles();
  const canvas = $('particles');
  if (!cfg.particles_enabled || cfg.particles_type === 'off') { canvas.style.display = 'none'; return; }
  canvas.style.display = 'block';
  const ctx = canvas.getContext('2d', { alpha: true });
  const types = cfg.particles_type === 'mixed' ? ['dots', 'stars', 'snow'] : [cfg.particles_type];
  const count = Math.max(10, Math.min(260, Number(cfg.particles_count) || 85));
  const speed = Math.max(1, Math.min(10, Number(cfg.particles_speed) || 4)) * 0.34;
  const size = Math.max(1, Math.min(6, Number(cfg.particles_size) || 2));
  const opacity = Math.max(10, Math.min(100, Number(cfg.particles_opacity) || 70)) / 100;
  const color = cfg.particles_auto ? autoParticleColor(cfg.theme, cfg.custom_color)
    : validColor(cfg.particles_color, '#dbeafe');
  const glow = !!cfg.particles_glow;
  let w = 0, h = 0, raf = 0, lastTime = 0, running = true;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function make() {
    const type = types[Math.floor(Math.random() * types.length)];
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.28 + Math.random() * 0.72);
    return { x: Math.random() * w, y: Math.random() * h, type: type, r: size * (0.45 + Math.random() * 0.55),
      vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, angle: angle, turn: (Math.random() - 0.5) * 0.012,
      phase: Math.random() * Math.PI * 2, tw: 0.5 + Math.random() * 1.1, drift: 0.15 + Math.random() * 0.35 };
  }
  function drawStar(p, alpha) {
    const r = Math.max(1.2, p.r * 1.45);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + p.phase * 0.12);
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, rr = i % 2 === 0 ? r : r * 0.28;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawSnow(p, alpha) {
    const r = Math.max(1.35, p.r * 1.55);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + p.phase * 0.035);
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.65, p.r * 0.30); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, x = Math.cos(a), y = Math.sin(a);
      ctx.moveTo(0, 0); ctx.lineTo(x * r, y * r);
      const bx = x * r * 0.58, by = y * r * 0.58, ba = a + Math.PI * 0.72, bb = a - Math.PI * 0.72;
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ba) * r * 0.28, by + Math.sin(ba) * r * 0.28);
      ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(bb) * r * 0.28, by + Math.sin(bb) * r * 0.28);
    }
    ctx.stroke(); ctx.restore();
  }
  resize();
  const particles = Array.from({ length: count }, make);
  function frame(now) {
    if (!running) return;
    const dt = lastTime ? Math.min(2.2, (now - lastTime) / 16.67) : 1;
    lastTime = now;
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.phase += 0.012 * p.tw * dt;
      p.angle += p.turn * dt + Math.sin(p.phase) * 0.0025 * dt;
      const tvx = Math.cos(p.angle) * speed * (0.28 + p.drift), tvy = Math.sin(p.angle) * speed * (0.28 + p.drift);
      p.vx += (tvx - p.vx) * 0.012 * dt; p.vy += (tvy - p.vy) * 0.012 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < -12) p.x = w + 10; if (p.x > w + 12) p.x = -10;
      if (p.y < -12) p.y = h + 10; if (p.y > h + 12) p.y = -10;
      const alpha = opacity * (0.72 + 0.28 * Math.sin(p.phase * 1.7));
      ctx.globalAlpha = alpha; ctx.fillStyle = color;
      ctx.shadowBlur = (glow && p.type !== 'snow') ? Math.min(5, p.r * 2) : 0; ctx.shadowColor = color;
      if (p.type === 'snow') drawSnow(p, alpha);
      else if (p.type === 'stars') drawStar(p, alpha);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.8, p.r * 0.72), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  window.addEventListener('resize', resize);
  const onVis = () => {
    if (document.hidden) { cancelAnimationFrame(raf); lastTime = 0; }
    else if (running) { lastTime = 0; raf = requestAnimationFrame(frame); }
  };
  document.addEventListener('visibilitychange', onVis);
  particleStop = () => {
    running = false; cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}

// =====================================================================
//  Утилиты адресов
// =====================================================================
function normalizeUrl(text) {
  text = (text || '').trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text)) return text;
  if (text.includes('.') && !text.includes(' ')) return 'https://' + text;
  return 'https://www.google.com/search?q=' + encodeURIComponent(text);
}
function hostOf(url) { try { return new URL(url).hostname; } catch (e) { return ''; } }
function guessTitle(url) {
  const host = hostOf(url).replace(/^www\./, '');
  if (!host) return 'Сайт';
  const parts = host.split('.');
  const n = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return n.charAt(0).toUpperCase() + n.slice(1);
}
const AVATAR_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899'];
function avatarColor(s) { return AVATAR_COLORS[(String(s).charCodeAt(0) || 0) % AVATAR_COLORS.length]; }

// =====================================================================
//  Вкладки
// =====================================================================
const tabsEl = $('tabs'), viewsEl = $('views'), addressEl = $('address'), startEl = $('start');
let tabs = [], active = null, saveTimer = null;

function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 800); }
function saveSession() {
  saveData('session', {
    tabs: tabs.map(t => ({ url: t.url, title: t.title, pinned: t.pinned })),
    active: Math.max(0, tabs.indexOf(active))
  });
}

function createTab(opts) {
  opts = opts || {};
  let url = opts.url || '';
  if (url && !/^(https?:|file:)/i.test(url)) url = '';   // опасные адреса (javascript:, data: и т.п.) во вкладках не открываем
  const el = document.createElement('div');
  el.className = 'tab';
  el.innerHTML = '<span class="tab-ico"></span><span class="tab-title"></span>' +
    '<button class="tab-audio"></button><button class="tab-close" title="Закрыть вкладку">' + svg('close', 11) + '</button>';
  const tab = {
    url: url, title: opts.title || (url ? guessTitle(url) : 'Новая вкладка'),
    pinned: !!opts.pinned, muted: false, audible: false, view: null, el: el,
    asleep: !!opts.lazy && !!url, fav: null, accent: null, pressX: null, mediaSeen: false
  };
  tabs.push(tab);

  el.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      dragState = { tab: tab, startX: e.clientX, grab: e.clientX - el.getBoundingClientRect().left, on: false };
      activateTab(tab);
    } else if (e.button === 1) { e.preventDefault(); closeTab(tab); }
  });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); showTabMenu(tab, e.clientX, e.clientY); });
  el.querySelector('.tab-close').addEventListener('mousedown', (e) => e.stopPropagation());
  el.querySelector('.tab-close').addEventListener('click', (e) => { e.stopPropagation(); closeTab(tab); });
  el.querySelector('.tab-audio').addEventListener('mousedown', (e) => e.stopPropagation());
  el.querySelector('.tab-audio').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(tab); });

  tabsEl.appendChild(el);
  if (tab.pinned) sortTabs();
  renderTab(tab);
  if (opts.activate !== false) activateTab(tab);
  if (url) loadFavicon(tab, url);
  scheduleSave();
  return tab;
}
document.addEventListener('mouseup', () => tabs.forEach(t => { t.pressX = null; }));

// Перетаскивание вкладки мышью: вкладка едет за курсором, соседи расступаются
let dragState = null;
function dragEnd() {
  if (!dragState) return;
  const t = dragState.tab; dragState = null;
  t.el.classList.remove('dragging'); t.el.style.transform = '';
  scheduleSave();
}
document.addEventListener('mousemove', (e) => {
  if (!dragState) return;
  if (!(e.buttons & 1)) { dragEnd(); return; }
  const d = dragState, tab = d.tab, el = tab.el;
  if (!d.on) { if (Math.abs(e.clientX - d.startX) < 6) return; d.on = true; el.classList.add('dragging'); }
  el.style.transform = 'none';
  let rect = el.getBoundingClientRect();
  const desired = e.clientX - d.grab;
  const center = desired + rect.width / 2;
  let i = tabs.indexOf(tab);
  while (i > 0 && tabs[i - 1].pinned === tab.pinned) {
    const nr = tabs[i - 1].el.getBoundingClientRect();
    if (center < nr.left + nr.width / 2) { tabs[i] = tabs[i - 1]; tabs[i - 1] = tab; tabsEl.insertBefore(el, tabs[i].el); i--; } else break;
  }
  while (i < tabs.length - 1 && tabs[i + 1].pinned === tab.pinned) {
    const nr = tabs[i + 1].el.getBoundingClientRect();
    if (center > nr.left + nr.width / 2) { tabs[i] = tabs[i + 1]; tabs[i + 1] = tab; tabsEl.insertBefore(tabs[i].el, el); i++; } else break;
  }
  rect = el.getBoundingClientRect();
  el.style.transform = 'translateX(' + (desired - rect.left) + 'px)';
});
document.addEventListener('mouseup', dragEnd);
window.addEventListener('blur', dragEnd);

function renderTab(tab) {
  const el = tab.el;
  el.querySelector('.tab-title').textContent = tab.title;
  el.title = tab.title;
  const isActive = tab === active;
  el.classList.toggle('active', isActive);
  el.classList.toggle('pinned', tab.pinned);
  el.classList.toggle('asleep', tab.asleep);
  el.classList.toggle('audible', tab.audible);
  el.classList.toggle('muted', tab.muted);
  // иконка слева
  const ico = el.querySelector('.tab-ico');
  if (tab.pinned && (tab.audible || tab.muted)) ico.innerHTML = svg(tab.muted ? 'volume_off' : 'volume', 16);
  else if (!tab.url) ico.innerHTML = svg('moon', 16);
  else if (tab.fav) ico.innerHTML = '<img src="' + tab.fav + '">';
  else ico.innerHTML = svg('globe', 14);
  // кнопка звука
  const ab = el.querySelector('.tab-audio');
  ab.innerHTML = svg(tab.muted ? 'volume_off' : 'volume', 13);
  ab.title = tab.muted ? 'Включить звук' : 'Отключить звук';
  // подсветка активной вкладки цветом сайта
  if (pal) el.style.background = isActive ? mix(tab.accent || pal.accent, pal.tabBase, pal.tabAmount) : '';
}

// Иконка сайта + цвет подсветки
const favCache = new Map();
async function loadFavicon(tab, url) {
  const host = hostOf(url);
  if (!host) return;
  let rec = favCache.get(host);
  if (!rec) {
    const data = await ipcRenderer.invoke('favicon', host);
    if (!data) return;
    rec = { data: data, color: await dominantColor(data) };
    favCache.set(host, rec);
  }
  if (!tabs.includes(tab) || hostOf(tab.url) !== host) return;
  tab.fav = rec.data; tab.accent = rec.color;
  renderTab(tab);
}

// =====================================================================
//  Фон и частицы на странице поиска Google
// =====================================================================
function isGoogleSearch(url) {
  try {
    const u = new URL(url);
    return /^(www\.)?google\.[a-z.]{2,6}$/i.test(u.hostname) && u.pathname.startsWith('/search');
  } catch (e) { return false; }
}

// Обои читаем в data: URL (страница по https не может грузить file://)
const bgCache = { path: '', url: '' };
function bgDataUrl(p) {
  if (!p) return '';
  if (bgCache.path === p) return bgCache.url;
  bgCache.path = p; bgCache.url = '';
  try {
    const fs = require('fs');
    if (fs.statSync(p).size > 6 * 1024 * 1024) return '';
    let ext = (String(p).split('.').pop() || 'jpeg').toLowerCase();
    if (ext === 'jpg') ext = 'jpeg';
    if (ext === 'svg') ext = 'svg+xml';
    bgCache.url = 'data:image/' + ext + ';base64,' + fs.readFileSync(p).toString('base64');
  } catch (e) {}
  return bgCache.url;
}

function skinBackground() {
  if (cfg.theme === 'custom' && cfg.bg_image) {
    const d = bgDataUrl(cfg.bg_image);
    const dim = (Number(cfg.bg_dim) || 0) / 100;
    if (d) return 'linear-gradient(rgba(0,0,0,' + dim + '),rgba(0,0,0,' + dim + ')), url("' + d + '") center center / cover no-repeat';
    return '#101115';
  }
  return getStartPalette(cfg, pal).bg;
}

function skinCss() {
  return 'html{background:' + skinBackground() + ' !important;background-attachment:fixed !important}' +
    'body,#main,#cnt,#rcnt,#center_col,#sfcnt,#appbar,#hdtb,#hdtbSum,#top_nav,#searchform,#gb,#topstuff,#extabar,' +
    '#bottomads,#botstuff,#foot,#fbar,.sfbgg,.sfbg,.minidiv,header,[role="main"],[role="banner"]' +
    '{background:transparent !important;background-color:transparent !important}' +
    '#searchform,#hdtb{backdrop-filter:blur(14px)}' +
    // посещённые ссылки Google в тёмной теме фиолетовые и плохо читаются на фоне — делаем как обычные
    '#search a:visited h3,#rso a:visited h3{color:#99c3ff !important}';
}

// Настройки скина (фон + частицы + чистка тёмных блоков) уходят в главный процесс — он ставит их
// в страницу ДО загрузки. Сам скрипт лежит в skin.js.
let skinCfg = null, skinCounter = 0;
function buildSkin() {
  const enabled = !!cfg.google_skin && !!pal && !pal.light;
  const o = { enabled: enabled, ver: ++skinCounter, css: '', particles: { on: false } };
  if (!enabled) return o;
  o.css = skinCss();
  o.particles = {
    on: !cfg.eco_mode && !!cfg.particles_enabled && cfg.particles_type !== 'off',
    type: cfg.particles_type,
    count: Math.max(10, Math.min(140, Number(cfg.particles_count) || 85)),
    speed: Math.max(1, Math.min(10, Number(cfg.particles_speed) || 4)),
    size: Math.max(1, Math.min(6, Number(cfg.particles_size) || 2)),
    opacity: Math.max(10, Math.min(100, Number(cfg.particles_opacity) || 70)) / 100,
    glow: !!cfg.particles_glow,
    color: cfg.particles_auto ? autoParticleColor(cfg.theme, cfg.custom_color) : validColor(cfg.particles_color, '#dbeafe')
  };
  return o;
}
function sendSkin() { skinCfg = buildSkin(); ipcRenderer.send('skin', skinCfg); }

// Запасной путь: если страница уже открыта (или скрипт не успел встать до загрузки) — применяем вживую
async function applyGoogleSkin(tab) {
  const v = tab.view;
  if (!v || !v.__ready || !skinCfg) return;
  const g = isGoogleSearch(tab.url);
  if (!g && !tab.skinned) return;
  try {
    const cur = await v.executeJavaScript('window.__bpSkinVer || 0');
    if (g && cur === skinCfg.ver) { tab.skinned = skinCfg.enabled; return; }
    tab.skinned = g && skinCfg.enabled;
    await v.executeJavaScript('(' + skinBoot.toString() + ')(' + JSON.stringify(skinCfg) + ')');
  } catch (e) {}
}

// Старт со стартовой страницы: держим её (она такого же цвета и с теми же частицами),
// пока страница Google не будет готова — без чёрной вспышки
function revealStart(tab) {
  if (!tab.revealOnReady) return;
  tab.revealOnReady = false;
  if (tab === active) showStart(false);
}

// <webview> создаём только когда вкладка реально нужна (экономия памяти)
function ensureView(tab) {
  if (tab.view || !tab.url) return;
  const v = document.createElement('webview');
  v.setAttribute('webpreferences', 'backgroundThrottling=no' + (cfg.eco_mode ? ', autoplayPolicy=user-gesture-required, webgl=no' : ''));
  try { v.setAttribute('preload', pathToFileURL(nodePath.join(__dirname, 'webview-preload.js')).href); } catch (e) {}
  v.src = tab.url;
  tab.view = v;
  tab.asleep = false;
  tab.err = null;
  tab.lastActive = Date.now();

  v.addEventListener('dom-ready', () => {
    v.__ready = true;
    if (cfg.eco_mode) { try { v.insertCSS(ECO_CSS); } catch (e) {} }
    try { v.setAudioMuted(tab.muted); } catch (e) {}
    applyZoom(tab);
    applyGoogleSkin(tab);
    setTimeout(() => revealStart(tab), 60);
  });
  v.addEventListener('did-fail-load', (e) => {
    revealStart(tab);
    if (!e.isMainFrame || e.errorCode === -3) return;   // -3 — загрузку отменил сам пользователь/сайт
    showErr(tab, { kind: 'load', code: e.errorCode, desc: e.errorDescription, url: e.validatedURL || tab.url });
  });
  v.addEventListener('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isInPlace && !/^chrome-error:/i.test(e.url || '')) { clearErr(tab); tab.translated = false; tab.trOffered = false; if (tab === findTab) closeFind(); }
  });
  v.addEventListener('render-process-gone', (e) => {
    const d = e.details || e;
    if (d.reason === 'clean-exit') return;
    showErr(tab, { kind: 'crash', reason: d.reason, url: tab.url });
  });
  v.addEventListener('ipc-message', (e) => {
    if (e.channel === 'bp-zoom') zoomStep(tab, Number(e.args && e.args[0]) > 0 ? 1 : -1);
    else onGuestMessage(tab, v, e);
  });
  v.addEventListener('found-in-page', (e) => {
    if (tab !== findTab || !e.result) return;
    findCnt.textContent = e.result.matches ? (e.result.activeMatchOrdinal + ' / ' + e.result.matches) : 'Нет';
  });
  v.addEventListener('page-title-updated', (e) => {
    if (tab.err) return;
    tab.title = e.title || tab.title; renderTab(tab); addHistory(tab.url, tab.title); scheduleSave();
  });
  const onNav = (e) => {
    if (/^chrome-error:/i.test(e.url || '')) return;   // служебная страница ошибки Chromium — не наш адрес
    setTimeout(updateNavButtons, 80);
    const oldHost = hostOf(tab.url);
    tab.url = e.url;
    if (tab === active) { addressEl.value = e.url; renderAddr(); }
    if (hostOf(e.url) !== oldHost) loadFavicon(tab, e.url);
    addHistory(e.url, tab.title);
    scheduleSave();
  };
  v.addEventListener('did-navigate', onNav);
  v.addEventListener('did-start-loading', () => { tab.loading = true; if (tab === active) loadStart(); });
  v.addEventListener('did-stop-loading', () => { tab.loading = false; if (tab === active) { loadStop(); updateNavButtons(); } });
  v.addEventListener('did-navigate-in-page', (e) => { if (e.isMainFrame) onNav(e); });
  v.addEventListener('did-navigate-in-page', (e) => { if (e.isMainFrame) applyGoogleSkin(tab); });
  v.addEventListener('media-started-playing', () => { tab.audible = true; tab.mediaSeen = true; renderTab(tab); });
  v.addEventListener('media-paused', () => { tab.audible = false; renderTab(tab); });
  viewsEl.appendChild(v);
  renderTab(tab);
}

// Полоска загрузки под панелью навигации
const loadbar = $('loadbar'); let loadTimer = null;
function loadStart() {
  clearTimeout(loadTimer);
  loadbar.style.transition = 'none'; loadbar.style.width = '0'; loadbar.style.opacity = '1';
  void loadbar.offsetWidth;
  loadbar.style.transition = 'width 8s cubic-bezier(.1,.7,.2,1)';
  loadbar.style.width = '85%';
}
function loadStop() {
  clearTimeout(loadTimer);
  loadbar.style.transition = 'width .25s ease, opacity .4s ease .15s';
  loadbar.style.width = '100%'; loadbar.style.opacity = '0';
  loadTimer = setTimeout(() => { loadbar.style.transition = 'none'; loadbar.style.width = '0'; }, 700);
}

function activateTab(tab) {
  if (active && active !== tab) active.lastActive = Date.now();
  active = tab;
  tab.lastActive = Date.now();
  ensureView(tab);
  tabs.forEach(t => {
    if (t.view) t.view.classList.toggle('active', t === tab);
    renderTab(t);
  });
  closeFind();
  showStart(!tab.url);
  renderErr();
  if (tab.loading) loadStart(); else loadStop();
  addressEl.value = tab.url || '';
  renderAddr();
  updateNavButtons();
  scheduleSave();
}

function showStart(show) {
  startEl.classList.toggle('show', show);
  if (show) { renderTiles(); startParticles(); } else { stopParticles(); }
}

function sleepTab(tab) {
  if (!tab.view || tab.audible || tab.mediaSeen) return;
  tab.view.remove();
  tab.view = null;
  tab.err = null;
  tab.asleep = true;
  renderTab(tab);
}

function closeTab(tab) {
  if (tab.pinned || tabs.length <= 1) return;
  const i = tabs.indexOf(tab);
  if (tab.url) { closedTabs.push({ url: tab.url, title: tab.title }); if (closedTabs.length > 20) closedTabs.shift(); }
  tabs.splice(i, 1);
  tab.el.remove();
  if (tab.view) tab.view.remove(); // страница уничтожается, память освобождается
  if (tab === active) activateTab(tabs[Math.min(i, tabs.length - 1)]);
  scheduleSave();
}
function reopenClosed() { const info = closedTabs.pop(); if (info) createTab(info); }
function togglePin(tab) { tab.pinned = !tab.pinned; sortTabs(); renderTab(tab); scheduleSave(); }
function sortTabs() {
  const order = tabs.map((t, i) => [t, i]);
  order.sort((a, b) => ((b[0].pinned ? 1 : 0) - (a[0].pinned ? 1 : 0)) || (a[1] - b[1]));
  tabs = order.map(x => x[0]);
  tabs.forEach(t => tabsEl.appendChild(t.el));
}
function reorderTab(tab, dir) {
  const i = tabs.indexOf(tab), j = i + dir;
  if (j < 0 || j >= tabs.length || tabs[j].pinned !== tab.pinned) return;
  tabs[i] = tabs[j]; tabs[j] = tab;
  tabs.forEach(t => tabsEl.appendChild(t.el));
  scheduleSave();
}
function toggleMute(tab) {
  tab.muted = !tab.muted;
  if (tab.view) { try { tab.view.setAudioMuted(tab.muted); } catch (e) {} }
  renderTab(tab);
}

// Контекстное меню вкладки и страницы
const ctxEl = $('ctx');
ipcRenderer.on('page-ctx', (e, p) => {
  const view = tabs.map(t => t.view).find(v => v && wcId(v) === p.id);
  if (!view) return;
  const rect = view.getBoundingClientRect();
  ctxEl.innerHTML = '';
  const add = (text, fn, disabled) => {
    const d = document.createElement('div'); d.textContent = text;
    if (disabled) d.className = 'dis';
    d.addEventListener('click', () => { ctxEl.classList.remove('show'); fn(); });
    ctxEl.appendChild(d);
  };
  const sep = () => { if (ctxEl.lastChild && ctxEl.lastChild.tagName !== 'HR') ctxEl.appendChild(document.createElement('hr')); };
  const act = (a, data) => ipcRenderer.send('ctx-action', p.id, a, data || {});
  const isImg = p.mediaType === 'image' && p.src;
  if (p.link) {
    add('Открыть в новой вкладке', () => createTab({ url: p.link }));
    add('Копировать адрес ссылки', () => act('copyText', { text: p.link }));
    add('Сохранить ссылку как…', () => act('saveLink', { url: p.link }));
    sep();
  }
  if (isImg) {
    add('Открыть изображение в новой вкладке', () => createTab({ url: p.src }));
    add('Копировать изображение', () => act('copyImage', { x: p.x, y: p.y }));
    add('Копировать адрес изображения', () => act('copyText', { text: p.src }));
    add('Сохранить изображение как…', () => act('saveImage', { url: p.src }));
    sep();
  }
  if (p.editable) {
    add('Вырезать', () => act('cut'), !p.flags.canCut);
    add('Копировать', () => act('copy'), !p.flags.canCopy);
    add('Вставить', () => act('paste'), !p.flags.canPaste);
    add('Выделить всё', () => act('selectAll'));
    sep();
  } else if (p.text) {
    add('Копировать', () => act('copy'));
    const short = p.text.length > 28 ? p.text.slice(0, 28) + '…' : p.text;
    add('Искать в Google: «' + short + '»', () => createTab({ url: normalizeUrl(p.text.slice(0, 300)) }));
    sep();
  }
  if (!p.link && !isImg && !p.text && !p.editable) {
    add('Назад', () => navGo('back'));
    add('Вперёд', () => navGo('forward'));
    add('Обновить', () => act('reload'));
    add('Найти на странице', () => openFind());
    add('Копировать адрес страницы', () => act('copyText', { text: p.pageUrl }));
    add('Печать…', () => act('print'));
    add('Сохранить как PDF…', () => act('pdf'));
  }
  { const tTab = tabs.find(t => t.view === view);
    if (tTab && !tTab.err) add(tTab.translated ? 'Показать оригинал' : 'Перевести на русский', () => translateTab(tTab, !tTab.translated)); }
  sep();
  add('Просмотреть код', () => act('inspect', { x: p.x, y: p.y }));
  if (ctxEl.lastChild && ctxEl.lastChild.tagName === 'HR') ctxEl.lastChild.remove();
  if (!ctxEl.childNodes.length) return;
  ctxEl.classList.add('show');
  const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
  ctxEl.style.left = Math.max(4, Math.min(rect.left + p.x, innerWidth - w - 6)) + 'px';
  ctxEl.style.top = Math.max(4, Math.min(rect.top + p.y, innerHeight - h - 6)) + 'px';
});
function showTabMenu(tab, x, y) {
  ctxEl.innerHTML = '';
  const add = (text, fn) => {
    const d = document.createElement('div'); d.textContent = text;
    d.addEventListener('click', () => { ctxEl.classList.remove('show'); fn(); });
    ctxEl.appendChild(d);
  };
  add(tab.pinned ? 'Открепить вкладку' : 'Закрепить вкладку', () => togglePin(tab));
  if (!tab.pinned) add('Закрыть вкладку', () => closeTab(tab));
  ctxEl.style.left = Math.min(x, innerWidth - 190) + 'px';
  ctxEl.style.top = Math.min(y, innerHeight - 90) + 'px';
  ctxEl.classList.add('show');
}
document.addEventListener('mousedown', (e) => { if (!ctxEl.contains(e.target)) ctxEl.classList.remove('show'); });
window.addEventListener('blur', () => ctxEl.classList.remove('show'));

// =====================================================================
//  Навигация
// =====================================================================
function navigateTo(text) {
  const url = normalizeUrl(text);
  if (!url || !active) return;
  active.url = url;
  active.title = guessTitle(url);
  active.fav = null; active.accent = null;
  if (active.view) active.view.loadURL(url); else ensureView(active);
  if (active.view) active.view.classList.add('active');
  if (startEl.classList.contains('show') && isGoogleSearch(url) && skinCfg && skinCfg.enabled) {
    const t = active; t.revealOnReady = true;
    setTimeout(() => revealStart(t), 2500);   // страховка
  } else showStart(false);
  addressEl.value = url;
  renderAddr();
  renderTab(active);
  loadFavicon(active, url);
  scheduleSave();
}
$('new-tab').addEventListener('click', () => createTab());
function wcId(v) { try { return v.getWebContentsId(); } catch (e) { return 0; } }
async function navGo(dir) {
  const v = active && active.view;
  if (!v || !v.__ready) return;
  const id = wcId(v);
  if (!id) return;
  await ipcRenderer.invoke('nav', id, dir);
  setTimeout(updateNavButtons, 150);
}
async function updateNavButtons() {
  const v = active && active.view;
  let b = false, f = false;
  if (v && v.__ready) {
    const id = wcId(v);
    if (id) { try { b = await ipcRenderer.invoke('nav', id, 'canBack'); f = await ipcRenderer.invoke('nav', id, 'canForward'); } catch (e) {} }
  }
  $('back').classList.toggle('dis', !b);
  $('forward').classList.toggle('dis', !f);
}
$('back').addEventListener('click', () => navGo('back'));
$('forward').addEventListener('click', () => navGo('forward'));
ipcRenderer.on('nav-cmd', (e, dir) => navGo(dir));
$('reload').addEventListener('click', () => { if (active && active.view) active.view.reload(); else if (active && !active.url) { renderTiles(); startParticles(); } });
$('home').addEventListener('click', () => {
  if (!active) return;
  if (active.view) { active.view.remove(); active.view = null; }
  active.err = null;
  active.url = ''; active.title = 'Новая вкладка'; active.asleep = false; active.fav = null; active.accent = null;
  activateTab(active);
  addressEl.value = '';
});
$('w-min').addEventListener('click', () => ipcRenderer.send('win', 'min'));
$('w-max').addEventListener('click', () => ipcRenderer.send('win', 'max'));
$('w-close').addEventListener('click', () => { saveSession(); ipcRenderer.send('win', 'close'); });

// Горячие клавиши
function keyCombo(e) {
  const k = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return '';
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl'); if (e.altKey) parts.push('Alt'); if (e.shiftKey) parts.push('Shift'); if (e.metaKey) parts.push('Meta');
  let name = k.length === 1 ? k.toUpperCase() : k;
  if (name === ' ') name = 'Space';
  parts.push(name);
  return parts.join('+');
}
function runCombo(combo) {
  if ($('settings-modal').classList.contains('show') || $('picker-modal').classList.contains('show')) return false;
  if (cfg.hotkey_reopen && combo === cfg.hotkey_reopen) { reopenClosed(); return true; }
  if (combo === 'Ctrl+T') createTab();
  else if (combo === 'Ctrl+W') { if (active) closeTab(active); }
  else if (combo === 'Ctrl+L') { addressEl.focus(); addressEl.select(); }
  else if (combo === 'Ctrl+F') openFind();
  else if (combo === 'F12') actOnActive('devtools');
  else if (combo === 'Ctrl+P') actOnActive('print');
  else if (combo === 'F5') $('reload').click();
  else if (combo === 'Alt+ArrowLeft') navGo('back');
  else if (combo === 'Alt+ArrowRight') navGo('forward');
  else return false;
  return true;
}
document.addEventListener('keydown', (e) => {
  if (runCombo(keyCombo(e))) e.preventDefault();
});
// Те же клавиши, когда фокус внутри открытой страницы (их присылает главный процесс)
ipcRenderer.on('hotkey', (e, k) => {
  const parts = [];
  if (k.ctrl) parts.push('Ctrl'); if (k.alt) parts.push('Alt'); if (k.shift) parts.push('Shift'); if (k.meta) parts.push('Meta');
  parts.push(k.key);
  runCombo(parts.join('+'));
});

ipcRenderer.on('open-tab', (e, url) => createTab({ url: url }));

// =====================================================================
//  Запросы разрешений сайтов (карточка слева сверху)
// =====================================================================
const permStack = $('perm-stack');
function permLabel(req) {
  const t = req.mediaTypes || [];
  switch (req.permission) {
    case 'geolocation': return 'узнать твоё местоположение';
    case 'media':
      if (t.includes('video') && t.includes('audio')) return 'использовать камеру и микрофон';
      if (t.includes('video')) return 'использовать камеру';
      if (t.includes('audio')) return 'использовать микрофон';
      return 'использовать камеру или микрофон';
    case 'notifications': return 'показывать уведомления';
    case 'clipboard-read': return 'читать буфер обмена';
    case 'display-capture': return 'записывать экран';
    case 'midi': case 'midiSysex': return 'использовать MIDI-устройства';
    default: return 'получить доступ: ' + req.permission;
  }
}
ipcRenderer.on('perm-ask', (e, req) => {
  const host = (hostOf(req.origin) || req.origin).replace(/^www\./, '');
  const card = document.createElement('div'); card.className = 'perm';
  const top = document.createElement('div'); top.className = 'perm-top';
  const ico = document.createElement('div'); ico.className = 'perm-ico'; ico.innerHTML = svg('globe', 16);
  const txt = document.createElement('div'); txt.className = 'perm-txt';
  const b = document.createElement('b'); b.textContent = host;
  const sub = document.createElement('span'); sub.textContent = 'хочет ' + permLabel(req);
  txt.appendChild(b); txt.appendChild(sub);
  const x = document.createElement('button'); x.className = 'perm-x'; x.title = 'Закрыть (запретить)'; x.innerHTML = svg('close', 12);
  top.appendChild(ico); top.appendChild(txt); top.appendChild(x);

  let done = false;
  const answer = (choice) => {
    if (done) return; done = true;
    ipcRenderer.send('perm-answer', req.id, choice);
    card.classList.add('out');
    setTimeout(() => card.remove(), 180);
  };
  const btns = document.createElement('div'); btns.className = 'perm-btns';
  const mk = (label, choice, main) => {
    const bt = document.createElement('button'); bt.textContent = label;
    if (main) bt.className = 'main';
    bt.addEventListener('click', () => answer(choice));
    btns.appendChild(bt);
  };
  mk('Разрешить', 'always', true);
  mk('Запретить', 'deny', false);
  x.addEventListener('click', () => answer('dismiss'));

  card.appendChild(top); card.appendChild(btns);
  permStack.appendChild(card);
});
$('perm-reset').addEventListener('click', () => {
  ipcRenderer.send('perm-reset');
  const bt = $('perm-reset'); bt.textContent = 'Сброшено';
  setTimeout(() => { bt.textContent = 'Сбросить'; }, 1500);
});

// =====================================================================
//  Подсказки поиска (адресная строка + стартовая страница)
// =====================================================================
function makeSuggest(input, list, onPick, withHistory) {
  let items = [], idx = -1, timer = null, token = 0;
  function render() {
    list.innerHTML = '';
    if (!items.length) { list.classList.remove('show'); input.classList.remove('has-suggest'); return; }
    items.forEach((it, i) => {
      const row = document.createElement('div');
      row.className = 'sug-item' + (i === idx ? ' active' : '');
      const ico = document.createElement('span'); ico.className = 'sug-ico'; ico.innerHTML = svg(it.hist ? 'history' : 'search', 13);
      const t = document.createElement('span'); t.className = 'sug-text'; t.textContent = it.label;
      row.appendChild(ico); row.appendChild(t);
      row.addEventListener('mousedown', (e) => { e.preventDefault(); hide(); onPick(it.value); });
      row.addEventListener('mouseenter', () => { idx = i; list.querySelectorAll('.sug-item').forEach((r, k) => r.classList.toggle('active', k === i)); });
      list.appendChild(row);
    });
    list.classList.add('show'); input.classList.add('has-suggest');
  }
  function hide() { items = []; idx = -1; token++; render(); }
  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(timer);
    if (!q) { hide(); return; }
    const local = [];
    if (withHistory) {
      const ql = q.toLowerCase(), seen = {};
      for (let i = histItems.length - 1; i >= 0 && local.length < 3; i--) {
        const h = histItems[i];
        if (seen[h.url]) continue;
        if ((h.title || '').toLowerCase().includes(ql) || h.url.toLowerCase().includes(ql)) {
          seen[h.url] = 1; local.push({ label: h.title || h.url, value: h.url, hist: true });
        }
      }
    }
    items = local; idx = -1; render();
    const my = ++token;
    timer = setTimeout(async () => {
      const web = await ipcRenderer.invoke('suggest', q);
      if (my !== token || input.value.trim() !== q) return;
      items = local.concat((web || []).map(s => ({ label: s, value: s, hist: false }))).slice(0, 7);
      idx = -1; render();
    }, 120);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); idx = (idx + 1) % items.length; render(); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; render(); }
    else if (e.key === 'Escape') { hide(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const v = idx >= 0 && items[idx] ? items[idx].value : input.value;
      hide(); input.blur(); onPick(v);
    }
  });
  input.addEventListener('blur', () => setTimeout(hide, 150));
  return { hide: hide };
}
makeSuggest(addressEl, $('url-sug'), navigateTo, true);
makeSuggest($('start-search'), $('start-sug'), (v) => { $('start-search').value = ''; navigateTo(v); }, false);
addressEl.addEventListener('focus', () => addressEl.select());

// Пока печатаешь адрес — заранее открываем соединение с сайтом, страница грузится быстрее
function preconnectUrl(u) { try { ipcRenderer.send('preconnect', new URL(u).origin); } catch (e) {} }
let pcTimer = null;
addressEl.addEventListener('input', () => {
  clearTimeout(pcTimer);
  pcTimer = setTimeout(() => { const t = addressEl.value.trim(); if (t && !t.includes(' ')) preconnectUrl(normalizeUrl(t)); }, 200);
});
addressEl.addEventListener('focus', () => preconnectUrl('https://www.google.com'));
$('start-search').addEventListener('focus', () => preconnectUrl('https://www.google.com'));

// =====================================================================
//  Стартовая страница: плитки
// =====================================================================
function renderTiles() {
  const box = $('tiles');
  box.innerHTML = '';
  cfg.shortcuts.forEach((s, i) => {
    const a = document.createElement('div');
    a.className = 'tile';
    const ico = document.createElement('div');
    ico.className = 'ico';
    ico.style.background = avatarColor(s.title);
    ico.textContent = (s.title[0] || '?').toUpperCase();
    const img = new Image();
    img.onload = () => { ico.textContent = ''; ico.style.background = '#ffffff'; ico.appendChild(img); };
    img.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(hostOf(s.url)) + '&sz=64';
    const name = document.createElement('div'); name.className = 'name'; name.textContent = s.title;
    const del = document.createElement('span'); del.className = 'del'; del.textContent = '✕'; del.title = 'Убрать';
    del.addEventListener('click', (e) => { e.stopPropagation(); cfg.shortcuts.splice(i, 1); saveData('cfg', cfg); renderTiles(); });
    a.appendChild(ico); a.appendChild(name); a.appendChild(del);
    a.addEventListener('click', () => navigateTo(s.url));
    a.addEventListener('mouseenter', () => preconnectUrl(s.url));
    box.appendChild(a);
  });
  if (cfg.shortcuts.length < MAX_SHORTCUTS) {
    const add = document.createElement('div');
    add.className = 'tile add';
    add.innerHTML = '<div class="plus">+</div><div class="name">Добавить</div>';
    add.addEventListener('click', () => { $('add-box').style.display = 'block'; $('add-input').value = ''; $('add-input').focus(); });
    box.appendChild(add);
  }
}
function submitTile() {
  const raw = $('add-input').value.trim();
  if (!raw) return;
  const url = normalizeUrl(raw);
  if (url && cfg.shortcuts.length < MAX_SHORTCUTS && !cfg.shortcuts.some(s => s.url === url)) {
    cfg.shortcuts.push({ title: guessTitle(url).slice(0, 24), url: url });
    saveData('cfg', cfg);
  }
  $('add-box').style.display = 'none';
  renderTiles();
}
$('add-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); submitTile(); }
  else if (e.key === 'Escape') $('add-box').style.display = 'none';
});
$('add-input').addEventListener('paste', () => setTimeout(() => {
  const v = $('add-input').value.trim();
  if (/^https?:\/\//i.test(v) || (v.indexOf('.') > 0 && v.indexOf(' ') < 0)) submitTile();
}, 0));

// =====================================================================
//  История
// =====================================================================
let histTimer = null;
function addHistory(url, title) {
  if (!url || /^(about:|data:|file:)/.test(url)) return;
  const last = histItems[histItems.length - 1];
  if (last && last.url === url) { if (title) last.title = title; }
  else histItems.push({ url: url, title: title || url, t: Date.now() });
  if (histItems.length > 500) histItems = histItems.slice(-500);
  clearTimeout(histTimer);
  histTimer = setTimeout(() => saveData('histItems', histItems), 1000);
}
function dateLabel(ts) {
  const d = new Date(ts), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
function renderHistory() {
  const q = $('hist-search').value.trim().toLowerCase();
  const list = $('hist-list');
  list.innerHTML = '';
  const rows = histItems.slice().reverse().filter(h => !q || (h.title || '').toLowerCase().includes(q) || h.url.toLowerCase().includes(q));
  $('hist-count').textContent = histItems.length ? histItems.length + ' записей' : '';
  if (!rows.length) {
    const e = document.createElement('div'); e.id = 'hist-empty'; e.textContent = q ? 'Ничего не найдено' : 'Здесь пока пусто';
    list.appendChild(e); return;
  }
  let lastLabel = '';
  rows.forEach(h => {
    const label = dateLabel(h.t);
    if (label !== lastLabel) {
      lastLabel = label;
      const hd = document.createElement('div'); hd.className = 'hist-head'; hd.textContent = label; list.appendChild(hd);
    }
    const row = document.createElement('div'); row.className = 'hist-row';
    const av = document.createElement('div'); av.className = 'hist-av';
    const host = hostOf(h.url).replace(/^www\./, '');
    av.style.background = avatarColor(host); av.textContent = (host[0] || '?').toUpperCase();
    const mid = document.createElement('div'); mid.className = 'hist-mid';
    const t = document.createElement('div'); t.className = 'hist-t'; t.textContent = h.title || h.url;
    const u = document.createElement('div'); u.className = 'hist-u'; u.textContent = host || h.url;
    mid.appendChild(t); mid.appendChild(u);
    const time = document.createElement('div'); time.className = 'hist-time';
    time.textContent = new Date(h.t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const del = document.createElement('button'); del.className = 'hist-del'; del.innerHTML = svg('close', 12); del.title = 'Убрать из истории';
    del.addEventListener('click', (e) => { e.stopPropagation(); histItems = histItems.filter(x => x !== h); saveData('histItems', histItems); renderHistory(); });
    row.appendChild(av); row.appendChild(mid); row.appendChild(time); row.appendChild(del);
    row.addEventListener('click', () => { closeHistory(); navigateTo(h.url); });
    list.appendChild(row);
  });
}
let clearArmed = false, clearTimer = null;
function openHistory() { $('hist-search').value = ''; renderHistory(); $('history-modal').classList.add('show'); setTimeout(() => $('hist-search').focus(), 30); }
function closeHistory() { $('history-modal').classList.remove('show'); disarmClear(); }
function disarmClear() { clearArmed = false; clearTimeout(clearTimer); $('hist-clear').textContent = 'Очистить историю'; }
$('history-btn').addEventListener('click', openHistory);
$('history-x').addEventListener('click', closeHistory);
$('hist-search').addEventListener('input', renderHistory);
$('hist-clear').addEventListener('click', () => {
  if (!clearArmed) { clearArmed = true; $('hist-clear').textContent = 'Нажми ещё раз — удалить всё'; clearTimer = setTimeout(disarmClear, 3000); return; }
  histItems = []; saveData('histItems', histItems); disarmClear(); renderHistory();
});
$('history-modal').addEventListener('mousedown', (e) => { if (e.target === $('history-modal')) closeHistory(); });

// =====================================================================
//  Выбор цвета
// =====================================================================
const svCv = $('sv'), hueCv = $('hue');
let pk = { h: 0.95, s: 0.82, v: 1, cb: null };
function pkHex() { return hsv2hex(pk.h, pk.s, pk.v); }
function drawPicker() {
  const c = svCv.getContext('2d'), W = svCv.width, H = svCv.height;
  c.fillStyle = hsv2hex(pk.h, 1, 1); c.fillRect(0, 0, W, H);
  let g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const x = pk.s * W, y = (1 - pk.v) * H;
  c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  c.beginPath(); c.arc(x, y, 8.5, 0, Math.PI * 2); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1; c.stroke();
  const hc = hueCv.getContext('2d'), HW = hueCv.width, HH = hueCv.height;
  const hg = hc.createLinearGradient(0, 0, HW, 0);
  for (let i = 0; i <= 6; i++) hg.addColorStop(i / 6, hsv2hex(i / 6 === 1 ? 0.9999 : i / 6, 1, 1));
  hc.fillStyle = hg; hc.fillRect(0, 0, HW, HH);
  const hx = pk.h * HW;
  hc.beginPath(); hc.arc(hx, HH / 2, 7, 0, Math.PI * 2); hc.strokeStyle = '#fff'; hc.lineWidth = 2; hc.stroke();
  $('pk-prev').style.background = pkHex();
  if (document.activeElement !== $('pk-hex')) $('pk-hex').value = pkHex();
}
function dragOn(cv, fn) {
  const handler = (e) => { const r = cv.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); drawPicker(); };
  cv.addEventListener('mousedown', (e) => {
    handler(e);
    const mv = (ev) => handler(ev), up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  });
}
dragOn(svCv, (x, y) => { pk.s = x; pk.v = 1 - y; });
dragOn(hueCv, (x) => { pk.h = Math.min(0.9999, x); });
$('pk-hex').addEventListener('input', () => {
  const c = hex2rgb($('pk-hex').value);
  if (c) { const h = rgb2hsv(c[0], c[1], c[2]); pk.h = h.h; pk.s = h.s; pk.v = h.v; drawPicker(); }
});
function openPicker(initialHex, title, cb) {
  const c = hex2rgb(initialHex) || [255, 46, 85], h = rgb2hsv(c[0], c[1], c[2]);
  pk.h = h.h; pk.s = h.s; pk.v = h.v; pk.cb = cb;
  $('pk-title').textContent = title || 'Выбор цвета';
  $('pk-hex').value = rgb2hex(c[0], c[1], c[2]);
  $('picker-modal').classList.add('show'); drawPicker();
}
$('pk-cancel').addEventListener('click', () => $('picker-modal').classList.remove('show'));
$('pk-ok').addEventListener('click', () => { $('picker-modal').classList.remove('show'); if (pk.cb) pk.cb(pkHex()); });

// =====================================================================
//  Настройки
// =====================================================================
let draft = null;
const BROWSER_PRESETS = ['#ff2e55', '#6366f1', '#10b981', '#f59e0b', '#0ea5e9', '#a855f7'];
const PARTICLE_PRESETS = ['#dbeafe', '#ff4d6d', '#fbbf24', '#34d399', '#a78bfa', '#ffffff'];

function renderColorControl(el, presets, getVal, setVal, title) {
  el.innerHTML = '';
  const cur = validColor(getVal(), presets[0]);
  presets.forEach(hex => {
    const b = document.createElement('button'); b.className = 'swatch' + (hex === cur ? ' on' : ''); b.style.background = hex;
    b.addEventListener('click', () => { setVal(hex); renderColorControl(el, presets, getVal, setVal, title); });
    el.appendChild(b);
  });
  const custom = document.createElement('button');
  const isCustom = !presets.includes(cur);
  custom.className = 'swatch custom' + (isCustom ? ' on' : ''); custom.title = 'Свой цвет';
  if (isCustom) custom.style.background = cur;
  custom.addEventListener('click', () => openPicker(cur, title, (hex) => { setVal(hex); renderColorControl(el, presets, getVal, setVal, title); }));
  el.appendChild(custom);
}
function fmtRange(key, val) {
  if (key === 'bg_dim' || key === 'keysound_vol') return val + '%';
  if (key === 'keysound_ms') return val + ' мс';
  if (key === 'sleep_minutes') return val + ' мин';
  return val;
}
function syncSettings() {
  document.querySelectorAll('#settings [data-theme]').forEach(b => b.classList.toggle('on', b.dataset.theme === draft.theme));
  const isCustom = draft.theme === 'custom';
  $('row-browser-color').style.display = isCustom ? 'flex' : 'none';
  $('note-theme').style.display = isCustom ? 'block' : 'none';
  $('card-bg').style.opacity = isCustom ? '1' : '0.45';
  $('card-bg').style.pointerEvents = isCustom ? 'auto' : 'none';
  const dpal = getPalette(draft);
  $('settings').style.setProperty('--accent', dpal.accent);
  renderColorControl($('ctl-browser-color'), BROWSER_PRESETS, () => draft.custom_color, (h) => { draft.custom_color = h; syncSettings(); }, 'Цвет браузера');
  // обои
  if (draft.bg_image) {
    $('bg-preview').style.backgroundImage = 'url("' + fileUrl(draft.bg_image) + '")';
    $('bg-name').textContent = String(draft.bg_image).split(/[\\/]/).pop();
  } else { $('bg-preview').style.backgroundImage = 'none'; $('bg-name').textContent = 'Фото не выбрано'; }
  // переключатели и ползунки
  document.querySelectorAll('#settings input[type=checkbox][data-key]').forEach(i => { i.checked = !!draft[i.dataset.key]; });
  document.querySelectorAll('#settings input[type=range][data-key]').forEach(i => {
    i.value = draft[i.dataset.key];
    const v = $('v-' + i.dataset.key); if (v) v.textContent = fmtRange(i.dataset.key, i.value);
  });
  renderSoundList();
  $('p-type').value = draft.particles_type;
  // цвет частиц
  $('p-auto').classList.toggle('on', !!draft.particles_auto);
  const shown = draft.particles_auto ? autoParticleColor(draft.theme, draft.custom_color) : draft.particles_color;
  renderColorControl($('ctl-particle-color'), PARTICLE_PRESETS, () => shown,
    (h) => { draft.particles_color = h; draft.particles_auto = false; syncSettings(); }, 'Цвет частиц');
  $('hk').value = draft.hotkey_reopen || '';
  $('ad-allow').value = draft.adblock_allow || '';
}
function openSettings() { draft = JSON.parse(JSON.stringify(cfg)); syncSettings(); $('settings-modal').classList.add('show'); refreshPwNote(); }
function closeSettings() { $('settings-modal').classList.remove('show'); }

document.querySelectorAll('#settings [data-theme]').forEach(b => b.addEventListener('click', () => { draft.theme = b.dataset.theme; syncSettings(); }));
document.querySelectorAll('#settings input[type=checkbox][data-key]').forEach(i => i.addEventListener('change', () => { draft[i.dataset.key] = i.checked; }));
document.querySelectorAll('#settings input[type=range][data-key]').forEach(i => i.addEventListener('input', () => {
  draft[i.dataset.key] = Number(i.value);
  const v = $('v-' + i.dataset.key); if (v) v.textContent = fmtRange(i.dataset.key, i.value);
}));
$('p-type').addEventListener('change', () => { draft.particles_type = $('p-type').value; });
$('ad-allow').addEventListener('input', () => { draft.adblock_allow = $('ad-allow').value; });
$('p-auto').addEventListener('click', () => { draft.particles_auto = !draft.particles_auto; syncSettings(); });
$('bg-pick').addEventListener('click', () => $('bg-file').click());
$('bg-file').addEventListener('change', () => {
  const f = $('bg-file').files[0];
  if (f) { try { draft.bg_image = webUtils.getPathForFile(f) || f.path || ''; } catch (e) { draft.bg_image = f.path || ''; } syncSettings(); }
  $('bg-file').value = '';
});
$('bg-clear').addEventListener('click', () => { draft.bg_image = ''; syncSettings(); });
$('hk').addEventListener('keydown', (e) => {
  e.preventDefault();
  if (e.key === 'Escape') return;
  const c = keyCombo(e);
  if (c) { draft.hotkey_reopen = c; $('hk').value = c; }
});
$('hk-clear').addEventListener('click', () => { draft.hotkey_reopen = ''; $('hk').value = ''; });
$('btn-clear-hist').addEventListener('click', () => { histItems = []; saveData('histItems', histItems); $('btn-clear-hist').textContent = 'История очищена'; setTimeout(() => { $('btn-clear-hist').textContent = 'Сбросить историю'; }, 1500); });
$('btn-save').addEventListener('click', () => {
  draft.shortcuts = cfg.shortcuts;
  draft.custom_sounds = cfg.custom_sounds;
  if (draft.keysound_id.indexOf('u') === 0 && !cfg.custom_sounds.some(x => x.id === draft.keysound_id)) draft.keysound_id = 'click';
  cfg = Object.assign({}, DEFAULT_CFG, draft);
  saveData('cfg', cfg);
  closeSettings();
  applyEco();
  applyTheme();
  tabs.forEach(t => applyGoogleSkin(t));
  preloadSound(cfg.keysound_id);
});
$('settings-x').addEventListener('click', closeSettings);
$('settings-btn').addEventListener('click', openSettings);
$('settings-modal').addEventListener('mousedown', (e) => { if (e.target === $('settings-modal')) closeSettings(); });

// =====================================================================
//  Эко-режим и сон вкладок
// =====================================================================
// Щит AD в панели навигации
function adShieldSvg(on) {
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="sh-fill" stroke-width="1.8" d="M12 2.5l7.5 2.8v5.7c0 4.7-3.1 8.6-7.5 10.2-4.4-1.6-7.5-5.5-7.5-10.2V5.3z"/>' +
    '<text x="12" y="14.3" text-anchor="middle">AD</text>' +
    (on ? '' : '<line class="sh-off" x1="4.5" y1="20.5" x2="19.5" y2="3.5" stroke-width="2"/>') + '</svg>';
}
function renderAdBtn() {
  const b = $('adbtn'), on = !!cfg.adblock;
  b.classList.toggle('off', !on);
  b.innerHTML = adShieldSvg(on);
  b.title = on ? 'Реклама заблокирована. Нажми, чтобы выключить. Правая кнопка — исключение для этого сайта' : 'Блокировщик выключен. Нажми, чтобы включить';
}
$('adbtn').addEventListener('click', () => {
  cfg.adblock = !cfg.adblock;
  saveData('cfg', cfg);
  applyEco();
  setTimeout(() => { if (active && active.view) { try { active.view.reload(); } catch (e) {} } }, 250);
});

$('adbtn').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!active || !/^https?:/i.test(active.url || '')) { showToast('Открой сайт, для которого нужно исключение', 2500); return; }
  const host = hostOf(active.url).replace(/^www\./i, '').toLowerCase();
  const list = parseAllow(cfg.adblock_allow);
  const i = list.indexOf(host);
  if (i >= 0) list.splice(i, 1); else list.push(host);
  cfg.adblock_allow = list.join('\n'); saveData('cfg', cfg);
  applyEco();
  showToast(i >= 0 ? 'На ' + host + ' реклама снова блокируется' : 'На ' + host + ' реклама разрешена', 2800);
  setTimeout(() => { if (active && active.view) { try { active.view.reload(); } catch (er) {} } }, 250);
});
function parseAllow(str) {
  return String(str || '').split(/[\s,;]+/)
    .map(x => x.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[\/?#].*$/, ''))
    .filter(x => /^[a-z0-9.-]+$/.test(x));
}

function applyEco() {
  ipcRenderer.send('eco', cfg.eco_mode && cfg.eco_no_images);
  ipcRenderer.send('adblock', !!cfg.adblock);
  ipcRenderer.send('adblock-allow', parseAllow(cfg.adblock_allow));
  renderAdBtn();
  if (cfg.eco_mode) tabs.forEach(t => { if (t.view) { try { t.view.insertCSS(ECO_CSS); } catch (e) {} } });
}
let minimized = false;
ipcRenderer.on('minimized', () => { minimized = true; if (cfg.freeze_on_minimize) tabs.forEach(t => { if (t !== active) sleepTab(t); }); });
ipcRenderer.on('restored', () => { minimized = false; if (active && !active.view && active.url) activateTab(active); });


// =====================================================================
//  Звуки нажатия клавиш
// =====================================================================
let actx = null;
const sndBuf = new Map();
const BUILTIN_SOUNDS = [
  { id: 'click', name: 'Клик', len: 0.12, make: () => (t) =>
      (Math.random() * 2 - 1) * Math.exp(-t * 170) * 0.8 + Math.sin(6.2832 * 1800 * t) * Math.exp(-t * 230) * 0.5 },
  { id: 'tap', name: 'Мягкий тап', len: 0.14, make: () => { let ph = 0; return (t, sr) => {
      ph += 6.2832 * (90 + 130 * Math.exp(-t * 20)) / sr; return Math.sin(ph) * Math.exp(-t * 34); }; } },
  { id: 'mech', name: 'Механика', len: 0.17, make: () => (t) => {
      const n = (Math.random() * 2 - 1), t2 = t - 0.022;
      let v = n * Math.exp(-t * 380) * 0.7 + Math.sin(6.2832 * 2400 * t) * Math.exp(-t * 300) * 0.35 + Math.sin(6.2832 * 140 * t) * Math.exp(-t * 55) * 0.6;
      if (t2 > 0) v += n * Math.exp(-t2 * 420) * 0.45 + Math.sin(6.2832 * 2000 * t2) * Math.exp(-t2 * 300) * 0.25;
      return v; } },
  { id: 'pop', name: 'Поп', len: 0.15, make: () => { let ph = 0; return (t, sr) => {
      ph += 6.2832 * (350 + 750 * (1 - Math.exp(-t * 60))) / sr; return Math.sin(ph) * Math.exp(-t * 28); }; } },
  { id: 'wood', name: 'Дерево', len: 0.2, make: () => (t) =>
      Math.sin(6.2832 * 880 * t) * Math.exp(-t * 45) * 0.6 + Math.sin(6.2832 * 2430 * t) * Math.exp(-t * 70) * 0.3 +
      (Math.random() * 2 - 1) * Math.exp(-t * 300) * 0.3 }
];
function getCtx() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      BUILTIN_SOUNDS.forEach(d => {
        const sr = actx.sampleRate, n = Math.floor(sr * d.len), buf = actx.createBuffer(1, n, sr), data = buf.getChannelData(0);
        const f = d.make(); let mx = 0;
        for (let i = 0; i < n; i++) { const v = f(i / sr, sr); data[i] = v; if (Math.abs(v) > mx) mx = Math.abs(v); }
        const k = mx > 0 ? 0.9 / mx : 1;
        for (let i = 0; i < n; i++) data[i] *= k;
        sndBuf.set(d.id, buf);
      });
    } catch (e) { actx = null; }
  }
  if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
function preloadSound(id) {
  const ctx = getCtx();
  if (!ctx || sndBuf.has(id)) return;
  const item = cfg.custom_sounds.find(x => x.id === id);
  if (!item) return;
  try {
    const b = nodeFs.readFileSync(item.file);
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    ctx.decodeAudioData(ab).then(buf => sndBuf.set(id, buf)).catch(() => {});
  } catch (e) {}
}
function playSound(conf, key) {
  const ctx = getCtx();
  if (!ctx) return;
  const buf = sndBuf.get(conf.keysound_id);
  if (!buf) { preloadSound(conf.keysound_id); return; }
  const dur = Math.max(0.02, (Number(conf.keysound_ms) || 160) / 1000);
  const vol = Math.max(0.05, Math.min(1, (Number(conf.keysound_vol) || 60) / 100));
  const pitch = (key === ' ' || key === 'Enter') ? 0.82 : key === 'Backspace' ? 0.9 : 1;
  const src = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime;
  src.buffer = buf;
  src.playbackRate.value = pitch * (0.96 + Math.random() * 0.08);
  const fade = Math.min(0.03, dur * 0.4);
  g.gain.setValueAtTime(vol, now);
  g.gain.setValueAtTime(vol, now + dur - fade);
  g.gain.linearRampToValueAtTime(0, now + dur);
  src.connect(g); g.connect(ctx.destination);
  src.start(now); src.stop(now + dur + 0.02);
}
const MOD_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'AltGraph', 'Dead', 'Unidentified', 'Process'];
function keyTick(key, mod) {
  if (!cfg.keysound_on || mod || MOD_KEYS.includes(key)) return;
  playSound(cfg, key);
}
document.addEventListener('keydown', (e) => { if (!e.repeat) keyTick(e.key, e.ctrlKey || e.altKey || e.metaKey); }, true);
ipcRenderer.on('keysound', (e, k) => keyTick(k.key, k.mod));

function renderSoundList() {
  const box = $('snd-list');
  if (!box) return;
  box.innerHTML = '';
  const row = (id, name, tag, removable) => {
    const el = document.createElement('div'); el.className = 'snd' + (draft.keysound_id === id ? ' on' : '');
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = name;
    const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = tag;
    el.appendChild(nm); el.appendChild(tg);
    if (removable) {
      const rm = document.createElement('button'); rm.className = 'rm'; rm.textContent = '✕'; rm.title = 'Удалить звук';
      rm.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const item = cfg.custom_sounds.find(x => x.id === id);
        cfg.custom_sounds = cfg.custom_sounds.filter(x => x.id !== id);
        if (item) { try { nodeFs.unlinkSync(item.file); } catch (e) {} }
        sndBuf.delete(id);
        if (draft.keysound_id === id) draft.keysound_id = 'click';
        if (cfg.keysound_id === id) cfg.keysound_id = 'click';
        saveData('cfg', cfg); renderSoundList();
      });
      el.appendChild(rm);
    }
    el.addEventListener('click', () => {
      draft.keysound_id = id; renderSoundList();
      const c = Object.assign({}, draft); c.keysound_id = id;
      if (sndBuf.has(id) || BUILTIN_SOUNDS.some(b => b.id === id)) playSound(c, 'a');
      else { preloadSound(id); setTimeout(() => playSound(c, 'a'), 250); }
    });
    box.appendChild(el);
  };
  BUILTIN_SOUNDS.forEach(d => row(d.id, d.name, 'встроенный', false));
  cfg.custom_sounds.forEach(s => row(s.id, s.name, 'свой', true));
}
$('snd-add').addEventListener('click', () => $('snd-file').click());
$('snd-file').addEventListener('change', async () => {
  const files = Array.from($('snd-file').files); $('snd-file').value = '';
  if (!files.length) return;
  const dir = await ipcRenderer.invoke('sounds-dir');
  let last = '';
  files.forEach((f, i) => {
    if (cfg.custom_sounds.length >= 12 || f.size > 5 * 1024 * 1024) return;
    try {
      const src = webUtils.getPathForFile(f) || f.path;
      const id = 'u' + Date.now() + i;
      const dest = nodePath.join(dir, id + nodePath.extname(src));
      nodeFs.copyFileSync(src, dest);
      cfg.custom_sounds.push({ id: id, name: f.name.replace(/\.[^.]+$/, '').slice(0, 28), file: dest });
      last = id;
    } catch (e) {}
  });
  saveData('cfg', cfg);
  if (last) { draft.keysound_id = last; preloadSound(last); }
  renderSoundList();
  if (last) setTimeout(() => playSound(Object.assign({}, draft), 'a'), 300);
});

// =====================================================================
//  Подсказка внизу окна (масштаб, «файл загружен»)
// =====================================================================
const toastEl = $('toast'); let toastT = null, toastCb = null;
function hideToast() { toastEl.style.display = 'none'; toastCb = null; }
function showToast(text, ms, cb) {
  toastEl.textContent = text; toastCb = cb || null;
  toastEl.style.cursor = cb ? 'pointer' : 'default';
  toastEl.style.display = 'block';
  clearTimeout(toastT); toastT = setTimeout(hideToast, ms || 2000);
}
toastEl.addEventListener('click', () => { const cb = toastCb; hideToast(); if (cb) cb(); });

// =====================================================================
//  Масштаб: Ctrl + колесо мыши (вверх — крупнее, вниз — мельче). Запоминается для каждого сайта.
//  Колесо ловит маленький скрипт webview-preload.js внутри страницы и присылает сюда направление.
// =====================================================================
const ZOOM_MIN = -5, ZOOM_MAX = 7;
let zoomByHost = loadData('zoomByHost', {});
if (!zoomByHost || typeof zoomByHost !== 'object' || Array.isArray(zoomByHost)) zoomByHost = {};
const zoomPct = (l) => Math.round(Math.pow(1.2, l) * 100);
const zoomKey = (tab) => hostOf(tab.url) || 'local';
function applyZoom(tab) {
  const v = tab.view;
  if (!v || !v.__ready) return;
  try { v.setZoomLevel(zoomByHost[zoomKey(tab)] || 0); } catch (e) {}
}
function zoomStep(tab, dir) {
  if (tab !== active) return;
  const key = zoomKey(tab);
  let l = (zoomByHost[key] || 0) + dir * 0.5;
  l = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(l * 2) / 2));
  if (Math.abs(l) < 0.01) delete zoomByHost[key]; else zoomByHost[key] = l;
  saveData('zoomByHost', zoomByHost);
  applyZoom(tab);
  showToast('Масштаб: ' + zoomPct(l) + '%   ·   нажми, чтобы сбросить', 1600, () => {
    delete zoomByHost[key]; saveData('zoomByHost', zoomByHost);
    tabs.forEach(t => { if (zoomKey(t) === key) applyZoom(t); });
  });
}

// =====================================================================
//  Страница ошибки и «вкладка упала» (рисуется поверх страницы)
// =====================================================================
const errEl = $('errpage');
function errInfo(e) {
  if (e.kind === 'crash') return { t: 'Вкладка упала', d: 'Страница завершилась из-за ошибки или нехватки памяти. Её можно загрузить заново.', btn: 'Перезагрузить' };
  const c = e.code;
  const certMsg = {
    '-200': 'Имя в сертификате не совпадает с адресом сайта.',
    '-201': 'Срок действия сертификата истёк. Проверь, что на компьютере верные дата и время.',
    '-202': 'Сертификат выдан неизвестным или недоверенным центром.',
    '-207': 'Сертификат сайта недействителен.'
  };
  if (c <= -200 && c >= -220) return { t: 'Небезопасное соединение', d: (certMsg[String(c)] || 'С сертификатом сайта что-то не так.') + ' Страница не открыта, чтобы защитить твои данные.', btn: 'Повторить' };
  if (c === -107) return { t: 'Небезопасное соединение', d: 'Не удалось установить защищённое соединение с сайтом.', btn: 'Повторить' };
  if (c === -105) return { t: 'Не удалось найти сайт', d: 'Проверь, правильно ли написан адрес. Если адрес верный, возможно, нет интернета или такого сайта не существует.', btn: 'Повторить' };
  if (c === -106) return { t: 'Нет подключения к интернету', d: 'Проверь Wi-Fi или кабель и попробуй ещё раз.', btn: 'Повторить' };
  if (c === -102) return { t: 'Сайт отказал в соединении', d: 'Сервер не принимает подключения. Возможно, сайт временно не работает.', btn: 'Повторить' };
  if (c === -7 || c === -118) return { t: 'Сайт слишком долго отвечает', d: 'Сервер не ответил вовремя. Попробуй обновить страницу чуть позже.', btn: 'Повторить' };
  if (c === -100 || c === -101 || c === -104 || c === -324 || c === -21) return { t: 'Соединение прервано', d: 'Связь с сайтом оборвалась. Попробуй ещё раз.', btn: 'Повторить' };
  if (c === -109 || c === -121) return { t: 'Сайт недоступен', d: 'Не удаётся добраться до сервера. Проверь интернет или попробуй позже.', btn: 'Повторить' };
  if (c === -20) return { t: 'Запрос заблокирован', d: 'Этот адрес заблокировал блокировщик рекламы. Выключи щит AD и повтори, если это нужный сайт.', btn: 'Повторить' };
  return { t: 'Не удалось открыть страницу', d: 'Что-то пошло не так при загрузке сайта.', btn: 'Повторить' };
}
function showErr(tab, e) { tab.err = e; if (tab === active) { renderErr(); renderAddr(); } }
function clearErr(tab) { if (tab.err) { tab.err = null; if (tab === active) { renderErr(); renderAddr(); } } }
function retryErr(tab) {
  const e = tab.err;
  if (!e) return;
  tab.err = null; renderErr(); renderAddr();
  if (e.kind === 'crash' || !tab.view) {
    if (tab.view) { tab.view.remove(); tab.view = null; }
    ensureView(tab);
    if (tab.view && tab === active) tab.view.classList.add('active');
  } else {
    try { Promise.resolve(tab.view.loadURL(e.url || tab.url)).catch(() => {}); } catch (x) {}
  }
}
function renderErr() {
  const tab = active, e = tab && tab.err;
  errEl.innerHTML = '';
  if (!e || !tab.url) { errEl.style.display = 'none'; return; }
  const info = errInfo(e);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const card = mk('div', 'err-card');
  const ico = mk('div', 'err-ico'); ico.innerHTML = svg('alert', 44);
  card.appendChild(ico);
  card.appendChild(mk('h2', '', info.t));
  card.appendChild(mk('p', '', info.d));
  card.appendChild(mk('div', 'err-url', (hostOf(e.url) || e.url || '').replace(/^www\./, '')));
  if (e.kind === 'load' && e.desc) card.appendChild(mk('div', 'err-code', e.desc));
  if (e.kind === 'crash' && e.reason) card.appendChild(mk('div', 'err-code', 'Причина: ' + e.reason));
  const btns = mk('div', 'err-btns');
  const b1 = mk('button', 'main', info.btn); b1.addEventListener('click', () => retryErr(tab));
  const b2 = mk('button', '', 'На главную'); b2.addEventListener('click', () => $('home').click());
  btns.appendChild(b1); btns.appendChild(b2); card.appendChild(btns);
  errEl.appendChild(card);
  errEl.style.display = 'flex';
}

// =====================================================================
//  Менеджер загрузок
// =====================================================================
let downloads = loadData('downloads', []);
if (!Array.isArray(downloads)) downloads = [];
downloads = downloads.filter(d => d && d.id && d.name);
downloads.forEach(d => { if (d.state === 'progressing') d.state = 'interrupted'; });
const dlPanel = $('dl-panel'), dlList = $('dl-list'), dlBtn = $('dl-btn');
const dlRows = new Map(), dlSpeed = new Map();
function saveDownloads() { saveData('downloads', downloads.slice(0, 50)); }
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + ' Б';
  const u = ['КБ', 'МБ', 'ГБ', 'ТБ']; let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace('.', ',') + ' ' + u[i];
}
function dlGone(d) { return d.state === 'completed' && d.path && !nodeFs.existsSync(d.path); }
function dlStatus(d) {
  if (d.state === 'completed') return fmtBytes(d.total || d.received) + (dlGone(d) ? '  ·  файл удалён или перемещён' : '  ·  готово');
  if (d.state === 'cancelled') return 'Отменено';
  if (d.state === 'interrupted') return 'Не загружено (прервано)';
  const base = d.total > 0 ? fmtBytes(d.received) + ' из ' + fmtBytes(d.total) : fmtBytes(d.received);
  if (d.paused) return 'Пауза  ·  ' + base;
  return base + (d.speed > 0 ? '  ·  ' + fmtBytes(d.speed) + '/с' : '');
}
function dlAct(d, a) { ipcRenderer.send('dl-action', d.id, a, d.path); }
function buildDlRow(d) {
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const row = mk('div', 'dl-row');
  const top = mk('div', 'dl-top');
  const name = mk('div', 'dl-name', d.name); name.title = d.name;
  top.appendChild(name);
  if (d.state !== 'progressing') {
    const x = mk('button', 'dl-x'); x.innerHTML = svg('close', 11); x.title = 'Убрать из списка';
    x.addEventListener('click', () => { downloads = downloads.filter(z => z !== d); saveDownloads(); renderDownloads(); });
    top.appendChild(x);
  }
  const sub = mk('div', 'dl-sub', dlStatus(d));
  row.appendChild(top); row.appendChild(sub);
  let barI = null;
  if (d.state === 'progressing') {
    const bar = mk('div', 'dl-bar'); barI = document.createElement('i'); bar.appendChild(barI);
    barI.style.width = (d.total > 0 ? Math.min(100, d.received / d.total * 100) : 0) + '%';
    bar.classList.toggle('ind', !(d.total > 0));
    row.appendChild(bar);
  }
  const btns = mk('div', 'dl-btns');
  const addBtn = (label, fn) => { const b = mk('button', '', label); b.addEventListener('click', fn); btns.appendChild(b); };
  if (d.state === 'progressing') {
    addBtn(d.paused ? 'Продолжить' : 'Пауза', () => dlAct(d, d.paused ? 'resume' : 'pause'));
    addBtn('Отмена', () => dlAct(d, 'cancel'));
  } else if (d.state === 'completed' && !dlGone(d)) {
    addBtn('Открыть', () => dlAct(d, 'open'));
    addBtn('В папке', () => dlAct(d, 'show'));
  }
  if (btns.childNodes.length) row.appendChild(btns);
  row._r = { sub: sub, barI: barI };
  return row;
}
function updateDlBtn() {
  const act = downloads.filter(d => d.state === 'progressing');
  dlBtn.classList.toggle('busy', act.length > 0);
  let rec = 0, tot = 0;
  act.forEach(d => { if (d.total > 0) { rec += d.received; tot += d.total; } });
  const i = dlBtn.querySelector('.dl-prog i');
  if (i) i.style.width = (tot > 0 ? Math.min(100, rec / tot * 100) : 40) + '%';
  dlBtn.title = act.length ? 'Загрузки (идёт: ' + act.length + ')' : 'Загрузки';
}
function renderDownloads() {
  dlList.innerHTML = ''; dlRows.clear();
  if (!downloads.length) { const e = document.createElement('div'); e.className = 'dl-empty'; e.textContent = 'Пока ничего не загружено'; dlList.appendChild(e); }
  downloads.forEach(d => { const row = buildDlRow(d); dlRows.set(d.id, row); dlList.appendChild(row); });
  updateDlBtn();
}
function updateDlRow(d) {
  const row = dlRows.get(d.id);
  if (!row) { renderDownloads(); return; }
  row._r.sub.textContent = dlStatus(d);
  if (row._r.barI) {
    row._r.barI.style.width = (d.total > 0 ? Math.min(100, d.received / d.total * 100) : 0) + '%';
    row._r.barI.parentNode.classList.toggle('ind', !(d.total > 0));
  }
  updateDlBtn();
}
const dlOpen = () => dlPanel.style.display === 'flex';
function openDlPanel() { renderDownloads(); dlPanel.style.display = 'flex'; }
function closeDlPanel() { dlPanel.style.display = 'none'; }
dlBtn.addEventListener('click', () => { if (dlOpen()) closeDlPanel(); else openDlPanel(); });
document.addEventListener('mousedown', (e) => { if (dlOpen() && !dlPanel.contains(e.target) && !dlBtn.contains(e.target)) closeDlPanel(); });
window.addEventListener('blur', closeDlPanel);
$('dl-folder').addEventListener('click', () => ipcRenderer.send('dl-action', '', 'folder', ''));
$('dl-clear').addEventListener('click', () => { downloads = downloads.filter(d => d.state === 'progressing'); saveDownloads(); renderDownloads(); });

ipcRenderer.on('dl-start', (e, d) => {
  downloads.unshift(Object.assign({ received: 0, state: 'progressing', paused: false, speed: 0 }, d));
  if (downloads.length > 50) downloads.length = 50;
  openDlPanel();
});
ipcRenderer.on('dl-update', (e, u) => {
  const d = downloads.find(x => x.id === u.id);
  if (!d) return;
  const wasPaused = d.paused;
  d.received = u.received; if (u.total > 0) d.total = u.total; d.paused = u.paused;
  const now = Date.now(), s = dlSpeed.get(d.id);
  if (!s) dlSpeed.set(d.id, { t: now, b: d.received });
  else if (now - s.t >= 700) { d.speed = (d.received - s.b) / ((now - s.t) / 1000); dlSpeed.set(d.id, { t: now, b: d.received }); }
  if (wasPaused !== d.paused) renderDownloads(); else updateDlRow(d);
});
ipcRenderer.on('dl-done', (e, u) => {
  const d = downloads.find(x => x.id === u.id);
  dlSpeed.delete(u.id);
  if (!d) return;
  d.state = u.state; d.received = u.received; if (u.total > 0) d.total = u.total; if (u.path) d.path = u.path; d.paused = false; d.speed = 0;
  saveDownloads();
  renderDownloads();
  if (d.state === 'completed' && !dlOpen()) showToast('Загружено: ' + d.name, 3000, openDlPanel);
});

// =====================================================================
//  Полный экран: F11 и видео «на весь экран» (панели прячутся; у F11 их можно вызвать, подведя мышь к верхнему краю)
// =====================================================================
let peekTimer = null;
const setPeek = (on) => document.body.classList.toggle('peek', on);
ipcRenderer.on('fs-state', (e, s) => {
  const on = !!(s.f11 || s.html);
  document.body.classList.toggle('fs', on);
  document.body.classList.toggle('fs-html', !!s.html);
  if (!on) setPeek(false);
});
$('fs-edge').addEventListener('mouseenter', () => setPeek(true));
function maybeUnpeek() {
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => {
    if (document.activeElement === addressEl || $('tabstrip').matches(':hover') || $('toolbar').matches(':hover')) return;
    setPeek(false);
  }, 400);
}
$('tabstrip').addEventListener('mouseleave', maybeUnpeek);
$('toolbar').addEventListener('mouseleave', maybeUnpeek);
addressEl.addEventListener('blur', maybeUnpeek);

// =====================================================================
//  Замок и домен в адресной строке
// =====================================================================
function renderAddr() {
  const url = (active && active.url) || '';
  const wrap = $('url-wrap'), lock = $('url-lock'), view = $('url-view');
  let kind = 'none', u = null;
  if (url) {
    try {
      u = new URL(url);
      kind = u.protocol === 'https:' ? 'secure' : u.protocol === 'http:' ? 'insecure' : 'file';
    } catch (e) { u = null; }
  }
  const e = active && active.err;
  const certErr = !!(e && e.kind === 'load' && e.code <= -200 && e.code >= -220);
  if (certErr) kind = 'danger';
  wrap.classList.toggle('has-lock', kind !== 'none');
  lock.className = 'k-' + kind;
  lock.innerHTML = kind === 'none' ? '' : svg(kind === 'secure' || kind === 'file' ? 'lock' : 'warn', 14);
  lock.title = kind === 'secure' ? 'Соединение защищено (https)'
    : kind === 'insecure' ? 'Соединение не защищено: данные передаются открыто'
    : kind === 'danger' ? 'Сертификат сайта недействителен'
    : kind === 'file' ? 'Локальный файл' : '';
  view.innerHTML = '';
  if (!url || document.activeElement === addressEl) { wrap.classList.remove('show-view'); return; }
  const inner = document.createElement('div'); inner.className = 'u-in';
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; inner.appendChild(s); };
  if (kind === 'danger') { const w = document.createElement('span'); w.className = 'u-warn danger'; w.textContent = 'Небезопасно'; inner.appendChild(w); }
  else if (kind === 'insecure') { const w = document.createElement('span'); w.className = 'u-warn'; w.textContent = 'Не защищено'; inner.appendChild(w); }
  if (u && (u.protocol === 'https:' || u.protocol === 'http:')) {
    if (u.protocol === 'http:') span('u-rest', 'http://');
    span('u-host', u.host);
    const rest = (u.pathname === '/' ? '' : u.pathname) + u.search + u.hash;
    if (rest) span('u-rest', rest);
  } else {
    let t = url; try { t = decodeURI(url); } catch (x) {}
    span('u-rest', t);
  }
  view.appendChild(inner);
  wrap.classList.add('show-view');
}
addressEl.addEventListener('focus', () => $('url-wrap').classList.remove('show-view'));
addressEl.addEventListener('blur', () => renderAddr());
$('url-lock').addEventListener('mousedown', (e) => { e.preventDefault(); addressEl.focus(); });

// =====================================================================
//  Поиск по странице (Ctrl+F)
// =====================================================================
const findBar = $('findbar'), findInp = $('find-input'), findCnt = $('find-count');
let findTab = null;
function openFind() {
  if (!active || !active.view || !active.url) return;
  closeDlPanel();
  findTab = active;
  findBar.classList.add('show');
  findInp.focus(); findInp.select();
  if (findInp.value) doFind(true, true);
}
function closeFind() {
  if (findTab && findTab.view) { try { findTab.view.stopFindInPage('clearSelection'); } catch (e) {} }
  findTab = null;
  findBar.classList.remove('show');
  findCnt.textContent = '';
}
function doFind(fresh, forward) {
  const v = findTab && findTab.view, q = findInp.value;
  if (!v) return;
  if (!q) { try { v.stopFindInPage('clearSelection'); } catch (e) {} findCnt.textContent = ''; return; }
  try { v.findInPage(q, { findNext: !fresh, forward: forward !== false, matchCase: false }); } catch (e) {}
}
findInp.addEventListener('input', () => doFind(true, true));
findInp.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); doFind(false, !e.shiftKey); }
  else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
});
$('find-next').addEventListener('click', () => doFind(false, true));
$('find-prev').addEventListener('click', () => doFind(false, false));
$('find-close').addEventListener('click', closeFind);

// =====================================================================
//  Печать, PDF, DevTools (F12)
// =====================================================================
function actOnActive(action, data) {
  const v = active && active.view;
  if (!v || !v.__ready) return;
  const id = wcId(v);
  if (id) ipcRenderer.send('ctx-action', id, action, data || {});
}
ipcRenderer.on('toast', (e, text) => showToast(String(text), 3000));

// =====================================================================
//  Сон вкладок: если на вкладку не заходили N минут, она выгружается из памяти
// =====================================================================
setInterval(() => {
  if (!cfg.auto_sleep) return;
  const lim = Math.max(5, Number(cfg.sleep_minutes) || 20) * 60000, now = Date.now();
  tabs.forEach(t => { if (t !== active && t.view && !t.loading && t.lastActive && now - t.lastActive >= lim) sleepTab(t); });
}, 60000);

// =====================================================================
//  Данные браузера: очистка кэша/куки, перенос настроек в файл
// =====================================================================
function flashBtn(btn, text, orig) { btn.textContent = text; setTimeout(() => { btn.textContent = orig; }, 1800); }
$('clear-cache').addEventListener('click', async () => {
  const b = $('clear-cache'); b.disabled = true;
  const ok = await ipcRenderer.invoke('clear-data', 'cache');
  b.disabled = false; flashBtn(b, ok ? 'Готово ✓' : 'Ошибка', 'Очистить');
});
async function clearSiteData() {
  // Окно браузера хранит свои настройки в том же хранилище, что и сайты, поэтому запоминаем их и возвращаем обратно
  const snap = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); snap.push([k, localStorage.getItem(k)]); }
  const ok = await ipcRenderer.invoke('clear-data', 'site');
  const restore = () => snap.forEach(([k, v]) => { try { if (localStorage.getItem(k) !== v) localStorage.setItem(k, v); } catch (e) {} });
  restore(); setTimeout(restore, 800); setTimeout(restore, 2500);
  return ok;
}
let siteArmed = false, siteTimer = null;
$('clear-site').addEventListener('click', async () => {
  const b = $('clear-site');
  if (!siteArmed) {
    siteArmed = true; b.textContent = 'Нажми ещё раз';
    siteTimer = setTimeout(() => { siteArmed = false; b.textContent = 'Очистить'; }, 3000);
    return;
  }
  siteArmed = false; clearTimeout(siteTimer); b.disabled = true;
  const ok = await clearSiteData();
  b.disabled = false; flashBtn(b, ok ? 'Готово ✓' : 'Ошибка', 'Очистить');
  if (ok) showToast('Данные сайтов очищены. Обнови открытые вкладки.', 3500);
});

function collectExport() {
  const c = JSON.parse(JSON.stringify(cfg));
  delete c.bg_image; delete c.custom_sounds;
  if (String(c.keysound_id).indexOf('u') === 0) c.keysound_id = 'click';
  return { app: 'boost-browser', version: 1, exported: new Date().toISOString(), cfg: c, history: histItems, zoom: zoomByHost };
}
function applyImport(d) {
  if (!d || typeof d !== 'object' || d.app !== 'boost-browser' || !d.cfg || typeof d.cfg !== 'object') return false;
  const next = Object.assign({}, cfg);
  Object.keys(DEFAULT_CFG).forEach(k => {
    if (k === 'bg_image' || k === 'custom_sounds' || k === 'shortcuts' || k === 'keysound_id') return;
    if (k in d.cfg && typeof d.cfg[k] === typeof DEFAULT_CFG[k]) next[k] = d.cfg[k];
  });
  if (!['dark', 'light', 'custom'].includes(next.theme)) next.theme = 'dark';
  if (!['dots', 'stars', 'snow', 'mixed', 'off'].includes(next.particles_type)) next.particles_type = 'dots';
  next.custom_color = validColor(next.custom_color, '#ff2e55');
  next.particles_color = validColor(next.particles_color, '#dbeafe');
  const sc = Array.isArray(d.cfg.shortcuts) ? d.cfg.shortcuts : [];
  next.shortcuts = sc.filter(s => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)).slice(0, MAX_SHORTCUTS)
    .map(s => ({ title: String(s.title || guessTitle(s.url)).slice(0, 24), url: s.url }));
  const ks = d.cfg.keysound_id;
  if (typeof ks === 'string' && BUILTIN_SOUNDS.some(b => b.id === ks)) next.keysound_id = ks;
  cfg = Object.assign({}, DEFAULT_CFG, next);
  saveData('cfg', cfg);
  if (Array.isArray(d.history)) {
    histItems = d.history.filter(h => h && typeof h.url === 'string' && /^https?:\/\//i.test(h.url))
      .map(h => ({ url: h.url.slice(0, 2000), title: String(h.title || h.url).slice(0, 300), t: Number(h.t) || Date.now() })).slice(-500);
    saveData('histItems', histItems);
  }
  if (d.zoom && typeof d.zoom === 'object' && !Array.isArray(d.zoom)) {
    const z = {};
    Object.keys(d.zoom).forEach(k => { const v = Number(d.zoom[k]); if (isFinite(v) && v >= ZOOM_MIN && v <= ZOOM_MAX && v !== 0) z[String(k).slice(0, 200)] = v; });
    zoomByHost = z; saveData('zoomByHost', zoomByHost);
  }
  applyEco(); applyTheme(); renderTiles();
  tabs.forEach(t => { applyGoogleSkin(t); applyZoom(t); });
  preloadSound(cfg.keysound_id);
  if ($('settings-modal').classList.contains('show')) { draft = JSON.parse(JSON.stringify(cfg)); syncSettings(); }
  return true;
}
$('exp-btn').addEventListener('click', async () => {
  const b = $('exp-btn');
  const res = await ipcRenderer.invoke('export-file', JSON.stringify(collectExport(), null, 2));
  if (res === null) return;
  flashBtn(b, res ? 'Сохранено ✓' : 'Ошибка', 'Сохранить в файл');
});
$('imp-btn').addEventListener('click', async () => {
  const b = $('imp-btn');
  const text = await ipcRenderer.invoke('import-file');
  if (text === null) return;
  if (text === false) { flashBtn(b, 'Не удалось прочитать', 'Загрузить из файла'); return; }
  let d = null;
  try { d = JSON.parse(text); } catch (e) {}
  const ok = !!d && applyImport(d);
  flashBtn(b, ok ? 'Загружено ✓' : 'Это не тот файл', 'Загрузить из файла');
});

// =====================================================================
//  Карточки в левом верхнем углу (пароли, перевод)
// =====================================================================
function showCard(key, icon, title, sub, buttons, ms) {
  Array.from(permStack.children).forEach(c => { if (c.dataset.key === key) c.remove(); });
  const card = document.createElement('div'); card.className = 'perm'; card.dataset.key = key;
  const top = document.createElement('div'); top.className = 'perm-top';
  const ico = document.createElement('div'); ico.className = 'perm-ico'; ico.innerHTML = svg(icon, 16);
  const txt = document.createElement('div'); txt.className = 'perm-txt';
  const b = document.createElement('b'); b.textContent = title;
  const sp = document.createElement('span'); sp.textContent = sub;
  txt.appendChild(b); txt.appendChild(sp);
  const x = document.createElement('button'); x.className = 'perm-x'; x.title = 'Закрыть'; x.innerHTML = svg('close', 12);
  top.appendChild(ico); top.appendChild(txt); top.appendChild(x);
  let done = false;
  const close = () => { if (done) return; done = true; card.classList.add('out'); setTimeout(() => card.remove(), 180); };
  const btns = document.createElement('div'); btns.className = 'perm-btns';
  buttons.forEach(bd => {
    const bt = document.createElement('button'); bt.textContent = bd.label;
    if (bd.main) bt.className = 'main';
    bt.addEventListener('click', () => { close(); if (bd.fn) bd.fn(); });
    btns.appendChild(bt);
  });
  x.addEventListener('click', close);
  card.appendChild(top); card.appendChild(btns);
  permStack.appendChild(card);
  if (ms) setTimeout(close, ms);
  return card;
}

// Сообщения из внутренностей вкладки (приходят от webview-preload.js)
function onGuestMessage(tab, v, e) {
  const a = (e.args && e.args[0]) || null;
  switch (e.channel) {
    case 'bp-pw-submit': onPwSubmit(tab, a); break;
    case 'bp-pw-need': onPwNeed(tab, v); break;
    case 'bp-lang': onLangSample(tab, a); break;
    case 'bp-tr-req': {
      if (!a || !Array.isArray(a.texts)) return;
      const id = a.id;
      ipcRenderer.invoke('translate', a.texts.map(String)).then(r => {
        try { v.send('bp-tr-res', { id: id, out: (r && Array.isArray(r.out)) ? r.out : null }); } catch (er) {}
      });
      break;
    }
    case 'bp-tr-state':
      if (a && a.state === 'done' && tab === active && tab.translated) showToast('Страница переведена', 1800);
      break;
  }
}

// =====================================================================
//  Менеджер паролей
// =====================================================================
let pwWarned = false;
async function onPwSubmit(tab, d) {
  if (cfg.passwords_on === false || !d || typeof d.pass !== 'string' || !d.pass) return;
  let u; try { u = new URL(tab.url); } catch (e) { return; }
  if (u.protocol !== 'https:') return;   // на небезопасных сайтах пароли не сохраняем
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  const data = { host: host, user: String(d.user || '').slice(0, 200), pass: d.pass };
  let st; try { st = await ipcRenderer.invoke('pw-check', data); } catch (e) { return; }
  if (st === 'off') { if (!pwWarned) { pwWarned = true; showToast('Пароли не сохраняются: в системе недоступно шифрование', 3500); } return; }
  if (st !== 'new' && st !== 'update') return;
  const upd = st === 'update';
  showCard('pw', 'lock', host, (upd ? 'Обновить пароль' : 'Сохранить пароль') + (data.user ? ' для ' + data.user : '') + '?', [
    { label: upd ? 'Обновить' : 'Сохранить', main: true, fn: () => {
      ipcRenderer.invoke('pw-save', data).then(ok => { showToast(ok ? 'Пароль сохранён' : 'Не удалось сохранить пароль', 2200); if (ok) refreshPwNote(); });
    } },
    { label: 'Не сейчас' },
    { label: 'Никогда', fn: () => { ipcRenderer.invoke('pw-never', host); } }
  ], 30000);
}
async function onPwNeed(tab, v) {
  let creds = [];
  try {
    if (cfg.passwords_on !== false) {
      const u = new URL(tab.url);
      if (u.protocol === 'https:') creds = await ipcRenderer.invoke('pw-get', u.hostname);
    }
  } catch (e) { creds = []; }
  try { v.send('bp-pw-fill', Array.isArray(creds) ? creds : []); } catch (e) {}
}

const pwModal = $('pw-modal'), pwListEl = $('pw-list'), pwSearch = $('pw-search');
let pwItems = [], pwArmed = false, pwArmTimer = null;
async function refreshPwNote() {
  try {
    const st = await ipcRenderer.invoke('pw-state');
    $('pw-note').textContent = st.ok
      ? 'Сохранено паролей: ' + st.count + '. Они зашифрованы средствами Windows и хранятся только на этом компьютере. Работает на сайтах с https.'
      : 'В этой системе недоступно шифрование, поэтому пароли не сохраняются.';
  } catch (e) {}
}
async function loadPwList() {
  try { pwItems = await ipcRenderer.invoke('pw-list'); } catch (e) { pwItems = []; }
  renderPwList();
}
function renderPwList() {
  const q = pwSearch.value.trim().toLowerCase();
  pwListEl.textContent = '';
  $('pw-count').textContent = pwItems.length ? String(pwItems.length) : '';
  const rows = pwItems.filter(i => !q || i.host.indexOf(q) > -1 || String(i.user || '').toLowerCase().indexOf(q) > -1);
  if (!rows.length) {
    const d = document.createElement('div'); d.id = 'pw-empty';
    d.textContent = pwItems.length ? 'Ничего не найдено' : 'Сохранённых паролей пока нет';
    pwListEl.appendChild(d);
    return;
  }
  rows.forEach(it => {
    const row = document.createElement('div'); row.className = 'pw-row';
    const mid = document.createElement('div'); mid.className = 'pw-mid';
    const h = document.createElement('div'); h.className = 'pw-host'; h.textContent = it.host;
    const u = document.createElement('div'); u.className = 'pw-user'; u.textContent = it.user || '(без логина)';
    mid.appendChild(h); mid.appendChild(u);
    const mk = (label, fn, cls) => {
      const b = document.createElement('button'); b.className = 'abtn' + (cls ? ' ' + cls : ''); b.textContent = label;
      b.addEventListener('click', () => fn(b)); return b;
    };
    let shown = false, hideT = null;
    const showBtn = mk('Показать', async (b) => {
      if (shown) { shown = false; u.textContent = it.user || '(без логина)'; b.textContent = 'Показать'; clearTimeout(hideT); return; }
      let pw = null; try { pw = await ipcRenderer.invoke('pw-reveal', it.id); } catch (e) {}
      if (typeof pw !== 'string') { showToast('Не удалось расшифровать пароль', 2500); return; }
      shown = true; u.textContent = (it.user ? it.user + '  ·  ' : '') + pw; b.textContent = 'Скрыть';
      hideT = setTimeout(() => { shown = false; u.textContent = it.user || '(без логина)'; b.textContent = 'Показать'; }, 10000);
    });
    const copyBtn = mk('Копировать', async () => {
      let pw = null; try { pw = await ipcRenderer.invoke('pw-reveal', it.id); } catch (e) {}
      if (typeof pw !== 'string') { showToast('Не удалось расшифровать пароль', 2500); return; }
      try { await navigator.clipboard.writeText(pw); showToast('Пароль скопирован', 1800); } catch (e) { showToast('Не удалось скопировать', 2200); }
    });
    const delBtn = mk('Удалить', async () => { await ipcRenderer.invoke('pw-delete', it.id); await loadPwList(); refreshPwNote(); }, 'danger');
    row.appendChild(mid); row.appendChild(showBtn); row.appendChild(copyBtn); row.appendChild(delBtn);
    pwListEl.appendChild(row);
  });
}
async function openPw() { pwSearch.value = ''; await loadPwList(); pwModal.classList.add('show'); setTimeout(() => pwSearch.focus(), 30); }
function closePw() { pwModal.classList.remove('show'); pwArmed = false; clearTimeout(pwArmTimer); $('pw-clear').textContent = 'Удалить все'; }
$('pw-open').addEventListener('click', openPw);
$('pw-x').addEventListener('click', closePw);
pwModal.addEventListener('mousedown', (e) => { if (e.target === pwModal) closePw(); });
pwSearch.addEventListener('input', renderPwList);
$('pw-clear').addEventListener('click', async () => {
  const b = $('pw-clear');
  if (!pwItems.length) return;
  if (!pwArmed) { pwArmed = true; b.textContent = 'Нажми ещё раз'; pwArmTimer = setTimeout(() => { pwArmed = false; b.textContent = 'Удалить все'; }, 3000); return; }
  pwArmed = false; clearTimeout(pwArmTimer); b.textContent = 'Удалить все';
  await ipcRenderer.invoke('pw-clear'); await loadPwList(); refreshPwNote();
});

// =====================================================================
//  Перевод страниц на русский
// =====================================================================
const LANG_NAMES = { en: 'английском', es: 'испанском', de: 'немецком', fr: 'французском', it: 'итальянском', pt: 'португальском',
  zh: 'китайском', ja: 'японском', ko: 'корейском', tr: 'турецком', pl: 'польском', uk: 'украинском', ar: 'арабском',
  nl: 'нидерландском', cs: 'чешском', sv: 'шведском', ca: 'каталанском', hi: 'хинди', vi: 'вьетнамском', id: 'индонезийском' };
let trSkip = loadData('trSkip', {});
if (!trSkip || typeof trSkip !== 'object' || Array.isArray(trSkip)) trSkip = {};
async function onLangSample(tab, d) {
  if (cfg.translate_offer === false || tab.trOffered || tab.translated || !d || typeof d.text !== 'string') return;
  if (!/^https?:/i.test(tab.url || '')) return;
  const host = hostOf(tab.url).replace(/^www\./i, '').toLowerCase();
  if (!host || trSkip[host]) return;
  tab.trOffered = true;
  let r = null; try { r = await ipcRenderer.invoke('translate', [d.text]); } catch (e) {}
  if (!r || !r.lang) return;
  const lang = String(r.lang);
  if (/^(ru|und)(-|$)/i.test(lang)) return;
  if (tab !== active || !tab.view || tab.translated) return;
  const name = LANG_NAMES[lang] || LANG_NAMES[lang.split('-')[0]];
  showCard('tr', 'globe', host, name ? 'Страница на ' + name + ' языке. Перевести на русский?' : 'Страница не на русском. Перевести?', [
    { label: 'Перевести', main: true, fn: () => translateTab(tab, true) },
    { label: 'Не сейчас' },
    { label: 'Никогда', fn: () => { trSkip[host] = 1; saveData('trSkip', trSkip); } }
  ], 20000);
}
function translateTab(tab, on) {
  if (!tab || !tab.view || !tab.view.__ready) return;
  tab.translated = !!on;
  try { tab.view.send('bp-translate', { on: !!on }); } catch (e) {}
  if (tab === active) showToast(on ? 'Перевожу страницу…' : 'Показан оригинал', 1800);
}

// =====================================================================
//  Запуск
// =====================================================================
window.addEventListener('beforeunload', saveSession);
applyEco();
applyTheme();
if (cfg.keysound_on) preloadSound(cfg.keysound_id);

(function init() {
  const s = loadData('session', null);
  if (cfg.restore_session && s && Array.isArray(s.tabs) && s.tabs.length) {
    s.tabs.slice(0, 40).forEach(t => createTab({ url: t.url, title: t.title, pinned: t.pinned, activate: false, lazy: true }));
    activateTab(tabs[Math.max(0, Math.min(s.active || 0, tabs.length - 1))]);
  } else {
    createTab();
  }
})();
