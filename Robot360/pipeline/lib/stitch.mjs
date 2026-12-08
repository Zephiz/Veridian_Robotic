// Stitch an X5 original (.insv from the card, or the VID_..._00_NNN.mp4 of a Wi-Fi start) into an equirectangular
// 360 .mp4 with the Insta360 MediaSDK's ready-made command-line stitcher, bin\MediaSDKTest.exe (8 Dec: same sync,
// start frame and camera fit as Studio's export, docs/SDK_STITCHING.md). The SDK is licensed: it is never in git and
// never copied into the data folder. It is found through INSTA360_MEDIASDK (its folder, or the .exe itself), else in
// Insta360_SDK on the Desktop (or OneDrive Desktop) of this PC.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';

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

// The stitcher's path, or null when this PC doesn't have the SDK unzipped.
export function findStitcher(env = process.env) {
  if (process.platform !== 'win32') return null;
  const set = env.INSTA360_MEDIASDK;
  if (set) {
    if (existsSync(set) && statSync(set).isFile()) return set;
    const f = findExe(set, 3); if (f) return f;
    throw new Error(`INSTA360_MEDIASDK is set to ${set}, but there is no ${EXE} in it.`);
  }
  for (const d of [join(os.homedir(), 'Desktop', 'Insta360_SDK'), join(os.homedir(), 'OneDrive', 'Desktop', 'Insta360_SDK')]) {
    const f = findExe(d, 4); if (f) return f;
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
