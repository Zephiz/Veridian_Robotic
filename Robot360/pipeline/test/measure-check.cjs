// Browser check of the point cloud view and measuring on a running viewer (Playwright + Chromium).
//   node test/measure-check.cjs [url, default http://127.0.0.1:8360/] [screenshot folder]
// Measures, on run 003: the east corridor wall to wall and floor to ceiling in the 360 view (frame 2121), and the
// start corridor in the point cloud; compares each against the cloud itself. Clears data/measurements.json first.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://127.0.0.1:8360/', SHOTS = process.argv[3] || require('os').tmpdir();
const path = require('path');
let fails = 0; const check = (name, ok, detail) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2, null, { timeout: 30000 });
  await p.evaluate(() => fetch('api/measurements', { method: 'PUT', body: JSON.stringify({ version: 1, items: [] }) }));
  await p.reload(); await p.waitForFunction(() => __viewer.pv.readyState >= 2); await p.evaluate(() => __notes.cloudReady);
  // 360 view: walls either side, then floor and ceiling, at frame 2121
  await p.evaluate(() => { __viewer.pv.pause(); __viewer.seekFrame(2121); }); await p.waitForTimeout(1200);
  await p.keyboard.press('d');
  const click = async (rel, pitch) => { await p.evaluate(([r, q]) => { const V = __viewer; V.setView(V.ffwd(V.st.frame) + r, q, 90); }, [rel, pitch]); await p.waitForTimeout(200); await p.mouse.click(750, 450); await p.waitForTimeout(400); };
  await click(-90, 0); await click(90, 0); await click(0, -75); await click(0, 75);
  await p.keyboard.press('Escape');
  const ms = await p.evaluate(() => __measure.doc.items.map(m => ({ a: m.a, b: m.b, ...__measure.parts(m.a, m.b), pm: Math.hypot(m.ea, m.eb) })));
  check('360 measurements made', ms.length === 2, `${ms.length} of 2`);
  // reference from the web cloud: wall points along each ray at camera height, floor and ceiling under the camera
  await p.evaluate(() => __cloud.show()); await p.waitForFunction(() => __cloud.points, null, { timeout: 20000 });
  const gt = await p.evaluate(ms => {
    const P = __cloud.points, near = (q, r) => { const out = []; for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i] - q[0], P[i + 1] - q[1], P[i + 2] - q[2]) < r) out.push([P[i], P[i + 1], P[i + 2]]); return out; };
    return ms.map(m => [near(m.a, 0.05).length, near(m.b, 0.05).length]);
  }, ms);
  if (ms[0]) check('360 wall-to-wall ends sit on cloud points', gt[0][0] > 0 && gt[0][1] > 0, `${gt[0][0]} and ${gt[0][1]} points within 5 cm; ${ms[0].d.toFixed(3)} m (±${(ms[0].pm * 100).toFixed(0)} cm)`);
  if (ms[1]) { const T = await p.evaluate(() => __viewer.T.camera); check('360 floor to ceiling matches the map floor/ceiling', Math.abs(ms[1].v - (T.ceilZ - T.floorZ)) < 0.05, `${ms[1].v.toFixed(3)} m vs ${(T.ceilZ - T.floorZ).toFixed(2)} m from the map`); }
  await p.screenshot({ path: path.join(SHOTS, 'measure_cloud_overview.png') });
  // cloud view: start corridor, wall to wall from above, on the 1.0-1.5 m slice
  await p.keyboard.press('t'); await p.evaluate(() => { __cloud.setCut('slice'); __cloud.flyTo([0, 0, 0], 5); }); await p.waitForTimeout(400);   // zoomed in: about 4 mm per pixel
  const s = await p.evaluate(() => { const P = __cloud.points, y = 0; let L = -1e9, R = 1e9; for (let i = 0; i < P.length; i += 3) { const fz = __viewer.T.camera.floorZ; if (Math.abs(P[i + 1] - y) > 0.05 || P[i + 2] < fz + 1.0 || P[i + 2] > fz + 1.5) continue; if (P[i] < -0.3 && P[i] > L) L = P[i]; if (P[i] > 0.3 && P[i] < R) R = P[i]; }
    return { L, R, sL: __cloud.project([L, y, __viewer.T.camera.floorZ + 1.25]), sR: __cloud.project([R, y, __viewer.T.camera.floorZ + 1.25]) }; });
  await p.keyboard.press('d'); await p.mouse.click(s.sL[0], s.sL[1]); await p.waitForTimeout(300); await p.mouse.click(s.sR[0], s.sR[1]); await p.waitForTimeout(500); await p.keyboard.press('Escape');
  const mc = await p.evaluate(() => { const m = __measure.doc.items.at(-1); return { view: m.view, ...__measure.parts(m.a, m.b) }; });
  check('cloud measurement across the start corridor', mc.view === 'cloud' && Math.abs(mc.h - (s.R - s.L)) < 0.04, `across ${mc.h.toFixed(3)} m vs innermost wall points ${(s.R - s.L).toFixed(3)} m apart (1.0-1.5 m slice)`);
  await p.evaluate(m => { __cloud.setCut('ceiling'); __cloud.flyTo([0, 0, 0.3], 6); __cloud.cam.yaw = 60; __cloud.cam.pitch = 40; }); await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(SHOTS, 'measure_cloud.png') });
  // the floor plan path click in the cloud: the 360 view jumps
  await p.keyboard.press('t'); await p.waitForTimeout(400);
  const sp = await p.evaluate(() => { const V = __viewer; return __cloud.project([V.fx(1500), V.fy(1500), V.T.camera.floorZ + 0.04]); });
  await p.mouse.click(sp[0], sp[1]); await p.waitForTimeout(600);
  const f = await p.evaluate(() => __viewer.st.frame);
  check('click on the path in the cloud jumps the 360 view', Math.abs(f - 1500) < 60, `frame ${f} (clicked at frame 1500)`);
  const saved = await p.evaluate(() => fetch('api/measurements').then(r => r.json()).then(j => j.items.length));
  check('measurements saved by the server', saved === 3, `${saved} in data/measurements.json`);
  const head = await p.evaluate(() => fetch(__viewer.T.cloudInfo.las, { method: 'HEAD' }).then(r => r.status + ' ' + r.headers.get('content-length')));
  check('LAS download served', head.startsWith('200'), head);
  await p.evaluate(() => __cloud.show()); await p.evaluate(() => __measure.jump(__measure.doc.items[0])); await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(SHOTS, 'measure_360.png') });
  check('no page errors', !errors.length, errors.join(' | ') || 'none');
  console.log(`screenshots in ${SHOTS}`); await b.close(); process.exit(fails ? 1 : 0);
})();
