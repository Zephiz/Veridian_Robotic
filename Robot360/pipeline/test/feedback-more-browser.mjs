// Browser check of four Feedback box additions (Hafiz 10 Dec):
//  1. paste a picture (Ctrl+V, e.g. from a snipping tool) or drop one on the box: it is added like an attached image
//  2. shapes in the highlighter, as in a snipping tool: box, ring, arrow, line (beside the pen colours)
//  3. the Feedback button still works while the box is open: feedback on the box itself (a second box; the first comes
//     back as it was)
//  4. "+ Snip" in the box header: snip another part of the screen for the same note (added like an attached image)
// Sends notes: point the viewer at a scratch data folder, never Robot360_Data.
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   node test/feedback-more-browser.mjs [--viewer URL] --dir <its feedback folder> [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/', DIR = opt('--dir') ? resolve(opt('--dir')) : null;
if (!DIR) { console.error('usage: feedback-more-browser.mjs [--viewer URL] --dir <the viewer\'s feedback folder> [--shots <folder>]'); process.exit(2); }
const SHOTS = resolve(opt('--shots') || 'feedback-more-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const items = () => new Set(readdirSync(DIR).filter(n => /^fb-\d{8}-\d{6}-[a-z0-9]{4}\.json$/.test(n)));
const newItem = before => { const n = [...items()].find(x => !before.has(x)); return n ? JSON.parse(readFileSync(join(DIR, n), 'utf8')) : null; };
const b = await playwright.chromium.launch(), errs = [];
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(e.message));
await p.request.delete(new URL('api/feedback/kept', VIEWER).href);
await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 30000 });
await p.evaluate(() => __viewer.pv.pause()); await p.waitForTimeout(500);
const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 6 }); await p.mouse.up(); };
const nExtras = () => p.$$eval('.fb-card .fb-body > .fb-extras .fb-extra', l => l.length);

// open the box on a marked part
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
await drag(400, 200, 1000, 560); await p.waitForSelector('.fb-card .fb-note');
await p.fill('.fb-card .fb-note', 'Four things in one note.');

