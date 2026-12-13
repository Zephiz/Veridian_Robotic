// Where Robot360 keeps its data. The code lives in the GitHub clone (Veridian_Robotic\Robot360);
// the recordings and results live in Google Drive so every PC sees the same sessions.
//   Data folder = ROBOT360_DATA if set, else the folder chosen in the wizard on this PC (Robot360\data_folder.local.json,
//   not in git), else the one Robot360_Data folder found in Google Drive (see below). Found none or several: the
//   wizard asks once (DATA_SOURCE 'none' / 'choose') and makes no session until it is set.
// The data folder holds sessions\ and camera_mount.json (the last camera fit, used as the start for the next run).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

export const CODE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Google Drive for desktop: My Drive is in the home folder (mirror) or on a drive letter (stream, usually G:). A folder
// someone shared and you added as a shortcut sits in <letter>:\\.shortcut-targets-by-id\\<id>\\, a shared drive in
// <letter>:\\Shared drives\\<name>\\. Robot360_Data is looked for in Sync_Workspace (or directly) in each of them.
const subdirs = d => { try { return readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => join(d, e.name)); } catch { return []; } };
const roots = process.platform === 'win32' ? 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `${l}:\\`).filter(r => existsSync(r)) : [];
const bases = [join(os.homedir(), 'My Drive'), ...roots.flatMap(r => [join(r, 'My Drive'), ...subdirs(join(r, '.shortcut-targets-by-id')), ...subdirs(join(r, 'Shared drives'))])];
// Legacy (Hafiz, 13 Dec): Robot360 moved to a new app in another repo, which writes its own files into Sync_Workspace.
// This app's data moved, as is, to Sync_Workspace\Legacy\Robot360_Data. Wherever that exists it is used, also when a
// saved setting or ROBOT360_DATA still names Sync_Workspace\Robot360_Data, so this app keeps working on its own data and
// never reads or writes the new app's files. Before the move (no Legacy\Robot360_Data yet) nothing changes.
export const legacyOf = p => {
  const m = p && /^(.*[\\/]Sync_Workspace)[\\/]Robot360_Data[\\/]?$/i.exec(p); if (!m) return p;
  const l = join(m[1], 'Legacy', 'Robot360_Data'); return existsSync(l) ? l : p;
};
// The new Robot360 app (repo Zephiz/Robot360, Hafiz 13 Dec) marks its workspace (Sync_Workspace itself) with
// .robot360-workspace.json. This app never uses a folder with that mark, or the Sync_Workspace that holds Legacy, so
// it can't end up on the new app's sessions, sites and feedback even if Legacy is renamed or moved while testing.
// It marks its own data folder with .robot360-legacy.json, which the new app refuses.
export const NEW_APP_MARK = '.robot360-workspace.json', OWN_MARK = '.robot360-legacy.json';
export const newAppFolder = d => !!d && (existsSync(join(d, NEW_APP_MARK)) || existsSync(join(d, 'Legacy', 'Robot360_Data')));
const FOUND = [...new Set(bases.flatMap(b => [join(b, 'Sync_Workspace', 'Robot360_Data'), join(b, 'Sync_Workspace', 'Legacy', 'Robot360_Data'), join(b, 'Robot360_Data')])
  .filter(d => existsSync(d)).map(legacyOf).filter(d => !newAppFolder(d)))];
// The same Drive folder can show up twice on one PC (Hafiz's PC, 10 Dec: My Drive mirrored in the home folder, and a
// second Google account streaming on G: with a shortcut to the same Sync_Workspace). Two copies with the same sessions
// are one folder: keep the first (the home folder's My Drive comes first), so the wizard doesn't ask which to use.
// Folders with no sessions yet are never treated as the same.
const sameAs = d => { try { const n = readdirSync(join(d, 'sessions')).filter(x => !x.startsWith('.') && x !== 'desktop.ini').sort(); return n.length ? n.join('|') : null; } catch { return null; } };
export const sameDataFolder = list => { const seen = new Map(); return list.filter(d => { const k = sameAs(d); if (k === null) return true; if (seen.has(k)) return false; seen.set(k, d); return true; }); };
export const DATA_CANDIDATES = sameDataFolder(FOUND);
export const DATA_CONF = join(CODE_ROOT, 'data_folder.local.json');
let setting = null; try { setting = JSON.parse(readFileSync(DATA_CONF, 'utf8')).dataRoot || null; } catch { }
// A folder chosen one level too high (Sync_Workspace instead of Sync_Workspace\Robot360_Data, 8 Dec on a colleague's
// laptop: its sessions went to Sync_Workspace\sessions where no other laptop looks) means the Robot360_Data inside it.
// Sync_Workspace picked after the move: its Legacy\Robot360_Data (legacyOf).
export const dataFolderOf = p => {
  if (!p) return p;
  if (!/[\\/]Robot360_Data[\\/]?$/i.test(p)) p = [join(p, 'Robot360_Data'), join(p, 'Legacy', 'Robot360_Data')].find(d => existsSync(d)) || p;
  return legacyOf(p);
};
export const DATA_SETTING = setting;      // as saved on this laptop, before dataFolderOf
setting = dataFolderOf(setting);
// where the data folder came from: env | setting | drive (the one found) | choose (several found) | none (not found)
const envRoot = process.env.ROBOT360_DATA ? resolve(dataFolderOf(process.env.ROBOT360_DATA)) : null;
// the new app's folder (in ROBOT360_DATA or the saved setting): refused, the wizard asks for this app's own folder
export const DATA_REFUSED = [envRoot, setting].find(d => d && newAppFolder(d)) || null;
export const DATA_SOURCE = envRoot && !newAppFolder(envRoot) ? 'env' : setting && existsSync(setting) && !newAppFolder(setting) ? 'setting'
  : DATA_CANDIDATES.length === 1 ? 'drive' : DATA_CANDIDATES.length ? 'choose' : 'none';
