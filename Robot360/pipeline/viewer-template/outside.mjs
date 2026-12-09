// outside.mjs - "Share outside this network" (Hafiz 9 Dec): a link people on another network can open, through a free
// Cloudflare quick tunnel (https://<words>.trycloudflare.com, no account). A demo and testing stopgap: the viewer is
// still served from this PC (it must stay on and awake, speed is this PC's upload), the link changes every time, and
// Cloudflare gives quick tunnels no uptime guarantee and at most 200 requests in flight. Hosting for JKR is separate.
// Used by viewer-template/serve.mjs (copied with it into each session's viewer) and site-viewer/serve.mjs; the Capture
// Wizard and the viewers' Share boxes (outside-ui.js) switch it on and off through their server's /api/outside.
//
//   visitor -> Cloudflare -> cloudflared (this PC) -> gate (127.0.0.1, random port, here) -> the viewer's own port
// The gate is what outside visitors get, as chosen when sharing starts (Hafiz 9 Dec: view only or with edit):
// - view only (the default): anything but GET/HEAD is refused (notes, measurements, issues, feedback stay as they
//   are; the viewer keeps a visitor's notes in their own browser)
// - can edit: visitors also add and change notes, measurements, rooms and issues like someone on the Wi-Fi; this needs
//   a password. Never through the link either way: /api/outside, /api/build and /site (which start or rebuild things)
// - a password (optional for view only): a small password page, then a cookie for this sharing only
// - every request it passes on carries "x-robot360-outside: 1" (a visitor can't remove it), so the server refuses
//   /api/outside and writes from the link too, and /api/share tells the page it is opened from outside
// Only this PC can switch it on (/api/outside answers loopback requests that did not come through the link, JSON only,
// so another web page can't), and never with --local-only. It ends with Stop, or when the server's window closes.
//
// cloudflared: ROBOT360_CLOUDFLARED, else %LOCALAPPDATA%\Robot360\cloudflared.exe, else one installed (PATH, the
// Cloudflare installer's folder), else it is downloaded once into %LOCALAPPDATA%\Robot360 from Cloudflare's GitHub
// releases (about 55 MB, never into git or Robot360_Data). On Windows the download must carry a valid Authenticode
// signature from Cloudflare, Inc. or it is deleted.
import http from 'node:http';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, statSync, createWriteStream, chmodSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const WIN = process.platform === 'win32';
export const TOOL_DIR = join(process.env.LOCALAPPDATA || (WIN ? join(os.homedir(), 'AppData', 'Local') : join(os.homedir(), '.local', 'share')), 'Robot360');
const EXE = WIN ? 'cloudflared.exe' : 'cloudflared';
const ASSET = { 'win32-x64': 'cloudflared-windows-amd64.exe', 'win32-ia32': 'cloudflared-windows-386.exe', 'win32-arm64': 'cloudflared-windows-amd64.exe',
  'linux-x64': 'cloudflared-linux-amd64', 'linux-arm64': 'cloudflared-linux-arm64' }[`${process.platform}-${process.arch}`];
const RELEASE = n => `https://github.com/cloudflare/cloudflared/releases/latest/download/${n}`;
const START_TIMEOUT = 60000;
export const OUTSIDE_HEADER = 'x-robot360-outside';

// A request that came through the outside link (the gate marks it; Cloudflare adds cf-connecting-ip / cf-ray)
export const fromOutside = req => !!(req.headers[OUTSIDE_HEADER] || req.headers['cf-connecting-ip'] || req.headers['cf-ray']);
const loopback = req => /^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress || '')
  && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.host || '');   // and asked for by that name (no DNS rebinding)

