// feedback-store.mjs - the Feedback button's items (Hafiz 9 Dec): someone using the viewer, the site viewer or the
// Capture Wizard drags a box around what they mean, writes a note, and it is saved here with where they were (run,
// video time, mode, view, browser, screen). A later Claude session reads the open items and answers each one.
//
// Folder: <data folder>/feedback/  (Google Drive Robot360_Data/feedback, so every PC and every session sees the same)
//   <id>.json        the item as sent: note, kind, name (typed, optional), context, server facts. Never changed.
//   <id>.jpg         the screenshot (JPEG, at most 1600 px across, about 100-300 KB)
//   <id>.a1.jpg ...  pictures added to the note (attached from the device, or the screen with the note box): at most 4
//   <id>.reply.json  the answer, when there is one: { status, reply, by, at }. A separate file, so answering never
//                    rewrites the item (Drive copies of one file edited on two PCs conflict) and a cloud session can
//                    answer by adding a file through the Drive connector.
// Used by viewer-template/serve.mjs (copied with it into each session's viewer, so no imports outside this folder),
// site-viewer/serve.mjs, the wizard (wizard/server.mjs) and "robot360 feedback" (pipeline/feedback.mjs).
// The browser side is feedback.js.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, statSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import os from 'node:os';

// What an answer can say. "open" is no answer yet.
export const STATUSES = {
  open: 'Not answered yet',
  fixed: 'Fixed: it was wrong and now works',
  improved: 'Improved: changed to work better',
  explained: 'Explained: works as meant, here is why',
  duplicate: 'Already there: the feature exists (the reply says where)',
  'hard-to-find': 'Hard to find: it exists but not where it was looked for (moved or made easier to find, or the reply says where)',
  minimal: 'A minimal version covers it for now; the fuller request is kept for later',
  'too-big': 'Too big to build straight away: planned separately (the reply says where)',
};
export const KINDS = { problem: 'Something is wrong', idea: 'Idea or wish', question: 'Question' };
const ID = /^fb-\d{8}-\d{6}-[a-z0-9]{4}$/;
export const isId = s => ID.test(String(s || ''));

// The folder: ROBOT360_FEEDBACK if set, else <data folder>/feedback.
export const feedbackDir = dataRoot => process.env.ROBOT360_FEEDBACK || join(dataRoot, 'feedback');

// The code version the server runs (short commit and date), once per folder; null outside a git clone.
const commits = new Map();
export function codeVersion(dir) {
  if (!dir) return null;
  if (!commits.has(dir)) {
    let v = null;
    try {
      const out = execFileSync('git', ['-C', dir, 'log', '-1', '--format=%h %cs %s'], { timeout: 4000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
      const m = /^(\S+) (\S+) (.*)$/.exec(out); if (m) v = { commit: m[1], date: m[2], subject: m[3].slice(0, 100) };
    } catch { }
    commits.set(dir, v);
  }
  return commits.get(dir);
}

const pad = n => String(n).padStart(2, '0');
function newId(d = new Date()) {
  return `fb-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${randomBytes(3).toString('hex').slice(0, 4)}`;
}
function writeAtomic(file, data) { const tmp = file + '.part'; writeFileSync(tmp, data); renameSync(tmp, file); }
const readJson = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const str = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').slice(0, n);
// the page's context: plain values only, kept small
function cleanContext(c, depth = 0) {
  if (c == null || depth > 4) return null;
  if (typeof c === 'number') return Number.isFinite(c) ? c : null;
  if (typeof c === 'boolean') return c;
  if (typeof c === 'string') return c.slice(0, 500);
  if (Array.isArray(c)) return c.slice(0, 20).map(v => cleanContext(v, depth + 1));
  if (typeof c === 'object') { const o = {}; for (const [k, v] of Object.entries(c).slice(0, 60)) o[String(k).slice(0, 40)] = cleanContext(v, depth + 1); return o; }
  return null;
}

// Save one item. body: { note, kind, name, context, image: 'data:image/jpeg;base64,...' (optional),
//   attachments: [ 'data:image/jpeg;base64,...', ... ] (optional, at most MAX_ATTACH) }
export const MAX_ATTACH = 4;
const jpeg = v => typeof v === 'string' && v.startsWith('data:image/jpeg;base64,') ? Buffer.from(v.slice(23), 'base64') : null;
const isJpeg = b => b && b[0] === 0xff && b[1] === 0xd8;
export function saveFeedback(dir, body, server = {}) {
  const note = str(body && body.note, 4000).trim();
  const image = body ? jpeg(body.image) : null;
  const extra = (body && Array.isArray(body.attachments) ? body.attachments : []).map(jpeg).filter(Boolean);
  if (body && Array.isArray(body.attachments) && body.attachments.length > MAX_ATTACH) throw Object.assign(new Error(`at most ${MAX_ATTACH} added pictures`), { code: 400 });
  if (!note && !image && !extra.length) throw Object.assign(new Error('write a note or add a picture'), { code: 400 });
  if (image && !isJpeg(image)) throw Object.assign(new Error('the picture is not a JPEG'), { code: 400 });
  if (extra.some(b => !isJpeg(b))) throw Object.assign(new Error('an added picture is not a JPEG'), { code: 400 });
  mkdirSync(dir, { recursive: true });
  let id = newId(); while (existsSync(join(dir, id + '.json'))) id = newId();
  const item = {
    version: 1, id, created: new Date().toISOString(),
    kind: KINDS[body.kind] ? body.kind : 'problem',
    note, name: str(body.name, 80).trim(),   // typed by the person, never filled in
    image: image ? id + '.jpg' : null,
    attachments: extra.map((_, i) => `${id}.a${i + 1}.jpg`),
    context: cleanContext(body.context) || {},
    server: { ...server, host: os.hostname() },
  };
  if (image) writeAtomic(join(dir, id + '.jpg'), image);
  extra.forEach((b, i) => writeAtomic(join(dir, `${id}.a${i + 1}.jpg`), b));
  writeAtomic(join(dir, id + '.json'), JSON.stringify(item, null, 1));
  return item;
}

// Every item with its answer (newest first). filter: { status: 'open' | 'answered' | <a status> | 'all' }
export function listFeedback(dir, { status = 'all' } = {}) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const n of readdirSync(dir)) {
    const m = /^(fb-[0-9a-z-]+)\.json$/.exec(n); if (!m || !isId(m[1])) continue;
    const it = readJson(join(dir, n)); if (!it || it.id !== m[1]) continue;
    const r = readJson(join(dir, m[1] + '.reply.json'));
    it.status = r && STATUSES[r.status] ? r.status : 'open';
    it.answer = r && STATUSES[r.status] ? r : null;
    if (it.image && !existsSync(join(dir, it.image))) it.image = null;
    it.attachments = (Array.isArray(it.attachments) ? it.attachments : []).filter(a => /^fb-[0-9a-z-]+\.a\d\.jpg$/.test(a) && existsSync(join(dir, a)));
    out.push(it);
  }
  out.sort((a, b) => String(b.created).localeCompare(String(a.created)));
  return out.filter(it => status === 'all' || (status === 'answered' ? it.status !== 'open' : it.status === status));
}
export const getFeedback = (dir, id) => isId(id) ? listFeedback(dir).find(it => it.id === id) || null : null;

