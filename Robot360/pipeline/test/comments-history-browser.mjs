// Browser check (Playwright + Chromium) for note/issue comments and change history in both the standalone 360
// viewer and the site viewer (desktop, tablet, phone), using the synthetic site from test/compare-synthetic.mjs:
//   node test/compare-synthetic.mjs <scratch>/data --w 512
//   ROBOT360_DATA=<scratch>/data node viewer-template/serve.mjs --session 2026-12-01_0900_compare_synth --local-only  (8360)
//   ROBOT360_DATA=<scratch>/data node robot360.mjs view --site compare-test --local-only                               (8370)
//   node test/comments-history-browser.mjs [--viewer http://127.0.0.1:8360/] [--site http://127.0.0.1:8370/] [--shots <dir>]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }

const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const VIEWER = opt('--viewer', 'http://127.0.0.1:8360/'), SITE = opt('--site', 'http://127.0.0.1:8370/');
const SHOTS = opt('--shots'); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const R1 = '2026-12-01_0900_compare_synth', R2 = '2026-12-04_1430_compare_synth';
const results = [];
const check = (what, ok, detail = '') => { results.push({ what, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(56)} ${detail}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };

const browser = await playwright.chromium.launch();
const errors = [];
const watch = p => {
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_CONNECTION_REFUSED/.test(m.text())) errors.push(m.text()); });
};

// ---------------- 1. Standalone 360 viewer ----------------
const ctx1 = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
const page = await ctx1.newPage(); watch(page);
await fetch(VIEWER + 'api/notes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [] }) });
await page.goto(VIEWER);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__viewer && window.__notes && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 });
await page.waitForTimeout(500);

// Create a new note
await page.evaluate(async () => { const N = window.__notes; N.startDrawing(); N.addVertex(760, 420); await N.finishDrawing(); });
await page.waitForSelector('#noteCard:not(.hidden)');
check('new note card has no comments section & 1 textarea',
  (await page.locator('#noteCard .nc-act').count()) === 0 && (await page.locator('#noteCard textarea').count()) === 1);
await page.locator('#noteCard textarea').fill('Exposed rebar near column');
await page.locator('#noteCard .nc-author').fill('Ali');
await page.locator('#noteCard .nc-btns .primary').click();
await page.waitForTimeout(600);

// Reopen from notes list & test comments
await page.keyboard.press('l');
await page.waitForSelector('#notesPanel:not(.hidden) .np-item');
await page.locator('#notesPanel .np-item .np-l1').first().click();
await page.waitForSelector('#noteCard:not(.hidden)');
check('reopened note shows Comments & History (1) tabs',
  (await page.locator('#noteCard .nc-tabs button').nth(0).textContent()) === 'Comments' &&
  (await page.locator('#noteCard .nc-tabs button').nth(1).textContent()) === 'History (1)');
check('comment name starts empty (never filled in)', (await page.locator('#noteCard .nc-cby').inputValue()) === '');

// Refuse empty name
await page.locator('#noteCard .nc-ctxt').fill('Needs epoxy coat');
await page.locator('#noteCard .nc-cpost').click();
await page.waitForTimeout(200);
check('posting comment without name is refused',
  (await page.locator('#noteCard .nc-cby.nc-need').count()) === 1 && (await page.locator('#noteCard .nc-cmt').count()) === 0);

// Post valid comment
await page.locator('#noteCard .nc-cby').fill('Site Lead');
await page.locator('#noteCard .nc-cpost').click();
await page.waitForSelector('#noteCard .nc-cmt');
check('comment added, name & text cleared, list updated',
  (await page.locator('#noteCard .nc-cby').inputValue()) === '' &&
  (await page.locator('#noteCard .nc-ctxt').inputValue()) === '' &&
  (await page.locator('#noteCard .nc-tabs button').nth(0).textContent()) === 'Comments (1)' &&
  (await page.locator('#notesPanel .np-cmt').textContent()).includes('1'));
await shot(page, '01_viewer_comments_desktop');

// Reload & check persistence + search + list badge
await page.reload();
await page.waitForFunction(() => window.__notes && window.__notes.doc.items.length === 1, null, { timeout: 20000 });
await page.keyboard.press('l');
await page.waitForSelector('#notesPanel:not(.hidden) .np-item');
await page.locator('#npSearch').fill('epoxy');
await page.waitForTimeout(150);
const searchHit = await page.locator('#notesPanel .np-item').count();
await page.locator('#npSearch').fill('');
await page.waitForTimeout(100);
check('comment persists across reload & matches search', searchHit === 1 && (await page.locator('#notesPanel .np-cmt').textContent()).includes('1'));