// ---------------------------------------------------------------- cloudflared
export function findCloudflared(env = process.env) {
  if (env.ROBOT360_CLOUDFLARED) return existsSync(env.ROBOT360_CLOUDFLARED) ? env.ROBOT360_CLOUDFLARED : null;
  const c = [join(TOOL_DIR, EXE), ...String(env.PATH || '').split(delimiter).filter(Boolean).map(d => join(d, EXE)),
    ...(WIN ? [join(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'cloudflared', EXE), join(env.ProgramFiles || 'C:\\Program Files', 'cloudflared', EXE)] : [])];
  return c.find(f => { try { return statSync(f).isFile(); } catch { return false; } }) || null;
}
function signedByCloudflare(file) {   // Windows: Authenticode signature valid and from Cloudflare, Inc.
  const ps = `$s=Get-AuthenticodeSignature -LiteralPath $env:R360_FILE; "$($s.Status)|$($s.SignerCertificate.Subject)"`;
  return new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 30000, env: { ...process.env, R360_FILE: file } },
    (err, out) => { const [st, subj] = String(out || '').trim().split('|'); res(!err && st === 'Valid' && /O="?Cloudflare, Inc\.?"?/i.test(subj || '')); }));
}
export async function download(onProgress) {   // exported for a by-hand check: node -e "import('./outside.mjs').then(m => m.download())"
  if (!ASSET) throw new Error(`No cloudflared download for ${process.platform} ${process.arch}: install cloudflared (https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) and try again.`);
  mkdirSync(TOOL_DIR, { recursive: true });
  const to = join(TOOL_DIR, EXE), part = to + '.part';
  const r = await fetch(RELEASE(ASSET), { redirect: 'follow', signal: AbortSignal.timeout(15 * 60000) });
  if (!r.ok || !r.body) throw new Error(`Could not download cloudflared (HTTP ${r.status}). This PC needs the internet to share outside.`);
  const total = Number(r.headers.get('content-length')) || 0; let got = 0;
  const body = Readable.fromWeb(r.body); body.on('data', d => { got += d.length; onProgress?.(got, total); });
  try { await pipeline(body, createWriteStream(part)); } catch (e) { rmSync(part, { force: true }); throw new Error(`cloudflared download stopped: ${e.message}`); }
  if (statSync(part).size < 10e6 || (total && statSync(part).size !== total)) { rmSync(part, { force: true }); throw new Error('cloudflared download was incomplete: try again.'); }
  if (WIN && !(await signedByCloudflare(part))) { rmSync(part, { force: true }); throw new Error('The downloaded cloudflared.exe is not signed by Cloudflare, so it was deleted. Try again later, or install it yourself (winget install Cloudflare.cloudflared).'); }
  if (!WIN) chmodSync(part, 0o755);
  renameSync(part, to);
  return to;
}

