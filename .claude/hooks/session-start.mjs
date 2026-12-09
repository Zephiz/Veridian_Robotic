// SessionStart hook: switches the git pre-commit check on for this clone (core.hooksPath = .githooks) and notes
// when the session started, so the Stop check can decode-check the videos written during it. When the data folder is
// on this computer it also says how many Feedback items are open (Robot360_Data/feedback; CLAUDE.md, /feedback).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STATE = join(ROOT, '.claude', '.state');
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { }

const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
if (git('rev-parse', '--git-dir').status === 0 && git('config', '--get', 'core.hooksPath').stdout.trim() !== '.githooks')
  git('config', 'core.hooksPath', '.githooks');

try {
  mkdirSync(STATE, { recursive: true });
  const id = String(input.session_id || 'unknown').replace(/[^\w-]/g, '');
  const f = join(STATE, `session-${id}.json`);
  let had = false; try { statSync(f); had = true; } catch { }
  if (!had) writeFileSync(f, JSON.stringify({ start: Date.now(), source: input.source || '' }));
  for (const n of readdirSync(STATE)) if (/^session-/.test(n) && Date.now() - statSync(join(STATE, n)).mtimeMs > 14 * 864e5) rmSync(join(STATE, n), { force: true });
} catch { }

// open Feedback items: one line for the session to start from (nothing when there are none or no data folder here)
try {
  const { pathToFileURL } = await import('node:url');
  const P = await import(pathToFileURL(join(ROOT, 'Robot360', 'pipeline', 'lib', 'paths.mjs')).href);
  if (['env', 'setting', 'drive'].includes(P.DATA_SOURCE) || process.env.ROBOT360_FEEDBACK) {
    const F = await import(pathToFileURL(join(ROOT, 'Robot360', 'pipeline', 'viewer-template', 'feedback-store.mjs')).href);
    const dir = F.feedbackDir(P.DATA_ROOT), open = F.listFeedback(dir, { status: 'open' });
    if (open.length) console.log(`Feedback: ${open.length} open item(s) in ${dir}, newest ${open[0].id} ("${String(open[0].note || '').replace(/\s+/g, ' ').slice(0, 80)}"). See them with: node Robot360/pipeline/robot360.mjs feedback (or /feedback).`);
  }
} catch { }
process.exit(0);
