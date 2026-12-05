// Lidar cloud: reading, floor/ceiling heights, packing for the viewer, and fitting where the 360 camera sits on
// the robot by matching the cloud's structure edges (rendered as a 360 picture) with edges in real frames.
// Camera model: camera position = robot (x, y) + R(heading) * (dfwd, dleft), height cz (map z);
//               image longitude of a world azimuth az: lon = fwd + (heading - az) + dyaw   (right = +)
import { readFileSync } from 'node:fs';
import { D2R, wrap180 } from './util.mjs';

export function readPcd(file) {
  const buf = readFileSync(file);
  const m = /DATA (\w+)\r?\n/.exec(buf.subarray(0, 4096).toString('latin1'));
  if (!m) throw new Error(`${file}: not a PCD file`);
  const headEnd = m.index + m[0].length, head = buf.subarray(0, headEnd).toString('latin1');
  const get = k => ((new RegExp(`^${k} ([^\\r\\n]+)`, 'm').exec(head) || [])[1] || '').trim().split(/\s+/);
  const fields = get('FIELDS'), sizes = get('SIZE').map(Number), types = get('TYPE'), counts = get('COUNT').length === fields.length ? get('COUNT').map(Number) : fields.map(() => 1);
  const n = Number(get('POINTS')[0]);
  const xyz = new Float32Array(n * 3), idx = ['x', 'y', 'z'].map(f => fields.indexOf(f));
  if (idx.some(i => i < 0)) throw new Error(`${file}: no x y z fields`);
  const ii = fields.indexOf('intensity'), intensity = ii >= 0 ? new Float32Array(n) : null;   // kept for the LAS export
  if (m[1] === 'binary') {
    const off = []; let o = 0; fields.forEach((_, i) => { off.push(o); o += sizes[i] * counts[i]; }); const stride = o;
    for (const i of idx) if (types[i] !== 'F' || sizes[i] !== 4) throw new Error(`${file}: x y z must be float32`);
    for (let p = 0; p < n; p++) { const b = headEnd + p * stride; for (let k = 0; k < 3; k++) xyz[3 * p + k] = buf.readFloatLE(b + off[idx[k]]); }
    if (intensity) { const rd = types[ii] === 'F' && sizes[ii] === 4 ? (b => buf.readFloatLE(b)) : types[ii] === 'U' && sizes[ii] === 2 ? (b => buf.readUInt16LE(b)) : types[ii] === 'U' && sizes[ii] === 1 ? (b => buf.readUInt8(b)) : null;
      if (rd) for (let p = 0; p < n; p++) intensity[p] = rd(headEnd + p * stride + off[ii]); }
  } else if (m[1] === 'ascii') {
    const lines = buf.subarray(headEnd).toString('latin1').split(/\r?\n/);
    for (let p = 0; p < n; p++) { const v = lines[p].trim().split(/\s+/); for (let k = 0; k < 3; k++) xyz[3 * p + k] = Number(v[idx[k]]); if (intensity) intensity[p] = Number(v[ii]) || 0; }
  } else throw new Error(`${file}: PCD "${m[1]}" format is not supported (binary or ascii only)`);
  return { n, xyz, intensity };
}

// Floor = densest 5 cm height band below the lidar; ceiling = densest band 1.8-8 m above the floor.
export function floorCeil(xyz) {
  const B = 0.05, h = new Map(); for (let i = 2; i < xyz.length; i += 3) { const b = Math.floor(xyz[i] / B); h.set(b, (h.get(b) || 0) + 1); }
  const densest = (lo, hi) => { let best = null; for (const [b, c] of h) { const z = (b + 0.5) * B; if (z >= lo && z <= hi && (!best || c > best.c)) best = { z, c }; } return best; };
  const f = densest(-1.6, -0.2), floorZ = f ? +f.z.toFixed(2) : -0.58, c = densest(floorZ + 1.8, floorZ + 8);
  return { floorZ, ceilZ: c ? +c.z.toFixed(2) : floorZ + 2.7, found: { floor: !!f, ceil: !!c } };
}

export function voxel(xyz, V) {
  const seen = new Set(), keep = [];
  for (let i = 0; i < xyz.length; i += 3) { const k = `${Math.floor(xyz[i] / V)},${Math.floor(xyz[i + 1] / V)},${Math.floor(xyz[i + 2] / V)}`; if (seen.has(k)) continue; seen.add(k); keep.push(xyz[i], xyz[i + 1], xyz[i + 2]); }
  return Float32Array.from(keep);
}

