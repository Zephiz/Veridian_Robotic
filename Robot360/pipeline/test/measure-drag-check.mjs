// Browser check: dragging a measurement on the floor plan and in the 360 view (Playwright + Chromium), on ANY session's viewer.
//   node Robot360/pipeline/viewer-template/serve.mjs --session <session>        (in another window)
//   node Robot360/pipeline/test/measure-drag-check.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Replaces data/measurements.json with two test measurements: use it on scratch sessions only.
// Checks: hover tip on an end, live distance while dragging (height kept), saved position, the 360 view and the point
// cloud drawing the same ends, Esc cancels, a plain click does not move an end, panning a zoomed plan still works,
// "reset" puts the clicked ends back, and the edit survives a reload. Then: grabbing the line on the plan moves both
// ends, the plan still works while measuring (D), in the 360 view an end or the line moves up and down (spot on the plan
// kept), a click there selects (or, while measuring, places a point), Esc cancels, and a finger drags the selected one.
// Since the ruler overhaul (8 Dec) an end dragged in the 360 view goes onto the surface under the pointer (as in the
// point cloud); the middle still moves up and down. test/measure-browser.mjs checks the rest on the synthetic room.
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
// and a short one 2.5 m ahead of the camera half way through the run, across the view, for the 360 view checks
const seed = await p.evaluate(async () => {
  const V = __viewer, f1 = Math.round(V.N * 0.3), f2 = Math.round(V.N * 0.7), z = (V.T.camera && V.T.camera.floorZ !== undefined ? V.T.camera.floorZ : -0.5) + 1.0, r3 = v => Math.round(v * 1000) / 1000;
  const m = { id: 'dragtest1', num: 1, a: [V.fx(f1), V.fy(f1) + 0.5, z].map(r3), b: [V.fx(f2), V.fy(f2) + 0.5, z + 0.3].map(r3),
    ea: 0.02, eb: 0.02, srcA: 'lidar', srcB: 'lidar', view: '360', frame: f1, label: 'drag test', created: new Date().toISOString() };
  const f3 = Math.round(V.N * 0.5), cam = __notes.camAt(f3), h = V.fh(f3) * V.D2R, c = Math.cos(h), s = Math.sin(h), at = (fw, left, zz) => [cam.x + fw * c - left * s, cam.y + fw * s + left * c, zz].map(r3);
  const m2 = { id: 'dragtest2', num: 2, a: at(2.5, 0.7, z - 0.2), b: at(2.5, -0.7, z + 0.2), ea: 0.02, eb: 0.02, srcA: 'lidar', srcB: 'lidar', view: '360', frame: f3, label: 'short', created: new Date().toISOString() };
  const r = await fetch('api/measurements', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [m, m2] }) });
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
check('list says the end was moved on the plan', /moved on the floor plan/.test(det) && await p.isVisible('.ms-item.sel >> text=Reset ends'), det);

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
await p.evaluate(() => __measure.select(__measure.doc.items[0].id)); await p.waitForTimeout(200);   // "Reset ends" is on the selected row
await p.click('.ms-item.sel >> text=Reset ends'); await p.waitForTimeout(600);
const rs = await item(), rsSaved = await p.evaluate(() => fetch('api/measurements', { cache: 'no-store' }).then(r => r.json()).then(j => j.items[0]));
check('reset puts the clicked ends back (and saves)', rs.b.join() === before.b.join() && rs.srcB === 'lidar' && !rs.picked && rsSaved.b.join() === before.b.join(), `b ${rs.b.join(', ')}, ${dist(rs).toFixed(3)} m`);


