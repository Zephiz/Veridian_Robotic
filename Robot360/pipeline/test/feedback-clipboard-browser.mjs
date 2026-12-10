// Browser check of a copied picture straight into Feedback (feedback d662, 10 Dec: "if the user has images in their
// clipboard, give users the option to immediately use that image in the feedback rather than requiring another snippet
// of the screen"). With the clipboard allowed: the paste button shows on the marking bar (left of Snip, a dot) only
// while a picture is copied; pressing it, Ctrl+V or a drop opens the note with that picture as its own (highlighter,
// caption), and it is sent as the item's picture. Sends notes: point the viewer at a scratch data folder.
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   node test/feedback-clipboard-browser.mjs [--viewer URL] --dir <its feedback folder> [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/', DIR = opt('--dir') ? resolve(opt('--dir')) : null;
if (!DIR) { console.error('usage: feedback-clipboard-browser.mjs [--viewer URL] --dir <the viewer\'s feedback folder> [--shots <folder>]'); process.exit(2); }
const SHOTS = resolve(opt('--shots') || 'feedback-clipboard-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const items = () => new Set(readdirSync(DIR).filter(n => /^fb-\d{8}-\d{6}-[a-z0-9]{4}\.json$/.test(n)));
const b = await playwright.chromium.launch(), errs = [];
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(VIEWER).origin });
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 30000 });
await p.evaluate(() => __viewer.pv.pause()); await p.waitForTimeout(400);
const copy = what => p.evaluate(async what => {
  if (what === 'text') return navigator.clipboard.writeText('just words');
  const c = document.createElement('canvas'); c.width = 400; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, 400, 240); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.fillText('copied', 110, 135);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}, what);
const open = async () => { await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.waitForTimeout(500); };
const shut = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(200); };

await copy('text'); await open();
check('nothing copied (only text): no pill', await p.$eval('.fb-clippill', e => e.hidden));
await shut();
await copy('image'); await open();
await p.waitForSelector('.fb-clippill.fb-has', { timeout: 4000 }).catch(() => { });
const bar = await p.evaluate(() => { const e = document.querySelector('.fb-clippill'), r = e.getBoundingClientRect(), br = document.querySelector('.fb-bar').getBoundingClientRect(), im = e.querySelector('.fb-clipthumb');
  return { shown: !e.hidden, has: e.classList.contains('fb-has'), below: r.top >= br.bottom, thumb: !!im && im.naturalWidth === 400, text: e.textContent, hint: document.querySelector('.fb-hint').textContent }; });
await p.screenshot({ path: join(SHOTS, '1_bar_with_paste.png'), clip: { x: 500, y: 0, width: 600, height: 150 } });
check('a picture copied: a pill under the bar with its preview', bar.shown && bar.has && bar.below && bar.thumb && /Use copied picture/.test(bar.text) && /Ctrl\+V/.test(bar.hint), JSON.stringify(bar));
await p.click('.fb-clippill'); await p.waitForSelector('.fb-card .fb-note');
const f = await p.evaluate(() => { const im = document.querySelector('.fb-card .fb-prev'); return { w: im && im.naturalWidth, h: im && im.naturalHeight, ink: !!document.querySelector('.fb-card .fb-ink') }; });
check('pressed: the note opens with the copied picture as its own (highlighter on it)', f.w === 400 && f.h === 240 && f.ink, JSON.stringify(f));
await p.fill('.fb-card .fb-note', 'From the clipboard.');
await p.screenshot({ path: join(SHOTS, '2_note_with_copied_picture.png') });
const before = items();
await p.click('.fb-card .fb-send'); await p.waitForSelector('.fb-thanks');
const n = [...items()].find(x => !before.has(x)), it = n && JSON.parse(readFileSync(join(DIR, n), 'utf8'));
check('sent: the copied picture is the item\'s picture', it && it.image && it.context.region && it.context.region.pasted === 'clipboard' && !it.attachments.length, it && JSON.stringify(it.context.region));
await p.click('.fb-card .fb-foot .fb-prim');
// Note without a snip (the left-most button)
await open();
check('Note: the left-most button on the bar', await p.evaluate(() => document.querySelector('.fb-bar').firstElementChild.classList.contains('fb-plain')));
await p.click('.fb-bar .fb-plain'); await p.waitForSelector('.fb-card .fb-note');
const pl = await p.evaluate(() => ({ pic: !!document.querySelector('.fb-card .fb-prev'), noshot: !!document.querySelector('.fb-card .fb-noshot'), plus: (e => !!e && !e.hidden)(document.querySelector('.fb-card .fb-plus')), select: (e => !!e && !e.hidden)(document.querySelector('.fb-card .fb-more .fb-retake')), paste: !!document.querySelector('.fb-card .fb-pastehint') }));
check('Note: no picture (no warning); Select area and paste there, + Add area hidden until a picture', !pl.pic && !pl.noshot && !pl.plus && pl.select && pl.paste, JSON.stringify(pl));
await p.fill('.fb-card .fb-note', 'No picture needed.');
const before2 = items();
await p.click('.fb-card .fb-send'); await p.waitForSelector('.fb-thanks');
const n2 = [...items()].find(x => !before2.has(x)), it2 = n2 && JSON.parse(readFileSync(join(DIR, n2), 'utf8'));
check('Note: sent with no picture', it2 && !it2.image && it2.context.region && it2.context.region.none, it2 && it2.id);
await p.click('.fb-card .fb-foot .fb-prim');
// Ctrl+V on the marking bar
await open();
await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 300, 200);
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
  document.querySelector('.fb-ov').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
await p.waitForSelector('.fb-card .fb-note', { timeout: 5000 }).catch(() => { });
check('Ctrl+V while marking: the note opens with that picture', await p.evaluate(() => { const im = document.querySelector('.fb-card .fb-prev'); return !!im && im.naturalWidth === 300; }));
await shut();
check('no page errors', !errs.length, errs.join(' | '));
await b.close();
const bad = res.filter(x => !x).length;
console.log(bad ? `${bad} of ${res.length} checks FAILED` : `all ${res.length} PASS`);
process.exit(bad ? 1 : 0);