// Answer an item (or open it again with status 'open'): writes <id>.reply.json, the item itself is not touched.
export function answerFeedback(dir, id, { status, reply = '', by = '' }) {
  if (!isId(id) || !existsSync(join(dir, id + '.json'))) throw Object.assign(new Error(`no feedback item ${id} in ${dir}`), { code: 404 });
  if (!STATUSES[status]) throw Object.assign(new Error(`status must be one of: ${Object.keys(STATUSES).join(', ')}`), { code: 400 });
  const F = join(dir, id + '.reply.json');
  if (status === 'open') {
    const old = readJson(F); if (old) writeAtomic(F.replace(/\.reply\.json$/, `.reply.${Date.now()}.old.json`), JSON.stringify(old, null, 1));
    writeAtomic(F, JSON.stringify({ version: 1, status: 'open', reply: str(reply, 4000), by: str(by, 200), at: new Date().toISOString() }, null, 1));
    return getFeedback(dir, id);
  }
  if (!String(reply).trim()) throw Object.assign(new Error('write a reply: what changed, why it stays, or where the feature is'), { code: 400 });
  writeAtomic(F, JSON.stringify({ version: 1, status, reply: str(reply, 4000).trim(), by: str(by, 200).trim(), at: new Date().toISOString() }, null, 1));
  return getFeedback(dir, id);
}

// What the browser's list shows (no server facts, no context beyond the place).
const brief = it => ({ id: it.id, created: it.created, kind: it.kind, note: it.note, name: it.name, image: !!it.image, attachments: it.attachments.length, status: it.status,
  statusText: STATUSES[it.status], answer: it.answer ? { reply: it.answer.reply, at: it.answer.at } : null,
  page: it.context && (it.context.page || ''), where: it.context && (it.context.where || '') });

// The HTTP side, the same for the three servers. Returns true when it answered the request.
//   POST /api/feedback            save one (JSON, at most 8 MB)
//   GET  /api/feedback            the last 100, newest first, with their answers (the dialog's "Sent earlier" list)
//   GET  /api/feedback/<id>.jpg   its screenshot;  /api/feedback/<id>.a<n>.jpg  a picture added to it
// dir: () => folder, or null when there is no data folder (the reply says so and nothing is written)
export async function feedbackApi(req, res, url, { dir, server = {} }) {
  const p = url.pathname;
  if (p !== '/api/feedback' && !p.startsWith('/api/feedback/')) return false;
  const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const D = typeof dir === 'function' ? dir() : dir;
  try {
    if (!D) return json(503, { error: 'No data folder is set on this computer, so feedback cannot be saved here.' }), true;
    if (p === '/api/feedback' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req, 8e6)).toString('utf8') || '{}');
      const s = typeof server === 'function' ? server() : server;
      const it = saveFeedback(D, body, { ...s, client: String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''), userAgent: str(req.headers['user-agent'], 300) });
      console.log(`Feedback saved: ${it.id}${it.note ? ' - ' + it.note.split('\n')[0].slice(0, 70) : ''}`);
      return json(200, { ok: true, id: it.id, folder: D }), true;
    }
    if (p === '/api/feedback' && req.method === 'GET') {
      const items = listFeedback(D).slice(0, 100).map(brief);
      return json(200, { folder: D, items, statuses: STATUSES }), true;
    }
    const m = /^\/api\/feedback\/(fb-[0-9a-z-]+)(\.a[1-9])?\.jpg$/.exec(p);
    if (m && isId(m[1]) && req.method === 'GET') {
      const f = join(D, m[1] + (m[2] || '') + '.jpg'); if (!existsSync(f)) return json(404, { error: 'no picture' }), true;
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': statSync(f).size, 'Cache-Control': 'no-cache' });
      createReadStream(f).pipe(res); return true;
    }
    return json(404, { error: 'unknown feedback api' }), true;
  } catch (e) { return json(e.code === 400 ? 400 : e.message === 'too large' ? 413 : 500, { error: String(e.message || e) }), true; }
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });
}
