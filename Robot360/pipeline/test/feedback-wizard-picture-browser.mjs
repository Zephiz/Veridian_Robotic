// Browser check of two Feedback items from the wizard (Hafiz 10 Dec):
//  a519 "when i click feedback this is what i see": the Feedback picture of the wizard's Process step drew the closed
//       "How it works" and "change" texts over the page (browsers hide a closed <details> with content-visibility, not
//       display:none). The picture must now match the page as the browser shows it.
//  5fca "you dont need to add snip or hide button here in thank you": the Thank-you box has no + Snip or Hide.
// Sends one note: point the wizard at a scratch data folder, never Robot360_Data.
//   ROBOT360_DATA=<scratch> node wizard/server.mjs --no-open           (8377)
//   node test/feedback-wizard-picture-browser.mjs [--wizard URL] [--session <a session there>] [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const WIZ = opt('--wizard') || 'http://127.0.0.1:8377/', SESSION = opt('--session') || '2026-12-04_1430_compare_synth';
const SHOTS = resolve(opt('--shots') || 'feedback-wizard-picture-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const b = await playwright.chromium.launch(), errs = [];
const p = await (await b.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1 })).newPage();
p.on('pageerror', e => errs.push(e.message));
await p.goto(WIZ);
await p.evaluate(s => { const S = JSON.parse(localStorage.getItem('robot360_wizard_v2') || '{}'); localStorage.setItem('robot360_wizard_v2', JSON.stringify({ ...S, session: s, step: 99 })); }, SESSION);
await p.reload(); await p.waitForSelector('#fbBtn'); await p.waitForTimeout(2500);
const closed = await p.evaluate(() => [...document.querySelectorAll('details')].filter(d => !d.open && d.getBoundingClientRect().top < innerHeight).length);
const page = (await p.screenshot()).toString('base64');
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-shot');
const shot = await p.$eval('.fb-shot', e => e.src);
writeFileSync(join(SHOTS, '1_feedback_picture.jpg'), Buffer.from(shot.split(',')[1], 'base64'));
// how far the Feedback picture is from the page, under the session list (where the closed texts were drawn): text
// drawn by the picture is never pixel-exact (about 2% here), the closed texts drawn over it made it 9%
const diff = await p.evaluate(async ([a, bsrc]) => {
  const load = s => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = s; });
  const [A, B] = await Promise.all([load('data:image/png;base64,' + a), load(bsrc)]);
  const W = 760, H = 300, x0 = 480, y0 = 370, px = im => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, x0 * im.width / innerWidth, y0 * im.height / innerHeight, W * im.width / innerWidth, H * im.height / innerHeight, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const da = px(A), db = px(B); let bad = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 120) bad++;
  return bad / (W * H);
}, [page, shot]);
check('a519: the Feedback picture matches the page (closed "How it works" not drawn)', closed > 0 && diff < 0.05, `${closed} closed details on screen, ${(diff * 100).toFixed(1)}% of pixels differ`);
await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-card .fb-note');
await p.fill('.fb-card .fb-note', 'Test: thank-you box.'); await p.click('.fb-card .fb-send'); await p.waitForSelector('.fb-thanks');
const head = await p.evaluate(() => ({ plus: !!document.querySelector('.fb-card .fb-head .fb-plus'), hide: !!document.querySelector('.fb-card .fb-head .fb-hide'), x: !!document.querySelector('.fb-card .fb-head .fb-x') }));
await (await p.$('.fb-card')).screenshot({ path: join(SHOTS, '2_thank_you.png') });
check('5fca: the Thank-you box has no + Snip or Hide (× stays)', !head.plus && !head.hide && head.x, JSON.stringify(head));
check('no page errors', !errs.length, errs.join(' | '));
await b.close();
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
