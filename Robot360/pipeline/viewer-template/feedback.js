// feedback.js - the Feedback button (Hafiz 9 Dec) in the 360 viewer, the site viewer (site page, compare page, a run's
// viewer) and the Capture Wizard. Load it last on the page, with feedback.css.
//  1. Feedback takes a picture of the whole screen at once (the page stands still while you choose)
//  2. drag a box around what you mean (or "Whole screen")
//  3. highlight on the picture if you like (see-through pen: red, yellow or blue; Undo, Clear), say what it is (something wrong /
//     idea / question), write a note, a name if you like (typed, never filled in)
//  4. Send: POST /api/feedback with the cropped picture (JPEG) and where you were: the page, run, video time, mode
//     (360 / Cloud / BIM), view direction and a link back to it, browser, screen size (the server adds the code
//     version and the computer). It lands in <data folder>/feedback/ (feedback-store.mjs).
//  "Sent earlier" in the same box (and at the right of the bar while marking) lists what was sent from this computer's
//  server and the answers to it. A picture there opens large; an item opens with its whole note, pictures and answer.
//  More pictures with the note (Hafiz 9 Dec): "Attach image" adds pictures from this device, at most MAX_EXTRA.
// The page picture is drawn here (no library): canvases, videos, pictures, inline icons, boxes, borders and text, in
// roughly the order the browser stacks them. Shadows, blur and gradients are left out. WebGL views are redrawn and
// copied in the same frame (window.feedbackDraw, or the viewer's own draw) so they are not blank.
// A page can add its own facts with window.feedbackContext = () => ({ ... }) and put the button where it likes with an
// element marked data-feedback-slot. Where the button goes: mount() below.
(() => {
'use strict';
if (window.R360Feedback) return;
const $ = id => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const API = '/api/feedback';
const MAX_SIDE = 1600;
const MAX_EXTRA = 8;   // more pictures with one note: kept snips (+) and attached images (feedback-store MAX_ATTACH)
const KINDS = [['problem', 'Something is wrong'], ['idea', 'Idea'], ['question', 'Question']];
const ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';

// ---------------------------------------------------------------- where the person is
function pageName() {
  if (window.__viewer) return /^\/run\//.test(location.pathname) ? 'site viewer: run' : '360 viewer';
  if (document.body.classList.contains('cp-body')) return 'site viewer: compare';
  if (document.body.classList.contains('sv-page')) return 'site viewer: site';
  if (/wizard/i.test(document.title)) return 'capture wizard';
  return document.title || location.pathname;
}
function browserName(ua = navigator.userAgent) {
  const m = /(Edg|OPR|SamsungBrowser|CriOS|FxiOS|Firefox|Chrome|Version)\/([\d.]+)/.exec(ua) || [];
  const name = { Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet', CriOS: 'Chrome (iOS)', FxiOS: 'Firefox (iOS)', Version: /Safari/.test(ua) ? 'Safari' : 'Browser' }[m[1]] || m[1] || 'Browser';
  const os = /Windows NT/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? (navigator.maxTouchPoints > 1 ? 'iPadOS' : 'macOS') : /Linux/.test(ua) ? 'Linux' : '';
  return `${name} ${(m[2] || '').split('.')[0]}${os ? ' on ' + os : ''}`.trim();
}
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
function viewerContext() {   // the 360 viewer and a run's viewer in the site viewer
  const V = window.__viewer; if (!V) return null;
  const { st, FPS, T } = V, i = st.frame, t = i / FPS, C = window.__cloud, B = window.__bim, M = window.__measure, P = window.__runPanel;
  const o = { run: T.title || '', frame: i, videoTime: V.fmt(t), videoSeconds: r2(t) };
  try { o.robot = { x_m: r2(V.fx(i)), y_m: r2(V.fy(i)) }; } catch { }
  try { o.view = { directionOnPlan_deg: r1(V.viewMapHeading(i)), fromRobotForward_deg: r1(V.relToRobot(i)), pitch_deg: r1(st.pitch), fov_deg: Math.round(st.fov), turns: st.mode === 'world' ? 'locked to the building' : 'with the robot' }; } catch { }
  o.mode = C && C.on ? 'Cloud' : '360';
  if (C && C.on) o.cloud = { view: C.view, cut: C.cutLabel };
  if (B && B.view && B.view.on) o.bim = { on: true, mode: B.view.mode, storey: B.storey || null };
  if (document.body.classList.contains('bim-on')) o.mode += ' + BIM';
  if (M && M.active) o.measuring = true;
  try { const rm = window.__rooms && window.__rooms.at && window.__rooms.at(V.fx(i), V.fy(i)); if (rm) o.room = rm.name; } catch { }
  if (P && P.run) o.siteRun = { id: P.run.id, label: P.run.label, floor: P.run.floor, site: P.site && (P.site.id || P.site.name) };
  try {   // a link that opens this moment, looking this way (the same #view= as Share > Copy link)
    const w = d => ((d + 540) % 360) - 180;
    o.link = `${location.origin}${location.pathname}#view=${t.toFixed(2)},${w(V.viewMapHeading(i)).toFixed(1)},${st.pitch.toFixed(1)},${st.fov.toFixed(0)},${st.mode === 'world' ? 'b' : 'f'}`;
  } catch { }
  o.where = `${o.run} · ${o.videoTime} · ${o.mode}${o.room ? ' · ' + o.room : ''}`;
  return o;
}
// the browser's last errors (Hafiz 10 Dec: kept with every item and snip, not shown in the box): uncaught errors,
// failed promises and console.error, from when this script loaded (the end of the page)
const ERRS = [];
const pushErr = (kind, m) => { try { ERRS.push({ at: new Date().toISOString(), kind, msg: String(m == null ? '' : m).slice(0, 300) }); if (ERRS.length > 10) ERRS.shift(); } catch { } };
addEventListener('error', e => { if (e.message) pushErr('error', e.message + (e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno})` : '')); });
addEventListener('unhandledrejection', e => pushErr('promise', e.reason && (e.reason.message || e.reason)));
{ const ce = console.error; console.error = function (...a) { pushErr('console', a.map(x => x && x.message ? x.message : typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch { return String(x); } })() : String(x)).join(' ')); return ce.apply(this, a); }; }
// what is open on the page (menus, panels, popovers), so the spot can be reopened as it was
const OPEN = ['.tl-menu:not(.hidden)', '#speedMenu:not(.hidden)', '.r360-drop:not([hidden])', '#helpBox:not(.hidden)', '#notesPanel:not(.hidden)', '#rpPanel:not(.hidden)',
  '#msPanel:not(.hidden)', '#tcPanel:not(.hidden)', '#noteCard', '#phoneBox:not([hidden])', '.cp-help:not([hidden])', '#newsBox:not([hidden])', '[aria-expanded="true"]', 'dialog[open]'];
function openThings() {
  const out = [];
  for (const el of document.querySelectorAll(OPEN.join(','))) {
    if (el.closest('.fb-ov') || !el.getClientRects().length) continue;
    const owner = el.parentElement && el.parentElement.classList.contains('tl-wrap') ? el.parentElement.querySelector(':scope > button') : null;   // a menu's button
    const lab = (owner && (owner.getAttribute('aria-label') || owner.textContent)) || el.getAttribute('aria-label') || (el.querySelector('.tl-lab, h3, b') || {}).textContent || '';
    const name = el.id ? '#' + el.id : '.' + ([...el.classList].find(c => c !== 'panel') || el.tagName.toLowerCase());
    out.push(name + (lab.trim() ? ` (${lab.trim().replace(/\s+/g, ' ').slice(0, 40)})` : ''));
  }
  return out.slice(0, 8);
}
const device = () => { const t = navigator.maxTouchPoints > 0, m = Math.min(screen.width, screen.height); return !t ? 'desktop' : m < 600 ? 'phone' : 'tablet'; };
function context(region) {
  const c = {
    page: pageName(), url: location.href, title: document.title,
    at: new Date().toISOString(), localTime: new Date().toString(), timeZone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } })(),
    browser: browserName(), screen: { w: screen.width, h: screen.height }, window: { w: innerWidth, h: innerHeight }, pixelRatio: r2(devicePixelRatio || 1),
    touch: navigator.maxTouchPoints > 0, layout: ['phone-p', 'phone-l', 'phone', 'touch'].find(k => document.body.classList.contains(k)) || 'desktop',
    language: navigator.language, region,
    pageState: String(document.body.className || '').slice(0, 300),
    device: device(), open: openThings(), errors: ERRS.slice(-5),
  };
  try { const v = viewerContext(); if (v) Object.assign(c, v); } catch (e) { c.contextError = String(e.message || e); }
  try { if (typeof window.feedbackContext === 'function') Object.assign(c, window.feedbackContext() || {}); } catch (e) { c.contextError = String(e.message || e); }
  if (!c.where) c.where = c.page;
  return c;
}

// ---------------------------------------------------------------- the picture of the page
const IGNORE = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'DATALIST']);
const clear = c => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
const num = v => parseFloat(v) || 0;
function inter(a, b) { const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x1, b.x1), y1 = Math.min(a.y1, b.y1); return { x0, y0, x1, y1, empty: x1 <= x0 || y1 <= y0 }; }
// one walk of the page, in the frame the WebGL views were just drawn: a list of things to paint, canvases copied now
function collect() {
  const ops = [], W = innerWidth, H = innerHeight, screenBox = { x0: 0, y0: 0, x1: W, y1: H };
  let order = 0;
  // paint order: each element gets a key under its parent's (z-index, positioned or not, page order), so a box paints
  // before what is inside it, positioned boxes after plain ones beside them, higher z-index later
  const walk = (el, clip, alpha, pk) => {
    if (el.nodeType !== 1 || IGNORE.has(el.tagName) || el.hasAttribute('data-feedback-ignore')) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const a = alpha * num(cs.opacity === '' ? 1 : cs.opacity); if (a < 0.02) return;
    const pos = cs.position !== 'static', zi = cs.zIndex !== 'auto' && pos ? parseInt(cs.zIndex, 10) || 0 : 0;
    const key = [...pk, zi, pos ? 1 : 0, order++];
    const r = el.getBoundingClientRect(), box = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
    const vis = cs.visibility !== 'hidden' && cs.visibility !== 'collapse';
    const fixedClip = cs.position === 'fixed' ? screenBox : clip;   // a fixed panel is not cut by the box it sits in
    const shown = inter(box, fixedClip);
    if (vis && !shown.empty && r.width > 0 && r.height > 0) {
      const base = { key, clip: fixedClip, alpha: a };
      const rad = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(num);
      if (!clear(cs.backgroundColor)) ops.push({ ...base, t: 'bg', r, rad, color: cs.backgroundColor });
      const bw = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(num), bc = [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor];
      const bs = [cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.borderLeftStyle];
      if (bw.some((w, k) => w > 0 && bs[k] !== 'none' && !clear(bc[k]))) ops.push({ ...base, t: 'border', r, rad, bw, bc, bs });
      const tag = el.tagName;
      if (tag === 'CANVAS' && el.width && el.height) {
        let copy = null;
        try { copy = document.createElement('canvas'); copy.width = el.width; copy.height = el.height; copy.getContext('2d').drawImage(el, 0, 0); } catch { copy = null; }
        if (copy) ops.push({ ...base, t: 'img', r, src: copy, sw: el.width, sh: el.height, fit: 'fill' });
      } else if (tag === 'VIDEO' && el.readyState >= 2 && el.videoWidth) {
        ops.push({ ...base, t: 'img', r, src: el, sw: el.videoWidth, sh: el.videoHeight, fit: cs.objectFit });
      } else if (tag === 'IMG' && el.complete && el.naturalWidth) {
        ops.push({ ...base, t: 'img', r, src: el, sw: el.naturalWidth, sh: el.naturalHeight, fit: cs.objectFit });
      } else if (tag === 'svg' || el instanceof SVGSVGElement) {
        ops.push({ ...base, t: 'svg', r, el, color: cs.color });
        return;   // its children are drawn with it
      } else if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        let text = '';
        if (tag === 'SELECT') text = el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].textContent : '';
        else if (el.type === 'checkbox' || el.type === 'radio') text = el.checked ? '✓' : '';
        else if (el.type === 'password') text = '•'.repeat(el.value.length);
        else if (el.type !== 'range' && el.type !== 'color' && el.type !== 'file') text = el.value || '';
        const ph = !text && el.placeholder;
        if (text || ph) ops.push({ ...base, t: 'field', r, text: (text || ph).replace(/\s+/g, ' '), font: font(cs), color: ph ? 'rgba(128,128,128,.8)' : cs.color, pad: num(cs.paddingLeft) + num(cs.borderLeftWidth), center: tag === 'SELECT' || cs.textAlign === 'center' });
        return;
      }
    }
    // children: text (when visible) and elements
    const overflowClip = cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
    const childClip = overflowClip && el !== document.body && el !== document.documentElement ? inter(fixedClip, box) : fixedClip;
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { if (vis && !clear(cs.color) && n.data.trim()) text(n, cs, { key: [...key, 0, 0, order++], clip: childClip, alpha: a }); }
      else if (n.nodeType === 1) walk(n, childClip, a, key);
    }
    if (el.shadowRoot) for (const n of el.shadowRoot.children) walk(n, childClip, a, key);
  };
  const font = cs => `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const text = (node, cs, base) => {
    const rg = document.createRange(), re = /\S+/g, tt = cs.textTransform, words = [];
    let m; while ((m = re.exec(node.data))) {
      rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
      const rs = rg.getClientRects(); if (!rs.length) continue;
      const q = rs[0]; if (q.width <= 0 || q.right < 0 || q.left > innerWidth || q.bottom < 0 || q.top > innerHeight) continue;
      let w = m[0]; if (tt === 'uppercase') w = w.toUpperCase(); else if (tt === 'lowercase') w = w.toLowerCase();
      words.push({ w, x: q.left, y: q.top, h: q.height, wd: q.width });
      if (words.length > 4000) break;
    }
    if (words.length) ops.push({ ...base, t: 'text', words, font: font(cs), size: num(cs.fontSize), color: cs.color });
  };
  walk(document.documentElement, screenBox, 1, []);
  const cmp = (a, b) => { for (let k = 0; k < Math.min(a.length, b.length); k++) if (a[k] !== b[k]) return a[k] - b[k]; return a.length - b.length; };
  ops.sort((a, b) => cmp(a.key, b.key));
  return ops;
}
function rrect(c, x, y, w, h, rad) {
  c.beginPath();
  if (rad.some(v => v > 0) && c.roundRect) c.roundRect(x, y, w, h, rad.map(v => Math.min(v, w / 2, h / 2)));
  else c.rect(x, y, w, h);
}
async function svgImage(el, color) {
  const cl = el.cloneNode(true), r = el.getBoundingClientRect();
  cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); cl.setAttribute('width', r.width); cl.setAttribute('height', r.height);
  cl.style.color = color;
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl).replace(/currentColor/g, color));
  const img = new Image(); img.src = src;
  try { await img.decode(); return img; } catch { return null; }
}
function fitBox(r, sw, sh, fit) {   // where a picture of sw x sh lands in the box r (object-fit)
  if (fit === 'contain' || fit === 'cover') {
    const k = fit === 'contain' ? Math.min(r.width / sw, r.height / sh) : Math.max(r.width / sw, r.height / sh), w = sw * k, h = sh * k;
    return [r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h];
  }
  return [r.left, r.top, r.width, r.height];
}
async function paint(ops, k) {
  const out = document.createElement('canvas'); out.width = Math.round(innerWidth * k); out.height = Math.round(innerHeight * k);
  const c = out.getContext('2d'); c.scale(k, k);
  const bg = [document.body, document.documentElement].map(e => getComputedStyle(e).backgroundColor).find(b => !clear(b)) || '#fff';
  c.fillStyle = bg; c.fillRect(0, 0, innerWidth, innerHeight);
  for (const o of ops) if (o.t === 'svg') o.img = await svgImage(o.el, o.color);
  for (const o of ops) {
    c.save(); c.globalAlpha = o.alpha;
    c.beginPath(); c.rect(o.clip.x0, o.clip.y0, o.clip.x1 - o.clip.x0, o.clip.y1 - o.clip.y0); c.clip();
    try {
      const r = o.r;
      if (o.t === 'bg') { c.fillStyle = o.color; rrect(c, r.left, r.top, r.width, r.height, o.rad); c.fill(); }
      else if (o.t === 'border') {
        const same = o.bw.every(w => w === o.bw[0]) && o.bc.every(x => x === o.bc[0]);
        if (same) { const w = o.bw[0]; c.lineWidth = w; c.strokeStyle = o.bc[0]; rrect(c, r.left + w / 2, r.top + w / 2, r.width - w, r.height - w, o.rad.map(v => Math.max(0, v - w / 2))); c.stroke(); }
        else {
          const sides = [[r.left, r.top, r.width, o.bw[0]], [r.right - o.bw[1], r.top, o.bw[1], r.height], [r.left, r.bottom - o.bw[2], r.width, o.bw[2]], [r.left, r.top, o.bw[3], r.height]];
          sides.forEach((s, i) => { if (o.bw[i] > 0 && o.bs[i] !== 'none' && !clear(o.bc[i])) { c.fillStyle = o.bc[i]; c.fillRect(...s); } });
        }
      } else if (o.t === 'img') { c.drawImage(o.src, 0, 0, o.sw, o.sh, ...fitBox(r, o.sw, o.sh, o.fit)); }
      else if (o.t === 'svg' && o.img) { c.drawImage(o.img, r.left, r.top, r.width, r.height); }
      else if (o.t === 'text') {
        c.font = o.font; c.fillStyle = o.color; c.textBaseline = 'middle';
        for (const w of o.words) c.fillText(w.w, w.x, w.y + w.h / 2 + o.size * 0.04, w.wd + 2);
      } else if (o.t === 'field') {
        c.font = o.font; c.fillStyle = o.color; c.textBaseline = 'middle';
        c.beginPath(); c.rect(r.left + 1, r.top + 1, r.width - 2, r.height - 2); c.clip();
        if (o.center) { c.textAlign = 'left'; c.fillText(o.text, r.left + Math.max(o.pad, (r.width - c.measureText(o.text).width) / 2), r.top + r.height / 2); }
        else c.fillText(o.text, r.left + o.pad, r.top + Math.min(r.height / 2, 12));
      }
    } catch (e) { /* a picture that can't be drawn is left out */ }
    c.restore();
  }
  return out;
}
// the WebGL views are only readable in the frame that drew them: redraw them, then collect at once
function redraw() {
  try { if (typeof window.feedbackDraw === 'function') window.feedbackDraw(); } catch { }
  const V = window.__viewer, C = window.__cloud;
  try { if (C && C.on && C.drawNow) C.drawNow(); else if (V && V.draw) V.draw(); } catch { }
}
function shoot() {
  return new Promise((resolve, reject) => requestAnimationFrame(() => {
    try { redraw(); const ops = collect(); resolve(paint(ops, Math.min(clamp(devicePixelRatio || 1, 1, 2), 2400 / Math.max(innerWidth, innerHeight)))); }
    catch (e) { reject(e); }
  }));
}

// ---------------------------------------------------------------- the button
let btn = null;
// The previous small pill (icon + Feedback), right after the Robot360 bar (nav.js), outside its frame, on every page
// (docs/design/UI_SYSTEM.md; Hafiz 9 Dec: "the feedback button is on the top in one place then another at the bottom
// in wizard", 10 Dec: "keep the previous feedback button, just ensure it's in the same place across the pages"): the
// bar is top left on every page, away from the important buttons on the right. On a phone the bar folds (into the
// rail in the 360 view) and the pill shows its icon only. A page without the bar can still put an element marked
// data-feedback-slot where it wants the button; else it goes in the bottom left corner.
function mount() {
  const slot = document.querySelector('.r360bar [data-feedback-slot]') || document.querySelector('[data-feedback-slot]');
  btn = mk('button'); btn.type = 'button'; btn.id = 'fbBtn'; btn.title = 'Feedback: mark something on the screen and tell us about it (a problem, an idea or a question)';
  btn.setAttribute('data-feedback-ignore', '');
  btn.addEventListener('click', ev => { ev.stopPropagation(); start(); });
  shield(btn, true);
  const bar = slot && slot.closest('.r360bar'), navEl = bar && bar.querySelector('.r360nav');
  let light;
  if (navEl) light = navEl.classList.contains('light');
  else { const bg = getComputedStyle(document.body).backgroundColor, m = /(\d+)\D+(\d+)\D+(\d+)/.exec(bg) || [0, 0, 0, 0]; light = (0.3 * m[1] + 0.59 * m[2] + 0.11 * m[3]) > 140; }
  btn.className = 'fb-quiet ' + (slot ? 'fb-inline' : 'fb-bl') + (light ? ' fb-light' : ''); btn.innerHTML = `${ICON}<span class="fb-btn-lab">Feedback</span>`;
  if (slot) slot.replaceWith(btn); else document.body.append(btn);
  paintBtn();
}

// ---------------------------------------------------------------- leave the page as it is (Hafiz 9 Dec)
// Pressing Feedback, and everything done in its box, must not close or change what is open on the page (a menu, a
// list, a popover, a note being edited, measuring), so the picture shows it and it is still open afterwards:
//  - the pages close their menus on a press anywhere else (document 'pointerdown': tools.js, index.html, site.html):
//    presses on the button and in the box don't reach the page;
//  - a press on the button doesn't take the focus (a list that closes when its search field loses focus stays open),
//    and while the box is open the page doesn't hear its fields losing or getting the focus; the focus goes back
//    where it was when the box closes;
//  - keys typed in the box stay in the box (keys() below; Esc closes only the box).
const PRESS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick', 'contextmenu', 'wheel'];
function shield(el, keepFocus) {
  for (const t of PRESS) el.addEventListener(t, ev => {
    ev.stopPropagation();
    if (keepFocus && (t === 'pointerdown' || t === 'mousedown')) ev.preventDefault();   // the button doesn't take the focus
  });
}
let away = null;   // { el }: what had the focus when the box opened
function focusGuard(ev) {
  if (!away || ev.target === window || ev.target === document || (ov && ov.contains(ev.target))) return;
  ev.stopImmediatePropagation();   // the page's blur / focusout handlers (which close lists and editors) don't run
}
for (const t of ['blur', 'focusout', 'focus', 'focusin']) addEventListener(t, focusGuard, true);
addEventListener('keyup', ev => { if (ov) ev.stopPropagation(); }, true);

// ---------------------------------------------------------------- 1-2: the picture, then the box
let ov = null, shot = null, ctxAt = null;
let extras = [];   // pictures attached to this note: { src: JPEG data URL, from: 'file', name }
async function start() {
  if (draft) return resume();
  if (ov || away) return;
  away = { el: document.activeElement }; extras = [];
  btn.classList.add('on');
  await loadKept();
  try { shot = await shoot(); }
  catch (e) { console.warn('feedback picture failed', e); shot = null; }
  btn.classList.remove('on');
  ctxAt = context(null);
  ov = mk('div', 'fb-ov'); ov.setAttribute('data-feedback-ignore', '');
  shield(ov, false);
  ov.tabIndex = -1;
  document.body.append(ov);
  if (!shot) return form(null, null);
  choose();
}
function close() {
  closeLb(); if (ov) ov.remove(); ov = null; shot = null; extras = []; removeEventListener('keydown', keys, true);
  draft = null; paintBtn();
  const el = away && away.el;   // the focus back where it was, the page not told it ever left (not to the button)
  try { if (el && el !== document.body && el !== btn && el.isConnected && el.focus) el.focus({ preventScroll: true }); } catch { }
  away = null;
}
function keys(ev) {
  if (!ov) return;
  if (lb) {   // the picture shown large: Esc closes just it, arrows step through the item's pictures
    if (ev.key === 'Escape') closeLb(); else if (ev.key === 'ArrowLeft') lb._step(-1); else if (ev.key === 'ArrowRight') lb._step(1);
    if (/^(Escape|Arrow)/.test(ev.key)) ev.preventDefault(); ev.stopPropagation(); return;
  }
  const opened = ov.querySelector('.fb-list .fb-detail');
  if (ev.key === 'Escape' && opened) { ev.preventDefault(); ev.stopPropagation(); opened.parentNode.querySelector('.fb-allsent').click(); return; }   // an opened item: back to the list
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); return; }
  if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { const s = ov.querySelector('.fb-send'); if (s && !s.disabled) { ev.preventDefault(); s.click(); } }
  ev.stopPropagation();   // the page's own keys (Space, N, D…) stay off while this is open
}
// The marking bar (Hafiz 9 Dec: icons like the Robot360 bar, after a snipping tool): what a drag does, then the
// note, then the way out. Hover (or a long press) names each one; the hint under the bar says what to do now.
//   ▭ Snip        drag a box around what you mean: the note opens with it (the default)
//   ▭+ Add        keep each box you drag (or the whole screen) for one note, and stay here: snip more, or close and
//                 press Feedback on another page (wizard, site, 360, compare) to add from there. Stays on while snips
//                 are kept. The count shows on it and on the Feedback button.
//   🖥 Whole      the whole screen (kept, with Add on)
//   ✎ Note (n)    with snips kept: write the note now, every kept snip goes with it
//   × Close       (Esc)         🕘 Sent earlier, right-most (Hafiz 9 Dec)
const BI = {
  snip: '<rect x="4" y="5" width="16" height="14" rx="1.5" stroke-dasharray="3.2 2.4"/>',
  add: '<rect x="3" y="7" width="13" height="13" rx="1.5" stroke-dasharray="3 2.3"/><path d="M19.5 2.5v7M16 6h7"/>',
  whole: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  note: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  earlier: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v5h5"/><path d="M12 7.5V12l3 2"/>',
};
const bsvg = k => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${BI[k]}</svg>`;
function barBtn(cls, icon, tip, label) {
  const b = mk('button', 'fb-ib ' + cls); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', tip.split(':')[0]);
  b.innerHTML = bsvg(icon) + (label ? `<span class="fb-iblab">${label}</span>` : '');
  return b;
}
let addOn = false;   // + is on: boxes are kept, not opened in the note
function choose() {
  ov.replaceChildren(); ov.className = 'fb-ov fb-choose';
  addEventListener('keydown', keys, true);
  // its own layer, so the drag (pointer capture) ends with this step and never catches the note box's clicks
  const stage = mk('div', 'fb-stage'); ov.append(stage);
  const pic = mk('img', 'fb-shot'); pic.src = shot.toDataURL('image/jpeg', 0.9); pic.draggable = false; stage.append(pic);
  const dim = mk('div', 'fb-dim'), sel = mk('div', 'fb-sel'); sel.hidden = true; stage.append(dim, sel);
  const top = mk('div', 'fb-bartop'), bar = mk('div', 'fb-bar'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Feedback');
  const snip = barBtn('fb-snip', 'snip', 'Snip: drag a box around what you mean, then write the note');
  const add = barBtn('fb-add', 'add', `Add: keep each box you drag for one note (at most ${MAX_EXTRA}). Snip more here, or close and press Feedback on another page to add from there`);
  const whole = barBtn('fb-whole', 'whole', 'Whole screen');
  const note = barBtn('fb-notego', 'note', 'Write the note now, with every snip you kept', 'Note');
  const cancel = barBtn('fb-cancel', 'close', 'Close (Esc): snips you kept stay kept');
  const earlier = barBtn('fb-earlier', 'earlier', 'Sent earlier: what was sent from here, with the answers; edit or delete one');   // right-most (Hafiz 9 Dec)
  const badge = mk('span', 'fb-badge'); add.append(badge);
  const sep = () => mk('span', 'fb-sep');
  const noteSep = sep();   // shown with Note only: no empty gap between two dividers while nothing is kept
  bar.append(snip, add, whole, noteSep, note, sep(), cancel, earlier);
  const hint = mk('div', 'fb-hint');
  const tray = mk('div', 'fb-tray');   // the kept snips, small, under the bar
  top.append(bar, hint, tray); ov.append(top);
  const paint = () => {
    const n = kept.length;
    snip.classList.toggle('cur', !addOn); add.classList.toggle('cur', addOn);
    badge.textContent = n || ''; badge.hidden = !n;
    note.hidden = !n; noteSep.hidden = !n; note.querySelector('.fb-iblab').textContent = `Note (${n})`;
    hint.textContent = addOn ? (n ? `${n} kept · drag to keep another, or open another page and press Feedback · Note when done` : 'Drag a box to keep it · snip more here or on other pages · then Note')
      : 'Drag around what you mean';
    tray.replaceChildren(...kept.map(s => {
      const t = mk('div', 'fb-kept'), im = mk('img'); im.src = `${API}/kept/${s.id}.jpg`; im.alt = 'Kept snip'; im.title = `Kept from ${s.page || 'a page'}${s.where && s.where !== s.page ? ' · ' + s.where : ''}`;
      const x = mk('button', 'fb-extra-x', '×'); x.type = 'button'; x.title = 'Drop this snip';
      x.onclick = async () => { await dropKept(s.id); paint(); };
      t.append(im, x, capInput(s.caption, 'Caption', v => captionKeptLater(s.id, v))); return t;
    }));
    tray.hidden = !n;
  };
  snip.onclick = () => { addOn = false; paint(); };
  add.onclick = () => { addOn = !addOn; paint(); };
  whole.onclick = () => (addOn ? keep(null) : form(null));
  note.onclick = () => form(null, { keptOnly: true });
  cancel.onclick = close; earlier.onclick = sentEarlier;
  async function keep(b) {
    if (kept.length >= MAX_EXTRA) { hint.textContent = `${MAX_EXTRA} snips kept, the most for one note: press Note to write it`; hint.classList.add('err'); return; }
    hint.classList.remove('err'); hint.textContent = 'Keeping…';
    try { await keepSnip(crop(b), b); add.classList.add('flash'); setTimeout(() => add.classList.remove('flash'), 500); }
    catch (e) { hint.textContent = 'Not kept: ' + e.message; hint.classList.add('err'); return; }
    sel.hidden = true; dim.classList.remove('cut'); paint();
  }
  let p0 = null;
  const pt = ev => ({ x: clamp(ev.clientX, 0, innerWidth), y: clamp(ev.clientY, 0, innerHeight) });
  const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const show = b => { sel.hidden = false; Object.assign(sel.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); dim.classList.add('cut'); };
  stage.addEventListener('pointerdown', ev => { ev.preventDefault(); p0 = pt(ev); try { stage.setPointerCapture(ev.pointerId); } catch { } top.classList.add('away'); });
  stage.addEventListener('pointermove', ev => { if (p0) show(boxOf(p0, pt(ev))); });
  stage.addEventListener('pointerup', ev => {
    if (!p0) return; const b = boxOf(p0, pt(ev)); p0 = null; top.classList.remove('away');
    if (b.w < 12 || b.h < 12) { sel.hidden = true; dim.classList.remove('cut'); return; }
    if (addOn) { keep(b); return; }
    setTimeout(() => form(b));   // after this pointer's click has gone to the stage
  });
  stage.addEventListener('pointercancel', () => { p0 = null; top.classList.remove('away'); });
  paint();
  ov.focus();
}
// ---------------------------------------------------------------- snips kept with + (feedback-store.mjs: on this PC)
let kept = [];   // [{ id: 'k1', page, where, link, at }]
async function loadKept() {
  try { const r = await fetch(API + '/kept', { cache: 'no-store' }); const j = await r.json(); kept = r.ok && Array.isArray(j.kept) ? j.kept : []; }
  catch { kept = []; }
  if (kept.length) addOn = true;   // still collecting: + stays on until the note is sent
  paintBtn(); return kept;
}
async function keepSnip(src, b) {
  const c = ctxAt || context(null);
  const region = b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : { whole: true, w: innerWidth, h: innerHeight };
  // the page as it was when Feedback was pressed (view, mode, open menus, device, errors): stored, not shown
  const info = { page: c.page, where: c.where, link: c.link || c.url, region: b ? `${region.w}x${region.h}` : 'whole screen', context: { ...c, region } };
  const r = await fetch(API + '/kept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: src, info }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
  kept = j.kept; paintBtn();
}
const capTimers = {};
function captionKeptLater(id, caption) {   // typed under a kept snip: saved with it (on this PC) after a pause
  const k = kept.find(q => q.id === id); if (k) k.caption = caption;
  clearTimeout(capTimers[id]);
  capTimers[id] = setTimeout(() => fetch(`${API}/kept/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caption }) }).catch(() => { }), 400);
}
const capInput = (value, ph, onInput) => {   // a one-line caption under a picture
  const i = mk('input', 'fb-cap'); i.type = 'text'; i.maxLength = 300; i.placeholder = ph; i.value = value || ''; i.autocomplete = 'off';
  i.title = 'A caption for this picture: what to change here'; i.oninput = () => onInput(i.value); return i;
};
async function dropKept(id) {
  try { const r = await fetch(API + '/kept' + (id ? '/' + id : ''), { method: 'DELETE' }); const j = await r.json(); if (r.ok) kept = j.kept || []; } catch { }
  if (!kept.length) addOn = false;
  paintBtn();
}
async function keptJpeg(s) {   // a kept snip as a data URL, to go with the note
  const r = await fetch(`${API}/kept/${s.id}.jpg`, { cache: 'no-store' }); if (!r.ok) throw new Error('snip ' + s.id + ' is gone');
  const b = await r.blob(); return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
}
function paintBtn() {   // the count of kept snips on the Feedback button; "draft" while a note is hidden
  if (!btn) return;
  btn.classList.toggle('fb-draft', !!draft);
  const lab = btn.querySelector('.fb-btn-lab'); if (lab) lab.textContent = draft ? 'Feedback · draft' : 'Feedback';
  btn.title = draft ? 'Your note is kept: press to carry on writing it' : 'Feedback: mark something on the screen and tell us about it (a problem, an idea or a question)';
  let b = btn.querySelector('.fb-btnbadge');
  if (!kept.length) { if (b) b.remove(); return; }
  if (!b) { b = mk('span', 'fb-btnbadge'); btn.append(b); }
  b.textContent = kept.length; b.title = `${kept.length} snip${kept.length > 1 ? 's' : ''} kept for your next note`;
}
// "Sent earlier" from the bar: the list on its own, Back returns to marking
function sentEarlier() {
  ov.replaceChildren(); ov.className = 'fb-ov fb-formwrap';
  const card = mk('div', 'fb-card fb-earliercard'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Feedback sent earlier');
  const head = mk('div', 'fb-head'); head.append(mk('b', '', 'Sent earlier'), mk('span', 'fb-where', 'from this computer, with the answers'));
  const x = mk('button', 'fb-x', '×'); x.type = 'button'; x.title = 'Close (Esc)'; x.onclick = close; head.append(x);
  const list = mk('div', 'fb-list');
  const foot = mk('div', 'fb-foot'), back = mk('button', 'fb-b fb-back', '‹ Back to marking'); back.type = 'button';
  back.onclick = () => (shot ? choose() : form(null)); foot.append(back);
  card.append(head, list, foot); ov.append(card); loadList(list); back.focus();
}
function crop(b) {   // the box (CSS px) out of the screen picture, at most MAX_SIDE across
  const k = shot.width / innerWidth, s = b || { x: 0, y: 0, w: innerWidth, h: innerHeight };
  const sw = s.w * k, sh = s.h * k, f = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * f)); c.height = Math.max(1, Math.round(sh * f));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(shot, s.x * k, s.y * k, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// ---------------------------------------------------------------- the highlighter (Hafiz 9 Dec)
// Draw on the marked picture with a see-through pen (finger or mouse): red, yellow or blue (Hafiz 9 Dec: red first);
// Undo takes back the last line, Clear all. Lines are kept as points from 0 to 1 across the picture, so they land in
// the same place on the full-size JPEG sent.
const INKS = [['red', 'rgba(255,40,40,0.6)'], ['yellow', 'rgba(255,221,0,0.5)'], ['blue', 'rgba(40,140,255,0.55)']];
let inkNow = 0;   // the colour stays chosen for the next feedback on this page
function highlighter(src) {
  const el = mk('div', 'fb-inkwrap'), box = mk('div', 'fb-prevbox'), im = mk('img', 'fb-prev'), cv = mk('canvas', 'fb-ink');
  im.src = src; im.alt = 'The part of the screen you marked'; im.draggable = false;
  box.append(im, cv);
  const tools = mk('div', 'fb-inktools');
  const hint = mk('span', 'fb-dimtext', 'Draw on the picture to highlight');
  const undo = mk('button', 'fb-b fb-small', 'Undo'), clr = mk('button', 'fb-b fb-small', 'Clear');
  undo.type = clr.type = 'button';
  const pens = INKS.map(([name, col], i) => { const b = mk('button', 'fb-pen' + (i === inkNow ? ' on' : '')); b.type = 'button'; b.title = `${name[0].toUpperCase() + name.slice(1)} pen`; b.setAttribute('aria-label', b.title); b.style.background = col.replace(/[\d.]+\)$/, '1)');
    b.onclick = () => { inkNow = i; pens.forEach((p, k) => p.classList.toggle('on', k === i)); }; return b; });
  tools.append(...pens, hint, mk('span', 'fb-grow'), undo, clr);
  el.append(box, tools);
  const lines = []; let cur = null;
  const width = (w, h) => Math.max(6, Math.min(w, h) * 0.035);   // a highlighter, not a pen
  function stroke(c, w, h, L) {
    if (!L.pts.length) return;
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = INKS[L.ink][1]; c.lineWidth = width(w, h);
    const P = L.pts; c.beginPath(); c.moveTo(P[0][0] * w, P[0][1] * h);
    if (P.length === 1) c.lineTo(P[0][0] * w + 0.1, P[0][1] * h);   // a dot
    for (const p of P.slice(1)) c.lineTo(p[0] * w, p[1] * h);
    c.stroke();   // one stroke per line: it doesn't darken where it crosses itself
  }
  function paint() {
    const r = im.getBoundingClientRect(), k = devicePixelRatio || 1;
    if (!r.width) return;
    cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    const c = cv.getContext('2d'); c.scale(k, k);
    for (const L of lines) stroke(c, r.width, r.height, L);
    undo.disabled = clr.disabled = !lines.length;
  }
  im.addEventListener('load', paint); new ResizeObserver(paint).observe(im);
  const at = ev => { const r = im.getBoundingClientRect(); return [clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)]; };
  cv.addEventListener('pointerdown', ev => { ev.preventDefault(); cv.setPointerCapture(ev.pointerId); cur = { ink: inkNow, pts: [at(ev)] }; lines.push(cur); paint(); });
  cv.addEventListener('pointermove', ev => { if (!cur) return; const p = at(ev), q = cur.pts[cur.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.003) { cur.pts.push(p); paint(); } });
  const end = () => { cur = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  undo.onclick = () => { lines.pop(); paint(); };
  clr.onclick = () => { lines.length = 0; paint(); };
  paint();
  return {
    el, count: () => lines.length,
    async merged() {   // the picture with the lines drawn in, as the JPEG to send
      if (!lines.length) return src;
      if (!im.complete) await im.decode().catch(() => { });
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      for (const L of lines) stroke(g, c.width, c.height, L);
      return c.toDataURL('image/jpeg', 0.85);
    },
  };
}

