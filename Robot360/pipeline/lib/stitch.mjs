// Stitch an X5 original (.insv from the card, or the VID_..._00_NNN.mp4 of a Wi-Fi start) into an equirectangular
// 360 .mp4 with the Insta360 MediaSDK's ready-made command-line stitcher, bin\MediaSDKTest.exe (8 Dec: same sync,
// start frame and camera fit as Studio's export, docs/design/SDK_STITCHING.md). The SDK is licensed: it is never in git and
// never copied into Robot360_Data. Where it is found, first hit wins:
//   1. INSTA360_MEDIASDK (its folder, or the .exe itself)
//   2. the unzipped SDK in the shared Drive folder Sync_Workspace\Tools\Insta360_SDK (Hafiz, 8 Dec: every laptop gets
//      it through Drive), run straight from there; any subfolder holding bin\MediaSDKTest.exe counts. Looked for under
//      <home>\My Drive and under each drive letter's My Drive and Shared drives\*.
//   3. Insta360_SDK on the Desktop (or OneDrive Desktop) of this PC
//   4. last resort: the MediaSDK-...-win64 zip in that Drive folder (or the whole package .zip), unzipped once on this
//      PC into %LOCALAPPDATA%\Robot360\Insta360_SDK\ and used from there afterwards
import { existsSync, readdirSync, statSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import os from 'node:os';
import { DATA_ROOT, DATA_SETTING } from './paths.mjs';

const SDK_REL = join('Sync_Workspace', 'Tools', 'Insta360_SDK');
export const DRIVE_SDK = join(os.homedir(), 'My Drive', SDK_REL);
// Every place the shared Drive folder can show up on a PC (Drive for desktop: mirrored My Drive in the home folder, or
// a drive letter with My Drive and Shared drives).
// The laptop's own data folder comes first (Hafiz, 8 Dec): wherever this laptop finds Robot360_Data, the SDK is in the
// Tools folder of the same Sync_Workspace (e.g. G:\.shortcut-targets-by-id\<id>\Sync_Workspace on a laptop that has the
// shared folder as a shortcut). Then shared-folder shortcuts on every drive letter.
export function driveSdkRoots() {
  // Sync_Workspace\Legacy\Robot360_Data (13 Dec): the Tools folder is two levels up.
  const ws = [DATA_ROOT, DATA_SETTING].filter(Boolean).flatMap(d => /[\\/]Legacy[\\/]Robot360_Data[\\/]?$/i.test(d) ? [dirname(dirname(d))] : /[\\/]Robot360_Data[\\/]?$/i.test(d) ? [dirname(d)] : [d, dirname(d)]);
  const roots = [...ws.map(w => join(w, 'Tools', 'Insta360_SDK')), DRIVE_SDK];
  for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    const base = `${l}:\\`; if (!existsSync(base)) continue;
    roots.push(join(base, 'My Drive', SDK_REL));
    try { for (const d of readdirSync(join(base, 'Shared drives'))) roots.push(join(base, 'Shared drives', d, SDK_REL)); } catch { }
    try { for (const d of readdirSync(join(base, '.shortcut-targets-by-id'))) roots.push(join(base, '.shortcut-targets-by-id', d, SDK_REL), join(base, '.shortcut-targets-by-id', d, 'Tools', 'Insta360_SDK')); } catch { }
  }
  return roots.filter((r, i, a) => a.indexOf(r) === i && existsSync(r));
}
export const LOCAL_SDK = join(process.env.LOCALAPPDATA || join(os.homedir(), 'AppData', 'Local'), 'Robot360', 'Insta360_SDK');
const TAR = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');   // Windows 10+ tar reads zip files

