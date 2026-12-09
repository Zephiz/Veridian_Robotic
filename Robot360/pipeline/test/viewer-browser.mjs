// Browser check of the 360 viewer's quality-of-life tools on the run 003 test viewer, with Playwright + Chromium.
//   node test/viewer-run003.mjs <fixtures/run003> <scratch>              (builds <scratch>/viewer, with hover previews)
//   node viewer-template/serve.mjs --session <scratch>                    (in another window)
//   node test/viewer-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Adds a note, a room and test settings to that scratch viewer: use it on test data only.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(40)} ${detail}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const getJson = p => fetch(BASE + p).then(r => r.json());

const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = [];
const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); }); };
watch(page);
// clean start: no notes, no rooms, default display settings
await fetch(BASE + 'api/notes', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [] }) });
await fetch(BASE + 'api/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, items: [] }) });
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.__viewer && window.__tools && window.__viewer.pv.readyState >= 2, null, { timeout: 30000 }); await page.waitForTimeout(800);
const ev = (fn, arg) => page.evaluate(fn, arg);
const seek = async t => { await ev(t => { window.__viewer.pv.pause(); window.__viewer.seekTime(t); }, t); await page.waitForFunction(() => !window.__viewer.pv.seeking); await page.waitForTimeout(300); };
// docs/design/UI_SYSTEM.md: rail (360 | Cloud, Follow, Ahead, Notes, Share, Display), Note / Measure / zoom bottom right,
// full screen and help in the player, the run box under the Robot360 bar
const lay0 = await page.evaluate(() => { const q = s => document.querySelector(s), r = s => q(s).getBoundingClientRect();
  return { rail: document.querySelectorAll('#lyRail .ly-btn').length, strip: [...document.querySelectorAll('#lyStrip > button')].map(b => b.id), bar: !!q('#barTop #fsBtn') && !!q('#barTop #helpBtn') && !!q('#barTop #badge'),
    under: r('#lyPill').top >= r('#r360nav').bottom - 1 && r('#lyRail').top >= r('#lyPill').bottom - 1 }; });
check('layout: icon rail, tool strip, run box', lay0.rail >= 7 && lay0.strip.join() === 'lyNote,measureBtn,,' && lay0.bar && lay0.under && /run 003/.test(await page.locator('#lyPill').textContent()) && !await page.locator('#hud').isVisible(), JSON.stringify(lay0));
check('viewer loads with the new buttons', await page.locator('#shareBtn').isVisible() && await page.locator('#dispBtn').isVisible() && await page.locator('#fsBtn').isVisible() && await page.locator('#mapRooms').isVisible());

