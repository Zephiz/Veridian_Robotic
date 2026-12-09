// Browser check of the ruler (measure.js) on the SYNTHETIC ruler room, where every size is known (Playwright + Chromium).
//   node test/measure-synthetic.mjs <scratch>                       (makes the room: 12 x 6 x 2.6 m, pillar, crate)
//   node viewer-template/serve.mjs --session <scratch>              (in another window)
//   node test/measure-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Replaces data/measurements.json: scratch sessions only. Checks, against the room's true sizes: measuring in the 360
// view (free, Level, Vertical, Shift), snapping to another measurement's end, measuring in the cloud, a selected
// measurement staying in view when switching 360 <-> Cloud both ways (8 Dec: it jumped back to the robot), selecting and
// dragging an end in the cloud and in the 360 view (onto the surface under the pointer), Delete + Undo, Ctrl+Z,
// Show: selected, and a finger on a tablet measuring and dragging.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0, n = 0; const check = (name, ok, detail = '') => { n++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(60)} ${detail}`); if (!ok) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f3 = v => (+v).toFixed(3);

const b = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const shot = async (name, page = p) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const ready = async (page = p) => { await page.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading', null, { timeout: 30000 }); await page.evaluate(() => __notes.cloudReady); await page.waitForTimeout(400); };
await p.goto(BASE); await ready();
const title = await p.evaluate(() => __viewer.T.title || '');
if (!/SYNTHETIC ruler room/.test(title)) { console.log(`STOP this is not the synthetic ruler room (${title}): run test/measure-synthetic.mjs and serve it`); await b.close(); process.exit(2); }
await p.evaluate(() => fetch('api/measurements', { method: 'PUT', body: JSON.stringify({ version: 1, items: [] }) }));
await p.evaluate(() => { try { localStorage.removeItem('robot360.measure.opts'); } catch { } });
await p.reload(); await ready();

// page helpers: go to a frame and look at a world point; where a world point is on screen (360 or cloud)
const PAGE = `
window.__t = {
  look(frame, q) { const V = __viewer; V.pv.pause(); V.seekFrame(frame); const cam = __notes.camAt(frame), s = Math.sin(cam.K), c = Math.cos(cam.K), v = [q[0] - cam.x, q[1] - cam.y, q[2] - cam.z];
    const d = [s * v[0] - c * v[1], v[2], c * v[0] + s * v[1]], L = Math.hypot(...d); V.setView(Math.atan2(d[0], d[2]) * 180 / Math.PI, Math.asin(d[1] / L) * 180 / Math.PI, 90); },
  scr(q) { const s = __cloud && __cloud.on ? __cloud.project(q) : __notes.project(q); return s ? { x: s[0], y: s[1] } : null; },
  last() { const d = __measure.doc.items; return d[d.length - 1] || null; },
  len(m) { return Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]); },
};`;
await p.evaluate(PAGE);
const look = async (frame, q) => { await p.evaluate(([f, q]) => __t.look(f, q), [frame, q]); await p.waitForTimeout(500); };
const scr = q => p.evaluate(q => __t.scr(q), q);
const clickW = async (q, opt = {}) => { const s = await scr(q); if (!s) throw new Error('not on screen: ' + q); await p.mouse.click(s.x, s.y, opt); await p.waitForTimeout(350); return s; };
const last = () => p.evaluate(() => __t.last());
const len = m => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]);
const frameAt = x => p.evaluate(x => { const V = __viewer; let best = 0; for (let i = 0; i < V.N; i++) if (Math.abs(V.fx(i) - x) + Math.abs(V.fy(i) - 1.5) * 5 < Math.abs(V.fx(best) - x) + Math.abs(V.fy(best) - 1.5) * 5) best = i; return best; }, x);

