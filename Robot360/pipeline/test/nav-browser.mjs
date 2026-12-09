// Browser check (Playwright + Chromium): the Robot360 bar (viewer-template/nav.js, Hafiz 9 Dec: one standard
// navigation on every page): "‹ Back · Wizard · Site · 360 · Compare · Report" top left on the 360 view (a run's own
// viewer and the site viewer's run page), the site page, compare and the run report; Back returns to the page you came
// from at the same moment and direction; on a phone the places fold into one menu. Also opening runs and stops in the
// 360 view from the site page. On the synthetic room site from test/compare-synthetic.mjs (needs no fixtures):
//   node test/compare-synthetic.mjs <scratch>/data
//   ROBOT360_DATA=<scratch>/data node robot360.mjs view --site compare-test                     (in another window)
//   ROBOT360_DATA=<scratch>/data node viewer-template/serve.mjs --session 2026-12-04_1430_compare_synth   (another)
//   node test/nav-browser.mjs [--site http://127.0.0.1:8370/] [--viewer http://127.0.0.1:8360/] [--wizard http://localhost:8377/] [--shots <folder>]
// With --wizard (ROBOT360_DATA=<scratch>/data node wizard/server.mjs --no-open in a third window) it also checks the
// bar in the capture wizard. Read-only for the site (the wizard copies the viewer code into a scratch session).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const SITE = opt('--site') || 'http://127.0.0.1:8370/', VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/', WIZ = opt('--wizard');
const SHOTS = opt('--shots'); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RUN_V = '2026-12-04_1430_compare_synth', RUN_S = '2026-12-01_0900_compare_synth';
const results = []; const check = (what, ok, detail = '') => { results.push({ what, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const wrap = a => ((a + 540) % 360) - 180;
const viewNow = page => page.evaluate(() => { const V = window.__viewer; return { t: V.st.frame / window.TOUR.fps, az: V.viewMapHeading(), mode: V.st.mode, pitch: V.st.pitch }; });
const ready = async page => { await page.waitForFunction(() => window.__viewer && window.__viewer.pv.readyState >= 1, null, { timeout: 30000 }); await page.waitForTimeout(1200); };
const same = (a, b) => Math.abs(a.t - b.t) < 0.25 && Math.abs(wrap(a.az - b.az)) < 1.5;
const fmtV = (a, b) => `${a.t.toFixed(2)} s ${a.az.toFixed(1)}° -> ${b.t.toFixed(2)} s ${b.az.toFixed(1)}°`;
// the bar as shown: its places in order, which one is current, which are greyed, and whether Back is there
const bar = page => page.evaluate(() => {
  const n = document.getElementById('r360nav'); if (!n) return null;
  const folded = n.classList.contains('folded');   // folded (a phone): the places are in the menu
  const r = n.getBoundingClientRect(), items = folded ? [...n.querySelectorAll('#r360Drop .r360-i')] : [...n.querySelectorAll('.r360-places .r360-i')].filter(e => e.getClientRects().length);
  const b = document.getElementById('r360Back');
  return { x: r.left, y: r.top, w: r.width, h: r.height, folded: n.classList.contains('folded'), places: items.map(e => e.textContent), cur: (n.querySelector('.r360-i.cur') || {}).textContent,
    off: items.filter(e => e.classList.contains('off')).map(e => e.textContent), back: !!(b && !b.hidden && b.getClientRects().length), backText: b ? `${b.textContent} ${b.title}` : '', vw: innerWidth };   // where Back returns is in its tooltip (UI_SYSTEM.md)
});
// a place of the bar; when the bar is folded into its menu, the menu is opened first
const place = (page, key) => {
  const go = how => async () => {
    if (await page.evaluate(() => document.getElementById('r360nav').classList.contains('folded'))) {
      if (!await page.locator('#r360Drop').isVisible()) await page.locator('#r360Menu')[how]();
      return page.locator(`#r360Drop [data-place="${key}"]`)[how]();
    }
    return page.locator(`#r360nav .r360-places [data-place="${key}"]`)[how]();
  };
  return { click: go('click'), tap: go('tap') };
};
const ORDER = ['Wizard', 'Site', '360', 'Compare', 'Report'];
const inOrder = p => { const want = ORDER.filter(k => p.places.includes(k)); return JSON.stringify(p.places) === JSON.stringify(want) && p.places.length >= 4; };

const browser = await playwright.chromium.launch();
const errors = [];
async function newPage(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_CONNECTION_REFUSED/.test(m.text())) errors.push(m.text()); });
  return page;
}
const D = { viewport: { width: 1600, height: 900 } };

