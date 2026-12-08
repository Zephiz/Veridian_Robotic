// Smoke test: runs the pipeline's processing steps on the run 003 fixtures and compares the results with the
// reference outputs of the 5 Dec processing (fixtures/run003/reference). Safety net for refactoring: if a change
// moves the sync, the track, the robot-forward direction or the camera fit, this fails.
// The fixtures are not a whole session (no 8K export, the .insv is only its metadata trailer), so this calls the
// lib steps the way process-session.mjs does instead of running process-session.mjs itself:
//   ffmpeg found -> map -> X5 gyro <-> robot sync -> track and events -> robot body tracking (on the 2K pano)
//   -> camera fit to the lidar -> viewer cloud -> an encode with the pipeline's settings, decode-checked.
// usage: node test/smoke-run003.mjs [fixtures/run003 folder] [--quick]
//   folder: argument, else ROBOT360_FIXTURES, else <data folder>/fixtures/run003 (see lib/paths.mjs)
//   --quick skips the two slow steps (body tracking and camera fit, about 1-2 min each)
// Exit code 0 = all PASS, 1 = a FAIL, 2 = no fixtures or no ffmpeg.
import { readFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';
import { FFMPEG, FFPROBE, probe, ffmpeg, ffBuffer, ffSync, decodeCheck, wrap180 } from '../lib/util.mjs';
import { DATA_ROOT } from '../lib/paths.mjs';
import { readMap, pathOnMap } from '../lib/map.mjs';
import { readImu, activity, gyroBias, yawRate } from '../lib/insv.mjs';
import { fitRobot } from '../lib/sync.mjs';
import { buildTrack, shiftedHeading, findEvents, gyroLag } from '../lib/track.mjs';
import { bodyShift, smoothShift } from '../lib/bodyshift.mjs';
import { readPcd, floorCeil, voxel, packForViewer, calibrate } from '../lib/calib.mjs';

const argv = process.argv.slice(2), QUICK = argv.includes('--quick');
const FIX = argv.find(a => !a.startsWith('--')) || process.env.ROBOT360_FIXTURES || join(DATA_ROOT, 'fixtures', 'run003');
const file = (...p) => join(FIX, ...p);
const MAPDIR = file('robot', 'map-20261203-162418'), TRAILER = file('x5', 'VID_20261203_162252_00_003.insv.trailer');
const PANO2K = file('pano', 'pano_2k_full.mp4'), PANO4K = file('pano', 'pano_4k_t25-45s.mp4');
const HEADING_SHIFT = 0.19;   // same as process-session.mjs

const results = [];
const t00 = Date.now();
function check(what, value, ok) { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(30)} ${value}`); }
function stop(msg) { console.log(`STOP  ${msg}`); process.exit(2); }

if (!FFMPEG || !FFPROBE) stop('ffmpeg / ffprobe not found (PATH, FFMPEG_PATH / FFPROBE_PATH)');
for (const f of [MAPDIR, TRAILER, PANO2K, file('reference', 'track.js')]) if (!existsSync(f)) stop(`fixture missing: ${f}\n      give the fixtures/run003 folder as the argument or in ROBOT360_FIXTURES`);
console.log(`Robot360 smoke test on ${FIX}${QUICK ? ' (quick)' : ''}\nffmpeg: ${FFMPEG}\n`);

const ref = JSON.parse(readFileSync(file('reference', 'track.js'), 'utf8').replace(/^[^=]*=\s*/, '').replace(/;\s*$/, ''));
const refRow = f => [ref.rows[4 * f] / 100, ref.rows[4 * f + 1] / 100, ref.rows[4 * f + 2] / 10, ref.rows[4 * f + 3] / 10];
const refCal = existsSync(file('reference', 'calib.json')) ? JSON.parse(readFileSync(file('reference', 'calib.json'), 'utf8')) : null;
const REF_D = -0.696;   // robot_t = x5_t - 0.696 s (reference log)

// ---- video in
const pv = probe(PANO2K), fps = pv.video.fps, N = ref.frames;
check('probe 2K pano', `${pv.video.width} x ${pv.video.height}, ${fps.toFixed(3)} fps, ${pv.duration.toFixed(1)} s`, pv.video.width === 2 * pv.video.height && Math.abs(fps - ref.fps) < 1e-3 && Math.abs(pv.duration - ref.duration) < 0.2);

// ---- map
const map = readMap(MAPDIR), onMap = pathOnMap(map);
check('map', `${map.poses.length} keyframes, grid ${map.W} x ${map.H} at ${map.res} m, ${(onMap.free * 100).toFixed(0)}% on open floor`, map.poses.length === ref.keyframes.length && onMap.free >= 0.95);

// ---- X5 gyro <-> robot
const imu = readImu(TRAILER), act = activity(imu), gb = gyroBias(imu, act), W = yawRate(imu, gb.bias);
const fit = fitRobot(imu, W, map.poses), sep = fit.runnerUp.rms / Math.max(0.01, fit.rms);
check('gyro samples', `${imu.n} at ${imu.rate.toFixed(0)}/s, zero from ${gb.from}`, imu.n === 227568);
check('X5 <-> robot sync', `robot_t = x5_t ${fit.D >= 0 ? '+' : '-'} ${Math.abs(fit.D).toFixed(3)} s (reference ${REF_D}), match ${fit.rms.toFixed(2)} deg, next ${sep.toFixed(1)}x worse`,
  Math.abs(fit.D - REF_D) < 0.02 && fit.rms <= 1.5 && sep >= 2);
check('gyro scale', `${fit.lsbPerDps.toFixed(2)} units per deg/s (nominal 16.4)`, Math.abs(fit.lsbPerDps / 16.4 - 1) <= 0.05);

// ---- track and events (export start = frame 0, so E = robotOffset - D in the reference)
const E = ref.robotOffset - REF_D;
const track = buildTrack({ imu, W, k: fit.k, D: fit.D, act, poses: map.poses, frames: N, fps, E });
const heading = shiftedHeading(track.rows, fps, HEADING_SHIFT), events = findEvents(track.rows, heading, track.keyframes, fps, 'Mapping');
let sp = 0, sh = 0, n = 0, worst = 0;
for (let f = 0; f < N; f += 3) { const [rx, ry, rh] = refRow(f), dp = Math.hypot(track.rows[f][0] - rx, track.rows[f][1] - ry); sp += dp * dp; worst = Math.max(worst, dp); sh += wrap180(heading[f] - rh) ** 2; n++; }
check('track vs reference', `position ${(Math.sqrt(sp / n) * 100).toFixed(1)} cm rms (worst ${(worst * 100).toFixed(1)} cm), heading ${Math.sqrt(sh / n).toFixed(2)} deg rms`, Math.sqrt(sp / n) < 0.02 && Math.sqrt(sh / n) < 0.5);
const evDiff = ref.events.map(r => { const e = events.find(x => x.label === r.label && Math.abs(x.t - r.t) < 2); return e ? Math.abs(e.t - r.t) : Infinity; });
check('events vs reference', `${events.map(e => `${e.label} ${e.t.toFixed(1)}`).join(', ')}`, events.length === ref.events.length && Math.max(...evDiff) <= 0.5);

const tmp = mkdtempSync(join(os.tmpdir(), 'robot360_smoke_'));
try {
  // ---- robot body -> robot-forward direction (the reference was tracked on the 8K export; the band has the same size)
  let sm = null;
  if (!QUICK) {
    const t0 = Date.now(), refF = Math.max(0, Math.min(N - 1, Math.round(((gb.still[0] + gb.still[1]) / 2 - E) * fps)));
    const band = ffBuffer(['-i', PANO2K, '-map', '0:v:0', '-vf', 'crop=iw:ih/4:0:ih*3/4,scale=960:120:flags=area,format=gray', '-f', 'rawvideo']);
    const body = bodyShift(band, 960, 120, refF, () => { });
    sm = smoothShift(body);
    const rb = JSON.parse(readFileSync(file('reference', 'bodyshift.json'), 'utf8')), rsm = smoothShift(rb);
    let d = 0, dm = 0; for (let f = 0; f < N; f++) { const x = Math.abs(wrap180(sm[f] - rsm[f])); d += x * x / N; dm = Math.max(dm, x); }
    check('robot body tracking', `${body.frames} frames, match ${body.nccMean.toFixed(3)}, ${(body.lowShare * 100).toFixed(1)}% poor; vs reference ${Math.sqrt(d).toFixed(2)} deg rms, worst ${dm.toFixed(1)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      body.frames === N && body.nccMean >= 0.85 && Math.sqrt(d) < 1);
    // process-session measures how far the X5 gyro clock runs ahead of the frames; on run 003 it was fitted by hand
    // (0.19 s, a door seen in the turns), the measurement gives 0.17 s
    const gl = gyroLag({ imu, W, sm, fps, E: 0 });
    check('X5 gyro clock vs. frames', `${gl.lag.toFixed(3)} s ahead (hand fit 0.19), turning match ${gl.r.toFixed(2)} (${gl.r0.toFixed(2)} without)`, Math.abs(gl.lag - 0.19) <= 0.05 && gl.r >= 0.6);
  }

  // ---- lidar: floor / ceiling, camera fit, viewer cloud
  const pcd = readPcd(file('robot', 'map-20261203-162418', 'full_cloud.pcd')), fc = floorCeil(pcd.xyz);
  check('lidar cloud', `${pcd.n} points, floor ${fc.floorZ} m, ceiling ${fc.ceilZ} m`, pcd.n === 652723 && fc.floorZ === ref.camera.floorZ && fc.ceilZ === ref.camera.ceilZ);
  if (!QUICK) {
    const t0 = Date.now(), rate = i => Math.abs(heading[Math.min(N - 1, i + 15)] - heading[Math.max(0, i - 15)]) * fps / 30;
    const kt0 = track.keyframes[0].t + 2, kt1 = track.keyframes.at(-1).t - 1, picks = [];
    for (let j = 0; j < 12; j++) {
      const tc = kt0 + (kt1 - kt0) * (j + 0.5) / 12; let best = null;
      for (let dt = -1.5; dt <= 1.5; dt += 0.1) { const f = Math.round((tc + dt) * fps); if (f >= 0 && f < N && (!best || rate(f) < best.r)) best = { f, r: rate(f) }; }
      if (best && !picks.some(p => Math.abs(p.f - best.f) < fps)) picks.push(best);
    }
    const frames = picks.map(({ f }) => ({ f, gray: ffBuffer(['-ss', ((f + 0.5) / fps).toFixed(4), '-i', PANO2K, '-frames:v', '1', '-vf', 'scale=1024:512:flags=area,format=gray', '-f', 'rawvideo']),
      r: { x: track.rows[f][0], y: track.rows[f][1], h: heading[f], fwd: sm[f] } }));
    const prior = JSON.parse(readFileSync(existsSync(file('..', 'camera_mount.json')) ? file('..', 'camera_mount.json') : new URL('../camera_mount.json', import.meta.url), 'utf8'));
    const c = calibrate({ cloud: voxel(pcd.xyz, 0.04), frames, floorZ: fc.floorZ, ceilZ: fc.ceilZ, prior });
    const h = c.q.cz - fc.floorZ, refYaw = refCal ? refCal.dyaw : ref.mountYaw;
    check('camera fit', `${h.toFixed(2)} m above the floor, mount yaw ${wrap180(c.q.dyaw).toFixed(2)} deg (reference ${refYaw}), ${c.yawSearch.ratio.toFixed(1)}x clearer (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      Math.abs(h - 1.21) < 0.05 && Math.abs(wrap180(c.q.dyaw - refYaw)) < 1 && c.yawSearch.ratio >= 1.5);
  }
  const path = []; for (let f = 0; f < N; f += 15) path.push([track.rows[f][0], track.rows[f][1]]);
  const pk = packForViewer(pcd.xyz, path, 45, 0.03);
  check('viewer cloud', `${pk.data.length / 3} points within 45 m of the path`, pk.data.length > 0 && pk.data.length % 3 === 0);

  // ---- an encode with the pipeline's 4K settings (2 s), then the decode check every encode gets, and one frame out
  const out = join(tmp, 'enc.mp4');
  await ffmpeg(['-y', '-ss', '2', '-t', '2', '-i', PANO4K, '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'faster', '-crf', '20', '-profile:v', 'high', '-level', '5.1',
    '-g', '15', '-keyint_min', '15', '-sc_threshold', '0', '-c:a', 'copy', '-movflags', '+faststart', '-color_range', 'tv', out]);
  const dc = await decodeCheck(out), pe = probe(out);
  ffSync(['-ss', '1', '-i', out, '-frames:v', '1', join(tmp, 'frame.jpg')]);
  check('encode + decode check', `${pe.video.width} x ${pe.video.height} ${pe.video.codec}, ${pe.duration.toFixed(2)} s, ${dc.ok ? 'decodes cleanly' : `${dc.errors} errors: ${dc.first}`}, frame ${statSync(join(tmp, 'frame.jpg')).size} bytes`,
    dc.ok && pe.video.width === 3840 && statSync(join(tmp, 'frame.jpg')).size > 1000);
} finally { rmSync(tmp, { recursive: true, force: true }); }

const fails = results.filter(r => !r).length;
console.log(`\n${fails ? `${fails} of ${results.length} checks FAILED` : `all ${results.length} checks passed`} in ${((Date.now() - t00) / 1000).toFixed(0)} s`);
process.exitCode = fails ? 1 : 0;
