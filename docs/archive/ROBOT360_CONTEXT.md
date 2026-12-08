> Saved into the repo on 5 Dec 2026 from the earlier Claude session (2 to 5 Dec work). Later changes on 5 Dec

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.
> supersede a few details here: slow outputs are now built in `%TEMP%\robot360_part` (not `.part` beside the file),
> and `tools/pcd-check/` was added. See `docs/2026-12-05_reorganisation.md` and `HANDOFF.md`.
>
> **Since then (5 Dec, PRs 1-17):** route runs with the pose logger, the site viewer (repeat runs, compare at stops,
> issues across runs, run reports), point cloud view, measuring and LAS export, many viewer tools and a new layout,
> and BIM compare. This file is kept as the 2-5 Dec history; for the current state read `docs/NEXT_SESSION_BRIEF.md`
> section 0, and for the viewer's controls and files `Robot360/pipeline/viewer-template/README.txt` (section 7 below
> lists only the original ones).

# Robot360: project context and handoff

Written 5 Dec 2026. Covers the work from 2 to 5 Dec 2026: what was built, how it works, where everything is, and what is still open.

---

## 1. What this is

A DEEP Robotics **M20 Pro** robot dog maps a building with its lidar. During the run it also records:

- an **Insta360 X5** 360 camera mounted on its back;
- its own **front camera**, screen-recorded on the controller.

Robot360 turns one such run into a **local, browser-based 360 viewer**:

- Pause anywhere, look around, see where the robot was on its floor plan and what the front camera saw.
- Mark things in 3D space with notes (category, status, severity, timestamp). Notes stay pinned to the building as the robot moves.

It started as a hand-built viewer for one run, **run 003** (3 Dec 2026, a hallway). It is now becoming a repeatable pipeline ("Phase 1") that processes any run with one command and writes a QA report.

---

## 2. Where everything is now (as of 5 Dec)

