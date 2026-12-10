// Check of lib/drivecopy.mjs and new-session.mjs (feedback fb-20261210-164144-d976: New session stopped with
// "ECONNRESET: connection reset by peer, copyfile ... _template\robot\README.txt" on Google Drive).
//   node Robot360/pipeline/test/drivecopy.mjs        Exit 0 = all PASS. No fixtures needed.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { copyTree, withRetry } from '../lib/drivecopy.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w.padEnd(66)} ${d}`); };
const err = code => Object.assign(new Error(code + ': connection reset by peer, copyfile'), { code });
const root = mkdtempSync(join(tmpdir(), 'r360-drivecopy-')), T = join(root, 'data', 'sessions', '_template');
for (const sub of ['robot', 'x5', 'frontcam', 'rearcam', 'export']) { mkdirSync(join(T, sub), { recursive: true }); writeFileSync(join(T, sub, 'README.txt'), sub + ' goes here\n'); }
writeFileSync(join(T, 'session.json'), JSON.stringify({ _help: 'x', location: 'office', operator: '' }));
const quick = { waitMs: 1, wait: () => { } };

// 1. withRetry: a reset twice, then it works; a missing file is not retried
let n = 0; const v = withRetry(() => { if (++n < 3) throw err('ECONNRESET'); return 'ok'; }, quick);
check('withRetry: ECONNRESET twice, then it works', v === 'ok' && n === 3, `${n} tries`);
let m = 0; let thrown = null; try { withRetry(() => { m++; throw err('ENOENT'); }, quick); } catch (e) { thrown = e.code; }
check('withRetry: ENOENT is not retried', thrown === 'ENOENT' && m === 1, `${m} try`);

// 2. copyTree: the robot README resets twice (copied), the x5 one always (listed, not thrown)
const tries = {}, io = { copyFile: (a, b) => { const k = a.replace(T, ''); tries[k] = (tries[k] || 0) + 1;
  if (/robot/.test(k) && tries[k] < 3) throw err('ECONNRESET'); if (/x5/.test(k)) throw err('ECONNRESET'); copyFileSync(a, b); } };
const D = join(root, 'copy'), c = copyTree(T, D, { ...quick, io });
check('copyTree: a file reset twice is copied on the third try', existsSync(join(D, 'robot', 'README.txt')) && tries[join('/robot', 'README.txt').replace(/\//g, process.platform === 'win32' ? '\\' : '/')] === 3, JSON.stringify(tries));
check('copyTree: a file that keeps failing is listed, the rest copied', c.failed.length === 1 && /x5/.test(c.failed[0].path) && c.failed[0].code === 'ECONNRESET' && c.files === 5 && existsSync(join(D, 'x5')), JSON.stringify(c));

// 3. new-session.mjs on a data folder with a template: the session is made with its folders and session.json
const r = spawnSync(process.execPath, [join(HERE, '..', 'new-session.mjs'), 'drive copy test', '--site', 'office', '--no-open'], { env: { ...process.env, ROBOT360_DATA: join(root, 'data') }, encoding: 'utf8' });
const made = (r.stdout.match(/New session: (.+)/) || [])[1];
const sj = made ? JSON.parse(readFileSync(join(made.trim(), 'session.json'), 'utf8')) : {};
check('new-session: made from the template (folders, READMEs, session.json)', r.status === 0 && made && ['robot', 'x5', 'frontcam', 'rearcam', 'export'].every(s => existsSync(join(made.trim(), s, 'README.txt'))) && sj.name === 'drive copy test' && sj.site === 'office' && sj.location === 'office' && !sj._help, (r.stdout + r.stderr).trim().slice(0, 200));

// 4. a folder left half made by an earlier New session (template files only, raw session.json) is finished, no _2;
//    a made session of the same name is never touched (a _2 is made beside it)
const S = join(root, 'data', 'sessions'), d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const half = join(S, `${date}_half_made`); mkdirSync(join(half, 'robot'), { recursive: true }); writeFileSync(join(half, 'robot', 'README.txt'), 'x');
const r2 = spawnSync(process.execPath, [join(HERE, '..', 'new-session.mjs'), 'half made', '--no-open'], { env: { ...process.env, ROBOT360_DATA: join(root, 'data') }, encoding: 'utf8' });
const sj2 = existsSync(join(half, 'session.json')) ? JSON.parse(readFileSync(join(half, 'session.json'), 'utf8')) : {};
check('new-session: a half-made folder is finished, not passed over for _2', r2.status === 0 && /Finished the session folder/.test(r2.stdout) && r2.stdout.includes('New session: ' + half) && sj2.created && !existsSync(half + '_2'), r2.stdout.trim().split('\n').join(' | ').slice(0, 200));
const r3 = spawnSync(process.execPath, [join(HERE, '..', 'new-session.mjs'), 'half made', '--no-open'], { env: { ...process.env, ROBOT360_DATA: join(root, 'data') }, encoding: 'utf8' });
check('new-session: a made session is left alone (a _2 beside it)', r3.status === 0 && r3.stdout.includes('New session: ' + half + '_2') && !/Finished/.test(r3.stdout), r3.stdout.trim().slice(0, 160));

rmSync(root, { recursive: true, force: true });
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} checks passed`);
process.exit(bad ? 1 : 0);
