// Synthetic site for testing the repeat-inspection viewer before real second runs exist (Monday / Tuesday).
// Builds a throw-away data folder from the run 003 fixtures (Robot360_Data/fixtures/run003):
//   2026-12-03_run003                 the real run 003 (mapping run), as the site's first run on level 3
//   2026-12-07_1015_hallway_L3_synth  SYNTHETIC route run: same footage started 2 s later, robot 3 cm / 8 deg off
//                                     (image turned to match, so world-locked views must still line up), a red
//                                     "staged change" painted on the wall at the third stop, slightly brighter
//   2026-12-07_1440_hallway_L3_synth  SYNTHETIC same-day run: footage started 1 s later, no staged change
//   2026-12-08_0930_hallway_L2_synth  SYNTHETIC "level 2" run: run 003 again on a pretend second map
// Every synthetic run says so in its title. Nothing here is robot behaviour: it only exercises the site plumbing.
//   node test/site-synthetic.mjs <fixtures/run003> <out data folder> [--cloud <cloud.bin>] [--notes <annotations.json>]
//   then: ROBOT360_DATA=<out> node robot360.mjs site build hallway-test
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, linkSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { camAt } from '../lib/site.mjs';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const pos = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const [FIX, OUT] = pos;
if (!FIX || !OUT || !existsSync(join(FIX, 'reference', 'track.js'))) { console.error('usage: node test/site-synthetic.mjs <fixtures/run003> <out data folder> [--cloud cloud.bin] [--notes annotations.json]'); process.exit(2); }
const SITE = 'hallway-test', PANO = join(FIX, 'pano', 'pano_2k_full.mp4');
const ref = readFileSync(join(FIX, 'reference', 'track.js'), 'utf8');
const T0 = JSON.parse(ref.replace(/^[\s\S]*?window\.TOUR\s*=\s*/, '').replace(/;\s*$/, ''));
const SESS = join(OUT, 'sessions');
const link = (src, dst) => { mkdirSync(dirname(dst), { recursive: true }); if (existsSync(dst)) rmSync(dst); try { linkSync(src, dst); } catch { copyFileSync(src, dst); } };
const ff = args => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' }); if (r.status !== 0) throw new Error('ffmpeg failed'); };
function decodeCheck(f) {   // CLAUDE.md: decode-check every encode (ffprobe + one frame)
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets', '-of', 'csv=p=0', f], { encoding: 'utf8' });
  const d = spawnSync('ffmpeg', ['-v', 'error', '-ss', '5', '-i', f, '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' });
  const ok = p.status === 0 && d.status === 0 && !d.stderr.trim();
  console.log(`  decode check ${basename(f)}: ${p.stdout.trim()} (w,h,frames) ${ok ? 'ok' : 'FAILED ' + d.stderr}`);
  if (!ok) throw new Error('decode check failed: ' + f);
}

