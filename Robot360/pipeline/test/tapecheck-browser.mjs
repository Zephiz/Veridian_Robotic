// Browser check of the tape check (tapecheck.js) on the SYNTHETIC ruler room, where every size is known (Playwright + Chromium).
//   node test/measure-synthetic.mjs <scratch>                       (makes the room: 12 x 6 x 2.6 m, pillar, crate)
//   node viewer-template/serve.mjs --session <scratch>              (in another window)
//   node test/tapecheck-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Replaces data/measurements.json and sets the camera height: scratch sessions only.
// The "mast moved" case: the room's video is rendered with the camera 1.20 m above the floor, but the viewer is told
// 1.35 m. Clicks are made where the true points are on the picture (worked out at 1.20 m), as a person would click
// them. Wall to wall still comes out right (the clicks land on the lidar walls), while lengths between floor
// marks, and floor to ceiling from a floor click, read long. The tape lengths typed are the room's true sizes. Checks: typing lengths
// (m, cm, mm, a bad one), the difference per row and in the list, the summary, the camera height fit finding 1.20 m,
// "Use" putting the floor measurements right, the scale fit and "Correct every length" (tape lengths 2% under the
// viewer's for that part), the printed tape sheet (a picture per measurement) and report, a reload keeping it all.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0, n = 0; const check = (name, ok, detail = '') => { n++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(62)} ${detail}`); if (!ok) fails++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f3 = v => (+v).toFixed(3);

const b = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1500, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const shot = async (name, page = p) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const ready = async (page = p) => { await page.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading' && window.__tapecheck, null, { timeout: 30000 }); await page.evaluate(() => __notes.cloudReady); await page.waitForTimeout(600); };
await p.goto(BASE); await ready();
const title = await p.evaluate(() => __viewer.T.title || '');
if (!/SYNTHETIC ruler room/.test(title)) { console.log(`STOP this is not the synthetic ruler room (${title}): run test/measure-synthetic.mjs and serve it`); await b.close(); process.exit(2); }
await p.evaluate(() => fetch('api/measurements', { method: 'PUT', body: JSON.stringify({ version: 1, items: [] }) }));
await p.evaluate(() => { try { localStorage.removeItem('robot360.measure.opts'); } catch { } });
await p.reload(); await ready();
const FIT = await p.evaluate(() => { __tools.setCamHeight(__tools.camFit); return __tools.camFit; });
check('the room\'s fitted camera height is the rendered 1.20 m', near(FIT, 1.2, 0.005), `${FIT} m`);

await p.evaluate(`window.__t = {
  look(frame, q) { const V = __viewer; V.pv.pause(); V.seekFrame(frame); const cam = __notes.camAt(frame), s = Math.sin(cam.K), c = Math.cos(cam.K), v = [q[0] - cam.x, q[1] - cam.y, q[2] - cam.z];
    const d = [s * v[0] - c * v[1], v[2], c * v[0] + s * v[1]], L = Math.hypot(...d); V.setView(Math.atan2(d[0], d[2]) * 180 / Math.PI, Math.asin(d[1] / L) * 180 / Math.PI, 90); },
  scr(q) { const s = __cloud && __cloud.on ? __cloud.project(q) : __notes.project(q); return s ? { x: s[0], y: s[1] } : null; },
  // where q is on the picture: the camera at the height the video was really taken from (the fitted one)
  trueScr(q) { const keep = __viewer.camDz; __viewer.camDz = 0; try { return this.scr(q); } finally { __viewer.camDz = keep; } },
  last() { const d = __measure.doc.items; return d[d.length - 1] || null; },
};`);
const look = async (frame, q) => { await p.evaluate(([f, q]) => __t.look(f, q), [frame, q]); await p.waitForTimeout(450); };
const clickTrue = async q => { const s = await p.evaluate(q => __t.trueScr(q), q); if (!s) throw new Error('not on screen: ' + q); await p.mouse.click(s.x, s.y); await p.waitForTimeout(350); };
const last = () => p.evaluate(() => __t.last());
const len = m => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]);
const frameAt = x => p.evaluate(x => { const V = __viewer; let best = 0; for (let i = 0; i < V.N; i++) if (Math.abs(V.fx(i) - x) + Math.abs(V.fy(i) - 1.5) * 5 < Math.abs(V.fx(best) - x) + Math.abs(V.fy(best) - 1.5) * 5) best = i; return best; }, x);

