// Share outside this network checks (viewer-template/outside.mjs, outside-ui.js; Hafiz 9 Dec). Needs no fixtures and
// no internet: test/fake-cloudflared.mjs stands in for cloudflared, and the checks talk to the gate the way cloudflared
// would. A real tunnel can only be tried on a PC with the internet (Robot360/README.txt, "Share outside").
//   node test/outside-share.mjs [--site-data <data folder with a site>]   (e.g. the one test/compare-synthetic.mjs makes)
// - the gate: view only refuses writes, /site and /api/outside; Can edit lets notes through but never /api/outside or
//   /api/build; the password page and its cookie; redirects stay on the link; the visitor's cookie is not passed on
// - the 360 viewer server: /api/outside only from this PC (not from the Wi-Fi, not through the link, JSON only), Can
//   edit needs a password, start -> link -> stop, /api/share tells a visitor nothing about this PC's addresses, writes
//   through the link refused, --local-only refuses to share, cloudflared ends with the server
// - with --site-data: the same start / visitor / stop on the site viewer
import { spawn } from 'node:child_process';
import http from 'node:http';
import os from 'node:os';
import { join, dirname } from 'node:path';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeGate } from '../viewer-template/outside.mjs';
import { lanAddresses } from '../viewer-template/lan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), PIPE = join(HERE, '..');
const argv = process.argv.slice(2), SITE_DATA = argv.includes('--site-data') ? argv[argv.indexOf('--site-data') + 1] : null;
const FAKE = join(HERE, 'fake-cloudflared.mjs'), PIDFILE = join(os.tmpdir(), `r360-fake-cf-${process.pid}.pid`);
let fails = 0, n = 0;
const check = (what, ok, detail = '') => { n++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function req(url, { method = 'GET', headers = {}, body, redirect = 'manual' } = {}) {
  try {
    const r = await fetch(url, { method, headers, body, redirect, signal: AbortSignal.timeout(5000) });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { }
    return { status: r.status, text, json, headers: r.headers };
  } catch (e) { return { status: 0, error: String(e.cause?.code || e.message), text: '', json: null, headers: new Headers() }; }
}
const post = (url, obj, headers = {}) => req(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(obj) });
const alive = pid => {   // a process that ended but whose parent is gone can linger as a zombie on Linux: that counts as ended
  try { process.kill(pid, 0); } catch { return false; }
  try { return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return true; }
};

// ---------------------------------------------------------------- the gate, against a stand-in viewer
const seen = [];
const target = http.createServer((q, s) => {
  let b = ''; q.on('data', d => (b += d)); q.on('end', () => {
    seen.push({ method: q.method, url: q.url, mark: q.headers['x-robot360-outside'], cookie: q.headers.cookie || '' });
    if (q.url === '/go') { s.writeHead(302, { Location: 'http://192.168.1.23:8360/elsewhere' }); return s.end(); }
    s.writeHead(200, { 'Content-Type': 'application/json' }); s.end(JSON.stringify({ ok: true, method: q.method }));
  });
});
await new Promise(r => target.listen(0, '127.0.0.1', r));
const tport = target.address().port;
async function gate(opts) { const g = makeGate({ target: tport, ...opts }); await new Promise(r => g.listen(0, '127.0.0.1', r)); return { g, u: `http://127.0.0.1:${g.address().port}` }; }
{
  const { g, u } = await gate({});
  const r = await req(u + '/media/a.mp4', { headers: { 'x-robot360-outside': '', cookie: 'other=1' } });
  const last = seen.at(-1);
  check('view only: GET passes, marked as outside even when the visitor sends an empty mark', r.status === 200 && last.mark === '1' && last.cookie === 'other=1', JSON.stringify(last));
  const w = await req(u + '/api/notes', { method: 'PUT', body: '{}' });
  check('view only: PUT /api/notes refused before it reaches the viewer', w.status === 403 && /View only/.test(w.json?.error) && seen.at(-1).method === 'GET');
  check('view only: POST /api/feedback refused', (await req(u + '/api/feedback', { method: 'POST', body: '{}' })).status === 403);
  check('/site is not offered on the link', (await req(u + '/site')).status === 404);
  const rd = await req(u + '/go');
  check('a redirect stays on the link (no LAN address)', rd.status === 302 && rd.headers.get('location') === '/elsewhere', rd.headers.get('location'));
  g.close();
}
{
  const { g, u } = await gate({ edit: true, password: 'demo1' });
  const before = seen.length;
  const page = await req(u + '/', { headers: { accept: 'text/html' } });
  check('password: the page asks for it first, nothing reaches the viewer', page.status === 401 && /type="password"/.test(page.text) && seen.length === before);
  check('password: an API call without it is refused', (await req(u + '/api/notes')).status === 401);
  const t0 = Date.now(), bad = await req(u + '/__robot360/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=nope&next=%2F' });
  check('password: a wrong one is refused, slowly', bad.status === 401 && /not right/.test(bad.text) && Date.now() - t0 >= 900);
  const ok = await req(u + '/__robot360/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=demo1&next=%2Frun%2Fx%2F' });
  const ck = (ok.headers.get('set-cookie') || '').split(';')[0];
  check('password: the right one sets a cookie (HttpOnly, Secure) and goes back', ok.status === 303 && ok.headers.get('location') === '/run/x/' && /^r360o=[0-9a-f]{48}$/.test(ck) && /HttpOnly/.test(ok.headers.get('set-cookie')) && /Secure/.test(ok.headers.get('set-cookie')));
  const evil = await req(u + '/__robot360/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=demo1&next=%2F%2Fevil.example' });
  check('password: "next" can\'t send the visitor to another site', evil.headers.get('location') === '/');
  const put = await req(u + '/api/notes', { method: 'PUT', headers: { cookie: `${ck}; other=2` }, body: '{}' });
  check('can edit: PUT /api/notes reaches the viewer, without the gate cookie', put.status === 200 && seen.at(-1).method === 'PUT' && seen.at(-1).cookie === 'other=2', JSON.stringify(seen.at(-1)));
  const o = await req(u + '/api/outside', { method: 'POST', headers: { cookie: ck, 'Content-Type': 'application/json' }, body: '{"action":"stop"}' });
  const b = await req(u + '/api/build', { method: 'POST', headers: { cookie: ck } });
  const enc = await req(u + '/api%2Foutside', { method: 'POST', headers: { cookie: ck, 'Content-Type': 'application/json' }, body: '{"action":"stop"}' });
  check('can edit: never /api/outside or /api/build through the link (also spelled with %2F)', o.status === 403 && b.status === 403 && enc.status === 403 && seen.at(-1).method === 'PUT');
  g.close();
}
target.close();

