// lan.mjs - the viewers are open to the local network by default (Hafiz 8 Dec: others on the same Wi-Fi should see
// them with nothing to switch on). Used by viewer-template/serve.mjs (copied with it into each session's viewer),
// site-viewer/serve.mjs and the Capture Wizard.
// - listenHost(): '0.0.0.0' (this network) unless --local-only or ROBOT360_LOCAL_ONLY=1 ('127.0.0.1', this PC only)
// - lanAddresses() / lanUrls(port): this computer's addresses others can use, Wi-Fi and Ethernet first
// - printLan(): the link, and a QR code a phone can scan off the console window
// - firewall(): on Windows, whether Windows Firewall lets other devices reach node.exe on the current network
//   (read only: it never changes a firewall rule; Robot360/README.txt says how to fix it by hand)
// - shareInfo(): what /api/share answers (the Share menu, the site viewer, the wizard)
import os from 'node:os';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
export const localOnly = (argv = process.argv, env = process.env) => argv.includes('--local-only') || env.ROBOT360_LOCAL_ONLY === '1';
export const listenHost = (argv, env) => (localOnly(argv, env) ? '127.0.0.1' : '0.0.0.0');

// Virtual adapters (Hyper-V / WSL, VirtualBox, VMware, Docker, VPNs, Bluetooth) come last: a phone can't reach those.
const VIRTUAL = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier|hamachi|vpn|tap|tun|utun|bridge|br-|veth/i;
const WIRED_WIFI = /wi-?fi|wlan|wireless|ethernet|^eth|^en|^wl/i;
export function lanAddresses(ifaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(ifaces || {}))
    for (const a of list || []) if (a && (a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, address: a.address });
  const rank = a => (VIRTUAL.test(a.name) ? 2 : WIRED_WIFI.test(a.name) ? 0 : 1) * 10 + (/^(192\.168|10)\./.test(a.address) ? 0 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}
export const lanUrls = (port, ifaces) => lanAddresses(ifaces).map(a => `http://${a.address}:${port}/`);

let QR = null;
export function qr() {   // the browser's qr.js, loaded once into Node
  if (!QR) { const sb = { TextEncoder }; vm.runInNewContext(readFileSync(join(HERE, 'qr.js'), 'utf8'), sb); QR = sb.QR; }
  return QR;
}

// Console lines for a server that just started listening (what the operator and the people around them read).
export function printLan({ port, host, what = 'the viewer', log = console.log }) {
  if (host === '127.0.0.1') { log(`Only this computer can open ${what} (started with --local-only).`); return; }
  const urls = lanUrls(port);
  if (!urls.length) { log(`No network found: phones and other computers can't open ${what} until this computer is on a Wi-Fi or a cable.`); return; }
  log('');
  log(`Others on the same Wi-Fi or network open:   ${urls[0]}${urls.length > 1 ? `      (also ${urls.slice(1).join('  ')})` : ''}`);
  log('or scan this with a phone camera:');
  try { log(qr().text(urls[0], { indent: '   ' })); } catch { }
  if (process.platform === 'win32') log('If Windows asks whether Node.js may use the network: tick "Private networks" and click "Allow access" (once per computer).');
  log('');
}

