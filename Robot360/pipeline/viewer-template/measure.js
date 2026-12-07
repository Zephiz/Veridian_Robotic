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
function hit360(x, y, first = null) {
  const cam = NT.camAt(st.frame), u = c2w(cam, dirToC(NT.screenToDir(x, y))), h = NT.raycast(cam, u);
  const snap = first && first.src === 'lidar' ? onSameWall(cam, u, h, first) : null;
  if (snap) return snap;
  if (!h) return null;
  // the ray is matched to cloud points inside a thin cone (0.37 deg, at least 3.5 cm wide), and the cloud is on a grid
  const err = Math.hypot(GRID / 2, Math.max(0.035, 0.0065 * h.t) / 2);
  return { p: [cam.x + u[0] * h.t, cam.y + u[1] * h.t, cam.z + u[2] * h.t].map(r3), src: h.src === 'lidar' ? 'lidar' : 'plane', err: r3(err), range: r3(h.t) };
}
// Second end of a wall-to-wall-corner measurement. On 7 Dec a 2.49 m wall read 2.30 m: its far end is a thin strip in
// the map cloud, so a click on the true corner passed through to the room behind, and the nearest click that "stuck"
// was short of the corner. When the second ray meets the first point's flat surface (a wall) where the map does have
// points nearby, but the raw hit is behind that wall (passed through a gap), missing, or on a wall the ray only grazes,
// the point is put on that surface instead. A real surface in front of the wall (a pillar, a door) is left alone.
// A wall as a vertical plane through the map points within 0.6 m (sideways) and 0.5 m (up/down) of p: 2-D line fit on
// the floor plan. The map's walls are a few cm thick (lidar noise, drift between passes), so a 3-D flatness test on a
// small patch fails on them; along a wall the spread is many times its thickness. Returns { n, o } or null.
function lineFit(xy) {
  const n = xy.length / 2; if (n < 12) return null;
  let mx = 0, my = 0; for (let k = 0; k < xy.length; k += 2) { mx += xy[k]; my += xy[k + 1]; } mx /= n; my /= n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let k = 0; k < xy.length; k += 2) { const a = xy[k] - mx, b = xy[k + 1] - my; sxx += a * a; sxy += a * b; syy += b * b; }
  const tr = sxx + syy, det = sxx * syy - sxy * sxy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr - l1;
  const dir = Math.abs(sxy) > 1e-12 ? [l1 - syy, sxy] : sxx >= syy ? [1, 0] : [0, 1], L = Math.hypot(dir[0], dir[1]);
  return { n: [-dir[1] / L, dir[0] / L, 0], m: [mx, my], flat: l2 <= 0.06 * l1, count: n };
}
function wallAt(p) {
  const P = NT.cloud; if (!P) return null;
  const near = [];
  const zLo = Math.max(p[2] - 0.5, CAM.floorZ + 0.1), zHi = Math.min(p[2] + 0.5, CAM.ceilZ - 0.1);   // floor, ceiling, boxes on the floor are not the wall
  for (let k = 0; k < P.length; k += 3) {
    const dx = P[k] - p[0], dy = P[k + 1] - p[1], z = P[k + 2];
    if (z > zLo && z < zHi && dx * dx + dy * dy < 0.36) near.push(P[k], P[k + 1]);
  }
  if (near.length < 60) return null;
  // The 7 Dec map shows some walls twice, 10-20 cm apart (two passes that did not line up), and near a corner the patch
  // holds two walls. So: the line through p (the surface the ray met first) that most points lie on, every 2 deg, then
  // a least-squares fit on just those points.
  let best = -1, bn = null;
  for (let a = 0; a < 180; a += 2) {
    const n0 = [-Math.sin(a * D2R), Math.cos(a * D2R)]; let c = 0;
    for (let k = 0; k < near.length; k += 2) if (Math.abs(n0[0] * (near[k] - p[0]) + n0[1] * (near[k + 1] - p[1])) < 0.05) c++;
    if (c > best) { best = c; bn = n0; }
  }
  let f = { n: [bn[0], bn[1], 0], m: [p[0], p[1]] };
  for (let it = 0; it < 3; it++) {
    const on = [], tol = it === 0 ? 0.06 : 0.05;
    for (let k = 0; k < near.length; k += 2) if (Math.abs(f.n[0] * (near[k] - f.m[0]) + f.n[1] * (near[k + 1] - f.m[1])) < tol) on.push(near[k], near[k + 1]);
    const g = lineFit(on); if (!g || !g.flat || g.count < 30) return null; f = g;
  }
  if (Math.abs(f.n[0] * (p[0] - f.m[0]) + f.n[1] * (p[1] - f.m[1])) > 0.12) return null;   // p is not on that wall
  return { n: f.n, o: [f.m[0], f.m[1], p[2]] };
}
function onSameWall(cam, u, h, first) {
  // The wall: first the one a third of the way from the first point toward the second click, if the first point is on
  // it (a corner click touches two walls; this is the one being measured along), then the wall around the first point.
  // (0.2 m: the map shows that wall twice, 15 cm apart, and a click near the corner can land on the back copy)
  const onIt = w => w && Math.abs(w.n[0] * (first.p[0] - w.o[0]) + w.n[1] * (first.p[1] - w.o[1])) <= 0.2;
  const d = Math.hypot(first.p[0] - cam.x, first.p[1] - cam.y, first.p[2] - cam.z), q0 = [cam.x + u[0] * d, cam.y + u[1] * d, cam.z + u[2] * d];
  let v = [(2 * first.p[0] + q0[0]) / 3 - cam.x, (2 * first.p[1] + q0[1]) / 3 - cam.y, (2 * first.p[2] + q0[2]) / 3 - cam.z]; const L = Math.hypot(...v); v = v.map(c => c / L);
  const hm = NT.raycast(cam, v), w1 = hm && hm.src === 'lidar' ? wallAt([cam.x + v[0] * hm.t, cam.y + v[1] * hm.t, cam.z + v[2] * hm.t]) : null;
  const raw = h && h.src === 'lidar' ? h.t : Infinity;
  const graze = raw < Infinity && ((h && h.graze) || grazes(cam, u, raw));
  for (const w of [onIt(w1) ? w1 : null, wallAt(first.p)]) {
    if (!w) continue;
    const { n, o } = w;
    const nu = n[0] * u[0] + n[1] * u[1] + n[2] * u[2]; if (Math.abs(nu) < 0.12) continue;       // ray almost along the wall
    const t = (n[0] * (o[0] - cam.x) + n[1] * (o[1] - cam.y) + n[2] * (o[2] - cam.z)) / nu;
    if (!(t > 0.3 && t < 30)) continue;
    const q = [cam.x + u[0] * t, cam.y + u[1] * t, cam.z + u[2] * t];
    if (NT.pointsNear(q, 0.15) < 4 && wallColumn(q, 0.12) < 8) continue;   // no wall there in the map: don't invent one
    if (Math.abs(raw - t) <= Math.max(0.08, 0.02 * t)) return null;    // the plain hit is already on that wall
    if (raw < t && !graze) return null;                                // a real surface in front of the wall: keep it
    const err = Math.hypot(GRID / 2, Math.max(0.035, 0.0065 * t) / 2);
    return { p: q.map(r3), src: 'lidar', snapped: true, err: r3(err), range: r3(t) };
  }
  return null;
}
// Map points straight below q (within r on the floor plan, above the floor): high up near a corner the map is thin, but
// the wall is there lower down. Only below: a doorway has wall above it (the lintel) but nothing below.
function wallColumn(q, r) {
  const P = NT.cloud; if (!P) return 0; let n = 0;
  for (let k = 0; k < P.length; k += 3) { const dx = P[k] - q[0], dy = P[k + 1] - q[1], z = P[k + 2]; if (dx * dx + dy * dy < r * r && z > CAM.floorZ + 0.1 && z < q[2]) n++; }
  return n;
}
// The ray meets the surface it hit at a shallow angle (under about 20 deg): a side wall seen from far down a corridor.
// Its points then sit along the ray and pull the hit in front of the wall the person clicked on.
function grazes(cam, u, t) {
  if (!isFinite(t)) return false;
  const w = wallAt([cam.x + u[0] * t, cam.y + u[1] * t, cam.z + u[2] * t]);
  return !!w && Math.abs(w.n[0] * u[0] + w.n[1] * u[1]) < 0.35 * Math.hypot(u[0], u[1]);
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
// The accuracy note and the CloudCompare link fold into one line under the list, so they never cover measurements
// (7 Dec: on a 768 px high screen the three lines of text took over most of the panel). Opened, the note scrolls
// inside the panel instead of growing it.
const foot = mk('details', 'ms-foot'), footSum = mk('summary', '', 'About accuracy · full-detail cloud');
panel.append(head, list, foot); document.body.append(panel);
const footBody = mk('div', 'ms-foot-body');
footBody.append(mk('div', '', `Web cloud on a ${Math.round(GRID * 100)} cm grid: about ±${Math.round(GRID * 100)} cm per measurement, more for far clicks in the 360 view, plus the map's own error.`),
  mk('div', '', SOURCE + (INFO.from === 'the mapping run' ? ', not this run: anything built or moved since (boxes, furniture) is not in it, and a click on it lands on whatever is behind, which reads too long.' : '.')));
if (INFO.las) { const a = mk('a', '', `Full detail: open ${INFO.las.split('/').pop()} in CloudCompare`); a.href = INFO.las; a.download = ''; footBody.append(a); }
foot.append(footSum, footBody);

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
  const h = view === 'cloud' ? hitCloud(x, y) : hit360(x, y, mode.a && mode.a.view === '360' ? mode.a : null);
  if (!h) { toast(view === 'cloud' ? 'No point there: click on the cloud itself' : 'No lidar surface there: try a wall, floor or object edge (glass and open air have no points)'); return; }
  if (h.src === 'plane') toast('No lidar points there: that point is on the floor or ceiling height of the map, so it is less certain', 3500);
  if (!mode.a) { mode.a = { ...h, view, frame: st.frame }; bannerText(); redraw(); return; }
  const a = mode.a, m = {
    id: Math.random().toString(36).slice(2, 10), num: (doc.items.reduce((s, q) => Math.max(s, q.num || 0), 0) + 1),
    a: a.p, b: h.p, ea: a.err, eb: h.err, srcA: a.src, srcB: h.src, view: a.view === view ? view : 'both', frame: a.view === '360' ? a.frame : view === '360' ? st.frame : st.frame,
    label: '', created: new Date().toISOString(), ...(h.snapped ? { snapB: 'wall' } : {}),
  };
  if (m.view === 'cloud') m.frame = viewFrame(m);   // made in the cloud only: the 360 moment that sees it best
  doc.items.push(m); selected = m.id; save();
  mode.a = null; hoverPt = null; bannerText(); openPanel(); refreshList(); redraw();
  const p = parts(m.a, m.b);
  toast(`${fmtLen(p.d)} ${plusMinus(m)}  ·  across ${fmtLen(p.h)}, up/down ${fmtLen(p.v)}` +
    (h.snapped ? '  ·  second end put on the same wall as the first (the click went past the wall\'s edge)' : ''), h.snapped ? 6000 : 4000);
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
  hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; if (!mode || !hoverXY) return; const h = hoverXY.view === 'cloud' ? hitCloud(hoverXY.x, hoverXY.y) : hit360(hoverXY.x, hoverXY.y, mode.a && mode.a.view === '360' ? mode.a : null); hoverPt = h; redraw(); });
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

window.__measure = { get doc() { return doc; }, get mode() { return mode; }, get storage() { return storage; }, get selected() { return selected; }, get dragging() { return !!drag; }, start, stop, clickAt, jump, hit360, hitCloud, parts, resetEnds, endAt, wallAt, onSameWall, grazes };
load();
})();