export const DATA_ROOT = DATA_SOURCE === 'env' ? envRoot : DATA_SOURCE === 'setting' ? resolve(setting)
  : DATA_CANDIDATES[0] || CODE_ROOT;
// mark this app's data folder once (only a real data folder with sessions\), so the new app refuses it after a rename
if (DATA_SOURCE !== 'none' && DATA_SOURCE !== 'choose' && existsSync(join(DATA_ROOT, 'sessions')) && !existsSync(join(DATA_ROOT, OWN_MARK)))
  try { writeFileSync(join(DATA_ROOT, OWN_MARK), JSON.stringify({ app: 'veridian-robotic', note: 'Data folder of the original Robot360 app (repo Veridian_Robotic). The new Robot360 app must not use it.', marked: new Date().toISOString() }, null, 2)); } catch { }
export const SESSIONS = join(DATA_ROOT, 'sessions');
export const SITES = join(DATA_ROOT, 'sites');               // repeat-inspection sites built from the sessions (lib/site.mjs)
export const MAPS = join(DATA_ROOT, 'maps');                 // map library: every robot map as a dated copy, never overwritten (lib/maplib.mjs)
export const TEMPLATE_SESSION = join(SESSIONS, '_template');   // copied by New Session; skipped in the session list
export const MOUNT_FILE = join(DATA_ROOT, 'camera_mount.json');        // updated after each good camera fit
export const MOUNT_SEED = join(CODE_ROOT, 'pipeline', 'camera_mount.json'); // starting value kept in git

// Temp folder: the big in-between files of Process (the stitched export while it is made and decode-checked, every
// encode, the hover previews) are written here first and moved into the session when whole. ROBOT360_WORK if set, else
// the folder chosen in the wizard on this laptop (workDir in data_folder.local.json), else Windows' temp folder (on C:).
// A laptop with a small C: and a big D: points it at D: (feedback 9 Dec). Read fresh each time, so a change in the
// wizard counts from the next Process.
export const localSettings = () => { try { return JSON.parse(readFileSync(DATA_CONF, 'utf8')) || {}; } catch { return {}; } };
export const saveLocalSettings = patch => writeFileSync(DATA_CONF, JSON.stringify({ ...localSettings(), ...patch }, null, 2));
export function workDir() {
  if (process.env.ROBOT360_WORK) return { dir: resolve(process.env.ROBOT360_WORK), source: 'env' };
  const w = localSettings().workDir;
  if (w && existsSync(w)) return { dir: resolve(w), source: 'setting' };
  return { dir: os.tmpdir(), source: w ? 'missing' : 'default', wanted: w || null };   // missing: the chosen drive is not here now
}
export const partDir = () => join(workDir().dir, 'robot360_part');
// The drive a path is on, for messages: C:, D:, or / on Linux
export const driveOf = p => (/^[a-z]:/i.test(p) ? p.slice(0, 2).toUpperCase() : p.startsWith('\\\\') ? p.split('\\').slice(0, 4).join('\\') : '/');
// Google Drive for desktop in streaming mode: My Drive, shortcuts and shared drives sit on a virtual drive (usually G:)
// whose free space is not this laptop's disk. New files wait in Drive's local cache until uploaded; that cache is in
// %LOCALAPPDATA%\Google\DriveFS on C: unless moved in Drive's settings (Preferences, gear, Local cached files directory).
export const onDriveStream = (p, win = process.platform === 'win32') => win && /^[a-z]:\\(My Drive|Shared drives|\.shortcut-targets-by-id)(\\|$)/i.test(p);

// The viewer template's files that go into each session's viewer folder (process-session; the wizard's "Open 360 viewer"
// brings an older viewer up to date with them, as the site viewer always uses the template's own)
export const VIEWER_FILES = ['index.html', 'notes.js', 'notes.css', 'cloudview.js', 'edges-core.js', 'edges.js', 'measure.js', 'measure.css', 'tapecheck.js', 'tools.js', 'tools.css', 'veridian-logo.js', 'veridian-mark.svg', 'rooms.js', 'nav.js', 'nav.css', 'layout.js', 'layout.css', 'mobile.js', 'mobile.css', 'bim.js', 'bim.css', 'serve.mjs', 'lan.mjs', 'qr.js', 'outside.mjs', 'outside-ui.js', 'feedback.js', 'feedback.css', 'feedback-store.mjs', 'Open 360 Viewer.cmd'];
