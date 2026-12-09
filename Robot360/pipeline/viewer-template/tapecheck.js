// tapecheck.js - the tape check (Hafiz 9 Dec): the ruler's lengths against a tape measure or laser meter on site.
//  1. Measure things that are easy to tape (door widths, wall to wall, a table, floor to ceiling) and name them.
//  2. "Tape sheet" prints each one with a picture of it on the 360 view, its viewer length and a blank for the tape.
//  3. Type the tape lengths into the table here (Measurements > Tape check). The viewer then shows, per measurement and
//     overall, how far it is off, and what would correct it:
//     - a scale: when every length is off by the same share (the map itself a little too big or small), "Correct every
//       length" multiplies the ruler's lengths by the best fit (saved with the measurements; the ends do not move);
//     - the camera height: the clicks made on the 360 view are cast again from other heights, and the height that fits
//       the tape best is offered (it matters most for points on the floor and edges the lidar does not see).
//  "Report" prints the comparison. The tape lengths are saved with the measurements (tape_m in measurements.json) and
//  go into the CSV. Nothing here guesses a length: only what is typed is compared.
(() => {
'use strict';
const V = window.__viewer, MS = window.__measure, NT = window.__notes, TL = window.__tools, C = window.__cloud;
if (!V || !MS || !NT || !TL) return;
const { T, FPS, fmt, st, pv } = V;
const $ = id => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cm1 = m => `${(Math.round(Math.abs(m) * 1000) / 10).toFixed(1)} cm`;
const signed = m => `${m > 0.0005 ? '+' : m < -0.0005 ? '−' : '±'}${cm1(m)}`;
const pct = v => `${(Math.abs(v) * 100).toFixed(1)}%`;
const name = m => `#${m.num}${m.label ? ' ' + m.label : ''}`;
const MIN_SCALE = 3, MIN_HEIGHT = 2;    // tape lengths needed before a scale, or a camera height, is offered
const GAIN = 0.005;                     // m: a correction must bring the typical error down by at least this much

// ---------------- the numbers ----------------
// "2.49", "2,49", "2.49 m", "249 cm", "2490 mm" -> metres; '' -> null (no tape length); NaN if it cannot be read
function parseLen(s) {
  s = String(s || '').trim().toLowerCase().replace(',', '.'); if (!s) return null;
  const m = /^(\d+(?:\.\d+)?)\s*(mm|cm|m)?$/.exec(s); if (!m) return NaN;
  const v = +m[1] / ({ mm: 1000, cm: 100, m: 1 }[m[2] || 'm']);
  return v > 0.01 && v < 200 ? Math.round(v * 1000) / 1000 : NaN;
}
const raw = m => MS.rawParts(m.a, m.b).d;
const taped = () => MS.doc.items.filter(m => Number.isFinite(m.tape_m)).sort((a, b) => a.num - b.num);
const scaleNow = () => { const c = MS.doc.calib; return c && c.on && Number.isFinite(c.scale) ? c.scale : 1; };
const typical = (ms, len) => ms.reduce((s, m) => s + Math.abs(len(m) - m.tape_m), 0) / ms.length;
function stats(ms = taped()) {
  if (!ms.length) return null;
  const k = scaleNow(), off = m => raw(m) * k - m.tape_m;
  const worst = ms.reduce((w, m) => Math.abs(off(m)) > Math.abs(off(w)) ? m : w, ms[0]);
  const s = { n: ms.length, bias: ms.reduce((t, m) => t + off(m), 0) / ms.length, typ: typical(ms, m => raw(m) * k), worst, worstOff: off(worst),
    within: ms.filter(m => Math.abs(off(m)) <= MS.errOf(m) + 0.0005).length, rawTyp: typical(ms, raw) };
  if (ms.length >= MIN_SCALE) {   // least squares through 0: tape = scale * map length
    const sk = ms.reduce((t, m) => t + m.tape_m * raw(m), 0) / ms.reduce((t, m) => t + raw(m) ** 2, 0);
    s.scale = Math.round(sk * 10000) / 10000; s.scaledTyp = typical(ms, m => raw(m) * s.scale);
    s.scaleHelps = s.rawTyp - s.scaledTyp >= GAIN && s.scaledTyp <= 0.75 * s.rawTyp;
  }
  const by = {}; for (const m of ms) { const w = m.view === 'cloud' ? 'cloud' : '360'; (by[w] = by[w] || []).push(m); }
  s.by = Object.fromEntries(Object.entries(by).map(([w, l]) => [w, { n: l.length, typ: typical(l, m => raw(m) * k) }]));
  return s;
}

// ---------------- camera height: cast the 360 clicks again ----------------
const same = (p, q) => p && q && Math.abs(p[0] - q[0]) < 0.003 && Math.abs(p[1] - q[1]) < 0.003 && Math.abs(p[2] - q[2]) < 0.003;
const rayOf = (m, end) => m.rays && m.rays[end] && same(m.rays[end].p, m[end]) ? m.rays[end] : null;   // a moved end has no ray
const castable = m => !!(rayOf(m, 'a') || rayOf(m, 'b'));
// the measurement's ends with the camera at the height in force now (V.camDz), or null if a click hits nothing
function recast(m) {
  const ra = rayOf(m, 'a'), rb = rayOf(m, 'b');
  let a = m.a;
  if (ra) { const h = MS.hitDir(ra.f, ra.dir); if (!h) return null; a = h.p; }
  let b = m.b;
  if (rb) {
    if (m.lock === 'vertical') { const v = MS.heightDir(rb.f, rb.dir, a); if (!v) return null; b = [a[0], a[1], Math.round(v.z * 1000) / 1000]; }
    else {
      const first = m.srcA === 'lidar' ? { p: a, src: 'lidar' } : null, h = MS.hitDir(rb.f, rb.dir, first); if (!h) return null;
      b = m.lock === 'level' ? [h.p[0], h.p[1], a[2]] : h.p;
    }
  } else if (m.lock === 'vertical') b = [a[0], a[1], m.b[2]];
  else if (m.lock === 'level') b = [m.b[0], m.b[1], a[2]];
  return { a, b };
}
function atHeight(H, fn) {   // run fn with the camera at height H for a moment (nothing is drawn in between)
  const keep = V.camDz; V.camDz = +(H - TL.camFit).toFixed(4);
  try { return fn(); } finally { V.camDz = keep; }
}
let fit = null;   // { H, now, typNow, typBest, n, helps } from the last check
async function fitHeight(onStep) {
  const ms = taped().filter(castable); if (ms.length < MIN_HEIGHT) return null;
  const now = TL.camHeight, K = scaleNow();
  const err = H => atHeight(H, () => ms.reduce((s, m) => { const r = recast(m); return s + (r ? Math.abs(MS.rawParts(r.a, r.b).d * K - m.tape_m) : 0.5); }, 0) / ms.length);
  const tried = new Map(), tryH = H => { H = Math.round(H * 1000) / 1000; if (!tried.has(H)) tried.set(H, err(H)); return tried.get(H); };
  let best = now, be = tryH(now), step = 0;
  const lo = Math.max(0.3, now - 0.45), hi = Math.min(2.8, now + 0.45);
  for (let H = lo; H <= hi + 1e-9; H += 0.03) { const e = tryH(H); if (e < be - 1e-6) { be = e; best = H; } if (++step % 4 === 0) { onStep && onStep(step); await sleep(0); } }
  for (let H = best - 0.03; H <= best + 0.03 + 1e-9; H += 0.005) { const e = tryH(H); if (e < be - 1e-6) { be = e; best = H; } }
  best = Math.round(best * 100) / 100; be = tryH(best);
  const typNow = tryH(now);
  return { H: best, now, typNow, typBest: be, n: ms.length, helps: Math.abs(best - now) >= 0.01 && typNow - be >= GAIN };
}
// set the height and put every measurement made on the 360 view where its clicks land from there (Ctrl+Z undoes it)
function useHeight(H) {
  TL.setCamHeight(H);
  const ms = MS.doc.items.filter(castable); if (!ms.length) return 0;
  MS.remember(`camera height ${H.toFixed(2)} m`);
  let n = 0;
  for (const m of ms) {
    const ra = rayOf(m, 'a'), rb = rayOf(m, 'b'), r = recast(m); if (!r) continue;
    m.a = r.a; m.b = r.b; if (ra) ra.p = r.a.slice(); if (rb) rb.p = r.b.slice(); n++;
  }
  MS.save(); MS.refreshList(); MS.redraw();
  return n;
}

// ---------------- the panel ----------------
const pan = mk('div', 'panel tc-panel hidden'); pan.id = 'tcPanel'; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Tape check');
const head = mk('div', 'hdr'), hT = mk('span', '', 'Tape check'), hSub = mk('span', 'tc-sub', 'the viewer against a tape measure');
const bSheet = mk('button', 'ms-small', 'Tape sheet'); bSheet.title = 'Print every measurement with a picture of it and a blank for the tape length, to take on site';
const bRep = mk('button', 'ms-small', 'Report'); bRep.title = 'Print the comparison: viewer, tape and the difference for each measurement';
const bX = mk('button', 'ms-small', '×'); bX.title = 'Close (Esc)';
for (const b of [bSheet, bRep, bX]) b.type = 'button';
const hB = mk('span', 'ms-hbtns'); hB.append(bSheet, bRep, bX); head.append(hT, hSub, hB);
const body = mk('div', 'tc-body');
pan.append(head, body); document.body.append(pan);
for (const ev of ['pointerdown', 'wheel', 'keydown']) pan.addEventListener(ev, e => { if (ev !== 'keydown' || e.key !== 'Escape') e.stopPropagation(); });
pan.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.tagName !== 'INPUT') close(); });

