// Browser check: "Reselect" / "Select area" (once Mark again / Mark a part, then Retake area / Highlight area) in the Feedback box keep what was typed (Hafiz 10 Dec: "the mark again or
// mark a part resets the text"): the note, its kind, the name and the added pictures stay; only the picture changes.
// Sends nothing.
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   node test/feedback-markagain-browser.mjs [--viewer URL] [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/';
const SHOTS = resolve(opt('--shots') || 'feedback-markagain-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const b = await playwright.chromium.launch(), errs = [];
const p = await (await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
p.on('pageerror', e => errs.push(e.message));
await p.request.delete(new URL('api/feedback/kept', VIEWER).href);
await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 30000 });
await p.evaluate(() => __viewer.pv.pause()); await p.waitForTimeout(400);
const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 6 }); await p.mouse.up(); };
const state = () => p.evaluate(() => ({ cap: (document.querySelector('.fb-card .fb-maincap') || {}).value || '', note: document.querySelector('.fb-card .fb-note').value, kind: document.querySelector('.fb-card .fb-kind.on').textContent, name: document.querySelector('.fb-card .fb-name').value,
  extras: document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length, pic: (document.querySelector('.fb-card .fb-prev') || {}).naturalWidth || 0 }));
const paste = () => p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 200; c.height = 120; c.getContext('2d').fillRect(0, 0, 200, 120);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
  document.querySelector('.fb-card .fb-note').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });

await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(300, 200, 700, 500); await p.waitForSelector('.fb-card .fb-note');
await p.click('.fb-card .fb-kind:nth-child(2)'); await p.fill('.fb-card .fb-note', 'Keep me.'); await p.fill('.fb-card .fb-name', 'Tester');
await paste(); await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length === 1);
await p.fill('.fb-card .fb-maincap', 'Main caption');
const s0 = await state();
await p.click('.fb-card .fb-retake'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(800, 300, 1500, 700); await p.waitForSelector('.fb-card .fb-note'); await p.waitForTimeout(300);
const s1 = await state();
await p.screenshot({ path: join(SHOTS, '1_after_mark_again.png') });
check('Reselect: note, kind, name, caption and the added picture kept; the picture is the new part', s1.note === 'Keep me.' && s1.cap === 'Main caption' && s1.kind === s0.kind && s0.kind !== 'Something is wrong' && s1.name === 'Tester' && s1.extras === 1 && s1.pic !== s0.pic, JSON.stringify({ s0, s1 }));
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
// the pasted picture waits in the kept list like an added area (Hafiz 10 Dec): × on the note leaves it there, as with
// snips kept with + on the bar; dropped here so the next box starts from nothing
const keptAfterEsc = await p.evaluate(async () => (await (await fetch('/api/feedback/kept')).json()).kept.map(k => k.from));
check('Esc on the note: its pasted picture stays kept (dropped from the bar tray or sent with the next note)', keptAfterEsc.join(',') === 'pasted', JSON.stringify(keptAfterEsc));
await p.evaluate(async () => { await fetch('/api/feedback/kept', { method: 'DELETE' }); await window.R360Feedback.loadKept(); });
// Note without a snip, then Select area
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-plain'); await p.waitForSelector('.fb-card .fb-note');
const fresh = await state();
check('a new box starts empty (nothing carried over from before)', fresh.note === '' && fresh.name === '' && fresh.extras === 0, JSON.stringify(fresh));
await p.fill('.fb-card .fb-note', 'Written first, then a picture.');
await p.click('.fb-card .fb-retake'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(400, 300, 900, 600); await p.waitForSelector('.fb-card .fb-note');
const s2 = await state();
check('Select area: the note kept, now with the picture', s2.note === 'Written first, then a picture.' && s2.pic > 0, JSON.stringify(s2));
await p.keyboard.press('Escape');
// Remove area: the marked picture off, what was written stays; Select area is offered again
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(300, 200, 700, 500); await p.waitForSelector('.fb-card .fb-note');
const where = await p.evaluate(() => ({ retakeUnderPic: !!document.querySelector('.fb-inkwrap .fb-picacts .fb-retake'), removeUnderPic: !!document.querySelector('.fb-inkwrap .fb-picacts .fb-unmark'), footRetake: !!document.querySelector('.fb-foot .fb-retake') }));
check('Reselect and Remove are icons on the marked picture, not in the footer', where.retakeUnderPic && where.removeUnderPic && !where.footRetake, JSON.stringify(where));
await p.fill('.fb-card .fb-note', 'Remove the picture, keep me.');
await p.screenshot({ path: join(SHOTS, '2_picture_buttons.png') });
await p.click('.fb-card .fb-unmark'); await p.waitForSelector('.fb-card .fb-note');
const s3 = await state(), hl = await p.evaluate(() => { const r = document.querySelector('.fb-card .fb-more .fb-retake'), a = document.querySelector('.fb-card .fb-plus'); return r && r.textContent + (a && !a.hidden ? ' + Add area' : ''); });
check('Remove area: no picture now, the note kept, Select area offered in the Add pictures row, + Add area hidden', s3.pic === 0 && s3.note === 'Remove the picture, keep me.' && hl === 'Select area', JSON.stringify({ ...s3, hl }));
await p.screenshot({ path: join(SHOTS, '3_after_remove_area.png') });

// snips kept with + on the bar, Note (n), then Select area: it sets the main picture (one drag, back to the note), the
// kept snips stay added pictures, and + Add area shows (Hafiz 10 Dec: "the select area here adds image area instead of
// main area but there is no add area button")
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
await p.evaluate(async () => { await fetch('/api/feedback/kept', { method: 'DELETE' }); await window.R360Feedback.loadKept(); });
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-add');
await drag(200, 200, 600, 500); await p.waitForFunction(async () => (await (await fetch('/api/feedback/kept')).json()).kept.length === 1);
await p.click('.fb-bar .fb-notego'); await p.waitForSelector('.fb-card .fb-note');
await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length === 1);
await p.fill('.fb-card .fb-note', 'Kept one, then the main one.');
const plusKept = await p.evaluate(() => { const a = document.querySelector('.fb-card .fb-plus'); return !!a && !a.hidden; });
check('Note with a kept snip and no main picture: + Add area shown beside Select area', plusKept);
await p.click('.fb-card .fb-more .fb-retake'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(800, 300, 1400, 700);
const back = await p.waitForSelector('.fb-card .fb-note', { timeout: 5000 }).then(() => true).catch(() => false);
await p.waitForTimeout(500);
const s4 = back ? await state() : null, k4 = await p.evaluate(async () => (await (await fetch('/api/feedback/kept')).json()).kept.length);
const plus4 = back && await p.evaluate(() => { const a = document.querySelector('.fb-card .fb-plus'); return !!a && !a.hidden; });
await p.screenshot({ path: join(SHOTS, '4_select_area_with_kept.png') });
check('kept snips, Note, Select area: the drag is the main picture (not kept), back in the note, + Add area shown', back && s4.pic > 0 && s4.extras === 1 && s4.note === 'Kept one, then the main one.' && k4 === 1 && plus4, JSON.stringify({ back, s4, kept: k4, plus4 }));
await p.evaluate(async () => { await fetch('/api/feedback/kept', { method: 'DELETE' }); await window.R360Feedback.loadKept(); });
await p.keyboard.press('Escape');
check('no page errors', !errs.length, errs.join(' | '));
await b.close();
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
