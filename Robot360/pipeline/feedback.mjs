// robot360 feedback - read and answer what people sent with the Feedback button (viewer, site viewer, wizard).
// Items are in <data folder>/feedback (viewer-template/feedback-store.mjs says how they are kept).
//   robot360 feedback [list] [--all | --answered | --status <s>] [--json]   open items by default, newest first
//   robot360 feedback show <id> [--json]       the note, where it was sent from, the picture's path (open it to look)
//   robot360 feedback answer <id> <status> "<reply>" [--by "PR 52"]
//   robot360 feedback reopen <id> ["why"]
//   robot360 feedback statuses                 what each answer means
// --dir <folder> (or ROBOT360_FEEDBACK) reads another feedback folder.
import { join } from 'node:path';
import { DATA_ROOT, DATA_SOURCE } from './lib/paths.mjs';
import { STATUSES, KINDS, feedbackDir, listFeedback, getFeedback, answerFeedback } from './viewer-template/feedback-store.mjs';

const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const valueFlags = ['--dir', '--status', '--by'];
const pos = argv.filter((a, i) => !a.startsWith('--') && !valueFlags.includes(argv[i - 1]));
const DIR = opt('--dir') || (process.env.ROBOT360_FEEDBACK || DATA_SOURCE === 'env' || DATA_SOURCE === 'setting' || DATA_SOURCE === 'drive' ? feedbackDir(DATA_ROOT) : null);
const [cmd = 'list', ...rest] = pos;
const fail = (msg, code = 1) => { console.error(msg); process.exit(code); };
if (!DIR) fail('No data folder found on this computer (Google Drive Robot360_Data). Give the folder with --dir <Robot360_Data/feedback>.', 2);

