// Browser check: dragging a measurement's end on the floor plan (Playwright + Chromium), on ANY session's viewer.
//   node Robot360/pipeline/viewer-template/serve.mjs --session <session>        (in another window)
//   node Robot360/pipeline/test/measure-drag-check.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Replaces data/measurements.json with one test measurement across the path: use it on scratch sessions only.
// Checks: hover tip on an end, live distance while dragging (height kept), saved position, the 360 view and the point
// cloud drawing the same ends, Esc cancels, a plain click does not move an end, panning a zoomed plan still works,
// "reset" puts the clicked ends back, and the edit survives a reload.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0; const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(52)} ${detail}`); if (!ok) fails++; };
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, name) }); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const b = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const ready = async () => { await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading', null, { timeout: 30000 }); await p.waitForTimeout(500); };
await p.goto(BASE); await ready();

// one measurement across the path, at the camera's height: from 30 % to 70 % of the run, 0.5 m to the side
const seed = await p.evaluate(async () => {
  const V = __viewer, f1 = Math.round(V.N * 0.3), f2 = Math.round(V.N * 0.7), z = (V.T.camera && V.T.camera.floorZ !== undefined ? V.T.camera.floorZ : -0.5) + 1.0;
  const m = { id: 'dragtest1', num: 1, a: [V.fx(f1), V.fy(f1) + 0.5, z].map(v => Math.round(v * 1000) / 1000), b: [V.fx(f2), V.fy(f2) + 0.5, z + 0.3].map(v => Math.round(v * 1000) / 1000),
    ea: 0.02, eb: 0.02, srcA: 'lidar', srcB: 'lidar', view: '360', frame: f1, label: 'drag test', created: new Date().toISOString() };
  const r = await fetch('api/measurements', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [m] }) });
  return { ok: r.ok, m };
});
check('test measurement written', seed.ok, `a ${seed.m.a.join(', ')}  b ${seed.m.b.join(', ')}`);
await p.reload(); await ready();
await p.evaluate(() => { __viewer.pv.pause(); if (!__viewer.mv.big) __viewer.enlargeMap(true); }); await p.waitForTimeout(400);

const endXY = end => p.evaluate(e => { const V = __viewer, m = __measure.doc.items[0], r = V.mapCv.getBoundingClientRect(); return { x: r.left + V.msx(m[e][0]), y: r.top + V.msy(m[e][1]) }; }, end);
const item = () => p.evaluate(() => JSON.parse(JSON.stringify(__measure.doc.items[0])));
const dist = m => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]);

// hover tip
const B0 = await endXY('b');
await p.mouse.move(B0.x + 2, B0.y + 1); await p.waitForTimeout(250);
const tip = await p.evaluate(() => { const t = document.getElementById('mapTip'); return t.style.display !== 'none' ? t.textContent : ''; });
const cursor = await p.evaluate(() => __viewer.mapCv.style.cursor);
check('hovering an end says it can be dragged', /drag this end/.test(tip) && cursor === 'move', `"${tip}", cursor ${cursor}`);

// drag end b by (+60, -45) px in small steps
const before = await item(), d0 = dist(before);
await p.mouse.down(); await p.mouse.move(B0.x + 32, B0.y - 22, { steps: 6 }); await p.waitForTimeout(150);
const mid = await item(), midRow = await p.evaluate(() => document.querySelector('.ms-item.sel .ms-d')?.textContent || '');
check('distance follows the pointer while dragging', Math.abs(dist(mid) - d0) > 0.05 && midRow !== '' && mid.srcB === 'plan', `${d0.toFixed(3)} m -> ${dist(mid).toFixed(3)} m, list shows ${midRow}`);
check('height kept while dragging', mid.b[2] === before.b[2] && mid.a.join() === before.a.join(), `z ${before.b[2]} -> ${mid.b[2]}, other end unchanged`);
await p.mouse.move(B0.x + 60, B0.y - 45, { steps: 6 }); await p.waitForTimeout(200);
await shot(p, '1_dragging_end_on_plan.png');
await p.mouse.up(); await p.waitForTimeout(700);
const after = await item();
const want = await p.evaluate(([x, y]) => { const r = __viewer.mapCv.getBoundingClientRect(); return __viewer.mapToWorld(x - r.left, y - r.top); }, [B0.x + 60 - 2, B0.y - 45 - 1]);   // the grab offset (2, 1) is kept
const pxm = await p.evaluate(() => __viewer.T.map.res / (__viewer.mScale * __viewer.mv.z));
check('end lands where it was dropped', near(after.b[0], want.x, pxm * 1.5) && near(after.b[1], want.y, pxm * 1.5), `(${after.b[0]}, ${after.b[1]}) vs (${want.x.toFixed(3)}, ${want.y.toFixed(3)}), 1 px = ${(pxm * 100).toFixed(1)} cm`);
check('the clicked ends are kept for reset', after.picked && after.picked.b.join() === before.b.join() && after.picked.srcB === 'lidar', JSON.stringify(after.picked && after.picked.b));
check('precision of the moved end widened', after.eb > before.eb, `±${Math.round(before.eb * 100)} cm -> ±${Math.round(after.eb * 100)} cm for that end`);
const saved = await p.evaluate(() => fetch('api/measurements', { cache: 'no-store' }).then(r => r.json()).then(j => j.items[0]));
check('moved end saved to measurements.json', saved.b.join() === after.b.join() && saved.srcB === 'plan', `b ${saved.b.join(', ')}`);
const det = await p.evaluate(() => document.querySelector('.ms-item.sel .ms-det')?.textContent || '');
check('list says the end was moved on the plan', /moved on the floor plan/.test(det) && await p.isVisible('.ms-item.sel >> text=reset'), det);

