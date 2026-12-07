// Robot360 capture wizard - "Capture Wizard.cmd". A local page (this laptop only) that walks through a capture run one
// step at a time, with buttons for the laptop-side jobs: robot check, active map name, new session, pose logger
// start/stop with a live count, copying the active map into the session, notes and tape files.
//
// Toward the robot everything here is READ-ONLY: the pose logger and robot check only ask for pose/state, and SSH is
// used only for readlink/ls/find and scp FROM the robot. Robot motion, routes, mapping and map switches stay with the
// operator (controller or their own SSH); the wizard shows those as tick boxes and copyable commands only.
// Nothing touches the robot clock.
//
//   node pipeline/wizard/server.mjs [--port 8377] [--no-open]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname, basename, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { SESSIONS, DATA_ROOT } from '../lib/paths.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PIPE = resolve(HERE, '..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const PORT = Number(opt('--port') || 8377);
const NOS = '10.21.31.106';
const MAPS = '/var/opt/robot/data/maps';
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

// ---------- helpers ----------
function run(cmd, args, { cwd, env, timeoutMs = 120000, input } = {}) {
  return new Promise(res => {
    let out = '', done = false;
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true });
    const t = setTimeout(() => { if (!done) { out += `\n[stopped after ${timeoutMs / 1000} s]`; p.kill(); } }, timeoutMs);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('error', e => { out += `\n${e.message}`; });
    p.on('close', code => { done = true; clearTimeout(t); res({ code, out }); });
    if (input !== undefined) p.stdin.end(input); else p.stdin.end();
  });
}

// SSH with the vendor password (user-approved, see CLAUDE.md) via SSH_ASKPASS, so no typing is needed.
const ASKPASS = join(os.tmpdir(), 'robot360_askpass.cmd');
writeFileSync(ASKPASS, "@echo '\r\n");
const SSH_ENV = { SSH_ASKPASS: ASKPASS, SSH_ASKPASS_REQUIRE: 'force', DISPLAY: 'robot360' };
const SSH_OPTS = ['-o', 'ConnectTimeout=20', '-o', 'StrictHostKeyChecking=accept-new'];
const ssh = (cmd, timeoutMs = 60000) => run('ssh', [...SSH_OPTS, `user@${NOS}`, cmd], { env: SSH_ENV, timeoutMs });

const readJson = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const localStamp = () => new Date().toLocaleString('en-GB', { hour12: false });

function sessionDir(name) {
  if (!name || !SAFE_NAME.test(name)) throw new Error('Pick a session first.');
  const d = join(SESSIONS, name);
  if (!existsSync(d)) throw new Error(`No such session: ${d}`);
  return d;
}

function listSessions() {
  if (!existsSync(SESSIONS)) return [];
  return readdirSync(SESSIONS, { withFileTypes: true })
    .filter(d => d.isDirectory() && !d.name.startsWith('_'))
    .map(d => {
      const dir = join(SESSIONS, d.name), meta = readJson(join(dir, 'session.json')) || {};
      const robot = join(dir, 'robot'), files = existsSync(robot) ? readdirSync(robot) : [];
      return { name: d.name, dir, title: meta.name || d.name, site: meta.site, floor: meta.floor, route: meta.route,
        created: meta.created || new Date(statSync(dir).mtimeMs).toISOString(),
        poseLogs: files.filter(f => /^pose_log.*\.jsonl$/.test(f)), maps: files.filter(f => existsSync(join(robot, f)) && statSync(join(robot, f)).isDirectory()) };
    })
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created)).slice(0, 12);
}

function walk(dir) {           // [count, bytes] of all files below dir
  let n = 0, b = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { const [cn, cb] = walk(p); n += cn; b += cb; } else { n++; b += statSync(p).size; }
  }
  return [n, b];
}

