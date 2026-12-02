// =====================================================================
//  Скрипт, который запускается внутри каждой вкладки (webview) до загрузки сайта.
//  Сайт его не видит (изолированный мир) и не может им управлять.
//  Что делает:
//   1) Ctrl + колесо мыши — масштаб страницы;
//   2) менеджер паролей — замечает вход на сайт и подставляет сохранённый пароль;
//   3) перевод страницы на русский — собирает тексты, отдаёт окну браузера, ставит перевод на место.
// =====================================================================
const { ipcRenderer } = require('electron');

function send(ch, data) { try { ipcRenderer.sendToHost(ch, data); } catch (e) {} }

// ---------- 1. Масштаб колесом ----------
let lastZoom = 0;
window.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  const now = Date.now();
  if (now - lastZoom < 40) return;
  lastZoom = now;
  send('bp-zoom', e.deltaY < 0 ? 1 : -1);
}, { passive: false, capture: true });

(function () {
  // Остальное — только в самой странице, не во вложенных рамках
  if (window !== window.top) return;

  // ---------- 2. Пароли ----------
  function visible(el) {
    try {
      if (!el || !el.isConnected) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none';
    } catch (e) { return false; }
  }
  function pwFields() {
    return Array.prototype.slice.call(document.querySelectorAll('input[type=password]')).filter(visible);
  }
  const TEXT_TYPES = ['text', 'email', 'tel'];
  function userField(pw) {
    const scope = pw.form || document;
    const all = Array.prototype.slice.call(scope.querySelectorAll('input')).filter(function (i) {
      return i !== pw && visible(i) && TEXT_TYPES.indexOf(i.type) > -1;
    });
    const before = all.filter(function (i) { return !!(i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING); });
    const pool = before.length ? before : all;
    const marked = pool.filter(function (i) { return /user|email|login/i.test(i.autocomplete || ''); });
    if (marked.length) return marked[marked.length - 1];
    return pool.length ? pool[pool.length - 1] : null;
  }

  let lastSig = '', lastAt = 0;
  function capture() {
    const pws = pwFields().filter(function (p) { return p.value; });
    if (!pws.length) return;
    const pw = pws.find(function (p) { return /new-password/i.test(p.autocomplete || ''); }) || pws[pws.length - 1];
    const u = userField(pw);
    const user = u ? String(u.value || '').trim() : '';
    const sig = user + '\u0000' + pw.value;
    const now = Date.now();
    if (sig === lastSig && now - lastAt < 3000) return;
    lastSig = sig; lastAt = now;
    send('bp-pw-submit', { user: user.slice(0, 200), pass: String(pw.value).slice(0, 500) });
  }
  document.addEventListener('submit', function () { capture(); }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.type === 'password') capture();
  }, true);
  document.addEventListener('click', function (e) {
    const b = e.target && e.target.closest && e.target.closest('button, input[type=submit], input[type=button], [role=button]');
    if (!b) return;
    const t = String(b.getAttribute('type') || '').toLowerCase();
    const txt = String(b.innerText || b.value || b.getAttribute('aria-label') || '').toLowerCase();
    const submitLike = t === 'submit' || (b.tagName === 'BUTTON' && !t && !!b.form) ||
      /вход|войти|log ?in|sign ?in|continue|продолж|далее|next|sign ?up|регистр|создать|submit|отправ/.test(txt);
    if (submitLike) capture();
  }, true);

  let fillCreds = null, asked = false, scanTimer = 0, obs = null;
  const filled = new WeakSet();
  function setVal(el, v) {
    try {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const d = Object.getOwnPropertyDescriptor(proto, 'value');
      if (d && d.set) d.set.call(el, v); else el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {}
  }
  function tryFill() {
    if (!fillCreds || !fillCreds.length) return;
    const pws = pwFields().filter(function (p) { return !p.value && !filled.has(p); });
    if (!pws.length) return;
    const pw = pws[0];
    const u = userField(pw);
    let c = fillCreds[0];
    if (u && u.value) { const m = fillCreds.find(function (x) { return x.user === u.value; }); if (m) c = m; }
    if (u && !u.value && c.user && !filled.has(u)) { setVal(u, c.user); filled.add(u); }
    setVal(pw, c.pass); filled.add(pw);
  }
  function scan() {
    scanTimer = 0;
    if (!pwFields().length) return;
    if (fillCreds) { tryFill(); if (!fillCreds.length && obs) { obs.disconnect(); obs = null; } return; }
    if (!asked) { asked = true; send('bp-pw-need'); }
  }
  function schedScan() { if (!scanTimer) scanTimer = setTimeout(scan, 450); }
  ipcRenderer.on('bp-pw-fill', function (e, creds) {
    if (!Array.isArray(creds)) creds = [];
    fillCreds = creds.filter(function (c) { return c && typeof c.pass === 'string'; })
      .map(function (c) { return { user: String(c.user || ''), pass: c.pass }; });
    tryFill();
    if (!fillCreds.length && obs) { obs.disconnect(); obs = null; }
  });
  function startPwWatch() {
    schedScan();
    try {
      obs = new MutationObserver(schedScan);
      obs.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startPwWatch);
  else startPwWatch();

  // ---------- 3. Перевод страницы на русский ----------
  const SKIP_TAG = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TEXTAREA: 1, INPUT: 1, KBD: 1, SAMP: 1, TEMPLATE: 1 };
  const recs = new Map();           // текстовый узел -> { o: оригинал, t: перевод }
  let trOn = false, trObs = null, trTimer = 0, trBusy = false, titleOrig = null;
  const trQueue = new Set();
  let reqSeq = 0;
  const waiting = new Map();

  ipcRenderer.on('bp-tr-res', function (e, d) {
    const w = d && waiting.get(d.id);
    if (w) { waiting.delete(d.id); w(d.out); }
  });
  function req(texts) {
    return new Promise(function (res) {
      const id = ++reqSeq;
      waiting.set(id, res);
      send('bp-tr-req', { id: id, texts: texts });
      setTimeout(function () { if (waiting.delete(id)) res(null); }, 30000);
    });
  }
  function mostlyCyrillic(v) {
    const letters = v.match(/\p{L}/gu) || [];
    const cy = v.match(/[\u0400-\u04FF]/g) || [];
    return letters.length > 0 && cy.length >= letters.length / 2;
  }
  function okNode(n) {
    try {
      const v = n.nodeValue;
      if (!v || v.length < 2 || !/\p{L}/u.test(v)) return false;
      const r = recs.get(n);
      if (r && r.t === v) return false;
      if (mostlyCyrillic(v)) return false;
      const p = n.parentElement;
      if (!p || SKIP_TAG[String(p.nodeName).toUpperCase()]) return false;
      if (p.closest('[translate=no], .notranslate, [contenteditable=""], [contenteditable=true], code, pre')) return false;
      return true;
    } catch (e) { return false; }
  }
  function collect(root) {
    const out = [];
    try {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { if (okNode(w.currentNode)) out.push(w.currentNode); }
    } catch (e) {}
    return out;
  }
  function order(nodes) {
    const vis = [], rest = [];
    nodes.forEach(function (n) {
      let r = null;
      try { r = n.parentElement.getBoundingClientRect(); } catch (e) {}
      (r && r.bottom > -100 && r.top < window.innerHeight * 2.5 ? vis : rest).push(n);
    });
    return vis.concat(rest);
  }
  function apply(nodes, out) {
    nodes.forEach(function (n, i) {
      const t = out[i];
      if (typeof t !== 'string' || !t.trim() || !n.isConnected) return;
      const o = n.nodeValue;
      const lead = (o.match(/^\s*/) || [''])[0], trail = (o.match(/\s*$/) || [''])[0];
      const nv = lead + t.trim() + trail;
      recs.set(n, { o: o, t: nv });
      n.nodeValue = nv;
    });
  }
  async function translateNodes(nodes) {
    const items = nodes.map(function (n) { return { n: n, t: n.nodeValue.replace(/\s+/g, ' ').trim() }; })
      .filter(function (x) { return x.t; });
    const batches = [];
    let batch = [], size = 0;
    items.forEach(function (it) {
      if (batch.length >= 40 || (batch.length && size + it.t.length > 3500)) { batches.push(batch); batch = []; size = 0; }
      batch.push(it); size += it.t.length + 1;
    });
    if (batch.length) batches.push(batch);
    let idx = 0;
    async function worker() {
      while (trOn && idx < batches.length) {
        const b = batches[idx++];
        const out = await req(b.map(function (x) { return x.t; }));
        if (!trOn) return;
        if (out && out.length === b.length) apply(b.map(function (x) { return x.n; }), out);
      }
    }
    await Promise.all([worker(), worker()]);
  }
  function flushQueue() {
    trTimer = 0;
    if (!trOn || trBusy) { if (trOn) trTimer = setTimeout(flushQueue, 700); return; }
    const nodes = Array.from(trQueue).filter(function (n) { return n.isConnected && okNode(n); });
    trQueue.clear();
    if (!nodes.length) return;
    trBusy = true;
    translateNodes(nodes.slice(0, 1500)).then(function () { trBusy = false; }, function () { trBusy = false; });
  }
  function watchChanges() {
    try {
      trObs = new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          if (m.type === 'characterData') trQueue.add(m.target);
          else m.addedNodes.forEach(function (a) {
            if (a.nodeType === 3) trQueue.add(a);
            else if (a.nodeType === 1) collect(a).forEach(function (x) { trQueue.add(x); });
          });
        });
        if (trQueue.size && !trTimer) trTimer = setTimeout(flushQueue, 700);
      });
      trObs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  }
  async function startTr() {
    if (trOn) return;
    trOn = true;
    send('bp-tr-state', { state: 'start' });
    try {
      if (document.title && titleOrig === null) {
        const o = document.title;
        req([o]).then(function (out) { if (trOn && out && out[0]) { titleOrig = o; document.title = out[0]; } });
      }
      const nodes = order(collect(document.body || document.documentElement)).slice(0, 4000);
      trBusy = true;
      await translateNodes(nodes);
      trBusy = false;
      if (!trOn) return;
      watchChanges();
    } catch (e) { trBusy = false; }
    send('bp-tr-state', { state: 'done' });
  }
  function stopTr() {
    trOn = false;
    if (trObs) { trObs.disconnect(); trObs = null; }
    if (trTimer) { clearTimeout(trTimer); trTimer = 0; }
    trQueue.clear();
    recs.forEach(function (r, n) { try { if (n.isConnected && n.nodeValue === r.t) n.nodeValue = r.o; } catch (e) {} });
    recs.clear();
    if (titleOrig !== null) { document.title = titleOrig; titleOrig = null; }
    send('bp-tr-state', { state: 'off' });
  }
  ipcRenderer.on('bp-translate', function (e, d) { if (d && d.on) startTr(); else stopTr(); });

  // Определяем язык страницы: отправляем кусочек текста, окно браузера решает, предлагать ли перевод
  let langSent = false;
  function sampleLang(retry) {
    if (langSent) return;
    try {
      const hl = String(document.documentElement.lang || '').toLowerCase();
      if (/^ru\b/.test(hl)) { langSent = true; return; }
      const body = document.body;
      const text = body ? String(body.innerText || '').replace(/\s+/g, ' ').trim() : '';
      if (text.length < 120) { if (retry) setTimeout(function () { sampleLang(false); }, 2500); return; }
      langSent = true;
      send('bp-lang', { text: text.slice(0, 700) });
    } catch (e) {}
  }
  window.addEventListener('load', function () { setTimeout(function () { sampleLang(true); }, 900); });
})();
