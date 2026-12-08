// PreToolUse guard for Robot360 (wired up in .claude/settings.json). Claude Code pipes the tool call in as JSON on
// stdin; this prints an "ask" decision when the call needs Hafiz's go-ahead, and nothing otherwise (the call goes on).
// It never denies: Hafiz decides in the permission prompt. What it asks about (project instructions):
//   - robot motion (nav tasks, axis/gait/motion-state commands, velocity topics): say how far and how long first
//   - robot clock (NTP, chrony, date -s, timedatectl, hwclock, 1101/15 and 1101/16 time sync)
//   - other robot changes: protocol commands that aren't queries, ros2 service/param/launch, and SSH commands that
//     write outside the project's own folders on the NOS (~/robot360_bags, ~/robot360_cams); writes inside those
//     folders are minor and go through, but deleting recordings there still asks
//   - deleting recordings or Drive data (Robot360_Data, Sync_Workspace, sessions, exports, .insv/.lrv)
//   - changing original footage (.insv, .lrv, a session's export\ video)
//   - turning the guardrails off (git commit --no-verify, editing .claude/settings.json, .claude/hooks, .githooks)
//   - writing a script that contains motion, clock or robot-config commands
// Only Claude's own tool calls pass through here; the Capture Wizard's own robot calls (ros2 bag record, the camera
// recorders) don't, so the wizard works as before. Tests: node .claude/hooks/test-guard.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROBOT_NET = /\b10\.21\.31\.\d{1,3}\b/;
const REMOTE = /\b(ssh|sshpass|plink|scp|sftp|rsync|pscp)\b/;

// Protocol messages (development guide V1.3.1, chapter 1). Queries are fine; everything else changes the robot.
const QUERY = new Set(['100/100', '1002/1', '1002/3', '1002/4', '1002/5', '1002/6', '1007/1', '1007/2', '2002/1', '1101/7']);
const MOTION = new Set(['2/21', '2/22', '2/23', '2/24', '1003/1', '1004/1']);
const CLOCK = new Set(['1101/15', '1101/16']);
const NAMES = { '2/21': 'axis motion', '2/22': 'motion state', '2/23': 'gait switch', '2/24': 'autonomous charging',
  '1003/1': 'navigation task', '1004/1': 'cancel navigation', '1101/15': 'external time sync', '1101/16': 'GPS time sync',
  '1101/2': 'flashlight', '1101/14': 'lighting effects', '1101/5': 'usage mode', '1101/6': 'sleep settings', '2101/1': 'location reset' };

const MOTION_ASK = 'Robot motion needs Hafiz\'s go-ahead in this conversation. Say first how far and for how long the robot will move (minor moves are fine to approve).';
const CLOCK_ASK = 'This would change the robot\'s clock (project rule: never). Only approve if Hafiz asked for exactly this.';

