// Browser check of the wizard's Results buttons while they wait (Feedback c498, Hafiz 10 Dec: "no proper loading" while
// Open 360 viewer waits, and What's new stalled meanwhile). The opening itself is stood in for in the browser (the
// cloud can't start a Windows viewer window): openResult answers after 2.5 s, the viewer's link after three tries.
//   ROBOT360_DATA=<scratch> node wizard/server.mjs --no-open           (8377)
//   node test/wizard-opening-browser.mjs [--wizard URL] [--session <a session in that data folder>] [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const WIZ = opt('--wizard') || 'http://127.0.0.1:8377/', SESSION = opt('--session') || '2026-12-04_1430_compare_synth';
const SHOTS = resolve(opt('--shots') || 'wizard-opening-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const b = await playwright.chromium.launch(), errs = [];
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(e.message));
let links = 0;
await p.route('**/api/openResult', async r => { await new Promise(s => setTimeout(s, 2500)); r.fulfill({ json: { ok: true } }); });
await p.route('**/api/viewerLink', r => r.fulfill({ json: ++links < 3 ? { found: false } : { found: true, urls: ['http://192.0.2.2:8360/'], local: 'http://localhost:8360/' } }));
await p.goto(WIZ);
await p.evaluate(s => { const S = JSON.parse(localStorage.getItem('robot360_wizard_v2') || '{}'); localStorage.setItem('robot360_wizard_v2', JSON.stringify({ ...S, session: s, step: 99 })); }, SESSION);
await p.reload(); await p.waitForSelector('button[onclick="openRes(\'viewer\', this)"]', { timeout: 20000 });
const btn = 'button[onclick="openRes(\'viewer\', this)"]';
await p.click(btn); await p.waitForTimeout(300);
const during = await p.$eval(btn, e => ({ text: e.textContent, disabled: e.disabled, spin: e.classList.contains('spin') }));
await (await p.$(btn)).evaluate(e => e.scrollIntoView({ block: 'center' }));
await p.screenshot({ path: join(SHOTS, '0_starting.png') });
check('Open 360 viewer: the button says it is starting, and waits', /Starting the 360 viewer/.test(during.text) && during.disabled && during.spin, JSON.stringify(during));
const t0 = Date.now(); await p.click('#newsPill'); await p.waitForSelector('#newsBox', { timeout: 5000 }).catch(() => { });
const news = await p.$('#newsBox'), ms = Date.now() - t0;
await p.screenshot({ path: join(SHOTS, '1_starting_and_whats_new.png') });
check("What's new opens meanwhile", news && ms < 2000 && await p.$eval(btn, e => e.disabled), `${ms} ms`);
await p.evaluate(() => { const n = document.getElementById('newsBox'); if (n) n.remove(); });
await p.waitForFunction(b => { const e = document.querySelector(b); return e && !e.disabled && e.textContent === 'Open 360 viewer'; }, btn, { timeout: 20000 }).catch(() => { });
const after = await p.evaluate(b => ({ text: document.querySelector(b).textContent, share: !!document.querySelector('.shareBox'), links: 0 }), btn);
await p.screenshot({ path: join(SHOTS, '2_started.png') });
check('once the viewer answers: the button is back, the link for others shown', after.text === 'Open 360 viewer' && after.share && links >= 3, JSON.stringify({ ...after, links }));
check('no page errors', !errs.length, errs.join(' | '));
await b.close();
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
