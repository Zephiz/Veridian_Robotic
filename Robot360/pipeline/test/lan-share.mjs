// Network sharing checks (viewer-template/lan.mjs, qr.js; Hafiz 8 Dec: the viewers are open to the local network by
// default). Needs no fixtures and no internet:
//   node test/lan-share.mjs [--site-data <data folder with a site>]   (e.g. the one test/compare-synthetic.mjs makes)
// - QR codes: the same symbols as when checked against a decoder (and decoded again when the jsqr package is there:
//   npm install --no-save jsqr), every length up to a long view link
// - addresses: Wi-Fi / Ethernet before virtual adapters, no link-local
// - Windows Firewall verdicts from sample PowerShell answers (the PowerShell call itself only runs on Windows)
// - the viewer server: on this network by default (reached on this machine's own network address), /api/share, the
//   console link and QR; with --local-only only 127.0.0.1 answers and /api/share says so
// - with --site-data: the same for the site viewer, and its /qr.js
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanAddresses, lanUrls, judgeFirewall, qr, listenHost } from '../viewer-template/lan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), PIPE = join(HERE, '..');
const argv = process.argv.slice(2), SITE_DATA = argv.includes('--site-data') ? argv[argv.indexOf('--site-data') + 1] : null;
let fails = 0, n = 0;
const check = (what, ok, detail = '') => { n++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };

// ---------------------------------------------------------------- QR
const Q = qr(), bits = q => { let s = ''; for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) s += q.dark(x, y) ? 1 : 0; return s; };
const sha = s => createHash('sha1').update(s).digest('hex').slice(0, 16);
for (const [t, ver, mask, h] of [['http://192.168.1.23:8360/', 2, 7, '558deb038eb413b0'],
  ['http://10.21.31.50:8361/run/2026-12-08_1000_compare_synth/#view=12.34,-45.0,0.0,90,f', 5, 4, '99502130ad1503d6']]) {
  const q = Q.encode(t, 'M');
  check(`QR of ${t.length} characters is the decoder-checked symbol`, q.version === ver && q.mask === mask && sha(bits(q)) === h, `version ${q.version}, mask ${q.mask}`);
}
let jsQR = null; try { jsQR = createRequire(import.meta.url)('jsqr'); } catch { }
if (jsQR) {
  let ok = 0, tot = 0;
  for (const level of ['L', 'M']) for (let len = 1; len <= 400; len += len < 80 ? 1 : 11) {
    const s = Array.from({ length: len }, (_, i) => 'abcdefghijklmnopqrstuvwxyz0123456789/:.#=,-_é'[(i * 7 + len) % 45]).join('');
    const q = Q.encode(s, level), sc = 3, b = 4, W = (q.size + 2 * b) * sc, px = new Uint8ClampedArray(W * W * 4).fill(255);
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y))
      for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) { const o = (((y + b) * sc + dy) * W + (x + b) * sc + dx) * 4; px[o] = px[o + 1] = px[o + 2] = 0; }
    const r = jsQR(px, W, W); tot++; if (r && r.data === s) ok++;
  }
  check('QR codes decode (jsqr), every length 1-400, levels L and M', ok === tot, `${ok}/${tot}`);
} else console.log('(skip) decoder round trip: npm install --no-save jsqr to run it');
check('QR as SVG and as console blocks', /^<svg[^>]+viewBox="0 0 33 33"/.test(Q.svg('http://192.168.1.23:8360/')) && Q.text('http://192.168.1.23:8360/').split('\n').length === 15);

// ---------------------------------------------------------------- addresses
const ifs = {
  'vEthernet (WSL)': [{ family: 'IPv4', address: '172.20.48.1', internal: false }],
  'Loopback Pseudo-Interface 1': [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
  'Ethernet 3': [{ family: 'IPv4', address: '169.254.10.20', internal: false }],
  'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.23', internal: false }, { family: 'IPv6', address: 'fe80::1', internal: false }],
  'VirtualBox Host-Only Network': [{ family: 'IPv4', address: '192.168.56.1', internal: false }],
};
const got = lanAddresses(ifs).map(a => a.address);
check('Wi-Fi address first, virtual adapters after it, no loopback / link-local / IPv6', got.join() === '192.168.1.23,192.168.56.1,172.20.48.1', got.join());
check('links carry the port', lanUrls(8361, ifs)[0] === 'http://192.168.1.23:8361/');
check('listen on the network by default, 127.0.0.1 with --local-only or ROBOT360_LOCAL_ONLY=1',
  listenHost([], {}) === '0.0.0.0' && listenHost(['--local-only'], {}) === '127.0.0.1' && listenHost([], { ROBOT360_LOCAL_ONLY: '1' }) === '127.0.0.1');