// 2. shapes
const tools = await p.$$eval('.fb-inktools .fb-shape', l => l.map(e => e.dataset.shape));
check('shapes: pen, box, ring, arrow, line beside the colours', tools.join(',') === 'pen,rect,ellipse,arrow,line', tools.join(','));
const cv = await (await p.$('.fb-ink')).boundingBox();
const at = (fx, fy) => [cv.x + cv.width * fx, cv.y + cv.height * fy];
await p.click('.fb-shape[data-shape=rect]'); await drag(...at(0.15, 0.2), ...at(0.45, 0.6));
await p.click('.fb-pen:nth-child(3)'); await p.click('.fb-shape[data-shape=arrow]'); await drag(...at(0.85, 0.85), ...at(0.55, 0.5));
await p.click('.fb-pen:nth-child(2)'); await p.click('.fb-shape[data-shape=ellipse]'); await drag(...at(0.6, 0.1), ...at(0.9, 0.35));
await p.click('.fb-shape[data-shape=line]'); await p.mouse.click(...at(0.3, 0.9));   // a click alone draws nothing
const inked = await p.evaluate(() => { const c = document.querySelector('.fb-ink'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
check('shapes: box, arrow and ring drawn on the picture', inked > 500 && await p.evaluate(() => !document.querySelector('.fb-inktools button:not(.fb-pen):not(.fb-shape)').disabled), `${inked} px inked`);
await p.click('.fb-shape[data-shape=pen]');

// 4. + Snip in the header
check('+ Add area (was + Snip): in the Add pictures row, beside Attach image (Hafiz 10 Dec: moved out of the header)', await p.evaluate(() => { const m = document.querySelector('.fb-card .fb-more'); const pl = m && m.querySelector('.fb-plus'), at = m && m.querySelector('.fb-attach'); return pl && at && pl.nextElementSibling === at && /^\+ Add area$/.test(pl.textContent) && !document.querySelector('.fb-card .fb-head .fb-plus'); }));
await p.click('.fb-plus'); await p.waitForSelector('.fb-choose.fb-picking .fb-bar');
const pk = await p.evaluate(() => ({ hint: document.querySelector('.fb-hint').textContent, add: document.querySelector('.fb-bar .fb-add').hidden }));
await p.screenshot({ path: join(SHOTS, '2_plus_snip_drag.png') });
await p.keyboard.press('Escape'); await p.waitForSelector('.fb-card .fb-note');
check('+ Snip: Esc goes back to the note, nothing added, note kept', await nExtras() === 0 && await p.inputValue('.fb-card .fb-note') === 'Four things in one note.' && /another part/.test(pk.hint) && pk.add, pk.hint);
await p.click('.fb-plus'); await p.waitForSelector('.fb-choose.fb-picking');
await drag(1100, 300, 1450, 600); await p.waitForSelector('.fb-card .fb-note');
await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length === 1);
check('+ Snip: the new snip is added like an attached image, the note and marks stay', await p.inputValue('.fb-card .fb-note') === 'Four things in one note.' && await p.evaluate(() => { const c = document.querySelector('.fb-ink'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }) && await p.$eval('.fb-card .fb-extra .fb-extra-from', e => e.textContent).catch(() => '') !== '');

// + Add area keeps its area like + on the bar (Hafiz 10 Dec: "the add area doesnt increase this count and when u click
// hide and in draft, it wasnt save, they are the same feature"): one list on this PC, the count on Feedback, kept after Hide
const keptN = () => p.evaluate(async () => (await (await fetch('/api/feedback/kept')).json()).kept.length);
await p.waitForFunction(() => { const b = document.querySelector('#fbBtn .fb-btnbadge'); return b && b.textContent === '1'; }, null, { timeout: 5000 }).catch(() => { });
check('+ Add area: kept like a + snip (kept list 1, count 1 on the Feedback button)', await keptN() === 1 && await p.evaluate(() => (document.querySelector('#fbBtn .fb-btnbadge') || {}).textContent === '1'));
await p.click('.fb-card .fb-hide'); await p.waitForFunction(() => !document.querySelector('.fb-card'));
await p.screenshot({ path: join(SHOTS, '2b_hidden_with_area.png') });
await p.click('#fbBtn'); await p.waitForSelector('.fb-card .fb-note');
check('+ Add area: still there after Hide and carry on (and still kept on this PC)', await nExtras() === 1 && await p.inputValue('.fb-card .fb-note') === 'Four things in one note.' && await keptN() === 1);

// ↺ on the added area (Hafiz 10 Dec: "the same reselect icon to the add area image so that we keep the caption but can
// change only that specific image")
await p.fill('.fb-card .fb-body > .fb-extras .fb-extra .fb-cap', 'Keep this caption');
const src0 = await p.$eval('.fb-card .fb-body > .fb-extras .fb-extra img', i => i.src);
await p.click('.fb-card .fb-extras .fb-extra .fb-extra-re'); await p.waitForSelector('.fb-choose.fb-picking');
await drag(200, 250, 600, 500); await p.waitForSelector('.fb-card .fb-note');
await p.waitForFunction(s => { const i = document.querySelector('.fb-card .fb-body > .fb-extras .fb-extra img'); return i && i.src !== s; }, src0, { timeout: 5000 }).catch(() => { });
await p.waitForTimeout(900);
const re1 = await p.evaluate(async s => { const i = document.querySelector('.fb-card .fb-body > .fb-extras .fb-extra img'); const k = (await (await fetch('/api/feedback/kept')).json()).kept;
  return { changed: !!i && i.src !== s, cap: document.querySelector('.fb-card .fb-body > .fb-extras .fb-extra .fb-cap').value, n: document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length, kept: k.length, keptCap: k[0] && k[0].caption }; }, src0);
await p.screenshot({ path: join(SHOTS, '2c_reselect_added_area.png') });
check('↺ on an added area: only that picture taken again, its caption kept (here and in the kept list)', re1.changed && re1.cap === 'Keep this caption' && re1.n === 1 && re1.kept === 1 && re1.keptCap === 'Keep this caption', JSON.stringify(re1));

// click an added picture: it opens large, with its caption; Esc closes only that (the note stays open)
await p.click('.fb-card .fb-body > .fb-extras .fb-extra img'); await p.waitForSelector('.fb-lb .fb-lb-img');
await p.waitForFunction(() => document.querySelector('.fb-lb .fb-lb-img').getBoundingClientRect().width > 1000, null, { timeout: 3000 }).catch(() => { });
const lb1 = await p.evaluate(() => { const i = document.querySelector('.fb-lb .fb-lb-img'), r = i.getBoundingClientRect(); const f = document.getElementById('fbBtnBox'); return { w: Math.round(r.width), cap: document.querySelector('.fb-lb .fb-lb-cap').textContent, floatShown: !!f && getComputedStyle(f).display !== 'none' }; });
await p.screenshot({ path: join(SHOTS, '2d_added_area_large.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('click an added picture: shown large (fills the screen) with its caption, Esc closes only that', lb1.w > 1000 && /Keep this caption/.test(lb1.cap) && !lb1.floatShown && await p.evaluate(() => getComputedStyle(document.getElementById('fbBtnBox')).display !== 'none') && !(await p.$('.fb-lb')) && await p.inputValue('.fb-card .fb-note') === 'Four things in one note.', JSON.stringify(lb1));

// 1. paste and drop
const putFile = async (how) => p.evaluate(async how => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = how === 'paste' ? '#3a7' : '#a37'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText(how, 40, 110);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
  const t = document.querySelector('.fb-card .fb-note');
  if (how === 'paste') t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  else { const card = document.querySelector('.fb-card'); card.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); card.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }
}, how);
await putFile('paste'); await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length === 2, null, { timeout: 5000 }).catch(() => { });
check('paste: Ctrl+V with a picture adds it (the note text stays)', await nExtras() === 2 && await p.inputValue('.fb-card .fb-note') === 'Four things in one note.');
await putFile('drop'); await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length === 3, null, { timeout: 5000 }).catch(() => { });
check('drop: a picture dropped on the box is added', await nExtras() === 3);
// pasted and dropped pictures wait in the kept list too (Hafiz 10 Dec: "the attach image doesnt show" in the bar's kept snips)
await p.waitForFunction(async () => (await (await fetch('/api/feedback/kept')).json()).kept.length === 3, null, { timeout: 5000 }).catch(() => { });
const kk = await p.evaluate(async () => ({ from: (await (await fetch('/api/feedback/kept')).json()).kept.map(k => k.from), badge: (document.querySelector('#fbBtn .fb-btnbadge') || {}).textContent }));
check('pasted and dropped pictures kept like areas (kept list 3, count 3 on Feedback)', kk.from.join(',') === 'snip,pasted,dropped' && kk.badge === '3', JSON.stringify(kk));
// ↺ on a dropped picture (Hafiz 10 Dec: "there is no redo button for attach"): another file in its place, caption kept
await p.fill('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(3) .fb-cap', 'Dropped caption');
const src2 = await p.$eval('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(3) img', i => i.src);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8Dwn4EIwDiqEF8hAADk8AX7Gmq3tgAAAABJRU5ErkJggg==', 'base64');
const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(3) .fb-extra-re')]);
await fc.setFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: png });
await p.waitForFunction(s => { const i = document.querySelector('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(3) img'); return i && i.src !== s; }, src2, { timeout: 5000 }).catch(() => { });
await p.waitForTimeout(900);
const rp = await p.evaluate(async s => { const k = (await (await fetch('/api/feedback/kept')).json()).kept; const el = document.querySelector('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(3)');
  return { changed: el.querySelector('img').src !== s, cap: el.querySelector('.fb-cap').value, n: document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length, kept: k.map(x => x.from + ':' + (x.name || '') + ':' + (x.caption || '')) }; }, src2);