// the 360 view and the point cloud draw the same ends
const in360 = await p.evaluate(() => { const m = __measure.doc.items[0]; __measure.jump(m); const s = __notes.project(m.b); return { s, frame: __viewer.st.frame }; });
await p.waitForTimeout(800); await shot(p, '2_after_drag_360_view.png');
check('360 view draws the moved end', !!in360.s, in360.s ? `on screen at ${in360.s.map(Math.round).join(', ')} (frame ${in360.frame})` : 'not in front of the camera');
const cl = await p.evaluate(async () => { const C = window.__cloud; if (!C) return null; const m = __measure.doc.items[0], l = C.extraLines().find(x => x.a === m.a); return l ? { b: l.b } : null; });
check('point cloud draws the moved end', cl === null || cl.b.join() === after.b.join(), cl ? `cloud line ends at ${cl.b.join(', ')}` : 'no cloud in this session');

// Esc cancels a drag of the other end
const A0 = await endXY('a'), beforeEsc = await item();
await p.mouse.move(A0.x, A0.y); await p.mouse.down(); await p.mouse.move(A0.x - 40, A0.y + 30, { steps: 5 });
await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(300);
const esc = await item();
check('Esc while dragging puts the end back', esc.a.join() === beforeEsc.a.join() && esc.srcA === beforeEsc.srcA, `a ${esc.a.join(', ')}`);

// a plain click on an end does not move it
const A1 = await endXY('a'); await p.mouse.click(A1.x + 1, A1.y); await p.waitForTimeout(300);
const clk = await item();
check('a click on an end does not move it', clk.a.join() === beforeEsc.a.join(), `a ${clk.a.join(', ')}`);

// zoomed in, dragging away from the ends still pans the plan
await p.evaluate(() => __viewer.zoomMap(3)); await p.waitForTimeout(200);
const r = await p.evaluate(() => { const b = __viewer.mapCv.getBoundingClientRect(); return { x: b.left + 15, y: b.top + 15 }; });
const pan0 = await p.evaluate(() => ({ ox: __viewer.mv.ox, oy: __viewer.mv.oy }));
await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + 40, r.y + 30, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200);
const pan1 = await p.evaluate(() => ({ ox: __viewer.mv.ox, oy: __viewer.mv.oy })), pz = await item();
check('dragging elsewhere on a zoomed plan still pans', (pan1.ox !== pan0.ox || pan1.oy !== pan0.oy) && pz.a.join() === clk.a.join() && pz.b.join() === clk.b.join(), `offset ${pan0.ox.toFixed(0)},${pan0.oy.toFixed(0)} -> ${pan1.ox.toFixed(0)},${pan1.oy.toFixed(0)}`);
await p.evaluate(() => __viewer.resetMap());

// survives a reload, then reset puts the clicked ends back
await p.reload(); await ready();
const re = await item();
check('moved end still there after a reload', re.b.join() === after.b.join() && !!re.picked, `b ${re.b.join(', ')}`);
await p.click('.ms-item >> text=reset'); await p.waitForTimeout(600);
const rs = await item(), rsSaved = await p.evaluate(() => fetch('api/measurements', { cache: 'no-store' }).then(r => r.json()).then(j => j.items[0]));
check('reset puts the clicked ends back (and saves)', rs.b.join() === before.b.join() && rs.srcB === 'lidar' && !rs.picked && rsSaved.b.join() === before.b.join(), `b ${rs.b.join(', ')}, ${dist(rs).toFixed(3)} m`);

// a finger on a tablet: drag end b with touch events (wider reach than the mouse)
const tp = await b.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
tp.on('pageerror', e => errors.push(e.message));
await tp.goto(BASE); await tp.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading', null, { timeout: 30000 }); await tp.waitForTimeout(500);
await tp.evaluate(() => { __viewer.pv.pause(); if (!__viewer.mv.big) __viewer.enlargeMap(true); }); await tp.waitForTimeout(300);
const T0 = await tp.evaluate(() => { const V = __viewer, m = __measure.doc.items[0], r = V.mapCv.getBoundingClientRect(); return { x: r.left + V.msx(m.b[0]), y: r.top + V.msy(m.b[1]), b: m.b }; });
const cdp = await tp.context().newCDPSession(tp), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
await touch('touchStart', T0.x + 9, T0.y + 6);   // a fingertip off the dot
for (let k = 1; k <= 6; k++) { await touch('touchMove', T0.x + 9 - 8 * k, T0.y + 6 + 5 * k); await tp.waitForTimeout(30); }
await touch('touchEnd'); await tp.waitForTimeout(600);
const tb = await tp.evaluate(() => __measure.doc.items[0]);
check('tablet: a finger drags an end too', tb.b[0] < T0.b[0] && tb.b[2] === T0.b[2] && tb.srcB === 'plan', `b ${T0.b.join(', ')} -> ${tb.b.join(', ')}`);
await tp.evaluate(() => __measure.resetEnds(__measure.doc.items[0])); await tp.waitForTimeout(500);

check('no script errors', !errors.length, errors.join(' | '));
await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
