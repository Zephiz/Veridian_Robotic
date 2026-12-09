// Edge alignment on run 003's real video (25-45 s, where the robot passes the lobby, the glass office door and the
// fire-exit corridor): how far the picture is from the lidar map in heading
//   (A) with the 7 Dec track (fixtures/run003/reference, made before the heading check existed),
//   (B) after the heading check process-session runs today (calib.mjs yawOffsets, 1024 px depth edges),
//   (C) after the edge alignment on top (edgealign.mjs, 2048 px corners / door frames / wall-floor lines).
// C is fitted on every other frame (each 1/3 s) and judged on the frames in between, which it never saw.
// Also writes a before / after picture pair (red = B, green = C) to the out folder.
// usage: node test/edgealign-run003.mjs [fixtures/run003] [out folder]
// Exit code 0 = all PASS, 1 = a FAIL, 2 = no fixtures or no ffmpeg.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import { FFMPEG, ffBuffer, saveImage } from '../lib/util.mjs';
import { DATA_ROOT } from '../lib/paths.mjs';
import { readPcd, floorCeil, voxel, packForViewer, yawOffsets, smoothYaw } from '../lib/calib.mjs';
import { findEdges, edgesDoc } from '../lib/edges.mjs';
import { edgeYaw, edgeOverlay, edgeAlignSummary, EDGE_MIN_SHARP } from '../lib/edgealign.mjs';

const argv = process.argv.slice(2);
const FIX = resolve(argv[0] || process.env.ROBOT360_FIXTURES || join(DATA_ROOT, 'fixtures', 'run003')), OUT = resolve(argv[1] || join(os.tmpdir(), 'robot360_edgealign'));
const PANO = join(FIX, 'pano', 'pano_2k_full.mp4'), PCD = join(FIX, 'robot', 'map-20261203-162418', 'full_cloud.pcd');
function stop(msg) { console.log(`STOP  ${msg}`); process.exit(2); }
if (!FFMPEG) stop('ffmpeg not found');
for (const f of [PANO, PCD, join(FIX, 'reference', 'track.js'), join(FIX, 'reference', 'calib.json')]) if (!existsSync(f)) stop(`fixture missing: ${f}`);
const results = [];
function check(what, value, ok) { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(30)} ${value}`); }
const t00 = Date.now();

const src = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const cal = JSON.parse(readFileSync(join(FIX, 'reference', 'calib.json'), 'utf8'));
const N = T.frames, fps = T.fps, D2R = Math.PI / 180;
const row = f => ({ x: T.rows[4 * f] / 100, y: T.rows[4 * f + 1] / 100, h: T.rows[4 * f + 2] / 10, fwd: T.rows[4 * f + 3] / 10 });
const camOf = (f, add = 0) => { const r = row(f), c = Math.cos(r.h * D2R), s = Math.sin(r.h * D2R); return { x: r.x + cal.dfwd * c - cal.dleft * s, y: r.y + cal.dfwd * s + cal.dleft * c, z: cal.cz, F: r.fwd + r.h + add }; };

// the map's web cloud and edges, as processing makes them
const pcd = readPcd(PCD), fc = floorCeil(pcd.xyz), vox = voxel(pcd.xyz, 0.04);
const path = []; for (let f = 0; f < N; f += 15) path.push([row(f).x, row(f).y]);
const pk = packForViewer(pcd.xyz, path, 45, 0.03), cloud = Float32Array.from(pk.data, v => v / 100);
const fz = { floorZ: T.camera.floorZ, ceilZ: T.camera.ceilZ }, lines = edgesDoc(findEdges(pk.data, fz), fz).lines;

// frames 25-45 s, every 5th, at 2048 x 1024
const F0 = 752, F1 = 1346, STEP = 5, W = 2048, H = 1024, FS = W * H;
const buf = ffBuffer(['-ss', (F0 / fps).toFixed(4), '-i', PANO, '-t', ((F1 - F0) / fps).toFixed(3), '-vf', `select='not(mod(n\\,${STEP}))',scale=${W}:${H}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo']);
const frames = []; for (let j = 0; (j + 1) * FS <= buf.length; j++) frames.push({ f: F0 + j * STEP, g: buf.subarray(j * FS, (j + 1) * FS) });
const half = g => { const o = Buffer.alloc(FS / 4); for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) { const k = 2 * y * W + 2 * x; o[y * W / 2 + x] = (g[k] + g[k + 1] + g[k + W] + g[k + W + 1] + 2) >> 2; } return o; };