// ---------------------------------------------------------------- the gate (outside visitors only)
const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const loginPage = (title, next, wrong) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<body style="font:16px/1.5 system-ui,sans-serif;background:#0f1418;color:#e8eef2;display:grid;place-items:center;min-height:100vh;margin:0">
<form method="post" action="/__robot360/login" style="background:#18212a;padding:28px;border-radius:12px;width:min(340px,86vw)">
<div style="font-size:19px;font-weight:600;margin-bottom:4px">${esc(title)}</div>
<div style="color:#9fb0bd;font-size:14px;margin-bottom:16px">Shared from Robot360. Enter the password you were given.</div>
<input type="hidden" name="next" value="${esc(next)}">
<input name="password" type="password" autofocus autocomplete="current-password" placeholder="Password" style="width:100%;box-sizing:border-box;font:inherit;padding:10px;border-radius:8px;border:1px solid #33414d;background:#0f1418;color:inherit">
${wrong ? '<div style="color:#ff9b8a;font-size:14px;margin-top:8px">That password is not right.</div>' : ''}
<button style="margin-top:14px;width:100%;font:inherit;font-weight:600;padding:10px;border:0;border-radius:8px;background:#2f9e6e;color:#fff">Open</button></form>`;
const readSmall = req => new Promise((res, rej) => { let b = ''; req.on('data', d => { b += d; if (b.length > 4096) { rej(new Error('too big')); req.destroy(); } }); req.on('end', () => res(b)); req.on('error', rej); });
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };

const NEVER_RE = /^\/(api\/outside|api\/build|site)\/?$/i;   // not through the link, in either mode (also spelled with %2F)
const NEVER = { test: p => { let d = p; try { d = decodeURIComponent(p); } catch { } return NEVER_RE.test(p) || NEVER_RE.test(d); } };
export function makeGate({ target, password = '', title = 'Robot360', edit = false }) {
  const token = randomBytes(24).toString('hex'), cookie = `r360o=${token}`;
  const hasCookie = req => String(req.headers.cookie || '').split(/;\s*/).includes(cookie);
  return http.createServer(async (req, res) => {
    const base = { 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };
    const url = new URL(req.url, 'http://x');
    if (password && url.pathname === '/__robot360/login' && req.method === 'POST') {
      let f; try { f = new URLSearchParams(await readSmall(req)); } catch { res.writeHead(413); return res.end(); }
      const next = (f.get('next') || '/').startsWith('/') && !(f.get('next') || '').startsWith('//') ? f.get('next') : '/';
      if (same(f.get('password') || '', password)) {
        res.writeHead(303, { ...base, Location: next, 'Set-Cookie': `${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax` }); return res.end();
      }
      await new Promise(r => setTimeout(r, 1000));   // slows down guessing
      res.writeHead(401, { ...base, 'Content-Type': 'text/html; charset=utf-8' }); return res.end(loginPage(title, next, true));
    }
    if (password && !hasCookie(req)) {
      if (req.method === 'GET' && !url.pathname.startsWith('/api/') && (req.headers.accept || '').includes('text/html')) {
        res.writeHead(401, { ...base, 'Content-Type': 'text/html; charset=utf-8' }); return res.end(loginPage(title, req.url, false));
      }
      res.writeHead(401, { ...base, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'password needed: open the link again' }));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && (!edit || NEVER.test(url.pathname))) {
      req.resume(); res.writeHead(403, { ...base, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'View only: this link was shared from outside the network, so nothing can be changed or saved through it.' }));
    }
    if (NEVER.test(url.pathname) || url.pathname === '/__robot360/login') {
      res.writeHead(404, { ...base, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!doctype html><meta charset="utf-8"><body style="font:16px system-ui,sans-serif;margin:60px auto;max-width:520px">Not shared on this link. <a href="/">Back</a>');
    }
    const headers = { ...req.headers, [OUTSIDE_HEADER]: '1' };
    if (headers.cookie) headers.cookie = String(headers.cookie).split(/;\s*/).filter(c => !c.startsWith('r360o=')).join('; ') || undefined;
    if (!headers.cookie) delete headers.cookie;
    const up = http.request({ host: '127.0.0.1', port: target, method: req.method, path: req.url, headers }, r => {
      const h = { ...r.headers, 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
      if (h.location) h.location = String(h.location).replace(/^https?:\/\/[^/]+/i, '');   // stay on the link
      res.writeHead(r.statusCode || 502, h); r.pipe(res);
    });
    up.on('error', () => { if (!res.headersSent) { res.writeHead(502, { ...base, 'Content-Type': 'text/plain' }); } res.end('The viewer on the sharing computer is not answering.'); });
    req.on('aborted', () => up.destroy()); res.on('close', () => up.destroy());
    req.pipe(up);
  });
}

// ---------------------------------------------------------------- one sharing per server process
let S = { phase: 'off' }, child = null, gate = null, startT = 0;
export const outsideStatus = () => ({ phase: S.phase, url: S.url || null, error: S.error || null, password: !!S.password, edit: !!S.edit, since: S.since || null,
  progress: S.progress || null, ...(process.env.ROBOT360_OUTSIDE_TEST ? { gatePort: S.gatePort } : {}) });

function stopAll(phase = 'off', error = null) {
  clearTimeout(startT);
  if (child) { const c = child; child = null; try { WIN ? spawn('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true }) : c.kill(); } catch { } }
  if (gate) { try { gate.close(); gate.closeAllConnections?.(); } catch { } gate = null; }
  S = { phase, ...(error ? { error } : {}) };
}
export function stopOutside() { stopAll(); return outsideStatus(); }
let hooked = false;   // cloudflared ends with this server (closing its window, Ctrl+C)
function hookExit() {
  if (hooked) return; hooked = true;
  process.on('exit', () => { if (child) stopAll(); });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(WIN ? ['SIGBREAK'] : [])]) process.on(sig, () => { if (child) stopAll(); process.exit(0); });
}

export async function startOutside({ port, password = '', edit = false, title = 'Robot360', log = () => { } }) {
  if (['download', 'starting', 'on'].includes(S.phase)) return outsideStatus();
  password = String(password || '').slice(0, 200); edit = !!edit;
  if (edit && password.length < 4) { S = { phase: 'error', error: 'Sharing with edit needs a password (4 characters or more), so only the people you give it to can change notes.' }; return outsideStatus(); }
  hookExit();
  S = { phase: 'download', password, edit, since: new Date().toISOString() };
  (async () => {
    try {
      let exe = findCloudflared();
      if (!exe) { log('Downloading cloudflared (once, about 55 MB)...'); exe = await download((n, t) => { S.progress = t ? Math.round(n / t * 100) : null; }); }
      if (S.phase !== 'download') return;   // stopped while downloading
      S.phase = 'starting'; S.progress = null;
      gate = makeGate({ target: port, password, title, edit });
      await new Promise((res, rej) => { gate.once('error', rej); gate.listen(0, '127.0.0.1', res); });
      S.gatePort = gate.address().port;
      const js = /\.(m?js)$/i.test(exe);   // tests stand in a small script for cloudflared
      child = spawn(js ? process.execPath : exe, [...(js ? [exe] : []), 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${S.gatePort}`],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = ''; const me = child;
      const read = d => {
        out = (out + d).slice(-20000);
        const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(out);
        if (m && !S.url) S.url = m[0] + '/';
        if (S.url && S.phase === 'starting' && /Registered tunnel connection/i.test(out)) { S.phase = 'on'; clearTimeout(startT); log(`Shared outside this network: ${S.url} (${edit ? 'can edit' : 'view only'}${password ? ', password' : ''})`); }
      };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', e => { if (child === me) stopAll('error', `cloudflared did not start: ${e.message}`); });
      child.on('close', code => {
        if (child !== me) return;
        const cfg = ['config.yml', 'config.yaml'].map(f => join(os.homedir(), '.cloudflared', f)).find(f => existsSync(f));
        const why = S.phase === 'on' ? 'Sharing outside stopped: cloudflared ended.' : `The tunnel did not start (cloudflared ended, code ${code}).`;
        const last = out.split('\n').filter(l => /ERR|error/i.test(l)).slice(-2).join(' ').slice(0, 300);
        stopAll('error', `${why}${cfg ? ` Rename ${cfg} for now: quick tunnels do not start while it is there.` : ''}${last ? ' ' + last : ''}`);
      });
      startT = setTimeout(() => { if (S.phase === 'starting') { if (S.url) { S.phase = 'on'; return; } stopAll('error', 'The tunnel did not start within a minute: check this PC is on the internet, then try again.'); } }, START_TIMEOUT);
    } catch (e) { stopAll('error', e.message); }
  })();
  return outsideStatus();
}

