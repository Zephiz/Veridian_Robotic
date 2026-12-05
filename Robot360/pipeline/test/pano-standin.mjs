// A STAND-IN 360 video for cloud test machines that don't have the run's 360 video (the fixtures' 48 MB pano can't
// always be copied): every half second, the map's lidar cloud rendered as an equirect from where the 360 camera was,
// in the same frame numbering and orientation as the real export (track.js camera, mount yaw). Grey = lidar
// intensity. It is labelled "STAND-IN" on every frame. Never use it for anything but testing the viewer's geometry.
//   node test/pano-standin.mjs <fixtures/run003> <out.mp4> [--w 1024] [--fps 2]
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { readPcd } from '../lib/calib.mjs';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? +args[i + 1] : d; };
const [fixArg, outArg] = args.filter(a => !a.startsWith('--') && !/^\d+$/.test(a));
if (!fixArg || !outArg || !existsSync(fixArg)) { console.error('usage: node test/pano-standin.mjs <fixtures/run003> <out.mp4>'); process.exit(2); }
const FIX = resolve(fixArg), W = opt('w', 1024), H = W / 2, SFPS = opt('fps', 2);
const src = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const map = (T.cloudInfo && T.cloudInfo.map) || 'map-20261203-162418';
const pcd = readPcd(join(FIX, 'robot', map, 'full_cloud.pcd'));
const CAM = T.camera, D2R = Math.PI / 180, R = T.rows;
// intensity -> grey (2nd..98th percentile)
const I = pcd.intensity || new Float32Array(pcd.n).fill(1), sorted = Float32Array.from(I).sort(), lo = sorted[Math.floor(pcd.n * 0.02)], hi = sorted[Math.floor(pcd.n * 0.98)] || lo + 1;
const grey = new Uint8Array(pcd.n); for (let p = 0; p < pcd.n; p++) grey[p] = 95 + 160 * Math.pow(Math.max(0, Math.min(1, (I[p] - lo) / (hi - lo))), 0.6);

function render(i, rgb, zb) {
  const h = R[4 * i + 2] / 10 * D2R, x0 = R[4 * i] / 100 + CAM.dfwd * Math.cos(h) - CAM.dleft * Math.sin(h), y0 = R[4 * i + 1] / 100 + CAM.dfwd * Math.sin(h) + CAM.dleft * Math.cos(h), z0 = CAM.cz;
  const K = (R[4 * i + 3] / 10 + R[4 * i + 2] / 10 + (CAM.dyaw || 0)) * D2R, s = Math.sin(K), c = Math.cos(K);
  zb.fill(1e9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = 3 * (y * W + x), g = y < H / 2 ? 34 : 22; rgb[o] = g; rgb[o + 1] = g + 2; rgb[o + 2] = g + 6; }
  const xyz = pcd.xyz;
  for (let p = 0; p < pcd.n; p++) {
    const vx = xyz[3 * p] - x0, vy = xyz[3 * p + 1] - y0, vz = xyz[3 * p + 2] - z0;
    const d0 = s * vx - c * vy, d1 = vz, d2 = c * vx + s * vy, L = Math.hypot(d0, d1, d2);
    if (L < 0.25 || L > 40) continue;
    const u = Math.atan2(d0, d2) / (2 * Math.PI) + 0.5, v = 0.5 - Math.asin(d1 / L) / Math.PI;
    const px = Math.floor(u * W), py = Math.floor(v * H), r = Math.min(5, Math.max(0, Math.floor(3.2 / L)));
    const fog = Math.max(0.55, 1 - L / 40), g = grey[p] * fog;
    for (let yy = py - r; yy <= py + r; yy++) {
      if (yy < 0 || yy >= H) continue;
      for (let xx = px - r; xx <= px + r; xx++) {
        const X = (xx + W) % W, k = yy * W + X;
        if (L < zb[k]) { zb[k] = L; rgb[3 * k] = g; rgb[3 * k + 1] = g * 0.97; rgb[3 * k + 2] = g * 0.92; }
      }
    }
  }
}

mkdirSync(dirname(resolve(outArg)), { recursive: true });
const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'C:/Windows/Fonts/arialbd.ttf'].find(existsSync);
const label = font ? `,drawtext=fontfile='${font.replace(/:/g, '\\:')}':text='STAND-IN  lidar render, not the X5 video':x=(w-tw)/2:y=h*0.72:fontsize=${Math.round(W / 40)}:fontcolor=white@0.8:box=1:boxcolor=black@0.5:boxborderw=6` : '';
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(SFPS), '-i', '-',
  '-vf', `fps=30000/1001${label}`, '-frames:v', String(T.frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-g', '30', '-movflags', '+faststart', resolve(outArg)], { stdio: ['pipe', 'inherit', 'inherit'] });
const rgb = Buffer.alloc(W * H * 3), zb = new Float32Array(W * H), n = Math.ceil(T.duration * SFPS) + 1, t0 = Date.now();
for (let k = 0; k < n; k++) {
  render(Math.min(T.frames - 1, Math.round(k / SFPS * T.fps)), rgb, zb);
  if (!ff.stdin.write(rgb)) await new Promise(r => ff.stdin.once('drain', r));
  if (k % 40 === 0) process.stdout.write(`\r  stand-in pano ${Math.round(100 * k / n)}%  `);
}
ff.stdin.end();
const code = await new Promise(r => ff.on('close', r));
if (code) throw new Error('ffmpeg failed');
console.log(`\r  stand-in pano: ${n} renders (${SFPS}/s) of ${pcd.n} lidar points -> ${outArg} (${T.frames} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