const msHead = document.querySelector('#msPanel .ms-hbtns');
const bOpen = mk('button', 'ms-small', 'Tape check'); bOpen.type = 'button'; bOpen.id = 'tcBtn';
bOpen.title = 'Compare the measurements with a tape measure on site: type the real lengths, see how far off the viewer is, print a tape sheet';
if (msHead) msHead.insertBefore(bOpen, msHead.children[msHead.children.length - 2] || null);   // before CSV, ×
bOpen.onclick = e => { e.stopPropagation(); pan.classList.contains('hidden') ? open() : close(); };
bX.onclick = () => close();

function open() { fit = null; render(); pan.classList.remove('hidden'); bOpen.classList.add('on'); }
function close() { pan.classList.add('hidden'); bOpen.classList.remove('on'); }

function render() {
  body.innerHTML = '';
  const items = [...MS.doc.items].sort((a, b) => a.num - b.num);
  if (!items.length) {
    body.append(mk('div', 'tc-how', 'No measurements yet. Measure a few things that are easy to tape on site (a door width, wall to wall, a table, floor to ceiling): press D, click the two ends, and name each one. Then come back here.'));
    return;
  }
  body.append(mk('div', 'tc-how', 'Measure the same things on site with a tape or laser meter, from the same two points (Tape sheet prints them with a picture), and type the lengths here: in metres, or with cm / mm.'));
  const tb = mk('table', 'tc-table'), hr = mk('tr');
  for (const h of ['#', 'What', 'Viewer', 'Tape', 'Viewer is off', '']) hr.append(mk('th', '', h));
  tb.append(hr);
  for (const m of items) {
    const tr = mk('tr'); tr.dataset.id = m.id;
    const len = MS.parts(m.a, m.b).d;
    const what = mk('td', 'tc-what'); what.append(mk('div', '', m.label || '(no name)'), mk('div', 'tc-dim', MS.howMade(m).replace(/^measured /, '')));
    const vTd = mk('td', 'tc-num'); vTd.append(mk('b', '', `${len.toFixed(3)} m`), mk('div', 'tc-dim', `±${Math.round(MS.errOf(m) * 100)} cm`));
    const inp = mk('input', 'tc-in'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.placeholder = 'm'; inp.autocomplete = 'off';
    inp.value = Number.isFinite(m.tape_m) ? m.tape_m.toFixed(3) : ''; inp.title = 'The length on site: metres (2.49), or 249 cm, or 2490 mm. Empty: not taped.';
    const offTd = mk('td', 'tc-off');
    const paintOff = () => {
      offTd.textContent = ''; offTd.className = 'tc-off';
      if (!Number.isFinite(m.tape_m)) { offTd.append(mk('span', 'tc-dim', '–')); return; }
      const d = MS.parts(m.a, m.b).d - m.tape_m, ok = Math.abs(d) <= MS.errOf(m) + 0.0005;
      offTd.classList.add(ok ? 'ok' : 'bad');
      offTd.append(mk('b', '', signed(d)), mk('div', 'tc-dim', `${pct(d / m.tape_m)} ${d > 0 ? 'long' : d < 0 ? 'short' : ''}${ok ? ' · within ±' : ''}`));
    };
    inp.onchange = () => {
      const v = parseLen(inp.value);
      if (Number.isNaN(v)) { inp.classList.add('bad'); MS.toast('Type a length like 2.49 (metres), 249 cm or 2490 mm'); return; }
      inp.classList.remove('bad');
      if (v === null) { delete m.tape_m; delete m.tape_set; } else { m.tape_m = v; m.tape_set = new Date().toISOString(); inp.value = v.toFixed(3); }
      if (MS.doc.calib && MS.doc.calib.on) { const s = stats(); if (s && s.scale) MS.doc.calib.scale = s.scale; else MS.doc.calib.on = false; }
      fit = null; MS.save(); MS.refreshList(); MS.redraw(); paintOff(); paintSummary();
    };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { inp.blur(); const nx = tb.querySelectorAll('.tc-in')[[...tb.querySelectorAll('.tc-in')].indexOf(inp) + 1]; if (nx) nx.focus(); } };
    const tTd = mk('td'); tTd.append(inp);
    const go = mk('button', 'ms-small', 'Go'); go.type = 'button'; go.title = 'Show it on the view';
    go.onclick = () => { MS.select(m.id); MS.jump(m); };
    const gTd = mk('td'); gTd.append(go);
    tr.append(mk('td', 'tc-dim', '#' + m.num), what, vTd, tTd, offTd, gTd); tb.append(tr);
    paintOff();
  }
  const wrap = mk('div', 'tc-tablewrap'); wrap.append(tb); body.append(wrap);
  sumEl = mk('div', 'tc-sum'); body.append(sumEl); paintSummary();
}
let sumEl = null;
function line(cls, ...parts) { const d = mk('div', cls); d.append(...parts.map(p => typeof p === 'string' ? document.createTextNode(p) : p)); return d; }
function summaryLines(s) {   // plain sentences, the same on the screen and in the report
  if (!s) return ['No tape lengths yet.'];
  const out = [`Compared ${s.n} of ${MS.doc.items.length} measurement${MS.doc.items.length > 1 ? 's' : ''}. On average the viewer reads ${cm1(s.bias)} ${s.bias > 0.0005 ? 'long' : s.bias < -0.0005 ? 'short' : '(no lean either way)'}; typical difference ${cm1(s.typ)}; largest ${name(s.worst)}, ${signed(s.worstOff)}. ${s.within} of ${s.n} within their ± precision.`];
  const by = Object.entries(s.by); if (by.length > 1) out.push(by.map(([w, b]) => `${w === 'cloud' ? 'On the point cloud' : 'On the 360 view'}: ${b.n}, typical ${cm1(b.typ)}`).join(' · ') + '.');
  return out;
}
function paintSummary() {
  if (!sumEl) return;
  const s = stats(); sumEl.innerHTML = '';
  for (const t of summaryLines(s)) sumEl.append(line('tc-line', t));
  if (!s) return;
  // scale
  const sc = mk('div', 'tc-cal'); sc.append(mk('div', 'tc-cal-h', 'Scale'));
  if (!s.scale) sc.append(line('tc-dim', `Needs at least ${MIN_SCALE} tape lengths (${s.n} so far).`));
  else {
    const reads = s.scale < 1 ? 'long' : 'short', share = Math.abs(1 / s.scale - 1);
    sc.append(line('tc-line', s.scaleHelps
      ? `Lengths read ${pct(share)} ${reads}: a scale of ×${s.scale.toFixed(4)} brings the typical difference from ${cm1(s.rawTyp)} to ${cm1(s.scaledTyp)}.`
      : `No steady scale error: the best scale (×${s.scale.toFixed(4)}) only changes the typical difference from ${cm1(s.rawTyp)} to ${cm1(s.scaledTyp)}, so the differences are click to click, not the map's size.`));
    const lab = mk('label', 'tc-chk'), cb = mk('input'); cb.type = 'checkbox'; cb.id = 'tcScale';
    cb.checked = !!(MS.doc.calib && MS.doc.calib.on);
    lab.append(cb, document.createTextNode(` Correct every length by ×${s.scale.toFixed(4)}${s.scaleHelps ? '' : ' (not needed)'}`));
    lab.title = 'Multiplies every length the ruler shows (and the CSV) by the scale that fits the tape lengths. The ends stay where they are. Off: the map\'s own lengths.';
    cb.onchange = () => {
      MS.doc.calib = cb.checked ? { scale: s.scale, on: true, from: s.n, set: new Date().toISOString() } : { ...(MS.doc.calib || {}), on: false };
      MS.save(); MS.refreshList(); MS.redraw(); render();
      MS.toast(cb.checked ? `Every length now ×${s.scale.toFixed(4)} (fitted to ${s.n} tape lengths)` : 'Lengths are the map\'s own again');
    };
    sc.append(lab);
  }
  sumEl.append(sc);
  // camera height
  const ch = mk('div', 'tc-cal'); ch.append(mk('div', 'tc-cal-h', 'Camera height'));
  const n360 = taped().filter(castable).length;
  ch.append(line('tc-dim', `Now ${TL.camHeight.toFixed(2)} m above the floor (fitted when processed: ${TL.camFit.toFixed(2)} m). It moves the points clicked on the 360 view, most for points on the floor and edges the lidar does not see.`));
  if (n360 < MIN_HEIGHT) ch.append(line('tc-dim', `Needs at least ${MIN_HEIGHT} taped measurements clicked on the 360 view (${n360} so far; measurements made before 9 Dec, made on the cloud or with a moved end do not count).`));
  else if (!fit) {
    const b = mk('button', 'ms-small tc-fit', `Check the camera height (${n360} measurements)`); b.type = 'button';
    b.onclick = async () => { b.disabled = true; b.textContent = 'Checking…'; fit = await fitHeight(k => { b.textContent = `Checking… ${k}`; }); paintSummary(); };
    ch.append(b);
  } else {
    ch.append(line('tc-line', fit.helps
      ? `Best fit ${fit.H.toFixed(2)} m: the ${fit.n} measurements made on the 360 view would be off by ${cm1(fit.typBest)} typical instead of ${cm1(fit.typNow)}.`
      : `The camera height looks right: the best fit (${fit.H.toFixed(2)} m) changes the typical difference of the ${fit.n} measurements made on the 360 view by under ${Math.round(GAIN * 1000)} mm (${cm1(fit.typNow)} now).`));
    if (fit.helps) {
      const u = mk('button', 'ms-small tc-use', `Use ${fit.H.toFixed(2)} m`); u.type = 'button';
      u.title = 'Sets the camera height (Display menu) and puts the measurements made on the 360 view where their clicks land from there. Ctrl+Z undoes the move; Display > Fitted puts the height back.';
      u.onclick = () => { const H = fit.H, n = useHeight(H); fit = null; render(); MS.toast(`Camera height ${H.toFixed(2)} m · ${n} measurement${n === 1 ? '' : 's'} made on the 360 view placed again`, 5000); };
      ch.append(u);
    }
  }
  sumEl.append(ch);
}

