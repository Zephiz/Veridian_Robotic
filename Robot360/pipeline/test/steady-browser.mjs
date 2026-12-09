// Browser check of Steady view (index.html, Display menu) on the run 003 test viewer, with Playwright + Chromium.
//   node test/viewer-run003.mjs <fixtures/run003> <scratch>   then   node viewer-template/serve.mjs --session <scratch>
//   node test/steady-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Checks: on by default and in the Display menu; following the robot, the view direction shakes far less with it on;
// switching keeps the view where it is; pointing at a plan direction still lands on it exactly (the exact camera);
// Locked holds the plan direction; the setting is remembered after a reload.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const results = [];
function check(what, value, ok) { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(42)} ${value}`); }

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
await page.goto(BASE); await page.evaluate(() => localStorage.removeItem('robot360.steadyView')); await page.reload();
await page.waitForFunction(() => window.__viewer && window.__viewer.st, null, { timeout: 30000 });
await page.waitForTimeout(1500);

check('on by default', String(await page.evaluate(() => window.__viewer.st.steady)), await page.evaluate(() => window.__viewer.st.steady === true));
await page.click('#dispBtn');
const box = page.locator('label.tl-chk', { hasText: 'Steady view' });
check('Steady view in the Display menu, ticked', `${await box.count()} found`, (await box.count()) === 1 && await box.locator('input').isChecked());
await page.keyboard.press('Escape');

// direction shake while following the robot (high-pass over 0.5 s), frames of the real-video stretch
const jitter = await page.evaluate(() => {
  const V = window.__viewer, st = V.st, fps = V.FPS || window.TOUR.fps, out = {};
  V.setMode('follow'); st.rel = 0;
  for (const on of [false, true]) {
    V.setSteady(on); st.rel = 0;
    const a = []; for (let i = 760; i < 1340; i++) a.push(V.viewMapHeading(i));
    for (let i = 1; i < a.length; i++) a[i] = a[i - 1] + (((a[i] - a[i - 1]) % 360) + 540) % 360 - 180;
    const sig = 0.5 * fps, r = Math.ceil(3 * sig); let ss = 0, n = 0;
    for (let i = r; i < a.length - r; i++) { let s = 0, t = 0; for (let k = -r; k <= r; k++) { const w = Math.exp(-0.5 * (k / sig) ** 2); s += w * a[i + k]; t += w; } ss += (a[i] - s / t) ** 2; n++; }
    out[on ? 'on' : 'off'] = Math.sqrt(ss / n);
  }
  return out;
});
check('view shakes less following the robot', `${jitter.off.toFixed(2)} deg rms off, ${jitter.on.toFixed(2)} deg on`, jitter.on < jitter.off * 0.6);

const keep = await page.evaluate(() => {
  const V = window.__viewer; V.seekFrame ? V.seekFrame(1000) : (V.st.frame = 1000); V.setView(37, -5);
  const a = V.viewLon(); V.setSteady(false); const b = V.viewLon(); V.setSteady(true); const c = V.viewLon(); return [a, b, c];
});
check('switching keeps the view where it is', keep.map(v => v.toFixed(2)).join(' / '), Math.abs(keep[0] - keep[1]) < 0.01 && Math.abs(keep[1] - keep[2]) < 0.01);

const aim = await page.evaluate(() => {
  const V = window.__viewer, r = [];
  for (const mode of ['follow', 'world']) { V.setMode(mode); V.lookAz(-123.4); r.push(V.viewMapHeading()); }
  return r;
});
check('pointing at a plan direction lands on it', aim.map(v => v.toFixed(3)).join(' / ') + ' (asked -123.4)', aim.every(v => Math.abs(v + 123.4) < 0.01));

const locked = await page.evaluate(() => {   // frames 800-1000: the robot turns about 90 deg
  const V = window.__viewer; V.setMode('world'); V.lookAz(45); const r = [];
  for (let i = 800; i <= 1000; i += 10) r.push(V.viewMapHeading(i));
  return { lo: Math.min(...r), hi: Math.max(...r), turn: V.fh(1000) - V.fh(800), share: V.steadyTrack.turnShare };
});
check('Locked holds the plan direction in a turn', `${locked.lo.toFixed(2)} to ${locked.hi.toFixed(2)} deg (asked 45) while the robot turns ${locked.turn.toFixed(0)} deg; picture turns with the robot ${locked.share.toFixed(2)}`, locked.lo > 44.9 && locked.hi < 45.1);

await page.evaluate(() => { window.__viewer.setMode('follow'); window.__viewer.setSteady(false); });
await page.reload(); await page.waitForFunction(() => window.__viewer && window.__viewer.st, null, { timeout: 30000 });
check('switched off stays off after a reload', String(await page.evaluate(() => window.__viewer.st.steady)), await page.evaluate(() => window.__viewer.st.steady === false));
await page.evaluate(() => window.__viewer.setSteady(true));
if (SHOTS) {
  mkdirSync(SHOTS, { recursive: true }); await page.click('#dispBtn'); await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, 'steady_display_menu.png') }); console.log(`      screenshot: ${join(SHOTS, 'steady_display_menu.png')}`);
}
await browser.close();
const bad = results.filter(r => !r).length;
console.log(`\n${bad ? `${bad} of ${results.length} checks FAILED` : `all ${results.length} checks passed`}`);
process.exit(bad ? 1 : 0);