// ---- 1. the mast moved: the viewer thinks the camera is 15 cm higher than it was
await p.evaluate(() => __tools.setCamHeight(1.35));
const F45 = await frameAt(4.5), F80 = await frameAt(8.0), F26 = await frameAt(2.6);
const made = [];
const measure = async (frame, lookAt, A, B, lock = 'free', label = '') => {
  await p.click(`#msLock button[data-lock="${lock}"]`).catch(() => { });
  await look(frame, lookAt || A); await clickTrue(A); if (!lookAt) await look(frame, B); await clickTrue(B);
  const m = await last(); made.push({ m, label }); return m;
};
await p.keyboard.press('d'); await p.waitForTimeout(200);
await measure(F45, null, [0, 1.5, 1.2], [12, 1.5, 1.2], 'free', 'room length');                 // 12.00 (walls)
await measure(F80, [8, 5.8, 1.3], [8, 5.8, 0.0], [8, 5.8, 2.6], 'vertical', 'floor to ceiling');         // 2.60
await measure(F45, [4.5, 0.6, 0], [3.5, 0.5, 0], [5.5, 0.5, 0], 'free', 'floor mark, along');           // 2.00 (floor)
await measure(F26, [2.6, 0.3, 0], [1.6, 0.4, 0], [3.4, 0.4, 0], 'free', 'floor mark, by the crate');    // 1.80 (floor)
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
const TRUE = [12, 2.6, 2.0, 1.8];
const lens = made.map(({ m }) => len(m));
check('mast moved: wall to wall still reads right (lidar walls)', near(lens[0], 12, 0.06), `${f3(lens[0])} m (truth 12.000)`);
check('mast moved: floor to ceiling (Vertical from a floor click) reads long too', lens[1] > 2.65, `${f3(lens[1])} m (truth 2.600): the floor point lands farther out`);
check('mast moved: lengths between floor marks read about 12% long', lens[2] > 2.12 && lens[3] > 1.9, `${f3(lens[2])} m (truth 2.000), ${f3(lens[3])} m (truth 1.800)`);
check('the clicks on the 360 view are kept with each measurement', await p.evaluate(() => __measure.doc.items.every(m => m.rays && m.rays.a && m.rays.b && Array.isArray(m.rays.a.dir))));
// name them, then a cloud measurement: the room's width at x 7 (6.00 m)
await p.evaluate(names => { __measure.doc.items.forEach((m, i) => { m.label = names[i]; }); __measure.save(); __measure.refreshList(); }, made.map(q => q.label));
await p.click('#lySwCloud'); await p.waitForTimeout(800);
await p.evaluate(() => { __cloud.flyTo([7, 3, 1.2], 9); __cloud.cam.yaw = 0; __cloud.cam.pitch = 20; __cloud.redraw(); }); await p.waitForTimeout(700);
await p.keyboard.press('d'); await p.waitForTimeout(200);
for (const q of [[7, 0.0, 1.0], [7, 6.0, 1.0]]) { const s = await p.evaluate(q => __t.scr(q), q); await p.mouse.click(s.x, s.y); await p.waitForTimeout(350); }
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
const mc = await last();
check('a cloud measurement for the mix (6.00 m room width)', mc && mc.view === 'cloud' && near(len(mc), 6, 0.06) && !mc.rays, mc ? `${f3(len(mc))} m in ${mc.view}` : 'none');
await p.evaluate(id => { const m = __measure.byId(id); m.label = 'room width'; __measure.save(); }, mc.id);
await p.click('#lySw360'); await p.waitForTimeout(800);