check('↺ on a dropped picture: another file in its place, caption and place kept (here and in the kept list)', rp.changed && rp.cap === 'Dropped caption' && rp.n === 3 && rp.kept.length === 3 && rp.kept.includes('file:replacement.png:Dropped caption'), JSON.stringify(rp));
await p.evaluate(() => { const t = document.querySelector('.fb-card .fb-note'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
await p.keyboard.insertText(' Text still pastes.');
check('paste: text still goes in the note', /Text still pastes\.$/.test(await p.inputValue('.fb-card .fb-note')));
await p.fill('.fb-card .fb-body > .fb-extras .fb-extra:nth-child(1) .fb-cap', 'Second place, from + Snip');
await p.screenshot({ path: join(SHOTS, '1_note_shapes_plus_paste.png') });

// 3. Feedback on the Feedback box
const fl = await p.evaluate(() => { const f = document.getElementById('fbBtnBox'), r = f && f.getBoundingClientRect(), o = document.getElementById('fbBtn').getBoundingClientRect(), top = f && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return f && { same: Math.abs(r.left - o.left) < 2 && Math.abs(r.top - o.top) < 2, onTop: top === f || f.contains(top) }; });
check('box open: the Feedback button is still there and can be pressed', fl && fl.same && fl.onTop, JSON.stringify(fl));
await p.click('#fbBtnBox'); await p.waitForSelector('.fb-choose .fb-bar');
const nested = await p.evaluate(() => ({ add: document.querySelector('.fb-bar .fb-add').hidden, pic: document.querySelector('.fb-shot').naturalWidth, float: !!document.getElementById('fbBtnBox') }));
await p.screenshot({ path: join(SHOTS, '3_feedback_on_box_marking.png') });
await drag(500, 120, 1100, 800); await p.waitForSelector('.fb-card .fb-note');
const nb = await p.evaluate(() => ({ where: document.querySelector('.fb-card .fb-where').textContent, hide: document.querySelector('.fb-card .fb-hide').hidden, extras: document.querySelectorAll('.fb-card .fb-body > .fb-extras .fb-extra').length }));
check('second box: plain (no +, no kept snips, no Hide), says it is about the box', nested.add && !nested.float && nb.hide && nb.extras === 0 && /^Feedback box \(the note box\)/.test(nb.where), nb.where);
await p.fill('.fb-card .fb-note', 'The + Snip button could be bigger.');
await p.screenshot({ path: join(SHOTS, '4_feedback_on_box_note.png') });
let before = items();
await p.click('.fb-card .fb-send'); await p.waitForSelector('.fb-thanks');
const it2 = newItem(before);
check('second box: sent, its picture shows the first box', it2 && it2.context.feedbackBox === 'the note box' && it2.image, it2 && it2.id);
await p.click('.fb-card .fb-foot .fb-prim'); await p.waitForSelector('.fb-card .fb-note');
check('closing it brings the first box back as it was', await p.inputValue('.fb-card .fb-note') === 'Four things in one note. Text still pastes.' && await nExtras() === 3 && await p.evaluate(() => !!document.getElementById('fbBtnBox')));

// send the first note
before = items();
await p.click('.fb-card .fb-send'); await p.waitForSelector('.fb-thanks');
const it1 = newItem(before);
const pics1 = it1 ? it1.attachments.map(a => it1.pictures[a] || {}) : [];
check('sent: 3 added pictures (+ snip, pasted, dropped then replaced), the shapes counted', it1 && it1.attachments.length === 3 && pics1[0].from === 'snip' && pics1[0].caption === 'Second place, from + Snip' && pics1[1].from === 'pasted' && pics1[2].from === 'file'
  && it1.context.marks && it1.context.marks.rect === 1 && it1.context.marks.arrow === 1 && it1.context.marks.ellipse === 1 && !it1.context.marks.line, it1 && JSON.stringify({ from: pics1.map(x => x.from), marks: it1.context.marks }));
check('sent: the kept list is empty again (the area went with the note)', await keptN() === 0);
await p.click('.fb-card .fb-foot .fb-prim');

// paste in Edit (Sent earlier)
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose'); await p.click('.fb-bar .fb-earlier');
await p.click(`.fb-earliercard .fb-item[data-id="${it1.id}"]`); await p.click('.fb-detail .fb-edit'); await p.waitForSelector('.fb-editing .fb-editnote');
await p.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 200; c.height = 120; c.getContext('2d').fillRect(0, 0, 200, 120);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
  document.querySelector('.fb-editing .fb-editnote').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await p.waitForFunction(() => document.querySelectorAll('.fb-editpics .fb-new').length === 1, null, { timeout: 5000 }).catch(() => { });
check('edit: a pasted picture is added to the sent item', await p.$$eval('.fb-editpics .fb-new', l => l.length) === 1);
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');

check('no page errors', !errs.length, errs.join(' | '));
await b.close();
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
