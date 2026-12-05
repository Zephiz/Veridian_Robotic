// Where Robot360 keeps its data. The code lives in the GitHub clone (Veridian_Robotic\Robot360);
// the recordings and results live in Google Drive so every PC sees the same sessions.
//   Data folder = ROBOT360_DATA if set, else <home>\My Drive\Sync_Workspace\Robot360_Data if it exists,
//   else the Robot360 code folder itself (sessions\ there is ignored by git).
// The data folder holds sessions\ and camera_mount.json (the last camera fit, used as the start for the next run).
import { existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

export const CODE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DRIVE_DEFAULT = join(os.homedir(), 'My Drive', 'Sync_Workspace', 'Robot360_Data');
export const DATA_ROOT = process.env.ROBOT360_DATA ? resolve(process.env.ROBOT360_DATA)
  : existsSync(DRIVE_DEFAULT) ? DRIVE_DEFAULT : CODE_ROOT;
export const SESSIONS = join(DATA_ROOT, 'sessions');
export const SITES = join(DATA_ROOT, 'sites');               // repeat-inspection sites built from the sessions (lib/site.mjs)
export const TEMPLATE_SESSION = join(SESSIONS, '_template');   // copied by New Session; skipped in the session list
export const MOUNT_FILE = join(DATA_ROOT, 'camera_mount.json');        // updated after each good camera fit
export const MOUNT_SEED = join(CODE_ROOT, 'pipeline', 'camera_mount.json'); // starting value kept in git
