// Checks for the Claude Code guardrails: the PreToolUse guard (guard.mjs) and the git pre-commit check
// (.githooks/pre-commit.mjs). No fixtures, no robot needed.  node .claude/hooks/test-guard.mjs   (npm run test:hooks)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { decide } from './guard.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
let fails = 0, n = 0;
const kind = d => !d ? 'ok' : /Robot motion/.test(d.hookSpecificOutput.permissionDecisionReason) ? 'motion'
  : /clock/.test(d.hookSpecificOutput.permissionDecisionReason) ? 'clock' : 'ask';
function t(what, input, want) {
  n++; const d = decide(input), got = kind(d);
  const ok = want === 'ask' ? got !== 'ok' : got === want;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(58)} ${got}${ok ? '' : `  (wanted ${want})`}${d && !ok ? '  ' + d.hookSpecificOutput.permissionDecisionReason : ''}`);
}
const bash = c => ({ tool_name: 'Bash', tool_input: { command: c } });
const write = (f, c) => ({ tool_name: 'Write', tool_input: { file_path: f, content: c } });
const edit = (f, s) => ({ tool_name: 'Edit', tool_input: { file_path: f, old_string: 'x', new_string: s } });
const NOS = 'sshpass -p "\'" ssh -o StrictHostKeyChecking=no user@10.21.31.106';

console.log('-- goes through without asking');
t('robot check (pose query)', bash('node Robot360/pipeline/robot-check.mjs'), 'ok');
t('wizard', bash('node Robot360/pipeline/wizard/server.mjs --no-open'), 'ok');
t('process a session', bash('node Robot360/pipeline/process-session.mjs "C:/My Drive/Sync_Workspace/Robot360_Data/sessions/x" --redo cloud'), 'ok');
t('read-only SSH: ls bags', bash(`${NOS} 'ls -la ~/robot360_bags; df -h ~'`), 'ok');
t('read-only SSH: maps, 2>/dev/null', bash(`${NOS} "readlink -f /opt/maps/active; ls /opt/maps 2>/dev/null"`), 'ok');
t('read-only SSH: ros2 topic echo', bash(`${NOS} "source /opt/robot/scripts/setup_ros2.sh; ros2 topic echo /ODOM --once"`), 'ok');
t('read-only SSH: systemctl status', bash(`${NOS} "systemctl status multicast-relay.service"`), 'ok');
t('minor SSH: mkdir in robot360_cams', bash(`${NOS} 'mkdir -p ~/robot360_cams/discarded'`), 'ok');
t('minor SSH: bag record into robot360_bags', bash(`${NOS} 'ros2 bag record -o ~/robot360_bags/x /ODOM > ~/robot360_bags/x.log 2>&1'`), 'ok');
t('copy a bag off the robot', bash('scp user@10.21.31.106:~/robot360_bags/run1.tar ./tmp/'), 'ok');
t('grep docs for 1003/1 and chrony', bash('grep -n "1003/1\\|chrony" CLAUDE.md docs/*.md'), 'ok');
t('node -e pose query 1007/2', bash('node -e "import(\'./lib/robotproto.mjs\').then(p=>p.encode(1007, 2, 1))"'), 'ok');
t('rm a scratch folder', bash('rm -rf /tmp/scratch work/tmp'), 'ok');
t('ffmpeg encode into viewer/', bash('ffmpeg -y -i export/a.mp4 -c:v libx264 viewer/media/pano.mp4'), 'ok');
t('read an .insv', bash('ffprobe -v error clip/VID_1_00_003.insv'), 'ok');
t('git commit normally', bash('git add -A && git commit -m "Viewer: fix measure"'), 'ok');
t('git config get hooksPath', bash('git config --get core.hooksPath'), 'ok');
t('write viewer code', write('Robot360/pipeline/viewer-template/app.js', 'const x = [1, 2];'), 'ok');
t('write a pose-query script', write('tools/poll.mjs', "import { encode, MSG } from '../lib/robotproto.mjs'; send(encode(...MSG.POSE, 1)); [1007, 2]"), 'ok');
t('write docs that mention 1003/1', write('docs/NOTES.md', 'nav task 1003/1 moves the robot; never chrony'), 'ok');
t('Drive read', { tool_name: 'mcp__Google_Drive__read_file_content', tool_input: {} }, 'ok');

console.log('-- asks first');
t('nav task over node -e', bash('node -e "s.send(encode(1003, 1, 7, {Value: 3}))"'), 'motion');
t('JSON Type 2 Command 21 over nc', bash(`echo '{"PatrolDevice":{"Type":2,"Command":21}}' | nc -u 10.21.31.103 30000`), 'motion');
t('ros2 topic pub /NAV_CMD', bash(`${NOS} "ros2 topic pub --once /NAV_CMD drdds/msg/NavCmd '{x: 0.2}'"`), 'motion');
t('cmd_vel publisher in a heredoc', bash("python3 - <<'EOF'\nnode.create_publisher(Twist, 'cmd_vel', 10)\nEOF"), 'motion');
t('script with a nav task', write('tools/patrol.mjs', "sock.send(encode(1003, 1, id, { PointInfo: 1 }))"), 'motion');
t('edit adds [2, 22] motion state', edit('Robot360/pipeline/lib/robotproto.mjs', "export const MSG = { STAND: [2, 22] };"), 'motion');
t('robot clock: date -s over SSH', bash(`${NOS} "sudo date -s '2026-12-08 12:00:00'"`), 'clock');
t('robot clock: chronyc', bash(`${NOS} 'chronyc makestep'`), 'clock');
t('robot clock: timedatectl set-ntp', bash(`${NOS} 'timedatectl set-ntp true'`), 'clock');
t('robot clock: 1101/15 in a script', write('tools/sync.py', 'msg = {"Type": 1101, "Command": 15}'), 'clock');
t('robot config: systemctl restart', bash(`${NOS} 'sudo systemctl restart multicast-relay.service'`), 'ask');
t('robot config: reboot', bash(`${NOS} reboot`), 'ask');
t('robot maps: rm in /opt/maps', bash(`${NOS} 'rm -rf /opt/maps/map-20261203'`), 'ask');
t('robot maps: ln -sf active', bash(`${NOS} 'ln -sfn /opt/maps/other /opt/maps/active'`), 'ask');
t('robot config: sed -i a config file', bash(`${NOS} "sed -i s/a/b/ /etc/robot/nav.yaml"`), 'ask');
t('robot: scp a file onto the NOS', bash('scp patch.yaml user@10.21.31.106:/opt/robot/config/'), 'ask');
t('robot: ros2 service call', bash(`${NOS} "ros2 service call /set_map std_srvs/srv/Trigger"`), 'ask');
t('robot: flashlight 1101/2', bash('node -e "send(encode(1101, 2, 1, {Front: 1}))"'), 'ask');
t('delete recordings on the robot', bash(`${NOS} 'rm -f ~/robot360_bags/2026-12-07_*'`), 'ask');
t('delete a session in Drive', bash('rm -rf "/c/Users/hafee/My Drive/Sync_Workspace/Robot360_Data/sessions/2026-12-03_run003"'), 'ask');
t('PowerShell Remove-Item Robot360_Data', { tool_name: 'PowerShell', tool_input: { command: 'Remove-Item -Recurse "G:\\My Drive\\Sync_Workspace\\Robot360_Data\\sessions\\old"' } }, 'ask');
t('delete an .insv', bash('rm VID_20261207_101010_00_004.insv'), 'ask');
t('rename an .insv', bash('mv a/VID_1_00_003.insv a/run.insv'), 'ask');
t('Write tool on an .lrv', write('x/LRV_1_01_003.lrv', ''), 'ask');
t('Write tool on an export video', write('sessions/s1/export/VID_1.mp4', ''), 'ask');
t('Drive trash', { tool_name: 'mcp__Google_Drive__trash_file', tool_input: { fileId: 'x' } }, 'ask');
t('git commit --no-verify', bash('git commit --no-verify -m wip'), 'ask');
t('git -c core.hooksPath= commit', bash('git -c core.hooksPath=/dev/null commit -m x'), 'ask');
t('edit .claude/settings.json', edit('/r/Veridian_Robotic/.claude/settings.json', '{}'), 'ask');
t('edit a hook script', write('C:\\x\\Veridian_Robotic\\.claude\\hooks\\guard.mjs', ''), 'ask');

// The pre-commit check, in a scratch repo
console.log('-- pre-commit check');
const tmp = mkdtempSync(join(os.tmpdir(), 'r360-precommit-'));
const git = (...a) => execFileSync('git', a, { cwd: tmp, stdio: 'pipe', encoding: 'utf8' });
git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
const pc = join(ROOT, '.githooks', 'pre-commit.mjs');
function commitCase(what, files, wantBlocked) {
  n++;
  git('reset', '-q');
  for (const [f, size] of Object.entries(files)) { mkdirSync(dirname(join(tmp, f)), { recursive: true }); writeFileSync(join(tmp, f), Buffer.alloc(size, 65)); git('add', '-f', f); }
  const r = spawnSync(process.execPath, [pc], { cwd: tmp, encoding: 'utf8' });
  const blocked = r.status !== 0, ok = blocked === wantBlocked;
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(58)} ${blocked ? 'blocked' : 'allowed'}${ok ? '' : '\n' + r.stdout + r.stderr}`);
  git('rm', '-q', '-r', '--cached', '.');
}
commitCase('code and a 444 KB figure', { 'a.mjs': 100, 'docs/fig.jpg': 444 * 1024 }, false);
commitCase('a 9 MB file', { 'big.json': 9 * 1024 * 1024 }, false);
commitCase('an 11 MB file', { 'big.json': 11 * 1024 * 1024 }, true);
commitCase('an .mp4 (small)', { 'clip.mp4': 2000 }, true);
commitCase('a .pcd', { 'map/full_cloud.pcd': 2000 }, true);
commitCase('a .db3 bag', { 'bag/x_0.db3': 2000 }, true);
commitCase('SDK folder', { 'Insta360_SDK/README.txt': 100 }, true);
commitCase('MediaSDK dll', { 'lib/libMediaSDK.dll': 100 }, true);
commitCase('MediaSDKTest.exe', { 'tools/MediaSDKTest.exe': 100 }, true);
rmSync(tmp, { recursive: true, force: true });

console.log(`\n${n - fails}/${n} PASS`);
process.exit(fails ? 1 : 0);
