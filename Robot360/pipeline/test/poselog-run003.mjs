// Pose-log path test on the run 003 fixtures (Robot360_Data/fixtures/run003).
// Run 003 is a mapping run, so there is no real pose log yet. This makes a stand-in one the way the laptop pose logger (removed 8 Dec) did
// have recorded it: 10 Hz, stamped with a laptop clock 1234.5 s off the robot clock, +-15 ms Wi-Fi jitter,
// 1 cm / 0.3 deg noise, a 3 s Wi-Fi gap, 1 s "lost", a crash-cut last line, and logging started 30 s before the X5.
// The poses come from the reference track (reference/track.js: keyframes, with the heading filled in from the X5 gyro),
// because straight lines between mapping keyframes put turns at the wrong moments. So the sync it finds is partly
// circular: this checks the plumbing (clock offset, thinning, trimming, refit, track), not the real robot.
// The real proof is Monday's route run.
//   node test/poselog-run003.mjs [fixtures/run003 folder] [--write <pose_log.jsonl>]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';
import { readMap } from '../lib/map.mjs';
import { readImu, activity, gyroBias, yawRate } from '../lib/insv.mjs';
import { fitRobot } from '../lib/sync.mjs';
import { buildTrack, shiftedHeading } from '../lib/track.mjs';
import { readPoseLogs, keyframesFromLog, poseLogStats, videoWindow } from '../lib/poselog.mjs';
import { wrap180 } from '../lib/util.mjs';
import { DATA_ROOT } from '../lib/paths.mjs';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
// fixtures folder: argument, else ROBOT360_FIXTURES, else <data folder>/fixtures/run003 (as in smoke-run003.mjs)
const FIX = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--write') || process.env.ROBOT360_FIXTURES || join(DATA_ROOT, 'fixtures', 'run003');
if (!existsSync(FIX)) { console.error(`fixtures not found: ${FIX}\nusage: node test/poselog-run003.mjs [fixtures/run003] [--write out.jsonl]`); process.exit(2); }
const OFF = 1234.5, REF_D = -0.696, FPS = 30000 / 1001, EF = -1, SHIFT = 0.19;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, noise = a => (rnd() * 2 - 1) * a;

const map = readMap(join(FIX, 'robot', 'map-20261203-162418'));
const K = map.poses, R0 = K[0].t;
const ref = JSON.parse(readFileSync(join(FIX, 'reference', 'track.js'), 'utf8').replace(/^[^=]*=\s*/, '').replace(/;\s*$/, ''));
const N = ref.frames;
// robot clock <-> export time: export_t = robot_abs - R0 - robotOffset (robotOffset = D + E in the reference)
const row = f => { f = Math.max(0, Math.min(N - 1, f)); const a = Math.floor(f), b = Math.min(N - 1, a + 1), u = f - a, r = i => [ref.rows[4 * i] / 100, ref.rows[4 * i + 1] / 100, ref.rows[4 * i + 2] / 10];
  const A = r(a), B = r(b); return { x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, yaw: A[2] + wrap180(B[2] - A[2]) * u }; };
const at = tr => { const te = tr - R0 - ref.robotOffset, p = row(te * FPS), h = row((te - SHIFT) * FPS); return { x: p.x, y: p.y, z: 0, yaw: h.yaw }; };
const lines = [JSON.stringify({ type: 'header', version: 1, robot: 'synthetic from run 003 reference track', proto: 'udp', rate_hz: 10 })];
const tStart = R0 + ref.robotOffset - 30, tEnd = R0 + ref.robotOffset + N / FPS, gapAt = R0 + 80, lostAt = R0 + 120;
for (let tr = tStart; tr <= tEnd; tr += 0.1) {
  if (tr > gapAt && tr < gapAt + 3) continue;
  const p = at(tr), lost = tr > lostAt && tr < lostAt + 1, d2r = Math.PI / 180;
  lines.push(JSON.stringify({ t: +(tr + OFF + noise(0.015)).toFixed(4), rtt: 8 + Math.round(rnd() * 20), x: +(p.x + noise(0.01)).toFixed(4), y: +(p.y + noise(0.01)).toFixed(4), z: p.z,
    roll: 0, pitch: 0, yaw: +(wrap180(p.yaw + noise(0.3)) * d2r).toFixed(5), loc: lost ? 1 : 0, conf: lost ? 0.1 : 0.95, reloc: 1, rtime: null }));
}
lines.push('{"t": 17964');   // a line cut off by a crash
const out = opt('--write') || join(os.tmpdir(), 'pose_log_run003_synthetic.jsonl');
writeFileSync(out, lines.join('\n') + '\n');