function session(id, meta, tour, { video, notes } = {}) {
  const dir = join(SESS, id), v = join(dir, 'viewer');
  mkdirSync(join(v, 'data'), { recursive: true }); mkdirSync(join(v, 'media'), { recursive: true }); mkdirSync(join(dir, 'qa'), { recursive: true });
  writeFileSync(join(dir, 'session.json'), JSON.stringify({ inputs: {}, ...meta, processed: { at: new Date().toISOString(), pipeline: 1, verdict: meta.synthetic ? 'synthetic' : 'ok', viewer: 'viewer', report: 'qa/report.html' } }, null, 1));
  writeFileSync(join(v, 'data', 'track.js'), '// synthetic site test (test/site-synthetic.mjs)\nwindow.TOUR = ' + JSON.stringify(tour) + ';\n');
  writeFileSync(join(v, 'data', 'viewer.json'), JSON.stringify({ id, title: tour.title, master: '../export/none.mp4', masterName: 'none.mp4', width: 7680, height: 3840, fps: tour.fps }, null, 1));
  copyFileSync(join(FIX, 'reference', 'occ_grid.png'), join(v, 'data', 'occ_grid.png'));
  if (opt('--cloud')) link(opt('--cloud'), join(v, 'data', 'cloud.bin'));
  if (existsSync(join(FIX, 'reference', 'report.html'))) copyFileSync(join(FIX, 'reference', 'report.html'), join(dir, 'qa', 'report.html'));
  if (video) link(video, join(v, 'media', 'pano_4k.mp4'));
  if (notes && typeof notes === 'object') writeFileSync(join(v, 'data', 'annotations.json'), JSON.stringify(notes, null, 1));
  else if (notes) {
    copyFileSync(notes, join(v, 'data', 'annotations.json'));
    const snaps = join(dirname(notes), 'snapshots');
    if (existsSync(snaps)) for (const f of readdirSync(snaps)) link(join(snaps, f), join(v, 'data', 'snapshots', f));
  }
  return dir;
}
// A run made from run 003's track: started `skip` frames later, moved by (dx, dy), heading turned by dh with the
// image turned the same way (fwd - dh), so the world direction of every pixel is unchanged.
function shifted(skip, { dx = 0, dy = 0, dh = 0, title, events = [] }) {
  const N = T0.frames - skip, rows = new Array(4 * N);
  for (let i = 0; i < N; i++) {
    const j = i + skip;
    rows[4 * i] = T0.rows[4 * j] + Math.round(dx * 100); rows[4 * i + 1] = T0.rows[4 * j + 1] + Math.round(dy * 100);
    rows[4 * i + 2] = T0.rows[4 * j + 2] + Math.round(dh * 10); rows[4 * i + 3] = T0.rows[4 * j + 3] - Math.round(dh * 10);
  }
  const dt = skip / T0.fps;
  return { ...T0, id: undefined, title, frames: N, duration: N / T0.fps, rows, kind: 'Route', controller: null,
    keyframes: T0.keyframes.map(k => ({ ...k, t: +(k.t - dt).toFixed(3), x: k.x + dx, y: k.y + dy })).filter(k => k.t >= 0),
    events: events.map(e => ({ ...e, t: +(e.t - dt).toFixed(2) })).filter(e => e.t >= 0) };
}

if (existsSync(SESS)) for (const d of readdirSync(SESS)) if (d.endsWith('_synth') || d === '2026-12-03_run003') rmSync(join(SESS, d), { recursive: true, force: true });
const media = join(OUT, '_media'); mkdirSync(media, { recursive: true });
const FPS = T0.fps, STOP3 = [37.8, 43.2];   // run 003's third hold (robot standing still), in run 003 video seconds
// task-point events where run 003 held still, as a route run's pose log would report them
const TP = [{ t: 7.5, label: 'Task point 1 reached' }, { t: 24.2, label: 'Task point 2 reached' }, { t: 40.5, label: 'Task point 3 reached' }];

// Without --notes: three SYNTHETIC notes on run 003, pinned to the building 2.5 m from the camera at its three holds, so
// the site has issues to import and show in the later runs, and site-browser.mjs runs from the fixtures alone. Their
// places are made up, not surfaces from the cloud. No author or assignee: names are typed by people, never filled in.
function synthNotes() {
  const r3 = v => +v.toFixed(3);
  const at = (num, t, category, severity, lon) => {
    const f = Math.round(t * FPS), cam = camAt(T0, f), az = (cam.K - lon) * Math.PI / 180, dist = 2.5, z = 1.2, h = 0.15;
    const ux = Math.cos(az), uy = Math.sin(az), cx = cam.x + dist * ux, cy = cam.y + dist * uy;   // centre; the square faces the camera
    const pts = [[-h, h], [h, h], [h, -h], [-h, -h]].map(([s, dz]) => [r3(cx - s * uy), r3(cy + s * ux), r3(z + dz)]);
    const pitch = r3(Math.atan2(z - cam.z, dist) * 180 / Math.PI);
    return { status: 'Open', severity, notes: `SYNTHETIC test note ${num} (site-synthetic.mjs)`, author: '', assignee: '', due: '', category, anchor: 'world',
      snapshot: null, id: `synth00${num}`, num, created: `2026-12-03T08:3${num}:00.000Z`, updated: `2026-12-03T08:3${num}:00.000Z`, frame: f, t: r3(f / FPS),
      view: { lon, pitch, fov: 90 }, dirs: [[lon - 3, pitch + 3], [lon + 3, pitch + 3], [lon + 3, pitch - 3], [lon - 3, pitch - 3]],
      world: { pts, c: [r3(cx), r3(cy), z], normal: [r3(-ux), r3(-uy), 0], cam: [r3(cam.x), r3(cam.y), r3(cam.z)], dist, src: 'synthetic' },
      robot: { x: T0.rows[4 * f] / 100, y: T0.rows[4 * f + 1] / 100, heading: T0.rows[4 * f + 2] / 10 } };
  };
  return { version: 1, title: 'Hallway mapping run 003 - 3 Dec 2026', video: 'media/pano_4k.mp4',
    items: [at(1, 8.0, 'Damage', 3, 30), at(2, 25.0, 'Cleaning needed', 2, -40), at(3, 40.0, 'Observation', 1, 90)], updated: '2026-12-03T08:40:00.000Z' };
}

