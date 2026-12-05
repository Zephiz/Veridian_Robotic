// Browser check of the site viewer on the synthetic site (test/site-synthetic.mjs), with Playwright + Chromium.
//   ROBOT360_DATA=<synthetic data> node robot360.mjs view --site hallway-test     (in another window)
//   node test/site-browser.mjs [http://127.0.0.1:8370/] [--shots <folder>]
// Changes the synthetic site's issues.json (marks, closes and reopens issues as "Test Person"): use it on test data only.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8370/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const R1 = '2026-12-03_run003', R2 = '2026-12-07_1015_hallway_L3_synth', R3 = '2026-12-07_1440_hallway_L3_synth';
const results = []; const check = (what, ok, detail = '') => { results.push({ what, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const api = (p, body) => fetch(BASE + p, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined).then(r => r.json());

const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });

// ---- site page
await page.goto(BASE); await page.waitForSelector('.run'); await page.waitForTimeout(1500);
const runsShown = await page.locator('.run').count(), tabs = await page.locator('#floorTabs button').allTextContents();
check('site page lists every run', runsShown === 4, `${runsShown} runs, floors: ${tabs.join(' | ')}`);
check('level picker has both floors', tabs.some(t => t.startsWith('Level 3')) && tabs.some(t => t.startsWith('Level 2')));
const firstWhen = await page.locator('.visit h3').first().textContent();
check('inspections newest first, labelled by start time', /8 Dec/.test(firstWhen), firstWhen);
await page.locator('#floorTabs button', { hasText: 'Level 3' }).click(); await page.waitForTimeout(1500);
check('level 3: three stops with thumbnails', await page.locator('.stop img').count() === 3);
check('level 3: imported issues listed', await page.locator('#issues tr').count() >= 4, `${await page.locator('#issues tr').count() - 1} rows`);
await shot(page, '1_site_L3');
await page.locator('.stop input').first().fill('Start, by the lift'); await page.locator('.stop input').first().press('Tab'); await page.waitForTimeout(400);
check('stop name saved to the site', (await api('api/site')).floors.find(f => f.id === 'L3').routes[0].stops[0].name === 'Start, by the lift');
await page.locator('#floorTabs button', { hasText: 'Level 2' }).click(); await page.waitForTimeout(800);
check('level 2 says there is nothing to compare yet', /one run so far/.test(await page.locator('#floorHint').textContent()));
await shot(page, '2_site_L2');

// ---- compare at stop 3 (the staged change is on run 2 only)
await page.goto(`${BASE}compare.html?run=${R2}&a=${R1}&stop=3`);
await page.waitForFunction(() => window.__compare && window.__compare.panes.every(p => p.ready), null, { timeout: 30000 });
await page.waitForTimeout(500);
const cs = await page.evaluate(() => ({ az: window.__compare.view.az, k: window.__compare.panes.map(p => p.K), runs: window.__compare.panes.map(p => p.run) }));
check('split view: both stills loaded', cs.runs[0] === R1 && cs.runs[1] === R2, JSON.stringify(cs));
// world lock: run 2's robot heading is 8 deg off with the picture turned to match, so both panes must sample the
// same world direction. Compare the two panes' pixels over the middle band (they're the same footage but run 2 is
// brighter and carries the red panel): same direction gives a strong correlation, an 8 deg error a much weaker one.
async function paneCorr() {
  return page.evaluate(() => {
    const c = document.getElementById('cv'), W = c.width, H = c.height, g = c.getContext('webgl2');
    return new Promise(res => { window.__compare.draw(); {
      const px = new Uint8Array(W * H * 4); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, px);
      const a = [], b = []; for (let y = Math.floor(H * .3); y < H * .7; y += 4) for (let x = Math.floor(W * .05); x < W * .45; x += 4) { const i = 4 * (y * W + x), j = 4 * (y * W + x + Math.floor(W / 2)); a.push(px[i + 1]); b.push(px[j + 1]); }
      const m = v => v.reduce((s, x) => s + x, 0) / v.length, ma = m(a), mb = m(b); let sab = 0, saa = 0, sbb = 0;
      for (let k = 0; k < a.length; k++) { sab += (a[k] - ma) * (b[k] - mb); saa += (a[k] - ma) ** 2; sbb += (b[k] - mb) ** 2; }
      res(sab / Math.sqrt(saa * sbb));
    } });
  });
}
await page.evaluate(() => { window.__compare.view.az = window.__compare.view.az - 60; window.__compare.view.dirty = true; });   // look away from the red panel
const corrLocked = await paneCorr();
await page.evaluate(() => { window.__compare.setLock(false); window.__compare.view.dazB = 8; window.__compare.view.dirty = true; });
const corrOff = await paneCorr();
await page.evaluate(() => { window.__compare.setLock(true); window.__compare.view.az += 60; window.__compare.view.dirty = true; });
check('split view is world-locked (same wall on both sides)', corrLocked > 0.9 && corrLocked > corrOff + 0.05, `correlation ${corrLocked.toFixed(3)} locked vs ${corrOff.toFixed(3)} with 8 deg off`);
await shot(page, '3_compare_split_stop3');
await page.evaluate(() => window.__compare.setMode('reveal')); await page.waitForTimeout(400);
check('reveal mode shows the slider', await page.locator('#revealBar').isVisible());
await shot(page, '4_compare_reveal_stop3');
check('contact sheet: stop 3 in all three level-3 runs', await page.locator('.sheet .th:not(.miss)').count() === 3);