// ---------------- the line on the plan, the plan while measuring ----------------
const item2 = () => p.evaluate(() => JSON.parse(JSON.stringify(__measure.doc.items[1])));
const planXY = pt => p.evaluate(q => { const V = __viewer, r = V.mapCv.getBoundingClientRect(); return { x: r.left + V.msx(q[0]), y: r.top + V.msy(q[1]) }; }, pt);
const len = m => dist(m), mid3 = m => [0, 1, 2].map(k => (m.a[k] + m.b[k]) / 2);
// the plan enlarged and zoomed in around it, the list folded away so it covers none of the plan
await p.evaluate(() => {
  const V = __viewer, m = __measure.doc.items[1]; __measure.jump(m); document.getElementById('msPanel').classList.add('hidden');
  if (!V.mv.big) V.enlargeMap(true); V.zoomMap(2.5, V.msx((m.a[0] + m.b[0]) / 2), V.msy((m.a[1] + m.b[1]) / 2));
}); await p.waitForTimeout(600);
let s0 = await item2(), M0 = await planXY(mid3(s0));
await p.mouse.move(M0.x, M0.y + 1); await p.waitForTimeout(250);
const tipMid = await p.evaluate(() => { const t = document.getElementById('mapTip'); return t.style.display !== 'none' ? t.textContent : ''; });
check('hovering the middle says the whole measurement moves', /drag the middle to move the whole measurement/.test(tipMid), `"${tipMid}"`);
await p.mouse.down(); await p.mouse.move(M0.x + 30, M0.y + 1 - 25, { steps: 6 }); await p.waitForTimeout(200);
await shot(p, '3_plan_drag_line_both_ends.png');
await p.mouse.up(); await p.waitForTimeout(600);
let s1 = await item2();
const sh = [s1.a[0] - s0.a[0], s1.a[1] - s0.a[1]], shb = [s1.b[0] - s0.b[0], s1.b[1] - s0.b[1]];
check('dragging the line moves both ends the same way', Math.hypot(...sh) > 0.2 && near(sh[0], shb[0], 0.002) && near(sh[1], shb[1], 0.002), `a moved ${sh.map(v => v.toFixed(3)).join(', ')}, b moved ${shb.map(v => v.toFixed(3)).join(', ')}`);
check('... keeping the length and both heights', near(len(s1), len(s0), 0.003) && s1.a[2] === s0.a[2] && s1.b[2] === s0.b[2] && s1.srcA === 'plan' && !!s1.picked, `${len(s0).toFixed(3)} m -> ${len(s1).toFixed(3)} m, z ${s1.a[2]} / ${s1.b[2]}`);
await p.evaluate(() => __measure.resetEnds(__measure.doc.items[1])); await p.waitForTimeout(300);
// away from the middle the line is not grabbed (the path under it, panning and pinching stay free)
const off = await p.evaluate(() => { const V = __viewer, m = __measure.doc.items[1], r = V.mapCv.getBoundingClientRect(), q = k => m.a[k] + (m.b[k] - m.a[k]) * 0.12; return { x: r.left + V.msx(q(0)), y: r.top + V.msy(q(1)) }; });
const offGrab = await p.evaluate(([x, y]) => __measure.grabPlan({ clientX: x, clientY: y, pointerType: 'mouse' }), [off.x, off.y]);
check('the line is not grabbed away from its middle', !offGrab || offGrab.part !== 'mid', offGrab ? `got ${offGrab.part}` : 'nothing there');

// while measuring (D): a measurement on the plan can still be picked and dragged
await p.keyboard.press('Escape'); await p.keyboard.press('d'); await p.waitForTimeout(200);
s0 = await item2(); const A2 = await planXY(s0.a);
await p.mouse.move(A2.x + 1, A2.y); await p.waitForTimeout(250);
const tipD = await p.evaluate(() => { const t = document.getElementById('mapTip'); return t.style.display !== 'none' ? t.textContent : ''; });
check('measuring (D): hovering an end on the plan offers a drag', !!(await p.evaluate(() => __measure.mode)) && /drag this end/.test(tipD), `"${tipD}"`);
await p.mouse.down(); await p.mouse.move(A2.x + 1 - 30, A2.y + 20, { steps: 5 }); await p.waitForTimeout(150);
await shot(p, '4_plan_drag_while_measuring.png');
await p.mouse.up(); await p.waitForTimeout(400);
s1 = await item2();
check('measuring (D): the end moves and the measurement is selected', Math.hypot(s1.a[0] - s0.a[0], s1.a[1] - s0.a[1]) > 0.2 && s1.a[2] === s0.a[2] && (await p.evaluate(() => __measure.selected)) === 'dragtest2' && !!(await p.evaluate(() => __measure.mode)), `a ${s0.a.join(', ')} -> ${s1.a.join(', ')}`);
await p.evaluate(() => __measure.resetEnds(__measure.doc.items[1]));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);   // stop measuring, then unselect
const unsel = await p.evaluate(() => __measure.selected);
// a click on the line on the plan (no drag) selects it and shows it, while measuring too
await p.keyboard.press('d'); s0 = await item2(); const M1 = await planXY(mid3(s0));
await p.mouse.click(M1.x, M1.y + 1); await p.waitForTimeout(500);
check('measuring (D): a click on the line on the plan selects it', unsel === null && (await p.evaluate(() => __measure.selected)) === 'dragtest2', `selected ${await p.evaluate(() => __measure.selected)}`);
await p.keyboard.press('Escape');
await p.evaluate(() => { __viewer.resetMap(); if (__viewer.mv.big) __viewer.enlargeMap(false); document.getElementById('msPanel').classList.remove('hidden'); }); await p.waitForTimeout(300);