// Edit fields & verify History tab
await page.locator('#notesPanel .np-item .np-l1').first().click();
await page.waitForSelector('#noteCard:not(.hidden)');
await page.locator('#noteCard .nc-seg:not(.nc-tabs) button', { hasText: 'In progress' }).click();
await page.locator('#noteCard .nc-sevrow .nc-seg button', { hasText: '4' }).click();
await page.locator('#noteCard .nc-assignee').fill('Team B');
await page.locator('#noteCard input[type=date]').fill('2026-12-20');
await page.locator('#noteCard .nc-btns .primary').click();
await page.waitForTimeout(600);

await page.reload();
await page.waitForFunction(() => window.__notes && window.__notes.doc.items.length === 1, null, { timeout: 20000 });
await page.evaluate(() => window.__notes.openCard(window.__notes.doc.items[0]));
await page.waitForSelector('#noteCard:not(.hidden)');
await page.locator('#noteCard .nc-tabs button', { hasText: 'History' }).click();
await page.waitForTimeout(150);
const histText = await page.locator('#noteCard .nc-clist').textContent();
check('history logs status, severity, assignee, due & created',
  histText.includes('Status: Open → In progress') && histText.includes('Severity: 2 Minor → 4 High') &&
  histText.includes('Assigned to: none → Team B') && histText.includes('Due date: none → 2026-12-20') && histText.includes('Created'),
  histText.replace(/\s+/g, ' ').slice(0, 120));
await shot(page, '02_viewer_history_desktop');

// Print report & CSV export
await page.keyboard.press('l');
await page.waitForSelector('#notesPanel:not(.hidden)');
await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
await page.click('#npPrint');
await page.waitForTimeout(300);
const printTxt = await page.locator('#printSheet').textContent();
check('printable notes report includes comments', printTxt.includes('Site Lead') && printTxt.includes('Needs epoxy coat'));
await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
const dlP = page.waitForEvent('download');
await page.click('#npCsv');
const dl = await dlP, csvTxt = readFileSync(await dl.path(), 'utf8');
check('CSV export includes comments_count, comments, history_count',
  csvTxt.includes('comments_count,comments,history_count') && csvTxt.includes('Site Lead: Needs epoxy coat'));
await ctx1.close();

// Tablet & Phone viewer screenshots + fit check
for (const [label, vp, touch] of [['tablet', { width: 1180, height: 820 }, true], ['phone', { width: 390, height: 844 }, true]]) {
  const ctxM = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const pm = await ctxM.newPage(); watch(pm);
  await pm.goto(VIEWER + '#note=1');
  await pm.waitForSelector('#noteCard:not(.hidden)', { timeout: 25000 });
  await pm.waitForTimeout(400);
  const fit = await pm.evaluate(() => { const r = document.getElementById('noteCard').getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1 && r.bottom <= innerHeight + 1; });
  check(`${label} viewer note card with comments fits screen`, fit);
  await shot(pm, `03_viewer_comments_${label}`);
  await ctxM.close();
}

