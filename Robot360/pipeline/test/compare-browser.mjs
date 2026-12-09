// Browser check of the site viewer's compare page playing both sides (Playwright + Chromium), on the synthetic room
// site from test/compare-synthetic.mjs (needs no fixtures):
//   node test/compare-synthetic.mjs <scratch>/data
//   ROBOT360_DATA=<scratch>/data node robot360.mjs view --site compare-test      (in another window)
//   node test/compare-browser.mjs [http://127.0.0.1:8370/] [--shots <folder>]
// Read-only: it changes nothing in the site.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8370/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const R1 = '2026-12-01_0900_compare_synth', R2 = '2026-12-04_1430_compare_synth', R3 = '2026-12-08_1000_compare_synth';
const results = []; const check = (what, ok, detail = '') => { results.push({ what, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const dist = (a, b) => a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity;

const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const st = () => page.evaluate(() => window.__compare.state());
const C = (fn, arg) => page.evaluate(fn, arg);
// correlation of the two panes' pixels (split view, left half vs right half): same place, same direction = high
const paneCorr = () => C(() => {
  const c = document.getElementById('cv'), W = c.width, H = c.height, g = c.getContext('webgl2');
  window.__compare.draw(); const px = new Uint8Array(W * H * 4); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, px);
  const a = [], b = []; for (let y = Math.floor(H * .15); y < H * .85; y += 3) for (let x = Math.floor(W * .05); x < W * .45; x += 3) { const i = 4 * (y * W + x), j = 4 * (y * W + x + Math.floor(W / 2)); a.push(px[i] + px[i + 1] + px[i + 2]); b.push(px[j] + px[j + 1] + px[j + 2]); }
  const m = v => v.reduce((s, x) => s + x, 0) / v.length, ma = m(a), mb = m(b); let sab = 0, saa = 0, sbb = 0;
  for (let k = 0; k < a.length; k++) { sab += (a[k] - ma) * (b[k] - mb); saa += (a[k] - ma) ** 2; sbb += (b[k] - mb) ** 2; }
  return sab / Math.sqrt(saa * sbb);
});
const ready = () => page.waitForFunction(() => window.__compare && window.__compare.panes.every(p => p.ready), null, { timeout: 30000 });

// ---- opens at stop 1: latest run on the right, the one before on the left, full-size stills
await page.goto(`${BASE}compare.html`); await ready(); await page.waitForTimeout(600);
let s = await st();
check('opens at a stop with the two latest runs', s.where === 'stop' && s.panes[0].run === R2 && s.panes[1].run === R3 && s.panes.every(p => p.still), `A ${s.panes[0].run}, B ${s.panes[1].run}`);
const c0 = await paneCorr();
check('at the stop both sides look the same way in the building', c0 > 0.8, `pixel correlation ${c0.toFixed(3)}`);
check('each side has a date picker and a timeline with the stops on it', await page.locator('#lblA select.runSel option').count() === 3 && await page.locator('#tpB .tl .sd').count() === 3);
await shot(page, '1_stop1_split');

// ---- play: B leads, A (a slower robot that also waited 1.5 s) follows to the same place
await C(() => window.__compare.togglePlay());
const gaps = [], corrs = [];
for (let k = 0; k < 10; k++) {
  await page.waitForTimeout(700); s = await st();
  if (k >= 2) { gaps.push(dist(s.panes[0].pos, s.panes[1].pos)); corrs.push(await paneCorr()); }
}
const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
check('playing: B moves on, A plays too', s.panes[1].frame > 120 && s.panes[0].frame > 130 && s.where === 'route', `frames A ${s.panes[0].frame}, B ${s.panes[1].frame}`);
check('playing: A stays at B\'s place (median gap under 0.3 m)', mid < 0.3 && Math.max(...gaps) < 0.8, `gaps ${gaps.map(g => g.toFixed(2)).join(' ')} m`);
check('playing: both sides show the same view (pixel correlation)', Math.min(...corrs) > 0.5 && corrs.reduce((a, b) => a + b) / corrs.length > 0.7, corrs.map(c => c.toFixed(2)).join(' '));
check('the stop picker says "Along the route" between stops', await page.locator('#stopSel').inputValue() === 'route' || /^\d$/.test(await page.locator('#stopSel').inputValue()));
await shot(page, '2_playing_linked');
await C(() => window.__compare.togglePlay()); await page.waitForTimeout(900);
s = await st();
check('pause stops both sides, still at the same place', !s.panes[0].playing && !s.panes[1].playing && dist(s.panes[0].pos, s.panes[1].pos) < 0.3, `gap ${dist(s.panes[0].pos, s.panes[1].pos).toFixed(2)} m`);

// ---- turning with the robot: B plays through its left turn at the far end (frames 240-270); the view turns with it (+90 deg)
await C(() => { const c = window.__compare; c.seekPane(c.panes[1], 232); });
await page.waitForTimeout(1200);
const az0 = (await st()).az;
await C(() => { const c = window.__compare; c.panes[1].hFrame = c.panes[1].frame; c.playPane(c.panes[1]); });
await page.waitForTimeout(5500); await C(() => window.__compare.togglePlay()); await page.waitForTimeout(600);
s = await st();
const turned = ((s.az - az0) % 360 + 540) % 360 - 180;
check('the view turns with the robot at the corner', turned > 60 && turned < 120, `view turned ${turned.toFixed(0)} deg, B heading ${s.panes[1].heading.toFixed(0)} deg`);
check('after the turn A is still at B\'s place', dist(s.panes[0].pos, s.panes[1].pos) < 0.3, `gap ${dist(s.panes[0].pos, s.panes[1].pos).toFixed(2)} m`);
await shot(page, '3_after_turn');

// ---- another date on the left, along the route: it opens at the same place
await page.selectOption('#lblA select.runSel', R1); await page.waitForTimeout(1500);
s = await st();
check('picking another date on a side keeps the place', s.panes[0].run === R1 && dist(s.panes[0].pos, s.panes[1].pos) < 0.3, `A now ${s.panes[0].run}, gap ${dist(s.panes[0].pos, s.panes[1].pos).toFixed(2)} m`);
const c2 = await paneCorr();
check('the new date shows the same view', c2 > 0.7, `pixel correlation ${c2.toFixed(3)}`);
await shot(page, '4_left_switched_to_1dec');

// ---- drag A's timeline: A leads now, B follows
const box = await page.locator('#tpA .tl').boundingBox();
await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2); await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
await page.waitForTimeout(1500);
s = await st();
check('dragging A\'s timeline moves A, and B follows', s.leader === 0 && Math.abs(s.panes[0].frame - 0.45 * 409) < 15 && dist(s.panes[0].pos, s.panes[1].pos) < 0.3, `A frame ${s.panes[0].frame}, gap ${dist(s.panes[0].pos, s.panes[1].pos).toFixed(2)} m`);

// ---- unlinked: B plays on its own, A stays
await C(() => window.__compare.setLock(false));
const aBefore = (await st()).panes[0].frame;
await page.locator('#tpB .pp').click(); await page.waitForTimeout(2000); await page.locator('#tpB .pp').click(); await page.waitForTimeout(300);
s = await st();
check('unlinked: one side plays, the other stays', s.panes[0].frame === aBefore && !s.panes[0].playing && s.panes[1].frame > 0, `A ${aBefore} -> ${s.panes[0].frame}`);
// unlinked: dragging (and zooming) one side turns only that side (reported 9 Dec: panning the right one moved the left)
{
  const cvb = await page.locator('#cv').boundingBox(), y = cvb.y + cvb.height * 0.4;
  const dragAt = async x => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 160, y + 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); };
  const l0 = (await st()).looks;
  await dragAt(cvb.x + cvb.width * 0.7);
  const l1 = (await st()).looks;
  await page.mouse.move(cvb.x + cvb.width * 0.75, y); await page.mouse.wheel(0, 400); await page.waitForTimeout(200);
  const l2 = (await st()).looks;
  await dragAt(cvb.x + cvb.width * 0.2);
  const l3 = (await st()).looks;
  const same = (a, b) => Math.abs(a.az - b.az) < 0.01 && Math.abs(a.pitch - b.pitch) < 0.01 && Math.abs(a.fov - b.fov) < 0.01;
  const fmt = l => `az ${l.az.toFixed(1)} pitch ${l.pitch.toFixed(1)} fov ${l.fov.toFixed(0)}`;
  check('unlinked: dragging the right side turns only the right side', same(l0[0], l1[0]) && !same(l0[1], l1[1]), `A ${fmt(l0[0])} -> ${fmt(l1[0])}; B ${fmt(l0[1])} -> ${fmt(l1[1])}`);
  check('unlinked: zooming the right side zooms only the right side', same(l1[0], l2[0]) && l2[1].fov > l1[1].fov, `fov A ${l2[0].fov.toFixed(0)}, B ${l1[1].fov.toFixed(0)} -> ${l2[1].fov.toFixed(0)}`);
  check('unlinked: dragging the left side turns only the left side', same(l2[1], l3[1]) && !same(l2[0], l3[0]), `A ${fmt(l2[0])} -> ${fmt(l3[0])}; B ${fmt(l2[1])} -> ${fmt(l3[1])}`);
}
await shot(page, '5_unlinked');
await C(() => window.__compare.setLock(true)); await page.waitForTimeout(800);
{ const l = (await st()).looks; check('linking again: both sides look the same way', Math.abs(l[0].az - l[1].az) < 0.01 && Math.abs(l[0].pitch - l[1].pitch) < 0.01 && Math.abs(l[0].fov - l[1].fov) < 0.01); }