// ---- 2. the panel; typing the tape lengths
await p.click('#tcBtn'); await p.waitForTimeout(300);
const rows0 = await p.$$eval('#tcPanel .tc-table tr[data-id]', r => r.length);
check('Tape check opens from the Measurements list, a row per measurement', rows0 === 5, `${rows0} rows`);
const typeIn = async (i, text) => { const el = (await p.$$('#tcPanel .tc-in'))[i]; await el.click({ clickCount: 3 }); await el.type(text); await el.press('Tab'); await p.waitForTimeout(150); };
await typeIn(0, '12');
await typeIn(1, '260 cm');
await typeIn(2, '2000 mm');
await typeIn(3, '1,8');
await typeIn(4, 'six');
const bad = await p.evaluate(() => ({ bad: document.querySelectorAll('#tcPanel .tc-in')[4].classList.contains('bad'), toast: document.getElementById('msToast').textContent, tape: __measure.doc.items[4].tape_m }));
check('a length it cannot read is marked, nothing saved', bad.bad && /2\.49|249 cm/.test(bad.toast) && bad.tape === undefined, bad.toast);
await typeIn(4, '6.000');
const tapes = await p.evaluate(() => __measure.doc.items.map(m => m.tape_m));
check('m, cm, mm and a comma all read as metres', tapes.join() === '12,2.6,2,1.8,6', tapes.join(', '));
const offs = await p.$$eval('#tcPanel .tc-off b', bs => bs.map(x => x.textContent));
check('each row says how far off the viewer is', offs.length === 5 && /^\+/.test(offs[2]) && /^\+/.test(offs[3]), offs.join(' | '));
const sum1 = await p.evaluate(() => document.querySelector('#tcPanel .tc-sum').textContent);
check('summary: compared 5 of 5, typical and largest difference, within ±', /Compared 5 of 5/.test(sum1) && /largest #3|largest #4/.test(sum1) && /within their ± precision/.test(sum1), sum1.slice(0, 160));
const listDet = await p.evaluate(() => [...document.querySelectorAll('#msPanel .ms-det')].map(d => d.textContent).join(' | '));
check('the Measurements list shows the tape length and the difference', /tape 2\.00 m, viewer \+\d+\.\d cm/.test(listDet), listDet.slice(0, 120));
await shot('01_tape_check_typed');

// ---- 3. camera height: the fit finds the rendered 1.20 m, Use puts the floor measurements right
await p.click('#tcPanel .tc-fit'); await p.waitForFunction(() => __tapecheck.fit, null, { timeout: 120000 }); await p.waitForTimeout(200);
const fit = await p.evaluate(() => __tapecheck.fit);
check('camera height fit: 1.20 m (the viewer had 1.35 m)', fit && near(fit.H, 1.2, 0.02) && fit.helps, fit ? `best ${fit.H} m, typical ${f3(fit.typNow)} -> ${f3(fit.typBest)} m over ${fit.n}` : 'none');
const fitText = await p.evaluate(() => document.querySelector('#tcPanel .tc-sum').textContent);
check('it says so, with a Use button', /Best fit 1\.\d\d m/.test(fitText) && !!(await p.$('#tcPanel .tc-use')), fitText.match(/Best fit[^.]*\./)?.[0] || '');
await shot('02_camera_height_fit');
await p.click('#tcPanel .tc-use'); await p.waitForTimeout(500);
const after = await p.evaluate(() => ({ H: __tools.camHeight, items: __measure.doc.items.map(m => ({ d: Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]), t: m.tape_m })) }));
check('Use: the camera height is set', near(after.H, fit.H, 0.001), `${after.H} m`);
const worst = Math.max(...after.items.map(q => Math.abs(q.d - q.t)));
check('Use: every measurement now within 4 cm of the tape', worst <= 0.04, after.items.map(q => `${f3(q.d)}/${q.t}`).join(', '));
check('Use: the cloud measurement did not move', near(after.items[4].d, len(mc), 0.0005));
await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
const undone = await p.evaluate(() => __measure.doc.items.map(m => Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2])));
check('Ctrl+Z puts the measurements back', near(undone[2], lens[2], 0.002), `${f3(undone[2])} m`);
await p.evaluate(h => { __tapecheck.useHeight(h); __tapecheck.render(); }, fit.H); await p.waitForTimeout(300);
await shot('03_after_use_height');

// ---- 4. scale: tape lengths 2% under the viewer's -> a scale of about 0.98 fits, Correct every length applies it
const keepTapes = await p.evaluate(() => __measure.doc.items.map(m => m.tape_m));
await p.evaluate(() => { for (const m of __measure.doc.items) m.tape_m = Math.round(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]) * 0.98 * 1000) / 1000; __measure.save(); __tapecheck.render(); });
const s2 = await p.evaluate(() => __tapecheck.stats());
check('scale fit: lengths 2% long -> ×0.98, it helps', s2.scale && near(s2.scale, 0.98, 0.002) && s2.scaleHelps, `×${s2.scale}, typical ${f3(s2.rawTyp)} -> ${f3(s2.scaledTyp)} m`);
await p.click('#tcScale'); await p.waitForTimeout(300);
const corr = await p.evaluate(() => ({ calib: __measure.doc.calib, shown: __measure.parts(__measure.doc.items[0].a, __measure.doc.items[0].b).d, raw: __measure.rawParts(__measure.doc.items[0].a, __measure.doc.items[0].b).d,
  offs: [...document.querySelectorAll('#tcPanel .tc-off b')].map(x => x.textContent), list: document.querySelector('#msPanel .ms-d').textContent }));
