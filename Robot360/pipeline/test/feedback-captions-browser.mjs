// Browser check of captions on Feedback pictures and the details kept with each snip (Hafiz 10 Dec: "attaching captions
// to the images" for changes across places; with each snip, kept but not shown: the page as it was (view, 360 / Cloud,
// open menus), the code version, the screen and device, the browser's last errors).
// Keeps two snips with + (one with a menu open, one after a console error), captions them in the tray, writes the note
// (the captions come along, editable), sends it, then checks the saved item, Sent earlier and Edit. Sends notes: point
// the viewer at a scratch data folder, never Robot360_Data.
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   node test/feedback-captions-browser.mjs [--viewer URL] --dir <its feedback folder> [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/', DIR = opt('--dir') ? resolve(opt('--dir')) : null;
if (!DIR) { console.error('usage: feedback-captions-browser.mjs [--viewer URL] --dir <the viewer\'s feedback folder> [--shots <folder>]'); process.exit(2); }
const SHOTS = resolve(opt('--shots') || 'feedback-captions-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const items = () => readdirSync(DIR).filter(n => /^fb-\d{8}-\d{6}-[a-z0-9]{4}\.json$/.test(n));
const b = await playwright.chromium.launch(), errs = [];
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
p.on('pageerror', e => errs.push(e.message));
await p.request.delete(new URL('api/feedback/kept', VIEWER).href);
await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 30000 });
await p.evaluate(() => __viewer.pv.pause()); await p.waitForTimeout(500);

// snip 1: with the Display menu open
await p.click('#dispBtn'); await p.waitForTimeout(300);
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
await p.click('.fb-bar .fb-add'); await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-tray .fb-kept');
await p.fill('.fb-tray .fb-kept:nth-child(1) .fb-cap', 'Display menu: brightness slider too short');
await p.waitForTimeout(700); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// snip 2: after a console error, another moment and view
await p.keyboard.press('Escape');
await p.evaluate(() => { console.error('test error for feedback', { code: 42 }); __viewer.seekFrame(30); });
await p.waitForTimeout(800);
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
const box = { x: 500, y: 250, w: 400, h: 260 };
await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x + box.w, box.y + box.h, { steps: 6 }); await p.mouse.up();
await p.waitForSelector('.fb-tray .fb-kept:nth-child(2)');
await p.fill('.fb-tray .fb-kept:nth-child(2) .fb-cap', 'Red wall: label should read Stop 3');
await p.waitForTimeout(700);
await p.screenshot({ path: join(SHOTS, '1_tray_captions.png'), clip: { x: 300, y: 0, width: 1000, height: 260 } });
const kept = await (await p.request.get(new URL('api/feedback/kept', VIEWER).href)).json();
const [k1, k2] = kept.kept;
check('tray: each kept snip keeps its caption', k1 && k2 && k1.caption === 'Display menu: brightness slider too short' && k2.caption === 'Red wall: label should read Stop 3', kept.kept.map(k => k.caption).join(' | '));
check('snip 1: the page as it was (360, view, open menu, device, window)', k1.context && k1.context.mode === '360' && k1.context.view && k1.context.device === 'desktop' && k1.context.window.w === 1600 && k1.context.open.some(o => /tl-menu.*Display/.test(o)), JSON.stringify({ mode: k1.context.mode, open: k1.context.open, device: k1.context.device }));
check('snip 2: another moment, the console error, the code version', k2.context.frame === 30 && k2.context.errors.some(e => /test error for feedback/.test(e.msg) && e.kind === 'console') && k2.context.code && k2.context.code.commit, `frame ${k2.context.frame}, ${k2.context.errors.length} error(s), code ${k2.context.code && k2.context.code.commit}`);

