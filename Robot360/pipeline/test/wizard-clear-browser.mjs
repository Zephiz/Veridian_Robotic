// Capture wizard, step 2 Record the run and step 5 Process (feedback 9 Dec):
//   - "Clear" stops waiting for a read-only check still running (Check X5 "Talking to the X5…"): its button is free
//     again, a note says so, and its late answer is not shown. A Start all recording still running is not dropped.
//   - a busy button stays busy when the card is re-rendered (any other result coming in rebuilds the card)
//   - a Process that stopped says why on the stage row that failed (it showed only ✗ on "Reading the robot map")
// The robot and the X5 are never contacted: every robot / X5 call of the page is answered here (Playwright routes).
//   ROBOT360_DATA=<scratch with sessions/<name>/> node wizard/server.mjs --no-open --port 8399
//   node test/wizard-clear-browser.mjs [--wizard http://localhost:8399/] [--session <name>] [--shots <folder>]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const WIZ = opt('--wizard', 'http://localhost:8399/'), SESSION = opt('--session', '2026-12-09_test_route');
const SHOTS = resolve(opt('--shots', join(process.env.TEMP || '/tmp', 'robot360_wizard_clear')));
mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); if (!ok) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
page.on('dialog', d => d.accept());

// answers for the robot and X5 calls; x5 and runStart answer late
let x5Delay = 4000, x5Answers = 0;
const json = (route, body, ms = 0) => setTimeout(() => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }).catch(() => { }), ms);
await page.route('**/api/check', r => json(r, { result: 'PASS', out: 'pose ok, localised' }));
await page.route('**/api/activeMap', r => json(r, { ok: true, name: 'map-20261203-162418', out: '/var/opt/robot/data/maps/map-20261203-162418' }));
await page.route('**/api/x5', r => { x5Answers++; json(r, { ok: true, out: `X5 not recording · battery 80% (answer ${x5Answers})` }, x5Delay); });
await page.route('**/api/runStart', r => json(r, { ok: true, parts: { bag: true, cams: true, x5: true }, out: 'all started (test)' }, 3000));

await page.goto(WIZ);
await page.waitForFunction(() => typeof render === 'function' && typeof ST !== 'undefined' && ST && ST.sessions);
await page.evaluate(s => { setTab && S.tab !== 'route' && setTab('route'); S.session = s; S.outputs = {}; save(); go(steps().findIndex(x => x.id === 'run')); }, SESSION);
const x5Btn = () => page.locator('button[onclick="doX5(this,\'check\',\'x5ready\')"]');
const btnState = async () => x5Btn().evaluate(b => ({ text: b.textContent, disabled: b.disabled }));

// 1. Check robot answers, then Check X5 runs
await page.locator('button[onclick="doReady(this)"]').first().click();
await page.waitForSelector('text=Robot PASS');
await x5Btn().click();
await wait(300);
let st = await btnState();
check('Check X5 shows it is busy', st.disabled && /Talking to the X5/.test(st.text), st.text);
// 2. another result re-renders the card: the X5 button stays busy
await page.evaluate(() => setOut('notes', 'Saved', 'ok', ''));
st = await btnState();
check('busy button stays busy after the card is re-rendered', st.disabled && /Talking to the X5/.test(st.text), st.text);
await page.screenshot({ path: join(SHOTS, '1_check_x5_running.png') });
// 3. Clear the results on this page
await page.locator('button[onclick="clearResults()"]').first().click();
st = await btnState();
check('Clear frees the Check X5 button', !st.disabled && st.text === 'Check X5', st.text);
check('Clear empties the robot result', !(await page.locator('text=Robot PASS').count()));
const note = await page.locator('text=Stopped waiting for').first().textContent().catch(() => '');
check('Clear says what it stopped waiting for', /Stopped waiting for Check X5\./.test(note), note);
await page.screenshot({ path: join(SHOTS, '2_after_clear.png') });
// 4. the late answer is not shown
await wait(x5Delay + 500);
check('the late X5 answer is not shown', !(await page.locator('text=answer 1').count()) && !(await page.evaluate(() => !!S.outputs.x5ready)));
st = await btnState();
check('Check X5 still free after the late answer', !st.disabled && st.text === 'Check X5', st.text);
// 5. pressing it again gives a fresh answer
x5Delay = 500; await x5Btn().click();
await page.waitForSelector('text=answer 2', { timeout: 5000 }).catch(() => { });
check('Check X5 again shows its answer', await page.locator('text=answer 2').count() > 0);
// 6. a per-box Clear drops a check running for that box only
x5Delay = 3000; await x5Btn().click(); await wait(200);
await page.evaluate(() => clearOut('x5ready'));
st = await btnState();
check('the Clear of one box frees its running check', !st.disabled, st.text);
await wait(3500);
check('...and its late answer is not shown', !(await page.locator('text=answer 3').count()));
// 7. Start all recording still running is not dropped by Clear
await page.locator('button[onclick="doRun(this,\'runStart\',\'run\')"]').click(); await wait(300);
await page.locator('button[onclick="clearResults()"]').first().click();
const runBtn = page.locator('button[onclick="doRun(this,\'runStart\',\'run\')"]');
check('Start all recording keeps running after Clear', await runBtn.evaluate(b => b.disabled && /Talking to the robot/.test(b.textContent)));
await page.waitForFunction(() => S.outputs.run && S.outputs.run.verdict === 'All recording', null, { timeout: 6000 }).catch(() => { }); await wait(200);
check('...and its answer is shown', await page.evaluate(() => !!document.querySelector('.verdict.ok') && [...document.querySelectorAll('.verdict')].some(v => /^Clear\s*All recording$/.test(v.textContent.trim()))));
check('...and its button is free again', await runBtn.evaluate(b => !b.disabled));

// 8. Process stopped: the failed stage row says why
const tail = `Robot360 pipeline - session ${SESSION}\n\n[1/11] Finding the recordings\n  X5 original:  G:\\x\\VID_20261209_140757_00_016.insv (134.8 s, 0.91 GB)\n\n[2/11] Reading the robot map and path\n\n` +
  `ERROR: Reading the robot's path recording (robot\\<session>\\*.db3) needs Node.js 22.13 or newer; this computer has v20.0.0. The map itself is fine. Update Node: winget upgrade OpenJS.NodeJS.LTS (or install the LTS from nodejs.org), then press Process again.\n`;
await page.route('**/api/status', async r => { const res = await r.fetch(), b = await res.json(); b.processing = { session: SESSION, running: false, exit: 1, secs: 12, tail }; r.fulfill({ response: res, json: b }); });
await page.route('**/api/preflight', r => json(r, { ok: true, rows: [] }));
await page.evaluate(() => { go(steps().findIndex(x => x.id === 'process')); }); await wait(2500);
const row = await page.locator('table.st tr', { hasText: 'Reading the robot map and path' }).first().textContent().catch(() => '');
check('the failed stage row says why it stopped', /Node\.js 22\.13/.test(row) && /map itself is fine/.test(row), row.slice(0, 120));
const tryThis = await page.locator('text=this computer\'s Node.js is too old').count();
check('Try this explains it', tryThis > 0);
await page.locator('table.st tr', { hasText: 'Reading the robot map and path' }).first().scrollIntoViewIfNeeded();
await page.screenshot({ path: join(SHOTS, '3_process_stopped_says_why.png') });

check('no page errors', !errors.length, errors.slice(0, 2).join(' | '));
await browser.close();
console.log(`\n${fails ? fails + ' FAILED' : 'all passed'} · pictures in ${SHOTS}`);
process.exit(fails ? 1 : 0);