check('Correct every length: the ruler shows map length × scale', corr.calib.on && near(corr.shown, corr.raw * corr.calib.scale, 1e-9), `${f3(corr.raw)} -> ${f3(corr.shown)} m`);
check('…and the differences drop to under 0.5 cm', corr.offs.every(t => parseFloat(t.replace(/[^\d.]/g, '')) < 0.5), corr.offs.join(' | '));
await shot('04_scale_applied');
await p.click('#tcScale'); await p.waitForTimeout(200);
await p.evaluate(t => { __measure.doc.items.forEach((m, i) => { m.tape_m = t[i]; }); __measure.save(); __measure.refreshList(); __tapecheck.render(); }, keepTapes);

// ---- 5. printing: the tape sheet (a picture of each) and the report
await p.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
await p.evaluate(() => __tapecheck.tapeSheet({ test: true }));
const sheet = await p.evaluate(() => ({ printed: window.__printed, cards: document.querySelectorAll('#printSheet .ts-card').length, imgs: [...document.querySelectorAll('#printSheet .ts-pic')].filter(i => i.naturalWidth > 300).length, text: document.getElementById('printSheet').textContent, frame: __viewer.st.frame }));
check('tape sheet: a card with a picture for each measurement, a blank for the tape', sheet.printed === 1 && sheet.cards === 5 && sheet.imgs === 5 && /Tape: _+ m/.test(sheet.text) && /#3 floor mark, along/.test(sheet.text), `${sheet.cards} cards, ${sheet.imgs} pictures`);
if (SHOTS) { await p.emulateMedia({ media: 'print' }); await p.pdf({ path: join(SHOTS, '05_tape_sheet.pdf'), format: 'A4' }); await p.emulateMedia({ media: 'screen' }); }
await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
await p.evaluate(() => __tapecheck.report({ test: true }));
const rep = await p.evaluate(() => ({ printed: window.__printed, rows: document.querySelectorAll('#printSheet tr').length, text: document.getElementById('printSheet').textContent }));
check('report: summary, a row per measurement, the corrections in force', rep.printed === 2 && rep.rows === 6 && /Compared 5 of 5/.test(rep.text) && /Camera height 1\.\d\d m above the floor \((set by hand|as fitted)/.test(rep.text), `${rep.rows - 1} rows`);
if (SHOTS) { await p.emulateMedia({ media: 'print' }); await p.pdf({ path: join(SHOTS, '06_report.pdf'), format: 'A4' }); await p.emulateMedia({ media: 'screen' }); }
await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));

// ---- 6. kept: the tape lengths survive a reload (data/measurements.json); CSV has them
await p.waitForTimeout(600);
await p.reload(); await ready();
const kept = await p.evaluate(() => __measure.doc.items.map(m => m.tape_m).join());
check('the tape lengths are saved with the measurements', kept === keepTapes.join(), kept);
const csv = await p.evaluate(async () => { let txt = ''; const orig = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(t => { txt = t; }); return 'data:,'; };
  [...document.querySelectorAll('#msPanel .ms-small')].find(x => x.textContent === 'CSV').click(); URL.createObjectURL = orig; await new Promise(r => setTimeout(r, 200)); return txt; });
check('CSV: tape_m and viewer_minus_tape_m columns', /tape_m,viewer_minus_tape_m,map_distance_m,scale_applied/.test(csv) && /,2\.000,/.test(csv), csv.split('\r\n')[0].split(',').slice(-4).join(','));

// ---- 7. tablet: the panel fits and the boxes are finger sized
const tab = await b.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const t = await tab.newPage(); t.on('pageerror', e => errors.push(e.message));
await t.goto(BASE); await ready(t);
await t.evaluate(() => { __tapecheck.open(); });
await t.waitForTimeout(400);
const tb = await t.evaluate(() => { const r = document.getElementById('tcPanel').getBoundingClientRect(), i = document.querySelector('#tcPanel .tc-in').getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom], ih: i.height }; });
check('tablet: the panel is on screen, the length boxes finger sized', tb.r[0] >= 0 && tb.r[1] >= 0 && tb.r[2] <= 1024 && tb.r[3] <= 768 && tb.ih >= 32, `panel ${tb.r.map(Math.round)}, box ${Math.round(tb.ih)} px`);
await shot('07_tablet', t);
await tab.close();

check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
// put the room back as it was made: fitted camera height
await p.evaluate(() => __tools.setCamHeight(__tools.camFit)); await p.waitForTimeout(500);
await b.close();
console.log(fails ? `\n${fails} of ${n} checks FAILED` : `\nall ${n} checks passed`);
process.exit(fails ? 1 : 0);
