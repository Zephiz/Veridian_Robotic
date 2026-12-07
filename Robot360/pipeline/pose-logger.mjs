// Robot360 pose logger - "robot360 log". Read-only: asks the robot where it is (message 1007/2) about 10 times a
// second and writes one JSON line per answer, stamped with this laptop's clock. Use it for route runs on an existing
// map: those leave no poses.txt on the robot, so this log is the only record of where the robot went.
//
//   robot360 log                      log into the newest session made today (robot\pose_log.jsonl) until Ctrl+C
//   robot360 log --check              2-minute check: is the robot answering? (writes nothing into a session)
//   options: --session <name|folder>  log into this session instead
//            --tcp                    use TCP port 30001 instead of UDP 30000
//            --host <ip>              robot service address (default 10.21.31.103)
//            --rate <hz>              poses per second (default 10)
//            --no-nav                 don't also ask for the navigation task state (1007/1, once a second)
//            --heartbeat              also send the 100/100 heartbeat once a second, so the robot streams its status
//                                     reports (1002/x) to this laptop; they are logged too. Off by default.
//            --seconds <n>            stop by itself after n seconds
//            --stdin-stop             also stop when "stop" arrives on stdin (used by the capture wizard)
//
// Nothing here moves the robot, changes its settings or touches its clock. Works with no internet: the session
// folder is in Google Drive's mirror, which uploads once the laptop is back online.
import { existsSync, readdirSync, statSync, mkdirSync, openSync, writeSync, closeSync, fsyncSync, readFileSync } from 'node:fs';
import { join, basename, resolve, isAbsolute } from 'node:path';
import os from 'node:os';
import { RobotClient, MSG, ROBOT_HOST, nowS, poseRecord, isPoseItems, robotTimeS, localTime } from './lib/robotproto.mjs';
import { SESSIONS } from './lib/paths.mjs';

const argv = process.argv.slice(2);
const flag = n => argv.includes(n), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const HOST = opt('--host') || ROBOT_HOST, PROTO = flag('--tcp') ? 'tcp' : 'udp';
const RATE = Math.max(1, Math.min(20, Number(opt('--rate') || 10)));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const deg = r => (r * 180 / Math.PI);
const VERSION = 1;
const fmtOff = s => { const r = Math.round(s); return r === 0 ? 'within 1 s' : `${r > 0 ? '+' : '-'}${Math.abs(r)} s`; };

function pickSession() {
  const s = opt('--session');
  if (s) {
    const p = isAbsolute(s) || s.includes('/') || s.includes('\\') ? resolve(s) : join(SESSIONS, s);
    if (!existsSync(p)) throw new Error(`No such session folder: ${p}`);
    return p;
  }
  const list = existsSync(SESSIONS) ? readdirSync(SESSIONS, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => join(SESSIONS, d.name)) : [];
  const created = p => { try { return Date.parse(JSON.parse(readFileSync(join(p, 'session.json'), 'utf8')).created) || statSync(p).mtimeMs; } catch { return statSync(p).mtimeMs; } };
  list.sort((a, b) => created(b) - created(a));
  const newest = list[0];
  if (!newest || !basename(newest).startsWith(today())) {
    throw new Error(`No session made today in ${SESSIONS}${newest ? ` (newest is ${basename(newest)})` : ''}.\n` +
      `  Make one first:   robot360 new "office route 001"\n  or name one:      robot360 log --session ${newest ? basename(newest) : '<name>'}`);
  }
  return newest;
}

function nextFree(dir, stem) {
  for (let i = 1; ; i++) { const f = join(dir, `${stem}${i === 1 ? '' : '_' + i}.jsonl`); if (!existsSync(f)) return f; }
}

// One file opened for appending; each line is flushed so a crash or a pulled plug keeps everything up to that moment.
class Jsonl {
  constructor(file) { this.file = file; this.fd = openSync(file, 'a'); this.n = 0; }
  write(o) { writeSync(this.fd, JSON.stringify(o) + '\n'); if (++this.n % 50 === 0) try { fsyncSync(this.fd); } catch { } }
  close() { try { fsyncSync(this.fd); } catch { } closeSync(this.fd); }
}