const plog = readPoseLogs([out]), kf = keyframesFromLog(plog.samples);
const imu = readImu(join(FIX, 'x5', 'VID_20261203_162252_00_003.insv.trailer')), act = activity(imu), W = yawRate(imu, gyroBias(imu, act).bias);
let fit = fitRobot(imu, W, kf);
const vw = videoWindow(kf, fit.D, imu.T[imu.n - 1]);
const kept = vw.kept; const fit2 = fitRobot(imu, W, kept);
const expectD = REF_D + R0 + OFF - kept[0].t;           // same moment, counted from the first kept keyframe
const st = poseLogStats(plog, kept[0].t + fit2.D, kept[0].t + fit2.D + imu.T[imu.n - 1]);

// track against the reference track.js (mapping path)
const E = EF / FPS, tr = buildTrack({ imu, W, k: fit2.k, D: fit2.D, act, poses: kept, frames: N, fps: FPS, E });
const hdg = shiftedHeading(tr.rows, FPS, SHIFT);   // the reference rows hold the shifted heading too
let sp = 0, sh = 0, n = 0, worst = 0;
for (let f = 0; f < N; f += 3) {
  const rx = ref.rows[4 * f] / 100, ry = ref.rows[4 * f + 1] / 100, rh = ref.rows[4 * f + 2] / 10, [x, y] = tr.rows[f], h = hdg[f];
  const dp = Math.hypot(x - rx, y - ry); sp += dp * dp; worst = Math.max(worst, dp); sh += wrap180(h - rh) ** 2; n++;
}
const posRms = Math.sqrt(sp / n), hdgRms = Math.sqrt(sh / n);

const rows = [
  ['log lines read', `${plog.samples.length} poses, ${plog.bad} unreadable line skipped`, plog.bad === 1],
  ['keyframes', `${kf.length} from the log (mapping had ${K.length}); ${kept.length} inside the video`, kept.length > K.length && kept.length < kf.length],
  ['first fit (untrimmed)', `D ${fit.D.toFixed(3)} s, match ${fit.rms.toFixed(2)} deg, runner-up ${fit.runnerUp.rms.toFixed(2)} deg`, true],
  ['movement inside video', `${(vw.cover * 100).toFixed(1)}%`, vw.cover >= 0.97],
  ['sync after trim', `robot_t = x5_t ${fit2.D >= 0 ? '+' : '-'} ${Math.abs(fit2.D).toFixed(3)} s, expected ${expectD.toFixed(3)} (error ${((fit2.D - expectD) * 1000).toFixed(0)} ms)`, Math.abs(fit2.D - expectD) < 0.05],
  ['turn match', `${fit2.rms.toFixed(2)} deg/keyframe (mapping path: 0.36), runner-up ${(fit2.runnerUp.rms / fit2.rms).toFixed(1)}x worse`, fit2.rms <= 1.5 && fit2.runnerUp.rms / fit2.rms >= 2],
  ['gyro scale', `${fit2.lsbPerDps.toFixed(2)} units per deg/s (nominal 16.4)`, Math.abs(fit2.lsbPerDps / 16.4 - 1) <= 0.05],
  ['pose log stats', `${st.rate.toFixed(1)}/s, longest gap ${st.maxGap.toFixed(1)} s, ${st.lost} lost, longest lost ${st.lostRun.toFixed(1)} s`, st.maxGap > 2.5 && st.maxGap < 3.5 && st.lost >= 8],
  ['track vs mapping reference', `position ${(posRms * 100).toFixed(1)} cm rms (worst ${(worst * 100).toFixed(0)} cm), heading ${hdgRms.toFixed(2)} deg rms`, posRms < 0.15 && hdgRms < 2],
];
for (const [what, val, ok] of rows) console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(28)} ${val}`);
console.log(`\nsynthetic log: ${out}`);
process.exitCode = rows.every(r => r[2]) ? 0 : 1;
