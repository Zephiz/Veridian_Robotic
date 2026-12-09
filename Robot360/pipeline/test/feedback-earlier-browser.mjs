// Browser check of "Sent earlier" in the Feedback box (Hafiz 9 Dec): a picture opens large, an item opens in full.
// It SENDS one feedback item, so point the server at a scratch data folder (never Robot360_Data):
//   ROBOT360_DATA=<scratch data> node Robot360/pipeline/viewer-template/serve.mjs --session <run>   (another window)
//   node Robot360/pipeline/test/feedback-earlier-browser.mjs http://127.0.0.1:8360/ --dir <scratch data>/feedback [--shots <folder>]
// Sends an item with a long note, a marked picture and two added pictures, answers it with a long reply
// (robot360 feedback answer), then checks: the list cuts the note and the answer to a few lines; a click on the picture
// shows it large, the arrows step through all three, Esc closes only the picture; a click on the item shows the
// whole note, every picture and the whole answer; a picture there opens large too; Esc goes back to the list, a second
// Esc closes the box; the same from "Sent earlier" on the marking bar; phone portrait. Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const DIR = opt('--dir') ? resolve(opt('--dir')) : null;
if (!DIR) { console.error('--dir <the scratch feedback folder the server writes to> is needed'); process.exit(2); }
const SHOTS = opt('--shots') ? resolve(opt('--shots')) : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0, n = 0; const check = (name, ok, detail = '') => { n++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(60)} ${detail}`); if (!ok) fails++; };
const cli = (...a) => execFileSync(process.execPath, [join(HERE, '..', 'feedback.mjs'), ...a, '--dir', DIR], { encoding: 'utf8' });

const b = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function open(viewport, extra = {}) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, ...extra }), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 60000 }); await p.waitForTimeout(600);
  return { ctx, p };
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, name + '.png') }); };
const { ctx, p } = await open({ width: 1366, height: 800 });

// ---- an item with three pictures (marked part red, added green and blue), a long note, then a long answer
const LONG = 'The ruler label sits over the door frame. ' + 'More words so the note runs over several lines in the list. '.repeat(6) + 'LAST LINE OF THE NOTE.';
const sent = await p.evaluate(async note => {
  const pic = (col, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText(col, 20, 60); return c.toDataURL('image/jpeg', 0.8); };
  const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note, kind: 'problem', name: 'Test', context: { page: '360 viewer', where: 'test run · 0:10.00 · 360' }, image: pic('red', 1200, 700), attachments: [pic('green', 800, 600), pic('blue', 600, 800)] }) });
  return r.json();
}, LONG);
check('sent an item with a picture and two added pictures', sent.ok && /^fb-/.test(sent.id), sent.id || sent.error);
const REPLY = 'Fixed in this version. ' + 'The answer goes on for a while to explain what changed and where to find it. '.repeat(6) + 'LAST LINE OF THE ANSWER.';
cli('answer', sent.id, 'fixed', REPLY, '--by', 'test');

// ---- the list: cut to a few lines
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-shot', { timeout: 15000 });
await p.click('.fb-bar .fb-earlier'); await p.waitForSelector(`.fb-earliercard .fb-item[data-id="${sent.id}"]`);
const row = `.fb-item[data-id="${sent.id}"]`;
const cut = await p.evaluate(sel => { const r = document.querySelector(sel), nt = r.querySelector('.fb-inote'), an = r.querySelector('.fb-answer'); return { note: nt.scrollHeight > nt.clientHeight + 4, ans: an.scrollHeight > an.clientHeight + 4, hint: !!r.querySelector('.fb-openhint') }; }, row);
check('list: a long note and answer are cut to a few lines', cut.note && cut.ans && cut.hint);
await shot(p, '1_list_cut');

// ---- a click on the picture: large, arrows step through all three, Esc closes only it
await p.click(`${row} .fb-thumb`); await p.waitForSelector('.fb-lb img'); await p.waitForTimeout(300);
const lb1 = await p.evaluate(() => { const i = document.querySelector('.fb-lb img'), r = i.getBoundingClientRect(); return { src: i.src, w: r.width, cap: document.querySelector('.fb-lb-cap').textContent }; });
check('picture: opens large (the marked part)', /\.jpg$/.test(lb1.src) && !/\.a\d\.jpg/.test(lb1.src) && lb1.w > 900 && /1 of 3/.test(lb1.cap), `${Math.round(lb1.w)} px wide · ${lb1.cap}`);
await shot(p, '2_picture_large');
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(250);
const lb2 = await p.evaluate(() => ({ src: document.querySelector('.fb-lb img').src, cap: document.querySelector('.fb-lb-cap').textContent }));
await p.click('.fb-lb-next'); await p.waitForTimeout(250);
const lb3 = await p.evaluate(() => document.querySelector('.fb-lb-cap').textContent);
check('picture: → and › step to the added pictures', /\.a1\.jpg$/.test(lb2.src) && /2 of 3/.test(lb2.cap) && /3 of 3 · added picture 2/.test(lb3), `${lb2.cap} → ${lb3}`);
await shot(p, '3_added_picture_large');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('picture: Esc closes the picture, the list stays', await p.evaluate(sel => !document.querySelector('.fb-lb') && !!document.querySelector(sel), row));

// ---- a click on the item: the whole note, all pictures, the whole answer
await p.click(`${row} .fb-inote`); await p.waitForSelector('.fb-detail'); await p.waitForTimeout(300);
const det = await p.evaluate(() => { const d = document.querySelector('.fb-detail'), nt = d.querySelector('.fb-dnote'), an = d.querySelector('.fb-danswer');
  return { note: nt.textContent, noteCut: nt.scrollHeight > nt.clientHeight + 4, ans: an ? an.textContent : '', pics: d.querySelectorAll('.fb-dpic').length, back: !!document.querySelector('.fb-allsent') }; });
check('item: the whole note', det.note.endsWith('LAST LINE OF THE NOTE.') && !det.noteCut);
check('item: the whole answer', det.ans.includes('LAST LINE OF THE ANSWER.'));
check('item: all three pictures, "‹ All sent" back', det.pics === 3 && det.back, `${det.pics} pictures`);
await shot(p, '4_item_opened');
await p.click('.fb-detail .fb-dpic:nth-child(3)'); await p.waitForSelector('.fb-lb img'); await p.waitForTimeout(200);
check('item: a picture there opens large at that picture', /3 of 3/.test(await p.evaluate(() => document.querySelector('.fb-lb-cap').textContent)));
await p.mouse.click(30, 100); await p.waitForTimeout(200);
check('picture: a click beside it closes it', await p.evaluate(() => !document.querySelector('.fb-lb') && !!document.querySelector('.fb-detail')));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('item: Esc goes back to the list', await p.evaluate(sel => !document.querySelector('.fb-detail') && !!document.querySelector(sel), row));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('a second Esc closes the box', await p.evaluate(() => !document.querySelector('.fb-ov')));

// ---- from the note box's own "Sent earlier" too
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-shot', { timeout: 15000 });
await p.click('.fb-bar button:text-is("Whole screen")').catch(async () => { await p.mouse.move(300, 200); await p.mouse.down(); await p.mouse.move(700, 500); await p.mouse.up(); });
await p.waitForSelector('.fb-card textarea');
await p.click('.fb-foot .fb-link:text-is("Sent earlier")'); await p.waitForSelector(`.fb-card .fb-list ${row}`);
await p.click(`.fb-card .fb-list ${row} .fb-inote`); await p.waitForSelector('.fb-card .fb-list .fb-detail');
check('note box: "Sent earlier" opens an item in full there too', await p.evaluate(() => document.querySelector('.fb-card .fb-list .fb-dnote').textContent.endsWith('LAST LINE OF THE NOTE.')));
await shot(p, '5_note_box_item');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await ctx.close();

// ---- phone portrait: the opened item and the picture large fit the screen
const ph = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
await ph.p.tap('#fbBtn'); await ph.p.waitForSelector('.fb-choose .fb-shot', { timeout: 15000 });
await ph.p.tap('.fb-bar .fb-earlier'); await ph.p.waitForSelector(`.fb-earliercard ${row}`);
await ph.p.tap(`${row} .fb-inote`); await ph.p.waitForSelector('.fb-detail'); await ph.p.waitForTimeout(300);
await shot(ph.p, '6_phone_item');
await ph.p.tap('.fb-detail .fb-dmain'); await ph.p.waitForSelector('.fb-lb img'); await ph.p.waitForTimeout(300);
const pr = await ph.p.evaluate(() => { const r = document.querySelector('.fb-lb img').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
check('phone: the picture large fits the screen', pr[0] >= 0 && pr[1] >= 0 && pr[2] <= 390 && pr[3] <= 844 && pr[2] - pr[0] > 300, pr.map(Math.round).join(','));
await shot(ph.p, '7_phone_picture');
await ph.ctx.close();

check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await b.close();
console.log(fails ? `\n${fails} of ${n} checks FAILED` : `\nall ${n} checks passed`);
process.exit(fails ? 1 : 0);