| What | Where |
|---|---|
| Code (pipeline, viewer template, launchers, checklist) | GitHub `Zephiz/Veridian_Robotic`, cloned to `Desktop\Veridian_Robotic` on each PC (`Robot360\` inside) |
| Recordings, sessions, viewers, QA reports | Google Drive (Mirror mode): `My Drive\Sync_Workspace\Robot360_Data\sessions\` |
| Run 003 session (all recordings inside it) | `...\Robot360_Data\sessions\2026-12-03_run003\` |
| Template for new sessions | `...\Robot360_Data\sessions\_template\` |
| Last camera-mount fit (starting value for the next run) | `...\Robot360_Data\camera_mount.json`; seed copy in git: `Robot360\pipeline\camera_mount.json` |
| Machine-switching log | `Desktop\Veridian_Robotic\HANDOFF.md` |
| Original hand-built run 003 viewer, demo videos, old export notes | `sessions\2026-12-03_run003\extras\` |

**Machines**

- **Laptop** (`laptop-ndv2kjcb`): capture and light processing. Its GPU (GTX 1660 Ti Max-Q) crashed on 8K exports in Insta360 Studio.
- **Gaming PC** (`desktop-33f2m8k`): stitching and processing.

Both run Google Drive for desktop on the same account. Code syncs through git (push and pull) and data through Drive. Don't process the same session on both machines before Drive has caught up.

**Needs on a processing PC**

- Node.js: `winget install OpenJS.NodeJS.LTS`
- ffmpeg: `winget install Gyan.FFmpeg`

The repo and Drive setup, the session template, `.part` file writing and the template preview mode were done by **another Claude session on 5 Dec** (commits `d3cfa89` to `141e72e`).

---

## 3. Timeline of the work

| Date | Work |
|---|---|
| 2 Dec | Installed the Insta360 Studio MCP (`Downloads\install-insta360-mcp.ps1`, server name `insta360-studio`; it controls Insta360 Studio only). Made 360 hallway edits from an earlier X5 test (`Desktop\Camera01`; that camera's clock said 2028). |
| 3 Dec | Run 003 recorded: robot mapping, X5 and controller recording together. The map was copied off the robot by the user with `scp`. The 8K stitch was exported on the gaming PC (files moved with Blip). |
| 3 Dec | Synced all three recordings by motion, built the **360 viewer** (floor plan, front-camera panel, 8K stills when paused), recorded a feature **demo video** and a 1.25x-speed version. |
| 3 Dec | Wrote the **workflow plan** (phases 1 to 3, section 10). The user deferred it to add notes first. |
| 4 Dec | Built **notes/annotations** in the viewer: outline, card, list, timestamps, lidar pinning, hiding behind walls, CSV export. Fitted the camera mount to the lidar. Found and fixed a 0.19 s heading lag. |
| 4 Dec | Built the **Robot360 Phase 1 pipeline** and ran it on run 003 end to end (15 min, 1 warning). |
| 5 Dec | Another Claude session moved the code to GitHub and the data to Google Drive, and re-processed run 003 (8.6 min). |
| 5 Dec | Started fixing what the run 003 test showed (section 9). Paused there. |

---

## 4. The recordings (run 003 as the reference)

| Source | File | Facts |
|---|---|---|
| Robot map (`dr map mapping`, via MobaXterm) | `robot\map-20261203-162418\` | 105 keyframes over 163.3 s. `occ_grid.pgm/.yaml` is 246x597 at 0.1 m, origin (−5.7, −39.6). `full_cloud.pcd` has 652,723 points. Poses are in `.sessions\session_0\poses.txt` (unix time, x y z, qx qy qz qw; same frame as the occupancy grid). |
| X5 original | `x5\VID_20261203_162252_00_003.insv` | 226.19 s, 29.97 fps, two 3840x3840 HEVC streams, 5.36 GB. The file's **trailer** holds the IMU (about 1 kHz) and per-frame exposure times. |
| X5 preview | `x5\LRV_20261203_162252_01_003.lrv` | Low-res proxy, 257 MB. Used for motion checks. |
| Front camera | `frontcam\2026-12-03-15-31-41-1.mp4` | 800x600, 29.97 fps, 223.92 s. Controller screen recording. |
| Stitched 360 | `export\hallway_run003_360_8k.mp4` | 7680x3840 H.265, 3.91 GB, 4956 frames (165.37 s, end trimmed at about 2:45). Exported in Insta360 Studio with FlowState on. |

Robot copy command the user used: `scp -r user@10.21.31.106:/var/opt/robot/data/maps/<map-folder> <dest>`. The user types the password.

**Device clocks were not synced.** The robot clock was 88 s ahead of the X5 and the controller about 51 min off. The user chose to leave the robot's NTP/chrony **as is**. Everything is lined up from motion instead (section 5).

---

## 5. How the recordings are lined up (the key idea)

Clocks are ignored. The robot does a **sync turn** (about 90° left and back, on the spot) at the start and end. Each recording sees the same turns in its own data.

1. **X5 to robot.** Read the X5 gyro from the `.insv` trailer:
   - Record `0x3` is the IMU: 20-byte samples (u64 µs, 3x accel, 3x gyro as offset-binary u16).
   - Record `0x4` holds frame exposure times, 16 bytes per frame; the first entry is frame 0.
   - Yaw rate about gravity = gyro · (−ĝ), with ĝ the accel low-passed over 1 s. Gyro bias comes from the still start.
   - For every pair of consecutive robot keyframes, compare the robot's yaw change with the integrated gyro over the same interval. Search the offset D over the whole recording and fit the gyro scale by least squares.
   - Result: `x5_t = robot_t + 0.698 s` (hand-built) / `+ 0.696 s` (pipeline). Residual 0.36° per keyframe; the next best offset fits 45x worse. Gyro scale 16.39 to 16.41 LSB per °/s (nominal 16.4).
2. **Stitched export to X5 frames.** Export frame N = X5 source frame N, as long as the start is not trimmed in Studio.
   - Checked by sound against the `.insv`: lag −1.6 ms.
   - Checked by picture motion against the LRV: within ±1 frame.
3. **Front camera.** Frame-difference "motion energy" signals (smoothed, log, z-scored) are cross-correlated with the X5 preview.
   - Result: `controller_t = x5_t − 3.237 s` (−97 frames).
   - Match r = 0.91, next peak 0.41–0.46. The same in start, middle and end windows, so no drift.
4. **Heading lag.** The heading is read **0.19 s later** than the frame (`HEADING_SHIFT`).
   - Fitted on a red door's measured longitude during the robot's turns: 0.18 s over 21–46 s and 0.20 s over 139–164 s.
   - The rms error fell from 3.5° to 1.0° and from 6.3° to 2.0°.
5. **Per-frame track.**
   - Heading = X5 gyro yaw, drift-corrected to the keyframe yaw (1.73° rms, max 3.0°).
   - Position = keyframe poses, interpolated in proportion to walking activity (accel spread per 0.5 s; above 15 means walking), not linearly in time.

---

## 6. Camera model and conventions

- Map frame = occupancy-grid frame. Heading is CCW from map +x. The lidar origin is at z = 0.
- **Robot forward in the 360 picture (`fwd`)** is measured every frame from the **robot body** visible at the bottom of the equirect (pitch −45° to −90°). The circular shift of a body template is found by NCC, with the template rebuilt from a per-pixel median over aligned frames. The stitched export's yaw moves relative to the robot, so a constant mount angle is not enough.
- Camera position = robot (x, y) + R(heading)·(dfwd, dleft), height cz (map z).
- Image longitude of a world azimuth `az`: **`lon = fwd + (heading − az) + dyaw`** (right = +). Equirect pixel u = (lon/360 + 0.5)·W.
- With K = fwd + heading + dyaw in degrees:
  - world to camera: `c = [sK·vx − cK·vy, vz, cK·vx + sK·vy]`
  - camera to world: `[sK·d0 + cK·d2, −cK·d0 + sK·d2, d1]`

**Mount fitted to the lidar.** Cloud edges (floor/wall/ceiling class changes and depth jumps) are rendered as a 360 picture from the camera and scored against Sobel edges in 12 frames. Red-line overlays are in `qa\align_*.jpg`.

| | Hand-built (4 Dec) | Pipeline (4 Dec) | Pipeline (5 Dec re-run) |
|---|---|---|---|
| cz (lidar height) | 0.615 | 0.685 | 0.68 |
| Floor z | −0.58 (set by hand) | −0.53 (z histogram) | −0.53 |
| Camera above floor | 1.20 m | 1.22 m | 1.21 m |
| dfwd / dleft | 0.10 / −0.04 | 0.08 / −0.05 | 0.055 / −0.05 |
| Yaw | mount −83.4 + dyaw −0.4 (reference frame at 10 s) | −84.57 (reference frame at 7.75 s) | −84.73 |

The yaws are not directly comparable, because each is relative to a different body-template reference frame. The pipeline puts the whole yaw into `mountYaw` and sets `dyaw = 0`. Ceiling z is 2.15 (hand-built) and 2.18 (pipeline).

---

## 7. The viewer

*As on 4 Dec. The current file list, keys and server routes are in `Robot360/pipeline/viewer-template/README.txt`
and the viewer's help (? or H).*

Files, copied from `pipeline\viewer-template\` into each session's `viewer\`:

- `index.html`: the player, written as WebGL with custom shaders
- `notes.js` and `notes.css`: notes
- `serve.mjs`: local Node server
- `Open 360 Viewer.cmd`: launcher
- `data\track.js`: `window.TOUR`
- `data\viewer.json`
- `data\occ_grid.png`
- `data\cloud.bin`
- `media\pano_4k.mp4`: H.264 3840x1920, GOP 15
- `media\controller.mp4`

**Controls**

- Drag to look around (also while paused); wheel or +/− to zoom.
- Click or Space to play/pause.
- ←/→ jump 1 s (Shift: 5 s); , and . step one frame; [ and ] jump between map keyframes.
- F: view turns with the robot. B: view fixed to the building. R: look ahead.
- M: floor plan on/off. C: front camera on/off. N: new note. L: notes list. H: help.
- Click the path on the floor plan to jump to that moment.

**Server** (default `127.0.0.1:8360`; if another session's viewer has the port it tries the next, up to +9)

| Route | What it does |
|---|---|
| Static files | HTTP range requests, needed for video seeking |
| `GET /still?f=N` | Exact frame N from the full-size export, as JPEG. Shown when paused. Cached per export in `%TEMP%\robot360_stills\<hash>`. |
| `GET /still/info` | Whether stills are available, and their size |
| `GET /viewer/id` | Which viewer folder this server belongs to (used for the port check) |
| `GET` / `PUT /api/notes` | `data\annotations.json`; the previous version is kept as `.bak.json`; atomic write |
| `PUT` / `DELETE /api/snapshot/<id>.jpg` | Note thumbnails |

**`window.TOUR`** (`track.js`)

- `id`, `title`, `fps`, `frames`, `duration`, `video`, `controller` (null if there is no front camera), `ctrlOffset`, `robotOffset`, `mountYaw`
- `map {png, res, origin, w, h}`
- `rows`: 4 integers per frame: x cm, y cm, heading in 0.1°, fwd in 0.1°
- `keyframes [{k, t, x, y, yaw}]`, `events [{t, label}]`
- `camera {cz, dfwd, dleft, dyaw, floorZ, ceilZ}`, `cloud`

`cloud.bin` is Int16 centimetres (x, y, z): points within 45 m of the path on a 3 cm grid. For run 003 that is 612,734 points, 3.68 MB.

### Notes (annotations)

- **To make one:** press N, click points around the thing, then Enter, double-click or click the first point. One point makes a pin; two make a line. Then fill the card: category, status (Open / In progress / Closed), severity 1–5, text and author.
- **Default categories:** Observation, Damage, Crack, Leak, Hazard, Debris / Obstruction, Missing part, Incomplete work, Cleaning needed, Asset. New categories can be added.
- **Timestamps:** every note keeps its video time. It can be clicked on the card, in the list, as a timeline dot and as a floor-plan pin. A link like `#note=3` opens note 3.
- **Pinned to the building:**
  - Each outline vertex is ray-cast into the lidar cloud. Hits are grouped in a cone; nearly empty space is rejected using the occupancy grid.
  - All vertices are snapped to one consensus depth, with a fallback to the floor or ceiling plane.
  - The surface normal comes from PCA of nearby cloud points.
  - If there is no surface, the note becomes "this moment only" and shows only within ±3 frames.
- **Visibility:**
  - Hidden beyond 40 m and when seen from behind.
  - Hidden behind walls. Walls come from a grid of dense cloud points in 6 height bands, with small blobs removed.
  - Glass offices are handled by checking whether occupancy-grid lines cross the line of sight.
- **Storage:**
  - Notes are kept in `data\annotations.json`, with schema `{version, title, video, categories[], items[{id, num, category, status, severity, notes, author, created, updated, frame, t, view, dirs, anchor 'world'|'moment', world{pts, c, normal, cam, dist, src}, robot, snapshot}]}`.
  - Thumbnails are in `data\snapshots\`.
  - If the server has no notes API, notes are kept in the browser (localStorage key `hallway360.notes.v1:<session id>`) and moved into the file later.
  - Re-processing a session keeps its notes.
- **CSV export:** UTF-8 with BOM, guarded against formula injection, local times, one link per note.
- **Known limits:**
  - About 1–2° off while the robot spins fast.
  - The glass and wall checks are rules of thumb.
  - Nothing is shown beyond 40 m.

---

## 8. Robot360 pipeline (Phase 1)

**Commands** (in `Desktop\Veridian_Robotic\Robot360\`)

- `New Session.cmd` copies `sessions\_template` to `sessions\<date>_<name>\`, which has `robot\ x5\ frontcam\ export\` and `session.json`.
- `Process Session.cmd` asks which session (you can also drag a session folder onto it), processes it, then opens `qa\report.html`.
- From the command line: `node pipeline\process-session.mjs <session> [--redo all|transcode,front,body,calib,cloud] [--no-wait]`
- The `"inputs"` field in `session.json` can point at files elsewhere. Paths are absolute or relative to the session folder.
- The field checklist and the Studio export settings are in `CHECKLIST.txt`.

**Steps**

1. **Find inputs.** The LRV is found next to the `.insv` automatically.
2. **Read the map.** Check that the path is on open floor and write `qa\path.png`.
3. **X5 ↔ robot fit** (section 5).
4. **Check the export.** It must be 2:1 with matching fps. If it's missing, print the Studio settings and wait for it to appear (unless `--no-wait`; exit code 2).
5. **One ffmpeg pass** writes:
   - `pano_4k.mp4`
   - a 192x96 gray motion stream
   - a 960x120 gray band of the bottom quarter, for body tracking

   This is the slowest step, about 10 min.
6. **Export start check:** sound against the `.insv`, and picture motion against the LRV.
7. **Front-camera sync** and an H.264 copy.
8. **Body tracking**, three NCC passes, about 3 min.
9. **Track and events.** Sync turns are found automatically.
10. **Mount fit:**
    - full-circle yaw search (rendered edges slide sideways with yaw)
    - hill-climb on cz, dfwd, dleft and yaw (about 1.6 min)
    - pack the cloud
11. **Write `viewer\`, `qa\report.html` and the `session.json` "processed" block.** The report has pass/warn/fail checks, inputs, turn-by-turn sync table, alignment overlays, front-camera side-by-sides and a contact sheet.

**Supporting behaviour**

- Slow steps are cached in `work\steps.json`, keyed by file name, size and time. Re-runs skip them.
- Slow outputs are written as `.part` and renamed when finished.
- A good mount fit updates `camera_mount.json`.

**Code** (`pipeline\`)

| File | Job |
|---|---|
| `lib\paths.mjs` | Data folder: `ROBOT360_DATA`, else `My Drive\Sync_Workspace\Robot360_Data`, else the code folder |
| `lib\util.mjs` | ffmpeg and ffprobe helpers, step cache |
| `lib\map.mjs` | Map reading |
| `lib\insv.mjs` | X5 trailer and IMU |
| `lib\sync.mjs` | Robot fit, motion cross-correlation, audio lag |
| `lib\bodyshift.mjs` | Body tracking |
| `lib\track.mjs` | Track, events, `TOUR` data |
| `lib\calib.mjs` | PCD reading, floor/ceiling, mount fit, cloud packing |
| `lib\qa.mjs` | QA report |
| `process-session.mjs` | Main command |
| `new-session.mjs` | Makes a session |
| `viewer-template\` | The viewer |

**Constants** (in `process-session.mjs`)

- `HEADING_SHIFT = 0.19`
- `AAC_DELAY = 0`
- `DEFAULT_MOUNT = {cz 0.6, dfwd 0, dleft 0}`

### Run 003 through the pipeline (4 Dec test) compared with the hand-built values

| Item | Hand-built | Pipeline |
|---|---|---|
| X5 vs robot | +0.698 s | +0.696 s, 0.36°/keyframe |
| Export start | frame 0 | **−1 frame (wrong; see 9b)**. Sound says −1.6 ms. |
| Front camera | −3.237 s | −3.270 s (the −1 frame from 9b; −3.237 once that is fixed) |
| Body tracking | n/a | NCC 0.937, 1.8% poor frames |
| Yaw search | n/a | Best direction about 2.5x clearer than the next |
| Events | Sync turns at 27.7 s and 160.7 s | Found at 27.1 s and 160.2 s, but each split in two (9c) |
| Run time | n/a | 15.0 min (8.6 min on the 5 Dec re-run) |

---

## 9. Open issues (most important first)

**a. Run 003's front-camera copy is damaged.** *Done 5 Dec: the file had two `moov` boxes (ffmpeg's `+faststart` rewrite went wrong while writing inside the Google Drive folder, before outputs moved to `%TEMP%`). Every video step now decode-checks its output before moving it into place, and checks an older cached video once. Remade; 0 decode errors.*

- `sessions\2026-12-03_run003\viewer\media\controller.mp4` (Dec 4, 18:14) gives 25,881 decode-error lines.
- The hand-built copy in `extras\360_viewer\media\` decodes cleanly.
- 20 s test encodes through the same helper and directly were both clean, so the cause is unknown.
- **Fix:**
  1. Delete that file.
  2. Run `node pipeline\process-session.mjs <run003> --redo front`.
  3. Verify with `ffmpeg -v error -i controller.mp4 -f null -` (no output means clean).
- Add this decode check to the pipeline after every encode.
- The QA side-by-side front-camera pictures also fail because of this file.

**b. Export start decision.** *Done 5 Dec: sound decides. On the gaming PC (ffmpeg 9.1) sound read −23.0 ms, one AAC frame (1024 samples) away from the laptop's −1.6 ms, so the pipeline now takes whichever of lag and lag ± 1024 samples lands on a whole frame (−1.7 ms = frame 0). Front camera −3.237 s.*

- `process-session.mjs` now trusts the picture-motion match first. On run 003 it said −1 frame, while sound (−1.6 ms) and the earlier careful check both say frame 0.
- **Change:** let **sound** decide (rounded to frames). Use picture motion only when there is no sound, and only for trims of 2 frames or more. The disagreement check can then allow ±1 frame.
- That brings the front-camera offset to −3.237 s and removes a 1-frame shift in the track. After the change, re-run with `--redo calib`; the calib cache key includes the offset.

**c. Sync turns are split in two.** *Done 5 Dec: turns starting under 8 s apart are merged; run 003 now shows 2 of 2 sync turns.* Each "left and back" turn is detected as two turns (27.1 + 32.6 s, 154.8 + 160.2 s), so the "Sync turns found" check is unreliable.

- **Fix in `lib\track.mjs` `findEvents`:** merge turns less than about 8 s apart before labelling.
- The 88.6 s and 99.0 s turns (the U-turn area) can stay as "Turn on the spot".

**d. Compare tracks frame by frame.** *Done 5 Dec with `tools\track-compare\compare_tracks.mjs`: position within 1.4 cm, heading within 0.2°, view direction −0.8° ± 0.1° (all of it the mount yaw: pipeline −84.58° against the hand-built −83.8°). The mount yaw moves by about one pixel of the 1024-wide fit image (0.35°) when its inputs change: −84.73 (laptop), −84.38 (gaming PC, export start −1 frame), −84.58 (frame 0). The same inputs give the same yaw on the same PC.* Compare the pipeline's `viewer\data\track.js` with the hand-built `extras\360_viewer\data\track.js`:

- position difference
- heading difference
- view direction `fwd + heading + dyaw`, which decides where things appear in the picture

Expect a few cm and under about 1–2°. The comparison script was written in this Claude session's temporary folder and was not run.

**e. Floor height.** The z histogram gives floor −0.53 against the −0.58 set by hand. The camera height above the floor is consistent (1.21–1.22 m against 1.20 m). Check that `floorZ` and `ceilZ` in `track.js` don't hurt the notes' floor/ceiling fallback.

**f. Stale files in the repo.** *Done 5 Dec: `PROGRESS.txt` now gives the current state and points here.*

- `Robot360\PROGRESS.txt` still says the pipeline is unbuilt.
- `HANDOFF.md` points to it.

Replace both with a pointer to this context.

**g. Not yet checked in the browser for a pipeline-built viewer:** *Done 5 Dec, all pass: playback with the front camera in step, the 8K still when paused, a note saved and reloaded, a second viewer on 8361 and the same viewer reopened, no front-camera panel without a front camera, notes key per session. Fixed the notes panel's stale `360_viewer\data` label.*

- playback
- 8K stills found through `viewer.json`
- notes save and load
- running two viewers at once (port fallback)
- the front-camera panel hidden when there is no front camera
- `localStorage` key per session

**h. Not tested yet:**

- the "wait for the export" loop with a real Studio export
- the trimmed-start correction
- a 5.7K export
- a session with no LRV
- a session with no front camera

---

## 10. Roadmap (from the workflow plan, 3 Dec)

- **Phase 1** (mostly done, see section 9): pipeline, checklist, folder layout. Works with today's manual capture.
- **Phase 2:** laptop capture scripts.
  - `preflight`, `start`, `stop` and `collect`: over SSH, start and stop mapping, log clock offsets, record the front camera on the laptop, and pull the map, X5 files and video into the session.
  - A shared folder on the gaming PC (Google Drive now serves this).
  - **Needs answers from the user:**
    1. Is the robot controller Android, and can USB debugging be on (for scrcpy)?
    2. May we check over SSH whether the robot streams its front camera (RTSP)? This only lists ports.
    3. Can SSH key login be set up? The user types the password once.
    4. Node and ffmpeg on the gaming PC. The Drive sync test has passed.
- **Phase 3** (optional):
  - X5 control and automatic stitching through Insta360's Desktop SDK (needs an approved application).
  - chrony on the robot network, only if the user agrees; the robot clock is currently left as is.
  - An index page across runs.
  - Notes shared across runs, which needs map-to-map alignment.

The plan's file table:

- **Essential:** `poses.txt`, `occ_grid.pgm/.yaml`, `VID_*_00_*.insv`, the stitched mp4, `session.json`
- **Recommended:** LRV, front-camera mp4
- **Optional:** `full_cloud.pcd`, keyframe PCDs, `lio_odom.pose`, `loops.txt`. Note: the pipeline now **requires** `full_cloud.pcd` for the mount fit and notes.

---

## 11. Rules the user set (keep them)

- Never type or handle passwords. The user enters the robot password.
- Keep original footage untouched (`.insv`, `.lrv`, exports). The pipeline only reads them.
- Don't change the robot's time settings (NTP/chrony). The user chose "leave as is".
- Insta360 Studio export settings:
  - Don't trim the start (the end is fine).
  - FlowState on; Direction Lock either way.
  - 360 Video, 8K (5.7K works), frame rate "match source", H.265.
  - Stitch on the gaming PC.
- Note authors are typed by the user; nothing is filled in automatically.

---

## 12. One-off scripts used to build run 003 by hand

These lived in a temporary Claude session folder and **will be lost** when that session is deleted. The pipeline re-implements the ones marked "pipeline". The others are described so they can be rewritten.

| Script | What it did | Now |
|---|---|---|
| `trailer.mjs` | List and dump `.insv` trailer records | Pipeline (`lib\insv.mjs`) |
| `yawrate.mjs`, `fit.mjs`, `activity.mjs`, `track.mjs`, `export.mjs` | Gyro yaw rate, X5↔robot fit, walking activity, per-frame track, sync summary | Pipeline |
| `motion.mjs`, `xcorr.mjs`, `acorr.mjs` | Motion signals, front-camera cross-correlation, audio lag | Pipeline (`lib\sync.mjs`) |
| `bodyshift.mjs`, `axis.mjs` | Body tracking; a first body-axis estimate from a nadir view | Pipeline (body tracking); the axis script was replaced by the mount fit |
| `overlay.mjs` | Path on the floor plan | Pipeline |
| `calib.mjs`, `cloud.mjs`, `pack_cloud.mjs` | Mount fit, PCD reading, cloud packing | Pipeline (`lib\calib.mjs`) |
| `build_data.mjs` | Wrote `track.js` | Pipeline (`lib\track.mjs`) |
| `doorlon.mjs` | Measured the red door's image longitude (red pixels near the horizon) against the prediction to fit the heading lag; door at map (3.1, 33.17) | **Not in the pipeline.** The 0.19 s constant came from it. Rewrite it if a new robot or camera setup needs re-fitting. |
| `record_demo.mjs` | Drove the viewer in a browser and recorded the feature demo with the mouse visible | **Not in the pipeline.** Videos are in `extras\`. |