const local = iso => { const d = new Date(iso); return isNaN(d) ? String(iso || '') : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim();
const whereOf = it => oneLine((it.context && (it.context.where || it.context.page)) || '');

if (cmd === 'statuses') {
  for (const [k, v] of Object.entries(STATUSES)) console.log(`  ${k.padEnd(13)} ${v}`);
} else if (cmd === 'list') {
  const status = opt('--status') || (flag('--all') ? 'all' : flag('--answered') ? 'answered' : 'open');
  if (status !== 'all' && status !== 'answered' && !STATUSES[status]) fail(`--status: all, answered or one of ${Object.keys(STATUSES).join(', ')}`);
  const items = listFeedback(DIR, { status });
  if (flag('--json')) console.log(JSON.stringify(items, null, 1));
  else {
    const all = listFeedback(DIR), open = all.filter(i => i.status === 'open').length;
    console.log(`Feedback in ${DIR}: ${all.length} item(s), ${open} open. Showing: ${status}.`);
    for (const it of items) {
      console.log(`\n${it.id}  [${it.status}]  ${KINDS[it.kind] || it.kind}  ${local(it.created)}${it.name ? '  by ' + it.name : ''}`);
      console.log(`  where: ${whereOf(it)}`);
      if (it.editedAfterAnswer) console.log(`  edited after its answer (${local(it.edited)}): look again; the earlier answer was "${oneLine(it.answer.reply).slice(0, 120)}"`);
      console.log(`  note:  ${oneLine(it.note).slice(0, 300)}`);
      if (it.image) console.log(`  picture: ${join(DIR, it.image)}`);
      for (const a of it.attachments || []) console.log(`  added:   ${join(DIR, a)}`);
      if (it.answer && it.status !== 'open') console.log(`  answer: ${oneLine(it.answer.reply).slice(0, 300)}${it.answer.by ? '  (' + it.answer.by + ')' : ''}`);
    }
    if (!items.length) console.log(status === 'open' ? 'Nothing open.' : 'None.');
  }
} else if (cmd === 'show') {
  const it = getFeedback(DIR, rest[0]); if (!it) fail(`No feedback item "${rest[0] || ''}" in ${DIR}.`);
  if (flag('--json')) { console.log(JSON.stringify({ ...it, picture: it.image ? join(DIR, it.image) : null, added: (it.attachments || []).map(a => join(DIR, a)) }, null, 1)); process.exit(0); }
  const c = it.context || {}, s = it.server || {};
  console.log(`${it.id}  [${it.status}]  ${KINDS[it.kind] || it.kind}`);
  console.log(`sent:     ${local(it.created)}${it.name ? ' by ' + it.name : ' (no name given)'}`);
  console.log(`note:\n  ${String(it.note || '').split('\n').join('\n  ')}`);
  console.log(`where:    ${whereOf(it)}`);
  console.log(`page:     ${c.page || ''}  ${c.url || ''}`);
  if (c.link) console.log(`view link: ${c.link}`);
  if (c.videoTime) console.log(`moment:   video ${c.videoTime} (frame ${c.frame}), mode ${c.mode}${c.robot ? `, robot at x ${c.robot.x_m} m, y ${c.robot.y_m} m` : ''}`);
  if (c.view) console.log(`view:     ${c.view.directionOnPlan_deg} deg on the plan, ${c.view.fromRobotForward_deg} deg from robot forward, pitch ${c.view.pitch_deg}, fov ${c.view.fov_deg}, turns ${c.view.turns}`);
  console.log(`device:   ${c.browser || ''}, ${c.layout || ''}, window ${c.window ? c.window.w + 'x' + c.window.h : '?'} @${c.pixelRatio || 1}x, screen ${c.screen ? c.screen.w + 'x' + c.screen.h : '?'}${c.touch ? ', touch' : ''}`);
  if (c.device || (c.open && c.open.length)) console.log(`state:    ${c.device || ''}${c.open && c.open.length ? ', open: ' + c.open.join(', ') : ', nothing open'}`);
  for (const e of c.errors || []) console.log(`error:    ${local(e.at)} ${e.kind}: ${e.msg}`);
  console.log(`region:   ${c.region ? (c.region.whole ? 'whole screen' : `${c.region.w}x${c.region.h} at ${c.region.x},${c.region.y}`) : '-'}`);
  console.log(`server:   ${s.app || ''} on ${s.host || '?'}${s.code ? `, code ${s.code.commit} (${s.code.date}) ${s.code.subject}` : ''}${s.client ? ', from ' + s.client : ''}`);
  console.log(`picture:  ${it.image ? join(DIR, it.image) : 'none'}${it.imageCaption ? `\n          caption: "${it.imageCaption}"` : ''}`);
  const about = f => !f ? '' : f.from === 'screen' ? 'the screen with the note box' : f.from === 'snip' ? `snip kept on ${f.page || 'another page'}${f.where && f.where !== f.page ? ' · ' + f.where : ''}${f.link ? ' ' + f.link : ''}` : 'attached: ' + (f.name || '');
  (it.attachments || []).forEach((a, i) => { const f = (it.pictures && it.pictures[a]) || (!it.edited && c.added && c.added[i]); console.log(`added ${i + 1}:  ${join(DIR, a)}${f && about(f) ? `  (${about(f)})` : ''}`); const cap = f && f.caption; if (cap) console.log(`          caption: "${cap}"`);
    const x = f && f.context; if (x) {   // the page as it was when this snip was kept
      console.log(`          state:   ${[x.where, x.device, x.window && x.window.w + 'x' + x.window.h, x.view && `view ${x.view.directionOnPlan_deg} deg, pitch ${x.view.pitch_deg}, fov ${x.view.fov_deg}`, x.open && x.open.length ? 'open: ' + x.open.join(', ') : '', x.code && 'code ' + x.code.commit].filter(Boolean).join(' · ')}`);
      if (x.link) console.log(`          link:    ${x.link}`);
      for (const e of x.errors || []) console.log(`          error:   ${local(e.at)} ${e.kind}: ${e.msg}`);
    } });
  if (it.edited) console.log(`edited:   ${local(it.edited)} by the sender (${it.edits || 1}x; earlier versions in ${join(DIR, 'history')})${it.editedAfterAnswer ? ', after the answer: open again' : ''}`);
  console.log(`item file: ${join(DIR, it.id + '.json')}`);
  if (it.answer) console.log(`answer:   [${it.status}] ${it.answer.reply}${it.answer.by ? ' (' + it.answer.by + ')' : ''}, ${local(it.answer.at)}`);
} else if (cmd === 'answer' || cmd === 'resolve') {
  const [id, status, ...words] = rest, reply = words.join(' ');
  if (!id || !status) fail(`usage: robot360 feedback answer <id> <${Object.keys(STATUSES).filter(k => k !== 'open').join('|')}> "<reply>" [--by "PR 52"]`);
  try { const it = answerFeedback(DIR, id, { status, reply, by: opt('--by') || '' }); console.log(`${it.id} is now ${it.status}: ${it.answer.reply}`); }
  catch (e) { fail(e.message); }
} else if (cmd === 'reopen') {
  const [id, ...words] = rest;
  try { const it = answerFeedback(DIR, id, { status: 'open', reply: words.join(' '), by: opt('--by') || '' }); console.log(`${it.id} is open again.`); }
  catch (e) { fail(e.message); }
} else fail('robot360 feedback [list|show <id>|answer <id> <status> "<reply>"|reopen <id>|statuses]   (robot360 feedback statuses: what each answer means)');
