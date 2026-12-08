// Synthetic site for the 360 compare page (play both sides), made from nothing: no fixtures, no recordings.
// Renders a plain 12 x 6 m room (coloured walls with a big number every metre, a 1 m floor checker) as 360 video for
// three pretend runs of the same route on different dates. The runs drive at different speeds, stand a few cm apart,
// have the camera turned differently on the mast and one waits 1.5 s half way, so "same place, same direction" must be
// worked out from the track, as with real runs. The 8 Dec run has a red panel on the north wall (a "staged change").
// Every run says SYNTHETIC in its title and on the floor of its video. Nothing here is robot behaviour: it only
// exercises the compare page.
//   node test/compare-synthetic.mjs <out data folder> [--w 1024]
//   then: ROBOT360_DATA=<out> node robot360.mjs view --site compare-test   and   node test/compare-browser.mjs
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
if (!OUT) { console.error('usage: node test/compare-synthetic.mjs <out data folder> [--w 1024]'); process.exit(2); }
if (spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('STOP ffmpeg not on PATH'); process.exit(2); }
const SITE = 'compare-test', FPS = 10, IW = +(opt('--w') || 1024), IH = IW / 2;
const ROOM = { w: 12, d: 6, h: 2.6 }, CAMZ = 1.2;
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- the route (same for every run)
// start (1.5, 1.5) facing east, stop 1 at x 4.5, stop 2 at x 8, drive to x 10.5, turn left on the spot, stop 3 at (10.5, 4.5)
function makeTrack({ speed, dy = 0, fwd, wait = null, wobble = 1.5 }) {
  const P = [];   // [x, y, heading deg] per frame
  const hold = (s, x, y, h) => { for (let i = 0; i < Math.round(s * FPS); i++) P.push([x, y, h]); };
  const drive = (x0, y0, x1, y1, h) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / speed * FPS)); for (let i = 1; i <= n; i++) P.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, h]); };
  const y = 1.5 + dy;
  hold(1, 1.5, y, 0); drive(1.5, y, 4.5, y, 0); hold(4, 4.5, y, 0);
  if (wait) { drive(4.5, y, wait, y, 0); hold(1.5, wait, y, 0); drive(wait, y, 8, y, 0); } else drive(4.5, y, 8, y, 0);
  hold(4, 8, y, 0); drive(8, y, 10.5, y, 0);
  for (let i = 1; i <= 3 * FPS; i++) P.push([10.5, y, 90 * i / (3 * FPS)]);   // turn left on the spot, 3 s
  drive(10.5, y, 10.5, 4.5, 90); hold(4, 10.5, 4.5, 90); hold(1, 10.5, 4.5, 90);
  // the robot never drives perfectly straight: a slow heading wobble while it moves
  return P.map(([x, y, h], i) => [x, y, h + wobble * Math.sin(i / 23), fwd]);
}