// ---------------------------------------------------------------- hide the note and come back to it
// (Hafiz 10 Dec: "hide [the] ongoing write up so [you] can continue it where [you] left off", after playing or moving to
// other places to confirm). Hide takes the box off the screen as it is: the note, kind, name, picture, highlights and
// added pictures stay. The page works as usual (play, move, measure: its keys and focus are its own again). The
// Feedback button shows "draft"; pressing it brings the box back, the cursor at the end of the note. Leaving the page
// with a written draft asks first (the draft lives in this page only). × or Esc in the box still throws it away.
let draft = null;   // the hidden box: { ov, focus }
const toast = t => { const e = mk('div', 'fb-toast', t); e.setAttribute('data-feedback-ignore', ''); document.body.append(e); setTimeout(() => e.classList.add('out'), 2600); setTimeout(() => e.remove(), 3200); };
function hide() {
  if (!ov || draft) return;
  closeLb();
  draft = { ov, focus: ov.querySelector('.fb-note') }; ov.remove(); ov = null; removeEventListener('keydown', keys, true);
  const el = away && away.el; away = null;   // the page has its focus and keys again
  try { if (el && el !== document.body && el !== btn && el.isConnected && el.focus) el.focus({ preventScroll: true }); } catch { }
  paintBtn(); toast('Note kept. Use the page, then press Feedback to carry on.');
}
function resume() {
  if (!draft || ov) return;
  away = { el: document.activeElement };
  ov = draft.ov; const ta = draft.focus; draft = null;
  document.body.append(ov); addEventListener('keydown', keys, true); paintBtn();
  if (ta) setTimeout(() => { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; }, 30);
}
addEventListener('beforeunload', ev => {   // a written draft is not lost by a stray link: the browser asks first
  const ta = draft && draft.focus; if (!ta || !ta.value.trim()) return;
  ev.preventDefault(); ev.returnValue = '';
});