// ---------------- the 360 view: an end onto another surface, the middle up and down ----------------
const show2 = async () => { await p.evaluate(() => __measure.jump(__measure.doc.items[1])); await p.waitForFunction(() => !__viewer.pv.seeking, null, { timeout: 10000 }); await p.waitForTimeout(700); };
const scr = pt => p.evaluate(q => { const s = __notes.project(q); return s ? { x: s[0], y: s[1] } : null; }, pt);
await show2(); s0 = await item2();
let SA = await scr(s0.b);
check('360 view: the short measurement is on screen', !!SA, SA ? `end b at ${Math.round(SA.x)}, ${Math.round(SA.y)}` : 'not in view');
await p.mouse.move(SA.x + 2, SA.y + 1); await p.waitForTimeout(250);
const cur = await p.evaluate(() => __viewer.cv.style.cursor);
await shot(p, '5_360_hover_end.png');
check('360 view: hovering an end shows the move cursor', cur === 'move', `cursor ${cur}`);
const lon0 = await p.evaluate(() => __viewer.viewLon());
await p.mouse.down(); await p.mouse.move(SA.x + 2, SA.y + 1 - 40, { steps: 4 }); await p.waitForTimeout(150);
const mv360 = await item2();
check('360 view: the end follows the pointer while dragging', mv360.b.join() !== s0.b.join() && mv360.a.join() === s0.a.join(), `b ${s0.b.join(', ')} -> ${mv360.b.join(', ')}, a kept`);
await p.mouse.move(SA.x + 2, SA.y + 1 - 80, { steps: 4 }); await p.waitForTimeout(250);
await shot(p, '6_360_drag_end_up.png');
await p.mouse.up(); await p.waitForTimeout(600);
s1 = await item2(); const SB = await scr(s1.b);
check('360 view: the end lands under the pointer', SB && near(SB.y, SA.y - 80, 3) && near(SB.x, SA.x, 3), SB ? `drawn at ${Math.round(SB.x)}, ${Math.round(SB.y)}, pointer ${Math.round(SA.x + 2)}, ${Math.round(SA.y - 79)}` : 'off screen');
check('360 view: the view did not turn', Math.abs(await p.evaluate(() => __viewer.viewLon()) - lon0) < 0.01, '');
const saved2 = await p.evaluate(() => fetch('api/measurements', { cache: 'no-store' }).then(r => r.json()).then(j => j.items[1]));
check('360 view: the new end is saved, clicked ends kept', saved2.b.join() === s1.b.join() && s1.picked && s1.picked.b.join() === s0.b.join(), `b ${saved2.b.join(', ')}, picked ${s1.picked && s1.picked.b.join(', ')}`);
const det2 = await p.evaluate(() => document.querySelector('.ms-item.sel .ms-d')?.textContent || '');
check('list shows the new distance', det2 === (len(s1) < 1 ? `${Math.round(len(s1) * 100)} cm` : `${len(s1).toFixed(2)} m`), det2);

// the line in the 360 view: both ends up/down together
s0 = await item2(); const SM = await scr(mid3(s0));
await p.mouse.move(SM.x, SM.y); await p.waitForTimeout(200);
await p.mouse.down(); await p.mouse.move(SM.x, SM.y + 50, { steps: 5 }); await p.waitForTimeout(250);
await shot(p, '7_360_drag_line_down.png');
await p.mouse.up(); await p.waitForTimeout(500);
s1 = await item2();
const dza = s1.a[2] - s0.a[2], dzb = s1.b[2] - s0.b[2];
check('360 view: dragging the line moves both ends down together', dza < -0.05 && near(dza, dzb, 0.002) && s1.a[0] === s0.a[0] && s1.b[1] === s0.b[1] && near(len(s1), len(s0), 0.003), `dz ${dza.toFixed(3)} / ${dzb.toFixed(3)} m, length ${len(s1).toFixed(3)} m`);

