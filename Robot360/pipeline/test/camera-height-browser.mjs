// Browser check of the camera height setting (Display menu) on the run 003 test viewer, with Playwright + Chromium.
//   node test/viewer-run003.mjs <fixtures/run003> <scratch>              (builds <scratch>/viewer)
//   node viewer-template/serve.mjs --session <scratch>                    (in another window)
//   node test/camera-height-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>]
// Default = the pipeline's fit (track.js camera.cz - floorZ); a height set by hand moves the camera for the floor and
// lidar clicks, is saved in data/camera.json and comes back after a reload; "Fitted" puts it back and removes the file.
// Changes the scratch viewer's camera height and puts it back at the end: use it on test data only.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(40)} ${detail}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };
const getJson = p => fetch(BASE + p, { cache: 'no-store' }).then(r => r.json());
const put = h => fetch(BASE + 'api/camera', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ height_m: h }) });

const browser = await playwright.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await put(null);
await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => window.__tools && window.__notes && window.__viewer.T, null, { timeout: 30000 });
await page.evaluate(() => window.__notes.cloudReady);
// a moment in the corridor, looking ahead and a little down (the floor and the walls in view)
await page.evaluate(() => { const V = window.__viewer; V.seekFrame(Math.round(70 * V.FPS)); V.st.pitch = -20; V.st.dirty = true; });
await page.waitForTimeout(1500);

const probe = () => page.evaluate(() => {
  const V = window.__viewer, NT = window.__notes, TL = window.__tools, W = innerWidth, H = innerHeight, f = V.st.frame;
  const cam = NT.camAt(f), fp = TL.floorPoint(W / 2, H * 0.72, false), lp = TL.floorPoint(W * 0.62, H * 0.45, true);
  return { input: document.getElementById('camHeight').value, dz: V.camDz || 0, camZ: cam.z, floorZ: V.T.camera.floorZ, cz: V.T.camera.cz,
    floorDist: fp ? Math.hypot(fp.x - cam.x, fp.y - cam.y) : null, lidar: lp ? [lp.x, lp.y, lp.z] : null };
});

// 1. default: the pipeline's fit
const a = await probe(), fit = +(a.cz - a.floorZ).toFixed(2);
check('default is the fitted height', a.input === fit.toFixed(2) && a.dz === 0 && Math.abs(a.camZ - a.cz) < 1e-9, `${a.input} m (track.js: cz ${a.cz} - floor ${a.floorZ}), camera z ${a.camZ.toFixed(3)}`);
await page.click('#dispBtn'); await page.waitForTimeout(200);
await shot(page, 'camh_1_default_menu');
check('Fitted button off at the default', await page.evaluate(() => [...document.querySelectorAll('.tl-disp button')].find(b => b.textContent === 'Fitted').disabled));

// 2. set 40 cm higher (the mast question: 10 cm -> 50 cm)
const want = +(fit + 0.4).toFixed(2);
await page.fill('#camHeight', String(want)); await page.press('#camHeight', 'Enter'); await page.waitForTimeout(600);
const b = await probe();
check('camera moved up by the change', Math.abs(b.camZ - a.camZ - 0.4) < 0.006 && Math.abs(b.dz - 0.4) < 0.006, `camera z ${a.camZ.toFixed(3)} -> ${b.camZ.toFixed(3)} m`);
const ratio = b.floorDist / a.floorDist, expect = want / fit;
check('floor click scales with the height', a.floorDist && Math.abs(ratio - expect) < 0.01, `same pixel on the floor: ${a.floorDist.toFixed(2)} m -> ${b.floorDist.toFixed(2)} m away (x${ratio.toFixed(3)}, expected x${expect.toFixed(3)})`);
check('lidar click lands elsewhere', a.lidar && b.lidar && Math.hypot(a.lidar[0] - b.lidar[0], a.lidar[1] - b.lidar[1], a.lidar[2] - b.lidar[2]) > 0.05,
  a.lidar && b.lidar ? `same pixel on the lidar: moved ${(Math.hypot(a.lidar[0] - b.lidar[0], a.lidar[1] - b.lidar[1], a.lidar[2] - b.lidar[2]) * 100).toFixed(0)} cm` : 'no lidar hit');
await shot(page, 'camh_2_set_plus40cm_menu');
const saved = await getJson('api/camera');
check('saved in data/camera.json', Math.abs(saved.height_m - want) < 1e-6 && Math.abs(saved.fitted_m - fit) < 0.006, JSON.stringify({ height_m: saved.height_m, fitted_m: saved.fitted_m }));

// 3. comes back after a reload
await page.reload(); await page.waitForFunction(() => window.__tools && window.__viewer.camDz, null, { timeout: 20000 }).catch(() => { });
const c = await probe();
check('height kept after a reload', c.input === want.toFixed(2) && Math.abs(c.dz - 0.4) < 0.006, `${c.input} m, change ${(c.dz * 100).toFixed(0)} cm`);

// 4. typing in the box is not a viewer shortcut (N = new note, D = measure, M = floor plan)
await page.click('#dispBtn'); await page.click('#camHeight');
const mapBefore = await page.evaluate(() => window.__viewer.st.mapOn);
await page.keyboard.press('m'); await page.keyboard.press('n'); await page.keyboard.press('d');
const keys = await page.evaluate(() => ({ map: window.__viewer.st.mapOn, drawing: !!window.__notes.drawing }));
check('keys in the box are not shortcuts', keys.map === mapBefore && !keys.drawing);
await page.keyboard.press('Escape');

// 5. "Fitted" puts it back and removes the file
await page.evaluate(() => [...document.querySelectorAll('.tl-disp button')].find(b => b.textContent === 'Fitted').click()); await page.waitForTimeout(600);
const d = await probe(), after = await getJson('api/camera');
check('"Fitted" goes back to the fit', d.input === fit.toFixed(2) && d.dz === 0 && Math.abs(d.camZ - a.camZ) < 1e-9, `${d.input} m`);
check('camera.json removed', after.height_m === undefined, JSON.stringify(after));
check('bad heights refused by the server', (await put(7)).status === 400 && (await put('x')).status === 400);

// 6. tablet size: the setting fits in the Display menu
await page.mouse.click(800, 300); await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(400);
await page.click('#dispBtn'); await page.waitForTimeout(200);
const box = await page.locator('#camHeight').boundingBox();
check('tablet: box inside the window', box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1024 && box.y + box.height <= 768, box ? `at ${Math.round(box.x)},${Math.round(box.y)}` : 'not visible');
await shot(page, 'camh_3_tablet_menu');

check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? `all ${results.length} checks passed` : `${results.filter(x => !x).length} of ${results.length} checks FAILED`);
process.exit(ok ? 0 : 1);
