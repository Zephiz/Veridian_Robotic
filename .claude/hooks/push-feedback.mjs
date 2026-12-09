// PostToolUse hook (Bash / PowerShell): right after a `git push`, tells the session how many Feedback items are open,
// so it reports them to Hafiz (CLAUDE.md "Feedback at push time", Hafiz 9 Dec). Says nothing for any other command.
// With the data folder on this computer it lists the open items (newest first); in a cloud thread, where there is no
// data folder, it reminds the session to read them through Hafiz's computer or the Drive connector (/feedback step 1).
// It only reads; it never blocks the push. Test: node .claude/hooks/push-feedback.mjs --self-test
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const isPush = cmd => /(^|[\s;&|(])git(\s+-C\s+\S+|\s+-c\s+\S+)*\s+push\b/.test(String(cmd || ''));

export async function message() {
  try {
    const P = await import(pathToFileURL(join(ROOT, 'Robot360', 'pipeline', 'lib', 'paths.mjs')).href);
    if (['env', 'setting', 'drive'].includes(P.DATA_SOURCE) || process.env.ROBOT360_FEEDBACK) {
      const F = await import(pathToFileURL(join(ROOT, 'Robot360', 'pipeline', 'viewer-template', 'feedback-store.mjs')).href);
      const dir = F.feedbackDir(P.DATA_ROOT), open = F.listFeedback(dir, { status: 'open' });
      if (!open.length) return `Pushed. Feedback: no open items in ${dir}.`;
      const lines = open.slice(0, 8).map(f => `  ${f.id} (${f.kind || 'note'}): ${String(f.note || '').replace(/\s+/g, ' ').slice(0, 90)}`);
      return `Pushed. Feedback: ${open.length} open item(s) in ${dir}. Tell Hafiz how many are waiting, add any new one to docs/BACKLOG.md "From Feedback" (id, when sent), and take any that fit this task (/feedback):\n${lines.join('\n')}${open.length > 8 ? `\n  ... and ${open.length - 8} more (robot360 feedback)` : ''}`;
    }
  } catch { }
  return 'Pushed. Now check the open Feedback items (CLAUDE.md): no data folder here, so read Robot360_Data/feedback through Hafiz\'s computer or the Google Drive connector (/feedback step 1), then tell Hafiz how many are waiting and add new ones to docs/BACKLOG.md "From Feedback".';
}

if (process.argv.includes('--self-test')) {
  let bad = 0; const t = (c, want) => { const ok = isPush(c) === want; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${JSON.stringify(c)} -> ${isPush(c)}`); };
  t('git push -u origin main', true); t('cd x && git push', true); t('git -C repo push origin HEAD', true);
  t('git status', false); t('git commit -m "push the button"', false); t('echo git pushed', false); t('git pull', false);
  console.log((await message()).split('\n')[0]);
  process.exit(bad ? 1 : 0);
}

let input = {}; try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { }
const cmd = input.tool_input && input.tool_input.command;
if (isPush(cmd)) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: await message() } }));
process.exit(0);
