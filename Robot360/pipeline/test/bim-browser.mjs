// Browser check of BIM compare (viewer-template/bim.js) on the run 003 test viewer with the office STAND-IN model.
//   node test/bim-run003.mjs <fixtures/run003> <scratch>             (writes <scratch>/viewer/data/bim + bim_truth_align.json)
//   node viewer-template/serve.mjs --session <scratch>                 (in another window)
//   node test/bim-browser.mjs [http://127.0.0.1:8360/] --truth <scratch>/bim_truth_align.json [--shots <folder>]
// Places the model with the Align panel by clicking 3 corners (as a person would), saves it, and checks it against the
// true placement; then split / overlay / lock / element info / design measuring / plan / point cloud. Changes that
// scratch viewer's align.json and design measurements: test data only.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const opt = n => argv.includes('--' + n) ? argv[argv.indexOf('--' + n) + 1] : null;
const SHOTS = opt('shots'); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TRUTH = opt('truth') ? JSON.parse(readFileSync(opt('truth'), 'utf8')) : null;
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(46)} ${detail}`); };
const put = (p, body) => fetch(BASE + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// clean start: no placement saved yet, no design measurements
await put('api/bim/measurements', { version: 1, items: [] });
const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const shot = async (name, clip) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png'), clip }); };
const ev = (fn, arg) => page.evaluate(fn, arg);
await page.goto(BASE); await ev(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.__bim && window.__bim.ready && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 });
const seek = async t => { await ev(t => { window.__viewer.pv.pause(); window.__viewer.seekTime(t); }, t); await page.waitForFunction(() => !window.__viewer.pv.seeking); await page.waitForTimeout(400); };
await seek(30);

// ---- 1. model loads, J opens the split view
const m = await ev(() => ({ n: window.__bim.model.json.counts.elements, file: window.__bim.model.json.source.file, guessed: !!window.__bim.align.guessed }));
check('model loads, BIM button shows', m.n > 0 && await page.locator('#bimBtn').isVisible(), `${m.file}: ${m.n} elements${m.guessed ? ', not placed yet' : ''}`);
await page.keyboard.press('j'); await page.waitForTimeout(300);
const w = await ev(() => ({ pano: document.getElementById('pano').clientWidth, bim: document.getElementById('bimCv').clientWidth, W: innerWidth, split: document.body.classList.contains('bim-split') }));
check('J: 360 left, model right, half each', w.split && w.pano === w.W / 2 && w.bim === w.W / 2, `${w.pano} + ${w.bim} px`);
await shot('1_split_before_align');

// ---- 2. Align: click 3 corners on the model's plan and the same corners on the robot map
await page.click('.bim-bar >> text=Align…'); await page.waitForTimeout(300);
const corners = await ev(() => {   // three section corners far apart: the extremes of x + y, x - y and -x
  const S = window.__bim.section, pts = []; for (let k = 0; k < S.length; k += 2) pts.push([S[k], S[k + 1]]);
  const by = f => pts.reduce((b, p) => f(p) > f(b) ? p : b);
  return [by(p => p[0] + p[1]), by(p => p[0] - p[1]), by(p => -p[0] - 0.3 * p[1])];
});
const truthMap = p => { const a = TRUTH, t = a.theta * Math.PI / 180; return [Math.cos(t) * p[0] - Math.sin(t) * p[1] + a.tx, Math.sin(t) * p[0] + Math.cos(t) * p[1] + a.ty]; };
const canvasCentre = async which => { const b = await page.locator('.bim-al-pane canvas').nth(which === 'model' ? 0 : 1).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
for (const [k, c] of corners.entries()) {
  // zoom each plan in on the corner (as a person would with the wheel), then click it
  await ev(([c, which]) => { const v = window.__bim.alignView[which]; v.cx = c[0] + 0.04; v.cy = c[1] - 0.03; v.s = 70; window.__bim.drawAlign(); }, [c, 'm']);
  let [x, y] = await canvasCentre('model'); await page.mouse.click(x, y); await page.waitForTimeout(100);
  const r = TRUTH ? truthMap(c) : c;
  await ev(([r, which]) => { const v = window.__bim.alignView[which]; v.cx = r[0]; v.cy = r[1]; v.s = 70; window.__bim.drawAlign(); }, [r, 'r']);
  [x, y] = await canvasCentre('map'); await page.mouse.click(x, y); await page.waitForTimeout(100);
  if (k === 1) { await ev(() => { const v = window.__bim.alignView; for (const w of ['m', 'r']) v[w].s = 9; }); }
}
// zoom both out for the picture
await ev(() => { const v = window.__bim.alignView, d = window.__bim.draft; v.m.s = 11; v.r.s = 11; const S = window.__bim.section; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let k = 0; k < S.length; k += 2) { x0 = Math.min(x0, S[k]); x1 = Math.max(x1, S[k]); y0 = Math.min(y0, S[k + 1]); y1 = Math.max(y1, S[k + 1]); } v.m.cx = (x0 + x1) / 2; v.m.cy = (y0 + y1) / 2; const c = window.__bim.toMap([v.m.cx, v.m.cy, 0], d); v.r.cx = c[0]; v.r.cy = c[1]; window.__bim.drawAlign(); });
const draft = await ev(() => ({ n: window.__bim.draft.pairs.length, rms: window.__bim.draft.rms, scale: window.__bim.draft.scale, fit: document.querySelector('.bim-al-fit').textContent }));
check('3 corner pairs clicked, fit shown', draft.n === 3 && draft.rms < 0.05, `${draft.fit}`);
await shot('2_align_panel');
await page.click('.bim-align >> text=Save placement'); await page.waitForTimeout(500);
const saved = await (await fetch(BASE + 'api/bim/align')).json();
if (TRUTH) {
  const mid = await ev(() => { const b = window.__bim.model.json.bbox; return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2]; });
  const t = saved.theta * Math.PI / 180, got = [Math.cos(t) * mid[0] - Math.sin(t) * mid[1] + saved.tx, Math.sin(t) * mid[0] + Math.cos(t) * mid[1] + saved.ty], want = truthMap(mid);
  check('saved placement matches the truth', Math.abs(saved.theta - TRUTH.theta) < 0.3 && Math.hypot(got[0] - want[0], got[1] - want[1]) < 0.05 && Math.abs(saved.tz - TRUTH.tz) < 0.01,
    `turn ${saved.theta.toFixed(2)} vs ${TRUTH.theta.toFixed(2)} deg, model centre ${(Math.hypot(got[0] - want[0], got[1] - want[1]) * 100).toFixed(1)} cm off, floor ${saved.tz.toFixed(3)} m, file ${saved.pairs.length} pairs`);
} else check('placement saved', Number.isFinite(saved.theta), JSON.stringify(saved).slice(0, 80));
await page.reload(); await page.waitForFunction(() => window.__bim && window.__bim.ready && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 });
check('placement comes back after a reload', await ev(() => !window.__bim.align.guessed && window.__bim.align.pairs.length === 3));
await seek(30); await page.keyboard.press('j'); await page.waitForTimeout(400);

// ---- 3. the two panes show the same view: a model corner lands on the same pixel in both
const same = await ev(() => {
  const B = window.__bim, NT = window.__notes, P = B.model.P, out = [];
  for (let v = 0; v < P.length / 3 && out.length < 40; v += 7) { const p = B.toMap([P[3 * v], P[3 * v + 1], P[3 * v + 2]]); const a = B.project(p), b = NT.project(p); if (a && b && a[0] > 0 && a[0] < 800 && a[1] > 0 && a[1] < 900) out.push(Math.hypot(a[0] - b[0], a[1] - b[1])); }
  return { n: out.length, max: Math.max(...out) };
});
check('model pane and 360 pane are the same view', same.n > 5 && same.max < 0.5, `${same.n} model corners, largest difference ${same.max.toFixed(3)} px`);
await shot('3_split_aligned');

// ---- 4. turning the model pane turns the 360 view too (locked); unlocked it turns on its own
const lon0 = await ev(() => window.__viewer.viewLon());
const bb = await page.locator('#bimCv').boundingBox();
await page.mouse.move(bb.x + 400, bb.y + 300); await page.mouse.down(); await page.mouse.move(bb.x + 300, bb.y + 300, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
const lon1 = await ev(() => window.__viewer.viewLon());
check('locked: dragging the model turns the 360 view', Math.abs(((lon1 - lon0 + 540) % 360) - 180) > 5, `view ${lon0.toFixed(1)} -> ${lon1.toFixed(1)} deg`);
await page.click('.bim-lock'); await page.mouse.move(bb.x + 400, bb.y + 300); await page.mouse.down(); await page.mouse.move(bb.x + 300, bb.y + 300, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
const un = await ev(() => ({ lon: window.__viewer.viewLon(), daz: window.__bim.view.daz }));
check('unlocked: the model turns on its own', Math.abs(un.lon - lon1) < 0.01 && Math.abs(un.daz) > 5, `360 view stays ${un.lon.toFixed(1)}, model +${un.daz.toFixed(1)} deg`);
await page.click('.bim-lock'); await ev(() => window.__viewer.lookAhead()); await page.waitForTimeout(200);

// ---- 5. click an element: its type, name and GlobalId
const hitXY = await ev(() => { const B = window.__bim, W = document.getElementById('bimCv').clientWidth, H = document.getElementById('bimCv').clientHeight;
  for (let y = H * 0.45; y < H * 0.9; y += 10) for (let x = W * 0.1; x < W * 0.9; x += 10) { const h = B.pickAt(x, y); if (h && B.model.json.elements[h.el].type === 'IfcWall') return [x, y]; } return [W / 2, H * 0.8]; });
await page.mouse.click(bb.x + hitXY[0], bb.y + hitXY[1]); await page.waitForTimeout(300);
const inf = await ev(() => ({ vis: !document.querySelector('.bim-info').classList.contains('hidden'), txt: document.querySelector('.bim-info').innerText }));
check('clicking the model shows the element', inf.vis && /Ifc\w+/.test(inf.txt) && /GlobalId/.test(inf.txt), inf.txt.replace(/\s+/g, ' ').slice(0, 90));
await shot('4_element_info');
await ev(() => window.__bim.showInfo(null));

// ---- 6. measure the design: two clicks on the model, drawn on the photo too
await page.click('.bim-bar >> text=Measure');
const pts = await ev(() => {   // two wall points left and right of the view, 1.2 m up (search along a row of the pane)
  const B = window.__bim, W = document.getElementById('bimCv').clientWidth, H = document.getElementById('bimCv').clientHeight, row = [];
  for (let y = H * 0.35; y < H * 0.8 && row.length < 2; y += 8) { row.length = 0; for (const x of [W * 0.03, y < H * 0.56 ? W - 360 : W * 0.97]) /* not under the floor plan panel */ { for (let k = 0; k < W * 0.45 / 6; k++) { const xx = x < W / 2 ? x + k * 6 : x - k * 6, h = B.pickAt(xx, y); if (h && B.model.json.elements[h.el].type === 'IfcWall') { row.push([xx, y]); break; } } } }
  return row.length === 2 ? row : null;
});
if (pts) for (const [x, y] of pts) { await page.mouse.click(bb.x + x, bb.y + y); await page.waitForTimeout(150); }
await page.waitForTimeout(400);
const ms = await (await fetch(BASE + 'api/bim/measurements')).json();
const md = ms.items[0] ? Math.hypot(...[0, 1, 2].map(k => ms.items[0].b[k] - ms.items[0].a[k])) : 0;
check('design measurement saved beside the model', ms.items.length === 1 && md > 0.5, ms.items.length ? `${md.toFixed(2)} m across the corridor (model)` : 'none');
await page.keyboard.press('Escape');
await shot('5_design_measure');

// ---- 7. overlay: the model over the photo
await page.keyboard.press('o'); await page.waitForTimeout(300);
const ovl = await ev(() => ({ on: document.body.classList.contains('bim-overlay'), w: document.getElementById('bimCv').clientWidth, pano: document.getElementById('pano').clientWidth }));
check('O: model drawn over the full 360 view', ovl.on && ovl.w === ovl.pano && ovl.pano === 1600, `${ovl.w} px`);
await shot('6_overlay');
await page.keyboard.press('o'); await page.waitForTimeout(200);

// ---- 8. floor plan: the model's walls; point cloud: the model over the cloud
const plan = await ev(() => window.__bim.section.length / 4);
check('model walls on the floor plan', plan > 100 && await page.locator('#mapPanel').isVisible(), `${plan} section lines at 1.2 m`);
await page.keyboard.press('p'); await page.waitForTimeout(1500);
const cl = await ev(() => ({ on: window.__cloud.on, vis: !document.getElementById('bimCloudCv').classList.contains('hidden') }));
check('P: model shown over the point cloud', cl.on && cl.vis);
await ev(() => window.__cloud.overview(60)); await page.waitForTimeout(800);
await shot('7_cloud_with_model');
await page.keyboard.press('p'); await page.waitForTimeout(300);
await ev(() => window.__viewer.enlargeMap(true)); await page.waitForTimeout(300);
await shot('8_plan_with_model');
await ev(() => window.__viewer.enlargeMap(false));

// ---- 9. with this week's viewer (8 Dec): the BIM button in the mode rail; the ruler (D) and the design Measure
// never on together, and the ruler's bar does not cover the BIM bar
check('BIM button sits in the left rail', await ev(() => !!document.querySelector('#lyRail #bimBtn')));
await page.click('.bim-bar >> text=Measure'); await page.waitForTimeout(200);
await page.keyboard.press('d'); await page.waitForTimeout(300);
const both = await ev(() => { const r = s => document.querySelector(s).getBoundingClientRect(), a = r('#msBar'), b = r('.bim-bar');
  return { ruler: !!window.__measure.mode, design: document.querySelector('.bim-bar button.on:not(.seg button)') !== null, apart: a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left }; });
await ev(() => window.__bim.startMeasure()); await page.waitForTimeout(200);
const back = await ev(() => !window.__measure.mode);
check('ruler and design Measure: one at a time', both.ruler && !both.design && back && both.apart, `D stops design Measure, Measure stops the ruler; bars ${both.apart ? 'apart' : 'OVERLAP'}`);
await ev(() => window.__bim.stopMeasure());

// ---- 10. phones and tablets (mobile.js): portrait stacks the photo above the model; the BIM bar stays on screen,
// clear of the rail, the floor plan and the lock
const box = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, sel);
const hit = (a, b) => !!(a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
for (const [name, vp] of [['phone portrait', { width: 390, height: 664 }], ['phone landscape', { width: 750, height: 342 }], ['tablet', { width: 1024, height: 768 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true }), pg = await ctx.newPage();
  pg.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await pg.goto(BASE); await pg.waitForFunction(() => window.__bim && window.__bim.ready && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 });
  await pg.evaluate(() => { window.__viewer.pv.pause(); window.__viewer.seekTime(30); }); await pg.waitForTimeout(600);
  await pg.evaluate(() => window.__bim.setMode('split')); await pg.waitForTimeout(500);
  const pano = await box(pg, '#pano'), model = await box(pg, '#bimCv'), bar = await box(pg, '.bim-bar'), rail = await box(pg, '#lyRail'), plan = await box(pg, '#mapPanel'), lock = await box(pg, '.bim-lock');
  const stacked = name === 'phone portrait', layoutOk = stacked ? pano[3] === model[1] && model[2] - model[0] === vp.width : pano[2] === model[0] && Math.abs(pano[2] - vp.width / 2) < 1;
  const barOk = bar && bar[0] >= 0 && bar[2] <= vp.width && !hit(bar, rail) && !hit(bar, plan) && !hit(bar, lock);
  check(`${name}: ${stacked ? 'photo above model' : 'side by side'}, bar fits`, layoutOk && barOk, `${stacked ? `photo 0-${pano[3]}, model ${model[1]}-${model[3]} px` : `${pano[2]} + ${model[2] - model[0]} px`}; bar ${bar ? bar.map(Math.round).join(',') : 'missing'}`);
  if (SHOTS) await pg.screenshot({ path: join(SHOTS, `9_${name.replace(' ', '_')}.png`) });
  await ctx.close();
}

check('no errors in the page', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const ok = results.filter(Boolean).length;
console.log(`\n${ok}/${results.length} checks pass`);
process.exitCode = ok === results.length ? 0 : 1;
