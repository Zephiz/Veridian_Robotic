// The data folder after the move to Sync_Workspace\Legacy\Robot360_Data (Hafiz, 13 Dec; lib/paths.mjs legacyOf).
// Each case runs paths.mjs in a child process with its own HOME and ROBOT360_DATA, on folders made in temp, so it runs
// anywhere, without Drive or fixtures. node test/legacy-data.mjs   Exit 0 = all PASS.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PATHS = pathToFileURL(join(import.meta.dirname, '..', 'lib', 'paths.mjs')).href, results = [];
const check = (name, detail, ok) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(40)} ${detail}`); };
const tmp = mkdtempSync(join(tmpdir(), 'r360-legacy-'));
// what paths.mjs says in a child with this home folder and ROBOT360_DATA (and dataFolderOf of `pick`)
const ask = (home, env, pick = '') => {
  const code = `const p = await import(${JSON.stringify(PATHS)}); console.log(JSON.stringify({ found: p.DATA_CANDIDATES, root: p.DATA_ROOT, source: p.DATA_SOURCE, pick: p.dataFolderOf(${JSON.stringify(pick)}) }));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, HOME: home, USERPROFILE: home, ROBOT360_DATA: env || '' }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').pop());
};
const home = name => { const h = join(tmp, name); mkdirSync(h, { recursive: true }); return h; };
const ws = h => join(h, 'My Drive', 'Sync_Workspace');
const make = (...p) => { const d = join(...p); mkdirSync(join(d, 'sessions'), { recursive: true }); return d; };

try {
  { const h = home('before'), old = make(ws(h), 'Robot360_Data'), r = ask(h, old);
    check('before the move: unchanged', r.root, r.root === old && r.found.length === 1 && r.found[0] === old); }

  { const h = home('after'), leg = make(ws(h), 'Legacy', 'Robot360_Data'), r = ask(h, '');
    check('after the move: found in Legacy', JSON.stringify(r.found), r.found.length === 1 && r.found[0] === leg); }

  { const h = home('both'), leg = make(ws(h), 'Legacy', 'Robot360_Data'); make(ws(h), 'Robot360_Data');
    const r = ask(h, '');
    check('new app made its own: Legacy wins', JSON.stringify(r.found), r.found.length === 1 && r.found[0] === leg); }

  { const h = home('env'), leg = make(ws(h), 'Legacy', 'Robot360_Data'), r = ask(h, join(ws(h), 'Robot360_Data'));
    check('old path in ROBOT360_DATA -> Legacy', `${r.source} ${r.root}`, r.source === 'env' && r.root === leg); }

  { const h = home('pick'), leg = make(ws(h), 'Legacy', 'Robot360_Data'), r = ask(h, '', ws(h));
    check('Sync_Workspace picked -> Legacy', r.pick, r.pick === leg); }

  { const h = home('other'), d = make(h, 'Elsewhere', 'Robot360_Data'), r = ask(h, d);
    check('a folder outside Sync_Workspace: as is', r.root, r.root === d); }
} finally { rmSync(tmp, { recursive: true, force: true }); }
const bad = results.filter(x => !x).length;
console.log(bad ? `${bad} FAILED` : `all ${results.length} PASS`);
process.exit(bad ? 1 : 0);
