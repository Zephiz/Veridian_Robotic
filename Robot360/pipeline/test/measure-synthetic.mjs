// Synthetic session for the measuring ruler, made from nothing: no fixtures, no recordings, no robot.
// A plain 12 x 6 x 2.6 m room with a 0.6 x 0.6 m pillar and a 1.2 x 0.8 x 0.9 m crate, rendered as 360 video along a
// short route, plus its point cloud (data/cloud.bin, every surface on a 3 cm grid) and floor plan. Every size is known,
// so a measurement can be checked against the truth (TRUTH below, also written to <out>/truth.json). The title and the
// video say SYNTHETIC. Nothing here is robot behaviour: it only exercises the viewer's 360 view, cloud and ruler.
//   node test/measure-synthetic.mjs <out session folder> [--w 1536]
//   node viewer-template/serve.mjs --session <out>      then   node test/measure-browser.mjs [url] [--shots <folder>]
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
if (!OUT) { console.error('usage: node test/measure-synthetic.mjs <out session folder> [--w 1536]'); process.exit(2); }
if (spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('STOP ffmpeg not on PATH'); process.exit(2); }
const FPS = 10, IW = +(opt('--w') || 1536), IH = IW / 2, D2R = Math.PI / 180;
const ROOM = { w: 12, d: 6, h: 2.6 }, CAMZ = 1.2;
// boxes: [x0, y0, z0, x1, y1, z1, colour]
const BOXES = [
  { name: 'pillar', b: [5.7, 3.7, 0, 6.3, 4.3, ROOM.h], col: [185, 180, 172] },
  { name: 'crate', b: [2.0, 4.4, 0, 3.2, 5.2, 0.9], col: [150, 105, 60] },
];
export const TRUTH = { roomLength: 12, roomWidth: 6, roomHeight: 2.6, pillarSide: 0.6, crateLength: 1.2, crateDepth: 0.8, crateHeight: 0.9 };

// ---------------------------------------------------------------- route: east along y 1.5, turn left, north to y 4.5
const track = [];
{
  const hold = (s, x, y, h) => { for (let i = 0; i < Math.round(s * FPS); i++) track.push([x, y, h]); };
  const drive = (x0, y0, x1, y1, h, v = 0.6) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / v * FPS)); for (let i = 1; i <= n; i++) track.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, h]); };
  hold(1, 1.5, 1.5, 0); drive(1.5, 1.5, 4.5, 1.5, 0); hold(3, 4.5, 1.5, 0); drive(4.5, 1.5, 8.5, 1.5, 0); hold(3, 8.5, 1.5, 0); drive(8.5, 1.5, 10.5, 1.5, 0);
  for (let i = 1; i <= 2 * FPS; i++) track.push([10.5, 1.5, 90 * i / (2 * FPS)]);
  drive(10.5, 1.5, 10.5, 4.5, 90); hold(3, 10.5, 4.5, 90);
}
const FWD = -84;   // the camera's front, turned on the mast as on the real robot

