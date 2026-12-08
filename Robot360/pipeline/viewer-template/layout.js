// layout.js - the viewer's screen layout (loaded last): the 360 view gets nearly the whole screen.
//  - left icon rail: view (follow / lock, look ahead, point cloud), notes (new note, list), share, display, full
//    screen, help; a tooltip on hover, a short label under each icon for tablets
//  - right edge strip: zoom in / out and measure
//  - bottom left pill: the run and the moment; ‹ › step to the previous / next run on this floor (site viewer)
//  - bottom: one slim row (play, time, timeline with its seek preview, speed, sound, hide controls)
//  - Tab (or the ▾ at the end of the bar) hides all of it except a thin timeline
// Buttons whose text other scripts change (notes count, "Finish", point cloud / 360 view) stay where they were,
// hidden, and the rail buttons stand in for them: a click is passed on, and their "on" state and text are mirrored.
(() => {
'use strict';
const V = window.__viewer; if (!V || !V.hooks) return;
const { T, st, FPS, fmt } = V;
const $ = id => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  follow: '<path d="M12 3l6 17-6-4-6 4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ahead: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  cloud: '<circle cx="6" cy="8" r="1.2"/><circle cx="12" cy="5" r="1.2"/><circle cx="18" cy="9" r="1.2"/><circle cx="8" cy="14" r="1.2"/><circle cx="15" cy="13" r="1.2"/><circle cx="11" cy="19" r="1.2"/><circle cx="18" cy="18" r="1.2"/>',
  pano: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  note: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><path d="M12 7v6M9 10h6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  runs: '<rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/>',
};
const dress = (b, icon, label, tip) => { b.innerHTML = `${svg(ICON[icon])}<span class="ly-lab">${label}</span>`; if (tip) b.title = tip; b.classList.add('ly-btn'); return b; };

// ---------------- left rail ----------------
const rail = mk('div', 'panel ly-rail'); rail.id = 'lyRail'; document.body.append(rail);
const group = () => { const g = mk('div', 'ly-grp'); rail.append(g); return g; };
function proxy(orig, icon, label, tip, getLabel) {   // a rail button that stands in for a bar button others update
  const b = dress(mk('button'), icon, label, tip); b.type = 'button';
  b.onclick = ev => { ev.stopPropagation(); orig.click(); b.blur(); };
  const sync = () => { b.classList.toggle('on', orig.classList.contains('on')); if (getLabel) { const l = getLabel(orig); if (l.icon) b.querySelector('svg').outerHTML = svg(ICON[l.icon]); b.querySelector('.ly-lab').textContent = l.label; if (l.tip) b.title = l.tip; } };
  new MutationObserver(sync).observe(orig, { attributes: true, childList: true, characterData: true, subtree: true }); sync();
  return b;
}
const gView = group();
const segF = document.querySelector('.seg button[data-mode="follow"]'), segW = document.querySelector('.seg button[data-mode="world"]');
const modeBtn = dress(mk('button'), 'follow', 'Follow'); modeBtn.type = 'button'; modeBtn.id = 'lyMode';
const paintMode = () => { const w = st.mode === 'world'; modeBtn.querySelector('svg').outerHTML = svg(ICON[w ? 'lock' : 'follow']); modeBtn.querySelector('.ly-lab').textContent = w ? 'Locked' : 'Follow';
  modeBtn.title = w ? 'View locked to the building (B). Click: turn with the robot (F)' : 'View turns with the robot (F). Click: lock it to the building (B)'; };
modeBtn.onclick = () => { (st.mode === 'world' ? segF : segW).click(); modeBtn.blur(); };
new MutationObserver(paintMode).observe(segF, { attributes: true, attributeFilter: ['class'] }); paintMode();
gView.append(modeBtn, dress($('ahead'), 'ahead', 'Ahead', 'Look straight ahead of the robot (R)'));
if ($('cloudBtn')) gView.append(proxy($('cloudBtn'), 'cloud', 'Cloud', 'Switch to the point cloud (P)', o => /360/.test(o.textContent) ? { icon: 'pano', label: '360', tip: 'Back to the 360 view (P)' } : { icon: 'cloud', label: 'Cloud', tip: 'Switch to the point cloud (P)' }));
const gNotes = group();
gNotes.append(proxy($('addNote'), 'note', 'Note', 'Add a note: click around the thing on the view (N)', o => /Finish/.test(o.textContent) ? { label: 'Finish' } : { label: 'Note' }));
const listP = proxy($('notesBtn'), 'list', 'Notes', 'Show / hide the notes list (L)', o => { const m = /\((\d+)\)/.exec(o.textContent); return { label: m ? `Notes ${m[1]}` : 'Notes' }; });
gNotes.append(listP);
const gOut = group();
for (const [id, icon, label] of [['shareBtn', 'share', 'Share'], ['dispBtn', 'sun', 'Display']]) { const b = $(id); if (b) { dress(b, icon, label); gOut.append(b.parentElement); } }
if ($('fsBtn')) gOut.append(dress($('fsBtn'), 'full', 'Full'));
gOut.append(dress($('helpBtn'), 'help', 'Help', 'Help (H)'));
// "All runs" (Hafiz 8 Dec): this run's site in the site viewer, when the run belongs to one and it can be opened here.
// Not inside the site viewer itself (/run/<id>/), whose run bar already has "‹ Site".
if (!/^\/run\//.test(location.pathname)) fetch('api/site-link').then(r => r.ok ? r.json() : {}).then(S => {
  if (!S || !S.site) return;
  const a = dress(mk('a'), 'runs', 'All runs', `Every run of ${S.site}${S.floor ? ' · ' + S.floor : ''}: compare at the stops, issues across runs, run reports (site viewer)`);
  a.id = 'lyRuns'; a.href = 'site'; a.addEventListener('click', () => { a.classList.add('on'); a.querySelector('.ly-lab').textContent = 'Opening…'; });
  const g = mk('div', 'ly-grp'); g.append(a); rail.prepend(g);
}).catch(() => { });

