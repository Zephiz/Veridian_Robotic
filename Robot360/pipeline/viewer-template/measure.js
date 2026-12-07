// measure.js - point-to-point measuring in the 360 view and in the point cloud.
// D (or the "Measure" button), then click two points. In the 360 view each click is ray-cast into the lidar cloud
// (the same code that pins notes), in the point cloud it snaps to the nearest cloud point under the cursor. Both
// points are in the map frame, so a measurement can be started in one frame and finished in another, and it shows in
// both views and on the floor plan. The precision is shown next to every number: the web cloud is on a 3 cm grid and
// comes from the mapping run, so it is not a survey; data/cloud_full.las has every point for CloudCompare.
// On the floor plan, either end of a measurement can be dragged to where it should be (a click on a far wall or through
// a gap sometimes pins it on the wrong surface): the end moves flat across the plan, keeps its height, and the distance
// follows in every view. The clicked ends are kept (m.picked), so "reset" puts them back.
// serve.mjs saves measurements to data/measurements.json (browser storage if there is no server).
(() => {
'use strict';
const V = window.__viewer, NT = window.__notes, C = window.__cloud;
if (!V || !V.hooks || !NT) return;
const { T, FPS, D2R, fx, fy, fh, ffwd, fmt, hooks, st, pv, cv } = V;
const CAM = T.camera || { floorZ: -0.58, ceilZ: 2.15 };
const INFO = T.cloudInfo || { grid: 0.03 };
const GRID = INFO.grid || 0.03;
const $ = id => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const r3 = v => Math.round(v * 1000) / 1000;
const LS = 'robot360.measurements.v1' + (T.id ? ':' + T.id : '');
const SHOW_NEAR = 9;   // m: in the 360 view, measurements farther than this from the camera are not drawn (unless selected)
const COL = '#ffe14d', COL_RGB = [1, 0.88, 0.3, 1], COL_SEL = [0.31, 0.70, 1, 1];
const mapped = (() => { if (!INFO.mapped) return null; const d = new Date(INFO.mapped); return isNaN(d) ? INFO.mapped : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); })();
const SOURCE = mapped ? `Point cloud from the ${mapped} mapping run` : 'Point cloud from the robot\'s map';

let doc = { version: 1, items: [] }, storage = 'loading', saveTimer = 0;
let mode = null;          // { a: point | null, view: '360' | 'cloud' } while measuring
let hoverPt = null;       // live end point under the cursor while measuring
let selected = null, showAll = true, toastTimer = 0;
let drag = null;          // { m, end: 'a' | 'b', from, err, src, moved, cancelled } while an end is dragged on the floor plan

// ---------------- geometry ----------------
const dirToC = ([lon, lat]) => { const a = lon * D2R, b = lat * D2R; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; };
const c2w = (cam, d) => { const s = Math.sin(cam.K), c = Math.cos(cam.K); return [s * d[0] + c * d[2], -c * d[0] + s * d[2], d[1]]; };
const w2c = (cam, v) => { const s = Math.sin(cam.K), c = Math.cos(cam.K); return [s * v[0] - c * v[1], v[2], c * v[0] + s * v[1]]; };
// a click on the 360 view -> a point on the lidar surface: { p, src, err } or null if the ray hits nothing
function hit360(x, y) {
  const cam = NT.camAt(st.frame), u = c2w(cam, dirToC(NT.screenToDir(x, y))), h = NT.raycast(cam, u);
  if (!h) return null;
  // the ray is matched to cloud points inside a thin cone (0.37 deg, at least 3.5 cm wide), and the cloud is on a grid
  const err = Math.hypot(GRID / 2, Math.max(0.035, 0.0065 * h.t) / 2);
  return { p: [cam.x + u[0] * h.t, cam.y + u[1] * h.t, cam.z + u[2] * h.t].map(r3), src: h.src === 'lidar' ? 'lidar' : 'plane', err: r3(err), range: r3(h.t) };
}
function hitCloud(x, y) { const h = C && C.pick(x, y); return h ? { p: h.p.map(r3), src: 'cloud', err: r3(GRID / 2) } : null; }
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const parts = (a, b) => ({ d: dist(a, b), h: Math.hypot(b[0] - a[0], b[1] - a[1]), v: Math.abs(b[2] - a[2]) });
const cm = m => `${Math.round(m * 100)} cm`;
const fmtLen = m => m < 1 ? cm(m) : `${m.toFixed(2)} m`;
const errAB = (ea, eb) => Math.max(GRID, Math.hypot(ea, eb));   // the two ends' errors are independent
const errOf = m => errAB(m.ea, m.eb);
const plusMinus = m => `±${Math.round(errOf(m) * 100)} cm`;
const above = p => p[2] - CAM.floorZ;

// ---------------- page elements ----------------
const btn = mk('button', '', 'Measure'); btn.id = 'measureBtn'; btn.title = 'Measure the distance between two points (D)';
$('addNote').before(btn);
const banner = mk('div', 'ms-banner hidden'); document.body.append(banner);
const toastEl = mk('div', 'ms-toast'); document.body.append(toastEl);
const panel = mk('div', 'panel hidden'); panel.id = 'msPanel';
const head = mk('div', 'hdr'); const headT = mk('span', '', 'Measurements'); const headBtns = mk('span', 'ms-hbtns');
const bShow = mk('button', 'ms-small', 'Hide in view'); bShow.title = 'Show or hide measurements on the 360 view and the floor plan';
const bCsv = mk('button', 'ms-small', 'CSV'); bCsv.title = 'Download the measurements as a spreadsheet (CSV)';
const bClose = mk('button', 'ms-small', '×'); bClose.title = 'Close this list (it opens again with the next measurement)';
headBtns.append(bShow, bCsv, bClose); head.append(headT, headBtns);
const list = mk('div', 'ms-list');
const foot = mk('div', 'ms-foot');
panel.append(head, list, foot); document.body.append(panel);
foot.innerHTML = '';
foot.append(mk('div', '', `Web cloud on a ${Math.round(GRID * 100)} cm grid: about ±${Math.round(GRID * 100)} cm per measurement, more for far clicks in the 360 view, plus the map's own error (not yet checked against a tape).`),
  mk('div', '', SOURCE + (INFO.from === 'the mapping run' ? ', not this run: anything built or moved since is not in it.' : '.')));
if (INFO.las) { const a = mk('a', '', `Full detail: open ${INFO.las.split('/').pop()} in CloudCompare`); a.href = INFO.las; a.download = ''; foot.append(a); }

function toast(text, ms = 2800) { toastEl.textContent = text; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms); }
function bannerText() {
  if (!mode) { banner.classList.add('hidden'); return; }
  banner.classList.remove('hidden');
  const where = C && C.on ? 'in the point cloud' : 'on the 360 view';
  banner.textContent = mode.a ? `Click the second point ${where} · Backspace: redo the first · Esc: stop` : `Measure: click the first point ${where} · Esc: stop`;
}