// ---------- pose logger (child process) ----------
const logger = { proc: null, session: null, text: '', started: null, exit: null, proto: null };
let lastProto = null;   // 'udp' | 'tcp' from the last robot check
function loggerView() {
  // console-like text: each \n line shows only its last \r segment
  const lines = logger.text.split('\n').map(l => l.split('\r').filter(s => s.trim()).pop() || '').filter((l, i, a) => l || i < a.length - 1);
  const live = [...lines].reverse().find(l => /poses \(/.test(l) || /no answer/.test(l)) || '';
  const m = live.match(/(\d+) poses \(([\d.]+)\/s\)/), fin = logger.text.match(/Stopped after [\d.]+ min: (\d+) poses/);
  return { running: !!logger.proc, session: logger.session, proto: logger.proto, checkProto: lastProto, started: logger.started, exit: logger.exit,
    poses: fin ? +fin[1] : m ? +m[1] : 0, rate: m ? +m[2] : null, live: live.trim(),
    lost: /no answer from the robot/.test(live), localised: /localised/.test(live) ? true : / LOST/.test(live) ? false : null,
    finalPoses: fin ? +fin[1] : null, tail: lines.slice(-14).join('\n') };
}
function startLogger(session, tcp) {
  if (logger.proc) throw new Error(`The logger is already running for ${logger.session}.`);
  const dir = sessionDir(session);
  const args = [join(PIPE, 'pose-logger.mjs'), '--session', dir, '--stdin-stop', ...(tcp ? ['--tcp'] : [])];
  const p = spawn(process.execPath, args, { windowsHide: true });
  Object.assign(logger, { proc: p, session, text: '', started: new Date().toISOString(), exit: null, proto: tcp ? 'tcp' : 'udp' });
  const add = d => { logger.text += d; if (logger.text.length > 200000) logger.text = logger.text.slice(-100000); };
  p.stdout.on('data', add); p.stderr.on('data', add);
  p.on('close', code => { logger.exit = code; logger.proc = null; });
}
function stopLogger() {
  if (!logger.proc) return false;
  try { logger.proc.stdin.write('stop\n'); } catch { }
  const p = logger.proc;
  setTimeout(() => { if (logger.proc === p) p.kill(); }, 8000);  // last resort; lines already written stay
  return true;
}
const waitLoggerExit = ms => new Promise(res => { const t0 = Date.now(); const iv = setInterval(() => { if (!logger.proc || Date.now() - t0 > ms) { clearInterval(iv); res(); } }, 200); });

// ---------- actions ----------
const actions = {
  async status() { return { dataRoot: DATA_ROOT, sessions: listSessions(), logger: loggerView() }; },

  async check() {
    const r = await run(process.execPath, [join(PIPE, 'pose-logger.mjs'), '--check'], { timeoutMs: 90000 });
    const m = r.out.match(/RESULT: (PASS|WARN|FAIL) - (UDP|TCP) works/) || r.out.match(/RESULT: (PASS|WARN|FAIL)/);
    if (m && m[2]) lastProto = m[2].toLowerCase();      // the logger uses whatever the check found working
    return { ok: m && m[1] === 'PASS', result: m ? m[1] : 'FAIL', proto: lastProto, out: r.out };
  },

  async activeMap() {
    const r = await ssh(`readlink -f ${MAPS}/active; echo ---; ls -la ${MAPS}/active/; echo ---; ls -t ${MAPS} | head -n 4`);
    const name = (r.out.split('\n').find(l => l.startsWith(MAPS + '/')) || '').trim().split('/').pop() || null;
    const grids = (r.out.match(/occ_grid[^\s]*\.pgm/g) || []);
    return { ok: r.code === 0 && !!name, name, grids, out: r.out };
  },

  async newSession({ name, site, floor, route }) {
    if (!name || !name.trim()) throw new Error('Type a short name for the run.');
    const args = [join(PIPE, 'new-session.mjs'), name.trim(), '--no-open'];
    for (const [k, v] of Object.entries({ site, floor, route })) if (v && v.trim()) args.push('--' + k, v.trim());
    const r = await run(process.execPath, args, { timeoutMs: 60000 });
    const m = r.out.match(/New session: (.+)/);
    return { ok: !!m, session: m ? basename(m[1].trim()) : null, out: r.out };
  },

  // Protocol: the one the robot check found working (on 7 Dec UDP got no answers and TCP did). No check yet: run it first.
  async loggerStart({ session, proto }) {
    sessionDir(session);
    if (logger.proc) throw new Error(`The logger is already running for ${logger.session}.`);
    let chk = null;
    if (!proto && !lastProto) { chk = await actions.check(); if (!lastProto) return { ok: false, error: 'The robot did not answer the check, so the logger was not started.', out: chk.out }; }
    const use = proto || lastProto;
    startLogger(session, use === 'tcp'); await new Promise(r => setTimeout(r, 3000));
    return { ok: true, proto: use, logger: loggerView(), out: chk && chk.out };
  },
  async loggerStop() { const was = stopLogger(); await waitLoggerExit(10000); return { ok: was, logger: loggerView() }; },

  async copyMap({ session }) {
    const dir = sessionDir(session), robot = join(dir, 'robot'); mkdirSync(robot, { recursive: true });
    const a = await actions.activeMap();
    if (!a.ok || !SAFE_NAME.test(a.name)) return { ok: false, out: 'Could not read the active map name.\n' + a.out };
    const remote = `${MAPS}/${a.name}`;
    const cnt = await ssh(`find ${remote} -type f -printf '%s\\n' | awk '{s+=$1} END {print NR, s}'`);
    const scp = await run('scp', [...SSH_OPTS, '-r', '-q', `user@${NOS}:${remote}`, '.'], { cwd: robot, env: SSH_ENV, timeoutMs: 900000 });
    const local = join(robot, a.name);
    const [ln, lb] = existsSync(local) ? walk(local) : [0, 0];
    const [rn, rb] = (cnt.out.trim().split(/\s+/).map(Number));
    const ok = scp.code === 0 && ln === rn && lb === rb && ln > 0;
    const out = `Active map: ${a.name}\nRobot:  ${rn} files, ${rb} bytes\nLaptop: ${ln} files, ${lb} bytes  (${local})\n` +
      `${ok ? 'MATCH - copy complete.' : 'MISMATCH or error - press Copy again.'}\n${scp.out}`;
    return { ok, name: a.name, local, out };
  },

  async open({ session, what }) {
    const dir = sessionDir(session), extras = join(dir, 'extras'); mkdirSync(extras, { recursive: true });
    const files = {
      notes: ['notes.txt', `Notes - ${basename(dir)}\n`],
      tape: ['tape_measurements.txt', '# name | from - to | metres | tool | nearest stop\n# 1 | door width, plant room | left frame - right frame, at 1.0 m height | 0.915 | tape | stop 4\n'],
      staged: ['staged_changes.txt', '# what | where | nearest stop | photo\n'],
    };
    if (what === 'folder') { spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref(); return { ok: true }; }
    const f = files[what]; if (!f) throw new Error('unknown file');
    const p = join(extras, f[0]); if (!existsSync(p)) writeFileSync(p, f[1]);
    spawn('notepad.exe', [p], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, file: p };
  },

  async saveNotes({ session, fields }) {
    const dir = sessionDir(session), extras = join(dir, 'extras'); mkdirSync(extras, { recursive: true });
    const p = join(extras, 'notes.txt');
    const body = Object.entries(fields || {}).filter(([, v]) => String(v ?? '').trim()).map(([k, v]) => `${k}: ${String(v).trim()}`).join('\n');
    appendFileSync(p, `\n--- ${localStamp()} (capture wizard) ---\n${body}\n`);
    return { ok: true, file: p };
  },
};

// ---------- http ----------
const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return send(200, readFileSync(join(HERE, 'index.html')), 'text/html; charset=utf-8');
    if (req.method === 'GET' && url.pathname === '/logo.svg') {
      const f = join(PIPE, '..', 'brand', 'veridian-mark.svg'); return existsSync(f) ? send(200, readFileSync(f), 'image/svg+xml') : send(404, {});
    }
    const m = url.pathname.match(/^\/api\/(\w+)$/);
    if (!m || !actions[m[1]]) return send(404, { error: 'not found' });
    let body = '';
    for await (const c of req) body += c;
    const r = await actions[m[1]](body ? JSON.parse(body) : {});
    send(200, r);
  } catch (e) { send(200, { ok: false, error: e.message }); }
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}/`;
  console.log(`Robot360 capture wizard: ${url}`);
  console.log(`  sessions: ${SESSIONS}`);
  console.log('  Keep this window open while the pose logger runs. Close it when you are done.');
  if (!argv.includes('--no-open')) spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.log(`The wizard is already running: opening http://localhost:${PORT}/`);
    spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}/`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    setTimeout(() => process.exit(0), 500);
  } else { console.error(e.message); process.exit(1); }
});

// Closing the window or Ctrl+C: stop the logger cleanly so its file gets its footer.
const shutdown = async () => { if (logger.proc) { console.log('Stopping the pose logger...'); stopLogger(); await waitLoggerExit(6000); } process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown); process.on('SIGBREAK', shutdown); process.on('SIGHUP', shutdown);