// ---------------------------------------------------------------- 3-4: the note, then send
// opt.keptOnly: from Note on the bar: no box marked here, the kept snips are the pictures
function form(b, opt = {}) {
  addEventListener('keydown', keys, true);
  const region = opt.keptOnly ? { none: true, kept: kept.length } : b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : { whole: true, w: innerWidth, h: innerHeight };
  const image = shot && !opt.keptOnly ? crop(b) : null;
  ov.replaceChildren(); ov.className = 'fb-ov fb-formwrap';
  const card = mk('div', 'fb-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Feedback');
  const head = mk('div', 'fb-head'); head.append(mk('b', '', 'Feedback'), mk('span', 'fb-where', ctxAt.where || ctxAt.page));
  const hb = mk('button', 'fb-hide', 'Hide'); hb.type = 'button'; hb.title = 'Hide this box and keep your note: play, move or look around, then press Feedback to carry on';
  hb.onclick = hide;
  const x = mk('button', 'fb-x', '×'); x.type = 'button'; x.title = 'Cancel: throw this note away (Esc)'; x.onclick = close; head.append(hb, x);
  card.append(head);
  const body = mk('div', 'fb-body');
  const ink = image ? highlighter(image) : null;
  if (ink) body.append(ink.el);
  // a caption for the marked picture, when the note has more than one picture (Hafiz 10 Dec: one note, several places)
  let imageCaption = '';
  const mainCap = image ? capInput('', 'Caption for this picture (optional)', v => { imageCaption = v; }) : null;
  if (mainCap) { mainCap.classList.add('fb-maincap'); body.append(mainCap); }
  else if (!opt.keptOnly) body.append(mk('div', 'fb-noshot', 'The screen picture could not be taken on this browser: the note and where you were are still sent.'));
  let kind = 'problem';
  const kinds = mk('div', 'fb-kinds');
  for (const [k, label] of KINDS) {
    const kb = mk('button', 'fb-kind' + (k === kind ? ' on' : ''), label); kb.type = 'button';
    kb.onclick = () => { kind = k; for (const e of kinds.children) e.classList.toggle('on', e === kb); ta.placeholder = PH[k]; };
    kinds.append(kb);
  }
  const PH = { problem: 'What is wrong? What did you expect to see?', idea: 'What would make this better?', question: 'What would you like to know?' };
  const ta = mk('textarea', 'fb-note'); ta.rows = 4; ta.maxLength = 4000; ta.placeholder = PH[kind];
  const name = mk('input', 'fb-name'); name.type = 'text'; name.maxLength = 80; name.placeholder = 'Your name (optional)'; name.autocomplete = 'off';
  const msg = mk('div', 'fb-msg');
  // pictures from this device (Hafiz 9 Dec: Attach image is enough; no extra screen picture from inside the box)
  const more = mk('div', 'fb-more'), thumbs = mk('div', 'fb-extras');
  const file = mk('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true; file.hidden = true; file.className = 'fb-file';
  const attach = mk('button', 'fb-b fb-small fb-attach', 'Attach image'); attach.type = 'button'; attach.title = 'Add pictures from this device (at most ' + MAX_EXTRA + ')';
  attach.onclick = () => file.click();
  const say = (t, err) => { msg.className = 'fb-msg' + (err ? ' err' : ''); msg.textContent = t; };
  // the snips kept with + (here or on other pages) go with this note, before any attached image
  if (kept.length) {
    const ks = kept.slice(0, MAX_EXTRA);
    Promise.all(ks.map(k => keptJpeg(k).then(src => ({ src, from: 'snip', page: k.page, where: k.where, link: k.link, name: `snip from ${k.page || 'a page'}`, kid: k.id, caption: k.caption || '', context: k.context })).catch(() => null)))
      .then(list => { extras = [...list.filter(Boolean), ...extras].slice(0, MAX_EXTRA); paintExtras(); });
  }
  file.onchange = async () => {
    const fs = [...file.files]; file.value = '';
    for (const f of fs) {
      if (extras.length >= MAX_EXTRA) { say(`At most ${MAX_EXTRA} added pictures.`, true); break; }
      try { extras.push({ src: await fileJpeg(f), from: 'file', name: f.name.slice(0, 120) }); say(''); }
      catch { say(`${f.name} could not be read as a picture.`, true); }
    }
    paintExtras();
  };
  function paintExtras() {
    thumbs.replaceChildren(...extras.map((e, i) => {
      const t = mk('div', 'fb-extra' + (e.kid ? ' fb-extra-snip' : '')), im = mk('img'); im.src = e.src; im.alt = e.name || 'Attached picture';
      im.title = e.kid ? `Snip kept on ${e.page || 'a page'}${e.where && e.where !== e.page ? ' · ' + e.where : ''}` : e.name || '';
      const rm = mk('button', 'fb-extra-x', '×'); rm.type = 'button'; rm.title = e.kid ? 'Drop this snip' : 'Remove this picture';
      rm.onclick = () => { extras.splice(i, 1); if (e.kid) dropKept(e.kid); paintExtras(); };
      t.append(im, rm); if (e.kid) t.append(mk('span', 'fb-extra-from', e.page || 'snip'));
      t.append(capInput(e.caption, 'Caption', v => { e.caption = v; if (e.kid) captionKeptLater(e.kid, v); }));
      return t;
    }));
    if (mainCap) mainCap.hidden = !extras.length;
    thumbs.hidden = !extras.length;
    attach.disabled = extras.length >= MAX_EXTRA;
  }
  more.append(attach, file);
  body.append(kinds, ta, name, more, thumbs, msg);
  paintExtras();
  card.append(body);
  const foot = mk('div', 'fb-foot');
  const earlier = mk('button', 'fb-b fb-link', 'Sent earlier'); earlier.type = 'button';
  const retake = mk('button', 'fb-b', b ? 'Mark again' : 'Mark a part'); retake.type = 'button';
  const send = mk('button', 'fb-b fb-prim fb-send', 'Send'); send.type = 'button';
  retake.onclick = () => (shot ? choose() : close());
  if (!shot) retake.hidden = true;
  foot.append(earlier, mk('span', 'fb-grow'), retake, send);
  card.append(foot);
  const list = mk('div', 'fb-list'); list.hidden = true; card.append(list);
  earlier.onclick = () => { list.hidden = !list.hidden; earlier.classList.toggle('on', !list.hidden); if (!list.hidden) loadList(list); };
  ov.append(card);
  setTimeout(() => ta.focus(), 30);
  send.onclick = async () => {
    const note = ta.value.trim();
    if (!note) { msg.className = 'fb-msg err'; msg.textContent = 'Write a few words first: what you see, and what you expected.'; ta.focus(); return; }
    if (!image && !extras.length && opt.keptOnly) { msg.className = 'fb-msg err'; msg.textContent = 'The kept snips are still loading.'; return; }
    send.disabled = true; send.textContent = 'Sending…'; msg.className = 'fb-msg'; msg.textContent = '';
    const item = { note, kind, name: name.value.trim(), context: { ...ctxAt, region, highlights: ink ? ink.count() : 0, added: extras.map(e => ({ from: e.from, name: e.name, page: e.page, where: e.where, link: e.link, caption: e.caption || '', context: e.context })) }, image: ink ? await ink.merged() : image,
      imageCaption: mainCap && !mainCap.hidden ? imageCaption.trim() : '',
      attachments: extras.map(e => e.src) };
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
      if (extras.some(e => e.kid)) await dropKept(null);   // sent: the kept snips are on the item now
      done(j.id);
    } catch (e) {
      send.disabled = false; send.textContent = 'Send';
      msg.className = 'fb-msg err'; msg.textContent = `Not sent: ${e.message}. `;
      const dl = mk('button', 'fb-b fb-link', 'Save it to this device instead'); dl.type = 'button';
      dl.onclick = () => { const a = mk('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(item, null, 1)], { type: 'application/json' })); a.download = `feedback_${Date.now()}.json`; document.body.append(a); a.click(); a.remove(); };
      msg.append(dl);
    }
  };
}
function done(id) {
  const card = ov && ov.querySelector('.fb-card'); if (!card) return;
  card.querySelector('.fb-body').replaceChildren(mk('div', 'fb-thanks', 'Thank you, it is saved.'), mk('div', 'fb-dimtext', `We will look at it and answer here, under "Sent earlier" (${id}).`));
  const foot = card.querySelector('.fb-foot'); foot.querySelector('.fb-send').remove(); const rt = foot.querySelector('.fb-b:not(.fb-link)'); if (rt) rt.remove();
  const ok = mk('button', 'fb-b fb-prim', 'Close'); ok.type = 'button'; ok.onclick = close; foot.append(ok); ok.focus();
}
// a picture from this device as a JPEG, at most MAX_SIDE across (PNG, WebP, GIF, JPEG: what the browser can open)
async function fileJpeg(f) {
  const url = URL.createObjectURL(f);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}
const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
// "Sent earlier" (Hafiz 9 Dec): a click on a picture shows it large (the marked part, then any added pictures: arrows or
// ‹ › to step, Esc or a click beside it to close); a click on an item opens it: the whole note, every picture and the
// whole answer, "‹ All sent" back to the list. In the list long notes and answers are cut to a few lines.
async function loadList(list) {
  list.replaceChildren(mk('div', 'fb-dimtext', 'Loading…'));
  try {
    const r = await fetch(API, { cache: 'no-store' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
    list._items = j.items; showList(list);
  } catch (e) { list.replaceChildren(mk('div', 'fb-msg err', 'Could not load the list: ' + e.message)); }
}
// the item's pictures by name (an edited item's numbers can have gaps); an older server sends only counts
const picWhat = (it, n, i) => { const f = (it.picInfo || {})[n] || {}; return f.from === 'snip' ? `snip from ${f.page || 'another page'}` : f.name ? `attached: ${f.name}` : `added picture ${i}`; };
const picsOf = it => Array.isArray(it.pics)
  ? it.pics.map((n, i) => ({ name: n, src: `${API}/${n}`, caption: (it.captions || {})[n] || '', what: n === it.imageName ? 'the marked part of the screen' : picWhat(it, n, it.imageName ? i : i + 1) }))
  : [...(it.image ? [{ name: it.id + '.jpg', src: `${API}/${it.id}.jpg`, what: 'the marked part of the screen' }] : []),
    ...Array.from({ length: it.attachments || 0 }, (_, i) => ({ name: `${it.id}.a${i + 1}.jpg`, src: `${API}/${it.id}.a${i + 1}.jpg`, what: `added picture ${i + 1}` }))];
const stPill = it => { const st = mk('span', 'fb-st st-' + it.status, it.status === 'open' ? 'waiting' : it.status.replace('-', ' ')); st.title = it.statusText || ''; return st; };
function showList(list) {
  const items = list._items || []; list._open = null;
  list.replaceChildren();
  if (!items.length) { list.append(mk('div', 'fb-dimtext', 'Nothing sent yet.')); return; }
  const open = items.filter(i => i.status === 'open').length;
  list.append(mk('div', 'fb-dimtext', `${items.length} sent · ${open} waiting for an answer · ${items.length - open} answered · click one to read all of it`));
  for (const it of items) {
    const row = mk('div', 'fb-item ' + (it.status === 'open' ? 'open' : 'answered'));
    row.tabIndex = 0; row.setAttribute('role', 'button'); row.title = 'Open: the whole note, the pictures and the answer'; row.dataset.id = it.id;
    const pics = picsOf(it);
    if (it.image) {
      const im = mk('img', 'fb-thumb'); im.loading = 'lazy'; im.src = pics[0].src; im.alt = 'Picture (click to see it large)'; im.title = 'See it large';
      im.onclick = e => { e.stopPropagation(); lightbox(pics, 0); }; row.append(im);
    }
    const tx = mk('div', 'fb-itx');
    const top = mk('div', 'fb-itop'); top.append(stPill(it), mk('span', 'fb-dimtext', `${when(it.created)}${it.name ? ' · ' + it.name : ''}${it.page ? ' · ' + it.page : ''}${it.edited ? ' · edited' : ''}`), mk('span', 'fb-grow'), mk('span', 'fb-openhint', 'Open ›'));
    tx.append(top, mk('div', 'fb-inote fb-clamp', it.note));
    if (it.attachments) tx.append(mk('div', 'fb-dimtext', `+ ${it.attachments} more picture${it.attachments > 1 ? 's' : ''}`));
    if (it.answer && it.answer.earlier) tx.append(mk('div', 'fb-dimtext', 'Edited after the answer: waiting for a new one'));
    if (it.answer && it.answer.reply) { const a = mk('div', 'fb-answer fb-clamp'); a.append(mk('b', '', 'Answer: '), document.createTextNode(it.answer.reply)); tx.append(a); }
    row.append(tx); list.append(row);
    row.onclick = () => showItem(list, it);
    row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showItem(list, it); } };
  }
  if (list._scroll) { list.scrollTop = list._scroll; list._scroll = 0; }
}
function showItem(list, it) {
  list._scroll = list.scrollTop; list._open = it.id;
  const back = mk('button', 'fb-b fb-link fb-allsent', '‹ All sent'); back.type = 'button'; back.onclick = () => showList(list);
  const d = mk('div', 'fb-detail');
  const top = mk('div', 'fb-itop'); top.append(stPill(it), mk('span', 'fb-dimtext', `${it.statusText ? it.statusText + ' · ' : ''}sent ${when(it.created)}${it.name ? ' by ' + it.name : ''}${it.edited ? ' · edited ' + when(it.edited) : ''}`));
  d.append(top);
  if (it.page || it.where) d.append(mk('div', 'fb-dimtext', [it.page, it.where].filter(Boolean).join(' · ')));
  d.append(mk('div', 'fb-dnote', it.note || '(no note)'));
  const pics = picsOf(it);
  if (pics.length) {
    const g = mk('div', 'fb-dpics');
    pics.forEach((p, i) => {
      const im = mk('img', i === 0 && it.image ? 'fb-dpic fb-dmain' : 'fb-dpic'); im.src = p.src; im.alt = p.caption || p.what; im.title = `${p.what[0].toUpperCase() + p.what.slice(1)}: click to see it large`; im.onclick = () => lightbox(pics, i);
      if (!p.caption) { g.append(im); return; }
      const f = mk('figure', 'fb-dfig' + (i === 0 && it.image ? ' fb-dmainfig' : '')); f.append(im, mk('figcaption', 'fb-dcap', p.caption)); g.append(f);
    });
    d.append(g);
  }
  if (it.answer && it.answer.reply) {
    const a = mk('div', 'fb-answer fb-danswer'); a.append(mk('b', '', `${it.answer.earlier ? 'Answer before your edit' : 'Answer'}${it.answer.at ? ' (' + when(it.answer.at) + ')' : ''}: `), document.createTextNode(it.answer.reply)); d.append(a);
    if (it.answer.earlier) d.append(mk('div', 'fb-dimtext', 'You edited it after this answer, so it waits for a new one.'));
  } else d.append(mk('div', 'fb-dimtext', 'No answer yet.'));
  // Edit or delete it (Hafiz 9 Dec)
  const acts = mk('div', 'fb-acts'), edit = mk('button', 'fb-b fb-small fb-edit', 'Edit'), del = mk('button', 'fb-b fb-small fb-del', 'Delete');
  edit.type = del.type = 'button'; edit.title = 'Change the note or its pictures'; del.title = 'Delete this item';
  edit.onclick = () => editItem(list, it);
  del.onclick = () => {
    const ask = mk('div', 'fb-ask'), yes = mk('button', 'fb-b fb-small fb-delyes', 'Delete it'), no = mk('button', 'fb-b fb-small', 'Keep it');
    yes.type = no.type = 'button';
    ask.append(mk('span', '', 'Delete this item, its note and pictures?'), yes, no); acts.replaceWith(ask); no.focus();
    no.onclick = () => ask.replaceWith(acts);
    yes.onclick = async () => {
      yes.disabled = true; yes.textContent = 'Deleting…';
      try { const r = await fetch(`${API}/${it.id}`, { method: 'DELETE' }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status);
        list._items = (list._items || []).filter(x => x.id !== it.id); list._scroll = 0; showList(list);
        list.prepend(mk('div', 'fb-msg fb-gone', 'Deleted.'));
      } catch (e) { yes.disabled = false; yes.textContent = 'Delete it'; ask.append(mk('div', 'fb-msg err', 'Not deleted: ' + e.message)); }
    };
  };
  acts.append(edit, del); d.append(acts);
  d.append(mk('div', 'fb-dimtext fb-did', it.id));
  list.replaceChildren(back, d); list.scrollTop = 0; back.focus();
}
// Edit a sent item: what kind, the note, the name, pictures off (×) and on (Attach image, kept snips). Save writes a
// new version; the one before stays in feedback/history (feedback-store.mjs editFeedback).
function editItem(list, it) {
  const d = mk('div', 'fb-detail fb-editing');
  const cancel = mk('button', 'fb-b fb-link fb-allsent', '‹ Back without saving'); cancel.type = 'button'; cancel.onclick = () => showItem(list, it);
  let kind = it.kind || 'problem';
  const kinds = mk('div', 'fb-kinds');
  for (const [k, label] of KINDS) {
    const kb = mk('button', 'fb-kind' + (k === kind ? ' on' : ''), label); kb.type = 'button';
    kb.onclick = () => { kind = k; for (const e of kinds.children) e.classList.toggle('on', e === kb); };
    kinds.append(kb);
  }
  const ta = mk('textarea', 'fb-note fb-editnote'); ta.rows = 5; ta.maxLength = 4000; ta.value = it.note || '';
  const name = mk('input', 'fb-name'); name.type = 'text'; name.maxLength = 80; name.placeholder = 'Your name (optional)'; name.autocomplete = 'off'; name.value = it.name || '';
  const pics = picsOf(it), off = new Set(), adds = [];   // adds: { src, from, name, page, where, link, kid, caption, context }
  const caps = Object.fromEntries(pics.map(p => [p.name, p.caption || '']));   // captions, changed here
  const grid = mk('div', 'fb-extras fb-editpics'), msg = mk('div', 'fb-msg');
  const say = (t, err) => { msg.className = 'fb-msg' + (err ? ' err' : ''); msg.textContent = t; };
  const nExtra = () => pics.filter(p => p.name !== it.imageName && !off.has(p.name)).length + adds.length;
  const file = mk('input'); file.type = 'file'; file.accept = 'image/*'; file.multiple = true; file.hidden = true;
  const attach = mk('button', 'fb-b fb-small fb-attach', 'Attach image'); attach.type = 'button'; attach.onclick = () => file.click();
  const addKept = mk('button', 'fb-b fb-small fb-addkept'); addKept.type = 'button';
  function paint() {
    grid.replaceChildren(...pics.map(p => {
      const t = mk('div', 'fb-extra' + (off.has(p.name) ? ' fb-off' : '')), im = mk('img'); im.src = p.src; im.alt = p.what; im.title = p.what;
      const x = mk('button', 'fb-extra-x', off.has(p.name) ? '↺' : '×'); x.type = 'button'; x.title = off.has(p.name) ? 'Keep this picture after all' : 'Take this picture off';
      x.onclick = () => { if (off.has(p.name)) off.delete(p.name); else off.add(p.name); paint(); };
      t.append(im, x); if (!off.has(p.name)) t.append(capInput(caps[p.name], 'Caption', v => { caps[p.name] = v; })); return t;
    }), ...adds.map((a, i) => {
      const t = mk('div', 'fb-extra fb-new'), im = mk('img'); im.src = a.src; im.alt = a.name; im.title = a.name + ' (new)';
      const x = mk('button', 'fb-extra-x', '×'); x.type = 'button'; x.title = 'Remove this picture'; x.onclick = () => { adds.splice(i, 1); paint(); };
      t.append(im, x, mk('span', 'fb-extra-from', 'new'), capInput(a.caption, 'Caption', v => { a.caption = v; })); return t;
    }));
    const room = MAX_EXTRA - nExtra();
    attach.disabled = room <= 0;
    const fresh = kept.filter(k => !adds.some(a => a.kid === k.id));
    addKept.hidden = !fresh.length; addKept.textContent = `Add ${fresh.length} kept snip${fresh.length > 1 ? 's' : ''}`; addKept.disabled = room <= 0;
  }
  file.onchange = async () => {
    const fs = [...file.files]; file.value = '';
    for (const f of fs) {
      if (nExtra() >= MAX_EXTRA) { say(`At most ${MAX_EXTRA} added pictures.`, true); break; }
      try { adds.push({ src: await fileJpeg(f), from: 'file', name: f.name.slice(0, 120) }); say(''); } catch { say(`${f.name} could not be read as a picture.`, true); }
    }
    paint();
  };
  addKept.onclick = async () => {
    for (const k of kept.filter(k => !adds.some(a => a.kid === k.id))) {
      if (nExtra() >= MAX_EXTRA) { say(`At most ${MAX_EXTRA} added pictures.`, true); break; }
      try { adds.push({ src: await keptJpeg(k), from: 'snip', page: k.page, where: k.where, link: k.link, name: `snip from ${k.page || 'a page'}`, kid: k.id, caption: k.caption || '', context: k.context }); } catch { }
    }
    paint();
  };
  const more = mk('div', 'fb-more'); more.append(attach, addKept, file);
  const foot = mk('div', 'fb-acts'), save = mk('button', 'fb-b fb-prim fb-save', 'Save'), no = mk('button', 'fb-b', 'Cancel');
  save.type = no.type = 'button'; no.onclick = () => showItem(list, it);
  save.onclick = async () => {
    const note = ta.value.trim();
    if (!note) { say('Keep a few words in the note (or delete the item).', true); ta.focus(); return; }
    save.disabled = true; save.textContent = 'Saving…'; say('');
    try {
      const r = await fetch(`${API}/${it.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note, kind, name: name.value.trim(), remove: [...off], add: adds.map(a => a.src), addInfo: adds.map(a => ({ from: a.from, name: a.name, page: a.page, where: a.where, link: a.link, caption: a.caption || '', context: a.context })),
          captions: Object.fromEntries(pics.filter(p => !off.has(p.name) && (caps[p.name] || '') !== (p.caption || '')).map(p => [p.name, caps[p.name]])) }) });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
      if (adds.some(a => a.kid)) for (const a of adds.filter(a => a.kid)) await dropKept(a.kid);   // they are on the item now
      list._items = (list._items || []).map(x => x.id === it.id ? j.item : x);
      showItem(list, j.item); list.querySelector('.fb-detail').prepend(mk('div', 'fb-msg fb-gone', 'Saved.'));
    } catch (e) { save.disabled = false; save.textContent = 'Save'; say('Not saved: ' + e.message, true); }
  };
  foot.append(save, no);
  d.append(mk('b', '', 'Edit what you sent'), kinds, ta, name, mk('div', 'fb-dimtext', 'Pictures: a caption under each, × takes one off, ↺ keeps it after all'), grid, more, msg, foot);
  list.replaceChildren(cancel, d); list.scrollTop = 0; paint(); setTimeout(() => ta.focus(), 30);
}
// a picture large, over everything; pics: [{ src, what }]
let lb = null;
function lightbox(pics, i) {
  closeLb();
  lb = mk('div', 'fb-lb'); lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', 'Picture');
  const img = mk('img', 'fb-lb-img'), cap = mk('div', 'fb-lb-cap');
  const prev = mk('button', 'fb-lb-b fb-lb-prev', '‹'), next = mk('button', 'fb-lb-b fb-lb-next', '›'), x = mk('button', 'fb-lb-b fb-lb-x', '×');
  for (const b of [prev, next, x]) b.type = 'button';
  prev.title = 'Previous picture (←)'; next.title = 'Next picture (→)'; x.title = 'Close (Esc)';
  const show = k => { i = (k + pics.length) % pics.length; img.src = pics[i].src; img.alt = pics[i].what; const what = pics[i].caption ? `${pics[i].caption} (${pics[i].what})` : pics[i].what; cap.textContent = pics.length > 1 ? `${i + 1} of ${pics.length} · ${what}` : what; };
  lb._step = d => show(i + d);
  prev.onclick = e => { e.stopPropagation(); show(i - 1); }; next.onclick = e => { e.stopPropagation(); show(i + 1); };
  x.onclick = e => { e.stopPropagation(); closeLb(); };
  img.onclick = e => e.stopPropagation(); lb.onclick = () => closeLb();
  prev.hidden = next.hidden = pics.length < 2;
  lb.append(img, cap, prev, next, x); (ov || document.body).append(lb); show(i); x.focus();
}
function closeLb() { if (lb) { lb.remove(); lb = null; } }

window.R360Feedback = { start, shoot, context, close, lightbox, closeLb, loadKept, get kept() { return kept; } };
const boot = () => { mount(); loadKept(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
