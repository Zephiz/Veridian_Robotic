// BIM compare, pipeline side, on the run 003 fixtures (no recordings needed):
//  1. writes the office STAND-IN model (test/bim-office-standin.mjs: the lidar's walls as IFC4, turned 23.5 deg,
//     georeferenced, millimetres) and imports it with lib/bim.mjs into <scratch>/viewer/data/bim
//  2. checks the import kept the geometry: with the known true placement, the model's walls sit on the lidar walls
//  3. checks the point-pair fit (fitAlign) finds the true placement from 3 corners, and flags a wrong scale
//  4. optional --sample <file.ifc>: a public IFC (e.g. web-ifc's example.ifc, Revit IFC2x3 in mm) imports with storeys
//   node test/bim-run003.mjs <fixtures/run003> <scratch> [--sample example.ifc]
// Then the browser check:  node viewer-template/serve.mjs --session <scratch>  and  node test/bim-browser.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { importIfc, fitAlign } from '../lib/bim.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const [fixArg, outArg] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!fixArg || !outArg || !existsSync(fixArg)) { console.error('usage: node test/bim-run003.mjs <fixtures/run003> <scratch> [--sample file.ifc]'); process.exit(2); }
const FIX = resolve(fixArg), OUT = resolve(outArg), BIM = join(OUT, 'viewer', 'data', 'bim');
mkdirSync(BIM, { recursive: true });
// a fresh model starts unplaced: a placement left from an earlier browser check would give the Align check 6, 9... pairs
for (const f of ['align.json', 'align.bak.json']) rmSync(join(BIM, f), { force: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(48)} ${detail}`); };

// 1. stand-in model -> web model
const ifc = join(OUT, 'office_standin.ifc');
execFileSync(process.execPath, [join(HERE, 'bim-office-standin.mjs'), FIX, ifc], { stdio: 'inherit' });
const truth = JSON.parse(readFileSync(ifc + '.truth.json', 'utf8'));
const t0 = Date.now();
const { json, bin } = await importIfc(ifc, { log: console.log });
writeFileSync(join(BIM, 'model.bin'), bin); writeFileSync(join(BIM, 'model.json'), JSON.stringify(json));
check('stand-in imports (IFC4, mm, one storey)', json.source.schema === 'IFC4' && Math.abs(json.source.unitScale - 0.001) < 1e-9 && json.storeys.length === 1 && json.storeys[0].name === 'Level 3',
  `${json.counts.elements} elements, ${json.counts.triangles} triangles in ${Date.now() - t0} ms`);
check('georeferenced origin taken off (float32 safe)', Math.abs(json.origin[0] - truth.geo[0]) < 50 && Math.abs(json.origin[1] - truth.geo[1]) < 50 && Math.abs(json.bbox.min[0]) < 100, `origin ${json.origin.join(', ')}`);
const zs = json.bbox; check('model height = floor to ceiling', Math.abs(zs.min[2] + 0.2) < 0.005 && Math.abs(zs.max[2] - 2.71) < 0.02, `z ${zs.min[2]} .. ${zs.max[2]} m`);

// the true placement of the imported (local) model on the map
const th = truth.theta * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
const o = [json.origin[0] - truth.geo[0], json.origin[1] - truth.geo[1]];
const TRUE = { theta: truth.theta, tx: c * o[0] - s * o[1] + truth.shift[0], ty: s * o[0] + c * o[1] + truth.shift[1], tz: truth.floorZ - json.storeys[0].z };
const toMap = (p, a) => { const t = a.theta * Math.PI / 180, C = Math.cos(t), S = Math.sin(t); return [C * p[0] - S * p[1] + a.tx, S * p[0] + C * p[1] + a.ty, p[2] + a.tz]; };

// 2. walls on lidar walls: top corners of every wall box, 1.2 m up, against the lidar points in a 0.9-1.6 m band
const src = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const { readPcd } = await import('../lib/calib.mjs');
const pcd = readPcd(join(FIX, 'robot', 'map-20261203-162418', 'full_cloud.pcd'));
const G = 0.05, grid = new Map();
for (let p = 0; p < pcd.n; p++) { const z = pcd.xyz[3 * p + 2]; if (z < T.camera.floorZ + 0.9 || z > T.camera.floorZ + 1.6) continue; const k = `${Math.floor(pcd.xyz[3 * p] / G)},${Math.floor(pcd.xyz[3 * p + 1] / G)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(pcd.xyz[3 * p], pcd.xyz[3 * p + 1]); }
const nearest = (x, y) => { let b = Infinity; const i0 = Math.floor(x / G), j0 = Math.floor(y / G); for (let i = i0 - 4; i <= i0 + 4; i++) for (let j = j0 - 4; j <= j0 + 4; j++) { const a = grid.get(`${i},${j}`); if (a) for (let k = 0; k < a.length; k += 2) b = Math.min(b, Math.hypot(a[k] - x, a[k + 1] - y)); } return b; };
const P = new Float32Array(bin.buffer, bin.byteOffset + json.layout.positions.offset, json.layout.positions.bytes / 4);
const d = [];
for (const e of json.elements) { if (e.type !== 'IfcWall') continue; const T3 = new Uint32Array(bin.buffer, bin.byteOffset + json.layout.triangles.offset + 12 * e.t[0], 3 * e.t[1]); const seen = new Set(T3); for (const v of seen) { const m = toMap([P[3 * v], P[3 * v + 1], P[3 * v + 2]], TRUE); d.push(nearest(m[0], m[1])); } }
d.sort((a, b) => a - b); const med = d[d.length >> 1], p90 = d[Math.floor(d.length * 0.9)];
check('model walls sit on the lidar walls (true placement)', med < 0.08, `median ${(med * 100).toFixed(1)} cm, 90% within ${(p90 * 100).toFixed(1)} cm of a lidar point (${d.length} corners)`);
// and a placement 20 cm off (both ways) is clearly worse, so the check can tell a good placement from a bad one
const off = { ...TRUE, tx: TRUE.tx + 0.2, ty: TRUE.ty + 0.2 }, d2 = [], sample = []; for (const e of json.elements) { if (e.type !== 'IfcWall') continue; const T3 = new Uint32Array(bin.buffer, bin.byteOffset + json.layout.triangles.offset + 12 * e.t[0], 3 * e.t[1]); for (const v of new Set(T3)) sample.push([P[3 * v], P[3 * v + 1], P[3 * v + 2]]); }
for (const p of sample) { const m = toMap(p, off); d2.push(nearest(m[0], m[1])); } d2.sort((a, b) => a - b);
check('20 cm off is clearly worse (the check can tell)', d2[d2.length >> 1] > 2 * med, `median ${(d2[d2.length >> 1] * 100).toFixed(1)} cm`);

// 3. fit from 3 corners (map points read to the nearest 2 cm, as clicks would be)
const corners = [[json.bbox.min[0] + 2, json.bbox.min[1] + 3], [json.bbox.max[0] - 2, json.bbox.min[1] + 5], [0, json.bbox.max[1] - 2]];
const pairs = corners.map((m, k) => { const r = toMap([m[0], m[1], 0], TRUE); return { m, r: r.slice(0, 2).map((v, q) => Math.round((v + (k + q) % 2 * 0.013) / 0.02) * 0.02) }; });
const f = fitAlign(pairs);
check('3-point fit finds the true placement', Math.abs(f.theta - TRUE.theta) < 0.1 && Math.hypot(f.tx - TRUE.tx, f.ty - TRUE.ty) < 0.05 && f.rms < 0.03, `turn ${f.theta.toFixed(3)} vs ${TRUE.theta.toFixed(3)} deg, shift off ${(Math.hypot(f.tx - TRUE.tx, f.ty - TRUE.ty) * 100).toFixed(1)} cm, fit ±${(f.rms * 100).toFixed(1)} cm`);
const bad = fitAlign(pairs.map(p => ({ m: p.m.map(v => v * 1000), r: p.r })));
check('a model in the wrong unit shows as a scale mismatch', bad.scale < 0.01, `scale ${bad.scale.toExponential(2)}`);
writeFileSync(join(OUT, 'bim_truth_align.json'), JSON.stringify({ ...TRUE, storey: 'Level 3' }, null, 1));

// 4. a public sample IFC
if (opt('sample')) {
  const r = await importIfc(resolve(opt('sample')), { log: console.log });
  const types = Object.keys(r.json.types);
  check('sample IFC imports with storeys and types', r.json.counts.triangles > 1000 && r.json.storeys.length >= 1 && types.length >= 2, `${r.json.source.schema}, ${r.json.storeys.map(s => `${s.name} z ${s.z}`).join(', ')}; ${types.join(', ')}`);
  check('sample elements are assigned to storeys', r.json.elements.filter(e => e.storey >= 0).length / r.json.elements.length > 0.9, `${r.json.elements.filter(e => e.storey >= 0).length}/${r.json.elements.length}`);
  const sd = join(OUT, 'sample_bim'); mkdirSync(sd, { recursive: true }); writeFileSync(join(sd, 'model.json'), JSON.stringify(r.json)); writeFileSync(join(sd, 'model.bin'), r.bin);
}
const ok = results.filter(Boolean).length;
console.log(`\n${ok}/${results.length} checks pass.  Browser check: node viewer-template/serve.mjs --session "${OUT}"  then  node test/bim-browser.mjs`);
process.exitCode = ok === results.length ? 0 : 1;