// ---------------------------------------------------------------- Windows Firewall (read only)
// Inbound rules for this node.exe, the "Robot360 viewer" port rule (Robot360/README.txt), the active network
// categories and whether the firewall is on for them; one PowerShell call, its answer kept for 20 s.
const PS = `$ErrorActionPreference='SilentlyContinue'
$exe=[IO.Path]::GetFullPath($env:R360_EXE)
$prof=@(Get-NetConnectionProfile | ForEach-Object { [string]$_.NetworkCategory })
$fw=@(Get-NetFirewallProfile -PolicyStore ActiveStore | ForEach-Object { @{ n=[string]$_.Name; on=[string]$_.Enabled } })
$af=@{}; Get-NetFirewallApplicationFilter -PolicyStore ActiveStore | ForEach-Object { $af[$_.InstanceID]=$_.Program }
$rules=@(Get-NetFirewallRule -Direction Inbound -Enabled True -PolicyStore ActiveStore | ForEach-Object {
  $p=$af[$_.InstanceID]; $own=$_.DisplayName -like 'Robot360*'
  if ($own -or ($p -and $p -ne 'Any' -and [Environment]::ExpandEnvironmentVariables($p) -ieq $exe)) { @{ a=[string]$_.Action; p=[string]$_.Profile; own=$own } } })
@{ prof=$prof; fw=$fw; rules=$rules } | ConvertTo-Json -Compress -Depth 4`;
let fwCache = null;
export function firewall() {
  if (process.platform !== 'win32') return Promise.resolve({ state: 'n/a' });
  if (fwCache && Date.now() - fwCache.at < 20000) return fwCache.p;
  const p = new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], { windowsHide: true, timeout: 25000, env: { ...process.env, R360_EXE: process.execPath } },
    (err, out) => { try { res(judgeFirewall(JSON.parse(String(out).trim()))); } catch { res({ state: 'unknown' }); } }));
  fwCache = { at: Date.now(), p }; return p;
}
// The decision, apart so it can be tested anywhere: block rules win in Windows Firewall, then any allow rule.
export function judgeFirewall(j) {
  const arr = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const cat = { DomainAuthenticated: 'Domain', Private: 'Private', Public: 'Public', 0: 'Public', 1: 'Private', 2: 'Domain' };
  const nets = [...new Set(arr(j.prof).map(c => cat[c] || 'Public'))];
  if (!nets.length) return { state: 'unknown' };
  const on = n => { const f = arr(j.fw).find(f => f.n === n); return !f || !/^(false|0)$/i.test(f.on); };
  const covers = (r, n) => /any/i.test(r.p) || String(r.p).split(/,\s*/).includes(n);
  const rules = arr(j.rules), allowSomewhere = rules.some(r => /allow/i.test(r.a));
  const per = nets.map(n => {
    if (!on(n)) return 'ok';
    const rs = rules.filter(r => covers(r, n));
    if (rs.some(r => /block/i.test(r.a))) return 'blocked';
    if (rs.some(r => /allow/i.test(r.a))) return 'ok';
    return allowSomewhere ? 'public' : 'ask';
  });
  const state = per.includes('ok') ? 'ok' : per.includes('blocked') ? 'blocked' : per.includes('public') ? 'public' : 'ask';
  const text = {
    ok: '',
    blocked: 'Windows Firewall blocks Node.js on this network, so other devices can\'t open this. Fix it once (Robot360\\README.txt, "Others can\'t open the viewer"): Start > "Allow an app through Windows Firewall" > Change settings > tick Private on every "Node.js JavaScript Runtime" line.',
    public: 'This network is set to Public in Windows, and Windows Firewall only lets Node.js through on Private networks. Fix: Settings > Network & internet > Wi-Fi or Ethernet > this network > Network profile type: Private (only on a network you trust).',
    // 9 Dec, gaming PC on office Ethernet set to Public: ticking only "Private networks" would still leave it blocked
    ask: nets.every(n => n === 'Public')
      ? 'Windows has not allowed Node.js on this network yet, and this network is set to Public. If it is a network you trust (office, robot Wi-Fi): Settings > Network & internet > Wi-Fi or Ethernet > this network > Network profile type: Private, then when a Windows Security box asks, tick "Private networks" and click "Allow access".'
      : 'Windows has not allowed Node.js on this network yet: if a Windows Security box asks, tick "Private networks" and click "Allow access".',
  }[state];
  return { state, nets, text };
}

// /api/share: the links others use (in the order to show them), and the firewall's answer
export async function shareInfo({ port, host, path = '/' }) {
  if (host === '127.0.0.1') return { lan: false, urls: [], text: 'Only this computer can open it: the viewer was started with --local-only.' };
  const urls = lanUrls(port).map(u => u.replace(/\/$/, path));
  const fw = await firewall();
  return { lan: true, urls, firewall: fw.state, text: urls.length ? fw.text || '' : 'This computer is not on a network yet (Wi-Fi or cable).' };
}