// ---------------------------------------------------------------- the room, rendered as an equirect frame
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
function digitAt(n, fx, fy) {   // fx, fy in 0..1 inside a 3x5 cell grid
  const c = Math.floor(fx * 3), r = Math.floor(fy * 5); return c >= 0 && c < 3 && r >= 0 && r < 5 && DIG[n % 10][r * 3 + c] === '1';
}
const WALL = { S: [70, 110, 190], N: [190, 80, 70], E: [70, 160, 90], W: [200, 170, 60] };
function shade(wall, along, z, staged) {   // colour of a wall point: metre stripes, a dado line, the metre number
  const base = WALL[wall], m = Math.floor(along), f = along - m;
  let k = m % 2 ? 0.82 : 1;
  if (z > 0.85 && z < 0.95) k = 0.45;
  if (z > 1.25 && z < 1.95 && f > 0.3 && f < 0.7 && digitAt(m, (f - 0.3) / 0.4, (1.95 - z) / 0.7)) return [245, 245, 245];
  if (staged && wall === 'N' && along > 7.6 && along < 8.4 && z > 0.6 && z < 1.15) return [230, 20, 30];
  return base.map(v => v * k);
}
function render(buf, cx, cy, K, staged, gain) {
  let o = 0;
  for (let v = 0; v < IH; v++) {
    const lat = (0.5 - (v + 0.5) / IH) * Math.PI, cl = Math.cos(lat), dz = Math.sin(lat);
    for (let u = 0; u < IW; u++) {
      const lon = ((u + 0.5) / IW - 0.5) * 360, az = (K - lon) * D2R, dx = cl * Math.cos(az), dy = cl * Math.sin(az);
      const tx = dx > 1e-9 ? (ROOM.w - cx) / dx : dx < -1e-9 ? -cx / dx : Infinity;
      const ty = dy > 1e-9 ? (ROOM.d - cy) / dy : dy < -1e-9 ? -cy / dy : Infinity;
      const tz = dz > 1e-9 ? (ROOM.h - CAMZ) / dz : dz < -1e-9 ? -CAMZ / dz : Infinity;
      const t = Math.min(tx, ty, tz), X = cx + dx * t, Y = cy + dy * t, Z = CAMZ + dz * t;
      let c;
      if (t === tz) {
        if (dz < 0) { const ch = (Math.floor(X) + Math.floor(Y)) % 2; c = ch ? [150, 150, 150] : [95, 95, 100]; }
        else { const lamp = (X % 3) > 1.2 && (X % 3) < 1.8 && (Y % 3) > 1.2 && (Y % 3) < 1.8; c = lamp ? [255, 255, 235] : [215, 215, 220]; }
      } else if (t === tx) c = dx > 0 ? shade('E', ROOM.d - Y, Z, staged) : shade('W', Y, Z, staged);   // "along" runs left to right
      else c = dy > 0 ? shade('N', X, Z, staged) : shade('S', ROOM.w - X, Z, staged);                     // as seen from inside
      buf[o++] = Math.min(255, c[0] * gain); buf[o++] = Math.min(255, c[1] * gain); buf[o++] = Math.min(255, c[2] * gain);
    }
  }
}
function encode(file, track, staged, gain, label) {
  return new Promise((resolve, reject) => {
    const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf'].find(f => existsSync(f));
    const txt = font ? `,drawtext=fontfile='${font.replace(/:/g, '\\:')}':text='SYNTHETIC ${label}  frame %{frame_num}':fontcolor=white:fontsize=${Math.round(IH / 28)}:box=1:boxcolor=black@0.6:x=w*0.02:y=h*0.9,` +
      `drawtext=fontfile='${font.replace(/:/g, '\\:')}':text='SYNTHETIC ${label}  frame %{frame_num}':fontcolor=white:fontsize=${Math.round(IH / 28)}:box=1:boxcolor=black@0.6:x=w*0.52:y=h*0.9` : '';
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${IW}x${IH}`, '-r', String(FPS), '-i', '-',
      '-vf', `format=yuv420p${txt.replace(/,$/, '')}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-g', String(FPS), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    ff.on('close', c => c === 0 ? resolve() : reject(new Error('ffmpeg failed')));
    (async () => {
      const buf = Buffer.alloc(IW * IH * 3);
      for (const [x, y, h, fwd] of track) { render(buf, x, y, fwd + h, staged, gain); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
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

// floor plan: 0.05 m cells, origin (-1, -1), row 0 at the top (as the viewer reads occ_grid.png)
const RES = 0.05, ORG = [-1, -1], MW = Math.round((ROOM.w + 2) / RES), MH = Math.round((ROOM.d + 2) / RES);
function planPng(file) {
  const g = Buffer.alloc(MW * MH);
  for (let r = 0; r < MH; r++) for (let c = 0; c < MW; c++) {
    const x = ORG[0] + (c + 0.5) * RES, y = ORG[1] + (MH - r - 0.5) * RES, inside = x > 0 && x < ROOM.w && y > 0 && y < ROOM.d;
    const wall = !inside && x > -0.15 && x < ROOM.w + 0.15 && y > -0.15 && y < ROOM.d + 0.15;
    g[r * MW + c] = wall ? 0 : inside ? 254 : 205;
  }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${MW}x${MH}`, '-i', '-', '-frames:v', '1', file], { input: g });
  if (r.status !== 0) throw new Error('plan png failed');
}

const RUNS = [
  { id: '2026-12-01_0900_compare_synth', start: '2026-12-01T09:00:10', label: '1 Dec', speed: 0.5, fwd: -84, gain: 1.0 },
  { id: '2026-12-04_1430_compare_synth', start: '2026-12-04T14:30:42', label: '4 Dec', speed: 0.4, fwd: -78, dy: 0.05, wait: 6.2, gain: 0.9 },
  { id: '2026-12-08_1000_compare_synth', start: '2026-12-08T10:00:05', label: '8 Dec', speed: 0.6, fwd: -90, dy: -0.04, gain: 1.08, staged: true },
];
const SESS = join(OUT, 'sessions');
for (const R of RUNS) {
  const dir = join(SESS, R.id), v = join(dir, 'viewer');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(v, 'data'), { recursive: true }); mkdirSync(join(v, 'media'), { recursive: true });
  const track = makeTrack(R), N = track.length, title = `SYNTHETIC compare test run - ${R.label} (rendered room${R.staged ? ', red panel added' : ''})`;
  console.log(`${title}: ${N} frames, ${(N / FPS).toFixed(1)} s`);
  const rows = []; for (const [x, y, h, f] of track) rows.push(Math.round(x * 100), Math.round(y * 100), Math.round(h * 10), Math.round(f * 10));
  // task points as a route run's pose log reports them: the middle of each 4 s hold
  const holds = []; for (let i = 1; i < N; i++) { const s = track[i], p = track[i - 1]; if (s[0] === p[0] && s[1] === p[1] && Math.abs(s[2] - p[2]) < 0.2) { const h = holds.at(-1); if (h && h.b === i - 1) h.b = i; else holds.push({ a: i - 1, b: i }); } }
  const tp = holds.filter(h => (h.b - h.a) / FPS >= 3).map((h, k) => ({ t: +(((h.a + h.b) / 2) / FPS).toFixed(2), label: `Task point ${k + 1} reached` }));
  const tour = { id: R.id, title, kind: 'Route', fps: FPS, frames: N, duration: N / FPS, video: 'media/pano_4k.mp4', controller: null, rear: null,
    map: { png: 'data/occ_grid.png', res: RES, origin: ORG, w: MW, h: MH }, rows,
    keyframes: track.filter((_, i) => i % FPS === 0).map((p, k) => ({ k, t: k, x: p[0], y: p[1], yaw: p[2] })),
    events: [{ t: 0, label: 'Route starts' }, ...tp, { t: +((N - 1) / FPS).toFixed(2), label: 'Route ends' }],
    camera: { cz: CAMZ, dfwd: 0, dleft: 0, dyaw: 0, floorZ: 0, ceilZ: ROOM.h }, cloud: null, thumbs: null, notes: { synthetic: 'test/compare-synthetic.mjs' } };
  writeFileSync(join(v, 'data', 'track.js'), '// synthetic compare test (test/compare-synthetic.mjs)\nwindow.TOUR = ' + JSON.stringify(tour) + ';\n');
  writeFileSync(join(v, 'data', 'viewer.json'), JSON.stringify({ id: R.id, title, width: IW, height: IH, fps: FPS }, null, 1));
  planPng(join(v, 'data', 'occ_grid.png'));
  writeFileSync(join(dir, 'session.json'), JSON.stringify({ name: title, synthetic: true, site: SITE, floor: 'L3', route: 'room-loop', start: R.start, map: 'map-synthetic-room', inputs: {},
    processed: { at: new Date().toISOString(), pipeline: 1, verdict: 'synthetic', viewer: 'viewer' } }, null, 1));
  const vid = join(v, 'media', 'pano_4k.mp4');
  await encode(vid, track, !!R.staged, R.gain, R.label);
  decodeCheck(vid, N);
}
console.log(`\nData folder: ${OUT}\nNext: ROBOT360_DATA=${OUT} node robot360.mjs view --site ${SITE}`);