// the note: the captions come along and can be changed
await p.click('.fb-bar .fb-notego'); await p.waitForSelector('.fb-card .fb-extra .fb-cap');
await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-extra').length === 2);
const caps = await p.$$eval('.fb-card .fb-extra .fb-cap', l => l.map(i => i.value));
check('note box: each picture with its caption', caps[0] === 'Display menu: brightness slider too short' && caps[1] === 'Red wall: label should read Stop 3', caps.join(' | '));
check('note box: none of the details shown', await p.evaluate(() => !/desktop|errors|tl-menu/.test(document.querySelector('.fb-card').innerText)));
await p.fill('.fb-card .fb-extra:nth-child(2) .fb-cap', 'Red wall: the label should read Stop 3');
await p.fill('.fb-card .fb-note', 'Two changes in different places, one per picture.');
await p.screenshot({ path: join(SHOTS, '2_note_with_captions.png') });
const before = new Set(items());
await p.click('.fb-send'); await p.waitForSelector('.fb-thanks');
const id = items().find(n => !before.has(n)).replace('.json', '');
const it = JSON.parse(readFileSync(join(DIR, id + '.json'), 'utf8'));
const P = it.attachments.map(a => it.pictures[a]);
check('saved: each picture with its caption', P[0].caption === 'Display menu: brightness slider too short' && P[1].caption === 'Red wall: the label should read Stop 3', P.map(x => x.caption).join(' | '));
check('saved: each picture with its own page state, errors and code', P[0].context && P[0].context.open.length && P[1].context.frame === 30 && P[1].context.errors.length && P[1].context.code.commit, `${P[0].context.where} | ${P[1].context.where}`);
check('saved: the item itself has the device and the last errors too', it.context.device === 'desktop' && Array.isArray(it.context.errors) && !(it.context.added || []).some(a => a.context), `${it.context.errors.length} error(s)`);

// Sent earlier: captions under the pictures; Edit: change one
await p.click('.fb-foot .fb-prim'); await p.waitForTimeout(200);
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-earlier');
await p.waitForSelector(`.fb-item[data-id="${id}"]`); await p.click(`.fb-item[data-id="${id}"]`); await p.waitForSelector('.fb-detail .fb-dcap');
const shown = await p.$$eval('.fb-detail .fb-dcap', l => l.map(e => e.textContent));
check('Sent earlier: the captions under the pictures', shown.length === 2 && shown[1] === 'Red wall: the label should read Stop 3', shown.join(' | '));
await p.screenshot({ path: join(SHOTS, '3_sent_earlier_captions.png') });
await p.click('.fb-detail .fb-edit'); await p.waitForSelector('.fb-editing .fb-cap');
await p.fill('.fb-editing .fb-extra:nth-child(1) .fb-cap', 'Display menu: make the brightness slider longer');
await p.click('.fb-editing .fb-save'); await p.waitForSelector('.fb-detail .fb-dcap');
const it2 = JSON.parse(readFileSync(join(DIR, id + '.json'), 'utf8'));
check('Edit: a caption changed, the other and the details kept', it2.pictures[it2.attachments[0]].caption === 'Display menu: make the brightness slider longer' && it2.pictures[it2.attachments[1]].caption === 'Red wall: the label should read Stop 3' && it2.pictures[it2.attachments[0]].context);
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');

// the marked picture gets a caption when there are more pictures
await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
await p.click('.fb-bar .fb-add'); await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-tray .fb-kept');
await p.click('.fb-bar .fb-snip');
await p.mouse.move(400, 300); await p.mouse.down(); await p.mouse.move(800, 600, { steps: 5 }); await p.mouse.up();
await p.waitForSelector('.fb-card .fb-maincap'); await p.waitForFunction(() => document.querySelectorAll('.fb-card .fb-extra').length === 1);
const mainShown = await p.evaluate(() => !document.querySelector('.fb-maincap').hidden);
await p.fill('.fb-maincap', 'Here: the floor is too dark'); await p.fill('.fb-card .fb-note', 'Main picture caption check');
const before2 = new Set(items()); await p.click('.fb-send'); await p.waitForSelector('.fb-thanks');
const it3 = JSON.parse(readFileSync(join(DIR, items().find(n => !before2.has(n))), 'utf8'));
check('the marked picture: a caption when the note has more pictures', mainShown && it3.imageCaption === 'Here: the floor is too dark', it3.imageCaption);
await ctx.close();
console.log('errors:', errs.join(' | ') || 'none');
console.log(`${res.filter(Boolean).length} of ${res.length} checks passed. Screenshots: ${SHOTS}`);
await b.close(); process.exit(res.every(Boolean) && !errs.length ? 0 : 1);