async function check() {
  console.log(`Robot360 pose logger - check (read-only)\n  robot ${HOST}, this PC ${os.hostname()}, ${localTime()} local\n`);
  const results = [];
  const tryProto = async (proto, n) => {
    const c = new RobotClient({ host: HOST, proto });
    try { await c.open(); } catch (e) { return { proto, ok: 0, n, err: e.message }; }
    const got = [], status = [];
    for (let i = 0; i < n; i++) {
      const r = await c.request(...MSG.POSE, { timeoutMs: 400, want: isPoseItems });
      if (r && r.msg) got.push(poseRecord(r)); else if (r && r.status) status.push(r.status);
      await sleep(1000 / RATE);
    }
    let nav = null; const rn = await c.request(...MSG.NAV_STATE, { timeoutMs: 600 }); if (rn && rn.msg) nav = rn.msg.items;
    const st = c.stats, lastBad = c.lastBad; c.close();
    return { proto, n, ok: got.length, got, status, nav, st, lastBad };
  };
  const show = r => {
    console.log(`  ${r.proto.toUpperCase()} ${r.proto === 'udp' ? 30000 : 30001}: ${r.ok} of ${r.n} pose requests answered${r.err ? ` - ${r.err}` : ''}`);
    if (r.status && r.status.length) console.log(`    robot said: ${JSON.stringify(r.status[0])}`);
    if (r.lastBad) console.log(`    unreadable reply: ${r.lastBad.slice(0, 200)}`);
    if (!r.ok) return;
    const rtt = r.got.map(p => p.rtt).sort((a, b) => a - b), last = r.got.at(-1);
    console.log(`    reply time: median ${rtt[rtt.length >> 1]} ms, worst ${rtt.at(-1)} ms`);
    console.log(`    pose now: x ${last.x?.toFixed(2)} m, y ${last.y?.toFixed(2)} m, heading ${deg(last.yaw ?? 0).toFixed(1)} deg; ` +
      `localisation ${last.loc === 0 ? 'OK' : last.loc === 1 ? 'LOST' : last.loc}, confidence ${last.conf}`);
    const rt = robotTimeS(last.rtime);
    if (rt) console.log(`    robot clock: ${last.rtime} = laptop ${fmtOff(rt - last.t)} (robot sends whole seconds; logged only, nothing is changed)`);
    if (r.nav) console.log(`    navigation task: point ${r.nav.Value}, state ${r.nav.Status} (0 idle, 3 navigating, 4 complete), error ${r.nav.ErrorCode}`);
  };
  const u = await tryProto('udp', 3 * RATE); results.push(u); show(u);
  const t = await tryProto('tcp', RATE); results.push(t); show(t);
  const best = results.find(r => r.ok >= r.n * 0.9) || results.find(r => r.ok > 0);
  console.log('');
  if (!best) {
    console.log('RESULT: FAIL - the robot did not answer.');
    console.log('  1. Is this laptop on the robot Wi-Fi (CA9B_NO...)? Try:  ping 10.21.31.103');
    console.log('  2. If Windows asked about Node.js and the firewall, allow it (private and public), then run the check again.');
    console.log('  3. Try once with the heartbeat:  robot360 log --check --heartbeat');
    console.log('  4. Still nothing: use the backup (docs/POSE_LOGGER.md, "Backup") and send us the output above.');
    process.exitCode = 1; return;
  }
  const p = best.got.at(-1), moving = best.got.length > 1 && Math.hypot(best.got[0].x - p.x, best.got[0].y - p.y);
  const warnLoc = p.loc !== 0;
  console.log(`RESULT: ${warnLoc ? 'WARN' : 'PASS'} - ${best.proto.toUpperCase()} works (${best.ok} of ${best.n}).${best.proto === 'tcp' ? ' Log with:  robot360 log --tcp' : ''}`);
  if (warnLoc) console.log('  The robot says its localisation is lost. Relocalise it on the map before the route run.');
  if (moving !== false) console.log(`  (moved ${moving.toFixed(2)} m during the check)`);
}

