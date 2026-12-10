// Capture wizard, Check X5 when the X5 answers over Bluetooth but its Wi-Fi is not reached (feedback
// fb-20261210-165321-f2f0, "why is this green"): the result is amber (warn), not green; a full answer stays green and
// a failure red. The X5 is never contacted: /api/x5 is answered here (Playwright routes).
//   ROBOT360_DATA=<scratch with sessions/<name>/> node wizard/server.mjs --no-open
//   node test/wizard-x5-partial-browser.mjs [--wizard http://localhost:8377/] [--session <name>] [--shots <folder>]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const WIZ = opt('--wizard', 'http://localhost:8377/'), SESSION = opt('--session', '2026-12-04_1430_compare_synth');
const SHOTS = resolve(opt('--shots', join(process.env.TEMP || '/tmp', 'robot360_wizard_x5_partial'))); mkdirSync(SHOTS, { recursive: true });
let fails = 0; const check = (n, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`); if (!ok) fails++; };
const browser = await playwright.chromium.launch(), page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
let answer = null;
await page.route('**/api/x5', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(answer) }));
await page.goto(WIZ);
await page.waitForFunction(() => typeof render === 'function' && typeof ST !== 'undefined' && ST && ST.sessions);
await page.evaluate(s => { setTab && S.tab !== 'route' && setTab('route'); S.session = s; S.outputs = {}; save(); go(steps().findIndex(x => x.id === 'run')); }, SESSION);
const btn = page.locator('button[onclick="doX5(this,\'check\',\'x5ready\')"]');
async function verdictAfter(a) {
  answer = a; await page.evaluate(() => { S.outputs = {}; save(); render(); });
  await btn.click(); await page.waitForSelector('.verdict', { timeout: 10000 });
  return page.evaluate(() => { const v = document.querySelector('.verdict'); return { cls: v.className, text: v.textContent.replace('Clear', '').trim().slice(0, 90), colour: getComputedStyle(v).color }; });
}
const partial = await verdictAfter({ ok: true, warn: true, out: 'X5 not recording (Bluetooth) · battery and card not read: the X5 Wi-Fi was not reached\nCould not join "X5 6K4PBQ.OSC": is the X5 on with Wi-Fi switched on?' });
await page.screenshot({ path: join(SHOTS, '1_x5_partial_amber.png') });
check('f2f0: Bluetooth answered, Wi-Fi not reached: amber (warn), not green', /\bwarn\b/.test(partial.cls) && !/\bok\b/.test(partial.cls), JSON.stringify(partial));
const full = await verdictAfter({ ok: true, out: 'X5 not recording · battery 80% · card pass, 100 GB free · Insta360 X5' });
check('a full answer stays green (ok)', /\bok\b/.test(full.cls), JSON.stringify(full));
const bad = await verdictAfter({ ok: false, error: 'X5 not found over Bluetooth or Wi-Fi' });
check('a failure stays red (bad)', /\bbad\b/.test(bad.cls), JSON.stringify(bad));
check('no page errors', !errors.length, errors.join(' | '));
await browser.close();
console.log(fails ? `${fails} check(s) FAILED` : 'all checks passed'); process.exit(fails ? 1 : 0);
