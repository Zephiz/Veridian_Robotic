// Browser check of the 360 viewer on ANY converted session (not tied to run 003's times, frame rate or robot):
// every moment is picked as a share of the run, every expected number comes from the session's own data.
//   node Robot360/pipeline/viewer-template/serve.mjs --session <session>        (in another window)
//   node tools/public-datasets/viewer-check.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Adds a test note, measurements and settings to that viewer: use it on scratch sessions only.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(48)} ${detail}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const put = (p, items = []) => fetch(BASE + p, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items }) });

const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await put('api/notes'); await put('api/rooms'); await put('api/measurements');
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.__viewer && window.__tools && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 }); await page.waitForTimeout(800);
const ev = (fn, arg) => page.evaluate(fn, arg);
const T = await ev(() => { const T = window.__viewer.T; return { title: T.title, fps: T.fps, frames: T.frames, duration: T.duration, kind: T.kind, camera: T.camera, controller: T.controller, cloudInfo: T.cloudInfo }; });
const D = T.duration, at = u => +(u * D).toFixed(2);
console.log(`${T.title}: ${T.frames} frames at ${T.fps} fps (${D.toFixed(1)} s), ${T.kind}`);
const seek = async t => { await ev(t => { window.__viewer.pv.pause(); window.__viewer.seekTime(t); }, t); await page.waitForFunction(() => !window.__viewer.pv.seeking); await page.waitForTimeout(400); };

// ---- loads
const vid = await ev(() => ({ w: window.__viewer.pv.videoWidth, h: window.__viewer.pv.videoHeight, pill: document.getElementById('lyPill').textContent, front: !document.getElementById('camPanel').classList.contains('hidden') }));
check('viewer loads the 360 video', vid.w === 2 * vid.h && vid.w > 0, `${vid.w} x ${vid.h}`);
check('run pill shows this run\'s title', vid.pill.includes(T.title), JSON.stringify(vid.pill));
check('no front-camera panel when there is no front camera', !T.controller && !vid.front);
await seek(at(0.3)); await shot(page, '01_view');

// ---- plan hover picture, timeline hover picture
const contrast = sel => ev(sel => { const t = document.getElementById(sel), c = t && t.querySelector('canvas'); if (!t || t.style.display !== 'block' || !c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; } const n = d.length / 4; return { text: t.textContent, sd: Math.sqrt(s2 / n - (s / n) ** 2) }; }, sel);
const hp = await ev(t => window.__viewer.mapXY(t), at(0.6));
await page.mouse.move(hp.x, hp.y); await page.waitForTimeout(150); await page.mouse.move(hp.x + 1, hp.y); await page.waitForTimeout(900);
const mt = await contrast('mapTip'); check('hovering the plan\'s path shows a picture', mt && mt.sd > 10, mt ? `"${mt.text}", contrast ${mt.sd.toFixed(0)}` : 'no picture');
await shot(page, '02_plan_hover');
const tlb = await page.locator('#timeline').boundingBox(), tx = await ev(t => window.__viewer.timelineXY(t), at(0.5));
await page.mouse.move(tx.x, tlb.y + 8); await page.waitForTimeout(150); await page.mouse.move(tx.x + 1, tlb.y + 8); await page.waitForTimeout(900);
const tt = await contrast('tlTip'); check('hovering the timeline shows a picture', tt && tt.sd > 10, tt ? `"${tt.text}", contrast ${tt.sd.toFixed(0)}` : 'no picture');
await page.mouse.move(800, 300);

// ---- link to this view
await seek(at(0.45)); await ev(() => { const V = window.__viewer; V.setMode('world'); V.lookAz(123); V.st.pitch = -12; V.st.fov = 70; V.updateHud(); });
const link = await ev(() => window.__tools.viewLink());
const p2 = await ctx.newPage(); await p2.goto(link);
await p2.waitForFunction(t => window.__viewer && window.__viewer.pv.readyState >= 1 && Math.abs(window.__viewer.st.frame / window.__viewer.FPS - t) < 0.6, at(0.45), { timeout: 20000 }).catch(() => { });
const got = await p2.evaluate(() => { const V = window.__viewer; return { t: V.st.frame / V.FPS, az: V.wrap180(V.viewMapHeading()), pitch: V.st.pitch, fov: V.st.fov }; });
check('a copied link opens the same view', Math.abs(got.t - at(0.45)) <= 0.5 / T.fps + 0.01 && Math.abs(got.az - 123) < 0.3 && got.pitch === -12 && got.fov === 70, `${link.replace(BASE, '')} -> ${got.t.toFixed(2)} s, ${got.az.toFixed(1)} deg`);
await p2.close();

