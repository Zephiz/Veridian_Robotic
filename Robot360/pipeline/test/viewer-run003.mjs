// Builds a viewer data folder from the run 003 fixtures (Robot360_Data/fixtures/run003), the way "process" would
// for the cloud parts: data/cloud.bin (web cloud, 3 cm grid), data/cloud_full.las (every point, read back), and
// track.js from the reference with cloudInfo added. The 2K full pano stands in for the 4K video (same frame numbers).
// Then preview the template on it:  node viewer-template/serve.mjs --session <out>
//   node test/viewer-run003.mjs <fixtures/run003 folder> [out folder, default %TEMP%/robot360_viewer_run003]
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, symlinkSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import { readPcd, packForViewer } from '../lib/calib.mjs';
import { writeLas, checkLas, mapTime } from '../lib/las.mjs';
import { writeThumbs } from '../lib/util.mjs';
import { findEdges, edgesDoc } from '../lib/edges.mjs';

const [fixArg, outArg] = process.argv.slice(2);
if (!fixArg || !existsSync(fixArg)) { console.error('usage: node test/viewer-run003.mjs <fixtures/run003> [out folder]'); process.exit(2); }
const FIX = resolve(fixArg), OUT = resolve(outArg || join(os.tmpdir(), 'robot360_viewer_run003')), V = join(OUT, 'viewer');
const MAP = 'map-20261203-162418';
mkdirSync(join(V, 'data'), { recursive: true }); mkdirSync(join(V, 'media'), { recursive: true });
const src = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8'), T = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const pcd = readPcd(join(FIX, 'robot', MAP, 'full_cloud.pcd'));
const path = []; for (let f = 0; f < T.frames; f += 15) path.push([T.rows[4 * f] / 100, T.rows[4 * f + 1] / 100]);
const pk = packForViewer(pcd.xyz, path, 45, 0.03); writeFileSync(join(V, 'data', 'cloud.bin'), Buffer.from(pk.data.buffer));
const fz = { floorZ: T.camera.floorZ, ceilZ: T.camera.ceilZ }, ed = edgesDoc(findEdges(pk.data, fz), fz); writeFileSync(join(V, 'data', 'edges.json'), JSON.stringify(ed));   // as processing does
const las = join(V, 'data', 'cloud_full.las'); writeLas(las, pcd); const c = checkLas(las);
if (c.n !== pcd.n) throw new Error(`LAS holds ${c.n} of ${pcd.n} points`);
T.controller = null;   // the front-camera fixture is a 20 s cut, so the viewer runs without it
T.cloudInfo = { grid: 0.03, points: pk.data.length / 3, full: pcd.n, las: 'data/cloud_full.las', lasBytes: statSync(las).size, map: MAP, mapped: mapTime(MAP), from: 'this mapping run' };
T.edges = 'data/edges.json';
T.thumbs = { dir: 'data/thumbs', ...await writeThumbs(join(FIX, 'pano', 'pano_2k_full.mp4'), join(V, 'data', 'thumbs'), { duration: T.duration }) };
writeFileSync(join(V, 'data', 'track.js'), '// run 003 reference track + cloudInfo (test/viewer-run003.mjs)\nwindow.TOUR = ' + JSON.stringify(T) + ';\n');
for (const f of ['occ_grid.png', 'viewer.json']) copyFileSync(join(FIX, 'reference', f), join(V, 'data', f));
const vid = join(V, 'media', 'pano_4k.mp4'); rmSync(vid, { force: true });
try { symlinkSync(join(FIX, 'pano', 'pano_2k_full.mp4'), vid); } catch { copyFileSync(join(FIX, 'pano', 'pano_2k_full.mp4'), vid); }
console.log(`${V}\n  web cloud ${pk.data.length / 3} points (3 cm grid), LAS ${c.n} points read back OK, ${T.thumbs.n} hover previews, ${ed.lines.length} edges (${ed.openings.length} doors / openings)`);
console.log(`  preview: node viewer-template/serve.mjs --session "${OUT}"`);
