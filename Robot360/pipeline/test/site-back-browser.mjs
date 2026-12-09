// Browser check (Playwright + Chromium): from a 360 view to the site page and back to the same moment and direction,
// and opening any run in the 360 view from the site page (Hafiz 9 Dec). On the synthetic room site from
// test/compare-synthetic.mjs (needs no fixtures):
//   node test/compare-synthetic.mjs <scratch>/data
//   ROBOT360_DATA=<scratch>/data node robot360.mjs view --site compare-test                     (in another window)
//   ROBOT360_DATA=<scratch>/data node viewer-template/serve.mjs --session 2026-12-04_1430_compare_synth   (another)
//   node test/site-back-browser.mjs [--site http://127.0.0.1:8370/] [--viewer http://127.0.0.1:8360/] [--shots <folder>]
// Read-only: it changes nothing in the site.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const SITE = opt('--site') || 'http://127.0.0.1:8370/', VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/';
const SHOTS = opt('--shots'); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RUN_V = '2026-12-04_1430_compare_synth', RUN_S = '2026-12-01_0900_compare_synth';
const results = []; const check = (what, ok, detail = '') => { results.push({ what, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const wrap = a => ((a + 540) % 360) - 180;
const viewNow = page => page.evaluate(() => { const V = window.__viewer; return { t: V.st.frame / window.TOUR.fps, az: V.viewMapHeading(), mode: V.st.mode, pitch: V.st.pitch }; });
const ready = async page => { await page.waitForFunction(() => window.__viewer && window.__viewer.pv.readyState >= 1, null, { timeout: 30000 }); await page.waitForTimeout(1200); };

const browser = await playwright.chromium.launch();
const errors = [];
async function newPage(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return page;
}

// ---- 1. a run's own viewer -> "‹ Site" -> "‹ Back to run" -> same moment, same direction
let page = await newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(VIEWER + '#view=21.50,95.0,-12.0,80,b'); await ready(page);
const v0 = await viewNow(page);
await page.waitForSelector('#lySite', { timeout: 15000 });
await page.click('#lySite'); await page.waitForURL(u => u.port === new URL(SITE).port, { timeout: 30000 }); await page.waitForSelector('.run'); await page.waitForTimeout(800);
const back = page.locator('#backRun');
check('site page shows "‹ Back to run" after the viewer\'s ‹ Site', await back.isVisible(), (await back.textContent()).trim());
check('it names the run the viewer showed', /4 Dec 14:30/.test(await back.textContent()));
check('that run\'s card is marked', await page.locator('.run.here').count() === 1 && /4 Dec|14:30/.test(await page.locator('.run.here').textContent()));
check('every run has an "Open 360" button', await page.locator('.run a.pri').count() === await page.locator('.run').count(), `${await page.locator('.run a.pri').count()} buttons`);
check('every stop has an "Open 360" link', await page.locator('.stop .sacts a.pri').count() === await page.locator('.stop').count(), `${await page.locator('.stop .sacts a.pri').count()} stops`);
await page.locator('#visits').scrollIntoViewIfNeeded(); await shot(page, '1_site_back_to_run_desktop');
await back.click(); await page.waitForURL(u => u.port === new URL(VIEWER).port, { timeout: 15000 }); await ready(page);
const v1 = await viewNow(page);
check('Back to run returns to the same moment', Math.abs(v1.t - v0.t) < 0.25, `${v0.t.toFixed(2)} s -> ${v1.t.toFixed(2)} s`);
check('... looking the same way in the building', Math.abs(wrap(v1.az - v0.az)) < 1.5 && Math.abs(v1.pitch - v0.pitch) < 0.5, `${v0.az.toFixed(1)}° -> ${v1.az.toFixed(1)}°, pitch ${v1.pitch}`);
await shot(page, '2_back_in_the_viewer');

// ---- 2. the browser's Back from the site page also returns to the moment
await page.evaluate(() => { const V = window.__viewer; V.pv.pause(); V.seekTime(30); });
await page.waitForTimeout(500); const v2 = await viewNow(page);
await page.click('#lySite'); await page.waitForURL(u => u.port === new URL(SITE).port, { timeout: 30000 }); await page.waitForSelector('.run');
await page.goBack(); await ready(page);
const v3 = await viewNow(page);
check('browser Back from the site page returns to the moment too', Math.abs(v3.t - v2.t) < 0.25, `${v2.t.toFixed(2)} s -> ${v3.t.toFixed(2)} s`);
await page.context().close();

// ---- 3. the site viewer's own run page (run bar "‹ Site") -> back; Compare and its ‹ Site keep the way back
page = await newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(SITE + `run/${RUN_S}/#view=12.00,40.0,0.0,90,b`); await ready(page);
const s0 = await viewNow(page);
await page.click('#rpSite'); await page.waitForSelector('.run'); await page.waitForTimeout(500);
check('site viewer run page: ‹ Site leads to "‹ Back to run"', await page.locator('#backRun').isVisible() && /1 Dec 09:00/.test(await page.locator('#backRun').textContent()));
await page.locator('.run a', { hasText: 'Compare' }).first().click(); await page.waitForURL(/compare\.html/); await page.waitForTimeout(1500);
await page.locator('a', { hasText: '‹ Site' }).click(); await page.waitForSelector('.run'); await page.waitForTimeout(500);
check('after Compare and its ‹ Site, "‹ Back to run" is still there', await page.locator('#backRun').isVisible());
await page.click('#backRun'); await page.waitForURL(/\/run\//); await ready(page);
const s1 = await viewNow(page);
check('... and returns to the moment and direction', Math.abs(s1.t - s0.t) < 0.25 && Math.abs(wrap(s1.az - s0.az)) < 1.5, `${s0.t.toFixed(2)} s ${s0.az.toFixed(1)}° -> ${s1.t.toFixed(2)} s ${s1.az.toFixed(1)}°`);

// ---- 4. open a run at a stop from the site page
await page.goto(SITE); await page.waitForSelector('.stop .sacts a.pri');
const stopT = await page.evaluate(async () => { const S = await fetch('/api/site').then(r => r.json()); const R = S.runs.filter(r => r.stops.some(q => q.n === 2)).at(-1); return { run: R.id, t: R.stops.find(q => q.n === 2).t, h: R.stops.find(q => q.n === 2).heading }; });
await page.locator('.stop').nth(1).locator('.sacts a.pri').click(); await page.waitForURL(/\/run\//); await ready(page);
const s2 = await viewNow(page);
check('a stop\'s "Open 360" opens the latest run there, at the stop, looking where the robot faced', page.url().includes(stopT.run) && Math.abs(s2.t - stopT.t) < 0.25 && Math.abs(wrap(s2.az - stopT.h)) < 2, `${stopT.run} ${s2.t.toFixed(2)} s (stop ${stopT.t} s), ${s2.az.toFixed(1)}° (robot ${stopT.h}°)`);
await shot(page, '3_stop_open_360');
await page.context().close();

// ---- 5. phone and tablet
for (const [name, dev] of [['phone_portrait', playwright.devices['iPhone 13']], ['tablet_portrait', playwright.devices['iPad (gen 7)']], ['tablet_landscape', playwright.devices['iPad (gen 7) landscape']]]) {
  page = await newPage({ ...dev });
  await page.goto(SITE + `run/${RUN_S}/#view=12.00,40.0,0.0,90,b`); await ready(page);
  const p0 = await viewNow(page);
  await page.locator('#rpSite').tap(); await page.waitForSelector('.run'); await page.waitForTimeout(800);
  const b = page.locator('#backRun'), box = await b.boundingBox(), vw = page.viewportSize().width;
  check(`${name}: "‹ Back to run" at the top, inside the screen`, await b.isVisible() && box.y < 80 && box.x >= 0 && box.x + box.width <= vw, `at ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`);
  await shot(page, `4_${name}_site_top`);
  const ob = await page.locator('.run a.pri').first().boundingBox();
  check(`${name}: "Open 360" on a run card inside the screen`, ob && ob.x + ob.width <= vw && ob.height >= 30, `${Math.round(ob.width)}x${Math.round(ob.height)}`);
  await page.locator('.run').first().scrollIntoViewIfNeeded(); await shot(page, `5_${name}_run_cards`);
  await page.locator('.stops').scrollIntoViewIfNeeded(); await shot(page, `6_${name}_stops`);
  await b.tap(); await page.waitForURL(/\/run\//); await ready(page);
  const p1 = await viewNow(page);
  check(`${name}: back at the same moment`, Math.abs(p1.t - p0.t) < 0.25 && Math.abs(wrap(p1.az - p0.az)) < 1.5, `${p0.t.toFixed(2)} -> ${p1.t.toFixed(2)} s`);
  await page.context().close();
}

check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} of ${results.length} checks FAILED` : `all ${results.length} checks passed`);
process.exit(bad ? 1 : 0);
