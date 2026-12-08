// Smoke test for a route run as the Capture Wizard records it now: runs the pipeline's route-run steps on the route 2
// fixtures (8 Dec 2026, office L3 loop) and compares them with the reference outputs of that day's processing
// (fixtures/route2/reference). run 003 (smoke-run003.mjs) is a mapping run with the path in the map's poses.txt; this
// one has the path in the on-board recording (.db3), robot-clock front and rear cameras (robot\cams.json) and an
// export stitched by the Insta360 MediaSDK at 24 fps.
// Like smoke-run003 it calls the lib steps the way process-session.mjs does (the .insv is only its metadata trailer):
//   on-board path (.db3 /ODOM) -> keyframes -> X5 gyro <-> robot sync, trimmed to the video -> export start (picture,
//   X5 preview) -> robot body tracking -> X5 gyro clock vs. frames (gyroLag) -> front / rear camera on the robot clock
//   -> track and events.
// The export start is taken from the reference (1 frame, measured from the sound of the full .insv, not in the fixture).
// usage: node test/smoke-route2.mjs [fixtures/route2 folder] [--quick]
//   folder: argument, else ROBOT360_FIXTURES_ROUTE2, else <data folder>/fixtures/route2 (see lib/paths.mjs)
//   --quick uses the reference body tracking and X5 preview motion instead of measuring them (about 2 min saved)
// Exit code 0 = all PASS, 1 = a FAIL, 2 = no fixtures or no ffmpeg.
import { readFileSync, existsSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { FFMPEG, FFPROBE, probe, ffBuffer, motionSignal, wrap180 } from '../lib/util.mjs';
import { DATA_ROOT } from '../lib/paths.mjs';
import { readMap, pathOnMap } from '../lib/map.mjs';
import { readBagPoses } from '../lib/bag.mjs';
import { keyframesFromLog, videoWindow, poseLogStats } from '../lib/poselog.mjs';
import { readImu, activity, gyroBias, yawRate } from '../lib/insv.mjs';
import { fitRobot, xcorrMotion } from '../lib/sync.mjs';
import { buildTrack, findEvents, gyroLag } from '../lib/track.mjs';
import { bodyShift, smoothShift } from '../lib/bodyshift.mjs';

const argv = process.argv.slice(2), QUICK = argv.includes('--quick');
const FIX = argv.find(a => !a.startsWith('--')) || process.env.ROBOT360_FIXTURES_ROUTE2 || join(DATA_ROOT, 'fixtures', 'route2');
const file = (...p) => join(FIX, ...p);
const MAPDIR = file('robot', 'map-20261203-162418'), BAG = file('robot', '2026-12-08_office_l3_route_2_2', '2026-12-08_office_l3_route_2_2_0.db3');
const TRAILER = file('x5', 'VID_20261208_150429_00_014.insv.trailer'), LRV = file('x5', 'LRV_20261208_150429_01_014.lrv');
const FRONT = file('frontcam', 'front_t1796713560_p01.mkv'), REAR = file('rearcam', 'rear_t1796713560_p01.mkv');
const PANO2K = file('pano', 'pano_2k_full.mp4');
// reference numbers (reference/log.txt, 8 Dec 08:35 UTC run)
const REF = { D: 0.306, Ef: 1, G: 0.891, front: 4.921, rear: 4.814, frontPic: 0.13, rearPic: 0.29, poses: 1208, keyframes: 207, kept: 194 };

const results = [];
const t00 = Date.now();
function check(what, value, ok) { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(30)} ${value}`); }
function stop(msg) { console.log(`STOP  ${msg}`); process.exit(2); }
const sgn = v => `${v >= 0 ? '+' : '-'} ${Math.abs(v).toFixed(3)}`;

if (!FFMPEG || !FFPROBE) stop('ffmpeg / ffprobe not found (PATH, FFMPEG_PATH / FFPROBE_PATH)');
for (const f of [MAPDIR, BAG, TRAILER, LRV, FRONT, REAR, PANO2K, file('robot', 'cams.json'), file('reference', 'track.js')]) if (!existsSync(f)) stop(`fixture missing: ${f}\n      give the fixtures/route2 folder as the argument or in ROBOT360_FIXTURES_ROUTE2`);
console.log(`Robot360 route-run smoke test on ${FIX}${QUICK ? ' (quick)' : ''}\nffmpeg: ${FFMPEG}\n`);

const readJs = f => JSON.parse(readFileSync(f, 'utf8').replace(/^[^=]*=\s*/, '').replace(/;\s*$/, ''));
const ref = readJs(file('reference', 'track.js'));
const refRow = f => [ref.rows[4 * f] / 100, ref.rows[4 * f + 1] / 100, ref.rows[4 * f + 2] / 10];
const refJson = n => JSON.parse(readFileSync(file('reference', n), 'utf8'));

const tmp = mkdtempSync(join(os.tmpdir(), 'robot360_route2_'));
try {
  // ---- video in
  const pv = probe(PANO2K), fps = pv.video.fps, N = ref.frames, fpsStr = pv.video.rate;
  check('probe 2K pano', `${pv.video.width} x ${pv.video.height}, ${fps.toFixed(3)} fps, ${pv.duration.toFixed(1)} s`,
    pv.video.width === 2 * pv.video.height && Math.abs(fps - ref.fps) < 1e-3 && Math.abs(pv.duration - ref.duration) < 0.05);

  // ---- on-board recording -> keyframes (read from a temp copy: SQLite may leave -shm / -wal files next to the .db3)
  const bagCopy = join(tmp, basename(BAG)); copyFileSync(BAG, bagCopy);
  const plog = await readBagPoses(bagCopy);
  const map = readMap(MAPDIR, { needPoses: false }), kf = keyframesFromLog(plog.samples);
  map.poses = kf;
  check('on-board path (/ODOM)', `${plog.samples.length} poses -> ${kf.length} keyframes over ${(kf.at(-1).t - kf[0].t).toFixed(1)} s, ${plog.bad} unreadable`,
    plog.source === '/ODOM' && plog.samples.length === REF.poses && kf.length === REF.keyframes && plog.bad === 0);
  const onMap = pathOnMap(map);
  check('path on the map', `grid ${map.W} x ${map.H} at ${map.res} m, ${(onMap.free * 100).toFixed(0)}% of keyframes on open floor`, onMap.free >= 0.95);

  // ---- X5 gyro <-> robot, trimmed to the video like process-session step 3
  const imu = readImu(TRAILER), act = activity(imu), gb = gyroBias(imu, act), W = yawRate(imu, gb.bias);
  check('gyro samples', `${imu.n} at ${imu.rate.toFixed(0)}/s, zero from ${gb.from}`, imu.n === 106992);
  let fit = fitRobot(imu, W, map.poses);
  const vw = videoWindow(map.poses, fit.D, imu.T[imu.n - 1]);
  if (vw.kept.length >= 5 && vw.kept.length < map.poses.length) { map.poses = vw.kept; fit = fitRobot(imu, W, map.poses); }
  const sep = fit.runnerUp.rms / Math.max(0.01, fit.rms);
  check('X5 <-> robot sync', `robot_t = x5_t ${sgn(fit.D)} s (reference +${REF.D}), ${map.poses.length} keyframes in the video, match ${fit.rms.toFixed(2)} deg, next ${sep.toFixed(1)}x worse`,
    Math.abs(fit.D - REF.D) < 0.02 && map.poses.length === REF.kept && fit.rms <= 1.5 && sep >= 2);
  check('gyro scale', `${fit.lsbPerDps.toFixed(2)} units per deg/s (nominal 16.4)`, Math.abs(fit.lsbPerDps / 16.4 - 1) <= 0.05);
  const r0 = map.poses[0].t, st = poseLogStats(plog, r0 + fit.D, r0 + fit.D + imu.T[imu.n - 1]);
  check('on-board recording in video', `${st.n} poses, ${st.rate.toFixed(1)} per s, longest gap ${st.maxGap.toFixed(1)} s, ${(vw.cover * 100).toFixed(0)}% of the movement`, st.rate >= 8 && st.maxGap <= 2 && vw.cover >= 0.97);

  // ---- export start: picture motion of the export vs. the X5 preview (the reference decided by sound: 1 frame)
  let lrvMotion = refJson('motion_lrv.json');
  if (!QUICK) {
    const t0 = Date.now(), lm = await motionSignal(LRV, 160, 80, { fps: fpsStr, total: probe(LRV).duration });
    const em = await motionSignal(PANO2K, 192, 96, { fps: fpsStr, total: pv.duration });
    // the cached motion was made on another laptop: its ffmpeg decodes the LRV a hair differently (max 0.011 of ~0.03-3)
    const dmax = lm.length === lrvMotion.length ? Math.max(...lm.map((v, i) => Math.abs(v - lrvMotion[i]))) : Infinity;
    const mE = xcorrMotion(em, lm, { range: [-300, Math.min(lm.length - 600, Math.round(120 * fps))] });
    check('export start (picture)', `offset ${mE.L} frames (match ${mE.r.toFixed(2)}; reference 0 by picture, ${REF.Ef} by sound), X5 preview motion within ${dmax.toFixed(3)} of the cached one (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      Math.abs(mE.L - REF.Ef) <= 1 && mE.r >= 0.9 && dmax <= 0.05);
    lrvMotion = lm;
  }
  const Ef = REF.Ef, E = Ef / fps;

  // ---- robot body -> robot-forward direction, then the X5 gyro clock against the frames (process-session step 7)
  let sm;
  const rb = refJson('bodyshift.json'), rsm = smoothShift(rb);
  if (!QUICK) {
    const t0 = Date.now(), refF = Math.max(0, Math.min(N - 1, Math.round(((gb.still[0] + gb.still[1]) / 2 - E) * fps)));
    const band = ffBuffer(['-i', PANO2K, '-map', '0:v:0', '-vf', 'crop=iw:ih/4:0:ih*3/4,scale=960:120:flags=area,format=gray', '-f', 'rawvideo']);
    const body = bodyShift(band, 960, 120, refF, () => { });
    sm = smoothShift(body);
    let d = 0, dm = 0; for (let f = 0; f < N; f++) { const x = Math.abs(wrap180(sm[f] - rsm[f])); d += x * x / N; dm = Math.max(dm, x); }
    check('robot body tracking', `${body.frames} frames, match ${body.nccMean.toFixed(3)}, ${(body.lowShare * 100).toFixed(1)}% poor; vs reference ${Math.sqrt(d).toFixed(2)} deg rms, worst ${dm.toFixed(1)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      body.frames === N && body.nccMean >= 0.85 && Math.sqrt(d) < 1);
  } else sm = rsm;
  const gl = gyroLag({ imu, W, sm, fps, E }), G = +gl.lag.toFixed(3), Eg = E + G;
  check('X5 gyro clock vs. frames', `${G.toFixed(3)} s ahead (reference ${REF.G}), turning match ${gl.r.toFixed(2)} (${gl.r0.toFixed(2)} without)`,
    Math.abs(G - REF.G) <= 0.02 && gl.r >= 0.6 && !gl.edge);
  check('video vs. robot', `robot_t = x5_t ${sgn(fit.D + G)} s, robotOffset ${(fit.D + Eg).toFixed(3)} (reference ${ref.robotOffset.toFixed(3)})`, Math.abs(fit.D + Eg - ref.robotOffset) < 0.02);

  // ---- front and rear camera on the robot clock (process-session step 8): cam_t = video_t + R0 + D + E + G - epoch0
  const cams = JSON.parse(readFileSync(file('robot', 'cams.json'), 'utf8'));
  for (const [name, f, refOff, refPic] of [['front', FRONT, REF.front, REF.frontPic], ['rear', REAR, REF.rear, REF.rearPic]]) {
    const e = cams.files.find(x => basename(x.file) === basename(f));
    const stt = Number(spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=start_time', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim()) || 0;
    const off = r0 + fit.D + Eg - (e.first_frame_epoch + stt);
    const m = await motionSignal(f, 80, 60, { fps: fpsStr, total: probe(f).duration });
    const L0 = Math.round(off * fps) - Ef, near = xcorrMotion(lrvMotion, m, { range: [L0 - Math.round(2 * fps), L0 + Math.round(2 * fps)] }), dm = (near.L - L0) / fps;
    check(`${name} camera (robot clock)`, `cam_t = video_t ${sgn(off)} s (reference +${refOff}); picture agrees within ${dm.toFixed(2)} s (reference ${refPic}, match ${near.r.toFixed(2)})`,
      Math.abs(off - refOff) < 0.02 && Math.abs(dm - refPic) <= 0.05 && Math.abs(dm) <= 0.5);
  }

  // ---- track and events (process-session step 9)
  const track = buildTrack({ imu, W, k: fit.k, D: fit.D, act, poses: map.poses, frames: N, fps, E: Eg });
  const heading = track.rows.map(r => r[2]), events = findEvents(track.rows, heading, track.keyframes, fps, 'Route');
  let sp = 0, sh = 0, n = 0, worst = 0;
  for (let f = 0; f < N; f += 3) { const [rx, ry, rh] = refRow(f), dp = Math.hypot(track.rows[f][0] - rx, track.rows[f][1] - ry); sp += dp * dp; worst = Math.max(worst, dp); sh += wrap180(heading[f] - rh) ** 2; n++; }
  check('track vs reference', `position ${(Math.sqrt(sp / n) * 100).toFixed(1)} cm rms (worst ${(worst * 100).toFixed(1)} cm), heading ${Math.sqrt(sh / n).toFixed(2)} deg rms, drift ${track.driftRms.toFixed(2)} deg rms`,
    Math.sqrt(sp / n) < 0.02 && Math.sqrt(sh / n) < 0.5);
  const evDiff = ref.events.map(r => { const e = events.find(x => x.label === r.label && Math.abs(x.t - r.t) < 2); return e ? Math.abs(e.t - r.t) : Infinity; });
  check('events vs reference', events.map(e => `${e.label} ${e.t.toFixed(1)}`).join(', '), events.length === ref.events.length && Math.max(...evDiff) <= 0.5);
} finally { rmSync(tmp, { recursive: true, force: true }); }

const fails = results.filter(r => !r).length;
console.log(`\n${fails ? `${fails} of ${results.length} checks FAILED` : `all ${results.length} checks passed`} in ${((Date.now() - t00) / 1000).toFixed(0)} s`);
process.exitCode = fails ? 1 : 0;
