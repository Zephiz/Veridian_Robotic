// edges.js - PROTOTYPE (9 Dec, edge-detection exploration; off unless the page is opened with ?edges=1).
// Structural edges found in the lidar map, for the ruler to snap to: wall corners (where two walls meet, floor to
// ceiling), each wall's floor line and ceiling line, and the free ends of walls (door and opening sides).
// How: the map points between floor + 0.3 m and ceiling - 0.3 m are counted in 3 cm floor cells; cells with a column of
// points are wall. Straight walls are found with a Hough transform on those cells, refitted by least squares, cut at
// gaps over 25 cm and merged when they continue each other. Two walls whose ends meet make a corner.
// measure.js asks snap(x, y, view, ev): the nearest edge drawn within 14 px (26 px for a finger) of the pointer, and the
// point on it closest to the pointer's ray. An edge hidden behind a nearer surface is skipped.
// Everything is computed in the browser from the web cloud (data/cloud.bin), once, the first time it is needed.
(() => {
'use strict';
const V = window.__viewer, NT = window.__notes, C = window.__cloud;
if (!V || !NT) return;
const on = (() => { try { return /[?&]edges=1\b/.test(location.search) || localStorage.getItem('robot360.edges') === '1'; } catch { return false; } })();
const { T, D2R, st } = V;
const CAM = T.camera || { floorZ: -0.58, ceilZ: 2.15 };
const RES = 0.03, BAND = 0.3;
let S = null;   // { walls, lines, ms }

function build() {
  const P = NT.cloud; if (!P) return null;
  const t0 = performance.now(), FZ = CAM.floorZ, CZ = CAM.ceilZ, zLo = FZ + BAND, zHi = CZ - BAND;
  // 1. floor cells with a column of points
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < P.length; k += 3) { const z = P[k + 2]; if (z <= zLo || z >= zHi) continue; const x = P[k], y = P[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!isFinite(x0)) return null;
  x0 -= 0.005; y0 -= 0.005;   // the web cloud is on a 1 cm grid: cell borders half-way between its values, so each 3 cm cell holds 3 of them
  const W = Math.ceil((x1 - x0) / RES) + 1, H = Math.ceil((y1 - y0) / RES) + 1, cnt = new Uint16Array(W * H), sx = new Float64Array(W * H), sy = new Float64Array(W * H);
  for (let k = 0; k < P.length; k += 3) { const z = P[k + 2]; if (z <= zLo || z >= zHi) continue; const i = Math.floor((P[k + 1] - y0) / RES) * W + Math.floor((P[k] - x0) / RES); if (cnt[i] < 65535) { cnt[i]++; sx[i] += P[k]; sy[i] += P[k + 1]; } }
  const minCol = Math.max(6, Math.round(0.15 * (zHi - zLo) / RES));   // 15 % of the band height has points
  const cx = [], cy = [], cw = [];
  for (let i = 0; i < cnt.length; i++) if (cnt[i] >= minCol) { cx.push(sx[i] / cnt[i]); cy.push(sy[i] / cnt[i]); /* the points' own mean: no half-cell bias */ cw.push(Math.min(cnt[i], 40)); }
  const n = cx.length, alive = new Uint8Array(n).fill(1);
  // 2. Hough: 1 deg x 3 cm
  const NA = 180, cs = new Float32Array(NA), sn = new Float32Array(NA);
  for (let a = 0; a < NA; a++) { cs[a] = Math.cos(a * D2R); sn[a] = Math.sin(a * D2R); }
  const RMAX = Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(y0), Math.abs(y1))) + 1, NR = Math.ceil(2 * RMAX / RES) + 1;
  const acc = new Float32Array(NA * NR);
  const vote = (j, s) => { for (let a = 0; a < NA; a++) acc[a * NR + Math.floor((cx[j] * cs[a] + cy[j] * sn[a] + RMAX) / RES)] += s * cw[j]; };
  for (let j = 0; j < n; j++) vote(j, 1);
  const minVote = 0.5 / RES * minCol;   // about 50 cm of wall at least a quarter of the band high
  const walls = [];
  for (let iter = 0; iter < 400; iter++) {
    let bi = 0; for (let i = 1; i < acc.length; i++) if (acc[i] > acc[bi]) bi = i;
    if (acc[bi] < minVote) break;
    const a = Math.floor(bi / NR), rho = (bi % NR + 0.5) * RES - RMAX, nx = cs[a], ny = sn[a];
    const on = []; for (let j = 0; j < n; j++) if (alive[j] && Math.abs(cx[j] * nx + cy[j] * ny - rho) < 0.04) on.push(j);
    if (on.length < 5) { acc[bi] = 0; continue; }
    // runs along the line, cut at gaps > 25 cm
    const ux = -ny, uy = nx; on.sort((p, q) => (cx[p] * ux + cy[p] * uy) - (cx[q] * ux + cy[q] * uy));
    let r0 = 0; const runs = [];
    for (let k = 1; k <= on.length; k++) {
      const gap = k < on.length ? (cx[on[k]] - cx[on[k - 1]]) * ux + (cy[on[k]] - cy[on[k - 1]]) * uy : Infinity;
      if (gap > 0.25) { runs.push(on.slice(r0, k)); r0 = k; }
    }
    let used = 0;
    for (const run of runs) {
      const f = fit(run); if (!f || f.len < 0.4 || f.sd > 0.04) continue;
      walls.push(f); for (const j of run) { alive[j] = 0; vote(j, -1); } used++;
    }
    if (!used) for (let da = -1; da <= 1; da++) for (let dr = -2; dr <= 2; dr++) { const aa = (a + da + NA) % NA, rr = bi % NR + dr; if (rr >= 0 && rr < NR) acc[aa * NR + rr] = 0; }   // no wall on this line (clutter, or crossings of other walls): don't pick it again
  }
  function fit(run) {
    if (run.length < 12) return null;
    let mx = 0, my = 0, sw = 0; for (const j of run) { mx += cx[j] * cw[j]; my += cy[j] * cw[j]; sw += cw[j]; } mx /= sw; my /= sw;
    let sxx = 0, sxy = 0, syy = 0; for (const j of run) { const a = cx[j] - mx, b = cy[j] - my; sxx += cw[j] * a * a; sxy += cw[j] * a * b; syy += cw[j] * b * b; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), u = [Math.cos(th), Math.sin(th)], nn = [-u[1], u[0]];
    let s0 = Infinity, s1 = -Infinity, v = 0; for (const j of run) { const s = (cx[j] - mx) * u[0] + (cy[j] - my) * u[1], t = (cx[j] - mx) * nn[0] + (cy[j] - my) * nn[1]; if (s < s0) s0 = s; if (s > s1) s1 = s; v += cw[j] * t * t; }
    s0 -= RES / 2; s1 += RES / 2;
    return { a: [mx + u[0] * s0, my + u[1] * s0], b: [mx + u[0] * s1, my + u[1] * s1], u, n: nn, m: [mx, my], len: s1 - s0, sd: Math.sqrt(v / sw) };
  }
  // 3. merge walls that continue each other (same line within 7 cm and 2 deg, gap under 30 cm)
  for (let again = true; again;) {
    again = false;
    outer: for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
      const A = walls[i], B = walls[j]; if (Math.abs(A.u[0] * B.u[0] + A.u[1] * B.u[1]) < Math.cos(2 * D2R)) continue;
      const off = p => Math.abs((p[0] - A.m[0]) * A.n[0] + (p[1] - A.m[1]) * A.n[1]), along = p => (p[0] - A.m[0]) * A.u[0] + (p[1] - A.m[1]) * A.u[1];
      if (off(B.a) > 0.07 || off(B.b) > 0.07) continue;
      const sa0 = along(A.a), sa1 = along(A.b), sb = [along(B.a), along(B.b)].sort((p, q) => p - q);
      const lo = Math.min(sa0, sa1), hi = Math.max(sa0, sa1); if (sb[0] > hi + 0.3 || sb[1] < lo - 0.3) continue;
      const w = A.len / (A.len + B.len), s0 = Math.min(lo, sb[0]), s1 = Math.max(hi, sb[1]);
      const m = A.m; A.a = [m[0] + A.u[0] * s0, m[1] + A.u[1] * s0]; A.b = [m[0] + A.u[0] * s1, m[1] + A.u[1] * s1]; A.len = s1 - s0; A.sd = w * A.sd + (1 - w) * B.sd;
      walls.splice(j, 1); again = true; break outer;
    }
  }
  // 4. corners (two walls meeting within 30 cm of an end of each) and free ends (an opening's side)
  // each wall's height: from the map points within 4 cm of it (a crate or counter stops short of the ceiling; its top
  // edge is an edge too). z0 / z1: 2nd and 98th percentile.
  for (const w of walls) {
    const zs = [], L = w.len;
    for (let k = 0; k < P.length; k += 3) {
      const dx = P[k] - w.a[0], dy = P[k + 1] - w.a[1], s = dx * w.u[0] + dy * w.u[1]; if (s < 0 || s > L) continue;
      const z = P[k + 2]; if (z > FZ + 0.08 && z < CZ - 0.08 && Math.abs(dx * w.n[0] + dy * w.n[1]) < 0.04) zs.push(z);   // not the floor / ceiling it stands on
    }
    zs.sort((p, q) => p - q); const q = f => zs[Math.min(zs.length - 1, Math.floor(f * zs.length))];
    w.z0 = zs.length ? q(0.02) : FZ; w.z1 = zs.length ? q(0.98) : CZ;
    if (w.z0 < FZ + 0.15) w.z0 = FZ; if (w.z1 > CZ - 0.2) w.z1 = CZ;   // reaches the floor / ceiling: use the map's floor and ceiling
  }
  const lines = [], ends = [];
  const hyp = (...v) => Math.hypot(...v);
  for (const w of walls) for (const e of [w.a, w.b]) ends.push({ w, e, used: false });
  const corners = [];
  for (const E of ends) {
    if (E.used) continue;
    let best = null;
    for (const F of ends) {
      if (F.w === E.w || F.used) continue;
      const A = E.w, B = F.w, cr = A.u[0] * B.u[1] - A.u[1] * B.u[0]; if (Math.abs(cr) < Math.sin(30 * D2R)) continue;
      const dx = B.m[0] - A.m[0], dy = B.m[1] - A.m[1], s = (dx * B.u[1] - dy * B.u[0]) / cr, X = [A.m[0] + A.u[0] * s, A.m[1] + A.u[1] * s];
      const dE = hyp(X[0] - E.e[0], X[1] - E.e[1]), dF = hyp(X[0] - F.e[0], X[1] - F.e[1]);
      if (dE < 0.3 && dF < 0.3 && (!best || dE + dF < best.d)) best = { d: dE + dF, X, F };
    }
    if (best) { E.used = best.F.used = true; corners.push({ p: best.X, sd: Math.hypot(E.w.sd, best.F.w.sd), z0: Math.max(E.w.z0, best.F.w.z0), z1: Math.min(E.w.z1, best.F.w.z1) }); }
  }
  for (const c of corners) lines.push({ kind: 'corner', a: [c.p[0], c.p[1], c.z0], b: [c.p[0], c.p[1], c.z1], sd: c.sd });
  for (const E of ends) if (!E.used && E.w.len >= 0.8) {
    // a free end only if the line beyond it is open floor for 40 cm (no wall cells): a door or opening side
    const out = E.e === E.w.a ? [-E.w.u[0], -E.w.u[1]] : E.w.u; let blocked = 0;
    for (let s = 0.06; s <= 0.4; s += RES) { const x = E.e[0] + out[0] * s, y = E.e[1] + out[1] * s, i = Math.floor((y - y0) / RES) * W + Math.floor((x - x0) / RES); if (i >= 0 && i < cnt.length && cnt[i] >= 2) blocked++; }
    if (!blocked) lines.push({ kind: 'end', a: [E.e[0], E.e[1], E.w.z0], b: [E.e[0], E.e[1], E.w.z1], sd: E.w.sd + 0.02 });   // where a wall stops is less sure than where it is
  }
  for (const w of walls) {
    if (w.z0 === FZ) lines.push({ kind: 'floor', a: [w.a[0], w.a[1], FZ], b: [w.b[0], w.b[1], FZ], sd: w.sd });
    lines.push({ kind: w.z1 === CZ ? 'ceiling' : 'top', a: [w.a[0], w.a[1], w.z1], b: [w.b[0], w.b[1], w.z1], sd: Math.hypot(w.sd, w.z1 === CZ ? 0 : 0.02) });
  }
  return { walls, lines, corners: corners.length, ms: Math.round(performance.now() - t0) };
}
const get = () => { if (!S && NT.cloud) S = build(); return S; };