async function main() {
  if (flag('--check')) return check();

  const sess = pickSession(), robotDir = join(sess, 'robot');
  mkdirSync(robotDir, { recursive: true });
  const file = nextFree(robotDir, 'pose_log');
  const backupDir = join(os.tmpdir(), 'robot360_poselog'); mkdirSync(backupDir, { recursive: true });
  const backupFile = join(backupDir, `${basename(sess)}_${basename(file, '.jsonl')}_${Date.now()}.jsonl`);
  const out = [new Jsonl(file), new Jsonl(backupFile)], write = o => out.forEach(w => w.write(o));

  const client = await new RobotClient({ host: HOST, proto: PROTO }).open();
  const header = { type: 'header', version: VERSION, robot: HOST, proto: PROTO, rate_hz: RATE, started: new Date().toISOString(), started_local: localTime(),
    t0: +nowS().toFixed(4), pc: os.hostname(), tz_offset_min: -new Date().getTimezoneOffset(), session: basename(sess), heartbeat: flag('--heartbeat'),
    fields: 't = laptop clock (s since 1970, midpoint of request and reply), rtt ms, x/y/z m and roll/pitch/yaw rad in the map frame (1007/2), loc 0 = localised, conf 0-1, rtime = robot clock' };
  write(header);

  console.log(`Robot360 pose logger (read-only) - ${HOST} over ${PROTO.toUpperCase()}, ${RATE} per second`);
  console.log(`  session: ${basename(sess)}`);
  console.log(`  writing: ${file}`);
  console.log(`  backup:  ${backupFile}`);
  console.log('  Leave this window open for the whole run. Press Ctrl+C after the X5 has stopped.\n');

  let n = 0, lost = 0, misses = 0, lastOk = nowS(), lastPose = null, stopping = false, clock = null, lastNav = null, navMsgs = 0, other = 0, statusErr = null;
  client.onOther = (m, t) => {
    // status reports (only arrive with --heartbeat) and anything else unasked; MotorStatus is left out (large)
    const items = m.items && m.items.MotorStatus ? { ...m.items, MotorStatus: undefined } : m.items;
    write({ type: 'msg', t: +t.toFixed(4), Type: m.type, Command: m.command, rtime: m.time, items }); other++;
  };
  const stop = () => { stopping = true; };
  process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('SIGBREAK', stop);
  // --stdin-stop: the capture wizard stops the logger by writing "stop" to its stdin (Windows has no SIGINT for child processes)
  if (flag('--stdin-stop')) process.stdin.on('data', d => { if (String(d).includes('stop')) stop(); });
  const until = opt('--seconds') ? nowS() + Number(opt('--seconds')) : Infinity;

  const tStart = nowS(); let k = 0, lastPrint = 0;
  const poll = async () => {
    const r = await client.request(...MSG.POSE, { timeoutMs: 800, want: isPoseItems });
    if (r && r.msg) {
      const rec = poseRecord(r); write(rec); n++; lastOk = nowS(); lastPose = rec; if (rec.loc !== 0) lost++;
      const rt = robotTimeS(rec.rtime); if (rt) clock = rt - rec.t;
    } else if (r && r.status) { statusErr = r.status; misses++; }
    else misses++;
  };
  const pollNav = async () => {
    const r = await client.request(...MSG.NAV_STATE, { timeoutMs: 800, want: it => 'Status' in it });
    if (r && r.msg) { const it = r.msg.items; const rec = { type: 'nav', t: +((r.tSend + r.tRecv) / 2).toFixed(4), value: it.Value, status: it.Status, err: it.ErrorCode };
      if (!lastNav || lastNav.value !== rec.value || lastNav.status !== rec.status || lastNav.err !== rec.err) { write(rec); navMsgs++; } lastNav = rec; }
  };
  while (!stopping && nowS() < until) {
    const due = tStart + k / RATE, wait = (due - nowS()) * 1000;
    if (wait < -2000 / RATE) { k = Math.ceil((nowS() - tStart) * RATE); continue; }   // fell behind (reconnecting): skip, don't burst
    if (wait > 0) await sleep(wait);
    poll();                                    // not awaited: a slow reply never delays the next request
    if (!flag('--no-nav') && k % RATE === Math.floor(RATE / 2)) pollNav();
    if (flag('--heartbeat') && k % RATE === 0) client.send(...MSG.HEARTBEAT);
    k++;
    const t = nowS();
    if (t - lastPrint >= 1) {
      lastPrint = t;
      const el = t - tStart, silent = t - lastOk, p = lastPose;
      const line = `  ${String(Math.floor(el / 60)).padStart(2, '0')}:${String(Math.floor(el % 60)).padStart(2, '0')}  ${n} poses (${(n / Math.max(1, el)).toFixed(1)}/s)` +
        (p ? `  x ${p.x.toFixed(2)} y ${p.y.toFixed(2)} hdg ${deg(p.yaw).toFixed(0).padStart(4)}  ${p.loc === 0 ? 'localised' : 'LOST'} ${p.conf ?? ''}` : '') +
        (lastNav ? `  nav ${lastNav.value}/${lastNav.status}` : '') + (lost ? `  lost ${lost}` : '');
      if (silent > 3) process.stdout.write(`\x07\r  !! no answer from the robot for ${silent.toFixed(0)} s - check the Wi-Fi (still logging)${statusErr ? ` - robot said ${JSON.stringify(statusErr)}` : ''}          \n`);
      else process.stdout.write(`\r${line}          `);
    }
    if (client.closed) { console.log('\n  TCP connection closed by the robot - reconnecting'); try { await client.open(); } catch (e) { console.log('  ' + e.message); await sleep(1000); } }
  }
  const el = nowS() - tStart;
  await sleep(900);                          // let the last replies arrive
  write({ type: 'footer', ended: new Date().toISOString(), seconds: +el.toFixed(1), poses: n, misses, lost, nav_changes: navMsgs, other_msgs: other,
    robot_minus_laptop_s: clock === null ? null : +clock.toFixed(1), client: client.stats });
  client.close(); out.forEach(w => w.close());
  console.log(`\n\nStopped after ${(el / 60).toFixed(1)} min: ${n} poses (${(n / Math.max(1, el)).toFixed(1)} per s), ${misses} unanswered, ${lost} while not localised.`);
  if (clock !== null) console.log(`Robot clock = laptop ${fmtOff(clock)} (logged only).`);
  console.log(`Saved: ${file}`);
  if (!n) { console.log('WARNING: no poses were logged. Run  robot360 log --check  to see why.'); process.exitCode = 1; }
  if (flag('--stdin-stop')) process.stdin.destroy();
}

main().catch(e => { console.error(`\nERROR: ${e.message}`); process.exitCode = 1; if (flag('--stdin-stop')) process.stdin.destroy(); });
