// Feedback store without a browser (feedback-store.mjs and "robot360 feedback"): save, list, answer, reopen, the HTTP
// side on a throw-away server, and what it refuses. Writes only into a temporary folder. About 1 s.
//   node Robot360/pipeline/test/feedback-store.mjs        (npm run test:feedback)
import { mkdtempSync, readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { saveFeedback, listFeedback, answerFeedback, getFeedback, feedbackApi, STATUSES } from '../viewer-template/feedback-store.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const D = mkdtempSync(join(tmpdir(), 'r360_feedback_'));
process.env.ROBOT360_FEEDBACK_KEPT = join(D, '..', 'r360_kept_' + process.pid);
const results = []; const check = (what, ok, detail = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what.padEnd(44)} ${detail}`); };
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
// a 1 x 1 JPEG
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
try {
  const a = saveFeedback(D, { note: 'Plan covers the view', kind: 'problem', name: ' Hafiz ', image: JPG, context: { page: '360 viewer', where: 'run · 0:12', deep: { a: { b: { c: { d: { e: 1 } } } } }, f: Infinity } }, { app: 'test' });
  check('save: <id>.json and <id>.jpg', existsSync(join(D, a.id + '.json')) && existsSync(join(D, a.id + '.jpg')), a.id);
  check('save: name trimmed, context cleaned', a.name === 'Hafiz' && a.context.f === null && a.context.deep.a.b.c.d === null, JSON.stringify(a.context.deep));
  const b = saveFeedback(D, { note: 'Wish: export to PDF', kind: 'idea' });
  check('save: note only, no picture', b.image === null && b.kind === 'idea');
  check('refuses an empty item', throws(() => saveFeedback(D, { note: '  ' }), /write a note/));
  check('refuses a picture that is not a JPEG', throws(() => saveFeedback(D, { note: 'x', image: 'data:image/jpeg;base64,iVBORw0KGgo=' }), /not a JPEG/));
  check('list: open, newest first', listFeedback(D, { status: 'open' }).length === 2);
  answerFeedback(D, a.id, { status: 'hard-to-find', reply: 'It is under Display > Floor plan; moved to the rail too.', by: 'PR 99' });
  check('answer: reply file, item untouched', existsSync(join(D, a.id + '.reply.json')) && JSON.parse(readFileSync(join(D, a.id + '.json'), 'utf8')).status === undefined);
  check('list: open / answered', listFeedback(D, { status: 'open' }).length === 1 && listFeedback(D, { status: 'answered' })[0].id === a.id);
  check('refuses an answer without a reply', throws(() => answerFeedback(D, b.id, { status: 'fixed', reply: '' }), /write a reply/));
  check('refuses an unknown status', throws(() => answerFeedback(D, b.id, { status: 'done', reply: 'x' }), /status must be/));
  check('refuses an unknown id', throws(() => answerFeedback(D, 'fb-20260101-000000-zzzz', { status: 'fixed', reply: 'x' }), /no feedback item/));
  answerFeedback(D, a.id, { status: 'open', reply: 'still covers it on a phone' });
  check('reopen: open again, old answer kept', getFeedback(D, a.id).status === 'open' && readdirSync(D).some(n => n.includes('.old.json')));
  check('every triage answer has a meaning', ['fixed', 'improved', 'explained', 'duplicate', 'hard-to-find', 'minimal', 'too-big'].every(k => STATUSES[k]));
  // the CLI
  const cli = (...x) => execFileSync(process.execPath, [join(HERE, '..', 'feedback.mjs'), ...x, '--dir', D], { encoding: 'utf8' });
  const out = cli('answer', b.id, 'too-big', 'Planned in docs/BACKLOG.md (PDF export).', '--by', 'test');
  check('cli: answer', /is now too-big/.test(out), out.trim());
  const list = cli('list');
  check('cli: list shows open items only', list.includes(a.id) && !list.includes(b.id), list.split('\n')[0]);
  const show = cli('show', a.id);
  check('cli: show gives the picture path', show.includes(join(D, a.id + '.jpg')));
  // HTTP
  const srv = http.createServer(async (req, res) => { const url = new URL(req.url, 'http://x'); if (!(await feedbackApi(req, res, url, { dir: D, server: { app: 'http test' } }))) { res.writeHead(404); res.end(); } });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
  const r1 = await fetch(base + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: 'over http', image: JPG, context: { page: 'x' } }) });
  const j1 = await r1.json(); const it = getFeedback(D, j1.id);
  check('http: POST saves with server facts', r1.ok && it && it.server.app === 'http test' && it.server.client === '127.0.0.1' && it.server.host, j1.id);
  const j2 = await (await fetch(base + '/api/feedback')).json();
  check('http: GET lists with answers', j2.items.length === 3 && j2.items.some(x => x.answer && /BACKLOG/.test(x.answer.reply)));
  const r3 = await fetch(`${base}/api/feedback/${j1.id}.jpg`);
  check('http: picture', r3.ok && r3.headers.get('content-type') === 'image/jpeg');
  const r4 = await fetch(base + '/api/feedback', { method: 'POST', body: '{"note":""}' });
  check('http: empty item refused with 400', r4.status === 400);
  const r5 = await fetch(base + '/api/feedback/../../etc/passwd.jpg');
  check('http: no path tricks', r5.status === 404);
  // pictures added to the note (Attach image / the screen with the note box)
  const r7 = await fetch(base + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: 'with two more', image: JPG, attachments: [JPG, JPG], context: { added: [{ from: 'file', name: 'a.png' }, { from: 'screen' }] } }) });
  const j7 = await r7.json(), it7 = r7.ok && getFeedback(D, j7.id);
  check('added pictures: saved as <id>.a1.jpg, .a2.jpg', it7 && it7.attachments.length === 2 && existsSync(join(D, j7.id + '.a2.jpg')), it7 ? it7.attachments.join(', ') : '');
  const r8 = await fetch(`${base}/api/feedback/${j7.id}.a1.jpg`), j8 = await (await fetch(base + '/api/feedback')).json();
  check('added pictures: served, counted in the list', r8.ok && r8.headers.get('content-type') === 'image/jpeg' && j8.items.find(x => x.id === j7.id).attachments === 2);
  check('added pictures: at most 8, JPEG only', throws(() => saveFeedback(D, { note: 'x', attachments: Array(9).fill(JPG) }), /at most 8/) && throws(() => saveFeedback(D, { note: 'x', attachments: ['data:image/jpeg;base64,iVBORw0KGgo='] }), /not a JPEG/));
  const show7 = execFileSync(process.execPath, [join(HERE, '..', 'feedback.mjs'), 'show', j7.id, '--dir', D], { encoding: 'utf8' });
  check('cli: show lists the added pictures', show7.includes(join(D, j7.id + '.a2.jpg')) && /the screen with the note box/.test(show7));
  // edit and delete from Sent earlier (Hafiz 9 Dec)
  const put = (id, body, h = {}) => fetch(`${base}/api/feedback/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
  const e1 = await put(j7.id, { note: 'with two more, edited', kind: 'idea', remove: [j7.id + '.a1.jpg'], add: [JPG], addInfo: [{ from: 'snip', page: 'capture wizard' }] }), je1 = await e1.json();
  const it8 = getFeedback(D, j7.id), hist = readdirSync(join(D, 'history'));
  check('edit: note, kind, one picture off, one on', e1.ok && it8.note === 'with two more, edited' && it8.kind === 'idea' && it8.attachments.join() === `${j7.id}.a2.jpg,${j7.id}.a3.jpg` && !existsSync(join(D, j7.id + '.a1.jpg')), it8.attachments.join(', '));
  check('edit: the version before and the picture off kept in history/', hist.some(n => n.endsWith('.json') && n.startsWith(j7.id)) && hist.some(n => n.endsWith(j7.id + '.a1.jpg')), hist.join(', '));
  check('edit: where the new picture came from, in the list', je1.item.pics.length === 3 && je1.item.picInfo[j7.id + '.a3.jpg'].page === 'capture wizard' && !!je1.item.edited);
  answerFeedback(D, j7.id, { status: 'fixed', reply: 'done' });
  check('edit: answered stays answered', getFeedback(D, j7.id).status === 'fixed');
  await new Promise(r => setTimeout(r, 5)); await put(j7.id, { note: 'one more thing' });
  const it9 = getFeedback(D, j7.id);
  check('edit after the answer: open again, answer kept as earlier', it9.status === 'open' && it9.answer.earlier && it9.answer.reply === 'done');
  check('edit: refuses through an outside link, refuses emptying it', (await put(j7.id, { note: 'x' }, { 'x-robot360-outside': '1' })).status === 403 && (await put(j7.id, { note: '', remove: [j7.id + '.jpg', j7.id + '.a2.jpg', j7.id + '.a3.jpg'] })).status === 400);
  check('edit: unknown item 404', (await put('fb-20200101-000000-abcd', { note: 'x' })).status === 404);
  const del = await fetch(`${base}/api/feedback/${j7.id}`, { method: 'DELETE' });
  check('delete: moved to deleted/, gone from the list', del.ok && !existsSync(join(D, j7.id + '.json')) && existsSync(join(D, 'deleted', j7.id + '.json')) && existsSync(join(D, 'deleted', j7.id + '.reply.json')) && !getFeedback(D, j7.id),
    readdirSync(join(D, 'deleted')).length + ' files moved');
  // snips kept with + (one list per device, on this PC, not in the feedback folder)
  const kp = (m, path = '', body) => fetch(`${base}/api/feedback/kept${path}`, { method: m, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  await kp('DELETE');
  const k1 = await (await kp('POST', '', { image: JPG, info: { page: 'capture wizard', where: 'Step 5' } })).json();
  const k2 = await (await kp('POST', '', { image: JPG, info: { page: 'site viewer: site' } })).json();
  const kl = await (await kp('GET')).json();
  check('kept: two snips, where each came from', k1.ok && k2.ok && kl.kept.length === 2 && kl.kept[0].page === 'capture wizard' && kl.kept[1].from === 'snip', kl.kept.map(k => k.id + ' ' + k.page).join(', '));
  check('kept: served, not in the feedback folder', (await kp('GET', '/k1.jpg')).headers.get('content-type') === 'image/jpeg' && !readdirSync(D).some(n => /^k\d/.test(n)));
  check('kept: refuses a non-JPEG', (await kp('POST', '', { image: 'data:image/jpeg;base64,iVBORw0KGgo=' })).status === 400);
  const kd = await (await kp('DELETE', '/k1')).json(), ka = await (await kp('DELETE')).json();
  check('kept: drop one, drop all', kd.kept.length === 1 && kd.kept[0].id === 'k2' && ka.kept.length === 0);
  srv.close();
  const none = http.createServer(async (req, res) => { await feedbackApi(req, res, new URL(req.url, 'http://x'), { dir: () => null }); });
  await new Promise(r => none.listen(0, '127.0.0.1', r));
  const r6 = await fetch(`http://127.0.0.1:${none.address().port}/api/feedback`, { method: 'POST', body: '{"note":"x"}' });
  check('http: no data folder -> 503, nothing written', r6.status === 503); none.close();
} catch (e) { check('ran to the end', false, e.stack.split('\n').slice(0, 2).join(' ')); }
rmSync(D, { recursive: true, force: true }); rmSync(process.env.ROBOT360_FEEDBACK_KEPT, { recursive: true, force: true });
const ok = results.every(Boolean);
console.log(ok ? `all ${results.length} checks passed` : `${results.filter(x => !x).length} of ${results.length} checks FAILED`);
process.exit(ok ? 0 : 1);