// ---- 1. a run's own viewer: the bar, Site, Back to the same moment and direction
let page = await newPage(D);
await page.goto(VIEWER + '#view=21.50,95.0,-12.0,80,b'); await ready(page);
await page.waitForFunction(() => { const e = document.querySelector('#r360nav [data-place="site"]'); return e && !e.classList.contains('off'); }, null, { timeout: 15000 });
let B = await bar(page);
check('360 view: the bar is top left, places in the standard order', B && B.x < 120 && B.y < 30 && inOrder(B), JSON.stringify(B && B.places));
check('360 view: "360" is the current page, no Back when opened directly', B.cur === '360' && !B.back);
check('360 view: Wizard shown on this PC, greyed when the wizard is not running', WIZ ? B.places.includes('Wizard') : B.off.includes('Wizard'), `greyed: ${B.off.join(', ') || 'none'}`);
await shot(page, '1_viewer_bar_desktop');
const v0 = await viewNow(page);
await place(page, 'site').click(); await page.waitForURL(u => u.port === new URL(SITE).port, { timeout: 30000 }); await page.waitForSelector('.run'); await page.waitForTimeout(800);
B = await bar(page);
check('site page: the same bar, "Site" current, Back says where it goes', B && B.cur === 'Site' && inOrder(B) && B.back && /360/.test(B.backText), `${B.places.join(' · ')} | ${B.backText}`);
check('... and names the run and moment', /4 Dec 14:30|compare test/i.test(B.backText) || /SYNTHETIC/i.test(B.backText), B.backText);
check('site page: the address is tidied (no back= in it)', !/back=/.test(page.url()), page.url());
check('that run\'s card is marked', await page.locator('.run.here').count() === 1 && /4 Dec|14:30/.test(await page.locator('.run.here').textContent()));
check('every run has an "Open 360" button', await page.locator('.run a.pri').count() === await page.locator('.run').count(), `${await page.locator('.run a.pri').count()} buttons`);
check('every stop has an "Open 360" link', await page.locator('.stop .sacts a.pri').count() === await page.locator('.stop').count(), `${await page.locator('.stop .sacts a.pri').count()} stops`);
await shot(page, '2_site_bar_back_desktop');
await page.reload(); await page.waitForSelector('.run'); B = await bar(page);
check('site page: Back is still there after a reload', B.back);
await page.click('#r360Back'); await page.waitForURL(u => u.port === new URL(VIEWER).port, { timeout: 15000 }); await ready(page);
const v1 = await viewNow(page);
check('Back returns to the same moment, looking the same way in the building', same(v0, v1) && Math.abs(v1.pitch - v0.pitch) < 0.5, fmtV(v0, v1));

// ---- 2. the browser's Back from the site page also returns to the moment
await page.evaluate(() => { const V = window.__viewer; V.pv.pause(); V.seekTime(30); });
await page.waitForTimeout(500); const v2 = await viewNow(page);
await place(page, 'site').click(); await page.waitForURL(u => u.port === new URL(SITE).port, { timeout: 30000 }); await page.waitForSelector('.run');
await page.goBack(); await ready(page);
check('browser Back from the site page returns to the moment too', Math.abs((await viewNow(page)).t - v2.t) < 0.25);