// ---------------- print: the tape sheet and the report ----------------
async function waitFrame() {
  const t0 = performance.now();
  await sleep(60);
  while ((pv.seeking || pv.readyState < 2) && performance.now() - t0 < 5000) await sleep(40);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}
function pictureOf() { const v = TL.viewCanvas(), k = Math.min(1, 1400 / v.width); const c = mk('canvas'); c.width = Math.round(v.width * k); c.height = Math.round(v.height * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.86); }
const stamp = () => new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
async function tapeSheet(opts = {}) {
  const items = [...MS.doc.items].sort((a, b) => a.num - b.num);
  if (!items.length) { MS.toast('Measure something first (D)'); return; }
  if (C && C.on) { MS.toast('Switch back to the 360 view (P) to print the tape sheet: it takes a picture of each measurement there'); return; }
  const keep = { frame: st.frame, rel: st.rel, M: st.M, pitch: st.pitch, fov: st.fov, sel: MS.selected };
  bSheet.disabled = true; pv.pause();
  const cards = [];
  try {
    for (const m of items) {
      bSheet.textContent = `Pictures ${cards.length + 1}/${items.length}…`;
      MS.select(m.id); MS.jump(m); st.fov = 80; st.dirty = true; await waitFrame();
      const p = MS.parts(m.a, m.b), card = mk('div', 'ts-card'), img = mk('img', 'ts-pic'); img.src = pictureOf();
      const hd = mk('div', 'ts-h'); hd.append(mk('b', '', name(m)), mk('span', '', m.label ? '' : '  (no name yet)'));
      const facts = mk('div', 'ts-facts');
      facts.append(mk('div', '', `Viewer: ${p.d.toFixed(3)} m ±${Math.round(MS.errOf(m) * 100)} cm · across ${p.h.toFixed(2)} m · up/down ${p.v.toFixed(2)} m${m.lock ? ' · ' + m.lock : ''}`),
        mk('div', '', `Ends ${(m.a[2] - (T.camera || {}).floorZ).toFixed(2)} m and ${(m.b[2] - (T.camera || {}).floorZ).toFixed(2)} m above the floor · ${MS.howMade(m)} · seen here at ${fmt(m.frame / FPS)}`));
      const blank = mk('div', 'ts-blank'); blank.append(mk('span', '', 'Tape: ____________ m'), mk('span', '', 'Measured by: ______________'), mk('span', '', 'Note: ____________________'));
      card.append(hd, img, facts, blank); cards.push(card);
    }
  } finally {
    bSheet.disabled = false; bSheet.textContent = 'Tape sheet';
    Object.assign(st, { rel: keep.rel, M: keep.M, pitch: keep.pitch, fov: keep.fov }); V.seekFrame(keep.frame); MS.select(keep.sel); st.dirty = true;
  }
  const h = mk('div', 'ps-head'); h.append(mk('div', 'ps-title', `Tape sheet · ${T.title || 'Robot360'}`), mk('div', 'ps-sub', `${items.length} measurement${items.length > 1 ? 's' : ''} · printed ${stamp()}`));
  const how = mk('div', 'ps-dim ts-how', 'Measure each one on site with a tape or laser meter, between the same two points as in the picture (the blue line). Write the length down, then type it into the viewer: Measurements > Tape check.');
  await TL.printSheet([h, how, ...cards, mk('div', 'ps-foot', 'Veridian Robotics · Robot360 tape check')], { test: opts.test });
}
async function report(opts = {}) {
  const s = stats(), items = [...MS.doc.items].sort((a, b) => a.num - b.num);
  const h = mk('div', 'ps-head'); h.append(mk('div', 'ps-title', `Tape check · ${T.title || 'Robot360'}`), mk('div', 'ps-sub', `printed ${stamp()}`));
  const nodes = [h];
  for (const t of summaryLines(s)) nodes.push(mk('div', 'ts-line', t));
  const c = MS.doc.calib, rows = items.map(m => {
    const p = MS.parts(m.a, m.b), t = Number.isFinite(m.tape_m), d = t ? p.d - m.tape_m : null;
    return ['#' + m.num, m.label || '', `${p.d.toFixed(3)} m`, `±${Math.round(MS.errOf(m) * 100)} cm`, t ? `${m.tape_m.toFixed(3)} m` : '–', t ? signed(d) : '–', t ? pct(d / m.tape_m) : '', t ? (Math.abs(d) <= MS.errOf(m) + 0.0005 ? 'yes' : 'no') : '', MS.howMade(m).replace(/^measured /, '')];
  });
  const tb = mk('table'), hr = mk('tr'); for (const x of ['#', 'What', 'Viewer', '±', 'Tape', 'Viewer is off', '%', 'Within ±', 'Measured']) hr.append(mk('th', '', x)); tb.append(hr);
  for (const r of rows) { const tr = mk('tr'); for (const v of r) tr.append(mk('td', '', v)); tb.append(tr); }
  nodes.push(mk('h3', '', 'Each measurement'), tb, mk('h3', '', 'Corrections in force'),
    mk('div', 'ts-line', c && c.on ? `Scale ×${c.scale.toFixed(4)} on every length (fitted to ${c.from || '?'} tape lengths).` : 'No scale: lengths are the map\'s own.' + (s && s.scale && s.scaleHelps ? ` Best fit would be ×${s.scale.toFixed(4)} (typical ${cm1(s.scaledTyp)} instead of ${cm1(s.rawTyp)}).` : '')),
    mk('div', 'ts-line', `Camera height ${TL.camHeight.toFixed(2)} m above the floor${Math.abs(TL.camHeight - TL.camFit) < 0.005 ? ' (as fitted when processed)' : ` (set by hand; fitted ${TL.camFit.toFixed(2)} m)`}.`),
    mk('div', 'ps-foot', 'Veridian Robotics · Robot360. Viewer lengths are between points on the robot\'s lidar map; ± is the viewer\'s own precision for each.'));
  await TL.printSheet(nodes, { test: opts.test });
}
bSheet.onclick = () => tapeSheet();
bRep.onclick = () => report();

window.__tapecheck = { open, close, render, stats, parseLen, recast, castable, fitHeight, useHeight, tapeSheet, report, atHeight, get fit() { return fit; } };
})();