// ---------------------------------------------------------------- the room, rendered as an equirect frame
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
const digitAt = (n, fx, fy) => { const c = Math.floor(fx * 3), r = Math.floor(fy * 5); return c >= 0 && c < 3 && r >= 0 && r < 5 && DIG[n % 10][r * 3 + c] === '1'; };
const WALL = { S: [70, 110, 190], N: [190, 80, 70], E: [70, 160, 90], W: [200, 170, 60] };
function shade(wall, along, z) {
  const base = WALL[wall], m = Math.floor(along), f = along - m;
  let k = m % 2 ? 0.82 : 1;
  if (z > 0.85 && z < 0.95) k = 0.45;
  if (z > 1.25 && z < 1.95 && f > 0.3 && f < 0.7 && digitAt(m, (f - 0.3) / 0.4, (1.95 - z) / 0.7)) return [245, 245, 245];
  return base.map(v => v * k);
}
function boxHit(B, ox, oy, oz, dx, dy, dz) {   // slab test: { t, face } of the nearest entry, or null
  let t0 = -Infinity, t1 = Infinity, face = -1; const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < B[a] || o[a] > B[a + 3]) return null; continue; }
    let ta = (B[a] - o[a]) / d[a], tb = (B[a + 3] - o[a]) / d[a], f = a * 2; if (ta > tb) { [ta, tb] = [tb, ta]; f++; }
    if (ta > t0) { t0 = ta; face = d[a] > 0 ? a * 2 : a * 2 + 1; } if (tb < t1) t1 = tb;
  }
  return t0 <= t1 && t0 > 0 ? { t: t0, face } : null;
}
const FACEK = [0.78, 0.92, 0.70, 0.86, 1.0, 1.0];   // faces -x +x -y +y -z +z: lit differently, so edges show
function render(buf, cx, cy, K) {
  let o = 0;
  for (let v = 0; v < IH; v++) {
    const lat = (0.5 - (v + 0.5) / IH) * Math.PI, cl = Math.cos(lat), dz = Math.sin(lat);
    for (let u = 0; u < IW; u++) {
      const lon = ((u + 0.5) / IW - 0.5) * 360, az = (K - lon) * D2R, dx = cl * Math.cos(az), dy = cl * Math.sin(az);
      const tx = dx > 1e-9 ? (ROOM.w - cx) / dx : dx < -1e-9 ? -cx / dx : Infinity;
      const ty = dy > 1e-9 ? (ROOM.d - cy) / dy : dy < -1e-9 ? -cy / dy : Infinity;
      const tz = dz > 1e-9 ? (ROOM.h - CAMZ) / dz : dz < -1e-9 ? -CAMZ / dz : Infinity;
      let t = Math.min(tx, ty, tz), box = null;
      for (const B of BOXES) { const h = boxHit(B.b, cx, cy, CAMZ, dx, dy, dz); if (h && h.t < t) { t = h.t; box = { B, face: h.face }; } }
      const X = cx + dx * t, Y = cy + dy * t, Z = CAMZ + dz * t;
      let c;
      if (box) {
        const k = FACEK[box.face], e = box.B.b, edge = [Math.abs(X - e[0]), Math.abs(X - e[3]), Math.abs(Y - e[1]), Math.abs(Y - e[4]), Math.abs(Z - e[5])].filter(x => x < 0.02).length >= 1 && box.face !== 4;
        c = box.B.col.map(x => x * k * (edge ? 0.6 : 1) * (Math.floor(Z * 2) % 2 && box.B.name === 'pillar' ? 0.94 : 1));
      } else if (t === tz) {
        if (dz < 0) { const ch = (Math.floor(X) + Math.floor(Y)) % 2; c = ch ? [150, 150, 150] : [95, 95, 100]; }
        else { const lamp = (X % 3) > 1.2 && (X % 3) < 1.8 && (Y % 3) > 1.2 && (Y % 3) < 1.8; c = lamp ? [255, 255, 235] : [215, 215, 220]; }
      } else if (t === tx) c = dx > 0 ? shade('E', ROOM.d - Y, Z) : shade('W', Y, Z);
      else c = dy > 0 ? shade('N', X, Z) : shade('S', ROOM.w - X, Z);
      buf[o++] = Math.min(255, c[0]); buf[o++] = Math.min(255, c[1]); buf[o++] = Math.min(255, c[2]);
    }
  }
}
function encode(file) {
  return new Promise((resolveP, reject) => {
    const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf'].find(f => existsSync(f));
    const dt = x => `drawtext=fontfile='${font.replace(/:/g, '\\:')}':text='SYNTHETIC ruler room  frame %{frame_num}':fontcolor=white:fontsize=${Math.round(IH / 30)}:box=1:boxcolor=black@0.6:x=${x}:y=h*0.92`;
    const vf = ['format=yuv420p', ...(font ? [dt('w*0.02'), dt('w*0.52')] : [])].join(',');
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${IW}x${IH}`, '-r', String(FPS), '-i', '-',
      '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-g', String(FPS), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    ff.on('close', c => c === 0 ? resolveP() : reject(new Error('ffmpeg failed')));
    (async () => {
      const buf = Buffer.alloc(IW * IH * 3);
      for (const [x, y, h] of track) { render(buf, x, y, FWD + h); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
      ff.stdin.end();
    })().catch(reject);
  });
}
function decodeCheck(f, frames) {   // CLAUDE.md: decode-check every encode (ffprobe + one frame)
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets', '-of', 'csv=p=0', f], { encoding: 'utf8' });
  const d = spawnSync('ffmpeg', ['-v', 'error', '-ss', '3', '-i', f, '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' });
  const n = +(p.stdout.trim().split(',')[2]), ok = p.status === 0 && d.status === 0 && !d.stderr.trim() && n === frames;
  console.log(`  decode check ${basename(f)}: ${p.stdout.trim()} (w,h,frames; expected ${frames}) ${ok ? 'ok' : 'FAILED ' + d.stderr}`);
  if (!ok) throw new Error('decode check failed: ' + f);
}

// ---------------------------------------------------------------- the point cloud: every surface on a 3 cm grid
function cloud() {
  const G = 0.03, out = [], cm = v => Math.round(v * 100);
  const inBox = (x, y, z) => BOXES.some(({ b }) => x > b[0] + 1e-6 && x < b[3] - 1e-6 && y > b[1] + 1e-6 && y < b[4] - 1e-6 && z > b[2] - 1e-6 && z < b[5] - 1e-6);
  const face = (fixed, a, a0, a1, bb, b0, b1, put) => { for (let s = a0; s <= a1 + 1e-9; s += G) for (let t = b0; t <= b1 + 1e-9; t += G) { const p = put(fixed, s, t); if (!inBox(...p)) out.push(cm(p[0]), cm(p[1]), cm(p[2])); } };
  face(0, 'y', 0, ROOM.d, 'z', 0, ROOM.h, (x, y, z) => [x, y, z]); face(ROOM.w, 'y', 0, ROOM.d, 'z', 0, ROOM.h, (x, y, z) => [x, y, z]);
  face(0, 'x', 0, ROOM.w, 'z', 0, ROOM.h, (y, x, z) => [x, y, z]); face(ROOM.d, 'x', 0, ROOM.w, 'z', 0, ROOM.h, (y, x, z) => [x, y, z]);
  face(0, 'x', 0, ROOM.w, 'y', 0, ROOM.d, (z, x, y) => [x, y, z]); face(ROOM.h, 'x', 0, ROOM.w, 'y', 0, ROOM.d, (z, x, y) => [x, y, z]);
  for (const { b } of BOXES) {
    face(b[0], 'y', b[1], b[4], 'z', b[2], b[5], (x, y, z) => [x, y, z]); face(b[3], 'y', b[1], b[4], 'z', b[2], b[5], (x, y, z) => [x, y, z]);
    face(b[1], 'x', b[0], b[3], 'z', b[2], b[5], (y, x, z) => [x, y, z]); face(b[4], 'x', b[0], b[3], 'z', b[2], b[5], (y, x, z) => [x, y, z]);
    if (b[5] < ROOM.h) face(b[5], 'x', b[0], b[3], 'y', b[1], b[4], (z, x, y) => [x, y, z]);
  }
  return Int16Array.from(out);
}
// floor plan: 0.05 m cells, origin (-1, -1), row 0 at the top (as the viewer reads occ_grid.png)
const RES = 0.05, ORG = [-1, -1], MW = Math.round((ROOM.w + 2) / RES), MH = Math.round((ROOM.d + 2) / RES);
function planPng(file) {
  const g = Buffer.alloc(MW * MH);
  for (let r = 0; r < MH; r++) for (let c = 0; c < MW; c++) {
    const x = ORG[0] + (c + 0.5) * RES, y = ORG[1] + (MH - r - 0.5) * RES, inside = x > 0 && x < ROOM.w && y > 0 && y < ROOM.d;
    const wall = !inside && x > -0.15 && x < ROOM.w + 0.15 && y > -0.15 && y < ROOM.d + 0.15;
    const obst = BOXES.some(({ b }) => x > b[0] && x < b[3] && y > b[1] && y < b[4]);
    g[r * MW + c] = wall || obst ? 0 : inside ? 254 : 205;
  }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${MW}x${MH}`, '-i', '-', '-frames:v', '1', file], { input: g });
  if (r.status !== 0) throw new Error('plan png failed');
}