// ---- back to a stop: both sides at their stop frames with full-size stills
await page.selectOption('#stopSel', '2'); await page.waitForTimeout(500); await ready(); await page.waitForTimeout(1500);
s = await st();
check('choosing stop 2 puts both sides there again, with stills', s.where === 'stop' && s.stop === 2 && s.panes.every(p => p.still && Math.abs(p.pos[0] - 8) < 0.1), s.panes.map(p => p.pos && p.pos.map(v => v.toFixed(2)).join(',')).join(' | '));

// ---- reveal: one view, plays too
await C(() => window.__compare.setMode('reveal')); await page.waitForTimeout(300);
const f0 = (await st()).panes.map(p => p.frame);
await C(() => window.__compare.togglePlay()); await page.waitForTimeout(2500); await C(() => window.__compare.togglePlay()); await page.waitForTimeout(500);
s = await st();
check('reveal mode plays both runs, still at one place', await page.locator('#revealBar').isVisible() && s.panes.every((p, i) => p.frame > f0[i]) && dist(s.panes[0].pos, s.panes[1].pos) < 0.3, `frames ${f0.join(',')} -> ${s.panes.map(p => p.frame).join(',')}`);
await shot(page, '6_reveal_played');
await C(() => window.__compare.setMode('split'));

// ---- a link along the route opens at the same place
const url = page.url();
check('the address keeps the place along the route', /fa=\d+/.test(url) && /fb=\d+/.test(url), url.replace(/^.*\?/, '?'));

