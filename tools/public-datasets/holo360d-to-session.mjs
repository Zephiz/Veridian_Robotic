// Holo360D scene (360 frames + lidar depth + poses, https://huggingface.co/datasets/ouou123/Holo360D) -> a Robot360
// viewer folder, so the viewer can be tried on someone else's site and capture rig.
//   node tools/public-datasets/holo360d-to-session.mjs <scene zip(s) or folder ...> --out <session folder> [--fps 3] [--title "..."]
// Then:  node Robot360/pipeline/viewer-template/serve.mjs --session <session folder>
//
// What it does (no robot, no X5, no sync: the dataset already pairs every frame with a pose):
//   1. reads poses/<t>.txt (t x y z, then the 3x3 rotation row by row) and rgb/<t>.jpg
//   2. finds the image / pose convention from the data: back-projects two depth maps with each candidate and keeps the
//      one where they land on the same surfaces (and floor is down); prints the score of the best and the runner-up
//   3. point cloud from the depth maps (every 3rd pixel, 0.3-15 m, 1.5 cm grid) -> data/cloud.bin + data/cloud_full.las
//   4. floor / ceiling heights and a 5 cm occupancy grid drawn from the cloud -> data/occ_grid.png (0 wall, 254 free, 205 unknown)
//   5. the 360 frames levelled (handheld = tilted; the viewer assumes a level camera, like the X5 on the robot) and encoded
//      at the dataset's own frame rate -> media/pano_4k.mp4 (decode-checked), plus hover previews
//   6. data/track.js (window.TOUR) and data/viewer.json in the format process-session.mjs writes
// Licence of Holo360D: CC BY-NC 4.0 - internal testing only.
import { mkdirSync, writeFileSync, existsSync, rmSync, statSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { openArchive, readExr } from './lib.mjs';
import { packForViewer } from '../../Robot360/pipeline/lib/calib.mjs';
import { writeLas, checkLas } from '../../Robot360/pipeline/lib/las.mjs';
import { writeThumbs, saveImage, decodeCheck, FFMPEG, FFPROBE } from '../../Robot360/pipeline/lib/util.mjs';

const argv = process.argv.slice(2), opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const inputs = []; for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { i++; continue; } inputs.push(resolve(argv[i])); }
if (!inputs.length || !argv.includes('--out')) { console.error('usage: node holo360d-to-session.mjs <scene zip(s) or folder> --out <session folder> [--fps 3] [--title "..."]'); process.exit(2); }
const OUT = resolve(opt('--out')), V = join(OUT, 'viewer'), D2R = Math.PI / 180;
const t0run = Date.now(), log = (...a) => console.log(...a);