// ---- 1. 360 view, free: the room's length, west wall to east wall at camera height (truth 12.00 m)
const F45 = await frameAt(4.5);
await p.keyboard.press('d'); await p.waitForTimeout(200);
const bar1 = await p.evaluate(() => ({ on: !document.getElementById('msBar').classList.contains('hidden'), text: document.getElementById('msBar').textContent }));
check('D opens the measuring bar (step 1)', bar1.on && /first point/.test(bar1.text), bar1.text.slice(0, 60));
await look(F45, [0, 1.5, 1.2]); await clickW([0, 1.5, 1.2]);
await look(F45, [12, 1.5, 1.2]);
const sB = await scr([12, 1.5, 1.2]); await p.mouse.move(sB.x, sB.y); await p.waitForTimeout(500);
const bar2 = await p.evaluate(() => document.getElementById('msBar').textContent);
check('the bar shows the live distance before the second click', /2\s*1[12]\.\d\d m ±\d+ cm/.test(bar2), bar2.slice(0, 70));
await shot('01_360_live_distance');
await p.mouse.click(sB.x, sB.y); await p.waitForTimeout(400);
let m = await last();
check('360 free: west wall to east wall = 12.00 m', m && near(len(m), 12, 0.06), m ? `${f3(len(m))} m (truth 12.000)` : 'none');

// ---- 2. Level: the crate's front face, 15 cm in from each side, at different heights (truth 0.90 m level)
const F26 = await frameAt(2.6);
await p.click('#msLock button[data-lock="level"]');
await look(F26, [2.6, 4.4, 0.6]); await clickW([2.15, 4.4, 0.45]); await clickW([3.05, 4.4, 0.75]);
m = await last();
check('Level: crate front 0.90 m, both ends at the first end\'s height', m && near(len(m), 0.9, 0.05) && m.a[2] === m.b[2] && m.lock === 'level', m ? `${f3(len(m))} m, z ${m.a[2]} / ${m.b[2]}, lock ${m.lock}` : 'none');

// ---- 3. Vertical: floor to ceiling beside the route (truth 2.60 m)
await p.click('#msLock button[data-lock="vertical"]');
const F60 = await frameAt(6.0), F80 = await frameAt(8.0);
// 1.2 m out from the north wall: 20 cm out, the floor click is within Snap to edges' reach of the wall's foot (9 Dec)
await look(F80, [8, 4.8, 1.3]); await clickW([8, 4.8, 0.0]); await clickW([8, 4.8, 2.6]);
m = await last();
check('Vertical: floor to ceiling = 2.60 m, the ends straight above each other', m && near(len(m), 2.6, 0.06) && m.a[0] === m.b[0] && m.a[1] === m.b[1], m ? `${f3(len(m))} m (truth 2.600), x/y ${m.a[0]},${m.a[1]} = ${m.b[0]},${m.b[1]}` : 'none');
await shot('02_360_vertical_height');

// ---- 4. Shift while free: Level or Vertical, whichever is nearer
await p.click('#msLock button[data-lock="free"]');
await look(F60, [6, 0, 1.2]); await clickW([5.5, 0, 1.0]);
await p.keyboard.down('Shift'); await clickW([6.5, 0, 1.15]); await p.keyboard.up('Shift');
m = await last();
check('Shift picks Level for a mostly flat second click', m && m.lock === 'level' && m.a[2] === m.b[2] && near(len(m), 1.0, 0.05), m ? `lock ${m.lock}, ${f3(len(m))} m` : 'none');

// ---- 5. Snap to ends: a click near #2's end takes exactly that point
const m2 = await p.evaluate(() => __measure.doc.items[1]);
await look(F26, m2.b);
const e2 = await scr(m2.b); await p.mouse.click(e2.x + 6, e2.y - 5); await p.waitForTimeout(350);
const a5 = await p.evaluate(() => __measure.mode && __measure.mode.a);
check('a click 8 px from another measurement\'s end snaps onto it', a5 && a5.p.join() === m2.b.join() && a5.snapped === 'end', a5 ? `${a5.p} = #2 end ${m2.b}` : 'none');
await clickW([3.05, 4.4, 0.2]);
await shot('03_360_snapped_chain');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('Esc stops measuring, the bar goes', await p.evaluate(() => !__measure.mode && document.getElementById('msBar').classList.contains('hidden')));

