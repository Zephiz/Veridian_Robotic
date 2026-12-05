// Compares two viewer tracks (data/track.js) frame by frame: position, heading, robot-forward longitude, and the view
// direction fwd + heading + dyaw, which decides where things appear in the picture.
// usage: node tools/track-compare/compare_tracks.mjs <reference track.js> <other track.js> [--json out.json]
// Issue 9d: run 003's hand-built track (extras\360_viewer\data\track.js) against the pipeline's (viewer\data\track.js).
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const [refFile, othFile] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
if (!refFile || !othFile) { console.error('usage: node compare_tracks.mjs <reference track.js> <other track.js> [--json out.json]'); process.exit(1); }

const load = f => { const ctx = { window: {} }; vm.runInNewContext(readFileSync(f, 'utf8'), ctx); return ctx.window.TOUR; };
const wrap180 = a => ((a % 360) + 540) % 360 - 180;
const A = load(refFile), B = load(othFile);
const n = Math.min(A.frames, B.frames);
const row = (T, i) => ({ x: T.rows[4 * i] / 100, y: T.rows[4 * i + 1] / 100, h: T.rows[4 * i + 2] / 10, fwd: T.rows[4 * i + 3] / 10 });
const dyawA = A.camera?.dyaw || 0, dyawB = B.camera?.dyaw || 0;

// only frames while the robot was mapping (between the first and last keyframe of the reference): outside that the
// track is held still and the comparison means nothing
const t0 = A.keyframes[0].t, t1 = A.keyframes.at(-1).t;
const d = { pos: [], head: [], fwd: [], view: [] };
for (let i = 0; i < n; i++) {
  const t = i / A.fps; if (t < t0 || t > t1) continue;
  const a = row(A, i), b = row(B, i);
  d.pos.push(Math.hypot(a.x - b.x, a.y - b.y) * 100);
  d.head.push(wrap180(b.h - a.h));
  d.fwd.push(wrap180(b.fwd - a.fwd));
  d.view.push(wrap180((b.fwd + b.h + dyawB) - (a.fwd + a.h + dyawA)));
}
const stats = v => { const s = [...v].map(Math.abs).sort((p, q) => p - q), mean = v.reduce((p, q) => p + q, 0) / v.length;
  return { mean: +mean.toFixed(3), meanAbs: +(s.reduce((p, q) => p + q, 0) / s.length).toFixed(3), p50: +s[Math.floor(s.length * 0.5)].toFixed(3),
    p95: +s[Math.floor(s.length * 0.95)].toFixed(3), max: +s.at(-1).toFixed(3) }; };

const out = {
  reference: refFile, other: othFile, framesCompared: d.pos.length, framesEach: [A.frames, B.frames], window_s: [t0, t1],
  header: {
    ctrlOffset: [A.ctrlOffset, B.ctrlOffset], robotOffset: [A.robotOffset, B.robotOffset], mountYaw: [A.mountYaw, B.mountYaw],
    dyaw: [dyawA, dyawB], floorZ: [A.camera?.floorZ, B.camera?.floorZ], cz: [A.camera?.cz, B.camera?.cz],
    events: [A.events?.map(e => `${e.label} ${e.t}`), B.events?.map(e => `${e.label} ${e.t}`)],
  },
  position_cm: stats(d.pos), heading_deg: stats(d.head), fwd_deg: stats(d.fwd), view_deg: stats(d.view),
};
console.log(JSON.stringify(out, null, 1));
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 1));