// ---- 2. floor plan: zoom, pan, enlarge, hover preview
await seek(40);
const box = await page.locator('#map').boundingBox(), rob = await ev(() => window.__viewer.mapXY(40));
await page.mouse.move(rob.x, rob.y); for (let k = 0; k < 4; k++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(60); }
const z = await ev(() => window.__viewer.mv.z);
check('plan zooms with the wheel', z > 2, `zoom ${z.toFixed(2)}x`);
const o0 = await ev(() => ({ ...window.__viewer.mv }));
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30, { steps: 5 }); await page.mouse.up();
const o1 = await ev(() => ({ ...window.__viewer.mv }));
check('plan pans with a drag (no jump)', Math.abs(o1.ox - o0.ox - 40) < 2 && Math.abs(o1.oy - o0.oy - 30) < 2 && Math.abs(await ev(() => window.__viewer.st.frame / window.__viewer.FPS) - 40) < 0.2, `moved ${(o1.ox - o0.ox).toFixed(0)}, ${(o1.oy - o0.oy).toFixed(0)} px`);
// panned so the robot is off the visible part: the plan stays where it was left (it used to snap back to the robot)
const rb = await ev(() => window.__viewer.mapXY(40)), away = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
const dxy = [rb.x < away.x ? -1 : 1, rb.y < away.y ? -1 : 1].map(v => v * 0.45);   // drag the robot toward the far side and beyond
await page.mouse.move(away.x, away.y); await page.mouse.down(); await page.mouse.move(away.x + dxy[0] * box.width * 1.6, away.y + dxy[1] * box.height * 1.6, { steps: 8 }); await page.mouse.up();
const o2 = await ev(() => ({ ...window.__viewer.mv })); await ev(() => window.__viewer.drawMap()); await page.waitForTimeout(400);
const o3 = await ev(() => ({ ...window.__viewer.mv })), rOff = await ev(() => window.__viewer.mapXY(40));
const offView = rOff.x < box.x || rOff.x > box.x + box.width || rOff.y < box.y || rOff.y > box.y + box.height;
check('a pan away from the robot stays put', offView && o3.ox === o2.ox && o3.oy === o2.oy && o3.follow === false, `robot at ${Math.round(rOff.x - box.x)}, ${Math.round(rOff.y - box.y)} in a ${Math.round(box.width)} x ${Math.round(box.height)} plan, offset kept`);
await page.mouse.move(box.x + 30, box.y + 4);   // off the plan, so no hover tip
await shot(page, '00c_plan_pan_stays');
await ev(() => { window.__viewer.seekTime(40.5); window.__viewer.drawMap(); });
const o4 = await ev(() => ({ ...window.__viewer.mv }));
check('... also while the video moves on', o4.ox === o2.ox && o4.oy === o2.oy, '');
await ev(() => { const z0 = window.__viewer.mv.z; window.__viewer.resetMap(); window.__viewer.zoomMap(z0); });
check('reset (⟲) follows the robot again', await ev(() => window.__viewer.mv.follow), '');
await ev(() => window.__viewer.seekTime(40));
const p50 = await ev(() => window.__viewer.mapXY(50));
await page.mouse.move(p50.x, p50.y); await page.waitForTimeout(150); await page.mouse.move(p50.x + 1, p50.y); await page.waitForTimeout(900); await page.mouse.move(p50.x, p50.y); await page.waitForTimeout(300);
const prev = await ev(() => { const t = document.getElementById('mapTip'), c = t.querySelector('canvas'); if (t.style.display !== 'block' || !c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; } const n = d.length / 4; return { text: t.textContent, sd: Math.sqrt(s2 / n - (s / n) ** 2) }; });
check('hovering the path shows a picture', prev && prev.sd > 15, prev ? `"${prev.text}", picture contrast ${prev.sd.toFixed(0)}` : 'no tip');
const tipOv = await ev(() => { const a = document.getElementById('mapTip').getBoundingClientRect(), b = document.getElementById('mapPanel').getBoundingClientRect();
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); });
check('the hover picture sits beside the plan, not over it', tipOv === 0, `overlap ${tipOv} px²`);
await shot(page, '01_plan_zoom_hover');
await page.click('#mapBig'); await page.waitForTimeout(200);
const wBig = (await page.locator('#map').boundingBox()).width;
check('plan enlarges', wBig > box.width * 1.3, `${box.width.toFixed(0)} -> ${wBig.toFixed(0)} px wide`);
{ const q = await ev(() => window.__viewer.mapXY(window.__viewer.st.frame / window.__viewer.FPS + 3)); await page.mouse.move(q.x, q.y); await page.waitForTimeout(150); await page.mouse.move(q.x + 1, q.y); await page.waitForTimeout(600);
  const o = await ev(() => { const t = document.getElementById('mapTip'), a = t.getBoundingClientRect(), b = document.getElementById('mapPanel').getBoundingClientRect();
    return { shown: t.style.display === 'block', ov: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) }; });
  check('enlarged plan: the hover picture sits beside it', o.shown && o.ov === 0, JSON.stringify(o));
  await shot(page, '01b_plan_big_hover'); }
await page.click('#mapBig'); await page.click('#mapReset'); await page.mouse.move(800, 400);
check('plan resets to the whole route', await ev(() => window.__viewer.mv.z) === 1);

// ---- timeline: seek preview on hover (picture of that moment above the cursor), plan marks the spot; folding the bar
const tlb = await page.locator('#timeline').boundingBox(), tx = await ev(() => window.__viewer.timelineXY(100));
await page.mouse.move(tx.x, tlb.y + 8); await page.waitForTimeout(150); await page.mouse.move(tx.x + 1, tlb.y + 8); await page.waitForTimeout(900); await page.mouse.move(tx.x, tlb.y + 8); await page.waitForTimeout(300);
const tt = await ev(() => { const t = document.getElementById('tlTip'), c = t.querySelector('canvas'), r = t.getBoundingClientRect(), b = document.getElementById('bar').getBoundingClientRect(); if (t.style.display !== 'block' || !c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; } const n = d.length / 4;
  return { text: t.textContent, sd: Math.sqrt(s2 / n - (s / n) ** 2), above: r.bottom <= b.top + 1, w: r.width, hover: window.__viewer.st.frame }; });
