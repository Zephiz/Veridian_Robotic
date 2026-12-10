// Browser check of the Feedback tool's marking bar, + (keep snips from several pages for one note), and editing or
// deleting a sent item from Sent earlier (Hafiz 9 Dec). Also the two rail / bar fixes from Feedback the same day:
// fb-20261209-182354-feb9 (the Robot360 bar over the 360 picture; buttons again since UI_SYSTEM.md, a menu on phones) and
// fb-20261209-182552-b1af (the 360 and the Cloud rails have the same number of buttons).
// It SENDS, edits and deletes feedback, so point both servers at a scratch data folder (never Robot360_Data). Two
// viewers on two ports stand for two pages of this PC (the wizard, the site viewer and the 360 view each have their
// own port): a snip kept on one is there on the other.
//   ROBOT360_DATA=<scratch> ROBOT360_FEEDBACK_KEPT=<scratch>/kept node Robot360/pipeline/viewer-template/serve.mjs --session <run>
//   ... the same with --port 8361        (node test/viewer-run003.mjs makes <run> from the fixtures)
//   node Robot360/pipeline/test/feedback-snips-browser.mjs http://127.0.0.1:8360/ http://127.0.0.1:8361/ --dir <scratch>/feedback [--shots <folder>]
// Exit 0 = all PASS.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const [A, B] = argv.filter(a => a.startsWith('http'));
const DIR = opt('--dir') ? resolve(opt('--dir')) : null;
if (!A || !B || !DIR) { console.error('usage: feedback-snips-browser.mjs <viewer url> <second viewer url> --dir <scratch feedback folder> [--shots <folder>]'); process.exit(2); }
const SHOTS = resolve(opt('--shots') || 'feedback-snips-shots'); mkdirSync(SHOTS, { recursive: true });
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(52)} ${detail}`); };
const browser = await playwright.chromium.launch(), errors = [];
async function open(url, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra }), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await page.waitForFunction(() => window.__viewer && window.__layout && window.__viewer.pv.readyState >= 2 && window.R360Feedback, null, { timeout: 60000 });
  await page.waitForTimeout(800); return { ctx, page };
}
async function drag(page, x0, y0, x1, y1) { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 6 }); await page.mouse.up(); }
const keptNow = page => page.evaluate(async () => (await (await fetch('/api/feedback/kept')).json()).kept);
try {
  const W = { width: 1536, height: 864 };
  let { ctx, page } = await open(A, W);
  await page.evaluate(() => fetch('/api/feedback/kept', { method: 'DELETE' }));
  await page.evaluate(() => window.R360Feedback.loadKept());

  // ---- 1. the marking bar: icons like the Robot360 bar, no sentence of text on it
  await page.click('#fbBtn'); await page.waitForSelector('.fb-choose .fb-bar');
  const bar = await page.evaluate(() => {
    const b = document.querySelector('.fb-bar'), r = b.getBoundingClientRect(), btns = [...b.querySelectorAll('button.fb-ib')].filter(e => e.offsetParent);
    return { w: r.width, h: r.height, n: btns.length, icons: btns.every(e => e.querySelector('svg')), tips: btns.every(e => e.title.length > 4), text: b.innerText.trim(),
      cur: (b.querySelector('.fb-ib.cur') || {}).className || '', last: btns[btns.length - 1].classList.contains('fb-earlier'), hint: document.querySelector('.fb-hint').textContent };
  });
  check('bar: icon buttons with tooltips, Snip on', bar.icons && bar.tips && bar.n === 5 && /fb-snip/.test(bar.cur), `${bar.n} buttons, ${Math.round(bar.w)}x${Math.round(bar.h)} px`);
  check('bar: no words on it (the hint under it says what to do)', bar.text === '' && /Drag around/.test(bar.hint), `"${bar.text}" · hint "${bar.hint}"`);
  check('bar: Sent earlier right-most', bar.last);
  await page.screenshot({ path: join(SHOTS, '1_bar_icons.png'), clip: { x: 468, y: 0, width: 600, height: 90 } });

  // ---- 2. + keeps each box, the bar stays; the count shows on + and on the Feedback button
  await page.click('.fb-bar .fb-add');
  await drag(page, 300, 250, 640, 460); await page.waitForFunction(() => document.querySelectorAll('.fb-tray .fb-kept').length === 1);
  await drag(page, 900, 300, 1200, 520); await page.waitForFunction(() => document.querySelectorAll('.fb-tray .fb-kept').length === 2);
  const s2 = await page.evaluate(() => ({ choose: !!document.querySelector('.fb-choose'), badge: document.querySelector('.fb-add .fb-badge').textContent, note: !document.querySelector('.fb-notego').hidden, hint: document.querySelector('.fb-hint').textContent }));
  check('+: two boxes kept, still marking, Note shown', s2.choose && s2.badge === '2' && s2.note, `badge ${s2.badge} · "${s2.hint}"`);
  await page.screenshot({ path: join(SHOTS, '2_add_two_kept.png') });
  await page.screenshot({ path: join(SHOTS, '2b_bar_with_kept.png'), clip: { x: 418, y: 0, width: 700, height: 150 } });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const btnBadge = await page.evaluate(() => (document.querySelector('#fbBtn .fb-btnbadge') || {}).textContent);
  check('closed: the snips stay kept, count on the Feedback button', btnBadge === '2' && (await keptNow(page)).length === 2, `button shows ${btnBadge}`);
  await page.screenshot({ path: join(SHOTS, '3_button_count.png'), clip: { x: 0, y: 0, width: 700, height: 80 } });

  // ---- 3. another page (another server of this PC): the kept snips are there; one more, then the note with all three
  const p2 = await open(B, W);
  await p2.page.evaluate(() => window.__cloud && window.__cloud.show(true)); await p2.page.waitForTimeout(1500);
  const b2 = await p2.page.evaluate(() => (document.querySelector('#fbBtn .fb-btnbadge') || {}).textContent);
  check('other page: the Feedback button shows the 2 kept', b2 === '2', `button shows ${b2}`);
  await p2.page.click('#fbBtn'); await p2.page.waitForSelector('.fb-choose .fb-bar');
  const on = await p2.page.evaluate(() => document.querySelector('.fb-add').classList.contains('cur') && document.querySelectorAll('.fb-tray .fb-kept').length === 2);
  check('other page: + still on, the 2 snips in the tray', on);
  await drag(p2.page, 500, 300, 1000, 600); await p2.page.waitForFunction(() => document.querySelectorAll('.fb-tray .fb-kept').length === 3);
  await p2.page.click('.fb-bar .fb-notego'); await p2.page.waitForSelector('.fb-card .fb-note');
  await p2.page.waitForFunction(() => document.querySelectorAll('.fb-extras .fb-extra-snip').length === 3, null, { timeout: 10000 });
  const f = await p2.page.evaluate(() => ({ main: !!document.querySelector('.fb-card .fb-prev'), from: [...document.querySelectorAll('.fb-extra-snip .fb-extra-from')].map(e => e.textContent) }));
  check('Note: the 3 kept snips go with it, each says its page', !f.main && f.from.length === 3, f.from.join(' | '));
  await p2.page.fill('.fb-card .fb-note', 'Three snips from two pages: the bar, the plan and the cloud.');
  await p2.page.screenshot({ path: join(SHOTS, '4_note_with_kept_snips.png') });
  const before = new Set(readdirSync(DIR).filter(n => /^fb-.*\.json$/.test(n) && !n.includes('reply')));
  await p2.page.click('.fb-send'); await p2.page.waitForSelector('.fb-thanks');
  const id = readdirSync(DIR).find(n => /^fb-\d{8}-\d{6}-[a-z0-9]{4}\.json$/.test(n) && !before.has(n)).replace('.json', '');
  const it = JSON.parse(readFileSync(join(DIR, id + '.json'), 'utf8'));
  check('sent: 3 pictures on the item, where each came from', it.attachments.length === 3 && Object.values(it.pictures).every(p => p.from === 'snip' && p.page) && it.attachments.every(a => existsSync(join(DIR, a))),
    `${id}: ${Object.values(it.pictures).map(p => p.page).join(', ')}`);
  check('sent: the kept list is empty, the count gone', (await keptNow(p2.page)).length === 0 && await p2.page.evaluate(() => !document.querySelector('#fbBtn .fb-btnbadge')));
  await p2.page.click('.fb-card .fb-prim'); await p2.ctx.close();

  // ---- 4. edit it from Sent earlier: the note, one picture off, one attached
  await page.reload(); await page.waitForFunction(() => window.R360Feedback && window.__viewer.pv.readyState >= 2, null, { timeout: 60000 }); await page.waitForTimeout(600);
  await page.click('#fbBtn'); await page.waitForSelector('.fb-choose'); await page.click('.fb-bar .fb-earlier');
  await page.click(`.fb-earliercard .fb-item[data-id="${id}"]`); await page.waitForSelector('.fb-detail .fb-edit');
  await page.screenshot({ path: join(SHOTS, '5_item_edit_delete.png') });
  await page.click('.fb-detail .fb-edit'); await page.waitForSelector('.fb-editing .fb-editnote');
  await page.fill('.fb-editing .fb-editnote', 'Edited: two snips are enough, plus a picture from the phone.');
  await page.click('.fb-editpics .fb-extra:nth-child(2) .fb-extra-x');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('.fb-editing input[type=file]', { name: 'phone.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction(() => document.querySelectorAll('.fb-editpics .fb-new').length === 1);
  await page.screenshot({ path: join(SHOTS, '6_editing.png') });
  await page.click('.fb-editing .fb-save'); await page.waitForSelector('.fb-detail:not(.fb-editing) .fb-gone');
  const e = JSON.parse(readFileSync(join(DIR, id + '.json'), 'utf8'));
  check('edit: note changed, one picture off, one on, history kept', /^Edited:/.test(e.note) && e.attachments.length === 3 && !e.attachments.includes(it.attachments[1]) && e.pictures[e.attachments[2]].name === 'phone.png' && readdirSync(join(DIR, 'history')).some(n => n.startsWith(id)),
    e.attachments.map(a => a.split('.').slice(-2, -1)[0]).join(', '));
  const shown = await page.evaluate(() => ({ note: document.querySelector('.fb-dnote').textContent, pics: document.querySelectorAll('.fb-dpics img').length, edited: /edited/.test(document.querySelector('.fb-detail .fb-itop').textContent) }));
  check('edit: the item shows the new note, pictures and "edited"', /^Edited:/.test(shown.note) && shown.pics === 3 && shown.edited, `${shown.pics} pictures`);
  await page.screenshot({ path: join(SHOTS, '7_saved.png') });

  // ---- 5. delete it: asks first (no browser dialog), then it is gone from the list and moved to deleted/
  await page.click('.fb-detail .fb-del'); await page.waitForSelector('.fb-ask .fb-delyes');
  await page.screenshot({ path: join(SHOTS, '8_delete_asks.png') });
  check('delete: asks first, nothing deleted yet', existsSync(join(DIR, id + '.json')));
  await page.click('.fb-ask .fb-delyes'); await page.waitForSelector('.fb-earliercard .fb-gone');
  check('delete: gone from Sent earlier, moved to deleted/', !(await page.$(`.fb-item[data-id="${id}"]`)) && !existsSync(join(DIR, id + '.json')) && existsSync(join(DIR, 'deleted', id + '.json')));
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await ctx.close();

  // ---- 6. feb9, revisited (docs/design/UI_SYSTEM.md, Hafiz 9 Dec: buttons, as planned): the Robot360 bar over the 360
  // picture is buttons on a wide screen, the run box under it (so it covers no more of the picture than the "360 ▾"
  // menu did beside the run box); it folds into one menu on a phone (section 8)
  ({ ctx, page } = await open(A, { width: 2048, height: 1064 }));
  const nav = await page.evaluate(() => { const n = document.getElementById('r360nav'), r = n.getBoundingClientRect(), p = document.getElementById('lyPill').getBoundingClientRect();
    return { folded: n.classList.contains('folded'), w: r.width, places: [...n.querySelectorAll('.r360-places .r360-i')].map(e => e.textContent), fb: n.nextElementSibling === document.getElementById('fbBtn'), under: p.top >= r.bottom - 1 }; });
  check('feb9: bar as buttons at 2048 px, the Feedback pill after it, the run box under it', !nav.folded && nav.fb && nav.under && nav.places.includes('Site') && nav.places.includes('Compare'), `${Math.round(nav.w)} px wide: ${nav.places.join(' · ')}`);
  await page.screenshot({ path: join(SHOTS, '9_bar_buttons.png'), clip: { x: 0, y: 0, width: 700, height: 300 } });

  // ---- 7. b1af: the same number of rail buttons in 360 and Cloud; the cloud's views and cuts in menus
  const count = () => page.evaluate(() => [...document.querySelectorAll('#lyRail .ly-grp:not(.ly-phoneonly) > .ly-btn, #lyRail .ly-grp > .tl-wrap > .ly-btn, #lyRail .ly-sw > .ly-btn')].filter(e => e.offsetParent).map(e => e.querySelector('.ly-lab').textContent));
  const r360 = await count();
  await page.screenshot({ path: join(SHOTS, '10a_rail_360.png'), clip: { x: 0, y: 150, width: 90, height: 760 } });
  await page.click('#lySwCloud'); await page.waitForTimeout(2500);
  const rCl = await count();
  check('b1af: same number of rail buttons in 360 and Cloud', r360.length === rCl.length, `360: ${r360.join(', ')} | Cloud: ${rCl.join(', ')}`);
  await page.screenshot({ path: join(SHOTS, '10b_rail_cloud.png'), clip: { x: 0, y: 150, width: 90, height: 760 } });
  await page.click('#lyC_view'); await page.waitForTimeout(250);
  const vm = await page.evaluate(() => [...document.querySelectorAll('#lyC_view + .tl-menu .tl-item')].filter(e => e.offsetParent).map(e => e.textContent));
  check('b1af: View menu: robot, free, top', vm.length === 3, vm.join(' · '));
  await page.click('#lyC_top'); await page.waitForTimeout(800);
  check('b1af: Top view picked from the menu', await page.evaluate(() => document.querySelector('#lyC_view .ly-lab').textContent === 'Top'));
  await page.click('#lyC_cut'); await page.waitForTimeout(250);
  await page.screenshot({ path: join(SHOTS, '11_cloud_show_menu.png'), clip: { x: 0, y: 150, width: 420, height: 500 } });
  await page.click('#lyC_cut + .tl-menu .tl-item[data-cut="Everything"]'); await page.waitForTimeout(300);
  check('b1af: Show menu sets what is drawn', await page.evaluate(() => window.__cloud.cutLabel === 'Everything' && document.querySelector('#lyC_cut .ly-lab').textContent === 'Everything'));
  await page.click('#shareBtn'); await page.waitForTimeout(250);
  const las = await page.evaluate(() => { const a = document.getElementById('lyC_las'); return a && a.offsetParent ? a.textContent : null; });
  check('b1af: LAS download in the Share menu (cloud)', !!las, las || 'not shown');
  await page.keyboard.press('Escape'); await ctx.close();

  // ---- 8. phone portrait: the bar fits the screen
  ({ ctx, page } = await open(A, { width: 390, height: 844 }, { isMobile: true, hasTouch: true }));
  await page.tap('#fbBtn'); await page.waitForSelector('.fb-choose .fb-bar');
  const pb = await page.evaluate(() => { const r = document.querySelector('.fb-bartop').getBoundingClientRect(); return { l: r.left, r: r.right }; });
  check('phone: the bar inside the screen', pb.l >= 0 && pb.r <= 390, `${Math.round(pb.l)}-${Math.round(pb.r)}`);
  await page.screenshot({ path: join(SHOTS, '12_phone_bar.png'), clip: { x: 0, y: 0, width: 390, height: 160 } });
  await ctx.close();
} catch (e) { check('ran to the end', false, e.stack.split('\n').slice(0, 3).join(' ')); }
check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
const ok = results.every(Boolean);
console.log(ok ? `all ${results.length} checks passed (shots in ${SHOTS})` : `${results.filter(x => !x).length} of ${results.length} checks FAILED`);
process.exit(ok ? 0 : 1);