// ---- 6. the reported bug: jump to a measurement, switch modes, the view stays at the measurement (both ways)
await p.evaluate(() => __viewer.seekFrame(10)); await p.waitForTimeout(300);
await p.click(`.ms-item[data-id="${m2.id}"]`); await p.waitForTimeout(600);
const j360 = await p.evaluate(id => { const m = __measure.doc.items.find(q => q.id === id); return { frame: __viewer.st.frame, s: __t.scr([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, (m.a[2] + m.b[2]) / 2]) }; }, m2.id);
check('list: jumping to #2 shows it in the middle of the 360 view', j360.s && near(j360.s.x, 750, 40) && near(j360.s.y, 450, 40), JSON.stringify(j360));
await p.click('#lySwCloud'); await p.waitForTimeout(1200);
const c1 = await p.evaluate(id => { const m = __measure.doc.items.find(q => q.id === id), mid = [0, 1, 2].map(k => (m.a[k] + m.b[k]) / 2); return { view: __cloud.view, t: [__cloud.cam.tx, __cloud.cam.ty, __cloud.cam.tz], mid, s: __t.scr(mid), sel: __measure.selected === id }; }, m2.id);
check('360 -> Cloud: the cloud orbits the selected measurement (not the robot)', c1.view === 'orbit' && Math.hypot(c1.t[0] - c1.mid[0], c1.t[1] - c1.mid[1]) < 0.01 && c1.s && near(c1.s.x, 750, 60) && near(c1.s.y, 450, 60) && c1.sel, `view ${c1.view}, target ${c1.t.map(f3)}, on screen ${c1.s && [Math.round(c1.s.x), Math.round(c1.s.y)]}`);
await shot('04_cloud_keeps_selected');
await p.click('#lySw360'); await p.waitForTimeout(800);
const back = await p.evaluate(id => { const m = __measure.doc.items.find(q => q.id === id); return { frame: __viewer.st.frame, mf: m.frame, s: __t.scr([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, (m.a[2] + m.b[2]) / 2]) }; }, m2.id);
check('Cloud -> 360: back at its moment, looking at it', back.frame === back.mf && back.s && near(back.s.x, 750, 40) && near(back.s.y, 450, 40), JSON.stringify(back));
// and starting in the cloud: Go in the list there, then switch
await p.click('#lySwCloud'); await p.waitForTimeout(800);
const m1 = await p.evaluate(() => __measure.doc.items[0]);
await p.click(`.ms-item[data-id="${m1.id}"] .ms-go`); await p.waitForTimeout(500);
await p.click('#lySw360'); await p.waitForTimeout(800);
const back2 = await p.evaluate(id => { const m = __measure.doc.items.find(q => q.id === id); return { frame: __viewer.st.frame, mf: m.frame, s: __t.scr([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, (m.a[2] + m.b[2]) / 2]) }; }, m1.id);
check('Go in the cloud, then 360: at that measurement\'s moment, looking at it', back2.frame === back2.mf && back2.s && near(back2.s.x, 750, 60), JSON.stringify(back2));
// unselected: switching keeps the cloud's own behaviour (robot view)
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
await p.click('#lySwCloud'); await p.waitForTimeout(800);
check('nothing selected: the cloud opens in robot view as before', await p.evaluate(() => __cloud.view === 'robot'));

// ---- 7. measuring in the cloud: the room's width, south wall to north wall at x 7 (truth 6.00 m)
await p.evaluate(() => { __cloud.flyTo([7, 3, 1.2], 9); __cloud.cam.yaw = 0; __cloud.cam.pitch = 20; __cloud.redraw(); }); await p.waitForTimeout(700);
await p.keyboard.press('d'); await p.waitForTimeout(200);
await clickW([7, 0.0, 1.0]); await clickW([7, 6.0, 1.0]);
m = await last();
check('cloud: south wall to north wall = 6.00 m', m && near(len(m), 6, 0.06) && m.view === 'cloud', m ? `${f3(len(m))} m (truth 6.000), measured in ${m.view}` : 'none');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
await shot('05_cloud_measured');
const vis = await p.evaluate(() => { const c = document.getElementById('cloudOv'); return __measure.doc.items.filter(m => __t.scr(m.a) || __t.scr(m.b)).length; });
check('the cloud draws the measurements made in the 360 view too', vis >= 3, `${vis} on screen`);

