// Browser check of Snap to edges (viewer-template/edges.js, a toggle in the measuring bar, on by default) on the SYNTHETIC ruler room,
// where every size is known (Playwright + Chromium).
//   node test/measure-synthetic.mjs <scratch>                       (makes the room: 12 x 6 x 2.6 m, pillar, crate)
//   node viewer-template/serve.mjs --session <scratch>              (in another window)
//   node test/edges-browser.mjs [http://127.0.0.1:8360/] [--shots <folder>] [--n 12]
// Replaces data/measurements.json: scratch sessions only. Checks: the toggle is there and on by default, and turned off
// it gives plain clicks; the room's corners are found within 1 cm (worked out in the browser: this room has no edges.json); five edge-to-edge sizes, each measured N times with the clicks
// off by a hand's wobble (gaussian, 5 px), come out within 2 cm of the truth with Snap to edges (and how plain clicks do).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const SHOTS = opt('--shots'), N = +(opt('--n') || 12), SD = 5; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0, n = 0; const check = (name, ok, detail = '') => { n++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(62)} ${detail}`); if (!ok) fails++; };
const TARGETS = [
  { name: 'pillar side, edge to edge 1.2 m up', truth: 0.6, at: [6.0, 1.5], a: [5.7, 3.7, 1.2], b: [6.3, 3.7, 1.2] },
  { name: 'crate length, top corner to top corner', truth: 1.2, at: [2.6, 1.5], a: [2.0, 4.4, 0.9], b: [3.2, 4.4, 0.9] },
  { name: 'crate height, front corner floor to top', truth: 0.9, at: [2.6, 1.5], a: [2.0, 4.4, 0.0], b: [2.0, 4.4, 0.9] },
  { name: 'room height in the corner', truth: 2.6, at: [10.5, 1.5], a: [12, 0, 0], b: [12, 0, 2.6], fov: 110 },
  { name: 'pillar height, outside corner floor to ceiling', truth: 2.6, at: [6.6, 1.5], a: [5.7, 3.7, 0], b: [5.7, 3.7, 2.6], fov: 110 },
];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const b = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
const ready = async () => { await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && window.__measure && __measure.storage !== 'loading', null, { timeout: 30000 }); await p.evaluate(() => __notes.cloudReady); await p.waitForTimeout(400); };
await p.goto(BASE); await ready();
if (!/SYNTHETIC ruler room/.test(await p.evaluate(() => __viewer.T.title || ''))) { console.log('STOP this is not the synthetic ruler room: run test/measure-synthetic.mjs and serve it'); await b.close(); process.exit(2); }
// ---- 1. the toggle: there, on by default, off = plain clicks
await p.evaluate(() => { try { localStorage.removeItem('robot360.measure.opts'); } catch { } });
await p.reload(); await ready(); await p.keyboard.press('d'); await p.waitForTimeout(200);
const tg = await p.evaluate(() => { const b = document.getElementById('msEdges'); return { there: !!b && b.offsetParent !== null, on: !!b && b.classList.contains('on'), text: b ? b.textContent : '' }; });
check('Snap to edges: a toggle in the measuring bar, on by default', tg.there && tg.on, tg.text);
await p.click('#msEdges'); await p.waitForTimeout(150);
check('one click turns it off (saved)', await p.evaluate(() => !document.getElementById('msEdges').classList.contains('on') && JSON.parse(localStorage.getItem('robot360.measure.opts')).edges === false));
await p.click('#msEdges'); await p.keyboard.press('Escape');
// ---- 2. the room's structure
await p.evaluate(() => __edges.load());
const st = await p.evaluate(() => { const S = __edges.structure; return { from: __edges.from, ms: S.ms, corners: S.lines.filter(l => l.kind === 'corner').map(l => l.a.slice(0, 2)) }; });
const want = [[0, 0], [12, 0], [0, 6], [12, 6], [5.7, 3.7], [6.3, 3.7], [5.7, 4.3], [6.3, 4.3], [2, 4.4], [3.2, 4.4], [2, 5.2], [3.2, 5.2]];
const found = want.filter(w => st.corners.some(c => Math.hypot(c[0] - w[0], c[1] - w[1]) <= 0.01));
check('corners found within 1 cm (room, pillar, crate)', found.length >= 11, `${found.length} of ${want.length}, ${st.corners.length} corners in all, ${st.ms} ms (${st.from})`);
// ---- 3. accuracy, plain clicks vs Snap to edges
const results = {};
for (const edges of [false, true]) {
  await p.goto(BASE); await ready();
  await p.evaluate(() => fetch('api/measurements', { method: 'PUT', body: JSON.stringify({ version: 1, items: [] }) }));
  await p.evaluate(e => localStorage.setItem('robot360.measure.opts', JSON.stringify({ lock: 'free', snap: false, edges: e })), edges);
  await p.reload(); await ready();
  await p.evaluate(() => { window.__t = {
    look(frame, q, fov) { const V = __viewer; V.pv.pause(); V.seekFrame(frame); const cam = __notes.camAt(frame), s = Math.sin(cam.K), c = Math.cos(cam.K), v = [q[0] - cam.x, q[1] - cam.y, q[2] - cam.z];
      const d = [s * v[0] - c * v[1], v[2], c * v[0] + s * v[1]], L = Math.hypot(...d); V.setView(Math.atan2(d[0], d[2]) * 180 / Math.PI, Math.asin(d[1] / L) * 180 / Math.PI, fov); },
    frameAt(x, y) { const V = __viewer; let best = 0, bd = 1e9; for (let i = 0; i < V.N; i++) { const d = Math.hypot(V.fx(i) - x, V.fy(i) - y); if (d < bd) { bd = d; best = i; } } return best; } }; });
  await p.keyboard.press('d'); await p.waitForTimeout(200);
  for (const [ti, T] of TARGETS.entries()) {
    const f = await p.evaluate(([x, y]) => __t.frameAt(x, y), T.at), mid = T.a.map((v, k) => (v + T.b[k]) / 2);
    await p.evaluate(([f, q, fov]) => __t.look(f, q, fov), [f, mid, T.fov || 90]); await p.waitForTimeout(400);
    const [A, B] = await p.evaluate(([a, b]) => [__notes.project(a), __notes.project(b)], [T.a, T.b]);
    const errs = []; let snaps = 0;
    for (let k = 0; k < N; k++) {
      if (await p.evaluate(() => !!(__measure.mode && __measure.mode.a))) await p.keyboard.press('Backspace');
      const before = await p.evaluate(() => __measure.doc.items.length);
      await p.mouse.click(A[0] + SD * gauss(), A[1] + SD * gauss()); await p.waitForTimeout(120);
      await p.mouse.click(B[0] + SD * gauss(), B[1] + SD * gauss()); await p.waitForTimeout(160);
      const m = await p.evaluate(() => { const d = __measure.doc.items; return d[d.length - 1] || null; }), after = await p.evaluate(() => __measure.doc.items.length);
      if (after === before || !m) { errs.push(Infinity); continue; }
      errs.push(Math.abs(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]) - T.truth)); if (m.edgeA && m.edgeB) snaps++;
    }
    if (SHOTS) await p.screenshot({ path: join(SHOTS, `edges_${ti + 1}_${edges ? 'snap' : 'plain'}.png`) });
    (results[T.name] ||= {})[edges ? 'snap' : 'plain'] = { errs: errs.sort((x, y) => x - y), snaps };
  }
}
const cm = v => isFinite(v) ? (v * 100).toFixed(1) : 'none';
for (const [name, r] of Object.entries(results)) {
  const s = r.snap.errs, pl = r.plain.errs;
  check(`snap: ${name} within 2 cm`, s.filter(v => v <= 0.02).length >= N - 1 && r.snap.snaps >= N - 2,
    `snapped ${r.snap.snaps}/${N}, median ${cm(s[N >> 1])} cm, worst ${cm(s[N - 1])} cm | plain clicks: median ${cm(pl[N >> 1])} cm, worst ${cm(pl[N - 1])} cm`);
}
check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
await b.close();
console.log(`\n${fails ? `${fails} of ${n} checks FAILED` : `all ${n} checks passed`}`);
process.exit(fails ? 1 : 0);