// ---------------------------------------------------------------- 1. frames and poses
const A = openArchive(inputs), names = [...A.keys()];
const scene = (names.find(n => /\/rgb\//.test(n)) || '').split('/')[0] || 'scene';
const TITLE = opt('--title', `Holo360D ${scene} (public dataset test)`), ID = `holo360d_${scene}`.toLowerCase();
const tsOf = n => +basename(n).replace(/\.(jpg|txt|exr)$/, '');
const rgb = new Map(names.filter(n => /\/rgb\/[^/]+\.jpg$/.test(n)).map(n => [tsOf(n).toFixed(6), n]));
const poseOf = new Map(names.filter(n => /\/poses\/\d+(\.\d+)?\.txt$/.test(n)).map(n => {
  const v = A.get(n)().toString().trim().split(/\s+/).map(Number); if (v.length !== 12 || !v.every(Number.isFinite)) throw new Error(`${n}: expected 12 numbers`);
  return [tsOf(n).toFixed(6), { t: v.slice(0, 3), M: v.slice(3) }];
}));
const depthNames = names.filter(n => /\/pointcloud_depth\/[^/]+\.exr$/.test(n)).sort();
let frames = [...rgb.keys()].filter(k => poseOf.has(k)).map(Number).sort((a, b) => a - b).map(ts => ({ ts, img: rgb.get(ts.toFixed(6)), pose: poseOf.get(ts.toFixed(6)) }));
log(`${scene}: ${rgb.size} frames, ${poseOf.size} poses, ${depthNames.length} depth maps; ${frames.length} frames have a pose`);
// drop isolated frames before a long gap at the start (the scene's first frame sits 10 s before the walk)
while (frames.length > 2 && frames[1].ts - frames[0].ts > 2) { log(`  dropping frame ${frames[0].ts} (${(frames[1].ts - frames[0].ts).toFixed(1)} s before the next)`); frames.shift(); }
const dts = frames.slice(1).map((f, i) => f.ts - frames[i].ts).sort((a, b) => a - b), dtMed = dts[dts.length >> 1];
const FPS = +opt('--fps', Math.round(1 / dtMed)), T0 = frames[0].ts;
log(`  frame spacing ${dtMed.toFixed(3)} s (${(1 / dtMed).toFixed(2)} per second), longest gap ${dts.at(-1).toFixed(2)} s; video at ${FPS} fps`);

// ---------------------------------------------------------------- 2. image / pose convention
// base direction of an equirect pixel: lon = -180..180 left to right, lat = +90 top; b = (cos lat sin lon, sin lat, cos lat cos lon)
// candidate camera direction d = S b (S = signed axis permutation), world X = R d r + o with R = M or M^T and o = t or -R t
const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], cands = [];
for (const p of perms) for (let sg = 0; sg < 8; sg++) for (const inv of [false, true]) for (const pos of ['t', '-Rt']) {
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let r = 0; r < 3; r++) S[3 * r + p[r]] = sg & (1 << r) ? -1 : 1; cands.push({ S, inv, pos });
}
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]); return o; };
const tr = a => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
// rotation base direction -> world, and camera position, for a pose under a candidate
const camRot = (c, P) => c.inv ? mul(tr(P.M), c.S) : mul(P.M, c.S);
// position: t itself, or -R^T t / -R t when the file holds the world-to-camera transform (Holo360D: t is the position, R transposed)
const camPos = (c, P) => c.pos === 't' ? P.t : apply(c.inv ? tr(P.M) : P.M, P.t).map(v => -v);
const depthCache = new Map();
function depthPoints(name, step) {   // [base dir x,y,z, range] for every step-th pixel with a return
  const key = name + '|' + step; if (depthCache.has(key)) return depthCache.get(key);
  const e = readExr(A.get(name)()), Z = Object.values(e.channels)[0], out = [];
  for (let v = 0; v < e.h; v += step) { const lat = (0.5 - (v + 0.5) / e.h) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let u = 0; u < e.w; u += step) { const r = Z[v * e.w + u]; if (!(r > 0.3 && r < 15)) continue; const lon = ((u + 0.5) / e.w - 0.5) * 2 * Math.PI; out.push(cl * Math.sin(lon), sl, cl * Math.cos(lon), r); } }
  const f = Float32Array.from(out); depthCache.set(key, f); return f;
}
const poseAtDepth = n => { const k = tsOf(n).toFixed(6); const p = poseOf.get(k); if (!p) throw new Error(`no pose for ${n}`); return p; };
function worldPts(c, name, step) {
  const P = poseAtDepth(name), R = camRot(c, P), o = camPos(c, P), d = depthPoints(name, step), out = new Float32Array(d.length / 4 * 3);
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { const r = d[i + 3]; out[j] = o[0] + r * (R[0] * d[i] + R[1] * d[i + 1] + R[2] * d[i + 2]); out[j + 1] = o[1] + r * (R[3] * d[i] + R[4] * d[i + 1] + R[5] * d[i + 2]); out[j + 2] = o[2] + r * (R[6] * d[i] + R[7] * d[i + 1] + R[8] * d[i + 2]); }
  return out;
}
function overlap(a, b, vox = 0.06) {   // share of b's points within one voxel of a's
  const s = new Set(); for (let i = 0; i < a.length; i += 3) s.add(`${Math.floor(a[i] / vox)},${Math.floor(a[i + 1] / vox)},${Math.floor(a[i + 2] / vox)}`);
  let hit = 0, n = 0;
  for (let i = 0; i < b.length; i += 3) { n++; const X = Math.floor(b[i] / vox), Y = Math.floor(b[i + 1] / vox), Z = Math.floor(b[i + 2] / vox); let ok = false;
    for (let dx = -1; dx <= 1 && !ok; dx++) for (let dy = -1; dy <= 1 && !ok; dy++) for (let dz = -1; dz <= 1 && !ok; dz++) if (s.has(`${X + dx},${Y + dy},${Z + dz}`)) ok = true; if (ok) hit++; }
  return hit / Math.max(1, n);
}
if (depthNames.length < 2) throw new Error('need at least two depth maps to work out the convention');
const pairs = [[1, 2], [2, 3], [Math.floor(depthNames.length / 2), Math.floor(depthNames.length / 2) + 1]].filter(([a, b]) => b < depthNames.length);
if (!pairs.length) pairs.push([0, 1]);
const scored = cands.map(c => ({ c, s: pairs.reduce((m, [a, b]) => m + overlap(worldPts(c, depthNames[a], 12), worldPts(c, depthNames[b], 12)), 0) / pairs.length }))
  .sort((a, b) => b.s - a.s);