// ---------------- snapping ----------------
const NAME = { corner: 'wall corner', end: 'end of a wall (door / opening side)', floor: 'wall-floor line', ceiling: 'wall-ceiling line', top: 'top edge' };
const PX = ev => ev && ev.pointerType && ev.pointerType !== 'mouse' ? 26 : 14;
function rayAt(x, y, view) {
  if (view === 'cloud') { const r = C && C.ray(x, y); return r ? { o: r.o, u: r.d } : null; }
  const cam = NT.camAt(st.frame), [lon, lat] = NT.screenToDir(x, y), a = lon * D2R, b = lat * D2R, d = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
  const s = Math.sin(cam.K), c = Math.cos(cam.K);
  return { o: [cam.x, cam.y, cam.z], u: [s * d[0] + c * d[2], -c * d[0] + s * d[2], d[1]], cam, dir: [lon, lat] };
}
function closestOnSeg(o, u, a, b) {   // point on a-b nearest the ray o + t u, and t
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], du = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], wd = w[0] * d[0] + w[1] * d[1] + w[2] * d[2], wu = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
  const den = dd - du * du; let s = den > 1e-9 ? (wd - du * wu) / den : 0; s = Math.max(0, Math.min(1, s));
  const p = [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s], t = (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1] + (p[2] - o[2]) * u[2];
  return { p, t };
}
function screenDist(P, a, b, x, y) {   // distance on screen from (x, y) to the projected segment (sampled)
  let best = Infinity, prev = null;
  for (let k = 0; k <= 20; k++) {
    const t = k / 20, s = P([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    if (s && prev) { const ex = s[0] - prev[0], ey = s[1] - prev[1], L2 = ex * ex + ey * ey; let q = L2 ? ((x - prev[0]) * ex + (y - prev[1]) * ey) / L2 : 0; q = Math.max(0, Math.min(1, q)); best = Math.min(best, Math.hypot(prev[0] + q * ex - x, prev[1] + q * ey - y)); }
    prev = s;
  }
  return best;
}
// the depth of the first surface along the ray (to skip edges hidden behind it)
function surfaceT(R, view, x, y) {
  if (view === 'cloud') { const h = C.pick(x, y); return h ? Math.hypot(h.p[0] - R.o[0], h.p[1] - R.o[1], h.p[2] - R.o[2]) : Infinity; }
  const h = NT.raycast(R.cam, R.u); return h ? h.t : Infinity;
}
function snap(x, y, view, ev) {
  const s = get(); if (!s) return null;
  const R = rayAt(x, y, view); if (!R) return null;
  const P = view === 'cloud' ? p => C.project(p) : p => NT.project(p), lim = PX(ev);
  const cand = [];
  for (const L of s.lines) {
    const mx = (L.a[0] + L.b[0]) / 2, my = (L.a[1] + L.b[1]) / 2;
    if (Math.hypot(mx - R.o[0], my - R.o[1]) > 25 + Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1])) continue;
    const d = screenDist(P, L.a, L.b, x, y); if (d <= lim) cand.push({ L, d });
  }
  if (!cand.length) return null;
  cand.sort((p, q) => p.d - q.d);
  const surf = surfaceT(R, view, x, y);
  // not behind the surface the pointer is on (generous: a ray that runs along a wall meets its own points early)
  const seen = t => t >= 0.3 && t <= surf + 0.3 + 0.1 * t;
  // 1. a corner's (or opening side's) foot or top under the pointer: that exact point (a little wider catch)
  let best = null;
  for (const c of cand) {
    if (c.L.kind !== 'corner' && c.L.kind !== 'end') continue;
    for (const [p, at] of [[c.L.a, c.L.a[2] === CAM.floorZ ? 'floor' : 'bottom'], [c.L.b, c.L.b[2] === CAM.ceilZ ? 'ceiling' : 'top']]) {
      const S2 = P(p); if (!S2) continue; const d = Math.hypot(S2[0] - x, S2[1] - y); if (d > lim) continue;
      const t = Math.hypot(p[0] - R.o[0], p[1] - R.o[1], p[2] - R.o[2]); if (!seen(t)) continue;
      if (!best || d < best.d) best = { d, p, t, kind: c.L.kind + '@' + at, sd: c.L.sd };
    }
  }
  if (best) return out(best.p, best.t, best.kind, best.sd, R);
  // 2. the nearest line on screen. On a floor / ceiling / top line the point along it is where the ray meets that
  // height (the closest point to the ray slides far along a line seen end-on, 9 Dec run 003: 0.5 m off at 4 m)
  for (const c of cand) {
    if (c.d > lim * 0.75 && cand.some(o => o !== c && o.d < c.d)) continue;
    let q;
    if (c.L.a[2] === c.L.b[2] && Math.abs(R.u[2]) > 0.06) {
      const t = (c.L.a[2] - R.o[2]) / R.u[2]; if (t < 0.3) continue;
      const h = [R.o[0] + R.u[0] * t, R.o[1] + R.u[1] * t], d = [c.L.b[0] - c.L.a[0], c.L.b[1] - c.L.a[1]], L2 = d[0] * d[0] + d[1] * d[1];
      const k = Math.max(0, Math.min(1, ((h[0] - c.L.a[0]) * d[0] + (h[1] - c.L.a[1]) * d[1]) / L2)), p = [c.L.a[0] + d[0] * k, c.L.a[1] + d[1] * k, c.L.a[2]];
      if (Math.hypot(p[0] - h[0], p[1] - h[1]) > 0.25 + 0.03 * t) continue;   // the ray meets that height far from the line
      q = { p, t: Math.hypot(p[0] - R.o[0], p[1] - R.o[1], p[2] - R.o[2]) };
    } else q = closestOnSeg(R.o, R.u, c.L.a, c.L.b);
    if (!seen(q.t)) continue;
    return out(q.p, q.t, c.L.kind, c.L.sd, R);
  }
  return null;
}
function out(p, t, kind, sd, R) {
  const r3 = v => Math.round(v * 1000) / 1000, err = Math.hypot(RES / 2, sd);
  return { p: p.map(r3), src: 'lidar', err: r3(err), range: r3(t), snapped: 'edge', kind, ...(R.dir ? { dir: R.dir } : {}) };
}
const label = kind => { const [k, at] = kind.split('@'), n = k === 'corner' ? 'corner' : k === 'end' ? 'wall end' : NAME[k] || k; return at ? `${n} at the ${at}` : n; };
// a coarse depth panorama of the map from the 360 camera at frame f (0.5 deg cells, nearest point, widened by one cell):
// the edges drawn on the 360 view leave out what is behind a nearer surface
let depth = null;
function depthAt(f) {
  if (depth && depth.f === f) return depth;
  const P = NT.cloud, cam = NT.camAt(f), W = 720, H = 360, d = new Float32Array(W * H).fill(Infinity), s = Math.sin(cam.K), c = Math.cos(cam.K);
  for (let k = 0; k < P.length; k += 3) {
    const vx = P[k] - cam.x, vy = P[k + 1] - cam.y, vz = P[k + 2] - cam.z, r = Math.hypot(vx, vy, vz); if (r < 0.3 || r > 30) continue;
    const dx = s * vx - c * vy, dz = c * vx + s * vy, u = Math.floor((Math.atan2(dx, dz) / (2 * Math.PI) + 0.5) * W) % W, v = Math.min(H - 1, Math.floor((0.5 - Math.asin(vz / r) / Math.PI) * H)), i = v * W + u;
    if (r < d[i]) d[i] = r;
  }
  const e = new Float32Array(W * H);
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { let m = Infinity; for (let dv = -1; dv <= 1; dv++) { const vv = v + dv; if (vv < 0 || vv >= H) continue; for (let du = -1; du <= 1; du++) { const x = d[vv * W + (u + du + W) % W]; if (x < m) m = x; } } e[v * W + u] = m; }
  depth = { f, cam, W, H, d: e, s, c };
  return depth;
}
function visible360(D, p) {
  const vx = p[0] - D.cam.x, vy = p[1] - D.cam.y, vz = p[2] - D.cam.z, r = Math.hypot(vx, vy, vz);
  const dx = D.s * vx - D.c * vy, dz = D.c * vx + D.s * vy, u = Math.floor((Math.atan2(dx, dz) / (2 * Math.PI) + 0.5) * D.W) % D.W, v = Math.min(D.H - 1, Math.floor((0.5 - Math.asin(vz / r) / Math.PI) * D.H));
  return r <= D.d[v * D.W + u] + 0.25 + 0.03 * r;
}
// faint lines for the snappable edges near the camera / eye (drawn while measuring with snapping on)
function draw(ctx, view, P, line) {
  const s = get(); if (!s) return;
  const D = view === '360' ? depthAt(st.frame) : null;
  const R = view === 'cloud' ? (C && C.ray(innerWidth / 2, innerHeight / 2)) : null, cam = view === '360' ? NT.camAt(st.frame) : null;
  const o = cam ? [cam.x, cam.y] : R ? R.o : null;
  ctx.save(); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
  for (const L of s.lines) {
    if (o && Math.min(Math.hypot(L.a[0] - o[0], L.a[1] - o[1]), Math.hypot(L.b[0] - o[0], L.b[1] - o[1])) > 9) continue;
    ctx.strokeStyle = L.kind === 'corner' ? 'rgba(255,90,90,.75)' : L.kind === 'end' ? 'rgba(230,90,255,.7)' : 'rgba(120,220,255,.55)';
    // in pieces: the visible parts only (360 view), clipped to what is in front of the eye
    const n = 40; let run = [];
    const flush = () => { if (run.length >= 2) { ctx.beginPath(); run.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); } run = []; };
    for (let k = 0; k <= n; k++) {
      const t = k / n, q = [L.a[0] + (L.b[0] - L.a[0]) * t, L.a[1] + (L.b[1] - L.a[1]) * t, L.a[2] + (L.b[2] - L.a[2]) * t];
      const S2 = (!D || visible360(D, q)) ? P(q) : null; if (S2) run.push(S2); else flush();
    }
    flush();
  }
  ctx.restore();
}
window.__edges = { on, snap, draw, label, get structure() { return get(); }, rebuild() { S = null; return get(); } };
})();