const dir = resolve(OUT), v = join(dir, 'viewer'), N = track.length, id = 'synthetic_ruler_room';
if (existsSync(v)) rmSync(v, { recursive: true, force: true });
mkdirSync(join(v, 'data'), { recursive: true }); mkdirSync(join(v, 'media'), { recursive: true });
const pts = cloud(); writeFileSync(join(v, 'data', 'cloud.bin'), Buffer.from(pts.buffer));
const rows = []; for (const [x, y, h] of track) rows.push(Math.round(x * 100), Math.round(y * 100), Math.round(h * 10), FWD * 10);
const title = 'SYNTHETIC ruler room (rendered, sizes known)';
const tour = { id, title, kind: 'Route', fps: FPS, frames: N, duration: N / FPS, video: 'media/pano_4k.mp4', controller: null, rear: null,
  map: { png: 'data/occ_grid.png', res: RES, origin: ORG, w: MW, h: MH }, rows,
  keyframes: track.filter((_, i) => i % FPS === 0).map((p, k) => ({ k, t: k, x: p[0], y: p[1], yaw: p[2] })),
  events: [{ t: 0, label: 'Route starts' }, { t: +((N - 1) / FPS).toFixed(2), label: 'Route ends' }],
  camera: { cz: CAMZ, dfwd: 0, dleft: 0, dyaw: 0, floorZ: 0, ceilZ: ROOM.h }, cloud: 'data/cloud.bin',
  cloudInfo: { grid: 0.03, points: pts.length / 3, from: 'a synthetic room' }, thumbs: null, notes: { synthetic: 'test/measure-synthetic.mjs' } };
writeFileSync(join(v, 'data', 'track.js'), '// synthetic ruler room (test/measure-synthetic.mjs)\nwindow.TOUR = ' + JSON.stringify(tour) + ';\n');
writeFileSync(join(v, 'data', 'viewer.json'), JSON.stringify({ id, title, width: IW, height: IH, fps: FPS }, null, 1));
writeFileSync(join(dir, 'truth.json'), JSON.stringify({ ...TRUTH, boxes: BOXES, track: 'east along y 1.5 from x 1.5 to 10.5, then north to y 4.5', camZ: CAMZ }, null, 1));
writeFileSync(join(dir, 'session.json'), JSON.stringify({ name: title, synthetic: true, inputs: {}, processed: { at: new Date().toISOString(), pipeline: 1, verdict: 'synthetic', viewer: 'viewer' } }, null, 1));
planPng(join(v, 'data', 'occ_grid.png'));
console.log(`${title}: ${N} frames (${(N / FPS).toFixed(1)} s), cloud ${pts.length / 3} points`);
const vid = join(v, 'media', 'pano_4k.mp4');
await encode(vid); decodeCheck(vid, N);
console.log(`Session: ${dir}\nNext: node viewer-template/serve.mjs --session "${dir}"`);