// equal scores = the same world mapping written two ways; the runner-up is the best one that maps differently
const sameMap = (a, b) => { const P = poseAtDepth(depthNames[0]); const ra = camRot(a, P), rb = camRot(b, P), oa = camPos(a, P), ob = camPos(b, P); return ra.every((v, i) => Math.abs(v - rb[i]) < 1e-6) && oa.every((v, i) => Math.abs(v - ob[i]) < 1e-6); };
const best = scored[0], second = scored.find(x => !sameMap(x.c, best.c));
log(`  convention: depth maps agree on ${(best.s * 100).toFixed(1)}% of points (next best ${(second.s * 100).toFixed(1)}%)`);
if (best.s < 0.5 || best.s - second.s < 0.15) throw new Error('could not tell the image / pose convention apart - check the dataset');
const C = best.c;

// world up: the top of a 360 picture is up, so the world axis closest to the cameras' mean picture-up direction is up
const upMean = [0, 0, 0]; for (const f of frames) { const u = apply(camRot(C, f.pose), [0, 1, 0]); for (let i = 0; i < 3; i++) upMean[i] += u[i] / frames.length; }
const upAxis = [0, 1, 2].reduce((m, i) => (Math.abs(upMean[i]) > Math.abs(upMean[m]) ? i : m), 0), upSign = upMean[upAxis] > 0 ? 1 : -1;
if (Math.abs(upMean[upAxis]) < 0.8) throw new Error(`the cameras' up direction is not along a world axis (mean ${upMean.map(v => v.toFixed(2))}) - not a gravity-aligned map`);
// U: world -> z-up world (right-handed)
const U = (() => { const z = [0, 0, 0]; z[upAxis] = upSign; const x = [0, 0, 0]; x[(upAxis + 1) % 3] = 1; const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; return [...x, ...y, ...z]; })();
log(`  world up = ${upSign > 0 ? '+' : '-'}${'xyz'[upAxis]} of the dataset frame`);

// ---------------------------------------------------------------- 3. point cloud
const all = []; let raw = 0;
const seen = new Set(), VOX = 0.015;
for (const [k, n] of depthNames.entries()) {
  const w = worldPts(C, n, 3); raw += w.length / 3;
  for (let i = 0; i < w.length; i += 3) { const p = apply(U, [w[i], w[i + 1], w[i + 2]]); const key = `${Math.floor(p[0] / VOX)},${Math.floor(p[1] / VOX)},${Math.floor(p[2] / VOX)}`; if (seen.has(key)) continue; seen.add(key); all.push(p[0], p[1], p[2]); }
  process.stdout.write(`\r  point cloud: ${k + 1}/${depthNames.length} depth maps, ${(all.length / 3 / 1e6).toFixed(2)} M points   `);
}
depthCache.clear(); seen.clear();
const xyz = Float32Array.from(all); all.length = 0; const nPts = xyz.length / 3;
log(`\n  point cloud: ${nPts} points on a ${VOX * 100} cm grid from ${raw} depth samples`);

// ---------------------------------------------------------------- 4. per-frame camera, floor, ceiling, occupancy grid
const cams = frames.map(f => { const R = mul(U, camRot(C, f.pose)), o = apply(U, camPos(C, f.pose));
  const fwd = apply(R, [0, 0, 1]); return { o, R, K: Math.atan2(fwd[1], fwd[0]) / D2R, tilt: Math.acos(Math.min(1, Math.abs(apply(R, [0, 1, 0])[2]))) / D2R }; });