check('timeline hover: preview picture above it', tt && tt.sd > 15 && tt.above && /1:40/.test(tt.text), tt ? `"${tt.text}", ${tt.w.toFixed(0)} px wide, contrast ${tt.sd.toFixed(0)}` : 'no tip');
await shot(page, '00_timeline_hover');
await page.mouse.move(800, 300); await page.waitForTimeout(100);
await page.click('#barFold'); await page.waitForTimeout(150);
check('Tab / ▾ hides the controls, the timeline stays', !await page.locator('#lyRail').isVisible() && !await page.locator('#lyStrip').isVisible() && await page.locator('#timeline').isVisible());
await shot(page, '00b_bar_folded');
await page.click('#barFold'); await page.waitForTimeout(100);

// ---- 1. link to this exact view
await seek(61.3); await ev(() => { const V = window.__viewer; V.setMode('world'); V.lookAz(123); V.st.pitch = -12; V.st.fov = 70; V.updateHud(); });
const link = await ev(() => window.__tools.viewLink());
const p2 = await ctx.newPage(); watch(p2); await p2.goto(link);
await p2.waitForFunction(() => window.__viewer && window.__viewer.pv.readyState >= 1 && Math.abs(window.__viewer.st.frame / window.__viewer.FPS - 61.3) < 0.1, null, { timeout: 20000 }).catch(() => { });
const got = await p2.evaluate(() => { const V = window.__viewer; return { t: V.st.frame / V.FPS, az: V.wrap180(V.viewMapHeading()), pitch: V.st.pitch, fov: V.st.fov, mode: V.st.mode }; });
check('a copied link opens the same view', Math.abs(got.t - 61.3) < 0.05 && Math.abs(got.az - 123) < 0.2 && got.pitch === -12 && got.fov === 70 && got.mode === 'world', `${link.replace(BASE, '')} -> ${got.t.toFixed(2)} s, ${got.az.toFixed(1)} deg, ${got.mode}`);
await p2.close();
await page.click('#shareBtn'); await page.locator('.tl-item', { hasText: 'Copy link' }).click(); await page.waitForTimeout(200);
check('Copy link shows the link to copy', (await page.locator('.tl-link input').inputValue()).includes('#view=61.'));
await page.keyboard.press('Escape'); await page.mouse.click(800, 120); await page.waitForTimeout(100); await ev(() => window.__viewer.pv.pause());

// ---- 3. pictures
await seek(61.3); await ev(() => { const V = window.__viewer; V.setMode('follow'); V.lookAhead(); });
let dl = page.waitForEvent('download'); await page.keyboard.press('s'); let d = await dl, f = await d.path();
const { statSync, readFileSync } = await import('node:fs');
const jpg = readFileSync(f);
check('S saves a stamped picture of the view', jpg[0] === 0xff && jpg[1] === 0xd8 && jpg.length > 40000, `${d.suggestedFilename()} ${(jpg.length / 1024).toFixed(0)} KB`);
if (SHOTS) writeFileSync(join(SHOTS, '02_saved_view.jpg'), jpg);
await page.click('#shareBtn'); dl = page.waitForEvent('download'); await page.locator('.tl-item', { hasText: 'full 360' }).click(); d = await dl; f = await d.path();
check('full 360 frame saves', statSync(f).size > 100000, `${d.suggestedFilename()} ${(statSync(f).size / 1024).toFixed(0)} KB`);