// ---- 3. own viewer -> Compare at this spot -> Back; own viewer -> Report -> Back
await page.waitForFunction(() => { const e = document.querySelector('#r360nav [data-place="compare"]'); return e && !e.classList.contains('off'); });
const v3 = await viewNow(page);
await place(page, 'compare').click(); await page.waitForURL(/compare\.html/, { timeout: 30000 }); await page.waitForTimeout(1500);
B = await bar(page);
check('Compare from a run\'s own viewer: compare page at this spot, "Compare" current, Back there', /[?&]x=/.test(page.url()) && B.cur === 'Compare' && B.back && inOrder(B), page.url().replace(/^.*compare/, 'compare'));
await shot(page, '3_compare_bar');
await page.click('#r360Back'); await page.waitForURL(u => u.port === new URL(VIEWER).port, { timeout: 15000 }); await ready(page);
check('... Back returns to the viewer at that moment', same(v3, await viewNow(page)));
await place(page, 'report').click(); await page.waitForURL(/\/report\//, { timeout: 30000 }); await page.waitForSelector('#r360nav');
B = await bar(page);
check('Report from the viewer: the report with the bar, "Report" current, Back there', B.cur === 'Report' && B.back && inOrder(B), B.places.join(' · '));
check('report: its own link row is hidden when the bar is there (Print stays)', await page.evaluate(() => [...document.querySelectorAll('.bar a')].filter(a => a.getClientRects().length).map(a => a.textContent).join('|')) === 'Print / save as PDF');
await shot(page, '4_report_bar');
await page.click('#r360Back'); await page.waitForURL(u => u.port === new URL(VIEWER).port, { timeout: 15000 }); await ready(page);
check('... Back from the report returns to the viewer at that moment', same(v3, await viewNow(page)));
// Share menu (feedback fb-20261209-154410-df2a): a picked option shows on its own, with a way back to the options
const shareState = () => page.evaluate(() => { const m = document.getElementById('shareBtn').parentElement.querySelector('.tl-menu'); const vis = e => e.getClientRects().length > 0;
  return { items: [...m.querySelectorAll(':scope > .tl-item')].filter(vis).map(e => e.textContent), qr: [...m.querySelectorAll('svg')].filter(vis).length, h: m.getBoundingClientRect().height }; });
await page.click('#shareBtn'); await page.waitForTimeout(300);
const sh0 = await shareState();
check('Share menu: the options, with Share outside as its own entry when the server offers it', sh0.items.includes('Open on a phone or tablet') && !sh0.items.some(t => /All share options/.test(t)), sh0.items.join(' | '));
await page.locator('.tl-item', { hasText: 'Open on a phone or tablet' }).click(); await page.waitForTimeout(1500);
const sh1 = await shareState();
check('Share menu: after "Open on a phone or tablet" only that option shows (at most one QR code), with "‹ All share options"', sh1.items.length === 1 && /All share options/.test(sh1.items[0]) && sh1.qr <= 1, `${sh1.items.join(' | ')}, ${sh1.qr} QR, ${Math.round(sh1.h)} px tall`);
await shot(page, '4b_share_phone_only');
await page.click('#shareBack'); await page.waitForTimeout(300);
const sh2 = await shareState();
check('Share menu: "‹ All share options" brings the list back', sh2.items.length === sh0.items.length && sh2.qr === 0, sh2.items.join(' | '));
await page.keyboard.press('Escape');
await page.context().close();

// ---- 4. the site viewer's run page: Site, then Compare and Back chain, then 360 from compare, Report
page = await newPage(D);
await page.goto(SITE + `run/${RUN_S}/#view=12.00,40.0,0.0,90,b`); await ready(page);
await page.waitForFunction(() => { const e = document.querySelector('#r360nav [data-place="report"]'); return e && !e.classList.contains('off'); }, null, { timeout: 15000 });
B = await bar(page);
check('site run page: the same bar top left, run bar keeps the run chips and Inspection only', B.cur === '360' && inOrder(B) && B.x < 120
  && await page.locator('#rpBar a, #rpBar button:not(.runchip)').evaluateAll(l => l.map(e => e.textContent).join('|')) === 'Inspection');
await shot(page, '5_site_run_bar');
const s0 = await viewNow(page);
await place(page, 'site').click(); await page.waitForSelector('.run'); await page.waitForTimeout(500);
B = await bar(page);
check('site run page -> Site: Back names the run', B.back && /1 Dec 09:00/.test(B.backText), B.backText);
await place(page, 'compare').click(); await page.waitForURL(/compare\.html/); await page.waitForTimeout(1500);
B = await bar(page);
check('site page -> Compare (the run you came from): Back to the site', B.cur === 'Compare' && /site/.test(B.backText), B.backText);
await page.click('#r360Back'); await page.waitForSelector('.run'); await page.waitForTimeout(500);
B = await bar(page);
check('after Compare and its Back, the site page still offers Back to the run', B.back && /1 Dec 09:00/.test(B.backText), B.backText);
await page.click('#r360Back'); await page.waitForURL(/\/run\//); await ready(page);
const s1 = await viewNow(page);
check('... and returns to the moment and direction', same(s0, s1), fmtV(s0, s1));
await page.goto(SITE + `compare.html?run=${RUN_V}&stop=2`); await page.waitForTimeout(2500);
await place(page, '360').click(); await page.waitForURL(/\/run\//); await ready(page);
B = await bar(page);
const c1 = await viewNow(page), stop2 = await page.evaluate(() => { const R = window.__runPanel.run; return R.stops.find(q => q.n === 2); });
check('compare -> 360: that run at the stop, Back to compare', B.back && /compare/.test(B.backText) && stop2 && Math.abs(c1.t - stop2.t) < 0.6, `${c1.t.toFixed(2)} s (stop ${stop2 && stop2.t} s) | ${B.backText}`);
await page.click('#r360Back'); await page.waitForURL(/compare\.html/);
check('... Back returns to compare at the same stop', /stop=2/.test(page.url()), page.url().replace(/^.*compare/, 'compare'));

// ---- 5. open a run at a stop from the site page
await page.goto(SITE); await page.waitForSelector('.stop .sacts a.pri');
const stopT = await page.evaluate(async () => { const S = await fetch('/api/site').then(r => r.json()); const R = S.runs.filter(r => r.stops.some(q => q.n === 2)).at(-1); return { run: R.id, t: R.stops.find(q => q.n === 2).t, h: R.stops.find(q => q.n === 2).heading }; });
await page.locator('.stop').nth(1).locator('.sacts a.pri').click(); await page.waitForURL(/\/run\//); await ready(page);
const s2 = await viewNow(page);
check('a stop\'s "Open 360" opens the latest run there, at the stop, looking where the robot faced', page.url().includes(stopT.run) && Math.abs(s2.t - stopT.t) < 0.25 && Math.abs(wrap(s2.az - stopT.h)) < 2, `${stopT.run} ${s2.t.toFixed(2)} s (stop ${stopT.t} s), ${s2.az.toFixed(1)}° (robot ${stopT.h}°)`);
await page.context().close();

// ---- 6. phone and tablet: folded on a phone (Back + one menu), inside the screen, Back still works
for (const [name, dev] of [['phone_portrait', playwright.devices['iPhone 13']], ['phone_landscape', playwright.devices['iPhone 13 landscape']], ['tablet_portrait', playwright.devices['iPad (gen 7)']], ['tablet_landscape', playwright.devices['iPad (gen 7) landscape']]]) {
  page = await newPage({ ...dev });
  await page.goto(SITE + `run/${RUN_S}/#view=12.00,40.0,0.0,90,b`); await ready(page);
  await page.waitForFunction(() => { const e = document.querySelector('#r360nav [data-place="site"]'); return e && !e.classList.contains('off'); });
  const p0 = await viewNow(page);
  B = await bar(page); const vw = page.viewportSize().width, vh = page.viewportSize().height;
  const phone = /phone/.test(name);
  check(`${name}: 360 view bar ${phone ? 'folded into Back + menu' : 'in the top-left row'}, inside the screen`, B && B.x >= 0 && B.x + B.w <= vw && B.y >= 0 && B.y + B.h <= vh && (!phone || B.folded), `at ${Math.round(B.x)},${Math.round(B.y)} ${Math.round(B.w)}x${Math.round(B.h)}${B.folded ? ' folded' : ''}`);
  if (B.folded) {
    await page.locator('#r360Menu').tap(); await page.waitForTimeout(300);
    const d = await page.locator('#r360Drop').boundingBox();
    check(`${name}: the Pages menu opens inside the screen`, d && d.x >= 0 && d.y >= 0 && d.x + d.width <= vw && d.y + d.height <= vh, d ? `at ${Math.round(d.x)},${Math.round(d.y)} ${Math.round(d.width)}x${Math.round(d.height)}` : 'not shown');
    await shot(page, `6_${name}_viewer_menu`);
    await page.locator('#r360Drop [data-place="site"]').tap();
  } else { await shot(page, `6_${name}_viewer_bar`); await place(page, 'site').tap(); }
  await page.waitForSelector('.run'); await page.waitForTimeout(800);
  B = await bar(page);
  const bb = await page.locator('#r360Back').boundingBox();
  check(`${name}: site page Back at the top, inside the screen`, B.back && bb.y < 80 && bb.x >= 0 && bb.x + bb.width <= vw, `at ${Math.round(bb.x)},${Math.round(bb.y)} ${Math.round(bb.width)}x${Math.round(bb.height)}`);
  await shot(page, `7_${name}_site_top`);
  const ob = await page.locator('.run a.pri').first().boundingBox();
  check(`${name}: "Open 360" on a run card inside the screen`, ob && ob.x + ob.width <= vw && ob.height >= 24, `${Math.round(ob.width)}x${Math.round(ob.height)}`);
  await page.locator('#r360Back').tap(); await page.waitForURL(/\/run\//); await ready(page);
  const p1 = await viewNow(page);
  check(`${name}: back at the same moment`, same(p0, p1), fmtV(p0, p1));
  await page.goto(SITE + `compare.html?run=${RUN_V}&stop=2`); await page.waitForTimeout(2000);
  B = await bar(page);
  check(`${name}: compare page bar inside the screen`, B && B.x >= 0 && B.x + B.w <= vw && B.y < 80, `at ${Math.round(B.x)},${Math.round(B.y)} ${Math.round(B.w)}x${Math.round(B.h)}${B.folded ? ' folded' : ''}`);
  await shot(page, `8_${name}_compare_top`);
  await page.context().close();
}

// ---- 7. the capture wizard (optional): the bar in its header, and Site / 360 of the chosen session
if (WIZ) {
  page = await newPage(D);
  await page.goto(WIZ); await page.evaluate(s => { const k = 'robot360_wizard_v2', S = JSON.parse(localStorage.getItem(k) || '{}'); S.session = s; S.v = 4; localStorage.setItem(k, JSON.stringify(S)); }, RUN_V);
  await page.reload(); await page.waitForTimeout(2500);
  B = await bar(page);
  check('wizard: the same bar, "Wizard" current, places in order', B && B.cur === 'Wizard' && inOrder(B), B && B.places.join(' · '));
  await shot(page, '9_wizard_bar');
  await place(page, 'site').click(); await page.waitForURL(u => u.port === new URL(SITE).port, { timeout: 40000 }); await page.waitForSelector('.run'); await page.waitForTimeout(800);
  B = await bar(page);
  check('wizard -> Site: the site page of the session, Back to the wizard', B.back && /wizard/.test(B.backText) && await page.locator('.run.here').count() === 1, B.backText);
  await page.click('#r360Back'); await page.waitForURL(u => u.port === new URL(WIZ).port); await page.waitForSelector('#r360nav .r360-i.cur', { timeout: 10000 });
  check('... Back returns to the wizard, the same session still chosen', (await bar(page)).cur === 'Wizard' && await page.evaluate(() => JSON.parse(localStorage.getItem('robot360_wizard_v2') || '{}').session) === RUN_V);
  await place(page, '360').click(); await page.waitForURL(u => /^836\d$/.test(u.port), { timeout: 40000 }); await ready(page);
  B = await bar(page);
  check('wizard -> 360: the session\'s own viewer, Back to the wizard, Wizard not greyed', B.cur === '360' && /wizard/.test(B.backText) && !B.off.includes('Wizard'), B.backText);
  await page.context().close();
}

check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} of ${results.length} checks FAILED` : `all ${results.length} checks passed`);
process.exit(bad ? 1 : 0);