// ---- pictures
await ev(() => { const V = window.__viewer; V.setMode('follow'); V.lookAhead(); });
let dl = page.waitForEvent('download'); await page.keyboard.press('s'); let d = await dl, f = await d.path(); const jpg = readFileSync(f);
check('S saves a stamped picture of the view', jpg[0] === 0xff && jpg[1] === 0xd8 && jpg.length > 30000, `${d.suggestedFilename()} ${(jpg.length / 1024).toFixed(0)} KB`);
if (SHOTS) writeFileSync(join(SHOTS, '03_saved_view.jpg'), jpg);
await page.click('#shareBtn'); dl = page.waitForEvent('download'); await page.locator('.tl-item', { hasText: 'full 360' }).click(); d = await dl; f = await d.path();
check('full 360 frame saves', statSync(f).size > 40000, `${d.suggestedFilename()} ${(statSync(f).size / 1024).toFixed(0)} KB`);
await page.keyboard.press('Escape'); await page.mouse.click(800, 120);

// ---- the path on the floor and double-click to go there
const t1 = at(0.35); await seek(t1); await ev(() => { const V = window.__viewer; V.lookAhead(); V.st.pitch = -25; V.st.fov = 100; V.st.dirty = true; V.updateHud(); }); await page.waitForTimeout(400);
const pp = await ev(() => { const p = window.__tools.pathPoints().filter(Boolean); return { walked: p.filter(q => q.walked && q.seen).length, ahead: p.filter(q => !q.walked && q.seen).length, hidden: p.filter(q => !q.seen).length }; });
check('path drawn on the floor (walked and ahead)', pp.ahead > 3, `points walked ${pp.walked}, ahead ${pp.ahead}, behind walls ${pp.hidden}`);
await shot(page, '04_floor_path');
// a floor point on the path ~1.5-3 m ahead, as seen on screen
const tgt = await ev(() => { const V = window.__viewer, NT = window.__notes, i0 = V.st.frame, x0 = V.fx(i0), y0 = V.fy(i0);
  for (let i = i0 + 1; i < V.N; i++) { const dd = Math.hypot(V.fx(i) - x0, V.fy(i) - y0); if (dd < 1.5) continue; if (dd > 3.5) break;
    const s = NT.project([V.fx(i), V.fy(i), V.T.camera.floorZ]); if (s && s[0] > 100 && s[0] < innerWidth - 100 && s[1] > 100 && s[1] < innerHeight - 120) return { i, s, dd }; } return null; });
if (tgt) {
  await page.mouse.move(tgt.s[0], tgt.s[1]); await page.waitForTimeout(200); await page.mouse.dblclick(tgt.s[0], tgt.s[1]); await page.waitForTimeout(1000);
  const aft = await ev(() => window.__viewer.st.frame);
  check('double-click on the floor ahead goes there', Math.abs(aft - tgt.i) <= Math.max(2, T.fps), `aimed at frame ${tgt.i} (${tgt.dd.toFixed(1)} m ahead), now ${aft}`);
} else check('double-click on the floor ahead goes there', false, 'no visible floor point 1.5-3.5 m ahead on the path');

// ---- measuring in the 360 view: floor to ceiling straight down / up, and wall to wall at camera height
await ev(() => window.__notes.cloudReady);
const click = async (rel, pitch) => { await ev(([r, q]) => { const V = window.__viewer; V.setView(V.ffwd(V.st.frame) + r, q, 90); }, [rel, pitch]); await page.waitForTimeout(250); await page.mouse.click(800, 450); await page.waitForTimeout(400); };
// a moment where the floor under the camera is clear (free on the plan), so straight down lands on the floor, not furniture
const clear = await ev(() => { const V = window.__viewer, M = V.T.map, occ = V.occRaw;
  for (const u of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) { const i = Math.round(u * (V.N - 1)), gx = Math.floor((V.fx(i) - M.origin[0]) / M.res), gy = Math.floor(M.h - (V.fy(i) - M.origin[1]) / M.res);
    let free = true; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if ((occ[(gy + dy) * M.w + gx + dx] ?? 0) < 250) free = false; if (free) return i / V.FPS; } return 0.5 * V.T.duration; });
