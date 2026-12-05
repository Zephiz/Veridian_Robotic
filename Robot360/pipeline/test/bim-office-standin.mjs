// A STAND-IN design model of the run 003 office for testing BIM compare while JKR's model is not here: the walls the
// lidar saw 0.9-1.6 m above the floor, merged into boxes on a 10 cm grid and written as an IFC4 file (IfcWall,
// one IfcSlab, storey "Level 3", millimetres), turned and shifted away from the robot map and georeferenced like a
// real survey model would be. The true placement is written next to it (<out>.truth.json) so tests can check the
// viewer's alignment against it. It is NOT a design model: it is the lidar's own walls, so it agrees with the scan.
//   node test/bim-office-standin.mjs <fixtures/run003> <out.ifc> [--theta 23.5]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { readPcd } from '../lib/calib.mjs';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? +args[i + 1] : d; };
const [fixArg, outArg] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!fixArg || !outArg || !existsSync(fixArg)) { console.error('usage: node test/bim-office-standin.mjs <fixtures/run003> <out.ifc>'); process.exit(2); }
const FIX = resolve(fixArg);
const src = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const pcd = readPcd(join(FIX, 'robot', (T.cloudInfo && T.cloudInfo.map) || 'map-20261203-162418', 'full_cloud.pcd'));
const CAM = T.camera, G = 0.10, MIN_PTS = 6;
const TH = opt('theta', 23.5) * Math.PI / 180, SHIFT = [3.2, -12.0], GEO = [412300, 5651200];   // map = R(TH) * model + SHIFT; model sits at GEO in the site

// ---- wall cells: lidar points in a band 0.9-1.6 m above the floor, near the robot's path
const path = []; for (let f = 0; f < T.frames; f += 15) path.push([T.rows[4 * f] / 100, T.rows[4 * f + 1] / 100]);
const cells = new Map(), z0 = CAM.floorZ + 0.9, z1 = CAM.floorZ + 1.6;
for (let p = 0; p < pcd.n; p++) {
  const z = pcd.xyz[3 * p + 2]; if (z < z0 || z > z1) continue;
  const k = `${Math.floor(pcd.xyz[3 * p] / G)},${Math.floor(pcd.xyz[3 * p + 1] / G)}`; cells.set(k, (cells.get(k) || 0) + 1);
}
const near = (x, y) => path.some(q => (q[0] - x) ** 2 + (q[1] - y) ** 2 < 36);
const occ = new Set([...cells].filter(([k, n]) => { if (n < MIN_PTS) return false; const [i, j] = k.split(',').map(Number); return near((i + 0.5) * G, (j + 0.5) * G); }).map(([k]) => k));
// ---- greedy boxes: runs along x, then stack equal runs along y
const rows = new Map(); for (const k of occ) { const [i, j] = k.split(',').map(Number); if (!rows.has(j)) rows.set(j, []); rows.get(j).push(i); }
const runs = [];
for (const [j, is] of rows) { is.sort((a, b) => a - b); let a = is[0], b = is[0]; for (let k = 1; k <= is.length; k++) { if (k < is.length && is[k] === b + 1) { b = is[k]; continue; } runs.push({ i0: a, i1: b, j0: j, j1: j }); if (k < is.length) a = b = is[k]; } }
const open = new Map(), boxes = [];
for (const r of runs.sort((a, b) => a.j0 - b.j0 || a.i0 - b.i0)) {
  const key = `${r.i0},${r.i1}`, o = open.get(key);
  if (o && o.j1 === r.j0 - 1) o.j1 = r.j0; else { if (o) boxes.push(o); open.set(key, { ...r }); }
}
boxes.push(...open.values());

