// Cut to the route (lib/cut.mjs, process-session step 4b) on the route 2 fixtures: where the route starts and ends,
// that the cut video holds exactly export frames c0..c1-1, and that everything process-session shifts by c0 (X5
// preview check, robot-camera times, track, events, keyframes) lands on the same moments as in the whole video.
// Also a made-up navigation log (robot\navstate.jsonl) that ends the route earlier than the robot's movement does.
// usage: node test/cut-route2.mjs [fixtures/route2 folder]   (ROBOT360_FIXTURES_ROUTE2, else <data>/fixtures/route2)
// Needs from the fixture: the .db3, the X5 trailer, pano_2k_full.mp4, the front .mkv, robot/cams.json, reference/
// track.js and motion_lrv.json. Exit 0 = all PASS, 1 = a FAIL, 2 = no fixtures or no ffmpeg.
import { readFileSync, existsSync, mkdtempSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { FFMPEG, FFPROBE, probe, ffBuffer, motionSignal, wrap180 } from '../lib/util.mjs';
import { DATA_ROOT } from '../lib/paths.mjs';
import { readBagPoses } from '../lib/bag.mjs';
import { keyframesFromLog, videoWindow } from '../lib/poselog.mjs';
import { readImu, activity, gyroBias, yawRate } from '../lib/insv.mjs';
import { fitRobot, xcorrMotion } from '../lib/sync.mjs';
import { buildTrack, findEvents } from '../lib/track.mjs';
import { cutWindow, cutFrames, cutInputArgs, clipFilter, navSpan, moveSpan, plannerSpan } from '../lib/cut.mjs';

const argv = process.argv.slice(2);
const FIX = argv.find(a => !a.startsWith('--')) || process.env.ROBOT360_FIXTURES_ROUTE2 || join(DATA_ROOT, 'fixtures', 'route2');
const file = (...p) => join(FIX, ...p);
const BAG = file('robot', '2026-12-08_office_l3_route_2_2', '2026-12-08_office_l3_route_2_2_0.db3'), TRAILER = file('x5', 'VID_20261208_150429_00_014.insv.trailer');
const PANO2K = file('pano', 'pano_2k_full.mp4'), FRONT = file('frontcam', 'front_t1796713560_p01.mkv');
const REF = { Ef: 1, G: 0.891 };
const results = [], t00 = Date.now();
const check = (what, value, ok) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(32)} ${value}`); };
const stop = msg => { console.log(`STOP  ${msg}`); process.exit(2); };
if (!FFMPEG || !FFPROBE) stop('ffmpeg / ffprobe not found');
for (const f of [BAG, TRAILER, PANO2K, FRONT, file('robot', 'cams.json'), file('reference', 'track.js'), file('reference', 'motion_lrv.json')]) if (!existsSync(f)) stop(`fixture missing: ${f}`);
console.log(`Robot360 cut-to-route test on ${FIX}\n`);
const readJs = f => JSON.parse(readFileSync(f, 'utf8').replace(/^[^=]*=\s*/, '').replace(/;\s*$/, ''));
const ref = readJs(file('reference', 'track.js')), refRow = f => [ref.rows[4 * f] / 100, ref.rows[4 * f + 1] / 100, ref.rows[4 * f + 2] / 10];
const fmt = s => s < 0 ? `-${fmt(-s)}` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

const tmp = mkdtempSync(join(os.tmpdir(), 'robot360_cut_'));
try {
  const pv = probe(PANO2K), fps = pv.video.fps, fpsStr = pv.video.rate, N = ref.frames;
  const bagCopy = join(tmp, basename(BAG)); copyFileSync(BAG, bagCopy);
  const plog = await readBagPoses(bagCopy), S = plog.samples, b0 = S[0].t;
  // ---- the sync as process-session step 3 does it
  const imu = readImu(TRAILER), act = activity(imu), gb = gyroBias(imu, act), W = yawRate(imu, gb.bias);
  let poses = keyframesFromLog(S), fit = fitRobot(imu, W, poses);
  const vw = videoWindow(poses, fit.D, imu.T[imu.n - 1]);
  if (vw.kept.length >= 5 && vw.kept.length < poses.length) { poses = vw.kept; fit = fitRobot(imu, W, poses); }
  const Ef = REF.Ef, G = REF.G, E = Ef / fps, Eg = E + G;
  const Rv = t => t - poses[0].t - fit.D - Eg;   // robot clock -> video time of the whole export

  // ---- where the route is
  const mv = moveSpan(S);
  check('robot movement (no nav log)', `moves ${fmt(Rv(mv.first))} - ${fmt(Rv(mv.last))} in the export (README: walks off at about 0:13)`, Math.abs(Rv(mv.first) - 13) < 1.5 && Rv(mv.last) > 90 && Rv(mv.last) < 106);
  // the robot's planner path (/local_path) runs while it navigates: on 8 Dec from the walk-off to the last route point
  const ps = plannerSpan(plog.planner), wp = ps && cutWindow({ samples: S, nav: ps });
  check('planner path (no nav log)', ps ? `navigates ${fmt(Rv(ps.start))} - ${fmt(Rv(ps.end))}; cut end ${fmt(Rv(wp.end))} vs. movement ${fmt(Rv(mv.last))}` : 'no /local_path in the recording',
    !!ps && Math.abs(Rv(ps.start) - Rv(mv.first)) < 2 && Math.abs(wp.end - mv.last) < 1.5 && /planner path/.test(wp.how.end));
  const w = cutWindow({ samples: S });
  const R = poses[0].t + fit.D + 0.19;           // what process-session uses before the export start and gyro lag are known
  const total = Math.round(pv.duration * fps), cut = cutFrames(w, { R, fps, frames: total });
  check('cut window', `export ${fmt(cut.c0 / fps)} - ${fmt(cut.c1 / fps)} of ${fmt(pv.duration)} (frames ${cut.c0}-${cut.c1 - 1}); exact start ${fmt(Rv(w.from))}, end ${fmt(Rv(w.to))}`,
    Math.abs(cut.c0 / fps - Rv(w.from)) < 1 && Math.abs(cut.c1 / fps - Rv(w.to)) < 1 && cut.c0 / fps > 12 && cut.c0 / fps < 15.5);

  // ---- the cut video holds exactly frames c0..c1-1 (gray 192x96, as process-session's motion file)
  const F = 192 * 96, vf = ['-map', '0:v:0', '-vf', 'scale=192:96:flags=area,format=gray', '-f', 'rawvideo'];
  const partVf = ['-map', '0:v:0', '-vf', `${clipFilter(cut)}scale=192:96:flags=area,format=gray`, '-f', 'rawvideo'];
  const full = ffBuffer(['-i', PANO2K, ...vf]), part = ffBuffer([...cutInputArgs(cut, fps), '-i', PANO2K, ...partVf]);
  const nCut = part.length / F, same = i => full.subarray((cut.c0 + i) * F, (cut.c0 + i + 1) * F).equals(part.subarray(i * F, (i + 1) * F));
  const bad = []; for (let i = 0; i < nCut; i++) if (!same(i)) bad.push(i);
  check('cut video = export frames', `${nCut} frames (expected ${cut.c1 - cut.c0}); ${bad.length ? `${bad.length} differ, first ${bad[0]}` : 'every frame identical to its export frame'}`, nCut === cut.c1 - cut.c0 && !bad.length);

  // ---- X5 preview check (step 6) on the cut video: the same export start as on the whole one
  const lrv = JSON.parse(readFileSync(file('reference', 'motion_lrv.json'), 'utf8'));
  const motion = buf => { const n = buf.length / F, m = [0]; for (let i = 1; i < n; i++) { let s = 0; const o = i * F, p = o - F; for (let k = 0; k < F; k++) s += Math.abs(buf[o + k] - buf[p + k]); m.push(s / F); } return m; };
  const mFull = xcorrMotion(motion(full), lrv, { range: [-300, Math.min(lrv.length - 600, Math.round(120 * fps))] });
  const mCut = xcorrMotion(motion(part), lrv, { range: [cut.c0 - 300, Math.min(lrv.length - 600, cut.c0 + Math.round(120 * fps))] });
  // process-session trusts a picture match over 0.5; the cut leaves out the stand-still, so the match is a little lower
  check('export start on the cut', `${mCut.L - cut.c0} frames (whole video: ${mFull.L}; match ${mCut.r.toFixed(2)}, whole ${mFull.r.toFixed(2)})`, mCut.L - cut.c0 === mFull.L && mCut.r > 0.5);

  // ---- keyframes cut to the route, the offset moved with them, then everything at E' = E + c0/fps
  const kept = poses.filter(p => p.t >= w.from - 1 && p.t <= w.to + 1), fitC = { ...fit, D: fit.D + poses[0].t - kept[0].t }, Ec = (Ef + cut.c0) / fps, EgC = Ec + G, Nc = cut.c1 - cut.c0;
  check('robot clock unchanged', `video frame 0 = robot ${(kept[0].t + fitC.D + EgC - b0).toFixed(3)} s; export frame ${cut.c0} = robot ${(poses[0].t + fit.D + Eg + cut.c0 / fps - b0).toFixed(3)} s (from the recording start)`,
    Math.abs((kept[0].t + fitC.D + EgC) - (poses[0].t + fit.D + Eg + cut.c0 / fps)) < 1e-6);
  const tFull = buildTrack({ imu, W, k: fit.k, D: fit.D, act, poses, frames: N, fps, E: Eg });
  const tCut = buildTrack({ imu, W, k: fitC.k, D: fitC.D, act, poses: kept, frames: Nc, fps, E: EgC });
  let sp = 0, sh = 0, n = 0, worst = 0;
  for (let f = 0; f < Nc; f += 3) { const [rx, ry, rh] = refRow(f + cut.c0), dp = Math.hypot(tCut.rows[f][0] - rx, tCut.rows[f][1] - ry); sp += dp * dp; worst = Math.max(worst, dp); sh += wrap180(tCut.rows[f][2] - rh) ** 2; n++; }
  check('track vs reference (shifted)', `position ${(Math.sqrt(sp / n) * 100).toFixed(1)} cm rms (worst ${(worst * 100).toFixed(1)}), heading ${Math.sqrt(sh / n).toFixed(2)} deg rms over the ${Nc} kept frames`, Math.sqrt(sp / n) < 0.05 && Math.sqrt(sh / n) < 1);
  check('keyframes inside the cut', `${kept.length} of ${poses.length}, ${fmt(tCut.keyframes[0].t)} - ${fmt(tCut.keyframes.at(-1).t)} of ${fmt(Nc / fps)}`, tCut.keyframes[0].t >= -1.5 && tCut.keyframes.at(-1).t <= Nc / fps + 1.5);
  const evF = findEvents(tFull.rows, tFull.rows.map(r => r[2]), tFull.keyframes, fps, 'Route'), evC = findEvents(tCut.rows, tCut.rows.map(r => r[2]), tCut.keyframes, fps, 'Route');
  const turns = e => e.filter(x => /turn/i.test(x.label)), tf = turns(evF).filter(x => x.t >= cut.c0 / fps && x.t <= cut.c1 / fps), tc = turns(evC);
  check('turn events land on the same moments', tc.map(e => `${e.label} ${fmt(e.t + cut.c0 / fps)}`).join(', '), tc.length === tf.length && tc.every((e, i) => Math.abs(e.t + cut.c0 / fps - tf[i].t) <= 0.5));

  // ---- front camera on the robot clock (step 8): same camera moment for the same export moment
  const cams = JSON.parse(readFileSync(file('robot', 'cams.json'), 'utf8')), e = cams.files.find(x => basename(x.file) === basename(FRONT));
  const stt = Number(spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=start_time', '-of', 'csv=p=0', FRONT], { encoding: 'utf8' }).stdout.trim()) || 0;
  const offF = poses[0].t + fit.D + Eg - (e.first_frame_epoch + stt), offC = kept[0].t + fitC.D + EgC - (e.first_frame_epoch + stt);
  const fm = await motionSignal(FRONT, 80, 60, { fps: fpsStr, total: probe(FRONT).duration });
  const near = (off, refOff) => { const L0 = Math.round(off * fps) - refOff, x = xcorrMotion(lrv, fm, { range: [L0 - Math.round(2 * fps), L0 + Math.round(2 * fps)] }); return (x.L - L0) / fps; };
  const dF = near(offF, Ef), dC = near(offC, Ef + cut.c0);
  check('front camera time', `cam_t = video_t + ${offC.toFixed(3)} s on the cut (whole: ${offF.toFixed(3)} + ${(cut.c0 / fps).toFixed(3)}); picture check ${dC.toFixed(2)} s (whole: ${dF.toFixed(2)})`,
    Math.abs(offC - offF - cut.c0 / fps) < 1e-6 && Math.abs(dC - dF) < 0.05);

  // ---- a navigation log: the robot walks to point 1 first (left out, Hafiz 12 Dec), and the log says the route ended
  // 12 s before the robot stopped moving (e.g. walked back by hand). The robot's Time field is its local time in
  // UTC+8 with milliseconds, and its clock is 98 s ahead of the laptop's, whatever this computer's zone is.
  const ZONE = 8 * 3600, AHEAD = 98, pad = (v, n = 2) => String(v).padStart(n, '0');
  const rt = s => { const d = new Date(Math.round((s + ZONE) * 1000)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`; };
  const line = (s, o) => ({ ev: 'nav', t: s - AHEAD, rt: rt(s), ...o });
  const navEnd = mv.last - 12, p1 = b0 + 60.437, navFile = join(tmp, 'navstate.jsonl');
  writeFileSync(navFile, [{ ev: 'start' }, line(b0 + 2, { point: 0, status: 0 }), line(mv.first - 1, { point: 1, status: 3 }),
    line(p1, { point: 1, status: 0, error: '0x2300', errorName: 'point reached' }), line(b0 + 61, { point: 2, status: 3 }),
    line(navEnd, { point: 2, status: 0, error: '0x2300', errorName: 'point reached' })].map(o => JSON.stringify(o)).join('\n') + '\n');
  const ns = navSpan(navFile), wn = cutWindow({ samples: S, nav: ns });
  check('navigation log: robot time zone', `UTC${ns.zone.offset >= 0 ? '+' : ''}${ns.zone.offset / 3600} from the ${ns.zone.from} (this computer: ${Intl.DateTimeFormat().resolvedOptions().timeZone})`, ns.zone.offset === ZONE);
  check('navigation log: start at point 1', `${wn.how.start}; kept from ${fmt(Rv(wn.from))}, point 1 reached ${fmt(Rv(p1))}, robot set off ${fmt(Rv(mv.first - 1))}`,
    /point 1 reached \(navigation log\)/.test(wn.how.start) && Math.abs(wn.start - p1) < 0.002 && Math.abs(wn.from - p1) < 0.002);
  check('navigation log: end', `${wn.how.end}; route ends ${fmt(Rv(wn.end))} (log ${fmt(Rv(navEnd))}, movement ${fmt(Rv(mv.last))})`,
    /navigation log/.test(wn.how.end) && Math.abs(wn.end - navEnd) < 0.002 && Math.abs(wn.to - navEnd) < 0.002);
  const noNav = navSpan(join(tmp, 'missing.jsonl'));
  check('no navigation log', `navSpan -> ${noNav}; the cut falls back to the movement`, noNav === null);
} finally { rmSync(tmp, { recursive: true, force: true }); }
const fails = results.filter(r => !r).length;
console.log(`\n${fails ? `${fails} of ${results.length} checks FAILED` : `all ${results.length} checks passed`} in ${((Date.now() - t00) / 1000).toFixed(0)} s`);
process.exitCode = fails ? 1 : 0;