// Viewer cloud: points within `radius` m (horizontal) of the path, on a `vox` grid, Int16 centimetres x, y, z.
export function packForViewer(xyz, path, radius = 45, vox = 0.03) {
  const near = new Set(), rc = Math.ceil(radius);
  for (const [px, py] of path) { const cx = Math.floor(px), cy = Math.floor(py); for (let i = -rc; i <= rc; i++) for (let j = -rc; j <= rc; j++) if (i * i + j * j <= rc * rc) near.add(`${cx + i},${cy + j}`); }
  const seen = new Set(), keep = []; let clipped = 0;
  for (let i = 0; i < xyz.length; i += 3) {
    const x = xyz[i], y = xyz[i + 1], z = xyz[i + 2];
    if (!near.has(`${Math.floor(x)},${Math.floor(y)}`)) continue;
    const k = `${Math.floor(x / vox)},${Math.floor(y / vox)},${Math.floor(z / vox)}`; if (seen.has(k)) continue; seen.add(k);
    if (Math.abs(x) > 327 || Math.abs(y) > 327 || Math.abs(z) > 327) { clipped++; continue; }
    keep.push(Math.round(x * 100), Math.round(y * 100), Math.round(z * 100));
  }
  return { data: Int16Array.from(keep), clipped };
}

const W = 1024, H = 512, R_MAX = 12;
function blur(a, r) {
  const t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * W + ((x + k + W) % W)]; t[y * W + x] = s / (2 * r + 1); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy < 0 || yy >= H) continue; s += t[yy * W + x]; c++; } o[y * W + x] = s / c; }
  return o;
}
function edgeMap(g) {
  const e = new Float32Array(W * H), G = (yy, xx) => g[yy * W + ((xx + W) % W)];
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const gx = G(y - 1, x + 1) + 2 * G(y, x + 1) + G(y + 1, x + 1) - G(y - 1, x - 1) - 2 * G(y, x - 1) - G(y + 1, x - 1);
    const gy = G(y + 1, x - 1) + 2 * G(y + 1, x) + G(y + 1, x + 1) - G(y - 1, x - 1) - 2 * G(y - 1, x) - G(y - 1, x + 1);
    e[y * W + x] = Math.hypot(gx, gy);
  }
  const b = blur(e, 2); let m = 0; for (const v of b) m += v; m /= b.length; for (let i = 0; i < b.length; i++) b[i] /= m || 1;
  return b;
}