// ---- 4. brightness (and the auto setting)
const mean = () => ev(() => { const c = window.__tools.viewCanvas(), x = document.createElement('canvas'); x.width = 160; x.height = 90; const g = x.getContext('2d'); g.drawImage(c, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; });
const m1 = await mean(); await ev(() => window.__tools.applyBright(2)); await page.waitForTimeout(100); const m2 = await mean();
await ev(() => window.__tools.applyBright(0.6)); await page.waitForTimeout(100); const m3 = await mean();
check('brightness brightens and darkens', m2 > m1 * 1.12 && m3 < m1 * 0.9, `mean ${m1.toFixed(0)} -> ${m2.toFixed(0)} at 200%, ${m3.toFixed(0)} at 60%`);
await ev(() => window.__tools.applyBright(1));
await page.click('#dispBtn'); await page.locator('.tl-chk', { hasText: 'Auto brightness' }).click(); await page.waitForTimeout(1600);
const autoB = await ev(() => window.__tools.bright);
check('auto brightness runs (bright office: stays near 100%)', autoB.auto && autoB.b >= 1 && autoB.b < 1.6, `luma ${(await ev(() => window.__tools.meanLuma())).toFixed(2)}, set ${Math.round(autoB.b * 100)}%`);
await page.locator('.tl-chk', { hasText: 'Auto brightness' }).click();

// ---- 10. robot cover
await ev(() => { const V = window.__viewer; V.st.pitch = -80; V.st.fov = 100; V.st.dirty = true; });
await page.locator('.tl-chk', { hasText: 'Cover the robot' }).click(); await page.waitForTimeout(300);
check('robot cover on, off by default', await ev(() => window.__viewer.look.cap) > 30 && await ev(() => localStorage.getItem('robot360.robotCover')) === '1');
await page.mouse.click(800, 120); await shot(page, '03_robot_cover');
await page.click('#dispBtn'); await page.locator('.tl-chk', { hasText: 'Cover the robot' }).click(); await page.mouse.click(800, 120);
await ev(() => { window.__viewer.pv.pause(); window.__viewer.lookAhead(); }); await page.waitForTimeout(100);

// ---- path on the floor (on by default, W turns it off)
await seek(40); await ev(() => { const V = window.__viewer; V.lookAhead(); V.st.pitch = -15; V.st.fov = 100; V.st.dirty = true; V.updateHud(); }); await page.waitForTimeout(300);
const pathPx = () => ev(() => { const c = document.getElementById('tlOv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n; });
const pp = await ev(() => { const p = window.__tools.pathPoints().filter(Boolean); return { n: p.length, walked: p.filter(q => q.walked && q.seen).length, ahead: p.filter(q => !q.walked && q.seen).length, hidden: p.filter(q => !q.seen).length }; });
const px1 = await pathPx();
check('path on the floor drawn (walked and ahead)', await ev(() => window.__tools.pathOn) && px1 > 500 && pp.walked > 3 && pp.ahead > 3, `${px1} px; points walked ${pp.walked}, ahead ${pp.ahead}, behind walls ${pp.hidden}`);
await shot(page, '04a_floor_path');
await page.mouse.move(800, 200); await page.keyboard.press('w'); await page.waitForTimeout(150); const px2 = await pathPx();
check('W hides the path, W shows it again', px2 < 50 && await ev(() => localStorage.getItem('robot360.floorPath')) === '0', `${px2} px when hidden`);
await page.keyboard.press('w'); await page.waitForTimeout(100);

// ---- 5. double-click the floor
await seek(40); await ev(() => { const V = window.__viewer; V.lookAhead(); V.st.pitch = -20; V.st.fov = 90; V.st.dirty = true; V.updateHud(); }); await page.waitForTimeout(200);
const before = await ev(() => { const V = window.__viewer, i = V.st.frame; return { f: i, x: V.fx(i), y: V.fy(i), az: V.viewMapHeading() }; });
await page.mouse.move(800, 640); await page.waitForTimeout(150);
const ring = await ev(() => window.__tools.ring);
check('a ring shows on the floor under the mouse', ring && ring.ok, ring ? `at ${ring.x.toFixed(1)}, ${ring.y.toFixed(1)}` : 'none');
await shot(page, '04_floor_ring');
await page.mouse.dblclick(800, 640); await page.waitForTimeout(900);
const after = await ev(() => { const V = window.__viewer, i = V.st.frame; return { f: i, x: V.fx(i), y: V.fy(i), az: V.viewMapHeading(), paused: V.pv.paused }; });
const moved = Math.hypot(after.x - before.x, after.y - before.y);
check('double-click on the floor goes there', after.f > before.f && moved > 1 && moved < 8 && after.paused && Math.abs(((after.az - before.az + 540) % 360) - 180) < 1,
  `${(before.f / 29.97).toFixed(1)} s -> ${(after.f / 29.97).toFixed(1)} s, ${moved.toFixed(1)} m, same direction`);

// ---- 8. rooms
await page.click('#mapRooms');
const mr = await page.locator('#map').boundingBox(), cx = mr.x + mr.width / 2, cy = mr.y + mr.height / 2, hw = mr.width / 2 - 6, hh = mr.height / 2 - 6;   // a room over the whole plan
for (const [dx, dy] of [[-hw, -hh], [hw, -hh], [hw, hh]]) { await page.mouse.click(cx + dx, cy + dy); await page.waitForTimeout(80); }
await page.mouse.dblclick(cx - hw, cy + hh); await page.waitForTimeout(150);
await page.locator('.rm-bar input').fill('Lobby test room'); await page.locator('.rm-bar .primary').click(); await page.waitForTimeout(500);
const rooms = await getJson('api/rooms');
check('a room is drawn, named and saved', rooms.items.length === 1 && rooms.items[0].name === 'Lobby test room' && rooms.items[0].pts.length === 4, `${rooms.items.map(r => `${r.name} (${r.pts.length} corners)`).join(', ')}`);
await ev(() => window.__viewer.drawMap());
check('the info panel says which room', (await page.locator('#hRoom').textContent()) === 'Lobby test room');
await shot(page, '05_room');
await page.click('#mapRooms');

// ---- 7. notes: assignee, due date, filters, printable report
await ev(async () => { const N = window.__notes; N.startDrawing(); N.addVertex(760, 420); await N.finishDrawing(); }); await page.waitForSelector('#noteCard:not(.hidden)');
await page.locator('#noteCard textarea').fill('Test note: scuff on the wall');
const au = page.locator('#noteCard .nc-author'), as = page.locator('#noteCard .nc-assignee');
check('note card: names are empty, never filled in', (await au.inputValue()) === '' && (await as.inputValue()) === '');
await au.fill('Test Person'); await as.fill('Site Team'); await page.locator('#noteCard input[type=date]').fill('2026-12-01');
await page.locator('#noteCard .nc-btns .primary').click(); await page.waitForTimeout(800);
const notes = await getJson('api/notes'), nn = notes.items.at(-1);
check('note saved with assignee and due date', nn && nn.assignee === 'Site Team' && nn.due === '2026-12-01' && nn.author === 'Test Person');
await page.keyboard.press('l'); await page.waitForTimeout(300);
check('notes list shows overdue, assignee and room', await page.locator('.np-due.late').count() >= 1 && (await page.locator('#npList').textContent()).includes('Site Team'));
await page.locator('#npSev').selectOption('5'); await page.waitForTimeout(100);
const none = await page.locator('.np-item').count();
await page.locator('#npSev').selectOption(''); await page.locator('#npRoom').selectOption('Lobby test room'); await page.waitForTimeout(100);
const inRoom = await page.locator('.np-item').count();
check('filters: severity and room', none === 0 && inRoom >= 1, `critical only: ${none}, in the room: ${inRoom}`);
await ev(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
await page.click('#npPrint'); await page.waitForTimeout(400);
const rep = await ev(() => ({ printed: window.__printed, rows: document.querySelectorAll('#printSheet tr').length, text: document.getElementById('printSheet').textContent }));
check('printable notes report of the filtered list', rep.printed === 1 && rep.rows >= 2 && rep.text.includes('Site Team') && rep.text.includes('Lobby test room'), `${rep.rows - 1} row(s)`);
if (SHOTS) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: join(SHOTS, '06_notes_report.pdf'), format: 'A4' }); await page.emulateMedia({ media: 'screen' }); }
await ev(() => window.dispatchEvent(new Event('afterprint')));
await page.keyboard.press('l');

// ---- 6. one-page PDF of a view
await ev(() => window.__notes.jumpTo(window.__notes.doc.items.at(-1), false)); await page.waitForTimeout(800);
await page.click('#shareBtn'); await page.locator('.tl-item', { hasText: 'One-page PDF' }).click(); await page.waitForTimeout(600);
const pv = await ev(() => ({ printed: window.__printed, imgs: document.querySelectorAll('#printSheet img').length, text: document.getElementById('printSheet').textContent }));
check('one-page PDF: picture, plan, notes in view', pv.printed === 2 && pv.imgs === 2 && /Notes in this view/.test(pv.text) && pv.text.includes('Lobby test room'));
if (SHOTS) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: join(SHOTS, '07_view.pdf'), format: 'A4', landscape: true }); await page.emulateMedia({ media: 'screen' }); }
await ev(() => window.dispatchEvent(new Event('afterprint')));
await shot(page, '08_desktop');

