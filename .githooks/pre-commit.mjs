// Git pre-commit check: no Insta360 SDK, no footage / point clouds / bags, nothing over 10 MB.
// Switched on by `git config core.hooksPath .githooks` (Claude's session start and "Update (git pull).cmd" do this).
// Tests: node .claude/hooks/test-guard.mjs
import { execFileSync } from 'node:child_process';

const MAX = 10 * 1024 * 1024;
const SDK = /(^|\/)(Insta360_?SDK|MediaSDK|CameraSDK)(\/|$)|MediaSDK|CameraSDK|libins|insta360.*\.(dll|so|lib|a|dylib|h|hpp)$/i;
const MEDIA = /\.(insv|lrv|mp4|mov|mkv|avi|webm|m4v|pcd|las|laz|ply|e57|bag|db3|mcap|dll|exe|so|dylib|lib|7z|rar)$/i;

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean);
const bad = [];
for (const f of files) {
  if (SDK.test(f)) { bad.push(`${f}: Insta360 SDK file (licensed, never commit)`); continue; }
  if (MEDIA.test(f)) { bad.push(`${f}: footage, point cloud, bag or binary (keep it in Robot360_Data on Drive)`); continue; }
  let size = 0;
  try { size = +git('cat-file', '-s', `:${f}`).trim(); } catch { }
  if (size > MAX) bad.push(`${f}: ${(size / 1048576).toFixed(1)} MB, over the 10 MB limit`);
}
if (bad.length) {
  console.error('Commit stopped by .githooks/pre-commit (Robot360 rules):\n  ' + bad.join('\n  ') +
    '\nUnstage these (git restore --staged <file>). Large data goes in Google Drive Robot360_Data, the SDK stays out of git.');
  process.exit(1);
}