// frames: [{ f, gray (1024x512 Buffer), r: { x, y, h, fwd } }]  (fwd without the mount yaw: that is what this finds)
export function calibrate({ cloud, frames, floorZ, ceilZ, prior, log = () => { } }) {
  const P = cloud, NP = P.length / 3, FLOOR = floorZ + 0.11, CEIL = ceilZ - 0.2;
  const V0 = Math.floor(H * (0.5 - 65 / 180)), V1 = Math.floor(H * (0.5 + 42 / 180)); // skip the poles and the robot body
  const fr = frames.map(p => {
    const near = []; for (let i = 0; i < NP; i++) { const dx = P[3 * i] - p.r.x, dy = P[3 * i + 1] - p.r.y; if (dx * dx + dy * dy < (R_MAX + 1) ** 2) near.push(i); }
    return { ...p, edge: edgeMap(p.gray), near: Int32Array.from(near) };
  });
  function render(f, q) {
    const { r } = f, ch = Math.cos(r.h * D2R), sh = Math.sin(r.h * D2R);
    const cx = r.x + q.dfwd * ch - q.dleft * sh, cy = r.y + q.dfwd * sh + q.dleft * ch, cz = q.cz;
    const depth = new Float32Array(W * H).fill(Infinity), cls = new Uint8Array(W * H);
    for (const i of f.near) {
      const vx = P[3 * i] - cx, vy = P[3 * i + 1] - cy, z = P[3 * i + 2], vz = z - cz, hd = Math.hypot(vx, vy);
      if (hd > R_MAX || hd < 0.25) continue;
      const d = Math.hypot(hd, vz), az = Math.atan2(vy, vx) / D2R, el = Math.atan2(vz, hd) / D2R;
      let lon = r.fwd + (r.h - az) + q.dyaw; lon = ((lon + 180) % 360 + 360) % 360 - 180;
      const u = Math.floor((lon / 360 + 0.5) * W), v = Math.floor((0.5 - el / 180) * H);
      const c = z < FLOOR ? 1 : z > CEIL ? 3 : 2, rad = Math.min(3, Math.floor(4 / d));
      for (let dv = -rad; dv <= rad; dv++) { const vv = v + dv; if (vv < 0 || vv >= H) continue;
        for (let du = -rad; du <= rad; du++) { const k = vv * W + ((u + du + W) % W); if (d < depth[k]) { depth[k] = d; cls[k] = c; } } }
    }
    return { depth, cls };
  }
  function cloudEdges({ depth, cls }) {
    const out = [];
    for (let v = V0; v < V1; v++) for (let u = 0; u < W; u++) {
      const k = v * W + u, a = depth[k]; if (!isFinite(a)) continue;
      for (const k2 of [v * W + ((u + 1) % W), (v + 1) * W + u]) { const b = depth[k2]; if (!isFinite(b)) continue;
        if (cls[k] !== cls[k2] || Math.abs(Math.log(a / b)) > 0.18) { out.push(a < b ? k : k2); break; } }
    }
    return out;
  }
  const scoreOf = (q, detail = false) => {
    let s = 0; const per = [];
    for (const f of fr) { const e = cloudEdges(render(f, q)); let t = 0; for (const k of e) t += f.edge[k]; const m = e.length ? t / e.length : 0; per.push(m); s += m; }
    return detail ? { s: s / fr.length, per } : s / fr.length;
  };

  // 1) yaw over the full circle: a yaw change only slides the rendered edges sideways, so render once and slide
  const q0 = { cz: prior.cz, dfwd: prior.dfwd, dleft: prior.dleft, dyaw: 0 }, cs = new Float64Array(W);
  for (const f of fr) {
    const e = cloudEdges(render(f, q0)); if (!e.length) continue;
    const us = Int32Array.from(e, k => k % W), vs = Int32Array.from(e, k => Math.floor(k / W) * W);
    for (let s = 0; s < W; s++) { let t = 0; for (let j = 0; j < us.length; j++) { let u = us[j] + s; if (u >= W) u -= W; t += f.edge[vs[j] + u]; } cs[s] += t / us.length / fr.length; }
  }
  let bs = 0; for (let s = 1; s < W; s++) if (cs[s] > cs[bs]) bs = s;
  let second = -1, ss = -1; for (let s = 0; s < W; s++) { const d = Math.min(Math.abs(s - bs), W - Math.abs(s - bs)); if (d * 360 / W > 20 && cs[s] > second) { second = cs[s]; ss = s; } }
  const yaw0 = wrap180(bs * 360 / W), base = cs.reduce((a, b) => a + b, 0) / W;
  log(`  yaw search: best ${yaw0.toFixed(1)} deg (score ${cs[bs].toFixed(3)}), next best ${wrap180(ss * 360 / W).toFixed(1)} deg (${second.toFixed(3)}), average ${base.toFixed(3)}`);

  // 2) fine fit of height, offsets and yaw
  let q = { ...q0, dyaw: yaw0 }; const step = { cz: 0.16, dfwd: 0.16, dleft: 0.16, dyaw: 3.2 };
  let best = scoreOf(q);
  for (let it = 0; it < 6; it++) {
    let improved = true;
    while (improved) {
      improved = false;
      for (const key of Object.keys(step)) for (const sgn of [1, -1]) { const c = { ...q, [key]: q[key] + sgn * step[key] }; const s = scoreOf(c); if (s > best + 1e-5) { best = s; q = c; improved = true; } }
    }
    log(`  fit ${it + 1}/6: height ${q.cz.toFixed(3)} m, forward ${q.dfwd.toFixed(3)} m, left ${q.dleft.toFixed(3)} m, yaw ${q.dyaw.toFixed(2)} deg, score ${best.toFixed(4)}`);
    for (const k of Object.keys(step)) step[k] /= 2;
  }
  const det = scoreOf(q, true), czm = scoreOf({ ...q, cz: q.cz - 0.1 }), czp = scoreOf({ ...q, cz: q.cz + 0.1 });
  const overlay = f => {
    const e = cloudEdges(render(fr[f], q)), img = Buffer.alloc(W * H * 3), g = fr[f].gray;
    for (let i = 0; i < W * H; i++) img[3 * i] = img[3 * i + 1] = img[3 * i + 2] = g[i];
    for (const k of e) { img[3 * k] = 255; img[3 * k + 1] = 40; img[3 * k + 2] = 40; }
    return img;
  };
  return { q: { cz: +q.cz.toFixed(3), dfwd: +q.dfwd.toFixed(3), dleft: +q.dleft.toFixed(3), dyaw: +q.dyaw.toFixed(2) }, score: best, perFrame: det.per,
    yawSearch: { yaw: yaw0, peak: cs[bs], second, secondYaw: wrap180(ss * 360 / W), average: base, ratio: (cs[bs] - base) / Math.max(1e-9, second - base) },
    heightCheck: { minus10: czm, plus10: czp }, overlay, W, H };
}