// ---------------------------------------------------------------- Windows Firewall verdicts
const fw = (prof, rules, off = []) => judgeFirewall({ prof, fw: ['Domain', 'Private', 'Public'].map(n => ({ n, on: off.includes(n) ? 'False' : 'True' })), rules }).state;
check('firewall: allowed on Private, network Private -> ok', fw(['Private'], [{ a: 'Allow', p: 'Private' }]) === 'ok');
check('firewall: block rule wins over allow', fw(['Private'], [{ a: 'Allow', p: 'Private' }, { a: 'Block', p: 'Private' }]) === 'blocked');
check('firewall: allowed only on Private, network Public -> public', fw('Public', [{ a: 'Allow', p: 'Private' }]) === 'public');
check('firewall: no rule yet -> ask', fw(['Private'], []) === 'ask');
check('firewall: off for this network -> ok', fw(['Public'], [{ a: 'Block', p: 'Public' }], ['Public']) === 'ok');
check('firewall: Any / "Domain, Private" profiles, DomainAuthenticated network', fw(['DomainAuthenticated'], [{ a: 'Allow', p: 'Domain, Private' }]) === 'ok' && fw([1], { a: 'Allow', p: 'Any' }) === 'ok');
check('firewall: says how to fix it', /Allow an app through Windows Firewall/.test(judgeFirewall({ prof: 'Private', rules: [{ a: 'Block', p: 'Any' }] }).text));
{ // the gaming PC, 9 Dec: Ethernet set to Public, no Node.js rule yet -> say to make the network Private first
  const pub = judgeFirewall({ prof: 'Public', rules: [] }), priv = judgeFirewall({ prof: 'Private', rules: [] });
  check('firewall: no rule on a Public network says to set it to Private first', pub.state === 'ask' && /set to Public/.test(pub.text) && /Ethernet/.test(pub.text) && !/set to Public/.test(priv.text));
}

// ---------------------------------------------------------------- the servers
const myIp = lanAddresses()[0]?.address;
function serve(args, env = {}) {
  const p = spawn(process.execPath, args, { cwd: PIPE, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d));
  return { p, out: () => out, ready: new Promise(res => { const t = setInterval(() => { if (/Close this window/.test(out) || p.exitCode !== null) { clearInterval(t); setTimeout(res, 200); } }, 100); }) };
}
const get = (url, json = true) => fetch(url, { signal: AbortSignal.timeout(3000) }).then(r => (json ? r.json() : r.text())).catch(e => ({ error: String(e.cause?.code || e.message) }));
async function server(label, args, port, env) {
  const s = serve([...args, '--port', String(port)], env); await s.ready;
  const share = await get(`http://127.0.0.1:${port}/api/share`);
  check(`${label}: /api/share lists this computer's network links`, share.lan === true && share.urls[0] === `http://${myIp}:${port}/`, JSON.stringify(share));
  const viaLan = myIp ? await get(`http://${myIp}:${port}/api/share`) : { error: 'no network address in this machine' };
  check(`${label}: answers on this machine's network address ${myIp}`, viaLan.lan === true, viaLan.error || '');
  check(`${label}: console shows the network link and a QR code`, s.out().includes(`Others on the same Wi-Fi or network open:   http://${myIp}:${port}/`) && /[█▀▄]{20}/.test(s.out()));
  s.p.kill();
  const l = serve([...args, '--port', String(port + 1), '--local-only'], env); await l.ready;
  const ls = await get(`http://127.0.0.1:${port + 1}/api/share`), lv = myIp ? await get(`http://${myIp}:${port + 1}/api/share`) : { error: 'ECONNREFUSED' };
  check(`${label} --local-only: 127.0.0.1 only, /api/share says so`, ls.lan === false && /local-only/.test(ls.text) && !!lv.error && /Only this computer/.test(l.out()), `${lv.error || 'answered on the network'}`);
  l.p.kill();
  return s;
}
if (!myIp) check('this machine has a network address to test with', false);
else {
  await server('360 viewer', ['viewer-template/serve.mjs'], 8460, SITE_DATA ? { ROBOT360_DATA: SITE_DATA } : {});
  if (SITE_DATA) {
    const s = serve(['robot360.mjs', 'view', '--site', '--no-build', '--port', '8470'], { ROBOT360_DATA: SITE_DATA }); await s.ready;
    const js = await get('http://127.0.0.1:8470/qr.js', false);
    check('site viewer serves qr.js for its "On a phone" box', typeof js === 'string' && js.includes('root.QR'));
    s.p.kill();
    await server('site viewer', ['robot360.mjs', 'view', '--site', '--no-build'], 8472, { ROBOT360_DATA: SITE_DATA });
  } else console.log('(skip) site viewer: --site-data <folder> (node test/compare-synthetic.mjs <folder> makes one)');
}
console.log(fails ? `${fails} of ${n} checks FAILED` : `all ${n} checks passed`);
process.exit(fails ? 1 : 0);