// B: today's heading check on these frames
const yawS = yawOffsets({ cloud: vox, frames: frames.map(({ f, g }) => { const r = row(f); return { f, gray: half(g), r: { x: r.x, y: r.y, h: r.h, fwd: r.fwd - cal.dyaw } }; }),
  floorZ: fc.floorZ, ceilZ: fc.ceilZ, q: { cz: cal.cz, dfwd: cal.dfwd, dleft: cal.dleft, dyaw: cal.dyaw }, maxDeg: 8 });
const B = smoothYaw(yawS, N, fps).corr;
// C: the edge match, measured from B as processing does
const meas = edgeYaw({ lines, cloud, frames: frames.map(({ f, g }) => ({ f, gray: g, cam: camOf(f, B[f]) })), W, H, maxDeg: 4 });
const clear = meas.filter(s => s.sharp >= EDGE_MIN_SHARP && !s.atEdge);
check('edge match', `${clear.length} of ${meas.length} frames clear (${meas[0].edges}-${meas.at(-1).edges} edge points)`, clear.length >= meas.length * 0.6);
const fitOn = meas.filter((_, i) => i % 2 === 0), judge = meas.filter((s, i) => i % 2 === 1 && s.sharp >= EDGE_MIN_SHARP && !s.atEdge);
const C = smoothYaw(fitOn, N, fps, { minSharp: EDGE_MIN_SHARP }).corr;
const stat = a => { const s = a.map(Math.abs).sort((x, y) => x - y); return { med: s[s.length >> 1], rms: Math.sqrt(a.reduce((t, v) => t + v * v, 0) / a.length), worst: s.at(-1) }; };
const fmt = s => `median ${s.med.toFixed(2)}, rms ${s.rms.toFixed(2)}, worst ${s.worst.toFixed(2)} deg`;
const sA = stat(judge.map(s => s.deg + B[s.f])), sB = stat(judge.map(s => s.deg)), sC = stat(judge.map(s => s.deg - C[s.f]));
console.log(`      held-out frames: ${judge.length}; at 8 m, 1 deg is ${(8 * Math.tan(D2R) * 100).toFixed(0)} cm sideways`);
check('A: 7 Dec track', fmt(sA), true);
check('B: + heading check', fmt(sB), true);
check('C: + edge alignment', fmt(sC), sC.med <= 0.4 && sC.med < sB.med && sC.rms < sB.rms);
const all = smoothYaw(meas, N, fps, { minSharp: EDGE_MIN_SHARP }), sum = edgeAlignSummary(all.corr.subarray(F0, F1), meas, all.used, B.subarray(F0, F1));
check('this run (25-45 s)', sum.text, sum.used > 0);

// before / after picture at the frame with the largest correction
mkdirSync(OUT, { recursive: true });
const pick = clear.sort((a, b) => Math.abs(all.corr[b.f]) - Math.abs(all.corr[a.f]))[0], g = frames.find(x => x.f === pick.f).g;
saveImage(join(OUT, 'edge_align_before.jpg'), W, H, edgeOverlay(g, W, H, lines, cloud, camOf(pick.f, B[pick.f])), 3);
saveImage(join(OUT, 'edge_align_after.jpg'), W, H, edgeOverlay(g, W, H, lines, cloud, camOf(pick.f, B[pick.f] + all.corr[pick.f]), [40, 220, 40]), 3);
console.log(`      pictures: ${OUT} (frame ${pick.f}, ${(pick.f / fps).toFixed(1)} s, turned ${all.corr[pick.f].toFixed(2)} deg)`);

const bad = results.filter(r => !r).length;
console.log(`\n${bad ? `${bad} of ${results.length} checks FAILED` : `all ${results.length} checks passed`} in ${((Date.now() - t00) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
