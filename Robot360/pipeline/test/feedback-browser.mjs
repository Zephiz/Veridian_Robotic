// Browser check of the Feedback button (feedback.js + feedback-store.mjs) on a running viewer, and optionally the
// site viewer and the wizard. It SENDS feedback, so point the server at a scratch data folder (never Robot360_Data):
//   ROBOT360_DATA=<scratch data> node Robot360/pipeline/viewer-template/serve.mjs --session <run>   (another window)
//   node Robot360/pipeline/test/feedback-browser.mjs http://127.0.0.1:8360/ --dir <scratch data>/feedback --shots <folder>
//        [--site http://127.0.0.1:8370/] [--wizard http://127.0.0.1:5173/]
// Checks: the button is small and out of the way (top left; phone: last in the rail); the screen picture is not blank (360 and point cloud: the WebGL views are
// redrawn for it); drag a box -> the note box with the cropped picture; Send saves <id>.json + .jpg with the run,
// video time, mode, view and a link back; "Sent earlier" shows it, and the answer once "robot360 feedback answer"
// wrote one; Esc cancels; phone portrait (sheet from the bottom) and tablet. Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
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
const SHOTS = resolve(opt('--shots') || 'feedback-shots'); mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(40)} ${detail}`); };
const cli = (...a) => execFileSync(process.execPath, [join(HERE, '..', 'feedback.mjs'), ...a, '--dir', DIR], { encoding: 'utf8' });
const items = () => existsSync(DIR) ? readdirSync(DIR).filter(n => /^fb-\d{8}-\d{6}-[a-z0-9]{4}\.json$/.test(n)).sort() : [];

const browser = await playwright.chromium.launch();
let errs = [];
async function open(url, viewport, extra = {}, ready = () => window.__viewer && window.__viewer.pv.readyState >= 2) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(url);
  await page.waitForFunction(ready, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { ctx, page, errors };
}
// how much is on the picture: share of pixels that are not near-black / not one flat colour, in a box (0-1 of the picture)
const busy = (page, sel, box = [0.25, 0.25, 0.75, 0.75]) => page.evaluate(async ([sel, box]) => {
  const im = document.querySelector(sel); if (!im) return -1; if (!im.complete) await im.decode().catch(() => { });
  const c = document.createElement('canvas'); c.width = 200; c.height = 100; const g = c.getContext('2d');
  g.drawImage(im, box[0] * im.naturalWidth, box[1] * im.naturalHeight, (box[2] - box[0]) * im.naturalWidth, (box[3] - box[1]) * im.naturalHeight, 0, 0, 200, 100);
  const d = g.getImageData(0, 0, 200, 100).data; let lit = 0, sum = 0, sum2 = 0;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v > 20) lit++; sum += v; sum2 += v * v; }
  const n = d.length / 4, sd = Math.sqrt(sum2 / n - (sum / n) ** 2); return lit / n * (sd > 6 ? 1 : 0);
}, [sel, box]);
// how close the page's own picture is to a real screenshot of the same screen: mean difference per colour (0-255),
// on a 160 x 90 grid, overall and in the worst of 4 x 4 tiles (a panel drawn without its content shows up there)
const likeness = (page, sel, png) => page.evaluate(async ([sel, b64]) => {
  const a = document.querySelector(sel), b = new Image(); b.src = 'data:image/png;base64,' + b64; await b.decode(); if (!a.complete) await a.decode();
  const px = im => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 160, 90); return g.getImageData(0, 0, 160, 90).data; };
  const A = px(a), B = px(b), tiles = new Array(16).fill(0); let sum = 0;
  for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) { const i = 4 * (y * 160 + x), d = (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3; sum += d; tiles[Math.floor(y / 22.5) * 4 + Math.floor(x / 40)] += d; }
  return { mean: sum / (160 * 90), worst: Math.max(...tiles) / (40 * 22.5) };
}, [sel, png.toString('base64')]);
async function drag(page, x0, y0, x1, y1) { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); }
async function send(page, note, kind) {
  if (kind) await page.click(`.fb-kind:text-is("${kind}")`);
  await page.fill('.fb-note', note);
  const before = items().length;
  await page.click('.fb-send');
  await page.waitForSelector('.fb-thanks', { timeout: 15000 });
  const after = items(); return after.length > before ? JSON.parse(readFileSync(join(DIR, after.at(-1)), 'utf8')) : null;
}

try {
  // ---------------- desktop: 360 view, drag a box, send ----------------
  const { ctx, page, errors } = await open(BASE, { width: 1600, height: 900 });
  await page.evaluate(() => { const V = window.__viewer; V.pv.pause(); V.seekTime(V.pv.duration * 0.5); });
  await page.waitForFunction(() => !window.__viewer.pv.seeking); await page.waitForTimeout(800);
  const corner = await page.evaluate(() => { const b = document.getElementById('fbBtn'), r = b.getBoundingClientRect(), rail = document.getElementById('lyRail').getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, apart: r.left > rail.right || r.bottom < rail.top, inBar: document.getElementById('bar').contains(b) }; });
  const back = await page.evaluate(() => { const a = document.getElementById('lySite'), f = document.getElementById('fbBtn'); if (!a) return null; const r = a.getBoundingClientRect(), q = f.getBoundingClientRect();
    return { first: r.right <= q.left && Math.abs((r.top + r.bottom) / 2 - (q.top + q.bottom) / 2) < 3, text: a.textContent, name: document.querySelector('.ly-sitename').textContent, railSite: document.getElementById('lyRuns').getClientRects().length }; });
  if (back) check('"‹ Site" top left, before Feedback', back.first && back.text === '‹ Site' && back.railSite === 0, `${back.text} ${back.name}; rail button hidden on a desktop`);
  check('Feedback button: small, top left, apart', corner.x < 400 && corner.y < 20 && corner.h <= 30 && corner.apart && !corner.inBar, `${Math.round(corner.w)} x ${Math.round(corner.h)} at ${Math.round(corner.x)},${Math.round(corner.y)}`);
  const real = await page.screenshot({ path: join(SHOTS, '1_viewer_button.png') });
  await page.click('#fbBtn');
  await page.waitForSelector('.fb-choose .fb-shot');
  const b360 = await busy(page, '.fb-shot');
  check('screen picture: 360 view is not blank', b360 > 0.3, `${(b360 * 100).toFixed(0)}% of the middle has picture`);
  const lk = await likeness(page, '.fb-shot', real);
  check('screen picture looks like the screen', lk.mean < 8 && lk.worst < 20, `mean difference ${lk.mean.toFixed(1)}, worst tile ${lk.worst.toFixed(1)} (of 255)`);
  await page.waitForTimeout(200);
  await drag(page, 500, 220, 1150, 640);
  await page.screenshot({ path: join(SHOTS, '2_box_drawn.png') });   // (the note box is already up: the picture shows it)
  await page.waitForSelector('.fb-card .fb-prev');
  const prev = await page.evaluate(() => { const i = document.querySelector('.fb-prev'); return { w: i.naturalWidth, h: i.naturalHeight }; });
  check('cropped picture in the note box', Math.abs(prev.w / prev.h - 650 / 420) < 0.05, `${prev.w} x ${prev.h} (box 650 x 420)`);
  // the highlighter: two lines, Undo takes one back
  const ink = await page.evaluate(() => { const r = document.querySelector('.fb-ink').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await drag(page, ink.x + ink.w * 0.2, ink.y + ink.h * 0.5, ink.x + ink.w * 0.8, ink.y + ink.h * 0.55);
  await drag(page, ink.x + ink.w * 0.3, ink.y + ink.h * 0.2, ink.x + ink.w * 0.6, ink.y + ink.h * 0.25);
  const undoOn = await page.evaluate(() => !document.querySelector('.fb-inktools .fb-small').disabled);
  await page.click('.fb-inktools .fb-small:text-is("Undo")');
  await page.screenshot({ path: join(SHOTS, '3a_highlighted.png') });
  check('highlighter: draw, Undo', undoOn && (await page.evaluate(() => !document.querySelector('.fb-inktools .fb-small').disabled)), 'two lines drawn, one undone');
  await page.fill('.fb-note', 'The door on the left looks stretched here. Expected straight edges.');
  await page.fill('.fb-name', 'Tester');
  await page.screenshot({ path: join(SHOTS, '3_note_box.png') });
  const it = await (async () => { const before = items().length; await page.click('.fb-send'); await page.waitForSelector('.fb-thanks', { timeout: 15000 }); const a = items(); return a.length > before ? JSON.parse(readFileSync(join(DIR, a.at(-1)), 'utf8')) : null; })();
  check('saved as <id>.json + <id>.jpg', it && existsSync(join(DIR, it.id + '.jpg')), it ? `${it.id}, picture ${(readFileSync(join(DIR, it.id + '.jpg')).length / 1024).toFixed(0)} KB` : 'nothing written');
  const c = it ? it.context : {};
  // the line is in the saved picture: red (the first pen) along the middle (y 50-55 %) and not where the undone line was (y 20-25 %)
  const yellow = it ? await page.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const share = (y0, y1) => { const d = g.getImageData(Math.round(im.width * 0.35), Math.round(im.height * y0), Math.round(im.width * 0.2), Math.max(1, Math.round(im.height * (y1 - y0)))).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 130 && d[i] > d[i + 1] * 1.4 && d[i] > d[i + 2] * 1.6) n++; return n / (d.length / 4); };
    return { mid: share(0.5, 0.55), top: share(0.2, 0.25) }; }, `/api/feedback/${it.id}.jpg`) : { mid: 0, top: 1 };
  check('highlight saved in the picture (red)', yellow.mid > 0.3 && yellow.top < 0.05 && c.highlights === 1, `red ${(yellow.mid * 100).toFixed(0)}% along the line, ${(yellow.top * 100).toFixed(0)}% where the undone one was; highlights ${c.highlights}`);
  check('context: run, moment, mode, view, link', c.run && Number.isFinite(c.frame) && c.mode === '360' && c.view && /#view=/.test(c.link || ''), `${c.where} · link ${String(c.link || '').replace(/^https?:\/\/[^/]+/, '')}`);
  check('context: device and region', c.window && c.window.w === 1600 && c.region && c.region.w === 650 && /Chrom/.test(c.browser || ''), `${c.browser}, ${c.layout}, region ${c.region && c.region.w}x${c.region && c.region.h}`);
  check('server facts: app, host, name typed', it && it.server && it.server.app === '360 viewer' && it.server.host && it.name === 'Tester', it ? `${it.server.app} on ${it.server.host}, code ${it.server.code ? it.server.code.commit : '-'}` : '');
  await page.screenshot({ path: join(SHOTS, '4_sent.png') });
  await page.click('.fb-card .fb-b.fb-prim');   // Close
  check('closed after sending', await page.evaluate(() => !document.querySelector('.fb-ov')));

  // ---------------- the answer shows under "Sent earlier" ----------------
  cli('answer', it.id, 'explained', 'The X5 lenses meet there: straight edges bend a little near the stitch line. Turn the view 20 degrees to see it straight.', '--by', 'test');
  const shown = cli('list', '--all');
  check('robot360 feedback list / answer', shown.includes(it.id) && shown.includes('[explained]'), shown.split('\n')[0]);
  await page.click('#fbBtn'); await page.waitForSelector('.fb-choose');
  await page.click('.fb-bar .fb-whole');   // Whole screen
  await page.waitForSelector('.fb-card');
  await page.click('.fb-link:text-is("Sent earlier")');
  await page.waitForSelector('.fb-item .fb-answer');
  await page.screenshot({ path: join(SHOTS, '5_sent_earlier_answer.png') });
  check('"Sent earlier" shows the answer', await page.evaluate(() => /stitch line/.test(document.querySelector('.fb-item .fb-answer').textContent)));
  await page.keyboard.press('Escape');
  check('Esc cancels', await page.evaluate(() => !document.querySelector('.fb-ov')));
  // keys of the page stay off while the box is open
  await page.click('#fbBtn'); await page.waitForSelector('.fb-choose'); await page.click('.fb-bar .fb-whole'); await page.waitForSelector('.fb-note');
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('fb-note'));   // the note box takes the keys by itself
  const f0 = await page.evaluate(() => window.__viewer.st.frame); await page.keyboard.type('n. ,'); const f1 = await page.evaluate(() => window.__viewer.st.frame);
  check('typing a note does not drive the viewer', f0 === f1 && (await page.inputValue('.fb-note')) === 'n. ,', `frame ${f0} -> ${f1}`);
  await page.keyboard.press('Escape');

  // ---------------- "Sent earlier" at the right of the bar; more pictures with the note (Hafiz 9 Dec) ----------------
  await page.click('#fbBtn'); await page.waitForSelector('.fb-choose');
  const se = await page.evaluate(() => { const bar = document.querySelector('.fb-bar'), e = bar.querySelector('.fb-earlier'); if (!e) return null;
    const r = e.getBoundingClientRect(); return { last: bar.lastElementChild === e, right: Math.max(...[...bar.querySelectorAll('button')].map(b => b.getBoundingClientRect().right)) === r.right }; });
  check('bar: "Sent earlier" right-most', se && se.last && se.right);
  await page.screenshot({ path: join(SHOTS, '13_bar_sent_earlier.png'), clip: { x: 500, y: 0, width: 600, height: 60 } });
  await page.click('.fb-bar .fb-earlier'); await page.waitForSelector('.fb-earliercard .fb-item');
  await page.screenshot({ path: join(SHOTS, '14_sent_earlier_from_bar.png') });
  await page.click('.fb-back'); await page.waitForSelector('.fb-choose .fb-bar');
  check('bar: "Sent earlier" list, Back to marking', true, '14_sent_earlier_from_bar.png');
  await page.click('.fb-bar .fb-whole'); await page.waitForSelector('.fb-note');
  await page.fill('.fb-note', 'Two more pictures: the screen with this box, and one from the device');
  const tw = await page.evaluate(() => { const t = document.querySelector('.fb-twin'), b = document.getElementById('fbBtn'); if (!t) return null; const r = t.getBoundingClientRect(), q = b.getBoundingClientRect();
    return { same: Math.abs(r.left - q.left) < 2 && Math.abs(r.top - q.top) < 2, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === t || t.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
  check('Feedback usable with the note box open', tw && tw.same && tw.top, 'a twin of the button above the box, where the button is');
  const realBox = await page.screenshot();
  await page.click('.fb-twin'); await page.waitForFunction(() => document.querySelectorAll('.fb-extra').length === 1, null, { timeout: 15000 });
  await page.setInputFiles('.fb-file', { name: 'reference.png', mimeType: 'image/png', buffer: readFileSync(join(SHOTS, '1_viewer_button.png')) });
  await page.waitForFunction(() => document.querySelectorAll('.fb-extra').length === 2, null, { timeout: 15000 });
  await page.screenshot({ path: join(SHOTS, '15_added_pictures.png') });
  const box = await page.evaluate(() => { const r = document.querySelector('.fb-card .fb-head').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const ia = await (async () => { const before = items().length; await page.click('.fb-send'); await page.waitForSelector('.fb-thanks', { timeout: 20000 }); const a = items(); return a.length > before ? JSON.parse(readFileSync(join(DIR, a.at(-1)), 'utf8')) : null; })();
  check('sent with 2 added pictures', ia && ia.attachments.length === 2 && ia.attachments.every(f => existsSync(join(DIR, f))) && ia.context.added[0].from === 'screen' && ia.context.added[1].name === 'reference.png',
    ia ? ia.attachments.map(f => `${f} ${(readFileSync(join(DIR, f)).length / 1024).toFixed(0)} KB`).join(', ') : 'nothing written');
  // the screen picture shows the note box: its header compared with a real screenshot taken with the box open
  const boxDiff = ia ? await page.evaluate(async ([src, b64, b]) => {
    const A = new Image(); A.src = src; await A.decode(); const B = new Image(); B.src = 'data:image/png;base64,' + b64; await B.decode();
    const px = im => { const k = im.naturalWidth / innerWidth, c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); g.drawImage(im, b.x * k, b.y * k, b.w * k, b.h * k, 0, 0, 64, 16); return g.getImageData(0, 0, 64, 16).data; };
    const p = px(A), q = px(B); let s = 0; for (let i = 0; i < p.length; i += 4) s += (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3; return s / (64 * 16);
  }, [`/api/feedback/${ia.attachments[0]}`, realBox.toString('base64'), box]) : 255;
  check('screen picture has the note box on it', boxDiff < 25, `difference ${boxDiff.toFixed(1)} of 255 in the box's header`);
  await page.click('.fb-card .fb-b.fb-prim');

  // ---------------- point cloud ----------------
  if (await page.evaluate(() => !!window.__cloud)) {
    await page.evaluate(async () => { await window.__cloud.show(true); }); await page.waitForTimeout(2500);
    await page.click('#fbBtn'); await page.waitForSelector('.fb-choose .fb-shot');
    const bc = await busy(page, '.fb-shot', [0.3, 0.2, 0.9, 0.8]);
    await page.screenshot({ path: join(SHOTS, '6_cloud_picture.png') });
    check('screen picture: point cloud is not blank', bc > 0.05, `${(bc * 100).toFixed(0)}% of the middle has picture`);
    await page.click('.fb-bar .fb-whole'); const ic = await send(page, 'Cloud check', 'Question');
    check('cloud mode in the context', ic && /^Cloud/.test(ic.context.mode) && ic.kind === 'question', ic ? `${ic.context.mode}, ${ic.context.cloud && ic.context.cloud.view}` : '');
    await page.click('.fb-card .fb-b.fb-prim');
  }
  errs = errs.concat(errors); await ctx.close();

  // ---------------- phone portrait: touch, sheet from the bottom ----------------
  const ph = await open(BASE, { width: 390, height: 844 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const btnBox = await ph.page.evaluate(() => { const b = document.getElementById('fbBtn'); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = b.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, inRail: document.getElementById('lyRail').contains(b), last: b === document.getElementById('lyRail').lastElementChild.lastElementChild, vis: r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; });
  const phSite = await ph.page.evaluate(() => { const a = document.getElementById('lySite'), b = document.getElementById('lyRuns'); return a ? { top: a.getClientRects().length ? 'shown' : 'none', rail: b && b.getClientRects().length > 0 && document.getElementById('lyRail').firstElementChild.contains(b) } : null; });
  if (phSite) check('phone: Site is the rail\'s first button', phSite.top === 'none' && phSite.rail);
  check('phone: button last in the rail', btnBox.vis && btnBox.inRail && btnBox.last, `at ${Math.round(btnBox.x)},${Math.round(btnBox.y)} after scrolling the rail`);
  await ph.page.screenshot({ path: join(SHOTS, '7_phone_button.png') });
  await ph.page.tap('#fbBtn'); await ph.page.waitForSelector('.fb-choose .fb-shot');
  await ph.page.screenshot({ path: join(SHOTS, '8_phone_choose.png') });
  await drag(ph.page, 60, 200, 330, 520);
  await ph.page.waitForSelector('.fb-card .fb-prev');
  const pk = await ph.page.evaluate(() => { const r = document.querySelector('.fb-ink').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await ph.page.tap('.fb-pen[title="Blue pen"]');
  await drag(ph.page, pk.x + pk.w * 0.2, pk.y + pk.h * 0.3, pk.x + pk.w * 0.7, pk.y + pk.h * 0.6);
  const blueOn = await ph.page.evaluate(() => document.querySelector('.fb-pen.on').title);
  check('phone: pick another pen colour', blueOn === 'Blue pen', blueOn);
  await ph.page.fill('.fb-note', 'Phone: the plan covers the view');
  await ph.page.screenshot({ path: join(SHOTS, '9_phone_note.png') });
  const card = await ph.page.evaluate(() => { const r = document.querySelector('.fb-card').getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, h: innerHeight, w: innerWidth }; });
  check('phone: note box is a sheet at the bottom', card.l <= 1 && card.r >= card.w - 1 && Math.abs(card.b - card.h) <= 2, `${Math.round(card.r - card.l)} px wide, bottom ${Math.round(card.b)} of ${card.h}`);
  await ph.page.tap('.fb-send'); await ph.page.waitForSelector('.fb-thanks');
  const ip = JSON.parse(readFileSync(join(DIR, items().at(-1)), 'utf8'));
  check('phone: saved with phone layout, touch, highlight', ip.context.layout === 'phone-p' && ip.context.touch === true && ip.context.highlights === 1, `${ip.context.layout}, ${ip.context.window.w}x${ip.context.window.h} @${ip.context.pixelRatio}x`);
  errs = errs.concat(ph.errors); await ph.ctx.close();

  // ---------------- tablet ----------------
  const tb = await open(BASE, { width: 1024, height: 768 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const tbb = await tb.page.evaluate(() => { const b = document.getElementById('fbBtn'), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { free: e === b || b.contains(e), h: r.height }; });
  check('tablet: button not under the rail', tbb.free, `${Math.round(tbb.h)} px high`);
  await tb.page.tap('#fbBtn'); await tb.page.waitForSelector('.fb-choose .fb-shot');
  await tb.page.tap('.fb-bar .fb-whole'); await tb.page.waitForSelector('.fb-card');
  await tb.page.screenshot({ path: join(SHOTS, '10_tablet_note.png') });
  check('tablet: note box opens', true, '10_tablet_note.png');
  errs = errs.concat(tb.errors); await tb.ctx.close();

  // ---------------- site viewer: site page and a run's viewer ----------------
  const SITE = opt('--site');
  if (SITE) {
    const sp = await open(SITE, { width: 1440, height: 900 }, {}, () => document.getElementById('fbBtn') && document.getElementById('siteName').textContent !== 'Site');
    const sb = await sp.page.evaluate(() => { const b = document.getElementById('fbBtn').getBoundingClientRect(); return { inTop: document.querySelector('.sp-top').contains(document.getElementById('fbBtn')), left: b.left < innerWidth / 2 }; });
    check('site page: button on the left of the top bar', sb.inTop && sb.left);
    await sp.page.click('#fbBtn'); await sp.page.waitForSelector('.fb-choose .fb-shot');
    await drag(sp.page, 20, 70, 900, 600); await sp.page.waitForSelector('.fb-card');
    await sp.page.screenshot({ path: join(SHOTS, '11_site_note.png') });
    const is = await send(sp.page, 'Site page check');
    check('site page: saved with the site', is && is.context.site && is.server.app === 'site viewer', is ? `${is.context.where}` : '');
    errs = errs.concat(sp.errors); await sp.ctx.close();
    const run = await (await fetch(new URL('api/site', SITE))).json();
    const rv = await open(new URL(`run/${run.runs[0].id}/`, SITE).href, { width: 1440, height: 900 });
    await rv.page.click('#fbBtn'); await rv.page.waitForSelector('.fb-choose'); await rv.page.click('.fb-bar .fb-whole'); await rv.page.waitForSelector('.fb-card');
    const ir = await send(rv.page, 'Run viewer inside the site');
    check('site run viewer: saved with the run', ir && ir.context.page === 'site viewer: run' && ir.context.siteRun && ir.context.siteRun.id === run.runs[0].id, ir ? ir.context.where : '');
    errs = errs.concat(rv.errors); await rv.ctx.close();
  }
  // ---------------- wizard ----------------
  const WIZ = opt('--wizard');
  if (WIZ) {
    const wz = await open(WIZ, { width: 1280, height: 860 }, {}, () => !!document.getElementById('fbBtn'));
    const wb = await wz.page.evaluate(() => { const b = document.getElementById('fbBtn'), r = b.getBoundingClientRect(); return { x: r.left, b: innerHeight - r.bottom, h: r.height, inHeader: document.querySelector('header').contains(b) }; });
    check('wizard: small button bottom left', wb.x < 20 && wb.b < 20 && wb.h <= 30 && !wb.inHeader, `${Math.round(wb.x)} px from the left, ${Math.round(wb.b)} px from the bottom`);
    await wz.page.click('#fbBtn'); await wz.page.waitForSelector('.fb-choose .fb-shot');
    const bw = await busy(wz.page, '.fb-shot', [0, 0, 1, 0.3]);
    await drag(wz.page, 10, 10, 1270, 500); await wz.page.waitForSelector('.fb-card');
    await wz.page.screenshot({ path: join(SHOTS, '12_wizard_note.png') });
    const iw = await send(wz.page, 'Wizard check', 'Idea');
    check('wizard: saved with the step', iw && iw.server.app === 'capture wizard' && Number.isFinite(iw.context.step), iw ? `${iw.context.where}; picture ${(bw * 100).toFixed(0)}% filled` : '');
    errs = errs.concat(wz.errors); await wz.ctx.close();
  }
} catch (e) { check('ran to the end', false, e.message.split('\n')[0]); }
check('no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? `all ${results.length} checks passed` : `${results.filter(x => !x).length} of ${results.length} checks FAILED`);
process.exit(ok ? 0 : 1);