// FlowState stays on (the SDK default, as in Studio). 4K at 30 Mbps is the default (Hafiz, 8 Dec: 4K is enough for
// now; 0.56 GB and 2.7 min for the 160 s office route on the laptop). 8K keeps the source bitrate (about 95 Mbps) and
// needs H.265, because hardware H.264 stops at 4096 px.
export const STITCH_SIZES = {
  '4k': { width: 3840, height: 1920, args: ['-output_size', '3840x1920', '-bitrate', '30000000'] },
  '8k': { width: 7680, height: 3840, args: ['-output_size', '7680x3840', '-enable_h265_encoder'] },
};
export const DEFAULT_STITCH = '4k';
export const STITCH_VERSION = 1;
export const EXE = 'MediaSDKTest.exe';
// An export this pipeline stitched: <session>_360_sdk_4k.mp4. Anything else in export\ came from Studio.
export const sdkExportName = (id, size) => `${id}_360_sdk_${size}.mp4`;
export const sdkExportSize = f => (/_360_sdk_(\w+)\.mp4$/i.exec(basename(f || '')) || [])[1]?.toLowerCase() || null;

function findExe(dir, depth) {
  if (!existsSync(dir)) return null;
  let entries; try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  const hit = entries.find(e => e.isFile() && e.name.toLowerCase() === EXE.toLowerCase());
  if (hit) return join(dir, hit.name);
  if (depth <= 0) return null;
  for (const e of entries) if (e.isDirectory() && !e.name.startsWith('.') && e.name !== '__MACOSX') { const f = findExe(join(dir, e.name), depth - 1); if (f) return f; }
  return null;
}

const isMediaZip = n => /^MediaSDK-.*win64.*\.zip$/i.test(n);
const isPackZip = n => /^Windows_.*MediaSDK.*\.zip$/i.test(n);
const untar = (zip, dir, ...members) => {
  const r = spawnSync(TAR, ['-xf', zip, '-C', dir, ...members], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`Could not unzip ${zip}: ${(r.stderr || r.error?.message || '').trim()}`);
};

// The MediaSDK zip in the shared Drive folder, unzipped into LOCAL_SDK\<zip name>\ (once per zip; a half-done unzip is
// never used, because it is made in a .part folder and renamed when complete). Returns the stitcher or null.
function fromDriveZip(root, { extract, log }) {
  if (!existsSync(root)) return null;
  const list = d => { try { return readdirSync(d, { withFileTypes: true }); } catch { return []; } };
  let media = null, pack = null;
  for (const e of list(root)) {
    if (e.isFile() && isMediaZip(e.name)) media = join(root, e.name);
    else if (e.isFile() && isPackZip(e.name)) pack = join(root, e.name);
    else if (e.isDirectory()) for (const f of list(join(root, e.name))) if (f.isFile() && isMediaZip(f.name)) media = join(root, e.name, f.name);
  }
  const src = media || pack; if (!src) return null;
  const dest = join(LOCAL_SDK, basename(src, '.zip'));
  const ready = findExe(dest, 4); if (ready) return ready;
  if (!extract) return null;
  if (log) log(`  unzipping the Insta360 MediaSDK from ${src} into ${dest} (once on this PC, 1-2 min)`);
  const part = dest + '.part'; rmSync(part, { recursive: true, force: true }); mkdirSync(part, { recursive: true });
  try {
    if (media) untar(media, part);
    else {
      // only the whole package zip: take the MediaSDK zip out of it first, then unzip that
      const listing = spawnSync(TAR, ['-tf', pack], { encoding: 'utf8', windowsHide: true, maxBuffer: 1e7 });
      const inner = (listing.stdout || '').split(/\r?\n/).find(n => !n.startsWith('__MACOSX') && isMediaZip(basename(n)));
      if (!inner) throw new Error(`${pack} has no MediaSDK-...-win64 zip inside.`);
      untar(pack, part, inner); untar(join(part, inner), part); rmSync(join(part, inner), { force: true });
    }
    if (!findExe(part, 4)) throw new Error(`${src} unzipped, but it holds no ${EXE}.`);
    rmSync(dest, { recursive: true, force: true }); renameSync(part, dest);
  } catch (e) { rmSync(part, { recursive: true, force: true }); throw e; }
  return findExe(dest, 4);
}