// ---------------------------------------------------------------- the 360 viewer server
function serve(args, env = {}) {
  const p = spawn(process.execPath, args, { cwd: PIPE, env: { ...process.env, ROBOT360_CLOUDFLARED: FAKE, ROBOT360_OUTSIDE_TEST: '1', FAKE_CF_PIDFILE: PIDFILE, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d));
  return { p, out: () => out, ready: new Promise(res => { const t = setInterval(() => { if (/Close this window/.test(out) || p.exitCode !== null) { clearInterval(t); setTimeout(res, 200); } }, 100); }) };
}
async function waitOn(base) {
  for (let i = 0; i < 40; i++) { const s = await req(base + '/api/outside'); if (s.json && s.json.phase !== 'download' && s.json.phase !== 'starting') return s.json; await sleep(250); }
  return (await req(base + '/api/outside')).json;
}
async function server(label, args, port, env) {
  rmSync(PIDFILE, { force: true });
  const s = serve([...args, '--port', String(port)], env); await s.ready;
  const base = `http://127.0.0.1:${port}`, myIp = lanAddresses()[0]?.address;
  const share = await req(base + '/api/share');
  check(`${label}: /api/share has the outside state (off)`, share.json?.outside?.phase === 'off', JSON.stringify(share.json?.outside));
  check(`${label}: /api/outside needs JSON (another web page can't switch it on)`, (await req(base + '/api/outside', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"action":"start"}' })).status === 400);
  const rebind = await new Promise(res => { const q = http.request({ host: '127.0.0.1', port, path: '/api/outside', method: 'POST', headers: { host: `evil.example:${port}`, 'Content-Type': 'application/json' } }, r => { r.resume(); res(r.statusCode); }); q.on('error', () => res(0)); q.end('{"action":"start"}'); });
  check(`${label}: /api/outside refused when asked for by another name (DNS rebinding)`, rebind === 403, String(rebind));
  check(`${label}: /api/outside refused through the link`, (await post(base + '/api/outside', { action: 'start' }, { 'x-robot360-outside': '1' })).status === 403);
  check(`${label}: /api/outside refused from a phone on the Wi-Fi`, myIp ? (await post(`http://${myIp}:${port}/api/outside`, { action: 'start' })).status === 403 : true, myIp ? '' : '(no network address here: skipped)');
  const ne = await post(base + '/api/outside', { action: 'start', edit: true, password: '' });
  check(`${label}: Can edit needs a password`, ne.json?.phase === 'error' && /needs a password/.test(ne.json?.error));
  const st = await post(base + '/api/outside', { action: 'start', password: 'demo1' });
  const on = await waitOn(base);
  check(`${label}: start -> the trycloudflare link, view only, password`, st.json && on.phase === 'on' && on.url === 'https://fake-words-for-tests.trycloudflare.com/' && on.password && !on.edit && on.gatePort > 0, JSON.stringify(on));
  check(`${label}: the console says it is shared`, /Shared outside this network: https:\/\/fake-words-for-tests\.trycloudflare\.com\/ \(view only, password\)/.test(s.out()));
  const g = `http://127.0.0.1:${on.gatePort}`;
  const login = await req(g + '/__robot360/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=demo1&next=%2F' });
  const ck = (login.headers.get('set-cookie') || '').split(';')[0];
  const vs = await req(g + '/api/share', { headers: { cookie: ck } });
  check(`${label}: a visitor's /api/share says "outside" and lists no address of this PC`, vs.json?.visitor === 'outside' && vs.json.urls.length === 0 && !vs.json.outside, JSON.stringify(vs.json));
  const page = await req(g + '/', { headers: { cookie: ck } });
  check(`${label}: the page opens through the link`, page.status === 200 && /<html|<!doctype/i.test(page.text));
  check(`${label}: writes through the view-only link refused`, (await req(g + '/api/notes', { method: 'PUT', headers: { cookie: ck }, body: '{"items":[]}' })).status === 403);
  check(`${label}: a marked write that skips the gate is refused by the server too`, (await req(base + '/api/notes', { method: 'PUT', headers: { 'x-robot360-outside': '1' }, body: '{"items":[]}' })).status === 403);
  if (label === '360 viewer') check(`${label}: "‹ Site" not offered through the link`, JSON.stringify((await req(g + '/api/site-link', { headers: { cookie: ck } })).json) === '{}');
  const pid = Number(readFileSync(PIDFILE, 'utf8'));
  const stop = await post(base + '/api/outside', { action: 'stop' }); await sleep(400);
  check(`${label}: Stop ends cloudflared and closes the gate`, stop.json?.phase === 'off' && !alive(pid) && (await req(g + '/')).status === 0);
  // Can edit, then the server window closes: cloudflared goes with it
  await post(base + '/api/outside', { action: 'start', edit: true, password: 'demo1' });
  const on2 = await waitOn(base), g2 = `http://127.0.0.1:${on2.gatePort}`;
  const l2 = await req(g2 + '/__robot360/login', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'password=demo1&next=%2F' }), ck2 = (l2.headers.get('set-cookie') || '').split(';')[0];
  const w2 = await req(g2 + '/api/no-such-thing', { method: 'PUT', headers: { cookie: ck2 }, body: '{}' });
  check(`${label}: Can edit lets a write reach the server (unknown api -> 404, not 403)`, on2.edit && w2.status === 404, `${w2.status}`);
  const pid2 = Number(readFileSync(PIDFILE, 'utf8'));
  s.p.kill('SIGTERM'); await sleep(800);
  check(`${label}: closing the server ends cloudflared`, pid2 !== pid && !alive(pid2), `${pid} ${pid2} ${alive(pid2)} exit ${s.p.exitCode} ${s.p.signalCode}`);
  rmSync(PIDFILE, { force: true });
}
await server('360 viewer', ['viewer-template/serve.mjs'], 8480, SITE_DATA ? { ROBOT360_DATA: SITE_DATA } : {});
{
  const l = serve(['viewer-template/serve.mjs', '--port', '8483', '--local-only']); await l.ready;
  const r = await post('http://127.0.0.1:8483/api/outside', { action: 'start' });
  check('360 viewer --local-only: not shared outside', r.json?.phase === 'error' && /local-only/.test(r.json.error) && !existsSync(PIDFILE));
  l.p.kill();
}
if (SITE_DATA) {
  const s = serve(['robot360.mjs', 'view', '--site', '--no-build', '--port', '8490'], { ROBOT360_DATA: SITE_DATA }); await s.ready;
  const js = await req('http://127.0.0.1:8490/outside-ui.js');
  check('site viewer serves outside-ui.js for its "On a phone" box', js.status === 200 && js.text.includes('R360Outside'));
  s.p.kill();
  await server('site viewer', ['robot360.mjs', 'view', '--site', '--no-build'], 8491, { ROBOT360_DATA: SITE_DATA });
} else console.log('(skip) site viewer: --site-data <folder> (node test/compare-synthetic.mjs <folder> makes one)');
console.log(fails ? `${fails} of ${n} checks FAILED` : `all ${n} checks passed`);
process.exit(fails ? 1 : 0);