const camZ = cams.map(c => c.o[2]).sort((a, b) => a - b), cz = camZ[camZ.length >> 1];
const hist = new Map(); for (let i = 2; i < xyz.length; i += 3) { const b = Math.floor((xyz[i] - cz) / 0.05); hist.set(b, (hist.get(b) || 0) + 1); }
const densest = (lo, hi) => { let b = null; for (const [k, c] of hist) { const z = (k + 0.5) * 0.05; if (z >= lo && z <= hi && (!b || c > b.c)) b = { z, c }; } return b; };
const refine = z => { let s = 0, n = 0; for (let i = 2; i < xyz.length; i += 3) if (Math.abs(xyz[i] - z) < 0.04) { s += xyz[i]; n++; } return n ? s / n : z; };   // mean height of the peak's points
const fl = densest(-2.5, -0.3), floorZ = +refine(cz + (fl ? fl.z : -1.5)).toFixed(3), ce = densest(floorZ - cz + 1.8, floorZ - cz + 6), ceilZ = +refine(cz + (ce ? ce.z : floorZ - cz + 2.7)).toFixed(3);
const tilts = cams.map(c => c.tilt).sort((a, b) => a - b);
log(`  camera ${(cz - floorZ).toFixed(2)} m above the floor (spread ${(camZ.at(-1) - camZ[0]).toFixed(2)} m), ceiling ${(ceilZ - floorZ).toFixed(2)} m; camera tilt median ${tilts[tilts.length >> 1].toFixed(1)}°, max ${tilts.at(-1).toFixed(1)}°`);
const RES = 0.05, pad = 1;
let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
for (let i = 0; i < xyz.length; i += 3) { if (xyz[i + 2] < floorZ - 0.3 || xyz[i + 2] > ceilZ + 0.3) continue; x0 = Math.min(x0, xyz[i]); x1 = Math.max(x1, xyz[i]); y0 = Math.min(y0, xyz[i + 1]); y1 = Math.max(y1, xyz[i + 1]); }
const origin = [+(x0 - pad).toFixed(2), +(y0 - pad).toFixed(2)], GW = Math.ceil((x1 - x0 + 2 * pad) / RES), GH = Math.ceil((y1 - y0 + 2 * pad) / RES);
const wall = new Uint16Array(GW * GH), floorHit = new Uint16Array(GW * GH);
const cell = (x, y) => { const gx = Math.floor((x - origin[0]) / RES), gy = GH - 1 - Math.floor((y - origin[1]) / RES); return gx < 0 || gy < 0 || gx >= GW || gy >= GH ? -1 : gy * GW + gx; };
for (let i = 0; i < xyz.length; i += 3) { const z = xyz[i + 2], c = cell(xyz[i], xyz[i + 1]); if (c < 0) continue;
  if (z > floorZ + 0.25 && z < Math.min(ceilZ - 0.25, floorZ + 2.0)) wall[c]++; else if (Math.abs(z - floorZ) < 0.06) floorHit[c]++; }
const grid = new Uint8Array(GW * GH).fill(205);
for (let i = 0; i < grid.length; i++) grid[i] = wall[i] >= 4 ? 0 : floorHit[i] >= 1 ? 254 : 205;
for (const c of cams) { const k = cell(c.o[0], c.o[1]); if (k >= 0 && grid[k] !== 0) grid[k] = 254; }   // where the camera went is free
mkdirSync(join(V, 'data'), { recursive: true }); mkdirSync(join(V, 'media'), { recursive: true });
saveImage(join(V, 'data', 'occ_grid.png'), GW, GH, grid, 1);
log(`  floor plan ${GW} x ${GH} cells of ${RES * 100} cm (${(GW * RES).toFixed(1)} x ${(GH * RES).toFixed(1)} m)`);

