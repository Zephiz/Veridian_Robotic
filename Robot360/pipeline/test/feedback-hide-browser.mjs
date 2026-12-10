// Browser check of Hide in the Feedback box (Hafiz 10 Dec: hide an unfinished write-up, use the page, carry on): the
// box goes, the button says "draft", the page's clicks and keys work, Feedback brings back the same note, kind, name
// and picture; leaving the page with a written draft asks first; Esc still throws it away; on the site page, the
// wizard and a phone. One note IS sent: point the viewer at a scratch data folder, never Robot360_Data.
//   ROBOT360_DATA=<scratch> node viewer-template/serve.mjs --session <any session>          (8360)
//   ROBOT360_DATA=<data> node robot360.mjs view --site <site>      (8370, optional)
//   ROBOT360_DATA=<scratch> node wizard/server.mjs --no-open                                  (8377, optional)
//   node test/feedback-hide-browser.mjs [--viewer URL] [--site URL] [--wizard URL] [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const VIEWER = opt('--viewer') || 'http://127.0.0.1:8360/', SITE = opt('--site'), WIZ = opt('--wizard');
const SHOTS = resolve(opt('--shots') || 'feedback-hide-shots'); mkdirSync(SHOTS, { recursive: true });
const res = []; const check = (w, ok, d = '') => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${w}  ${d}`); };
const b = await playwright.chromium.launch();
// ---- 360 view, desktop
  let ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }); let p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && __viewer.pv.readyState >= 2 && document.getElementById('fbBtn'), null, { timeout: 30000 }); await p.waitForTimeout(800);
  await p.evaluate(() => __viewer.pv.pause());
  await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-card .fb-note');
  await p.fill('.fb-note', 'The door on the left looks'); await p.click('.fb-kind:nth-child(2)');
  await p.fill('.fb-name', 'Test');
  await p.screenshot({ path: `${SHOTS}/1_box_with_hide.png`, clip: { x: 0, y: 0, width: 1600, height: 900 } });
  await p.click('.fb-hide'); await p.waitForTimeout(300);
  const h = await p.evaluate(() => ({ box: !!document.querySelector('.fb-ov'), lab: document.querySelector('#fbBtn .fb-btn-lab').textContent, draft: document.getElementById('fbBtn').classList.contains('fb-draft'), toast: (document.querySelector('.fb-toast') || {}).textContent }));
  check('Hide: the box is gone, the button says draft, a toast says how to carry on', !h.box && h.draft && /draft/.test(h.lab) && /carry on/.test(h.toast || ''), JSON.stringify(h));
  await p.screenshot({ path: `${SHOTS}/2_hidden_draft.png`, clip: { x: 0, y: 0, width: 1600, height: 900 } });
  const f0 = await p.evaluate(() => __viewer.st.frame);
  await p.mouse.click(800, 450); await p.waitForTimeout(400); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  const k = await p.evaluate(() => ({ playing: !__viewer.pv.paused, frame: __viewer.st.frame })); await p.evaluate(() => __viewer.pv.pause());
  check('while hidden the page works: click plays, keys move', k.playing && k.frame !== f0, JSON.stringify({ f0, ...k }));
  await p.click('#fbBtn'); await p.waitForSelector('.fb-card .fb-note'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ note: document.querySelector('.fb-note').value, kind: document.querySelector('.fb-kind.on').textContent, name: document.querySelector('.fb-name').value, pic: !!document.querySelector('.fb-card canvas, .fb-card img'), focus: document.activeElement && document.activeElement.className, lab: document.querySelector('#fbBtn .fb-btn-lab').textContent }));
  check('Feedback again: the same note, kind, name and picture, the cursor in the note', r.note === 'The door on the left looks' && r.kind === 'Idea' && r.name === 'Test' && r.pic && /fb-note/.test(r.focus) && r.lab === 'Feedback', JSON.stringify(r));
  await p.keyboard.type(' wider than in the 8 Dec run.');
  await p.screenshot({ path: `${SHOTS}/3_resumed.png`, clip: { x: 0, y: 0, width: 1600, height: 900 } });
  await p.click('.fb-hide'); await p.waitForTimeout(200);
  let asked = false; p.on('dialog', d => { asked = d.type() === 'beforeunload'; d.dismiss(); });
  await p.close({ runBeforeUnload: true }); await new Promise(z => setTimeout(z, 800));
  check('leaving the page with a written draft asks first', asked);
  p = await ctx.newPage(); await p.goto(VIEWER); await p.waitForFunction(() => document.getElementById('fbBtn'));
  await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-card .fb-note');
  await p.fill('.fb-note', 'Hide, then send: check'); await p.click('.fb-hide'); await p.click('#fbBtn'); await p.waitForSelector('.fb-send');
  const [resp] = await Promise.all([p.waitForResponse(r => r.url().includes('/api/feedback') && r.request().method() === 'POST'), p.click('.fb-send')]);
  const j = await resp.json(); await p.waitForSelector('.fb-thanks');
  check('sent after hiding: saved', j.ok, j.id);
  await p.click('.fb-foot .fb-prim'); await p.waitForTimeout(200);
  check('after sending: no draft left', await p.evaluate(() => !document.getElementById('fbBtn').classList.contains('fb-draft') && document.querySelector('#fbBtn .fb-btn-lab').textContent === 'Feedback'));
  await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar');
  check('a new Feedback after sending starts fresh (marking)', true);
  await p.keyboard.press('Escape'); await ctx.close();
  // ---- site page and wizard: hide and resume
  for (const [name, url] of [['site', SITE], ['wizard', WIZ]].filter(([, u]) => u)) {
    ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.goto(url); await p.waitForSelector('#fbBtn'); await p.waitForTimeout(1500);
    await p.click('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.click('.fb-bar .fb-whole'); await p.waitForSelector('.fb-card .fb-note');
    await p.fill('.fb-note', `${name} draft`); await p.click('.fb-hide'); await p.waitForTimeout(300);
    if (name === 'wizard') await p.screenshot({ path: `${SHOTS}/4_wizard_draft_button.png`, clip: { x: 0, y: 0, width: 700, height: 70 } });
    else await p.screenshot({ path: `${SHOTS}/4_site_draft_button.png`, clip: { x: 0, y: 0, width: 700, height: 70 } });
    await p.click('#fbBtn'); await p.waitForSelector('.fb-card .fb-note');
    check(`${name}: hide and carry on`, await p.evaluate(n => document.querySelector('.fb-note').value === n + ' draft', name));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`${name}: Esc throws the draft away`, await p.evaluate(() => !document.querySelector('.fb-ov') && !document.getElementById('fbBtn').classList.contains('fb-draft')));
    await ctx.close();
  }
  // ---- phone: Hide is in reach, the button's dot shows the draft
  ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); p = await ctx.newPage();
  await p.goto(VIEWER); await p.waitForFunction(() => window.__viewer && document.getElementById('fbBtn'), null, { timeout: 30000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.getElementById('fbBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  await p.tap('#fbBtn'); await p.waitForSelector('.fb-choose .fb-bar'); await p.tap('.fb-bar .fb-whole'); await p.waitForSelector('.fb-card .fb-note');
  await p.fill('.fb-note', 'phone draft');
  const hb = await p.evaluate(() => { const r = document.querySelector('.fb-hide').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth && r.top >= 0; });
  await p.screenshot({ path: `${SHOTS}/5_phone_box.png` });
  await p.tap('.fb-hide'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${SHOTS}/6_phone_hidden.png` });
  await p.evaluate(() => document.getElementById('fbBtn').scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  await p.tap('#fbBtn'); await p.waitForSelector('.fb-card .fb-note');
  check('phone: Hide on screen, and the note comes back', hb && await p.evaluate(() => document.querySelector('.fb-note').value === 'phone draft'));
  await ctx.close();
  console.log('errors:', errs.join(' | ') || 'none'); console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