// ---------------- measuring ----------------
function start() {
  if (NT.drawing) { toast('Finish the note first'); return; }
  if (!(C && C.on)) pv.pause();
  mode = { a: null }; hoverPt = null; btn.classList.add('on'); document.body.classList.add('measuring'); bannerText(); redraw();
  if (!(C && C.on)) NT.cloudReady.then(() => { });
}
function stop() { mode = null; hoverPt = null; btn.classList.remove('on'); document.body.classList.remove('measuring'); bannerText(); redraw(); }
async function clickAt(x, y, view) {
  if (view === '360') await NT.cloudReady;
  const h = view === 'cloud' ? hitCloud(x, y) : hit360(x, y);
  if (!h) { toast(view === 'cloud' ? 'No point there: click on the cloud itself' : 'No lidar surface there: try a wall, floor or object edge (glass and open air have no points)'); return; }
  if (h.src === 'plane') toast('No lidar points there: that point is on the floor or ceiling height of the map, so it is less certain', 3500);
  if (!mode.a) { mode.a = { ...h, view, frame: st.frame }; bannerText(); redraw(); return; }
  const a = mode.a, m = {
    id: Math.random().toString(36).slice(2, 10), num: (doc.items.reduce((s, q) => Math.max(s, q.num || 0), 0) + 1),
    a: a.p, b: h.p, ea: a.err, eb: h.err, srcA: a.src, srcB: h.src, view: a.view === view ? view : 'both', frame: a.view === '360' ? a.frame : view === '360' ? st.frame : st.frame,
    label: '', created: new Date().toISOString(),
  };
  if (m.view === 'cloud') m.frame = viewFrame(m);   // made in the cloud only: the 360 moment that sees it best
  doc.items.push(m); selected = m.id; save();
  mode.a = null; hoverPt = null; bannerText(); openPanel(); refreshList(); redraw();
  const p = parts(m.a, m.b);
  toast(`${fmtLen(p.d)} ${plusMinus(m)}  ·  across ${fmtLen(p.h)}, up/down ${fmtLen(p.v)}`, 4000);
}
// the video frame whose camera is closest to 2.5 m from the measurement's middle (close enough to see it, not on top of it)
function viewFrame(m) {
  const mid = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2]; let best = 0, bs = Infinity;
  for (let i = 0; i < V.N; i += 3) { const s = Math.abs(Math.hypot(fx(i) - mid[0], fy(i) - mid[1]) - 2.5); if (s < bs) { bs = s; best = i; } }
  return best;
}
let hoverRaf = 0, hoverXY = null;
function hoverAt(x, y, view) {
  hoverXY = { x, y, view };
  if (hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; if (!mode || !hoverXY) return; const h = hoverXY.view === 'cloud' ? hitCloud(hoverXY.x, hoverXY.y) : hit360(hoverXY.x, hoverXY.y); hoverPt = h; redraw(); });
}

