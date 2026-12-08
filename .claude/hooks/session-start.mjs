// SessionStart hook: switches the git pre-commit check on for this clone (core.hooksPath = .githooks) and notes
// when the session started, so the Stop check can decode-check the videos written during it.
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
process.exit(0);
