# How Robot360 works (8 Dec 2026)

The technical picture: where things live, what a session holds, how the recordings are lined up and what comes out.
How to run it: [Robot360/README.txt](../Robot360/README.txt). The robot and camera side: [HARDWARE.md](HARDWARE.md).

## The flow

```
Capture laptop (Capture Wizard, on the robot Wi-Fi)
  robot check -> session -> Start all recording -> operator runs the route on the controller -> Stop all recording
  -> Collect: map + on-board path recording + robot cameras (from the NOS), X5 clip (Bluetooth/Wi-Fi or card)
        |  session folder in Google Drive (Sync_Workspace\Robot360_Data\sessions\<date>_<name>)
        v
Any laptop with Drive, ffmpeg and this code (Capture Wizard, or robot360 process)
  Stitch (Insta360 MediaSDK, 4K) -> Process (11 stages) -> viewer\ + qa\report.html -> site rebuilt
        |
        v
360 viewer (one run) / site viewer (every run of a route: compare at stops, issues, reports)
```

Nothing on the robot side needs internet. Drive uploads the session once the laptop is back on a network with internet.

## Code and data

- **Code:** this repo, cloned to `Desktop\Veridian_Robotic` on each laptop (never inside Google Drive). Update with
  **Update & restart** in the wizard or `Update (git pull).cmd`.