// ---------------- 360 view ----------------
const ovc = mk('canvas'); ovc.id = 'msOv'; $('ov').after(ovc);
function sizeOv() { const dpr = window.devicePixelRatio || 1, w = Math.round(ovc.clientWidth * dpr), h = Math.round(ovc.clientHeight * dpr); if (ovc.width !== w || ovc.height !== h) { ovc.width = w; ovc.height = h; } return dpr; }
function seg2(ctx, A, B, color, w = 2.5) {
  ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = w + 3; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}
function dot(ctx, S, color, r = 5) { ctx.beginPath(); ctx.arc(S[0], S[1], r, 0, 7); ctx.fillStyle = color; ctx.strokeStyle = '#000b'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); }
function label(ctx, S, lines, color) {
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'; const w1 = ctx.measureText(lines[0]).width;
  ctx.font = '11px "Segoe UI", system-ui, sans-serif'; const w2 = lines[1] ? ctx.measureText(lines[1]).width : 0;
  const W = ctx.canvas.clientWidth || innerWidth, H = ctx.canvas.clientHeight || innerHeight;
  const w = Math.max(w1, w2) + 14, h = lines[1] ? 36 : 22, x = Math.max(4, Math.min(W - w - 4, S[0] - w / 2)), y = Math.max(4, Math.min(H - h - 4, S[1] - h - 8));
  ctx.fillStyle = 'rgba(12,14,20,.88)'; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 6) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'; ctx.fillText(lines[0], x + 7, y + 16);
  if (lines[1]) { ctx.fillStyle = '#c9ced8'; ctx.font = '11px "Segoe UI", system-ui, sans-serif'; ctx.fillText(lines[1], x + 7, y + 30); }
}
// a segment clipped to what is in front of the 360 camera, projected; null if all of it is behind
function segOn360(a, b) {
  const n = 24, pts = [];
  for (let k = 0; k <= n; k++) { const t = k / n, s = NT.project([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); if (s) pts.push(s); }
  return pts.length >= 2 ? pts : null;
}
const labelLines = m => { const p = parts(m.a, m.b); return [`${m.label ? m.label + ': ' : ''}${fmtLen(p.d)} ${plusMinus(m)}`, `across ${fmtLen(p.h)} · up/down ${fmtLen(p.v)}`]; };
function draw360() {
  const dpr = sizeOv(), ctx = ovc.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, ovc.clientWidth, ovc.clientHeight);
  if (C && C.on) return;
  const cam = NT.camAt(st.frame);
  for (const m of doc.items) {
    const sel = m.id === selected, mid = [0, 1, 2].map(k => (m.a[k] + m.b[k]) / 2);
    if (!sel && (!showAll || Math.hypot(mid[0] - cam.x, mid[1] - cam.y) > SHOW_NEAR)) continue;
    const pts = segOn360(m.a, m.b); if (!pts) continue;
    const color = sel ? '#4fb3ff' : COL;
    ctx.beginPath(); pts.forEach((s, k) => k ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1])); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
    const A = NT.project(m.a), B = NT.project(m.b); if (A) dot(ctx, A, color); if (B) dot(ctx, B, color);
    const M = NT.project(mid) || pts[pts.length >> 1]; label(ctx, M, labelLines(m), color);
  }
  if (mode && !mode.a && hoverPt && hoverXY && hoverXY.view === '360') { const B = NT.project(hoverPt.p); if (B) dot(ctx, B, hoverPt.src === 'plane' ? '#ff9f43' : '#fff', 4); }
  if (mode && mode.a) {
    const A = NT.project(mode.a.p); if (A) dot(ctx, A, '#fff', 6);
    if (hoverPt && hoverXY && hoverXY.view === '360') {
      const pts = segOn360(mode.a.p, hoverPt.p), B = NT.project(hoverPt.p);
      if (pts) { ctx.setLineDash([6, 4]); ctx.beginPath(); pts.forEach((s, k) => k ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1])); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
      if (B) { dot(ctx, B, '#fff', 4); label(ctx, B, [`${fmtLen(dist(mode.a.p, hoverPt.p))} ±${Math.round(errAB(mode.a.err, hoverPt.err) * 100)} cm`]); }
    }
  }
}
function redraw() { draw360(); V.drawMap(); if (C) C.redraw(); }

