// Self-test of holo360d-to-session.mjs without the dataset: renders a small Holo360D-style scene (a 7 x 4.5 x 2.6 m
// room, a handheld camera walking through it tilted up to 12 deg, lidar-style axes x forward / y left / z up, poses
// written as Holo360D does: camera position, then the camera-to-world rotation transposed), runs the converter on it and checks what it worked out against the truth.
//   node tools/public-datasets/test-synthetic.mjs [scratch folder]
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { FFMPEG } from '../../Robot360/pipeline/lib/util.mjs';

const OUT = resolve(process.argv[2] || join(os.tmpdir(), 'robot360_holo_synth')); rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const W = 1440, H = 720, N = 30, DT = 1 / 3, ROOM = [0, 7, 0, 4.5], FLOOR = -1.45, CEIL = 1.15;   // world z = 0 at the walk's mean hand height
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(46)} ${detail}`); };

// camera path: along the room, turning, with tilt that changes frame to frame
const pose = k => { const s = k / (N - 1), x = 1.2 + 4.6 * s, y = 1.5 + 1.2 * Math.sin(s * Math.PI), yaw = 0.6 * Math.sin(s * 2 * Math.PI) + 0.3,
  pitch = 0.2 * Math.sin(k * 0.7), roll = 0.12 * Math.cos(k * 0.5), z = 0.03 * Math.sin(k);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const Rz = [cy, -sy, 0, sy, cy, 0, 0, 0, 1], Ry = [cp, 0, sp, 0, 1, 0, -sp, 0, cp], Rx = [1, 0, 0, 0, cr, -sr, 0, sr, cr];
  const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]); return o; };
  return { t: [x, y, z], M: mul(Rz, mul(Ry, Rx)), yaw }; };
// colours: floor dark, ceiling light, each wall its own colour with 0.5 m vertical stripes, a door-sized dark patch on x = 7
function shade(px, py, pz, face) {
  if (face === 'floor') return ((Math.floor(px * 2) + Math.floor(py * 2)) & 1) ? [70, 70, 75] : [55, 55, 60];
  if (face === 'ceil') return [215, 215, 210];
  const along = face === 'x0' || face === 'x1' ? py : px, stripe = (Math.floor(along * 2) & 1) ? 1 : 0.8;
  if (face === 'x1' && py > 1.8 && py < 2.8 && pz < 0.6) return [40, 30, 20];
  const base = { x0: [200, 90, 80], x1: [80, 170, 90], y0: [90, 110, 210], y1: [210, 190, 90] }[face];
  return base.map(v => Math.round(v * stripe));
}
const ts0 = 1700000000;
const files = [];
for (let k = 0; k < N; k++) {
  const ts = (ts0 + (k === 0 ? 0 : 10 + k * DT)).toFixed(6), P = pose(k), M = P.M;   // frame 0 sits 10 s before the rest, like the real scene
  const img = Buffer.alloc(W * H * 3), dep = new Float32Array(W * H);
  for (let v = 0; v < H; v++) { const lat = (0.5 - (v + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let u = 0; u < W; u++) { const lon = ((u + 0.5) / W - 0.5) * 2 * Math.PI, bx = cl * Math.sin(lon), by = sl, bz = cl * Math.cos(lon);
      const d = [bz, -bx, by], w = [M[0] * d[0] + M[1] * d[1] + M[2] * d[2], M[3] * d[0] + M[4] * d[1] + M[5] * d[2], M[6] * d[0] + M[7] * d[1] + M[8] * d[2]];
      let best = Infinity, face = '';
      const hit = (t, f) => { if (t > 1e-6 && t < best) { best = t; face = f; } };
      if (w[0] > 0) hit((ROOM[1] - P.t[0]) / w[0], 'x1'); if (w[0] < 0) hit((ROOM[0] - P.t[0]) / w[0], 'x0');
      if (w[1] > 0) hit((ROOM[3] - P.t[1]) / w[1], 'y1'); if (w[1] < 0) hit((ROOM[2] - P.t[1]) / w[1], 'y0');
      if (w[2] > 0) hit((CEIL - P.t[2]) / w[2], 'ceil'); if (w[2] < 0) hit((FLOOR - P.t[2]) / w[2], 'floor');
      const c = shade(P.t[0] + best * w[0], P.t[1] + best * w[1], P.t[2] + best * w[2], face), o = (v * W + u) * 3;
      img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; dep[v * W + u] = best; } }
  const jpg = spawnSync(FFMPEG, ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-q:v', '2', '-f', 'mjpeg', '-'], { input: img, maxBuffer: 1e9 }).stdout;
  files.push([`Synth/rgb/${ts}.jpg`, jpg]);
  const Mt = [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];   // written like Holo360D: position, then the rotation transposed
  files.push([`Synth/poses/${ts}.txt`, Buffer.from([...P.t, ...Mt].map(v => v.toFixed(6)).join(' ') + '\n')]);
  if (k % 3 === 0) { const exr = spawnSync(FFMPEG, ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'grayf32le', '-s', `${W}x${H}`, '-i', '-', '-c:v', 'exr', '-compression', 'zip16', '-format', 'float', '-f', 'image2pipe', '-'], { input: Buffer.from(dep.buffer), maxBuffer: 1e9 }).stdout;
    files.push([`Synth/depth/pointcloud_depth/${ts}.exr`, exr]); }
  process.stdout.write(`\r  rendering ${k + 1}/${N}   `);
}
// stored zip
const CRC_T = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const parts = [], cent = []; let off = 0;
for (const [name, data] of files) { const nm = Buffer.from(name), h = Buffer.alloc(30), crc = crc32(data); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(10, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
  parts.push(h, nm, data); cent.push({ nm, crc, len: data.length, off }); off += 30 + nm.length + data.length; }
const cd0 = off; for (const c of cent) { const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(10, 6); h.writeUInt32LE(c.crc, 16); h.writeUInt32LE(c.len, 20); h.writeUInt32LE(c.len, 24); h.writeUInt16LE(c.nm.length, 28); h.writeUInt32LE(c.off, 42); parts.push(h, c.nm); off += 46 + c.nm.length; }
const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(cent.length, 8); e.writeUInt16LE(cent.length, 10); e.writeUInt32LE(off - cd0, 12); e.writeUInt32LE(cd0, 16); parts.push(e);
const zip = join(OUT, 'Synth.zip'); writeFileSync(zip, Buffer.concat(parts)); console.log(`\n  ${zip}`);

// convert
const sess = join(OUT, 'session'), r = spawnSync(process.execPath, [join(import.meta.dirname, 'holo360d-to-session.mjs'), zip, '--out', sess], { encoding: 'utf8' });
console.log(r.stdout.split('\n').map(l => '  | ' + l.replace(/^.*\r/, '')).join('\n')); if (r.status !== 0) { console.log(r.stderr); check('converter runs', false); process.exit(1); }
check('converter runs', true);
const src = readFileSync(join(sess, 'viewer', 'data', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
check('first frame (10 s before the walk) dropped', T.keyframes.length === N - 1, `${T.keyframes.length} frames`);
check('frame rate from the data', T.fps === 3, `${T.fps} fps, ${T.frames} video frames`);
check('floor height', Math.abs(T.camera.floorZ - FLOOR) < 0.05, `${T.camera.floorZ} (truth ${FLOOR})`);
check('ceiling height', Math.abs(T.camera.ceilZ - CEIL) < 0.05, `${T.camera.ceilZ} (truth ${CEIL})`);
let dmax = 0; for (let k = 1; k < N; k++) { const P = pose(k), kf = T.keyframes[k - 1]; dmax = Math.max(dmax, Math.hypot(kf.x - P.t[0], kf.y - P.t[1])); }
check('camera path matches the poses', dmax < 0.01, `max ${(dmax * 100).toFixed(1)} cm`);
// levelled frame: the floor/wall edge must sit where a level camera at the true position would see it
const frameAt = i => spawnSync(FFMPEG, ['-v', 'error', '-i', join(sess, 'viewer', 'media', 'pano_4k.mp4'), '-vf', `select=eq(n\\,${i}),scale=1440:720`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e9 }).stdout;
let errs = [];
for (const vi of [3, 15, 27]) {
  const g = frameAt(vi), row = T.rows, x = row[4 * vi] / 100, y = row[4 * vi + 1] / 100, K = (row[4 * vi + 3] + row[4 * vi + 2]) / 10;
  const j = T.keyframes.reduce((b, kf, q) => (Math.abs(kf.t - vi / T.fps) < Math.abs(T.keyframes[b].t - vi / T.fps) ? q : b), 0), z = pose(j + 1).t[2];
  for (let u = 40; u < 1440; u += 120) {
    const lon = ((u + 0.5) / 1440 - 0.5) * 360, az = (K - lon) * Math.PI / 180, wx = Math.cos(az), wy = Math.sin(az);
    const t = Math.min(...[wx > 0 ? (ROOM[1] - x) / wx : Infinity, wx < 0 ? (ROOM[0] - x) / wx : Infinity, wy > 0 ? (ROOM[3] - y) / wy : Infinity, wy < 0 ? (ROOM[2] - y) / wy : Infinity]);
    const expV = (0.5 + Math.atan((FLOOR - z) / t) / -Math.PI) * 720;   // row of the floor edge for a level camera
    let edge = -1; for (let v = 360; v < 719; v++) if (g[v * 1440 + u] < 80 && g[(v + 1) * 1440 + u] < 80 && g[(v - 2) * 1440 + u] >= 80) { edge = v; break; }
    if (edge > 0) errs.push(Math.abs(edge - expV));
  }
}
errs.sort((a, b) => a - b);
check('levelled video: floor edge where a level camera sees it', errs.length > 20 && errs[Math.floor(errs.length * 0.9)] < 4, `${errs.length} columns, 90% within ${errs[Math.floor(errs.length * 0.9)]?.toFixed(1)} px (0.25 deg/px)`);
const fails = results.filter(x => !x).length; console.log(fails ? `${fails} FAILED` : `all ${results.length} checks passed`); process.exit(fails ? 1 : 0);