// ---- IFC4 text
let n = 0; const L = []; const e = s => { L.push(`#${++n}=${s};`); return `#${n}`; };
const GC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const guid = () => "'" + Array.from({ length: 22 }, (_, k) => GC[Math.floor(rnd() * (k ? 64 : 4))]).join('') + "'";
const mm = v => (v * 1000).toFixed(1);
const pt3 = (x, y, z) => e(`IFCCARTESIANPOINT((${mm(x)},${mm(y)},${mm(z)}))`);
const dirZ = e('IFCDIRECTION((0.,0.,1.))'), dirX = e('IFCDIRECTION((1.,0.,0.))');
const unit = e('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), units = e(`IFCUNITASSIGNMENT((${unit}))`);
const world = e(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, 0)},${dirZ},${dirX})`);
const ctx = e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${world},$)`);
const body = e(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
const project = e(`IFCPROJECT(${guid()},$,'Robot360 office STAND-IN (from run 003 lidar)',$,$,$,$,(${ctx}),${units})`);
const sitePl = e(`IFCLOCALPLACEMENT($,${e(`IFCAXIS2PLACEMENT3D(${pt3(GEO[0], GEO[1], 0)},${dirZ},${dirX})`)})`);
const site = e(`IFCSITE(${guid()},$,'Site',$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
const bldPl = e(`IFCLOCALPLACEMENT(${sitePl},${e(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, 0)},${dirZ},${dirX})`)})`);
const bld = e(`IFCBUILDING(${guid()},$,'Office',$,$,${bldPl},$,$,.ELEMENT.,$,$,$)`);
const stPl = e(`IFCLOCALPLACEMENT(${bldPl},${e(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, 0)},${dirZ},${dirX})`)})`);
const storey = e(`IFCBUILDINGSTOREY(${guid()},$,'Level 3',$,$,${stPl},$,$,.ELEMENT.,0.)`);
e(`IFCRELAGGREGATES(${guid()},$,$,$,${project},(${site}))`); e(`IFCRELAGGREGATES(${guid()},$,$,$,${site},(${bld}))`); e(`IFCRELAGGREGATES(${guid()},$,$,$,${bld},(${storey}))`);
const style = (r, g, b) => e(`IFCSURFACESTYLE($,.BOTH.,(${e(`IFCSURFACESTYLESHADING(${e(`IFCCOLOURRGB($,${r},${g},${b})`)},$)`)}))`);
const wallStyle = style(0.86, 0.84, 0.78), slabStyle = style(0.62, 0.64, 0.68);
const ct = Math.cos(-TH), sn = Math.sin(-TH), refDir = e(`IFCDIRECTION((${ct.toFixed(9)},${sn.toFixed(9)},0.))`);
const toModel = (x, y) => { const a = x - SHIFT[0], b = y - SHIFT[1]; return [ct * a - sn * b, sn * a + ct * b]; };   // R(-TH) (map - SHIFT)
const p2 = e('IFCAXIS2PLACEMENT2D(IFCCARTESIANPOINT((0.,0.)),$)'.replace('IFCCARTESIANPOINT((0.,0.))', e('IFCCARTESIANPOINT((0.,0.))')));
const H = CAM.ceilZ - CAM.floorZ;
function box(type, name, cx, cy, w, d, z, h, sty) {   // centre in the map frame, sides along the map axes
  const [mx, my] = toModel(cx, cy);
  const pl = e(`IFCLOCALPLACEMENT(${stPl},${e(`IFCAXIS2PLACEMENT3D(${pt3(mx, my, z)},${dirZ},${refDir})`)})`);
  const prof = e(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${mm(w)},${mm(d)})`);
  const solid = e(`IFCEXTRUDEDAREASOLID(${prof},${e(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, 0)},$,$)`)},${dirZ},${mm(h)})`);
  e(`IFCSTYLEDITEM(${solid},(${sty}),$)`);
  const pds = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${e(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`)}))`);
  return e(`${type}(${guid()},$,'${name}',$,$,${pl},${pds},$,.NOTDEFINED.)`);
}
const items = boxes.map((b, k) => box('IFCWALL', `Stand-in wall ${k + 1}`, (b.i0 + b.i1 + 1) / 2 * G, (b.j0 + b.j1 + 1) / 2 * G, (b.i1 - b.i0 + 1) * G, (b.j1 - b.j0 + 1) * G, 0, H, wallStyle));
// floor slab under the walls (map-aligned bounding box)
const xs = boxes.flatMap(b => [b.i0 * G, (b.i1 + 1) * G]), ys = boxes.flatMap(b => [b.j0 * G, (b.j1 + 1) * G]);
const bx = [Math.min(...xs), Math.max(...xs)], by = [Math.min(...ys), Math.max(...ys)];
items.push(box('IFCSLAB', 'Stand-in floor slab', (bx[0] + bx[1]) / 2, (by[0] + by[1]) / 2, bx[1] - bx[0], by[1] - by[0], -0.2, 0.2, slabStyle));
e(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${items.join(',')}),${storey})`);
const head = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');\nFILE_NAME('${basename(outArg)}','2026-12-05T12:00:00',(''),(''),'Robot360 test','Robot360 bim-office-standin','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n`;
writeFileSync(outArg, head + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n');
// truth: model (IFC, metres) -> map:  map = R(TH) * (ifc - GEO) + SHIFT;  model floor (z 0) = map floorZ
writeFileSync(outArg + '.truth.json', JSON.stringify({ theta: TH * 180 / Math.PI, shift: SHIFT, geo: GEO, floorZ: CAM.floorZ, storey: 'Level 3',
  note: 'map = R(theta) * (ifc_xy - geo) + shift; ifc z 0 = map floorZ' }, null, 1));
console.log(`${outArg}: ${boxes.length} wall boxes from ${occ.size} lidar cells (10 cm) + 1 slab, IFC4 mm, turned ${(TH * 180 / Math.PI).toFixed(1)} deg, georeferenced at ${GEO.join(', ')} m`);