// ---- 9. tablet: layout, pinch zoom, double tap
const tab = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const tp = await tab.newPage(); watch(tp);
await tp.goto(BASE + '#view=40.00,90,-20,90,f');
await tp.waitForFunction(() => window.__viewer && window.__viewer.pv.readyState >= 2 && Math.abs(window.__viewer.st.frame / window.__viewer.FPS - 40) < 0.1, null, { timeout: 30000 }); await tp.waitForTimeout(800);
const lay = await tp.evaluate(() => ({ touch: document.body.classList.contains('touch'), tl: document.getElementById('timeline').clientWidth, btn: document.getElementById('play').offsetHeight, fs: !document.getElementById('fsBtn').classList.contains('hidden') }));
check('tablet layout: big buttons, wide timeline', lay.touch && lay.tl > 600 && lay.btn >= 40, `timeline ${lay.tl} px, buttons ${lay.btn} px high`);
await shot(tp, '09_tablet');
const cdp = await tab.newCDPSession(tp), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const fov0 = await tp.evaluate(() => window.__viewer.st.fov);
await touch('touchStart', [[500, 300], [700, 300]]);
for (let k = 1; k <= 6; k++) { await touch('touchMove', [[500 - 15 * k, 300], [700 + 15 * k, 300]]); await tp.waitForTimeout(30); }
await touch('touchEnd', []); await tp.waitForTimeout(200);
const fov1 = await tp.evaluate(() => window.__viewer.st.fov);
check('pinch with two fingers zooms the 360 view', fov1 < fov0 * 0.75, `field of view ${fov0.toFixed(0)} -> ${fov1.toFixed(0)} deg`);
await tp.evaluate(() => { window.__viewer.st.fov = 90; window.__viewer.st.pitch = -20; window.__viewer.st.dirty = true; });
const tf0 = await tp.evaluate(() => window.__viewer.st.frame);
await tp.touchscreen.tap(590, 470); await tp.waitForTimeout(120); await tp.touchscreen.tap(590, 470); await tp.waitForTimeout(900);
const tf1 = await tp.evaluate(() => ({ f: window.__viewer.st.frame, paused: window.__viewer.pv.paused }));
check('double-tap on the floor goes there', tf1.f !== tf0 && tf1.paused, `frame ${tf0} -> ${tf1.f}`);
const mb = await tp.locator('#map').boundingBox(); const z0 = await tp.evaluate(() => window.__viewer.mv.z);
await touch('touchStart', [[mb.x + mb.width / 2 - 20, mb.y + mb.height / 2], [mb.x + mb.width / 2 + 20, mb.y + mb.height / 2]]);
for (let k = 1; k <= 6; k++) { await touch('touchMove', [[mb.x + mb.width / 2 - 20 - 8 * k, mb.y + mb.height / 2], [mb.x + mb.width / 2 + 20 + 8 * k, mb.y + mb.height / 2]]); await tp.waitForTimeout(30); }
await touch('touchEnd', []);
check('pinch zooms the floor plan', await tp.evaluate(() => window.__viewer.mv.z) > z0 * 1.5, `zoom ${(await tp.evaluate(() => window.__viewer.mv.z)).toFixed(2)}x`);
await shot(tp, '10_tablet_zoomed');
await tab.close();

check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const fails = results.filter(r => !r).length;
console.log(`\n${fails ? `${fails} of ${results.length} checks FAILED` : `all ${results.length} checks passed`}`);
process.exitCode = fails ? 1 : 0;