// ---------------- point cloud ----------------
if (C) {
  C.extraLines = () => {
    const out = [];
    for (const m of doc.items) out.push({ a: m.a, b: m.b, color: m.id === selected ? COL_SEL : COL_RGB });
    const hv = hoverPt && hoverXY && hoverXY.view === 'cloud' ? hoverPt.p : null;
    if (mode && mode.a) out.push({ a: mode.a.p, b: hv || mode.a.p, color: [1, 1, 1, 1], size: 10 });
    else if (mode && hv) out.push({ a: hv, b: hv, color: [1, 1, 1, 1], size: 8 });
    return out;
  };
  C.afterDraw = (ctx, project) => {
    for (const m of doc.items) {
      const mid = [0, 1, 2].map(k => (m.a[k] + m.b[k]) / 2), S = project(mid);
      if (S) label(ctx, S, labelLines(m), m.id === selected ? '#4fb3ff' : COL);
    }
    if (mode && mode.a && hoverPt && hoverXY && hoverXY.view === 'cloud') {
      const S = project(hoverPt.p); if (S) label(ctx, S, [`${fmtLen(dist(mode.a.p, hoverPt.p))} ±${Math.round(errAB(mode.a.err, hoverPt.err) * 100)} cm`]);
    }
  };
  C.click = ev => { if (!mode) return false; clickAt(ev.clientX, ev.clientY, 'cloud'); return true; };
  C.hover = ev => { if (mode) hoverAt(ev.clientX, ev.clientY, 'cloud'); };
  C.busy = () => !!mode;
  C.onToggle = () => { hoverPt = null; bannerText(); draw360(); };
}