await seek(clear); await page.keyboard.press('d');
await click(0, -80); await click(0, 80);
await page.keyboard.press('Escape');
const ms = await ev(() => window.__measure.doc.items.map(m => ({ ...window.__measure.parts(m.a, m.b), a: m.a, b: m.b, pm: Math.hypot(m.ea, m.eb) })));
const room = T.camera.ceilZ - T.camera.floorZ;
check('360 measure: floor to ceiling = room height', ms[0] && Math.abs(ms[0].v - room) < 0.1, ms[0] ? `at ${clear.toFixed(1)} s: ${ms[0].v.toFixed(3)} m (±${(ms[0].pm * 100).toFixed(0)} cm; floor end z ${ms[0].a[2]}, ceiling end z ${ms[0].b[2]}) vs ${room.toFixed(2)} m from the cloud` : 'no measurement');
await shot(page, '05_measure_360');

// ---- a note pinned to the building (needs the cloud under the click)
await ev(() => { const V = window.__viewer; V.setView(V.ffwd(V.st.frame) + 90, 0, 90); }); await page.waitForTimeout(250);
await ev(async () => { const N = window.__notes; N.startDrawing(); N.addVertex(790, 440); N.addVertex(830, 440); N.addVertex(830, 470); await N.finishDrawing(); });
await page.waitForSelector('#noteCard:not(.hidden)'); await page.locator('#noteCard textarea').fill('Public dataset test note');
check('note card: names empty, never filled in', (await page.locator('#noteCard .nc-author').inputValue()) === '' && (await page.locator('#noteCard .nc-assignee').inputValue()) === '');
await page.locator('#noteCard .nc-btns .primary').click(); await page.waitForTimeout(800);
const nn = (await (await fetch(BASE + 'api/notes')).json()).items.at(-1);
check('note pinned to the building (not just the moment)', nn && nn.anchor === 'world' && nn.world, nn ? `anchor ${nn.anchor}${nn.world ? `, ${nn.world.c.map(v => v.toFixed(2)).join(', ')}` : ''}` : 'not saved');
await shot(page, '06_note');

// ---- point cloud view
await page.mouse.move(800, 300); await page.keyboard.press('p'); await page.waitForFunction(() => window.__cloud && window.__cloud.points && window.__cloud.on, null, { timeout: 30000 }).catch(() => { });
const cl = await ev(() => ({ on: window.__cloud.on, n: window.__cloud.points ? window.__cloud.points.length / 3 : 0 }));
check('point cloud view opens with the cloud', cl.on && cl.n > 10000, `${cl.n} points`);
await ev(() => window.__cloud.overview()); await page.waitForTimeout(700); await shot(page, '07_cloud_overview');
await page.keyboard.press('t'); await page.waitForTimeout(500);
const want = Math.round(at(0.7) * T.fps), sp = await ev(i => { const V = window.__viewer; return window.__cloud.project([V.fx(i), V.fy(i), V.T.camera.floorZ + 0.04]); }, want);
if (sp) { await page.mouse.click(sp[0], sp[1]); await page.waitForTimeout(700); }
const jump = await ev(w => { const V = window.__viewer, f = V.st.frame; return { f, d: Math.hypot(V.fx(f) - V.fx(w), V.fy(f) - V.fy(w)) }; }, want);
// a walk that comes back the same way passes the spot more than once: the viewer then picks the pass nearest in time within 40 cm (cloudview.js pickPath)
check('click on the path in the cloud jumps the 360 view there', sp && jump.d < 0.4, `frame ${jump.f}, ${(jump.d * 100).toFixed(0)} cm from the clicked spot (frame ${want})`);
await shot(page, '08_cloud_top');
const head = await ev(() => fetch(window.__viewer.T.cloudInfo.las, { method: 'HEAD' }).then(r => r.status + ' ' + r.headers.get('content-length')));
check('LAS download served', head.startsWith('200'), head);
await page.keyboard.press('p'); await page.waitForTimeout(300);

check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const fails = results.filter(r => !r).length;
console.log(`\n${fails ? `${fails} of ${results.length} checks FAILED` : `all ${results.length} checks passed`}`);
process.exitCode = fails ? 1 : 0;
