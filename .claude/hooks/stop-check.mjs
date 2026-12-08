// Stop hook: Claude can't end its turn while the checks below fail ("done means evidence", enforced).
//   1. Pipeline code changed since the last passing run -> npm run test:quick. Exit 2 from the tests means no
//      fixtures or no ffmpeg (usual in the cloud): skipped with a note, not blocked.
//   2. The guardrails changed (.claude/hooks, .githooks) -> npm run test:hooks.
//   3. Every video (.mp4/.mkv/.mov/.webm) written during this session, in the repo or in the data folder's
//      sessions\*\viewer and work: ffprobe + one decoded frame.
// A turn with no such changes costs nothing. The same failure 3 stops in a row is let through with a note, so a
// failure Claude can't fix (say, one that was already there) doesn't loop; Claude must then report it.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATE_DIR = join(ROOT, '.claude', '.state'), STATE = join(STATE_DIR, 'stop-check.json');
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { }
const state = (() => { try { return JSON.parse(readFileSync(STATE, 'utf8')); } catch { return {}; } })();
const save = () => { try { mkdirSync(STATE_DIR, { recursive: true }); writeFileSync(STATE, JSON.stringify(state, null, 1)); } catch { } };
const notes = [], failures = [];
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 16);
const tail = (s, n = 30) => s.trim().split('\n').slice(-n).join('\n');

// ---- 1 and 2: tests, when the code they cover changed
const PIPE = /^Robot360\/pipeline\/(?!viewer-template\/|site-viewer\/).*\.(mjs|cjs|js|py|json)$/;
const GUARD = /^(\.claude\/hooks\/|\.githooks\/|\.claude\/settings\.json$)/;
function changed() {
  if (sh('git', ['rev-parse', '--git-dir']).status !== 0) return [];
  const files = new Set();
  for (const l of sh('git', ['status', '--porcelain', '-uall']).stdout.split('\n')) if (l.length > 3) files.add(l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));
  const up = sh('git', ['rev-parse', '--verify', '-q', '@{upstream}']).status === 0 ? '@{upstream}' : sh('git', ['rev-parse', '--verify', '-q', 'origin/main']).status === 0 ? 'origin/main' : null;
  if (up) for (const f of sh('git', ['diff', '--name-only', `${up}...HEAD`]).stdout.split('\n')) if (f) files.add(f);
  return [...files];
}
function fingerprint(files) {
  const h = createHash('sha1').update(sh('git', ['rev-parse', 'HEAD']).stdout);
  for (const f of files.sort()) { h.update(f); try { h.update(readFileSync(join(ROOT, f))); } catch { h.update('-gone-'); } }
  return h.digest('hex').slice(0, 16);
}
const SCRIPTS = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts || {}; } catch { return {}; } })();
function runTest(name, files) {
  const fp = fingerprint(files), key = `pass_${name}`;
  if (state[key] === fp || state[`skip_${name}`] === fp) return;
  if (!SCRIPTS[name]) return;
  const r = sh(SCRIPTS[name], [], { shell: true, timeout: 280000 });
  const out = (r.stdout || '') + (r.stderr || '');
  if (r.status === 0) { state[key] = fp; notes.push(`npm run ${name}: passed`); }
  else if (r.status === 2 && (state[`skip_${name}`] = fp)) notes.push(`npm run ${name} skipped: ${(out.match(/STOP\s+(.*)|fixtures not found:?\s*(.*)/) || [, 'no fixtures or no ffmpeg here'])[1] || 'no fixtures or no ffmpeg here'}`);
  else failures.push(`npm run ${name} failed (exit ${r.status ?? r.signal}):\n${tail(out)}`);
}
const files = changed();
const pipe = files.filter(f => PIPE.test(f)), guard = files.filter(f => GUARD.test(f));
if (pipe.length) runTest('test:quick', pipe);
if (guard.length) runTest('test:hooks', guard);

// ---- 3: decode-check the videos written during this session
const marker = join(STATE_DIR, `session-${String(input.session_id || 'unknown').replace(/[^\w-]/g, '')}.json`);
let since = 0; try { since = JSON.parse(readFileSync(marker, 'utf8')).start; } catch { }
const busy = (input.background_tasks || []).some(t => /running/i.test(t.status || ''));
if (since) {
  const VIDEO = /\.(mp4|mkv|mov|webm)$/i, SKIP = /^(node_modules|\.git|robot360_part)$/;
  const found = [];
  const walk = (d, depth) => {
    let ents = []; try { ents = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (depth > 0 && !SKIP.test(e.name)) walk(p, depth - 1); }
      else if (VIDEO.test(e.name)) { try { const s = statSync(p); if (s.mtimeMs >= since && !(busy && Date.now() - s.mtimeMs < 60000)) found.push([p, s]); } catch { } }
    }
  };
  walk(ROOT, 5);
  try {
    const { SESSIONS } = await import(pathToFileURL(join(ROOT, 'Robot360', 'pipeline', 'lib', 'paths.mjs')).href);
    if (existsSync(SESSIONS)) for (const s of readdirSync(SESSIONS)) {
      if (s.startsWith('_')) continue;
      const d = join(SESSIONS, s);
      for (const sub of ['viewer', 'work']) walk(join(d, sub), 3);
    }
  } catch { }
  const checked = state.decoded || {};
  const todo = found.filter(([p, s]) => checked[p] !== `${s.size}:${s.mtimeMs}`).slice(0, 25);
  if (todo.length && sh('ffprobe', ['-version']).status !== 0) notes.push(`${todo.length} new video(s) not decode-checked: ffprobe not found`);
  else for (const [p, s] of todo) {
    const pr = sh('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', p], { timeout: 60000 });
    const fr = pr.status === 0 && pr.stdout.trim() ? sh('ffmpeg', ['-v', 'error', '-i', p, '-frames:v', '1', '-f', 'null', '-'], { timeout: 60000 }) : null;
    if (pr.status !== 0 || !pr.stdout.trim()) failures.push(`decode check failed: ${p}\n  ffprobe: ${tail(pr.stderr || 'no video stream', 3)}`);
    else if (fr.status !== 0) failures.push(`decode check failed: ${p}\n  first frame: ${tail(fr.stderr || '', 3)}`);
    else { checked[p] = `${s.size}:${s.mtimeMs}`; notes.push(`decode-checked ${relative(ROOT, p).startsWith('..') ? p : relative(ROOT, p)} (${pr.stdout.trim()})`); }
  }
  state.decoded = Object.fromEntries(Object.entries(checked).slice(-500));
}

// ---- verdict
if (failures.length) {
  const fh = hash(failures.join('\n'));
  state.failRepeat = state.lastFail === fh ? (state.failRepeat || 1) + 1 : 1;
  state.lastFail = fh; save();
  if (state.failRepeat <= 3) {
    process.stderr.write(`Robot360 stop check: not done yet. Fix this (or, if it can't be fixed here, say so plainly in your reply with the output):\n\n${failures.join('\n\n')}\n`);
    process.exit(2);
  }
  process.stdout.write(JSON.stringify({ systemMessage: `Robot360 stop check still failing after 3 tries, let through: ${failures.map(f => f.split('\n')[0]).join('; ')}` }));
  process.exit(0);
}
state.lastFail = null; state.failRepeat = 0; save();
if (notes.length) process.stdout.write(JSON.stringify({ systemMessage: `Robot360 stop check: ${notes.join('; ')}` }));
process.exit(0);