// ---------------------------------------------------------------- 5. levelled 360 video
// video frame k shows the newest dataset frame at or before T0 + k / FPS (gaps hold the last picture)
const NV = Math.floor((frames.at(-1).ts - T0) * FPS + 1e-6) + 1, src = [];
for (let k = 0, j = 0; k < NV; k++) { const t = T0 + k / FPS + 0.02; while (j + 1 < frames.length && frames[j + 1].ts <= t) j++; src.push(j); }
const W = 2880, H = 1440, vid = join(V, 'media', 'pano_4k.mp4'), part = vid + '.part.mp4';
const probeImg = spawnSync(FFMPEG, ['-v', 'error', '-i', '-', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: A.get(frames[0].img)(), maxBuffer: 1e9 });
if (probeImg.status !== 0) throw new Error('cannot decode ' + frames[0].img);
const SW = Math.round(Math.sqrt(probeImg.stdout.length / 3 / 2)) * 2, SH = SW / 2;
log(`  levelling and encoding ${NV} frames (${SW} x ${SH} -> ${W} x ${H}, ${FPS} fps)`);
const enc = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
  '-pix_fmt', 'yuv420p', '-g', String(FPS), '-movflags', '+faststart', part], { stdio: ['pipe', 'inherit', 'inherit'] });
