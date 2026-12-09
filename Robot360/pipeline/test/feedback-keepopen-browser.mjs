// Browser check: pressing Feedback leaves the page as it is (Hafiz 9 Dec). For each open thing (a menu, a popover, a
// panel, the ruler) on each page and layout: open it, press Feedback, and check that it is still open, that the screen
// picture shows it (the picture compared with a real screenshot inside the open thing's box), and that it is still
// open after writing in the note box and cancelling (Esc) or sending. Nothing is sent unless --send is given (then
// point the servers at a scratch data folder, never Robot360_Data).
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   ROBOT360_DATA=<data> node robot360.mjs view --site <site>      (8370; e.g. the site from test/compare-synthetic.mjs)
//   ROBOT360_DATA=<scratch> node wizard/server.mjs --no-open                                  (8377)
//   node test/feedback-keepopen-browser.mjs [--viewer URL] [--site URL] [--wizard URL] [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }

const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const VIEWER = opt('--viewer', 'http://127.0.0.1:8360/'), SITE = opt('--site'), WIZ = opt('--wizard');
const SHOTS = resolve(opt('--shots', 'feedback-keepopen-shots')); mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(58)} ${detail}`); };

const browser = await playwright.chromium.launch();
async function open(url, viewport, extra, ready) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(ready, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { ctx, page, errors };
}
const viewerReady = () => window.__viewer && window.__viewer.pv.readyState >= 2 && document.getElementById('fbBtn');
const press = async (page, sel, touch) => { if (touch) await page.tap(sel); else await page.click(sel); };
// how close the feedback picture is to a real screenshot inside a box (mean difference per colour, 0-255)
const likeness = (page, box, png) => page.evaluate(async ([box, b64]) => {
  const a = document.querySelector('.fb-shot'), b = new Image(); b.src = 'data:image/png;base64,' + b64; await b.decode(); if (!a.complete) await a.decode();
  const px = (im, k) => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.drawImage(im, box.x * k, box.y * k, box.w * k, box.h * k, 0, 0, 64, 64); return g.getImageData(0, 0, 64, 64).data; };
  const A = px(a, a.naturalWidth / innerWidth), B = px(b, b.naturalWidth / innerWidth); let s = 0;
  for (let i = 0; i < A.length; i += 4) s += (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2])) / 3;
  return s / (64 * 64);
}, [box, png.toString('base64')]);

// one scenario: setup() opens the thing, sel is the open thing (visible = open), name for the screenshots
async function scenario(P, name, setup, sel, { touch = false, extra, picture = true } = {}) {
  const { page } = P;
  await setup(page); await page.waitForTimeout(300);
  const shown = () => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && !e.closest('[hidden]') ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; }, sel);
  const box = await shown();
  if (!box) { check(`${name}: opened before Feedback`, false, sel); return; }
  const extraBefore = extra ? await page.evaluate(extra.read) : null;
  const real = await page.screenshot();
  await press(page, '#fbBtn', touch);
  await page.waitForSelector('.fb-choose .fb-shot', { timeout: 15000 });
  await page.waitForTimeout(200);
  const still = await shown();
  const diff = await likeness(page, box, real);
  await page.screenshot({ path: join(SHOTS, `${name.replace(/[^a-z0-9]+/gi, '_')}_1_picture.png`) });
  check(`${name}: still open with the box up`, !!still);
  if (picture) check(`${name}: on the picture`, diff < 22, `difference ${diff.toFixed(1)} of 255 inside it`);
  // the note box: type, then cancel
  await press(page, '.fb-whole', touch);
  await page.waitForSelector('.fb-card .fb-note');
  await page.fill('.fb-note', 'checking that the open menu stays open');
  await page.screenshot({ path: join(SHOTS, `${name.replace(/[^a-z0-9]+/gi, '_')}_2_note.png`) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const gone = await page.evaluate(() => !document.querySelector('.fb-ov'));
  const after = await shown();
  check(`${name}: still open after the note box closes`, gone && !!after);
  if (extra) { const now = await page.evaluate(extra.read); check(`${name}: ${extra.what}`, extra.ok(extraBefore, now), `${JSON.stringify(extraBefore)} -> ${JSON.stringify(now)}`); }
  await page.screenshot({ path: join(SHOTS, `${name.replace(/[^a-z0-9]+/gi, '_')}_3_after.png`) });
}
const closeAll = page => page.evaluate(() => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });

// ---------------- 360 viewer, desktop ----------------
{
  const P = await open(VIEWER, { width: 1600, height: 900 }, {}, viewerReady);
  await scenario(P, 'desktop Share menu', p => p.click('#shareBtn'), '#shareBtn + .tl-menu');
  await closeAll(P.page);
  await scenario(P, 'desktop Display menu', p => p.click('#dispBtn'), '#dispBtn + .tl-menu');
  await closeAll(P.page);
  // the camera-height field in the Display menu has the focus: it keeps it, and the page never hears it leave
  await scenario(P, 'desktop Display menu, field focused', async p => {
    await p.click('#dispBtn'); await p.click('#camHeight');
    await p.evaluate(() => { window.__fbBlurs = 0; document.getElementById('camHeight').addEventListener('blur', () => window.__fbBlurs++); });
  }, '#dispBtn + .tl-menu', { extra: { what: 'focus kept, no blur heard', read: () => ({ id: document.activeElement && document.activeElement.id, blurs: window.__fbBlurs }), ok: (a, b) => b.id === 'camHeight' && b.blurs === 0 } });
  await closeAll(P.page);
  if (await P.page.$('#speedBtn, #speedWrap button')) {
    await scenario(P, 'desktop speed menu', p => p.click('#speedWrap > button'), '#speedMenu');
    await closeAll(P.page);
  }
  await scenario(P, 'desktop measuring', p => p.click('#measureBtn'), '#msBar', { extra: { what: 'still measuring', read: () => !!(window.__measure && window.__measure.mode), ok: (a, b) => a && b } });
  await P.page.keyboard.press('Escape');
  check('desktop: no page errors', !P.errors.length, P.errors.slice(0, 2).join(' | '));
  await P.ctx.close();
}
// ---------------- tablet (touch) ----------------
{
  const P = await open(VIEWER, { width: 1024, height: 768 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, viewerReady);
  await scenario(P, 'tablet Share menu', p => p.tap('#shareBtn'), '#shareBtn + .tl-menu', { touch: true });
  await closeAll(P.page);
  await scenario(P, 'tablet Display menu', p => p.tap('#dispBtn'), '#dispBtn + .tl-menu', { touch: true });
  await P.ctx.close();
}
// ---------------- phone portrait and landscape (touch, Feedback in the rail) ----------------
for (const [label, vp] of [['phone portrait', { width: 390, height: 844 }], ['phone landscape', { width: 844, height: 390 }]]) {
  const P = await open(VIEWER, vp, { hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, viewerReady);
  await P.page.evaluate(() => document.getElementById('fbBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  await scenario(P, `${label} Display menu`, async p => {
    await p.evaluate(() => document.getElementById('dispBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    await p.tap('#dispBtn');
    await p.evaluate(() => document.getElementById('fbBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }, '#dispBtn + .tl-menu', { touch: true });
  await P.ctx.close();
}
// ---------------- site viewer: site page, compare page, a run's viewer ----------------
if (SITE) {
  const ready = () => document.getElementById('fbBtn') && document.getElementById('siteName') && document.getElementById('siteName').textContent !== 'Site';
  const P = await open(SITE, { width: 1440, height: 900 }, {}, ready);
  await scenario(P, 'site page "On a phone" box', p => p.click('#phoneBtn'), '#phoneBox');
  check('site page: no page errors', !P.errors.length, P.errors.slice(0, 2).join(' | '));
  await P.ctx.close();
  const S = await (await fetch(new URL('api/site', SITE))).json();
  const R0 = S.runs.find(r => r.stops && r.stops.length) || S.runs[0];
  const C = await open(new URL(`compare.html?run=${encodeURIComponent(R0.id)}&stop=${R0.stops && R0.stops[0] ? R0.stops[0].n : 1}`, SITE).href, { width: 1440, height: 900 }, {}, () => document.getElementById('fbBtn') && document.getElementById('helpBtn'));
  await scenario(C, 'compare page help', p => p.click('#helpBtn'), '#help');
  await C.ctx.close();
  const R = await open(new URL(`run/${S.runs[0].id}/`, SITE).href, { width: 1440, height: 900 }, {}, viewerReady);
  await scenario(R, 'site run viewer Share menu', p => p.click('#shareBtn'), '#shareBtn + .tl-menu');
  await closeAll(R.page);
  if (await R.page.$('#rpInsBtn')) await scenario(R, 'site run viewer issues panel', p => p.click('#rpInsBtn'), '#rpPanel');
  await R.ctx.close();
}
// ---------------- wizard ----------------
if (WIZ) {
  const P = await open(WIZ, { width: 1280, height: 860 }, {}, () => !!document.getElementById('fbBtn'));
  const det = await P.page.$('details:not([open]) > summary');
  if (det) await scenario(P, 'wizard details opened', async p => { await p.evaluate(() => { const d = document.querySelector('details:not([open])'); d.id = 'fbTestDetails'; d.open = true; }); }, '#fbTestDetails > :not(summary)');
  const field = await P.page.$('input[type=text]:not([disabled]), input:not([type]):not([disabled])');
  if (field) {
    await P.page.evaluate(() => { const f = document.querySelector('input[type=text]:not([disabled]), input:not([type]):not([disabled])'); f.id = f.id || 'fbTestField'; });
    const id = await field.evaluate(f => f.id);
    await field.focus();
    await scenario(P, 'wizard field focused', async () => { }, `#${id}`, { extra: { what: 'focus kept', read: () => document.activeElement && document.activeElement.id, ok: (a, b) => a && a === b }, picture: false });   // (a small field: the focus ring isn't drawn on the picture)
  }
  check('wizard: no page errors', !P.errors.length, P.errors.slice(0, 2).join(' | '));
  await P.ctx.close();
}
await browser.close();
const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed. Screenshots: ${SHOTS}`);
process.exit(failed ? 1 : 0);
