// Robot360 - make a new session folder:  node new-session.mjs ["short name"] [--site office --floor L3 --route l3-loop]
// Creates sessions\YYYY-MM-DD_<name>\ as a copy of sessions\_template (folders for each recording, READMEs saying
// what goes where, session.json), fills in the name and date, then opens it. Without a template it makes the folders itself.
import { mkdirSync, writeFileSync, existsSync, cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { SESSIONS, TEMPLATE_SESSION } from './lib/paths.mjs';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
let name = argv.filter((a, i) => !a.startsWith('--') && !['--site', '--floor', '--route'].includes(argv[i - 1])).join(' ').trim();
if (!name) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  name = (await rl.question('Short name for this run (for example: hallway run 004): ')).trim(); rl.close();
}
const slug = (name || 'run').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'run';
const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let dir = join(SESSIONS, `${date}_${slug}`); for (let i = 2; existsSync(dir); i++) dir = join(SESSIONS, `${date}_${slug}_${i}`);
const meta = { name: name || slug, created: d.toISOString(), location: '', operator: '', notes: '', inputs: {} };
// repeat inspections: which site, floor and route this run belongs to (robot360 view --site <site>)
for (const k of ['site', 'floor', 'route']) if (opt('--' + k)) meta[k] = opt('--' + k);
if (existsSync(TEMPLATE_SESSION)) {
  cpSync(TEMPLATE_SESSION, dir, { recursive: true });
  let tpl = {}; try { tpl = JSON.parse(readFileSync(join(dir, 'session.json'), 'utf8')); } catch { }
  delete tpl._help;
  writeFileSync(join(dir, 'session.json'), JSON.stringify({ ...tpl, ...meta, location: tpl.location || '', operator: tpl.operator || '' }, null, 1));
} else {
  for (const sub of ['robot', 'x5', 'frontcam', 'rearcam', 'export']) mkdirSync(join(dir, sub), { recursive: true });
  writeFileSync(join(dir, 'session.json'), JSON.stringify(meta, null, 1));
  writeFileSync(join(dir, 'WHERE FILES GO.txt'), `WHERE FILES GO - ${name || slug}
==============================================

The Capture Wizard's Collect step fills these by itself. By hand:
robot\\      the map folder from the robot (keep the hidden .sessions folder) and the run's on-board recording (.db3)
x5\\         from the X5 card: VID_..._00_....insv and the matching LRV_..._01_....lrv (originals, not edited)
frontcam\\   front camera recorded on the robot (.mkv); rearcam\\ the rear one
export\\     leave empty: Process stitches the 360 video with the Insta360 MediaSDK (4K)

Then press Process in the Capture Wizard, or double-click "Process Session.cmd" in Veridian_Robotic\\Robot360.
The viewer appears in viewer\\ and the checks in qa\\report.html.

Files somewhere else? Put their full paths in session.json "inputs" instead of copying them:
  "inputs": { "map": "C:/...", "bag": "C:/....db3", "insv": "C:/...", "lrv": "C:/...", "frontcam": "C:/...", "rearcam": "C:/...", "export": "C:/..." }
  `);
}
console.log(`New session: ${dir}`);
if (!process.argv.includes('--no-open')) spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