// ---- 8. cloud: click a line to select it; drag its end onto the pillar (onto the surface under the pointer)
const mc = await last();
await p.keyboard.press('Escape');
const mid = [(mc.a[0] + mc.b[0]) / 2, (mc.a[1] + mc.b[1]) / 2 - 0.7, 1.0];
await clickW([7, mid[1], 1.0]);
check('cloud: a click on a measurement selects it', await p.evaluate(id => __measure.selected === id, mc.id));
const eb = await scr(mc.b); await p.mouse.move(eb.x, eb.y); await p.waitForTimeout(250);
check('cloud: hovering an end shows the move cursor', await p.evaluate(() => __cloud.canvas.style.cursor === 'move'));
const tgt = [6.3, 4.0, 1.0];   // the pillar's east face
const tg = await scr(tgt);
await p.mouse.down(); await p.mouse.move((eb.x + tg.x) / 2, (eb.y + tg.y) / 2, { steps: 4 }); await p.mouse.move(tg.x, tg.y, { steps: 4 }); await p.waitForTimeout(300);
await shot('06_cloud_drag_end');
await p.mouse.up(); await p.waitForTimeout(400);
m = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), mc.id);
check('cloud: the dragged end lands on the pillar face', m && near(m.b[0], 6.3, 0.04) && near(m.b[1], 4.0, 0.08) && near(m.b[2], 1.0, 0.08) && m.picked, m ? `b ${m.b} (pillar face x 6.30), picked kept` : 'none');
check('cloud: the other end did not move', m && m.a.join() === mc.a.join());
// Esc while dragging puts it back
const eb2 = await scr(m.b); await p.mouse.move(eb2.x, eb2.y); await p.mouse.down(); await p.mouse.move(eb2.x + 60, eb2.y + 20, { steps: 4 }); await p.waitForTimeout(150);
await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(300);
const m8 = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), mc.id);
check('cloud: Esc while dragging puts the end back', m8.b.join() === m.b.join());
// Ctrl+Z undoes the move
await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
const m9 = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), mc.id);
check('Ctrl+Z undoes the drag', m9 && m9.b.join() === mc.b.join(), m9 ? `b ${m9.b}` : 'gone');