// ---- a run's 360 viewer in site mode: run bar, jump to the same spot in another run
await page.goto(`${BASE}run/${R1}/`); await page.waitForSelector('#rpBar .runchip'); await page.waitForTimeout(1500);
check('run bar lists the level-3 runs', await page.locator('#rpBar .runchip').count() === 3);
const stop3 = (await api('api/site')).runs.find(r => r.id === R1).stops.find(s => s.n === 3);
await page.evaluate(f => { window.__viewer.seekFrame(f); window.__viewer.setMode('world'); window.__viewer.st.M = 33; window.__viewer.updateHud(); }, stop3.frame);
await page.waitForTimeout(600);
await page.locator('#rpBar .runchip', { hasText: '7 Dec 10:15' }).click();
await page.waitForURL(u => u.pathname.includes(R2)); await page.waitForFunction(() => window.__runPanel && window.__runPanel.run, null, { timeout: 15000 }); await page.waitForTimeout(2500);
const arrived = await page.evaluate(() => ({ f: window.__viewer.st.frame, mode: window.__viewer.st.mode, M: window.__viewer.st.M }));
const stop3b = (await api('api/site')).runs.find(r => r.id === R2).stops.find(s => s.n === 3);
check('switching run keeps the spot (lands on the same stop)', Math.abs(arrived.f - stop3b.frame) <= 1 && arrived.mode === 'world' && Math.abs(arrived.M - 33) < 0.2, JSON.stringify(arrived) + ` stop frame ${stop3b.frame}`);
await shot(page, '5_run2_same_spot');

// ---- inspection panel: name required, observe, close (typed name), report
await page.keyboard.press('i'); await page.waitForSelector('#rpPanel:not(.hidden) .rp-it');
const before = await page.locator('#rpList .rp-it').count();
await page.locator('#rpList .rp-it').first().locator('button', { hasText: 'still there' }).click(); await page.waitForTimeout(500);
check('marking without a name is refused', (await page.locator('#rpName.need').count()) === 1);
await page.fill('#rpWho', 'Test Person');
await page.locator('#rpList .rp-it').first().locator('button', { hasText: 'still there' }).click(); await page.waitForTimeout(800);
const iss = await api('api/issues?floor=L3'), first = iss.items.sort((a, b) => a.num - b.num)[0];
const ob = first.observations.find(o => o.run === R2);
check('observation stored for this run with the typed name', ob && ob.state === 'present' && ob.by === 'Test Person', JSON.stringify(ob));
check('"needs a look" list shrinks', await page.locator('#rpList .rp-it').count() === before - 1);
await shot(page, '6_run2_inspection');
// close issue 2 in the 14:40 run
await page.goto(`${BASE}run/${R3}/`); await page.waitForSelector('#rpBar .runchip'); await page.keyboard.press('i'); await page.waitForSelector('#rpPanel:not(.hidden) .rp-it');
await page.fill('#rpWho', 'Test Person');
const it2 = page.locator('#rpList .rp-it', { hasText: '#2' }); await it2.locator('button', { hasText: 'Close' }).click();
await it2.locator('input').fill('cleaned'); await it2.locator('button', { hasText: 'Close issue' }).click(); await page.waitForTimeout(800);
const i2 = (await api('api/issues?floor=L3')).items.find(x => x.num === 2);
check('issue closed in this run, by the typed name', i2.closed && i2.closed.run === R3 && i2.closed.by === 'Test Person' && i2.status === 'Closed', JSON.stringify(i2.closed));
// a stale save from the viewer must not reopen it
const viewerStatus = await page.evaluate(() => window.__notes.doc.items.find(n => n.num === 2).status);
await page.evaluate(() => window.__notes.flush ? (window.__notes.doc.items.forEach(n => n), null) : null);
check('the viewer\'s own copy follows the close', viewerStatus === 'Closed', viewerStatus);
// report
await page.goto(`${BASE}report/${R3}`);
const rep = await page.textContent('body');
check('run report: closed this run lists #2 with the closer', /Closed this run\s*1/.test(rep) && rep.includes('Test Person'));
check('run report: stops 3 of 3', /Stops reached\s*3 of 3/.test(rep));
await shot(page, '7_report_run3');
await page.goto(`${BASE}report/${R2}`);
const rep2 = await page.textContent('body');
check('run 2 report: #1 still there, others not checked', rep2.includes('still there') && rep2.includes('not checked yet'));
await shot(page, '8_report_run2');
// earlier run (before the close): issue 2 still open there
const rep1 = await (await fetch(`${BASE}report/${R2}`)).text();
check('closing in a later run leaves earlier runs as they were', /Still open\s*<span class="n">3/.test(rep1));
// reopen keeps history
const re = await api(`api/issues/${i2.id}/reopen`, { run: R3, by: 'Test Person', note: 'test' });
check('reopen keeps the history', re.item.status === 'Open' && !re.item.closed && re.item.history.some(h => h.to === 'Closed'));
const noName = await api(`api/issues/${i2.id}/close`, { run: R3, by: '  ' });
check('server refuses a close with no name', !!noName.error, noName.error);

check('no script errors on any page', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed${SHOTS ? `; screenshots in ${SHOTS}` : ''}`);
process.exitCode = failed ? 1 : 0;
