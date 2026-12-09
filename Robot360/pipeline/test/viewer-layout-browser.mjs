// Browser check of the viewer's screen layout on a laptop screen (1536 x 730, Hafiz's laptop with the browser bars),
// from the Feedback items of 9 Dec: the run box top left with its details open must not push the notes list off the
// screen; the robot camera moves beside the open list; the 360 | Cloud buttons stay inside their frame; the rail fits
// without scrolling; in the cloud's free view the eye's cone on the floor plan turns while dragging; Clear in the
// measurement list asks, deletes all, and Undo / Ctrl+Z bring them back.
//   node test/viewer-run003.mjs <fixtures/run003> <scratch>      then   node viewer-template/serve.mjs --session <scratch>
//   node test/viewer-layout-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Adds and deletes measurements in that scratch viewer: use it on test data only. The robot-camera checks run when the
// session has a front-camera video (the run 003 test viewer has none: they are skipped and say so).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(46)} ${detail}`); };
const browser = await playwright.chromium.launch(), errors = [];
async function open(details) {
  const page = await browser.newPage({ viewport: { width: 1536, height: 730 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(d => { localStorage.setItem('robot360.hud', d); }, details ? '1' : '0');
  await page.goto(BASE); await page.waitForFunction(() => window.__viewer && window.__layout && window.__viewer.pv.readyState >= 1, null, { timeout: 30000 });
  await page.waitForTimeout(800); return page;
}
const boxes = page => page.evaluate(() => {
  const r = id => { const e = document.getElementById(id); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  const rail = document.getElementById('lyRail');
  return { rail: r('lyRail'), pill: r('lyPill'), notes: r('notesPanel'), cam: r('camPanel'), bar: r('bar'), sw: r('lyModeSw'), b360: r('lySw360'), bCl: r('lySwCloud'), scrolls: rail.scrollHeight > rail.clientHeight + 1, H: innerHeight };
});
try {
  // ---- 1. run box top left; with its details open, the notes list still has the left side down to the bar
  let page = await open(true);
  await page.keyboard.press('l'); await page.waitForTimeout(400);
  let B = await boxes(page);
  check('run box top left, beside the rail', B.pill && B.pill.t < 20 && B.pill.l > B.rail.r, `run box at ${Math.round(B.pill.l)},${Math.round(B.pill.t)}`);
  check('notes list under the open run box', B.notes && B.notes.t >= B.pill.b && B.notes.t < B.pill.b + 30, `list top ${Math.round(B.notes.t)}, run box bottom ${Math.round(B.pill.b)}`);
  check('notes list tall, down to the bar', B.notes && B.notes.b - B.notes.t > 300 && B.notes.b <= B.bar.t, `${Math.round(B.notes.b - B.notes.t)} px high`);
  if (B.cam) {
    check('robot camera beside the open list', B.cam.l >= B.notes.r && B.cam.b <= B.bar.t, `camera at x ${Math.round(B.cam.l)}`);
    await page.keyboard.press('l'); await page.waitForTimeout(300); const C = await boxes(page);
    check('robot camera back under the rail side', C.cam.l < B.notes.r, `camera at x ${Math.round(C.cam.l)}`);
    await page.keyboard.press('l'); await page.waitForTimeout(300);
  } else console.log('skip  robot camera checks                           (this session has no front-camera video)');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'layout_details_and_notes.png') });
  // ---- 2. the 360 | Cloud switch: both buttons inside their frame; the rail fits without scrolling
  const inside = (a, f) => a && f && a.l >= f.l - 0.5 && a.r <= f.r + 0.5;
  check('360 and Cloud buttons inside their frame', inside(B.b360, B.sw) && inside(B.bCl, B.sw), `frame ${Math.round(B.sw.l)}-${Math.round(B.sw.r)}, 360 ${Math.round(B.b360.l)}-${Math.round(B.b360.r)}`);
  check('rail fits without scrolling (360)', !B.scrolls && B.rail.b <= B.bar.t);
  await page.close();
  // ---- 3. cloud: free view, drag to look around: the plan's cone turns with every move
  page = await open(false);
  await page.click('#lySwCloud'); await page.waitForTimeout(2500); B = await boxes(page);
  check('rail fits without scrolling (Cloud)', !B.scrolls && B.rail.b <= B.bar.t);
  check('360 and Cloud buttons inside their frame (Cloud)', inside(B.b360, B.sw) && inside(B.bCl, B.sw));
  await page.click('#lyC_view'); await page.click('#lyC_free'); await page.waitForTimeout(600);   // View menu (b1af)
  const plan = () => page.evaluate(() => document.querySelector('#mapPanel canvas').toDataURL());
  const y0 = await page.evaluate(() => window.__cloud.cam.yaw); let turned = 0; const steps = 6;
  await page.mouse.move(760, 360); await page.mouse.down();
  for (let k = 1; k <= steps; k++) {
    const before = await plan(); await page.mouse.move(760 + k * 40, 360);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (await plan() !== before) turned++;
  }
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'layout_free_view_cone.png'), clip: { x: 1160, y: 0, width: 376, height: 430 } });
  await page.mouse.up();
  const y1 = await page.evaluate(() => window.__cloud.cam.yaw);
  check('free view: plan cone turns with the drag', turned === steps && Math.abs(y1 - y0) > 10, `${turned}/${steps} moves redrew the plan, view turned ${Math.abs(y1 - y0).toFixed(0)} deg`);
  // ---- 4. measurements: Clear asks, deletes all, Undo and Ctrl+Z bring them back
  await page.click('#lyC_view'); await page.click('#lyC_robot'); await page.waitForTimeout(600);
  const count = () => page.evaluate(() => window.__measure.doc.items.length), n0 = await count();
  for (const [x1, y1, x2, y2] of [[600, 300, 700, 330], [800, 250, 820, 420], [500, 420, 900, 430]]) {
    await page.keyboard.press('d'); await page.waitForTimeout(200); await page.mouse.click(x1, y1); await page.waitForTimeout(150); await page.mouse.click(x2, y2); await page.waitForTimeout(250); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  const n = await count(), clr = page.locator('#msPanel .ms-clear');
  check('measurements to clear', n >= n0 + 3, `${n}`);
  await clr.click(); await page.waitForTimeout(200);
  check('Clear: first click only asks', (await count()) === n && new RegExp(`Delete ${n}\\?`).test(await clr.textContent()), await clr.textContent());
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'layout_clear_asks.png'), clip: { x: 1100, y: 300, width: 436, height: 430 } });
  await clr.click(); await page.waitForTimeout(300);
  const toast = await page.locator('#msToast').textContent();
  check('Clear: second click deletes all, Undo offered', (await count()) === 0 && /Deleted all/.test(toast) && await page.locator('#msToast button').isVisible(), toast);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'layout_clear_deleted_undo.png') });
  await page.click('#msToast button'); await page.waitForTimeout(300);
  check('Clear: Undo brings them all back', (await count()) === n);
  await clr.click(); await page.waitForTimeout(4500);
  check('Clear: the ask runs out after 4 s', (await count()) === n && (await clr.textContent()) === 'Clear');
  await clr.click(); await clr.click(); await page.waitForTimeout(200); await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  check('Clear: Ctrl+Z undoes it too', (await count()) === n);
  // leave the scratch viewer as it was
  await page.evaluate(n0 => { const M = window.__measure; while (M.doc.items.length > n0 && M.undoDepth) M.undo(); }, n0);
  await page.close();
} catch (e) { check('layout check run', false, e.message.split('\n')[0]); }
check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} PASS${SHOTS ? `, screenshots in ${SHOTS}` : ''}`);
process.exit(results.every(Boolean) ? 0 : 1);