// Message types named in code or a command: {"Type": 2, "Command": 21}, encode(1003, 1, ...), [1003, 1], 1003/1
export function protocolMessages(text) {
  const found = new Set();
  const add = (t, c) => found.add(`${+t}/${+c}`);
  for (const m of text.matchAll(/["']?Type["']?\s*:\s*(\d{1,4})\s*,\s*["']?Command["']?\s*:\s*(\d{1,4})/g)) add(m[1], m[2]);
  for (const m of text.matchAll(/\bencode\(\s*(\d{1,4})\s*,\s*(\d{1,4})/g)) add(m[1], m[2]);
  if (/robotproto|PatrolDevice|\bencode\(|MSG\b/.test(text))
    for (const m of text.matchAll(/\[\s*(\d{1,4})\s*,\s*(\d{1,4})\s*\]/g)) add(m[1], m[2]);
  for (const m of text.matchAll(/\b(1003|1004|1101|2101)\s*\/\s*(\d{1,2})\b/g)) add(m[1], m[2]);
  return [...found];
}

// Robot-side concerns in a piece of code or a command line. Returns [{kind, why}].
export function robotFindings(text) {
  const out = [];
  for (const k of protocolMessages(text)) {
    if (QUERY.has(k)) continue;
    const name = NAMES[k] ? ` (${NAMES[k]})` : '';
    if (MOTION.has(k)) out.push({ kind: 'motion', why: `robot protocol ${k}${name}` });
    else if (CLOCK.has(k)) out.push({ kind: 'clock', why: `robot protocol ${k}${name}` });
    else out.push({ kind: 'config', why: `robot protocol ${k}${name}: not a query, changes the robot` });
  }
  if (/\/?\b(NAV_CMD|cmd_vel|MOTION_STATE|GAIT)\b/.test(text) && /\b(pub|publish|create_publisher|Publisher)\b/.test(text))
    out.push({ kind: 'motion', why: 'publishes to a robot motion/velocity topic' });
  if (/\bros2\s+action\s+send_goal\b/.test(text)) out.push({ kind: 'motion', why: 'ros2 action send_goal' });
  else if (/\bros2\s+topic\s+pub\b/.test(text) && !out.some(f => f.kind === 'motion')) out.push({ kind: 'config', why: 'ros2 topic pub' });
  if (/\bros2\s+(service\s+call|param\s+(set|load|delete)|lifecycle\s+set|launch|run)\b/.test(text)) out.push({ kind: 'config', why: 'ros2 service/param/launch/run on the robot' });
  const clock = /\b(date\s+(-s|--set)\b|timedatectl\s+(set-|set_)|set-ntp|ntpdate|ntpd\b|chronyc?\b|chrony\.conf|hwclock\s+(-w|-s|--systohc|--hctosys|--set)|systemd-timesyncd|timesyncd\.conf|sntp\b|w32tm\b)/;
  if (clock.test(text)) out.push({ kind: 'clock', why: `clock command: ${text.match(clock)[0]}` });
  return out;
}

// Paths on the NOS that belong to Robot360 itself (the wizard's recordings) or are harmless.
const OWN_PATH = /^(~|\$HOME|\/home\/user)\/robot360_(bags|cams)\b|^\/tmp\/|^\/dev\/null$|^\/opt\/robot\/scripts\/setup_ros2\.sh$|^~?\/?\.ssh\//;
const WRITE_VERB = /(^|[\s;&|('"`])(rm|rmdir|mv|cp|dd|tee|truncate|touch|mkdir|chmod|chown|ln|install|kill|sed\s+-i|perl\s+-pi)\b|[^0-9&>]>{1,2}\s*[^&\s>]/;
const HEAVY_VERB = /(^|[\s;&|('"`])(sudo\s+)?(systemctl\s+(start|stop|restart|reload|enable|disable|mask|unmask|daemon-reload|set-)|service\s+\S+\s+(start|stop|restart)|reboot|shutdown|poweroff|halt|init\s+[06]|pkill|killall|apt(-get)?\s+(install|remove|purge|upgrade|dist-upgrade)|dpkg\s+-[irP]|pip3?\s+(install|uninstall)|nmcli\s+\S+\s+(modify|delete|add|down|up|connect)|ip\s+(link|addr|route)\s+(set|add|del)|ifconfig\s+\S+\s+(up|down)|crontab\s+-[er]|passwd|usermod|useradd|mkfs|mount|umount|fdisk|parted|ota)\b/;

export function remoteFindings(cmd) {
  if (!REMOTE.test(cmd) || !ROBOT_NET.test(cmd)) return [];
  const out = [];
  const h = cmd.match(HEAVY_VERB);
  if (h) out.push({ kind: 'config', why: `changes the robot: ${h[0].trim()}` });
  // scp/rsync/sftp up to the robot (destination is the robot)
  const up = cmd.match(/\b(scp|rsync|pscp)\b[^;&|]*\s(\S+)\s*$/);
  if (up && ROBOT_NET.test(up[2]) && !OWN_PATH.test(up[2].replace(/^.*?:/, '')))
    out.push({ kind: 'config', why: `copies files onto the robot (${up[2]})` });
  if (WRITE_VERB.test(cmd.replace(/\s[12]?>\s*\/dev\/null/g, ' ').replace(/2>&1/g, ''))) {
    const paths = [...cmd.matchAll(/(?:^|[\s'"=;(])((?:~|\$HOME|\/)[^\s'";|&)]*)/g)].map(m => m[1])
      .filter(p => !/^\/(usr\/)?bin\//.test(p) && !/^\/([A-Z][A-Z0-9_]*\/?)+$|^\/tf(_static)?$/.test(p));   // ros2 topics (/ODOM, /LIDAR/POINTS, /tf)
    const foreign = paths.filter(p => !OWN_PATH.test(p));
    if (foreign.length) out.push({ kind: 'config', why: `writes on the robot outside ~/robot360_bags and ~/robot360_cams (${foreign.slice(0, 3).join(', ')})` });
  }
  return out;
}

const DATA_PATH = /Robot360_Data|Sync_Workspace|My Drive|GoogleDrive|Google Drive|\.insv\b|\.lrv\b|[\\/]sessions[\\/]|[\\/]export[\\/]|robot360_bags|robot360_cams|[\\/]fixtures\b|\.db3\b|\.mcap\b/i;
const DELETE = /(^|[\s;&|('"`])(rm|rmdir|del|erase|rd|unlink|shred|Remove-Item|ri|trash|trash-put|gio\s+trash)\b|rmtree|rmSync|unlinkSync|rmdirSync|fs\.rm\b|os\.remove|os\.unlink|\.unlink\(|--delete\b|--remove-source-files|git\s+clean\b/i;
const FOOTAGE = /\.(insv|lrv)\b/i;
const FOOTAGE_WRITE = /(^|[\s;&|('"`])(mv|move|ren|rename|truncate|touch|shred|Rename-Item|Move-Item|Set-Content|Out-File|Clear-Content|sed\s+-i)\b[^|;&]*\.(insv|lrv)\b|>{1,2}\s*["']?[^\s|;&]*\.(insv|lrv)\b|\bof=\S*\.(insv|lrv)\b|\bffmpeg\b.*\s-y\b.*\.(insv|lrv)["']?\s*$|\bexiftool\b.*\.(insv|lrv)\b/i;

export function localFindings(cmd) {
  const out = [];
  if (DELETE.test(cmd) && DATA_PATH.test(cmd)) out.push({ kind: 'delete', why: `deletes recordings or Drive data (${cmd.match(DATA_PATH)[0]})` });
  if (FOOTAGE.test(cmd) && FOOTAGE_WRITE.test(cmd)) out.push({ kind: 'footage', why: 'changes original footage (.insv/.lrv)' });
  if (/\bgit\b.*\bcommit\b.*(\s--no-verify\b|\s-n\b|\s-[a-zA-Z]*n[a-zA-Z]*\b)/.test(cmd) || /\bgit\s+-c\s+core\.hooksPath=/.test(cmd) || /\bgit\s+config\b.*\bcore\.hooksPath\b(?!\s+\.githooks)/.test(cmd) && !/--get\b/.test(cmd))
    out.push({ kind: 'guard', why: 'skips or changes the pre-commit check (SDK / large media)' });
  return out;
}

// A command line can only reach the robot through SSH, inline code (node -e, python -c, a heredoc), ros2 or a raw
// socket tool; anything else that merely mentions 1003/1 or chrony (grep, cat, git log) is left alone.
const SENDS = /\b(node|python3?|py)\s+(-e|-c|-p|--eval|--print)\b|<<-?\s*['"]?\w+|\bros2\b|\b(nc|ncat|socat|netcat)\b/;

export function bashFindings(cmd) {
  const reaches = (REMOTE.test(cmd) && ROBOT_NET.test(cmd)) || SENDS.test(cmd);
  return [...(reaches ? robotFindings(cmd) : []), ...remoteFindings(cmd), ...localFindings(cmd)];
}

const CODE_FILE = /\.(mjs|cjs|js|ts|py|sh|bash|ps1|psm1|cmd|bat)$/i;
const GUARD_FILE = /(^|[\\/])\.claude[\\/](settings\.json|hooks[\\/])|(^|[\\/])\.githooks[\\/]/;
const EXPORT_VIDEO = /[\\/]export[\\/][^\\/]+\.(mp4|mov|insv)$/i;

export function fileFindings(path, text) {
  const out = [];
  const p = String(path || '');
  if (GUARD_FILE.test(p)) return [{ kind: 'guard', why: `edits the project's guardrails (${p.replace(/^.*?(\.claude|\.githooks)/, '$1')})` }];
  if (FOOTAGE.test(p) || EXPORT_VIDEO.test(p)) out.push({ kind: 'footage', why: `writes to original footage (${p})` });
  if (CODE_FILE.test(p)) for (const f of robotFindings(text || '')) out.push({ ...f, why: `script contains ${f.why}` });
  return out;
}

export function decide(input) {
  const tool = input.tool_name || '', ti = input.tool_input || {};
  let found = [];
  if (tool === 'Bash' || tool === 'PowerShell') found = bashFindings(String(ti.command || ''));
  else if (tool === 'Write') found = fileFindings(ti.file_path, ti.content);
  else if (tool === 'Edit') found = fileFindings(ti.file_path, ti.new_string);
  else if (tool === 'MultiEdit') found = fileFindings(ti.file_path, (ti.edits || []).map(e => e.new_string).join('\n'));
  else if (tool === 'NotebookEdit') found = fileFindings(ti.notebook_path, ti.new_source);
  else if (/drive/i.test(tool) && /(trash|delete)/i.test(tool)) found = [{ kind: 'delete', why: `deletes Drive data (${tool})` }];
  if (!found.length) return null;
  const seen = new Set(), whys = found.filter(f => !seen.has(f.why) && seen.add(f.why)).map(f => f.why);
  const kinds = new Set(found.map(f => f.kind));
  const lead = kinds.has('clock') ? CLOCK_ASK : kinds.has('motion') ? MOTION_ASK
    : kinds.has('delete') ? 'Deleting recordings or Drive data needs Hafiz\'s go-ahead.'
    : kinds.has('footage') ? 'Original footage must not change (project rule).'
    : kinds.has('guard') ? 'This turns off or changes a project guardrail.'
    : 'Changing the robot\'s config, maps or software needs Hafiz\'s go-ahead.';
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask',
    permissionDecisionReason: `Robot360 guard: ${lead} Found: ${whys.join('; ')}.` } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let input = {};
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
  const d = decide(input);
  if (d) process.stdout.write(JSON.stringify(d));
  process.exit(0);
}
