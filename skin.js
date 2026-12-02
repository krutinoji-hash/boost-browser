// =====================================================================
//  Фон + частицы + «чистка» тёмных блоков на странице поиска Google.
//  Функция skinBoot целиком выполняется ВНУТРИ страницы, внешние переменные ей недоступны.
//  Её запускают два способа:
//   1) main.js — через отладчик ДО загрузки страницы (нет чёрной вспышки и задержки частиц);
//   2) renderer.js — «вживую», когда меняешь настройки или если страница уже была открыта.
// =====================================================================
function skinBoot(o) {
  try {
    if (window !== window.top) return;
    if (typeof window.__bpSkinStop === 'function') { try { window.__bpSkinStop(); } catch (e) {} }
    window.__bpSkinVer = o.ver;
    const okHost = /^(www\.)?google\.[a-z.]{2,6}$/i.test(location.hostname) && location.pathname.indexOf('/search') === 0;
    if (!o.enabled || !okHost) return;

    const cleanups = [];
    const touched = [];
    window.__bpSkinStop = function () {
      cleanups.forEach(function (f) { try { f(); } catch (e) {} });
      touched.forEach(function (t) { try { t[0].style.removeProperty(t[1]); } catch (e) {} });
      window.__bpSkinStop = null;
    };

    // Ждём, пока парсер создаст <html> (при запуске до загрузки его ещё нет)
    function whenRoot(fn) {
      if (document.documentElement) return fn();
      const mo = new MutationObserver(function () {
        if (document.documentElement) { mo.disconnect(); fn(); }
      });
      mo.observe(document, { childList: true });
      cleanups.push(function () { mo.disconnect(); });
    }

    whenRoot(function () {
      const root = document.documentElement;

      // 1) Фон — сразу, до первой отрисовки
      const st = document.createElement('style');
      st.id = '__bp_skin_css';
      st.textContent = o.css;
      root.appendChild(st);
      cleanups.push(function () { st.remove(); });

      // 2) Чистка тёмных плашек Google (затемнение под «Обзором от ИИ», тёмные подложки)
      const SKIP = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, IMG: 1, SVG: 1, PATH: 1, CANVAS: 1, VIDEO: 1,
        INPUT: 1, TEXTAREA: 1, NOSCRIPT: 1, BR: 1, SOURCE: 1, IFRAME: 1 };
      function parseRgb(s) {
        const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s\/]+([\d.]+%?))?\s*\)$/.exec(s || '');
        if (!m) return null;
        let a = 1;
        if (m[4] !== undefined) a = m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
        return { r: +m[1], g: +m[2], b: +m[3], a: a };
      }
      function setImp(el, prop, val) {
        el.style.setProperty(prop, val, 'important');
        touched.push([el, prop]);
      }
      function fix(el) {
        if (el.nodeType !== 1 || SKIP[el.tagName] || el === root || el === document.body) return;
        if (el.id === '__bp_canvas') return;
        const cs = getComputedStyle(el);
        const bi = cs.backgroundImage;
        const grad = !!bi && bi !== 'none' && bi.indexOf('gradient') > -1 && bi.indexOf('url(') < 0;
        const c = parseRgb(cs.backgroundColor);
        const dark = !!c && c.a >= 0.5 && (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) < 75;
        if (!grad && !dark) return;
        if (el.closest('form, header, [role="banner"], [role="navigation"], [role="search"]')) return;
        const r = el.getBoundingClientRect();
        if (r.height < 8) return;

        // затемняющий «туман» (градиент) под сворачиваемыми блоками — убираем
        if (grad && r.width >= 300 && r.height <= 360) setImp(el, 'background-image', 'none');

        if (dark && cs.position !== 'fixed') {
          const bw = parseFloat(cs.borderTopWidth) || 0;
          const isBtn = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button';
          if (r.width >= 520) {
            // широкая тёмная подложка — делаем прозрачной (кнопки и «рамочные» плашки не трогаем)
            if (isBtn || (bw > 0 && r.height < 90)) return;
            setImp(el, 'background-color', 'transparent');
          } else if (r.width >= 140 && r.height >= 70 && cs.position !== 'absolute' && !isBtn) {
            // карточки сбоку — полупрозрачные, в цвет фона
            setImp(el, 'background-color', 'rgba(18,10,34,0.58)');
          }
        }
      }
      function walk(n) {
        if (!n || n.nodeType !== 1) return;
        fix(n);
        const all = n.getElementsByTagName('*');
        for (let i = 0; i < all.length; i++) fix(all[i]);
      }

      // Обработка идёт в requestAnimationFrame — это ДО отрисовки кадра, поэтому тёмные блоки не мелькают
      let queue = [], raf2 = 0;
      function flush() {
        raf2 = 0;
        const items = queue; queue = [];
        for (let i = 0; i < items.length; i++) { if (items[i].isConnected) walk(items[i]); }
      }
      function sched() { if (!raf2) raf2 = requestAnimationFrame(flush); }
      function full() { queue.push(document.body || root); sched(); }

      const mo2 = new MutationObserver(function (recs) {
        for (let i = 0; i < recs.length; i++) {
          const add = recs[i].addedNodes;
          for (let j = 0; j < add.length; j++) { if (add[j].nodeType === 1) queue.push(add[j]); }
        }
        if (queue.length) sched();
      });
      mo2.observe(root, { childList: true, subtree: true });
      cleanups.push(function () { mo2.disconnect(); if (raf2) cancelAnimationFrame(raf2); });

      full();
      document.addEventListener('DOMContentLoaded', full);
      window.addEventListener('load', full);
      const onClick = function () { setTimeout(full, 150); setTimeout(full, 700); };
      document.addEventListener('click', onClick, true);
      const timers = [1000, 2500, 5000].map(function (t) { return setTimeout(full, t); });
      cleanups.push(function () {
        document.removeEventListener('DOMContentLoaded', full);
        window.removeEventListener('load', full);
        document.removeEventListener('click', onClick, true);
        timers.forEach(clearTimeout);
      });

      // 3) Частицы — стартуют сразу, не дожидаясь загрузки страницы
      const P = o.particles || {};
      if (!P.on) return;
      const cv = document.createElement('canvas');
      cv.id = '__bp_canvas';
      cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483647';
      root.appendChild(cv);
      const ctx = cv.getContext('2d');
      const types = P.type === 'mixed' ? ['dots', 'stars', 'snow'] : [P.type];
      const speed = P.speed * 0.34;
      let w = 0, h = 0, raf = 0, last = 0, run = true;
      function resize() {
        const d = Math.min(window.devicePixelRatio || 1, 1.5);
        w = window.innerWidth; h = window.innerHeight;
        cv.width = Math.floor(w * d); cv.height = Math.floor(h * d);
        ctx.setTransform(d, 0, 0, d, 0, 0);
      }
      function make() {
        const type = types[Math.floor(Math.random() * types.length)];
        const angle = Math.random() * Math.PI * 2;
        const vel = speed * (0.28 + Math.random() * 0.72);
        return { x: Math.random() * w, y: Math.random() * h, type: type, r: P.size * (0.45 + Math.random() * 0.55),
          vx: Math.cos(angle) * vel, vy: Math.sin(angle) * vel, angle: angle, turn: (Math.random() - 0.5) * 0.012,
          phase: Math.random() * Math.PI * 2, tw: 0.5 + Math.random() * 1.1, drift: 0.15 + Math.random() * 0.35 };
      }
      function drawStar(p, a) {
        const r = Math.max(1.2, p.r * 1.45);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + p.phase * 0.12);
        ctx.globalAlpha = a; ctx.fillStyle = P.color; ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const an = i * Math.PI / 4, rr = i % 2 === 0 ? r : r * 0.28;
          const x = Math.cos(an) * rr, y = Math.sin(an) * rr;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill(); ctx.restore();
      }
      function drawSnow(p, a) {
        const r = Math.max(1.35, p.r * 1.55);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle + p.phase * 0.035);
        ctx.globalAlpha = a; ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(0.65, p.r * 0.30); ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const an = k * Math.PI / 3, x = Math.cos(an), y = Math.sin(an);
          ctx.moveTo(0, 0); ctx.lineTo(x * r, y * r);
          const bx = x * r * 0.58, by = y * r * 0.58, ba = an + Math.PI * 0.72, bb = an - Math.PI * 0.72;
          ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ba) * r * 0.28, by + Math.sin(ba) * r * 0.28);
          ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(bb) * r * 0.28, by + Math.sin(bb) * r * 0.28);
        }
        ctx.stroke(); ctx.restore();
      }
      resize();
      const ps = Array.from({ length: P.count }, make);
      function frame(now) {
        if (!run) return;
        const dt = last ? Math.min(2.2, (now - last) / 16.67) : 1;
        last = now;
        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          p.phase += 0.012 * p.tw * dt;
          p.angle += p.turn * dt + Math.sin(p.phase) * 0.0025 * dt;
          const tvx = Math.cos(p.angle) * speed * (0.28 + p.drift), tvy = Math.sin(p.angle) * speed * (0.28 + p.drift);
          p.vx += (tvx - p.vx) * 0.012 * dt; p.vy += (tvy - p.vy) * 0.012 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < -12) p.x = w + 10; if (p.x > w + 12) p.x = -10;
          if (p.y < -12) p.y = h + 10; if (p.y > h + 12) p.y = -10;
          const a = P.opacity * (0.72 + 0.28 * Math.sin(p.phase * 1.7));
          ctx.globalAlpha = a; ctx.fillStyle = P.color;
          ctx.shadowBlur = (P.glow && p.type !== 'snow') ? Math.min(5, p.r * 2) : 0; ctx.shadowColor = P.color;
          if (p.type === 'snow') drawSnow(p, a);
          else if (p.type === 'stars') drawStar(p, a);
          else { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.8, p.r * 0.72), 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
        raf = requestAnimationFrame(frame);
      }
      function onVis() {
        if (document.hidden) { cancelAnimationFrame(raf); last = 0; }
        else if (run) { last = 0; raf = requestAnimationFrame(frame); }
      }
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);
      raf = requestAnimationFrame(frame);
      cleanups.push(function () {
        run = false; cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVis);
        cv.remove();
      });
    });
  } catch (e) {}
}

module.exports = { skinBoot };