console.log('Run 003 (real, level 3)' + (opt('--notes') ? '' : ', with 3 SYNTHETIC notes (no --notes given)'));
session('2026-12-03_run003', { name: 'Hallway mapping run 003', site: SITE, floor: 'L3', route: 'hallway', start: '2026-12-03T16:22:52',
  inputs: { map: 'robot/map-20261203-162418' } }, { ...T0, controller: null, title: 'Hallway mapping run 003 - 3 Dec 2026' }, { video: PANO, notes: opt('--notes') || synthNotes() });

console.log('Synthetic route run, 7 Dec 10:15 (staged change at stop 3)');
const v2 = join(media, 'synth_0715.mp4');
if (!existsSync(v2)) {
  const a = Math.round(STOP3[0] * FPS) - 60, b = Math.round(STOP3[1] * FPS) + 60 - 60;
  // red panel with a white label on the wall, visible only around the third stop (frames a..b after the 2 s trim)
  ff(['-i', PANO, '-vf', `trim=start_frame=60,setpts=PTS-STARTPTS,eq=brightness=0.04:saturation=1.1,drawbox=x=iw*0.585:y=ih*0.40:w=iw*0.05:h=ih*0.11:color=red@0.85:t=fill:enable='between(n,${a - 300},${b + 300})',drawbox=x=iw*0.595:y=ih*0.44:w=iw*0.03:h=ih*0.02:color=white:t=fill:enable='between(n,${a - 300},${b + 300})'`,
    '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-g', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', v2]);
}
decodeCheck(v2);
session('2026-12-07_1015_hallway_L3_synth', { name: 'SYNTHETIC route run 7 Dec 10:15', synthetic: true, site: SITE, floor: 'L3', route: 'hallway', start: '2026-12-07T10:15:04', map: 'map-20261203-162418' },
  shifted(60, { dx: 0.03, dy: -0.02, dh: 8, title: 'SYNTHETIC level 3 route run - 7 Dec 10:15 (run 003 footage, staged change)', events: TP }), { video: v2 });

console.log('Synthetic route run, 7 Dec 14:40 (same day)');
const v3 = join(media, 'synth_0714.mp4');
if (!existsSync(v3)) ff(['-i', PANO, '-vf', 'trim=start_frame=30,setpts=PTS-STARTPTS,eq=brightness=-0.03', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-g', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', v3]);
decodeCheck(v3);
session('2026-12-07_1440_hallway_L3_synth', { name: 'SYNTHETIC route run 7 Dec 14:40', synthetic: true, site: SITE, floor: 'L3', route: 'hallway', start: '2026-12-07T14:40:31', map: 'map-20261203-162418' },
  shifted(30, { dx: -0.02, dy: 0.04, dh: -5, title: 'SYNTHETIC level 3 route run - 7 Dec 14:40 (run 003 footage)', events: TP }), { video: v3 });

console.log('Synthetic level 2 run, 8 Dec 09:30');
session('2026-12-08_0930_hallway_L2_synth', { name: 'SYNTHETIC level 2 run', synthetic: true, site: SITE, floor: 'L2', route: 'l2-loop', start: '2026-12-08T09:30:12', map: 'map-synthetic-L2' },
  { ...T0, controller: null, title: 'SYNTHETIC level 2 run - 8 Dec 09:30 (run 003 footage on a pretend map)' }, { video: PANO });

console.log(`\nData folder: ${OUT}\nNext: ROBOT360_DATA=${OUT} node robot360.mjs site build ${SITE}`);