// Esc cancels a 360 drag; a plain click selects (the video does not start)
s0 = await item2(); SA = await scr(s0.a);
await p.mouse.move(SA.x, SA.y); await p.mouse.down(); await p.mouse.move(SA.x, SA.y - 50, { steps: 4 });
await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(300);
s1 = await item2();
check('360 view: Esc while dragging puts it back', s1.a.join() === s0.a.join(), `a ${s1.a.join(', ')}`);
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
SA = await scr(s1.a); await p.mouse.click(SA.x, SA.y); await p.waitForTimeout(400);
const after360 = await p.evaluate(() => ({ sel: __measure.selected, paused: __viewer.pv.paused }));
check('360 view: a click on a measurement selects it', after360.sel === 'dragtest2' && after360.paused && (await item2()).a.join() === s1.a.join(), JSON.stringify(after360));
// while measuring, a click on a measurement in the 360 view still places a point
await p.keyboard.press('d'); await p.mouse.click(SA.x, SA.y); await p.waitForTimeout(500);
const ma = await p.evaluate(() => __measure.mode && __measure.mode.a);
check('measuring (D): a click on a measurement in the 360 view places a point', !!ma && (await item2()).a.join() === s1.a.join(), ma ? `first point ${ma.p.join(', ')}` : 'no point');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
await p.evaluate(() => __measure.resetEnds(__measure.doc.items[1])); await p.waitForTimeout(400);

// a finger on a tablet: drag end b with touch events (wider reach than the mouse)
const tp = await b.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
tp.on('pageerror', e => errors.push(e.message));
await tp.goto(BASE); await tp.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading', null, { timeout: 30000 }); await tp.waitForTimeout(500);
await tp.evaluate(() => { __viewer.pv.pause(); if (!__viewer.mv.big) __viewer.enlargeMap(true); document.getElementById('msPanel').classList.add('hidden'); }); await tp.waitForTimeout(300);   // the list (two rows) would cover end b
const T0 = await tp.evaluate(() => { const V = __viewer, m = __measure.doc.items[0], r = V.mapCv.getBoundingClientRect(); return { x: r.left + V.msx(m.b[0]), y: r.top + V.msy(m.b[1]), b: m.b }; });
const cdp = await tp.context().newCDPSession(tp), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
await touch('touchStart', T0.x + 9, T0.y + 6);   // a fingertip off the dot
for (let k = 1; k <= 6; k++) { await touch('touchMove', T0.x + 9 - 8 * k, T0.y + 6 + 5 * k); await tp.waitForTimeout(30); }
await touch('touchEnd'); await tp.waitForTimeout(600);
const tb = await tp.evaluate(() => __measure.doc.items[0]);
check('tablet: a finger drags an end too', tb.b[0] < T0.b[0] && tb.b[2] === T0.b[2] && tb.srcB === 'plan', `b ${T0.b.join(', ')} -> ${tb.b.join(', ')}`);
await tp.evaluate(() => __measure.resetEnds(__measure.doc.items[0])); await tp.waitForTimeout(500);
// and the selected one up in the 360 view
await tp.evaluate(() => { if (__viewer.mv.big) __viewer.enlargeMap(false); __measure.jump(__measure.doc.items[1]); }); await tp.waitForTimeout(1200);
const T1 = await tp.evaluate(() => { const m = __measure.doc.items[1], s = __notes.project(m.b); return { x: s[0], y: s[1], b: m.b }; });
await touch('touchStart', T1.x + 6, T1.y + 5);
for (let k = 1; k <= 6; k++) { await touch('touchMove', T1.x + 6, T1.y + 5 - 10 * k); await tp.waitForTimeout(30); }
await touch('touchEnd'); await tp.waitForTimeout(600);
const tb2 = await tp.evaluate(() => __measure.doc.items[1]);
check('tablet: a finger drags the selected one\'s end in the 360 view', tb2.b.join() !== T1.b.join(), `b ${T1.b.join(', ')} -> ${tb2.b.join(', ')}`);
await tp.evaluate(() => __measure.resetEnds(__measure.doc.items[1])); await tp.waitForTimeout(500);

check('no script errors', !errors.length, errors.join(' | '));
await b.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nall checks passed');
process.exit(fails ? 1 : 0);
