// Where Robot360 keeps its data. The code lives in the GitHub clone (Veridian_Robotic\Robot360);
// the recordings and results live in Google Drive so every PC sees the same sessions.
//   Data folder = ROBOT360_DATA if set, else the folder chosen in the wizard on this PC (Robot360\data_folder.local.json,
//   not in git), else the one Robot360_Data folder found in Google Drive (see below). Found none or several: the
//   wizard asks once (DATA_SOURCE 'none' / 'choose') and makes no session until it is set.
// The data folder holds sessions\ and camera_mount.json (the last camera fit, used as the start for the next run).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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
export const DATA_CANDIDATES = [...new Set(bases.flatMap(b => [join(b, 'Sync_Workspace', 'Robot360_Data'), join(b, 'Robot360_Data')]))].filter(d => existsSync(d));
export const DATA_CONF = join(CODE_ROOT, 'data_folder.local.json');
let setting = null; try { setting = JSON.parse(readFileSync(DATA_CONF, 'utf8')).dataRoot || null; } catch { }
// A folder chosen one level too high (Sync_Workspace instead of Sync_Workspace\Robot360_Data, 8 Dec on a colleague's
// laptop: its sessions went to Sync_Workspace\sessions where no other laptop looks) means the Robot360_Data inside it.
export const dataFolderOf = p => p && !/[\\/]Robot360_Data[\\/]?$/i.test(p) && existsSync(join(p, 'Robot360_Data')) ? join(p, 'Robot360_Data') : p;
export const DATA_SETTING = setting;      // as saved on this laptop, before dataFolderOf
setting = dataFolderOf(setting);
// where the data folder came from: env | setting | drive (the one found) | choose (several found) | none (not found)
export const DATA_SOURCE = process.env.ROBOT360_DATA ? 'env' : setting && existsSync(setting) ? 'setting'
  : DATA_CANDIDATES.length === 1 ? 'drive' : DATA_CANDIDATES.length ? 'choose' : 'none';
export const DATA_ROOT = DATA_SOURCE === 'env' ? resolve(dataFolderOf(process.env.ROBOT360_DATA)) : DATA_SOURCE === 'setting' ? resolve(setting)
  : DATA_CANDIDATES[0] || CODE_ROOT;
export const SESSIONS = join(DATA_ROOT, 'sessions');
export const SITES = join(DATA_ROOT, 'sites');               // repeat-inspection sites built from the sessions (lib/site.mjs)
export const MAPS = join(DATA_ROOT, 'maps');                 // map library: every robot map as a dated copy, never overwritten (lib/maplib.mjs)
export const TEMPLATE_SESSION = join(SESSIONS, '_template');   // copied by New Session; skipped in the session list
export const MOUNT_FILE = join(DATA_ROOT, 'camera_mount.json');        // updated after each good camera fit
export const MOUNT_SEED = join(CODE_ROOT, 'pipeline', 'camera_mount.json'); // starting value kept in git

// The viewer template's files that go into each session's viewer folder (process-session; the wizard's "Open 360 viewer"
// brings an older viewer up to date with them, as the site viewer always uses the template's own)
export const VIEWER_FILES = ['index.html', 'notes.js', 'notes.css', 'cloudview.js', 'measure.js', 'measure.css', 'tools.js', 'tools.css', 'veridian-logo.js', 'veridian-mark.svg', 'rooms.js', 'layout.js', 'layout.css', 'mobile.js', 'mobile.css', 'bim.js', 'bim.css', 'serve.mjs', 'lan.mjs', 'qr.js', 'feedback.js', 'feedback.css', 'feedback-store.mjs', 'Open 360 Viewer.cmd'];
