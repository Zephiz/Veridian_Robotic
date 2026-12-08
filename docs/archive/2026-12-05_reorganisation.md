# Robot360: reorganisation of 5 Dec 2026

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.

Context for anyone (or any Claude session) that worked on Robot360 before 5 Dec 2026. The project was reorganised
so it can move between two PCs: the laptop (`laptop-ndv2kjcb`, Windows user `User`) and the gaming PC
(`desktop-33f2m8k`, user `hafee`). The pipeline itself is unchanged apart from the fixes listed below.
**All the old paths are gone.**

## Where everything is now

| What | Old location | New location |
|---|---|---|
| Code (pipeline, launchers, README, CHECKLIST, PROGRESS) | `Desktop\Robot360\` | GitHub `Zephiz/Veridian_Robotic`, branch `main`, cloned to `Desktop\Veridian_Robotic\Robot360\` on each PC |
| Sessions and data | `Desktop\Robot360\sessions\` | Google Drive: `C:\Users\<user>\My Drive\Sync_Workspace\Robot360_Data\sessions\` (Drive for desktop, Mirror mode, same on both PCs) |
| Last camera fit | `pipeline\camera_mount.json` | `Robot360_Data\camera_mount.json`. The copy in git is only the first starting value |
| Run 003 recordings | `Desktop\Hallway_Video`, `Desktop\Robot Maps`, `Downloads` | Inside the session: `sessions\2026-12-03_run003\{x5,frontcam,export,robot}\` |
| Run 003's first hand-made viewer (with `annotations.json` notes) | `Desktop\Hallway_Video\360_viewer` | `sessions\2026-12-03_run003\extras\360_viewer\` |
| Handoff and work log | none | `HANDOFF.md` at the repo root. Read it first and add to its log |

Run 003's `session.json` "inputs" and `viewer\data\viewer.json` "master" now use paths relative to the session folder.

## Code changes (all in git)

- **`pipeline\lib\paths.mjs` (new):** the data folder is `ROBOT360_DATA` if set, else
  `<home>\My Drive\Sync_Workspace\Robot360_Data`, else the code folder. It exports `SESSIONS`, `TEMPLATE_SESSION`,
  `MOUNT_FILE` and `MOUNT_SEED`. `new-session.mjs` and `process-session.mjs` take their paths from it.
- **`new-session.mjs`:** copies `sessions\_template\` (in Drive), which has a README in each folder and a blank
  `session.json`, then fills in the name and date. It still has the old inline fallback.
- **`process-session.mjs`:**
  - leaves folders starting with `_` out of the session list
  - reads the camera prior from `MOUNT_FILE`, else `MOUNT_SEED`
  - writes slow ffmpeg outputs (`pano_4k.mp4`, the `.gray` files, `controller.mp4`) to `%TEMP%\robot360_part\` and
    moves them into the session only after ffmpeg succeeds. An interrupted run once left a 48-byte `pano_4k.mp4`, and
    half-written files inside Drive got uploaded.
- **`lib\util.mjs`:**
  - `fileSig()` uses the file's name, size and time instead of its full path, so moving a session or switching
    PCs keeps the step cache valid
  - `Steps.ok()` requires outputs to be non-empty
- **`viewer-template\serve.mjs`:** when run from the template folder (which has no `data\track.js`), it previews
  the first session in `SESSIONS`, or the one given with `--session` or `PREVIEW_SESSION`. Page files come from the
  template; `data\` and `media\` come from the session.
- **`New Session.cmd` fix:** `node pipeline\new-session.mjs` had a newline where `\n` should be. `.gitattributes`
  now forces CRLF for `*.cmd`.
- **READMEs:** added `README.md` (repo), `pipeline\README.txt` and `viewer-template\README.txt`, and updated
  `Robot360\README.txt` and `CHECKLIST.txt`.

## State on 5 Dec 2026

- Run 003 was reprocessed on the laptop with the new layout. It took 8.6 min, reused the front-camera copy and body
  tracking, and the verdict is still **warn**. The camera fit came out at 1.21 m above the floor, 0.06 m ahead and
  0.05 m right of the lidar, yaw -84.7°. The run 003 viewer and the template preview both work.
- **Open bug, also present on 4 Dec:** in step 11 the three front-camera QA pictures are skipped with
  "ffmpeg failed: Invalid data found when processing input".
- `PROGRESS.txt` still describes the state as of 4 Dec. Update it as you go.

*Later on 5 Dec: the skipped front-camera pictures were issue 9a (a damaged `controller.mp4`), fixed on the gaming PC;
run 003's verdict is now ok. `PROGRESS.txt` was updated. See `HANDOFF.md`.*

## Working rules

- Edit code only in `Desktop\Veridian_Robotic` and commit and push it. Don't put a git repo inside My Drive.
- Only data goes in Drive. Before switching PCs: push, wait for Drive to say it's up to date, then pull on the
  other PC.
- Don't process the same session on both PCs before Drive has synced.
- Stitch 8K exports on the gaming PC, because the laptop's GPU crashes on them. Processing works on either PC
  (Node and ffmpeg via winget).
- Videos may later be kept outside Drive: use absolute paths in `session.json` "inputs" for that. Such paths only
  work on the PC where the files are.
