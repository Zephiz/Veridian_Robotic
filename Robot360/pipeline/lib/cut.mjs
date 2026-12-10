// Cutting a route run to the route itself (docs/design/ROBOT_AUTOSTOP_PLAN.md phase 1, Hafiz 9 Dec): the viewer's
// 360 copy starts a few seconds before the robot sets off on its route and ends a few seconds after it stops, so the
// set-up before and the walk back after are left out. The original .insv, .lrv and the stitched export are never
// changed: only the viewer's 4K copy is made from part of the export, and everything that counts frames in the viewer
// (track, events, robot cameras, paused full-size stills) is shifted to match.
//
// Where the route starts and ends, in the robot clock (the clock of the on-board recording):
//   - from the wizard's navigation-state log (robot\navstate.jsonl, lib/navlog.mjs): the first "navigating" and the
//     last "navigation complete" / error after it, to the second (the robot's own Time field), then sharpened with
//     the robot's movement in the on-board recording;
//   - else from the robot's planner path in the on-board recording (/local_path, read in lib/bag.mjs): it is
//     published only while the robot navigates, so its first and last message are the route's start and end (runs
//     from before the navigation log existed, e.g. 9 Dec, when the robot was driven back after the route);
//   - otherwise from the movement alone: the first and last moment the robot is away from where it stood.
import { existsSync, readFileSync } from 'node:fs';
import { robotTimeS } from './robotproto.mjs';

export const CUT_BEFORE = 3, CUT_AFTER = 5;   // s kept before the start and after the end

const angle = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const away = (p, q, dist, turn) => Math.hypot(p.x - q.x, p.y - q.y) > dist || angle(p.yaw, q.yaw) > turn;
const at = (S, t) => { let i = 0; while (i + 1 < S.length && S[i + 1].t <= t) i++; return S[i]; };

// samples: [{ t (robot clock, s), x, y (m), yaw (deg) }], time order. First moment the robot is away from where it
// stood at `from` (default: the start), and last moment it is away from where it stood at `to` (default: the end).
export function moveSpan(S, { from = null, to = null, dist = 0.2, turn = 10 } = {}) {
  if (!S || S.length < 2) return null;
  const a = from === null ? S[0] : at(S, from), b = to === null ? S.at(-1) : at(S, to);
  const first = S.find(p => p.t >= a.t && away(p, a, dist, turn));
  const last = [...S].reverse().find(p => p.t <= b.t && away(p, b, dist, turn));
  return first && last && last.t > first.t ? { first: first.t, last: last.t } : null;
}

// The on-board recording's planner span (readBagPoses().planner, robot clock) in navSpan's shape, or null.
export const plannerSpan = p => p && p.end > p.start ? { start: p.start, end: p.end, endWhy: 'the robot stopped navigating', src: 'planner path in the on-board recording' } : null;

// navstate.jsonl -> the route's start and end on the robot clock (whole seconds), or null.
export function navSpan(file) {
  if (!file || !existsSync(file)) return null;
  const nav = readFileSync(file, 'utf8').split(/\r?\n/).map(l => { try { return JSON.parse(l); } catch { return null; } })
    .filter(o => o && o.ev === 'nav' && robotTimeS(o.rt) !== null).map(o => ({ ...o, rs: robotTimeS(o.rt) }));
  const go = nav.filter(n => n.status === 3);
  if (!go.length) return null;
  const lastGo = go.at(-1), end = nav.find(n => n.rs >= lastGo.rs && n !== lastGo && (n.status === 4 || n.status === 0 || n.error));
  return { start: go[0].rs, end: end ? end.rs : null, endWhy: end ? (end.error && end.error !== '0x2300' ? end.errorName : 'last point reached') : null, points: [...new Set(go.map(n => n.point))] };
}

// The part of the run to keep, robot clock. how.start / how.end say where each end came from.
export function cutWindow({ samples, nav = null, before = CUT_BEFORE, after = CUT_AFTER }) {
  if (!samples || samples.length < 2) return null;
  const t0 = samples[0].t, t1 = samples.at(-1).t, inside = t => t !== null && t >= t0 - 5 && t <= t1 + 5;
  const mv = moveSpan(samples);
  if (!mv) return null;
  let start = mv.first, end = mv.last, how = { start: 'the robot starts moving', end: 'the robot stops moving' };
  if (nav && inside(nav.start)) {
    const m = moveSpan(samples, { from: nav.start - 2 });
    start = m ? Math.min(m.first, nav.start + 2) : nav.start; how.start = `the route starts (${nav.src || 'navigation log'})`;
  }
  if (nav && nav.end !== null && inside(nav.end) && nav.end > start) {
    const m = moveSpan(samples, { from: start, to: nav.end + 2 });
    end = m ? Math.max(m.last, nav.end - 2) : nav.end; how.end = `the route ends: ${nav.endWhy} (${nav.src || 'navigation log'})`;
  }
  return { from: Math.max(t0, start - before), to: Math.min(t1, end + after), start, end, how };
}

// Robot-clock window -> whole export frames [c0, c1). R: robot_t of export frame 0 (approximate is fine: the margins
// cover it). Returns null when the cut would keep (almost) everything.
export function cutFrames({ from, to }, { R, fps, frames, minSaved = 1 }) {
  const c0 = Math.max(0, Math.floor((from - R) * fps)), c1 = Math.min(frames, Math.ceil((to - R) * fps));
  if (c1 - c0 < fps * 5) return null;
  return c0 + (frames - c1) >= minSaved * fps ? { c0, c1 } : null;
}

// ffmpeg input options that read export frames c0 .. c1-1 (put them before -i). With a re-encode the seek is frame
// exact: frames earlier than the -ss time are decoded and dropped, so the half-frame margin picks frame c0.
export const cutInputArgs = ({ c0, c1 }, fps) => ['-ss', Math.max(0, (c0 - 0.5) / fps).toFixed(6), '-t', ((c1 - c0) / fps).toFixed(6)];