// ---------------------------------------------------------------- /api/outside on the viewer servers
// GET: the state. POST {action:'start', password, edit} / {action:'stop'}: this PC only. Answers true when it handled req.
export async function outsideApi(req, res, url, { port, host, title }) {
  if (url.pathname !== '/api/outside') return false;
  const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (fromOutside(req) || !loopback(req)) { req.resume(); json(403, { error: 'Sharing outside is switched on and off on the computer that runs the viewer.' }); return true; }
  if (req.method === 'GET') { json(200, outsideStatus()); return true; }
  if (req.method !== 'POST' || !/application\/json/i.test(req.headers['content-type'] || '')) { req.resume(); json(400, { error: 'POST JSON' }); return true; }
  let b = {}; try { b = JSON.parse(await readSmall(req) || '{}'); } catch { json(400, { error: 'bad JSON' }); return true; }
  if (b.action === 'stop') { json(200, stopOutside()); return true; }
  if (b.action !== 'start') { json(400, { error: 'action: start or stop' }); return true; }
  if (host === '127.0.0.1') { json(200, { phase: 'error', error: 'This viewer was started with --local-only (this PC only), so it is not shared outside.' }); return true; }
  json(200, await startOutside({ port, password: b.password, edit: b.edit === true, title, log: m => console.log(m) }));
  return true;
}

// What /api/share adds: this PC sees the sharing state; an outside visitor learns only that they came through the link
// (no network addresses of this PC).
export const shareExtra = req => (fromOutside(req) ? { visitor: 'outside', edit: !!S.edit, lan: false, urls: [], firewall: undefined, text: '' } : { outside: outsideStatus() });
// Writes through a view-only link are refused by the gate already; this keeps them refused if anything reaches the
// server another way with the mark on it (and /api/outside, /api/build, /site in either mode).
export function refuseOutsideWrite(req, res) {
  if (!fromOutside(req) || req.method === 'GET' || req.method === 'HEAD') return false;
  if (S.edit && S.phase === 'on' && !NEVER.test(new URL(req.url, 'http://x').pathname)) return false;
  req.resume(); res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'View only from outside the network.' })); return true;
}