// ---- tablet and phone
for (const [name, w, h, stacked] of [['7_tablet_landscape', 1024, 768, false], ['8_tablet_portrait', 768, 1024, true], ['9_phone_portrait', 390, 844, true], ['10_phone_landscape', 844, 390, false]]) {
  const c2x = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 500 });
  const p2 = await c2x.newPage(); p2.on('pageerror', e => errors.push(name + ': ' + e.message));
  await p2.goto(`${BASE}compare.html?run=${R3}&a=${R1}&stop=1`);
  await p2.waitForFunction(() => window.__compare && window.__compare.panes.every(p => p.ready), null, { timeout: 30000 });
  await p2.evaluate(() => window.__compare.togglePlay()); await p2.waitForTimeout(3500); await p2.evaluate(() => window.__compare.togglePlay()); await p2.waitForTimeout(600);
  const r = await p2.evaluate(() => {
    const vis = id => { const b = document.getElementById(id).getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1; };
    const s = window.__compare.state();
    return { stack: window.__compare.view.stack, wide: document.documentElement.scrollWidth <= innerWidth + 1, tA: vis('tpA'), tB: vis('tpB'), lA: vis('lblA'), lB: vis('lblB'), gap: Math.hypot(s.panes[0].pos[0] - s.panes[1].pos[0], s.panes[0].pos[1] - s.panes[1].pos[1]), moved: s.panes[1].frame > 80 };
  });
  check(`${name.replace(/^\d+_/, '').replace('_', ' ')} (${w}x${h}): controls fit, both sides play together${r.stack ? ', runs stacked' : ''}`, r.wide && r.tA && r.tB && r.lA && r.lB && r.moved && r.gap < 0.3 && r.stack === stacked, JSON.stringify(r));
  if (SHOTS) await p2.screenshot({ path: join(SHOTS, name + '.png') });
  await c2x.close();
}

check('no errors in the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const bad = results.filter(r => !r.ok).length;
console.log(bad ? `${bad} of ${results.length} checks FAILED` : `all ${results.length} checks passed`);
process.exit(bad ? 1 : 0);
