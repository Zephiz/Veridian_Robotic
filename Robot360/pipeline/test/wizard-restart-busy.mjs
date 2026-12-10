// Check of what holds up Update & restart and Quit in the wizard (Hafiz 10 Dec: "its for dangerous actions like
// creating, deleting or processing. checking is harmless to restart"): a running check (Check robot) does not, an X5
// command (which can switch the Wi-Fi) still does. Reads /api/status only; never calls restart or quit. Away from the
// robot both calls just wait for their timeouts.
//   ROBOT360_DATA=<scratch> node wizard/server.mjs --no-open           (8377)
//   node test/wizard-restart-busy.mjs [--wizard URL]
// Exit 0 = all PASS.
const argv = process.argv.slice(2), i = argv.indexOf('--wizard'), WIZ = i >= 0 ? argv[i + 1] : 'http://127.0.0.1:8377/';
const api = (n, b = {}) => fetch(new URL('api/' + n, WIZ), { method: 'POST', body: JSON.stringify(b), signal: AbortSignal.timeout(120000) }).then(r => r.json()).catch(() => null);
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const s0 = await api('status'); if (!s0) { console.error('no wizard at ' + WIZ); process.exit(2); }
api('check'); await sleep(800);
let s = await api('status');
check('Check robot running: Update & restart is not held up', s.busyWith.includes('check') && !s.restartBlock, JSON.stringify({ busyWith: s.busyWith, block: s.restartBlock }));
api('x5', { op: 'status' }); await sleep(300);
s = await api('status');
check('an X5 command running: still held up, and says why', s.busyWith.includes('x5') && /X5 command/.test(s.restartBlock || ''), s.restartBlock || '(nothing)');
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