- **Data folder** (`lib/paths.mjs`): `ROBOT360_DATA` if set; else the folder picked in the wizard on this laptop
  (`Robot360\data_folder.local.json`, not in git); else the one `Robot360_Data` found in Google Drive: `My Drive`
  in the home folder or on a drive letter, a shared-folder shortcut (`G:\.shortcut-targets-by-id\<id>\`) or a shared
  drive, each looked in for `Sync_Workspace\Robot360_Data`. None or several found: the wizard asks once. A folder picked
  one level too high (`Sync_Workspace`) means the `Robot360_Data` inside it.
- The data folder holds `sessions\` (`_template\` is copied for new sessions; names starting with `_` are skipped),
  `sites\`, `maps\` (the map library, below), `camera_mount.json` (last good camera fit, the start for the next one; the copy in git is only the first
  seed), `fixtures\` (test data), `tests\` (evidence from one-off tests) and `feedback\` (what people sent with the
  Feedback button and the answers: `robot360 feedback`, `viewer-template/feedback-store.mjs`).
- **Insta360 SDK** (licensed, never in git, never in `Robot360_Data`): in the shared Drive folder
  `Sync_Workspace\Tools\Insta360_SDK`. See [Stitching](#stitching).

## A session folder

```
<date>_<name>\
  session.json   name, site / floor / route (puts the run in a site), "inputs" may point at files elsewhere,
                 "stitch": "8k" for full size; run state the wizard saves (bag folder, camera file stem)
  robot\         map folder (map-YYYYMMDD-HHMMSS, with .sessions\ for a mapping run), the on-board recording
                 (<session>\*.db3), cams.json (robot-camera clock), older runs: pose_log*.jsonl
  x5\            VID_..._00_NNN.insv (or .mp4 from a Wi-Fi start) and LRV_..._01_NNN.lrv: originals, never changed
  frontcam\      front camera .mkv recorded on the robot (older runs: the controller's .mp4)
  rearcam\       rear camera .mkv
  export\        the stitched 360 .mp4 (made by Stitch, or a Studio export, which is always used as it is)
  viewer\        the finished viewer: Open 360 Viewer.cmd, data\, media\. Copy this folder to share it.
  qa\            report.html, path.png, align_*.jpg (camera fit overlays), contact sheets
  work\          in-between files, steps.json (the step cache), log.txt. Can be deleted; slow steps are then redone.
```

## Stitching

`lib/stitch.mjs`, run by the wizard's Stitch step (`process-session --only stitch`) or at the start of Process when
`export\` is empty. It runs the SDK's ready-made command-line stitcher `bin\MediaSDKTest.exe`.

- **Size:** 4K (3840 x 1920) at 30 Mbps by default (Hafiz, 8 Dec: 4K detail is enough). `--stitch 8k` or
  session.json `"stitch": "8k"` for 7680 x 3840 (H.265: H.264 hardware encoding stops at 4096 px). FlowState on.
- **Where the SDK is found** (first hit wins): `INSTA360_MEDIASDK`; the unzipped SDK in `Tools\Insta360_SDK` of the
  same Sync_Workspace as this laptop's data folder, then of every My Drive, shortcut and shared drive on any drive
  letter (run in place from Drive); `Insta360_SDK` on this PC's Desktop; last, a still-zipped copy in that Drive folder,
  unzipped once into `%LOCALAPPDATA%\Robot360\Insta360_SDK\`. If Windows cannot load it from Drive, make the folder
  available offline (the wizard's Try this says so).
- **Safety:** free space is checked first (2x the X5 file + 1 GB). The output is written in the local temp folder,
  decode-checked frame by frame, and only then moved into `export\`. A failed or stopped stitch leaves nothing behind.
- **Fallback:** `--stitch studio` (or no SDK found) prints Insta360 Studio's settings and waits for an export:
  don't trim the start, FlowState on, Tilt Recovery off, 360 Video 4K or larger, frame rate "match source".
- Test that chose this path (8K and 4K against Studio through the whole pipeline): [design/SDK_STITCHING.md](design/SDK_STITCHING.md).

## Process: the 11 stages

`process-session.mjs`, shown live in the wizard's Process step. Slow steps are cached in `work\steps.json` by input
file name, size and time, so a re-run only redoes what changed; `--redo all|stitch,transcode,front,body,calib,cloud`
forces steps. Every encode is decode-checked, and outputs are written to the temp folder (`robot360_part` in Windows'
temp folder on C:, or in the folder set with **Change temp folder** in the Process step, e.g. `D:\Robot360_temp`;
`ROBOT360_WORK` overrides; saved per laptop in `Robot360\data_folder.local.json`) and moved into place only when complete.
The check before Process measures free space on each drive it writes to (`lib/space.mjs`): the temp folder (the stitch
needs 2x the X5 file + 1 GB, about 3 GB after it) and the session folder (results, about 2x the X5 file + 2 GB), added up
when both are on one drive. A session on Google Drive streaming (G:) is not this laptop's disk: its results wait in
Drive's local cache (on C: unless moved in Drive's settings, Preferences, gear, Local cached files directory), so that
row warns but doesn't stop Process.

1. **Finding the recordings.** Map folder, X5 clip and LRV, export, robot cameras, the path source.
   The robot's path: the on-board recording (`lib/bag.mjs`, `/ODOM`, robot clock) wins; older sessions' laptop pose
   logs (`lib/poselog.mjs`) are used otherwise; a mapping run without either uses the map's `poses.txt` (`lib/map.mjs`).
   A source is only used if its time span overlaps the X5 recording.
2. **Reading the robot map and path.** Occupancy grid and lidar cloud, and the robot path from the on-board recording (`node:sqlite`: Node 22.13+, or 22.5-22.12 with `--experimental-sqlite`, done by itself); checks the path lies on open floor; draws `qa\path.png`.
3. **Syncing the X5 to the robot.** See [Timing](#timing).
4. **Getting the stitched 360 export.** Stitches first if `export\` is empty.
   Then a route run is **cut to the route** (`lib/cut.mjs`): the viewer keeps from 1 s before the robot reaches
   point 1 (its walk to point 1 is left out, Hafiz 12 Dec) to 5 s after the last point, to the millisecond, from the
   wizard's navigation log (`robot\navstate.jsonl`) when there is one. The robot's Time field is its local time with no
   zone; its zone comes from the laptop time logged beside it, so processing on a computer in another zone gives the
   same cut. Without the log: 3 s before the robot sets off to 5 s after it stops, from the robot's planner path in the on-board recording (`/local_path`, published only while the robot
   navigates, so a walk back by hand after the route is left out; 9 Dec run), else from the robot's movement. Only the 4K copy is cut; the export and the originals stay
   whole, and `viewer.json` `masterFrame0` maps paused full-size stills back to the export. `--no-cut` (or
   session.json `"cut": false`) keeps everything; mapping runs are never cut.
   Every output is put in place with `lib/safemove.mjs`: the old file stays until the new one is complete beside it,
   and Google Drive's "busy" refusals (EPERM/EBUSY/EACCES) are tried again for 30 s (11 Dec a reprocess lost
   `pano_4k.mp4` that way). If Drive still refuses, the old file stays and the error says to close this run's viewers.
5. **Making the 4K playback copy** for the viewer (decode-checked), plus one small picture per second for the
   timeline and floor-plan hover previews (`viewer\data\thumbs`).
6. **Checking the export starts at the first recorded frame.** Picture motion against the LRV, and sound against the
   `.insv` (allowing for the 1024-sample AAC delay). A trimmed start is corrected.
7. **Tracking which way the robot faces in every frame.** The robot body at the bottom of every 360 frame gives
   robot-forward (`lib/bodyshift.mjs`); the per-run gyro offset is measured from it (see [Timing](#timing)).
8. **Syncing the front camera** (and rear). Robot-camera `.mkv` files carry robot-clock times (`robot\cams.json`),
   checked against movement. An older controller recording is matched by movement over the whole run, then start,
   middle and end for drift.
9. **Building the robot track.** Per-frame position and heading (`lib/track.mjs`); turns on the spot are found.
10. **Fitting the camera position to the lidar map.** Height, offsets and direction of the camera on the robot, by
    matching lidar edges with picture edges in 12 frames (`lib/calib.mjs`; overlays in `qa\align_*.jpg`). Packs the
    cloud for the viewer (3 cm grid) and writes every map point to `viewer\data\cloud_full.las` (read back to check).
    The search starts from the last good fit (`camera_mount.json`), so a moved mast is found by the next run; check
    "Camera height" in the QA report. The viewer's Display menu can still set the height by hand per run
    (`viewer\data\camera.json`); the site viewer uses it too.
    The camera direction (robot-forward + heading) wobbles with each step; when this run's stitch holds the picture
    still in the building it is smoothed over 1 s (`lib/track.mjs` steadyCameraDirection, measured per run; a stitch
    that turns the picture with the robot is left as it is), so 360 clicks don't move with each step.
    Then the heading is lined up with the map twice, both measured on this run's own frames, never a fixed number:
    the heading check (every 0.5 s, lidar depth edges at 1024 px, +-8 deg; "Heading matches the map") and, once the
    edges for Snap to edges are found (`viewer\data\edges.json`), the edge alignment (`lib/edgealign.mjs`, 9 Dec):
    corners, door frames and wall-floor / ceiling lines drawn into every 15th frame at 2048 px and slid sideways
    +-4 deg to where the picture shows them; clear matches are blended over +-2 s and added to the heading. The log
    and the QA check "Picture lined up with the building edges" give the correction found for the run;
    `qa\edge_align_before.jpg` / `_after.jpg` show it on one frame. On run 003 (real video 25-45 s) the heading
    error left on frames the fit never saw went from 0.56 deg median after the heading check to 0.17 deg.
11. **Writing the viewer and the QA report.** `viewer\` from `pipeline\viewer-template\`, `qa\report.html` with a
    verdict (ok / warn / fail). If session.json names a site, the site is rebuilt. Notes in `viewer\data` are kept.

## Timing

Clocks are never set and never trusted on their own; every offset is measured from the recordings.

- **X5 to robot.** The X5 gyro is read from the `.insv` trailer (`lib/insv.mjs`: record 0x3 = IMU at about 1 kHz,
  record 0x4 = frame exposure times). Yaw rate about gravity is compared with the robot's yaw change between
  consecutive path samples, searched over the whole recording, and the gyro scale is fitted (`lib/sync.mjs`). A route
  run is timed on the route's own turns, so it needs no sync turns; a mapping run keeps one turn on the spot at the end.
  The QA report shows the offset and how well the next-best offset fits.
- **Gyro clock against the video, per run** (`gyroLag`, 8 Dec). The X5 logs frame times for frames the video does not
  keep, so its gyro clock runs ahead of the picture by a different amount each run (route 2: 0.89 s; run 003:
  0.16 s). It is measured by matching the gyro's turning with the robot body turning in the picture. Without it the
  floor path swings on every turn.
- **Export to X5 frames.** Export frame N = X5 frame N when the start is not trimmed; checked in stage 6.
- **Robot cameras.** Stamped with the NOS clock as frames arrive: robot clock = `first_frame_epoch` + frame time. The
  on-board path recording uses the same clock, so they line up directly. Details: [HARDWARE.md](HARDWARE.md#timing).
- **Per-frame track.** Heading = X5 gyro yaw, drift-corrected to the robot's yaw; position = robot poses interpolated by
  walking activity (from the accelerometer), not linearly in time.

## Camera model

- Map frame = occupancy-grid frame; heading counter-clockwise from map +x; lidar origin at z = 0.
- Robot forward in the 360 picture (`fwd`) is measured every frame from the robot body at the bottom of the picture,
  because the stitched picture's yaw moves relative to the robot.
- Camera position = robot (x, y) + R(heading)·(dfwd, dleft), height cz. Image longitude of a world azimuth `az`:
  `lon = fwd + (heading - az) + dyaw`. The fit puts the whole yaw in `mountYaw` (about -84 to -85 deg on our mast).
- Reference numbers (run 003, 5 Dec): camera 1.21 m above the floor, 0.06 m ahead and 0.05 m right of the lidar.

## Outputs

- `viewer\`: `index.html` and scripts from the template, `data\track.js` (per-frame track), `data\viewer.json`
  (which export, sizes), `data\cloud.bin` / `cloud_full.las`, `data\thumbs\`, `media\pano_4k.mp4` and
  `media\controller.mp4` (the front camera; the name is left over from the controller recording), notes
  (`annotations.json`, `snapshots\`), `measurements.json`, `rooms.json`. Served by `viewer-template\serve.mjs`
  (range requests for seeking, full-size stills, notes API). Keys and tools: [viewer README](../Robot360/pipeline/viewer-template/README.txt).
- `qa\report.html`: every check with its numbers and pictures.
- `Robot360_Data\sites\<site>\`: built from the sessions that name the site (`lib/site.mjs`): `site.json`,
  `issues.json`, `reports\`, `snapshots\`, `bim\<floor>\`. Served by `site-viewer\serve.mjs`
  ([site viewer README](../Robot360/pipeline/site-viewer/README.txt)).
- `Robot360_Data\maps\<site>\<floor>\` (`lib/maplib.mjs`, `robot360 maps`): every robot map of that floor as the
  robot's own folder (`<site>-<floor>-<date>-<time>`, hidden `.sessions` included) plus our `map.json` (site, floor,
  session, grid size, point count, every file's size and SHA-256). Saved by the wizard's Collect step after a mapping
  run; never written over (same files: nothing written; different files under the same name: refused). `floor.json`:
  the map route runs on that floor use, every map, map-to-map alignments (turn and shift from an older map into a
  newer one, with an overlay picture `align_<old>__<new>.png`; only accepted ones count), history; the previous
  version is kept as `floor.bak.json`.

## Tests

`npm test` (about 3 min) / `npm run test:quick` (about 10 s) run the processing steps on the run 003 fixtures
(`Robot360_Data\fixtures\run003`, or `ROBOT360_FIXTURES`; a mapping run) against reference outputs. `npm test` also
runs the route-run steps on `fixtures\route2` (or `ROBOT360_FIXTURES_ROUTE2`; 8 Dec route run, `test/smoke-route2.mjs`):
on-board path, X5 sync, export start, gyro lag, robot-clock cameras, track; and the cut to the route
(`test/cut-route2.mjs`). Browser checks (Playwright) for
the viewer, site viewer, BIM and measuring: [pipeline README](../Robot360/pipeline/README.txt).
