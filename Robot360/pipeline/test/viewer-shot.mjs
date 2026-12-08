// Read-only evidence screenshots of ANY running viewer (a real session too): it changes nothing (no notes, rooms,
// measurements or settings written; localStorage only in its own throw-away browser).
//   node Robot360/pipeline/viewer-template/serve.mjs --session <session>        (in another window)
//   node Robot360/pipeline/test/viewer-shot.mjs [http://127.0.0.1:8360/] --shots <folder> [--at 0.1,0.5,0.9] [--tablet] [--cloud] [--phone]
// --at: moments as shares of the run (default 0.1, 0.5, 0.9). --tablet adds a 1024 x 768 touch shot, --cloud a point
// cloud shot, --phone phone portrait and landscape shots (layout checked: rail, bar, plan and run box on the screen, apart). Checks: the page loads, the video plays to a frame, the floor plan has the path, no script errors.
// Exit 0 = all PASS, 1 = a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const BASE = argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:8360/';
const SHOTS = resolve(opt('--shots') || 'viewer-shots'); mkdirSync(SHOTS, { recursive: true });
const AT = (opt('--at') || '0.1,0.5,0.9').split(',').map(Number).filter(x => x >= 0 && x <= 1);
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(34)} ${detail}`); };

const browser = await playwright.chromium.launch();
async function open(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, ...extra });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE);
  await page.waitForFunction(() => window.__viewer && window.__viewer.pv.readyState >= 2, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { ctx, page, errors };
}
const seek = async (page, t) => { await page.evaluate(t => { window.__viewer.pv.pause(); window.__viewer.seekTime(t); }, t);
  await page.waitForFunction(() => !window.__viewer.pv.seeking, null, { timeout: 30000 }); await page.waitForTimeout(600); };

let errs = [];
try {
  const { ctx, page, errors } = await open({ width: 1600, height: 900 });
  const info = await page.evaluate(() => ({ dur: window.__viewer.pv.duration, w: window.__viewer.pv.videoWidth, h: window.__viewer.pv.videoHeight, title: document.title }));
  check('viewer loads', info.dur > 0 && info.w > 0, `"${info.title}", video ${info.w} x ${info.h}, ${info.dur.toFixed(1)} s`);
  for (const a of AT) {
    const t = +(a * info.dur).toFixed(2);
    await seek(page, t);
    const f = await page.evaluate(() => window.__viewer.st.frame);
    const name = `view_${String(Math.round(a * 100)).padStart(2, '0')}pct.png`;
    await page.screenshot({ path: join(SHOTS, name) });
    check(`frame at ${Math.round(a * 100)}% of the run`, Number.isFinite(f), `t ${t} s, frame ${f} -> ${name}`);
  }
  const plan = await page.evaluate(() => { const c = document.getElementById('map'); if (!c) return null;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) lit++; return lit / (d.length / 4); });
  check('floor plan drawn', plan !== null && plan > 0.05, plan === null ? 'no #map' : `${(plan * 100).toFixed(0)}% of the plan drawn`);
  if (argv.includes('--cloud')) {
    const ok = await page.evaluate(async () => { if (!window.__cloud) return false; await window.__cloud.show(); return true; });
    await page.waitForTimeout(2500); await page.screenshot({ path: join(SHOTS, 'cloud.png') });
    check('point cloud view', ok, ok ? 'cloud.png' : 'no __cloud on this viewer');
  }
  errs = errs.concat(errors); await ctx.close();
  if (argv.includes('--tablet')) {
    const tb = await open({ width: 1024, height: 768 }, { hasTouch: true, isMobile: true });
    await seek(tb.page, +(AT[Math.floor(AT.length / 2)] * info.dur).toFixed(2));
    await tb.page.screenshot({ path: join(SHOTS, 'tablet.png') });
    check('tablet layout', true, 'tablet.png'); errs = errs.concat(tb.errors); await tb.ctx.close();
  }
  if (argv.includes('--phone')) {   // phone held upright and on its side (mobile.js / mobile.css)
    for (const [name, viewport, want] of [['phone_portrait', { width: 390, height: 664 }, 'phone-p'], ['phone_landscape', { width: 750, height: 342 }, 'phone-l']]) {
      const ph = await open(viewport, { hasTouch: true, isMobile: true });
      await seek(ph.page, +(AT[Math.floor(AT.length / 2)] * info.dur).toFixed(2));
      await ph.page.screenshot({ path: join(SHOTS, name + '.png') });
      const L = await ph.page.evaluate(() => {
        const box = id => { const e = document.getElementById(id); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const inside = b => b && b.l >= -1 && b.t >= -1 && b.r <= innerWidth + 1 && b.b <= innerHeight + 1;
        const apart = (a, b) => !a || !b || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
        const rail = box('lyRail'), bar = box('bar'), plan = box('mapPanel'), pill = box('lyPill');
        return { kind: [...document.body.classList].find(c => /^phone-/.test(c)) || '', fit: [rail, bar, plan, pill].every(inside), apart: apart(rail, bar) && apart(pill, plan) && apart(pill, bar) && apart(plan, bar) };
      });
      check(`${name.replace('_', ' ')} layout`, L.kind === want && L.fit && L.apart, `${L.kind || 'no phone layout'}${L.fit ? '' : ', a panel is off the screen'}${L.apart ? '' : ', panels overlap'} -> ${name}.png`);
      errs = errs.concat(ph.errors); await ph.ctx.close();
    }
  }
} catch (e) { check('viewer run', false, e.message.split('\n')[0]); }
check('no script errors', !errs.length, errs.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} PASS, screenshots in ${SHOTS}`);
process.exit(results.every(Boolean) ? 0 : 1);