// ---------------- right edge: zoom and measure ----------------
const strip = mk('div', 'panel ly-strip'); strip.id = 'lyStrip'; document.body.append(strip);
const zIn = dress(mk('button'), 'plus', '', 'Zoom in (+, wheel, pinch)'), zOut = dress(mk('button'), 'minus', '', 'Zoom out (−)');
zIn.type = zOut.type = 'button'; zIn.onclick = () => V.zoom(1 / 1.2); zOut.onclick = () => V.zoom(1.2);
strip.append(zIn, zOut);
if ($('measureBtn')) strip.append(dress($('measureBtn'), 'ruler', '', 'Measure between two points (D)'));

// ---------------- bottom: slim bar, run / moment pill ----------------
$('barFold').before($('speedWrap'), $('mute'));
$('barBtns').classList.add('ly-hidden');
const pill = mk('div', 'panel ly-pill'); pill.id = 'lyPill'; document.body.append(pill);
const prev = mk('button', 'ly-arrow', '‹'), next = mk('button', 'ly-arrow', '›'), pt = mk('div', 'ly-pt'), pt1 = mk('div', 'ly-pt1'), pt2 = mk('div', 'ly-pt2');
prev.type = next.type = 'button'; pt.append(pt1, pt2); pill.append(prev, pt, next);
const runPanel = () => window.__runPanel && window.__runPanel.site && window.__runPanel.run ? window.__runPanel : null;
function floorRuns() { const P = runPanel(); return P ? P.site.runs.filter(r => r.floor === P.run.floor) : []; }
function step(d) { const P = runPanel(), list = floorRuns(), i = P ? list.findIndex(r => r.id === P.run.id) : -1, r = list[i + d]; if (r) P.goRun(r); }
prev.onclick = () => step(-1); next.onclick = () => step(1);
const clock = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
let lastPill = '';
function paintPill() {
  const P = runPanel(), list = floorRuns(), i = P ? list.findIndex(r => r.id === P.run.id) : -1, t = st.frame / FPS;
  let when = '';
  if (P && P.run.start) { const d = new Date(new Date(P.run.start).getTime() + t * 1000); when = isNaN(d) ? '' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  const l1 = P ? `${P.run.label}${P.site.floors ? ' · ' + (P.site.floors.find(f => f.id === P.run.floor) || {}).name : ''}` : T.title;
  const l2 = `${when ? when + ' · ' : ''}${fmt(t)} into the run${list.length > 1 ? ` · run ${i + 1} of ${list.length} here` : ''}`;
  const key = l1 + l2 + i; if (key === lastPill) return; lastPill = key;
  pt1.textContent = l1; pt2.textContent = l2;
  prev.disabled = !(i > 0); next.disabled = !(i >= 0 && i < list.length - 1);
  prev.title = i > 0 ? `Previous run here: ${list[i - 1].label} (PageUp)` : 'No earlier run on this floor';
  next.title = i >= 0 && i < list.length - 1 ? `Next run here: ${list[i + 1].label} (PageDown)` : 'No later run on this floor';
  pill.classList.toggle('one', list.length < 2);
}
const prevMap = V.hooks.afterMap; V.hooks.afterMap = ctx => { if (prevMap) prevMap(ctx); paintPill(); };
setInterval(paintPill, 1000); paintPill();

// ---------------- the plan and the info panel ----------------
// One info box (Hafiz 8 Dec: the run name was shown twice): the pill bottom left says the run and the moment; its
// details (video time and frame, route time and keyframe, robot position and heading, view, room) open inside the
// same pill, under the name. They are for us, not JKR: closed until a click on the pill or the ☀ menu opens them
// (remembered).
const hud = $('hud'), hudOn = localStorage.getItem('robot360.hud') === '1';
hud.classList.remove('compact', 'panel'); hud.classList.add('ly-hud'); pt.append(hud);
hud.classList.toggle('hidden', !hudOn);
const paintDetails = () => { const on = !hud.classList.contains('hidden'); pill.classList.toggle('open', on); pt.title = on ? 'Hide the details' : 'Show the details: video frame, route time, robot position, view'; };
pt.onclick = ev => { if (ev.target.closest('button, a')) return; hud.classList.toggle('hidden'); if (V.hooks.resize) V.hooks.resize(); };
new MutationObserver(paintDetails).observe(hud, { attributes: true, attributeFilter: ['class'] }); paintDetails();
new ResizeObserver(() => document.documentElement.style.setProperty('--pillH', pill.offsetHeight + 'px')).observe(pill);
new MutationObserver(() => { try { localStorage.setItem('robot360.hud', $('hud').classList.contains('hidden') ? '0' : '1'); } catch { } }).observe($('hud'), { attributes: true, attributeFilter: ['class'] });
$('mapHint').textContent = '';
document.body.classList.add('ly');
V.sizeMap(); V.drawMap(); if (V.hooks.resize) V.hooks.resize();
dispatchEvent(new Event('resize'));
window.__layout = { rail, strip, pill, paintPill, step };
})();