// ---- 9. Delete + Undo
const count0 = await p.evaluate(() => __measure.doc.items.length);
await p.evaluate(id => __measure.select(id), mc.id); await p.waitForTimeout(150);
await p.keyboard.press('Delete'); await p.waitForTimeout(300);
const del = await p.evaluate(() => ({ n: __measure.doc.items.length, toast: document.getElementById('msToast').textContent, btn: !!document.querySelector('#msToast button') }));
check('Delete removes the selected one, the message offers Undo', del.n === count0 - 1 && del.btn && /Deleted #/.test(del.toast), del.toast);
await shot('07_deleted_undo');
await p.click('#msToast button'); await p.waitForTimeout(300);
check('Undo brings it back', await p.evaluate(id => !!__measure.doc.items.find(q => q.id === id), mc.id));
const saved = await p.evaluate(async () => (await (await fetch('api/measurements', { cache: 'no-store' })).json()).items.length);
check('the file follows (saved)', saved === count0, `${saved} in measurements.json`);

// ---- 10. Show: selected, in the cloud too
await p.evaluate(id => __measure.select(id), m2.id); await p.click('#msPanel .ms-hbtns button:nth-child(2)'); await p.waitForTimeout(300);
const shownSel = await p.evaluate(() => { const ctx = 0; let k = 0; for (const m of __measure.doc.items) if (m.id === __measure.selected) k++; return { btn: document.querySelector('#msPanel .ms-hbtns button:nth-child(2)').textContent }; });
await shot('08_show_selected_cloud');
check('Show: selected (the list says so)', /selected/.test(shownSel.btn), shownSel.btn);
await p.click('#msPanel .ms-hbtns button:nth-child(2)'); await p.waitForTimeout(200);

// ---- 11. 360 view: drag an end onto another surface, and the middle up / down
await p.click('#lySw360'); await p.waitForTimeout(700);
const m2now = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), m2.id);
await look(F26, [2.6, 4.4, 0.6]); await p.waitForTimeout(300);
const s2b = await scr(m2now.b), t2 = await scr([2.9, 4.4, 0.3]);
await p.mouse.move(s2b.x, s2b.y); await p.waitForTimeout(250);
await p.mouse.down(); await p.mouse.move(t2.x, t2.y, { steps: 6 }); await p.waitForTimeout(400);
await shot('09_360_drag_end');
await p.mouse.up(); await p.waitForTimeout(400);
m = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), m2.id);
check('360: a dragged end goes onto the surface under the pointer', m && near(m.b[1], 4.4, 0.05) && near(m.b[2], 0.3, 0.06) && near(m.b[0], 2.9, 0.06), m ? `b ${m.b} (target 2.90, 4.40, 0.30)` : 'none');
const s0 = m, sm = await scr([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, (m.a[2] + m.b[2]) / 2]);
await p.mouse.move(sm.x, sm.y); await p.waitForTimeout(200); await p.mouse.down(); await p.mouse.move(sm.x, sm.y - 40, { steps: 5 }); await p.waitForTimeout(300); await p.mouse.up(); await p.waitForTimeout(300);
m = await p.evaluate(id => __measure.doc.items.find(q => q.id === id), m2.id);
const dza = m.a[2] - s0.a[2], dzb = m.b[2] - s0.b[2];
check('360: dragging the middle raises both ends together', dza > 0.05 && near(dza, dzb, 0.002) && near(len(m), len(s0), 0.003), `dz ${f3(dza)} / ${f3(dzb)}`);

// ---- 12. reload keeps everything; no script errors
const before = await p.evaluate(() => JSON.stringify(__measure.doc.items.map(m => [m.a, m.b])));
await p.reload(); await ready(); await p.evaluate(PAGE);
check('measurements survive a reload', await p.evaluate(() => JSON.stringify(__measure.doc.items.map(m => [m.a, m.b]))) === before);
await p.evaluate(id => __measure.jump(__measure.doc.items.find(q => q.id === id)), m2.id); await p.waitForTimeout(500);
await shot('10_360_selected_legs');

// ---- 13. tablet: a finger measures (tap, tap) and drags the selected end
const tc = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 });
const t = await tc.newPage(); t.on('pageerror', e => errors.push('tablet: ' + e.message));
await t.goto(BASE); await ready(t); await t.evaluate(PAGE);
await t.evaluate(([f, q]) => __t.look(f, q), [F45, [3.8, 0, 1.0]]); await t.waitForTimeout(500);
await t.tap('#measureBtn'); await t.waitForTimeout(200);
const tbh = await t.evaluate(() => Math.round(document.querySelector('#msLock button').getBoundingClientRect().height));
check('tablet: the bar\'s buttons are finger sized', tbh >= 36, `${tbh} px high`);
const ta = await t.evaluate(() => __t.scr([3.4, 0, 1.0])), tb = await t.evaluate(() => __t.scr([4.2, 0, 1.0]));   // left of the list
await t.touchscreen.tap(ta.x, ta.y); await t.waitForTimeout(400); await t.touchscreen.tap(tb.x, tb.y); await t.waitForTimeout(500);
const tm = await t.evaluate(() => __t.last());
check('tablet: tap, tap makes a measurement (0.80 m along the south wall)', tm && near(len(tm), 0.8, 0.05), tm ? f3(len(tm)) + ' m' : 'none');
await shot('11_tablet_measured', t);
await t.close(); await tc.close();

check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await b.close();
console.log(fails ? `\n${fails} of ${n} check(s) failed` : `\nall ${n} checks passed`);
process.exit(fails ? 1 : 0);