// ---------------- floor plan ----------------
const prevMap = hooks.afterMap;
hooks.afterMap = ctx => {
  if (prevMap) prevMap(ctx);
  if (!showAll && !selected) return;
  for (const m of doc.items) {
    if (!showAll && m.id !== selected) continue;
    const A = [V.msx(m.a[0]), V.msy(m.a[1])], B = [V.msx(m.b[0]), V.msy(m.b[1])], col = m.id === selected ? '#4fb3ff' : COL;
    seg2(ctx, A, B, col, 1.8); dot(ctx, A, col, 2.5); dot(ctx, B, col, 2.5);
  }
  if (drag) {   // the end being dragged: a ring on it and the live distance
    const m = drag.m, P = m[drag.end], S = [V.msx(P[0]), V.msy(P[1])];
    ctx.beginPath(); ctx.arc(S[0], S[1], 7, 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    const p = parts(m.a, m.b), was = parts(drag.end === 'a' ? drag.from : m.a, drag.end === 'b' ? drag.from : m.b);
    label(ctx, S, [`${fmtLen(p.d)} ${plusMinus(m)}`, `was ${fmtLen(was.d)} · height kept`], '#4fb3ff');
  }
};
// ---------------- floor plan: drag an end of a measurement ----------------
const planPx = () => (T.map.res || 0.05) / (V.mScale * V.mv.z);   // metres per CSS pixel of the plan now
function endAt(ev) {   // the measurement end under the pointer on the plan (selected first, then the nearest)
  if (!showAll && !selected) return null;
  const r = V.mapCv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, reach = ev.pointerType === 'mouse' ? 8 : 16;
  let best = null, bd = reach;
  for (const m of doc.items) {
    if (!showAll && m.id !== selected) continue;
    for (const end of ['a', 'b']) {
      const d = Math.hypot(V.msx(m[end][0]) - x, V.msy(m[end][1]) - y) - (m.id === selected ? 3 : 0);
      if (d < bd) { bd = d; best = { m, end }; }
    }
  }
  return best;
}
function setEnd(m, end, p, err, src) {
  m[end] = p; if (end === 'a') { m.ea = err; m.srcA = src; } else { m.eb = err; m.srcB = src; }
}
function afterEdit(m) { if (m.view === 'cloud') m.frame = viewFrame(m); save(); refreshList(); redraw(); }
function resetEnds(m) {
  if (!m.picked) return;
  Object.assign(m, { a: m.picked.a, b: m.picked.b, ea: m.picked.ea, eb: m.picked.eb, srcA: m.picked.srcA, srcB: m.picked.srcB }); delete m.picked;
  afterEdit(m);
}
const prevGrab = hooks.mapGrab;
hooks.mapGrab = (ev, peek) => {
  const busy = mode || NT.drawing || (window.__rooms && window.__rooms.mode);
  const h = busy ? null : endAt(ev);
  if (!h) return prevGrab ? prevGrab(ev, peek) : null;
  const { m, end } = h;
  if (peek) return `#${m.num} ${m.label ? m.label + ', ' : ''}${fmtLen(parts(m.a, m.b).d)}: drag this end to move it (flat, height kept)`;
  const r = V.mapCv.getBoundingClientRect(), P = m[end];
  drag = { m, end, from: P, err: end === 'a' ? m.ea : m.eb, src: end === 'a' ? m.srcA : m.srcB, moved: false, cancelled: false,
    dx: V.msx(P[0]) - (ev.clientX - r.left), dy: V.msy(P[1]) - (ev.clientY - r.top) };   // grab offset: the end does not jump to the pointer
  selected = m.id; refreshList(); redraw();
  return {
    move(e) {
      if (!drag || drag.cancelled) return;
      const rr = V.mapCv.getBoundingClientRect(), w = V.mapToWorld(e.clientX - rr.left + drag.dx, e.clientY - rr.top + drag.dy);
      if (!drag.moved && Math.hypot(V.msx(w.x) - V.msx(drag.from[0]), V.msy(w.y) - V.msy(drag.from[1])) < 3) return;   // a click, not a drag
      drag.moved = true;
      // placed by eye on the plan: half a plan grid cell or half a screen pixel, whichever is coarser, on top of the 3 cm cloud grid
      const err = r3(Math.hypot(GRID / 2, Math.max(T.map.res || 0.05, planPx()) / 2));
      setEnd(m, end, [r3(w.x), r3(w.y), drag.from[2]], err, 'plan');
      redraw(); liveRow(m);
    },
    end(e, done) {
      const d = drag; drag = null; if (!d) return;
      if (!done || d.cancelled) { if (d.moved) setEnd(m, end, d.from, d.err, d.src); refreshList(); redraw(); return; }
      if (!d.moved) { jump(m); return; }   // a plain click on an end shows the measurement, as the list does
      if (!m.picked) m.picked = { a: end === 'a' ? d.from : m.a, b: end === 'b' ? d.from : m.b, ea: end === 'a' ? d.err : m.ea, eb: end === 'b' ? d.err : m.eb,
        srcA: end === 'a' ? d.src : m.srcA, srcB: end === 'b' ? d.src : m.srcB };
      afterEdit(m);
      const p = parts(m.a, m.b); toast(`#${m.num} now ${fmtLen(p.d)} ${plusMinus(m)} (end moved on the plan, height kept)`, 3500);
    },
  };
};

// ---------------- hooks into the 360 view ----------------
const prevClick = hooks.panoClick;
hooks.panoClick = ev => { if (mode) { clickAt(ev.clientX, ev.clientY, '360'); return true; } return prevClick ? prevClick(ev) : false; };
const prevAfter = hooks.afterDraw;
hooks.afterDraw = () => { if (prevAfter) prevAfter(); draw360(); };
cv.addEventListener('pointermove', ev => { if (mode && !ev.buttons) hoverAt(ev.clientX, ev.clientY, '360'); });
const prevKey = hooks.keydown;
hooks.keydown = ev => {
  const k = ev.key;
  if (drag && k === 'Escape') { if (drag.moved) setEnd(drag.m, drag.end, drag.from, drag.err, drag.src); drag.cancelled = true; refreshList(); redraw(); return true; }
  if (mode) {
    if (k === 'Escape') { stop(); return true; }
    if (k === 'Backspace') { ev.preventDefault(); mode.a = null; hoverPt = null; bannerText(); redraw(); return true; }
    if (k === 'd' || k === 'D') { stop(); return true; }
  } else if ((k === 'd' || k === 'D') && !NT.drawing && !NT.card) { start(); return true; }
  if (k === 'Escape' && selected) { selected = null; refreshList(); redraw(); }
  return prevKey ? prevKey(ev) : false;
};
btn.onclick = () => mode ? stop() : start();
window.addEventListener('resize', () => draw360());

// ---------------- list ----------------
function openPanel() { panel.classList.remove('hidden'); }
function jump(m) {
  selected = m.id; const mid = [0, 1, 2].map(k => (m.a[k] + m.b[k]) / 2);
  if (C && C.on) { C.flyTo(mid, Math.max(3, dist(m.a, m.b) * 1.8)); refreshList(); redraw(); return; }
  pv.pause(); V.seekFrame(m.frame);
  const cam = NT.camAt(m.frame), d = w2c(cam, [mid[0] - cam.x, mid[1] - cam.y, mid[2] - cam.z]), L = Math.hypot(...d);
  V.setView(Math.atan2(d[0], d[2]) / D2R, Math.asin(d[1] / L) / D2R);
  refreshList(); redraw();
}
function refreshList() {
  headT.textContent = `Measurements (${doc.items.length})`;
  bShow.textContent = showAll ? 'Hide in view' : 'Show in view';
  list.innerHTML = '';
  if (!doc.items.length) list.append(mk('div', 'ms-empty', 'No measurements yet. Press D, then click two points.'));
  for (const m of [...doc.items].reverse()) {
    const p = parts(m.a, m.b), row = mk('div', 'ms-item' + (m.id === selected ? ' sel' : ''));
    const top = mk('div', 'ms-top');
    top.append(mk('span', 'ms-num', '#' + m.num), mk('b', 'ms-d', fmtLen(p.d)), mk('span', 'ms-pm', plusMinus(m)));
    const go = mk('button', 'ms-small', m.view === 'cloud' ? 'show' : fmt(m.frame / FPS)); go.title = m.view === 'cloud' ? 'Show it' : 'Jump to the moment it was measured';
    go.onclick = () => jump(m);
    const del = mk('button', 'ms-small ms-del', '×'); del.title = 'Delete';
    del.onclick = () => {
      if (del.dataset.sure) { doc.items = doc.items.filter(q => q !== m); if (selected === m.id) selected = null; save(); refreshList(); redraw(); return; }
      del.dataset.sure = '1'; del.textContent = 'delete?'; setTimeout(() => { if (del.isConnected) { delete del.dataset.sure; del.textContent = '×'; } }, 2500);
    };
    if (m.picked) { const rs = mk('button', 'ms-small', 'reset'); rs.title = 'Put the ends back where they were clicked'; rs.onclick = () => resetEnds(m); top.append(rs); }
    top.append(go, del);
    const lab = mk('input', 'ms-label'); lab.placeholder = 'What is it? (e.g. door width, plant room)'; lab.value = m.label || '';
    lab.oninput = () => { m.label = lab.value; save(); draw360(); if (C) C.redraw(); };
    lab.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') lab.blur(); e.stopPropagation(); };
    const det = mk('div', 'ms-det', detText(m));
    row.dataset.id = m.id; row.append(top, lab, det);
    row.onclick = e => { if (e.target === row || e.target.classList.contains('ms-det')) jump(m); };
    list.append(row);
  }
}
function detText(m) {
  const p = parts(m.a, m.b);
  return `across ${fmtLen(p.h)} · up/down ${fmtLen(p.v)} · ends ${above(m.a).toFixed(2)} m and ${above(m.b).toFixed(2)} m above the floor` +
    (m.srcA === 'plane' || m.srcB === 'plane' ? ' · one end on the floor/ceiling height, not on lidar points' : '') +
    (m.srcA === 'plan' || m.srcB === 'plan' ? ' · moved on the floor plan (height kept)' : '');
}
function liveRow(m) {   // while dragging: just the numbers of that row, so the list does not flicker
  const row = list.querySelector(`.ms-item[data-id="${m.id}"]`); if (!row) return;
  const p = parts(m.a, m.b);
  row.querySelector('.ms-d').textContent = fmtLen(p.d); row.querySelector('.ms-pm').textContent = plusMinus(m); row.querySelector('.ms-det').textContent = detText(m);
}
bShow.onclick = () => { showAll = !showAll; refreshList(); redraw(); };
bClose.onclick = () => panel.classList.add('hidden');
bCsv.onclick = () => {
  const q = s => `"${String(s).replace(/"/g, '""')}"`, rows = [['number', 'label', 'distance_m', 'plus_minus_m', 'horizontal_m', 'vertical_m', 'video_time', 'frame', 'measured_in',
    'ax', 'ay', 'az', 'bx', 'by', 'bz', 'a_on', 'b_on', 'created', 'cloud_source']];
  for (const m of doc.items) { const p = parts(m.a, m.b); rows.push([m.num, q(m.label || ''), p.d.toFixed(3), errOf(m).toFixed(3), p.h.toFixed(3), p.v.toFixed(3), fmt(m.frame / FPS), m.frame, m.view, ...m.a, ...m.b, m.srcA, m.srcB, m.created, q(SOURCE)]); }
  const a = mk('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `${T.id || 'session'}_measurements.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

// ---------------- storage ----------------
function save() { try { localStorage.setItem(LS, JSON.stringify(doc)); } catch { } clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300); }
async function flush() {
  if (storage !== 'file') return;
  try { const r = await fetch('api/measurements', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc) }); if (!r.ok) throw new Error('HTTP ' + r.status); }
  catch (e) { toast('Could not save measurements to the session folder (' + e.message + '): kept in this browser'); }
}
async function load() {
  let local = null; try { local = JSON.parse(localStorage.getItem(LS) || 'null'); } catch { }
  try {
    const r = await fetch('api/measurements', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (!Array.isArray(j.items)) throw new Error('bad file');
    doc = { version: 1, ...j }; storage = 'file';
  } catch { storage = 'browser'; if (local && Array.isArray(local.items)) doc = local; }
  refreshList(); if (doc.items.length) openPanel(); redraw();
}
addEventListener('pagehide', () => { if (storage === 'file' && saveTimer) { clearTimeout(saveTimer); fetch('api/measurements', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc), keepalive: true }).catch(() => { }); } });

window.__measure = { get doc() { return doc; }, get mode() { return mode; }, get storage() { return storage; }, get selected() { return selected; }, get dragging() { return !!drag; }, start, stop, clickAt, jump, hit360, hitCloud, parts, resetEnds, endAt };
load();
})();