// ---------------- 2. Site viewer (runs + Inspection panel + site page + report) ----------------
const ctx2 = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const sp = await ctx2.newPage(); watch(sp);
// Reset R1 notes and seed one world-pinned note (#100) + create one UI note (#1)
await sp.goto(`${SITE}run/${R1}/`);
await sp.waitForFunction(() => window.__viewer && window.__notes && window.__runPanel && window.__runPanel.run, null, { timeout: 30000 });
await sp.waitForTimeout(400);
await sp.evaluate(async () => {
  await fetch('api/notes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [] }) });
  const N = window.__notes; N.startDrawing(); N.addVertex(760, 420); await N.finishDrawing();
});
await sp.waitForSelector('#noteCard:not(.hidden)');
await sp.locator('#noteCard textarea').fill('Crack by east doorway');
await sp.locator('#noteCard .nc-author').fill('Inspector A');
await sp.locator('#noteCard .nc-btns .primary').click();
await sp.waitForTimeout(700);

// Post comment & edit status on #1 in R1
await sp.evaluate(() => window.__notes.openCard(window.__notes.doc.items[0]));
await sp.waitForSelector('#noteCard:not(.hidden)');
await sp.locator('#noteCard .nc-cby').fill('Hafiz');
await sp.locator('#noteCard .nc-ctxt').fill('Check next visit');
await sp.locator('#noteCard .nc-cpost').click();
await sp.waitForSelector('#noteCard .nc-cmt');
await sp.locator('#noteCard .nc-seg:not(.nc-tabs) button', { hasText: 'In progress' }).click();
await sp.locator('#noteCard .nc-btns .primary').click();
await sp.waitForTimeout(700);

// Also add a world-pinned note (#2) on R1 so R2 sees it in 360 view + Inspection panel
await sp.evaluate(async () => {
  const items = window.__notes.doc.items;
  const worldItem = {
    id: 'n_world_check', num: 2, category: 'Damage', status: 'Open', severity: 3, notes: 'Wall dent at stop 1', author: 'Inspector A',
    assignee: '', due: '', created: new Date().toISOString(), updated: new Date().toISOString(), frame: 20, t: 2,
    view: { lon: 0, pitch: 0, fov: 90 }, dirs: [[0, 0]], anchor: 'world',
    world: { pts: [[4.5, 5.9, 1.2]], c: [4.5, 5.9, 1.2], normal: [0, -1, 0], cam: [4.5, 1.5, 1.2], dist: 4.4, src: 'lidar' },
    robot: { x: 4.5, y: 1.5, heading: 0 }, snapshot: null,
  };
  await fetch('api/notes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [...items, worldItem] }) });
});

// Open R2 at #note=2, mark "still there" in Inspection panel while card History tab is open
await sp.goto(`${SITE}run/${R2}/#note=2`);
await sp.waitForSelector('#noteCard:not(.hidden)', { timeout: 30000 });
await sp.waitForFunction(() => window.__runPanel && window.__runPanel.run, null, { timeout: 20000 });
await sp.locator('#noteCard .nc-tabs button', { hasText: 'History' }).click();
await sp.keyboard.press('i');
await sp.waitForSelector('#rpPanel:not(.hidden) .rp-it');
await sp.fill('#rpWho', 'Inspector B');
await sp.locator('#rpList .rp-it', { hasText: '#2' }).locator('button', { hasText: 'still there' }).click();
await sp.waitForTimeout(700);
const r2Hist = await sp.locator('#noteCard .nc-clist').textContent();
check('Inspection mark updates open note card History live',
  r2Hist.includes('Marked still there') && r2Hist.includes('Inspector B'),
  r2Hist.replace(/\s+/g, ' ').slice(0, 120));
await shot(sp, '04_site_run_history_live');

// Open Site page, expand Comments (1) on #1, test empty name + valid comment + History tab
await sp.goto(`${SITE}?floor=L3`);
await sp.waitForSelector('#issues tr .act button', { timeout: 20000 });
await sp.locator('#issues tr', { hasText: '#1' }).locator('button', { hasText: 'Comments (1)' }).click();
await sp.waitForSelector('tr.iss-det .iss-cmt');
check('site page shows existing comment & empty name input',
  (await sp.locator('tr.iss-det .iss-cmt').textContent()).includes('Check next visit') &&
  (await sp.locator('tr.iss-det .iss-cby').inputValue()) === '');
await sp.locator('tr.iss-det .iss-ctxt').fill('Confirmed on site');
await sp.locator('tr.iss-det button', { hasText: 'Post' }).click();
await sp.waitForTimeout(200);
check('site page refuses comment without name', (await sp.locator('tr.iss-det .iss-cby.need').count()) === 1);
await sp.locator('tr.iss-det .iss-cby').fill('JKR Engineer');
await sp.locator('tr.iss-det button', { hasText: 'Post' }).click();
await sp.waitForFunction(() => document.querySelectorAll('tr.iss-det .iss-cmt').length === 2, null, { timeout: 10000 });
check('site page saves comment, clears inputs, updates count',
  (await sp.locator('tr.iss-det .iss-cby').inputValue()) === '' &&
  (await sp.locator('tr.iss-det .iss-ctxt').inputValue()) === '' &&
  (await sp.locator('#issues tr', { hasText: '#1' }).locator('button', { hasText: 'Comments (2)' }).count()) === 1);
await shot(sp, '05_site_comments_desktop');

await sp.locator('tr.iss-det .iss-tabs button', { hasText: 'History' }).click();
await sp.waitForSelector('tr.iss-det .iss-hist');
const siteHist = await sp.locator('tr.iss-det .iss-clist').textContent();
check('site page History tab shows raised & status edit',
  siteHist.includes('Raised in') && siteHist.includes('Status: Open → In progress'),
  siteHist.replace(/\s+/g, ' ').slice(0, 120));
await shot(sp, '06_site_history_desktop');

// Phone site page check
await sp.setViewportSize({ width: 390, height: 844 });
await sp.locator('tr.iss-det .iss-tabs button', { hasText: 'Comments' }).click();
await sp.waitForTimeout(250);
const phoneSiteOk = await sp.evaluate(() => {
  const b = document.querySelector('.iss-detbox').getBoundingClientRect();
  return b.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
});
check('phone site page issue drawer fits without horizontal scroll', phoneSiteOk);
await shot(sp, '07_site_comments_phone');

// Run report includes comments
await sp.setViewportSize({ width: 1600, height: 900 });
await sp.goto(`${SITE}report/${R1}`);
const repTxt = await sp.textContent('body');
check('run report shows issue comments', repTxt.includes('Hafiz: Check next visit') && repTxt.includes('JKR Engineer: Confirmed on site'));
await shot(sp, '08_site_report');

check('no script errors on any page', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();

const fails = results.filter(r => !r.ok).length;
console.log(`\n${results.length - fails} of ${results.length} checks passed${SHOTS ? `; screenshots in ${SHOTS}` : ''}`);
process.exitCode = fails ? 1 : 0;