// Every place findStitcher looks, and what is there: for the "SDK not found" result in the wizard's Stitch step.
export function sdkSearched() {
  const out = [], ls = d => { try { return readdirSync(d); } catch { return []; } };
  if (process.env.INSTA360_MEDIASDK) out.push(`${process.env.INSTA360_MEDIASDK} (INSTA360_MEDIASDK): no ${EXE} there`);
  const drive = driveSdkRoots();
  if (!drive.length) out.push(`Tools\\Insta360_SDK next to this computer's data folder (${DATA_ROOT}), and ${DRIVE_SDK}: no such folder (also looked under every drive letter's My Drive, shared-folder shortcuts and Shared drives)`);
  for (const r of drive) { const n = ls(r); out.push(`${r}: ${n.length ? `holds ${n.slice(0, 5).join(', ')}${n.length > 5 ? ', …' : ''}, but no ${EXE} and no MediaSDK-…-win64.zip` : 'empty (Google Drive may still be downloading it)'}`); }
  for (const d of [join(os.homedir(), 'Desktop', 'Insta360_SDK'), join(os.homedir(), 'OneDrive', 'Desktop', 'Insta360_SDK')]) out.push(`${d}: ${existsSync(d) ? `no ${EXE} in it` : 'no such folder'}`);
  out.push(`${LOCAL_SDK}: ${existsSync(LOCAL_SDK) ? `no ${EXE} in it` : 'nothing unzipped here yet'}`);
  return out;
}

// The stitcher's path, or null when this PC can't get the SDK. extract: unzip the shared Drive copy if needed.
export function findStitcher({ env = process.env, extract = true, log = null, driveRoots = null } = {}) {
  if (process.platform !== 'win32') return null;
  const set = env.INSTA360_MEDIASDK;
  if (set) {
    if (existsSync(set) && statSync(set).isFile()) return set;
    const f = findExe(set, 3); if (f) return f;
    throw new Error(`INSTA360_MEDIASDK is set to ${set}, but there is no ${EXE} in it.`);
  }
  const roots = driveRoots || driveSdkRoots();
  for (const r of roots) { const f = findExe(r, 5); if (f) return f; }
  for (const d of [join(os.homedir(), 'Desktop', 'Insta360_SDK'), join(os.homedir(), 'OneDrive', 'Desktop', 'Insta360_SDK')]) {
    const f = findExe(d, 4); if (f) return f;
  }
  for (const r of roots) {
    const f = fromDriveZip(r, { extract, log });
    if (f) { if (log) log(`  (the MediaSDK in ${r} is still a .zip; once it is unzipped there, every PC runs it straight from Drive)`); return f; }
  }
  return null;
}

export const stitchArgs = (input, output, size) => {
  const s = STITCH_SIZES[size]; if (!s) throw new Error(`Unknown stitch size "${size}" (use ${Object.keys(STITCH_SIZES).join(' or ')}).`);
  return ['-inputs', input, '-output', output, '-stitch_type', 'optflow', ...s.args, '--log_level', 'error'];
};

// Runs the stitcher. MediaSDKTest.exe exits with 0 even when stitching fails, so success needs its "process = 100%"
// line, no "error:" line and an output file; the caller decode-checks the video as well.
// onProgress(fraction) is called as the stitcher reports percentages. Resolves with { seconds, lines }.
export function stitch(exe, input, output, size, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const p = spawn(exe, stitchArgs(input, output, size), { cwd: dirname(exe), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const lines = [], errors = []; let buf = '', done = false;
    const take = d => {
      buf += d; const parts = buf.split(/\r\n|\r|\n/); buf = parts.pop();
      for (const raw of parts) {
        const line = raw.trim(); if (!line) continue;
        const m = /^process = (\d+)%/.exec(line);
        if (m) { if (+m[1] >= 100) done = true; if (onProgress) onProgress(+m[1] / 100); continue; }
        if (/^error:/i.test(line)) errors.push(line);
        if (lines.length < 400) lines.push(line);
      }
    };
    p.stdout.on('data', take); p.stderr.on('data', take);
    p.on('error', e => reject(new Error(`Could not start ${exe}: ${e.message}`)));
    p.on('close', code => {
      take('\n');
      const seconds = (Date.now() - t0) / 1000;
      const why = errors.length ? errors.join('; ') : code !== 0 ? `exit code ${code}` : !done ? 'it stopped before 100%'
        : !existsSync(output) || statSync(output).size === 0 ? 'it wrote no file' : null;
      if (why) { const e = new Error(`The Insta360 stitcher failed on ${basename(input)}: ${why}`); e.log = lines.slice(-20); return reject(e); }
      resolve({ seconds, lines });
    });
  });
}
