// Robot360 - make a new session folder:  node new-session.mjs ["short name"]
// Creates sessions\YYYY-MM-DD_<name>\ with robot\ x5\ frontcam\ export\ and a session.json, then opens it.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const SESSIONS = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'sessions');
let name = process.argv.slice(2).filter(a => !a.startsWith('--')).join(' ').trim();
if (!name) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  name = (await rl.question('Short name for this run (for example: hallway run 004): ')).trim(); rl.close();
}
const slug = (name || 'run').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'run';
const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
let dir = join(SESSIONS, `${date}_${slug}`); for (let i = 2; existsSync(dir); i++) dir = join(SESSIONS, `${date}_${slug}_${i}`);
for (const sub of ['robot', 'x5', 'frontcam', 'export']) mkdirSync(join(dir, sub), { recursive: true });
writeFileSync(join(dir, 'session.json'), JSON.stringify({ name: name || slug, created: d.toISOString(), location: '', operator: '', notes: '', inputs: {} }, null, 1));
writeFileSync(join(dir, 'WHERE FILES GO.txt'), `WHERE FILES GO - ${name || slug}
==============================================

robot\\      the whole map folder copied from the robot, e.g. map-20261203-162418 (keep the hidden .sessions folder):
               scp -r user@<robot-ip>:/var/opt/robot/data/maps/<map-folder> robot\\
x5\\         from the X5 card: VID_..._00_....insv and the matching LRV_..._01_....lrv (originals, not edited)
frontcam\\   the front-camera recording from the controller (.mp4)
export\\     the stitched 360 video from Insta360 Studio (do not trim the start; see CHECKLIST.txt)

Then double-click "Process Session.cmd" in the Robot360 folder and pick this session.
The viewer appears in viewer\\ and the checks in qa\\report.html.

Files somewhere else? Put their full paths in session.json "inputs" instead of copying them:
  "inputs": { "map": "C:/...", "insv": "C:/...", "lrv": "C:/...", "frontcam": "C:/...", "export": "C:/..." }
`);
console.log(`New session: ${dir}`);
if (!process.argv.includes('--no-open')) spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