const encDone = new Promise((res, rej) => enc.on('close', c => (c === 0 ? res() : rej(new Error('encoder failed ' + c)))));
const sinLon = new Float32Array(W), cosLon = new Float32Array(W), sinLat = new Float32Array(H), cosLat = new Float32Array(H);
for (let u = 0; u < W; u++) { const a = ((u + 0.5) / W - 0.5) * 2 * Math.PI; sinLon[u] = Math.sin(a); cosLon[u] = Math.cos(a); }
for (let v = 0; v < H; v++) { const a = (0.5 - (v + 0.5) / H) * Math.PI; sinLat[v] = Math.sin(a); cosLat[v] = Math.cos(a); }
const outBuf = Buffer.alloc(W * H * 3); let lastJ = -1;
for (let k = 0; k < NV; k++) {
  const j = src[k];
  if (j !== lastJ) {
    const img = spawnSync(FFMPEG, ['-v', 'error', '-i', '-', '-vf', `scale=${SW}:${SH}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { input: A.get(frames[j].img)(), maxBuffer: 1e9 }).stdout;
    // viewer camera space (x right, y up, z forward) -> world (viewer's c2w with K) -> base direction of the dataset image
    const cm = cams[j], K = cm.K * D2R, s = Math.sin(K), c = Math.cos(K);
    const Cw = [s, 0, c, -c, 0, s, 0, 1, 0], Q = mul(tr(cm.R), Cw);
    for (let v = 0; v < H; v++) { const cl = cosLat[v], sl = sinLat[v];
      for (let u = 0; u < W; u++) {
        const dx = cl * sinLon[u], dy = sl, dz = cl * cosLon[u];
        const bx = Q[0] * dx + Q[1] * dy + Q[2] * dz, by = Q[3] * dx + Q[4] * dy + Q[5] * dz, bz = Q[6] * dx + Q[7] * dy + Q[8] * dz;
        let fx = (Math.atan2(bx, bz) / (2 * Math.PI) + 0.5) * SW - 0.5, fy = (0.5 - Math.asin(Math.max(-1, Math.min(1, by))) / Math.PI) * SH - 0.5;
        fy = Math.max(0, Math.min(SH - 1.001, fy)); const ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
        const xa = ((ix % SW) + SW) % SW, xb = (xa + 1) % SW, ra = iy * SW, rb = (iy + 1) * SW, o = (v * W + u) * 3;
        for (let ch = 0; ch < 3; ch++) outBuf[o + ch] = (img[(ra + xa) * 3 + ch] * (1 - ax) + img[(ra + xb) * 3 + ch] * ax) * (1 - ay) + (img[(rb + xa) * 3 + ch] * (1 - ax) + img[(rb + xb) * 3 + ch] * ax) * ay + 0.5;
      } }
    lastJ = j;
  }
  if (!enc.stdin.write(outBuf)) await new Promise(r => enc.stdin.once('drain', r));
  if (k % 10 === 0 || k === NV - 1) process.stdout.write(`\r  video ${k + 1}/${NV}   `);
}
enc.stdin.end(); await encDone; log('');
rmSync(vid, { force: true }); (await import('node:fs')).renameSync(part, vid);
const dc = await decodeCheck(vid); if (!dc.ok) throw new Error(`video decode check failed: ${dc.first}`);
const pr = spawnSync(FFPROBE, ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_read_frames,codec_name", "-of", "csv=p=0", vid], { encoding: "utf8" }).stdout.trim();
log(`  decode check OK: ${pr} (codec, width, height, frames)`);

// ---------------------------------------------------------------- 6. viewer data
// heading = direction of travel (smoothed over ~2 s), held while standing; fwd = where that is in the levelled picture
const span = Math.max(1, Math.round(FPS));
const heading = frames.map((_, j) => { const a = cams[Math.max(0, j - span)].o, b = cams[Math.min(frames.length - 1, j + span)].o; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.25 ? Math.atan2(b[1] - a[1], b[0] - a[0]) / D2R : null; });
for (let j = 0, last = null; j < heading.length; j++) { if (heading[j] === null) heading[j] = last; else last = heading[j]; }
for (let j = heading.length - 1, last = null; j >= 0; j--) { if (heading[j] === null) heading[j] = last ?? cams[j].K; else last = heading[j]; }
const wrap180 = a => ((a % 360) + 540) % 360 - 180;
const rows = []; for (let k = 0; k < NV; k++) { const j = src[k], cm = cams[j];
  rows.push(Math.round(cm.o[0] * 100), Math.round(cm.o[1] * 100), Math.round(heading[j] * 10), Math.round(wrap180(cm.K - heading[j]) * 10)); }
const path = []; for (let k = 0; k < NV; k += 3) path.push([rows[4 * k] / 100, rows[4 * k + 1] / 100]);
const pk = packForViewer(xyz, path, 45, 0.03); writeFileSync(join(V, 'data', 'cloud.bin'), Buffer.from(pk.data.buffer));
const las = join(V, 'data', 'cloud_full.las'); writeLas(las, { n: nPts, xyz }, { software: 'Robot360 holo360d converter' }); const lc = checkLas(las);
if (lc.n !== nPts) throw new Error(`LAS holds ${lc.n} of ${nPts} points`);
const duration = NV / FPS;
const thumbs = { dir: 'data/thumbs', ...await writeThumbs(vid, join(V, 'data', 'thumbs'), { duration }) };
const tour = {
  id: ID, title: TITLE, kind: 'Handheld (public dataset)', fps: FPS, frames: NV, duration,
  video: 'media/pano_4k.mp4', controller: null, ctrlOffset: 0, robotOffset: 0, mountYaw: 0,
  map: { png: 'data/occ_grid.png', res: RES, origin, w: GW, h: GH },
  rows, camZ: src.map(j => Math.round(cams[j].o[2] * 100)),   // hand-held: the camera height changes (cm, per video frame)
  keyframes: frames.map((f, j) => ({ k: j, t: +(f.ts - T0).toFixed(3), x: +cams[j].o[0].toFixed(3), y: +cams[j].o[1].toFixed(3), yaw: +heading[j].toFixed(2) })),
  events: [],
  camera: { cz: +cz.toFixed(3), dfwd: 0, dleft: 0, dyaw: 0, floorZ, ceilZ },
  cloud: 'data/cloud.bin',
  cloudInfo: { grid: 0.03, points: pk.data.length / 3, full: nPts, las: 'data/cloud_full.las', lasBytes: statSync(las).size, map: `Holo360D ${scene}`, mapped: null, from: 'the dataset\'s lidar depth maps' },
  thumbs,
  notes: { rows: 'per frame: x_cm, y_cm, heading_decideg (CCW from map +x), fwd_decideg (travel direction as equirect longitude, right = +)',
    sync: 'dataset frames are already paired with poses (no sync step)', source: 'Holo360D (CC BY-NC 4.0), converted by tools/public-datasets/holo360d-to-session.mjs' },
};
writeFileSync(join(V, 'data', 'track.js'), '// generated by tools/public-datasets/holo360d-to-session.mjs\nwindow.TOUR = ' + JSON.stringify(tour) + ';\n');
writeFileSync(join(V, 'data', 'viewer.json'), JSON.stringify({ id: ID, title: TITLE, master: 'media/pano_4k.mp4', masterName: 'pano_4k.mp4', width: W, height: H, fps: FPS }, null, 1));
log(`done in ${((Date.now() - t0run) / 60000).toFixed(1)} min: ${V}`);
log(`  ${NV} video frames (${duration.toFixed(1)} s), web cloud ${pk.data.length / 3} points, LAS ${lc.n} points read back OK, ${thumbs.n} hover previews`);
log(`  view: node Robot360/pipeline/viewer-template/serve.mjs --session "${OUT}"`);
