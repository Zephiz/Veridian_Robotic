# Handoff

Read this first when you switch machines. Newest entries at the top of the log.
Worked on Robot360 before 5 Dec 2026? Read [docs/2026-12-05_reorganisation.md](docs/2026-12-05_reorganisation.md): all paths changed.
Full project context (2 to 5 Dec): [docs/ROBOT360_CONTEXT.md](docs/ROBOT360_CONTEXT.md).
Starting the next work session? Read [docs/NEXT_SESSION_BRIEF.md](docs/NEXT_SESSION_BRIEF.md): context, goal and phased plan.

## Where things are

| What | Where |
|---|---|
| Code, launchers, notes, this file | GitHub `Zephiz/Veridian_Robotic`, cloned to `Desktop\Veridian_Robotic` on each PC |
| Recordings, sessions, viewers, QA reports | Google Drive `My Drive\Sync_Workspace\Robot360_Data\sessions\` |
| Template for new sessions | Google Drive `...\Robot360_Data\sessions\_template\` (README says what goes where) |
| Last camera fit | Google Drive `My Drive\Sync_Workspace\Robot360_Data\camera_mount.json` |

Machines: laptop `laptop-ndv2kjcb` (user `User`), gaming PC `desktop-33f2m8k` (user `hafee`).
Both use Google Drive for desktop in **Mirror files** mode, signed in as the same account.

## Switching machines

1. Before leaving: `git push` in `Desktop\Veridian_Robotic`, and wait until Google Drive says it is up to date.
2. On the other machine: `git pull`, and let Google Drive finish downloading.
3. Don't process the same session on both machines before Drive has caught up.

## Current state

- Status of every phase and item: `docs/NEXT_SESSION_BRIEF.md` section 0. Short version: `Robot360/PROGRESS.txt`.
- Robot360 pipeline: run 003 processes with verdict ok (issues 9a-9d and 9g fixed). Still open from the first test:
  `docs/ROBOT360_CONTEXT.md` section 9e and 9h.
- Built and waiting for real captures (Monday 7 / Tuesday 8 Dec, `docs/MONDAY_RUNBOOK.md`): pose logger, site viewer,
  measuring against tape distances. BIM compare waits on a JKR model.
- Run 003's recordings are inside its session folder; `session.json` uses relative paths.

## Log

- 2026-12-08 (laptop): `process` stitches by itself when `export\` is empty (`lib/stitch.mjs`, 4K at 30 Mbps by default,
  `--stitch 8k|studio`). Checked end to end on a copy of the 7 Dec office route with no export: stitched in 4.3 min (560 MB,
  decode-checked), whole run 14.2 min, sync -0.809 s, start offset 0 frames, mount yaw -84.93 deg, verdict warn (gyro drift
  only, as with Studio). `npm run test:quick` passes. Needs the SDK unzipped on the processing PC (`Desktop\Insta360_SDK` or
  `INSTA360_MEDIASDK`).

- 2026-12-08 (laptop): Phase C checked. MediaSDK 3.2.0 `MediaSDKTest.exe` stitches the X5 .insv and the Wi-Fi .mp4 at 8K on
  the laptop (8.5 min for the 160 s office route, 1.8 GB). The pipeline gives the same sync, start frame and camera fit as
  with Studio's export, and 4K at 30 Mbps (0.56 GB) does too. Results: [docs/SDK_STITCHING.md](docs/SDK_STITCHING.md).
  Not wired into `process` yet.

- 2026-12-05 (cloud): Docs brought up to date with PRs 1-17: CLAUDE.md, READMEs (repo, Robot360, pipeline, viewer,
  site viewer), CHECKLIST.txt, PROGRESS.txt, the brief (new section 0: status of every phase item), the inspection
  plan (status column), BACKLOG (items 1-10 marked done), POSE_LOGGER (merged-branch note removed), PROJECT_SETUP
  (current project instructions), and the viewer's help box (Display menu, rooms, Esc, Ctrl+Enter; the site viewer adds
  PageUp/PageDown and I). The three newest cloud entries moved from the bottom of this log to the top. No behaviour changes.

- 2026-12-05 (cloud): Viewer tried on a public dataset (Holo360D Indoor_016, hand-held 360 + lidar, 3 fps, CC BY-NC: internal only). `tools/public-datasets/`: subset downloader, converter, synthetic self-test (7/7), viewer-check for any session (17/17 on Indoor_016). Viewer fixes from it: frame after a seek was one late (0.33 s at 3 fps), camera height per frame (`T.camZ`, optional), cloud path picks ~6 per second instead of every 5th frame, "4K/8K" labels from the real sizes. run003 suites not re-run (no fixtures in the cloud); the changes leave run003 output unchanged by construction.

- 2026-12-05 (cloud): BIM compare prototype: `robot360 bim import` (web-ifc, IFC2x3/4/4x3) -> data/bim web model; viewer BIM (J): model beside the 360 view locked to the same view, overlay (O), element info, design measuring, model walls on the plan and over the cloud, Align panel (2-3 corner pairs, saved per floor in sites/<site>/bim/<floor>/align.json). Checks: test/bim-run003.mjs 9/9, test/bim-browser.mjs 14/14 (aligned 0.07 deg / 0.7 cm from the truth), viewer-browser 33/35 (the 2 fails also fail on main: stand-in video). Tested with a stand-in lidar video and stand-in office IFC because the fixtures' 360 video could not be copied to the cloud. Waiting on a JKR model. Plan: docs/BIM_COMPARE_PLAN.md.

- 2026-12-05 (cloud): Viewer quick wins (BACKLOG 1-10) done: link to exact view, plan zoom/pan/enlarge with hover pictures, picture / 360 frame / one-page PDF, brightness, double-click to go there, notes assignee + due + filters + printed report, named rooms (per floor in the site viewer), robot cover toggle, full screen and tablet touch, two-row bar that folds, timeline seek preview. Pipeline writes data/thumbs (1 per second) for the previews; serve `--lan` for tablets. Checks: `test/viewer-browser.mjs` 30/30, site-browser 25/25, npm test pass.

- 2026-12-05 (cloud): Capture runbook for Monday 7 Dec (level-3 route, tape distances, level-2 mapping, switch back)
  and Tuesday 8 Dec (level-3 repeat with staged changes), processing on the gaming PC, and an SDK stitching checklist:
  [docs/MONDAY_RUNBOOK.md](docs/MONDAY_RUNBOOK.md) (also a phone page with tick boxes).

- 2026-12-05 (cloud): Pipeline runs on Linux/macOS too: ffmpeg is found with `which` off Windows, and the QA contact
  sheet no longer needs the Windows font. Added `npm test`: `test/smoke-run003.mjs` runs map, sync, track, events, body
  tracking, camera fit, viewer cloud and a decode-checked encode on the run 003 fixtures against their reference
  outputs (12 of 12 pass in the cloud: sync -0.696 s, track 0.4 cm / 0.03 deg, body 0.10 deg, mount yaw -84.47 vs -84.58).
  Run it before and after any refactor. Review of what to simplify: Claude Doc "Robot360 refactoring and simplification review".

- 2026-12-05 (cloud): Inspection layer I1-I3 and I5 built: `robot360 view --site <site>` (`Robot360\Open Site.cmd`). Site page with
  floors and runs by start time, compare at stops (split view, reveal, contact sheet), issues that persist across runs
  (still there / gone / not visible per run, close and reopen with a typed name), printable run report. Tested on run 003
  plus synthetic runs (`test/site-synthetic.mjs`, `test/site-browser.mjs`: 25 of 25). Real check: Monday/Tuesday level-3 runs.

- 2026-12-05 (cloud): Point-cloud view and measuring built (plan items B4, I4, I4b), not yet tried on the gaming PC.
  Viewer: P = point cloud (path, robot, notes; click the path to jump; K = ceiling / all / 1.0-1.5 m slice), D = measure
  two points in the 360 view or the cloud, ±cm shown, saved to `viewer\data\measurements.json` (own file, not notes, so
  it stays clear of the site-issues work). Pipeline writes `viewer\data\cloud_full.las` (every map point, read back);
  `robot360 las <pcd|map|session>` does the same for any map. Run 003 fixtures: LAS matches the PCD to 0.05 mm (laspy);
  browser check `test\measure-check.cjs` passes (corridor 7.17 m ±3 cm, floor-ceiling 2.72 m vs map 2.71 m). Next:
  `--redo cloud` on run 003 on the gaming PC, then tape-check five distances on Monday.

- 2026-12-05 (cloud): Phase B item 1 built, not yet tried on the robot: pose logger `robot360 log` (`Robot360\Pose Logger.cmd`,
  `Robot Check.cmd`), read-only 1007/2 at 10 Hz into `<session>\robot\pose_log.jsonl`; `process` uses it instead of
  the map's poses.txt. Tested on run 003 fixtures with a stand-in log (sync within 1 ms, camera 1.21 m / -84.38 deg as
  reference) and against a test robot. Monday steps and the 2-minute check: `docs/POSE_LOGGER.md`.

- 2026-12-05 13:20 (laptop): Run 003 reprocessed after an interrupted run had emptied its 4K video. Took 8.6 min;
  front-camera copy and body tracking were reused. Verdict still warn. Open issue: the three front-camera
  pictures in the QA report are skipped ("Invalid data found when processing input"); this happened before too.

- 2026-12-05: Drive data folder renamed to `Robot360_Data`.
  New sessions are copied from `sessions\_template`, which has a README in every folder. The viewer template
  (`pipeline\viewer-template\Open 360 Viewer.cmd`) now previews the first recorded session, run 003. READMEs added
  for the repo, `pipeline\` and the viewer template.

- 2026-12-05: Code and data split. Code runs from the GitHub clone; `lib\paths.mjs` finds the
  sessions in `My Drive\Sync_Workspace\Robot360_Data` on whichever PC it runs on. `camera_mount.json`
  moved to the Drive folder. Sync test between laptop and gaming PC passed (files byte for byte,
  push and pull from both).

- 2026-12-05: Moved to a Claude Code project. Added root `CLAUDE.md` (loaded by every thread) and `docs/PROJECT_SETUP.md` (setup steps, project instructions, first message).

- 2026-12-05 18:10 (gaming PC): Phase A done. Run 003 processes (1.2 min, cached steps reused; calib re-ran: yaw -84.38 deg vs -84.73 on the laptop; verdict warn; front-camera QA pictures still skipped, controller.mp4 fails decode = issue 9a). Test fixtures made in Drive `Robot360_Data\fixtures\` (125 MB, README inside): 20 s 4K pano cut, full 2K pano, matching front-camera clip, the .insv metadata trailer (IMU), map folder with poses.txt and full_cloud.pcd, and reference outputs.

- 2026-12-05 18:40 (gaming PC): Phase B item 2 done (issues 9a-9d, 9g). controller.mp4 had two moov boxes from an in-Drive +faststart write; every video step now decode-checks before moving into place. Export start: sound decides, allowing for the 1024-sample AAC delay (ffmpeg 9.1 reads -23 ms, laptop -1.6 ms). Split sync turns merged. Run 003 now verdict ok, all checks pass: export frame 0, front -3.237 s, mount yaw -84.58. Track vs hand-built: 1.4 cm, 0.2 deg heading, view -0.8 deg (mount yaw). Browser checks pass. Fixture references refreshed.

- 2026-12-07 (cloud): Floor plan ruler ends are draggable. Drag either end of a measurement on the plan to where it should be
  (flat move, height kept); the distance updates live on the plan, the list, the 360 view and the point cloud, the moved end is
  marked `plan` (precision widened to the plan's cell) and saved to `measurements.json`; the clicked ends stay in `picked`
  so "reset" in the list puts them back; Esc cancels a drag, a plain click on an end shows it, panning a zoomed plan still works,
  works with a finger on tablets. New check `test/measure-drag-check.mjs` (any session) 18/18 and `viewer-check.mjs` 17/17
  on the public-dataset synthetic session (run 003 fixtures were not reachable from the cloud; run it there next).
- 2026-12-07 16:05 (laptop): The X5 records when told to over its own Wi-Fi (OSC, `lib/x5osc.mjs`, `docs/X5_OSC.md`).
  The 10 s bench test passed: start, stop and download, with sizes matching and a clean decode. Copies are in
  `Robot360_Data\tests\2026-12-07_x5_osc\`. These clips are .mp4 (two 3840x3840 HEVC streams), not .insv, and
  stitching them is not tested yet. Downloads take about 30 s per GB. The wizard has Start/Stop X5 buttons that hop
  the laptop's Wi-Fi to the camera and back; the battery button was tested end to end at 16:09 (10 s round trip, robot reachable after); the first try failed while the X5 Wi-Fi had turned
  itself off. USB from the robot only shows mass storage and keeps dropping, so that route is paused. A robot-side
  controller needs an RTL8821CU USB Wi-Fi dongle on gos (neither gos nor nos has Wi-Fi).
- 2026-12-07 17:30 (laptop, no robot or X5 here): wizard one-button recording. Step 3 **Start all recording** starts
  the on-board pose bag, the robot front and rear cameras (lib/frontcam.mjs) and the X5 over Wi-Fi; step 5 **Stop all
  recording** stops the X5 first, then the cameras and the bag; the single-part buttons are under a fold-out. Collect
  copies the robot camera files (robot copies deleted after the check) and downloads the X5 .mp4 over Wi-Fi when the
  card copy is missing. The pipeline places robot-camera .mkv files on the robot clock from robot\cams.json and the
  viewer shows a rear panel (Front / Rear / Both). Checked offline: 7 Dec run re-processed with the same result;
  the camera copy keeps all frames and their times within 1 ms on the 7 Dec test files (1649 front, 678 rear, both
  decode clean); robot-away messages in the page. Not yet tested with the robot: start, stop, copy, and a full run
  with rear camera. Studio export of the Wi-Fi .mp4 is parked (Hafiz, 7 Dec).
- 2026-12-07 17:45 (laptop, no robot): wizard route run now follows Hafiz's flow (robot at the office door, Start all
  recording, sync turn + route, Stop all recording) and has a connection watch: every 5 s it checks the robot answers
  (TCP 22, no login) and shows "robot connected" / "robot out of range – still recording on the robot" in the top bar.
  Start and Stop refuse in 3 s when the robot does not answer, so a run is never half started or half stopped; while a
  run records, the laptop rejoins the robot Wi-Fi if Windows moved to another network. Tested robot-away only.
- 2026-12-07 18:00 (laptop, no robot): route runs have no sync turns (Hafiz; the X5 is timed on the route's own turns).
  Run the route step has "Start the whole run again": stops all recording, then the operator picks **Redo – delete
  this attempt** (asked to confirm) or **Redo – keep this attempt** (moved to ~/robot360_cams/discarded and
  ~/robot360_bags/discarded on the robot). Only that attempt's bag folder and <cam>_t<epoch>_pNN files are touched
  (both saved in session.json at Start); the X5 clip stays on its card. Shell logic dry-run on fake files (other
  runs' files untouched); robot-away refusal tested; not yet run on the robot.
- 2026-12-07 18:20 (laptop, no robot): Start all recording first checks free space on the robot (~20 MB/min; refuses
  under 1 GB) and reports the X5 card space when the camera gives it; Is it recording? shows the robot space too.
  Redo – delete now also deletes that attempt's X5 clip + .lrv from the card (guarded: never "all"/"video", only
  exact clip URLs; checked gone afterwards). Guard tested offline; neither part tried on the robot or the X5 yet.

- 2026-12-08 10:35 Wizard: X5 pill in the top bar beside the robot pill. Shows the last X5 contact (time, battery, or
  "recording since"), not a live link, since each check takes the laptop off the robot Wi-Fi; click it to check now.
  Tested: not-checked and not-reached states live (X5 SSID visible but the join failed today), connected/recording
  states rendered with test values. Check X5 on step 2 was pushed earlier (917d708).
- 2026-12-08 10:50 Wizard: steps 2-5 of a route run (Robot ready, Start all, Run the route, Stop all) are one step,
  "Record the run": check robot + X5, Start/Stop all, route paused, start over (delete / set aside), one part at a time.
  The 10 s and 5 s stand-stills are gone (mapping run keeps its end turn). A saved place in the old step list is
  moved to the new one. Tested on the page only (layout, old-place move, waiting note); no robot buttons pressed.
- 2026-12-08 11:00 Wizard: two tabs, Route capture and Map a floor. The Level 2 mapping run left the route run list and
  is the Map a floor tab (its existing steps). Each tab keeps its own run, step and session. No new robot map commands:
  the map library and Maps tab wait for the mapping plan (docs/MAPPING_WIZARD_PLAN.md on its branch).
- 2026-12-08 11:15 Wizard review (Hafiz: trim, generalise, anticipate issues). Runs are typed or picked (site, floor, route;
  staged changes is a tick), nothing office-specific built in; the map a floor used is remembered and a different one
  flagged. Step 2: ticks beside their buttons, parts table (Start / Stop / Is it recording? for path, cameras, X5),
  errors fold their details; removed Route paused, Clear ticks, Look again, the second QA button; notes are one box;
  Process and viewer are one step. Guards: Start all asks first if the session is not today, the robot check is
  missing / not passing / over 30 min old, or the X5 was not reached or is under 25%; says so if the X5 alone did not
  start. Processing laptop check (Drive files, ffmpeg, space, code, SDK); one laptop per session (processing.json);
  Drive found on G: etc. too. Tested on the page with robot calls stubbed; nothing sent to the robot.
- 2026-12-08 11:50 Data folder per laptop: Robot360_Data is found in My Drive (home or a drive letter), a shared-folder
  shortcut (G:\.shortcut-targets-by-id\...) or a shared drive. None or several: the wizard asks once (step 1, saved in
  Robot360\data_folder.local.json) and makes no session until then; it never quietly saves into the code folder.
  The page shows where sessions are saved. README: new laptop setup. Tested with a spare drive letter (subst).
  Also: git main ref here was zeroed at 11:23 (crash mid-commit), restored to db906b7 from the reflog; fsck clean.
- 2026-12-08 12:40 (capture laptop): wizard X5 over Bluetooth written (lib/x5ble.py + x5ble.mjs, Python 3.12 + bleak
  installed here): Start/Stop/Is it recording? go over Bluetooth first, Wi-Fi hop as fallback, X5 Wi-Fi switched on
  over Bluetooth before every hop. Only tested without the X5 (not found after ~12 s, falls back). Test with the X5
  waits until Hafiz is back at the office. Also: "Try this" hints under every failed result, from one list of known
  problems (wizard/fixes.js), with safe fix buttons (check again, open a step, start the X5, pick the data folder).
  Page-tested with stubbed robot calls.
- 2026-12-08 13:10 (capture laptop): X5 over Bluetooth tried on the X5: status works (~1 s), Wi-Fi off/on over
  Bluetooth works (hotspot up 12 s after Wi-Fi-on while the link is held). Check X5 now = Bluetooth state, Wi-Fi on
  over Bluetooth, hop for battery and card (14 s, checked twice in a row). Start/stop over Bluetooth not tried yet.
- 2026-12-08 14:10 (capture laptop): today's runs deleted on Hafiz's go-ahead (Drive session 2026-12-08_office_l3_route,
  12 X5 files of 8 Dec, robot bags _route/_2/_3 + logs; maps, 7 Dec and code untouched). New in step 1: "Start today
  fresh" lists today's sessions, robot recordings and X5 clips with sizes and deletes the ticked ones after one confirm
  (checked with a dummy session + a dummy robot folder; X5 listing checked, X5 delete path is the one used above).
- 2026-12-08 15:55 Stitch step has its own button (Hafiz: step 6 of Map a floor had nothing to press; it only had Check export).
  "Stitch the 360 video" runs process-session --only stitch (no map or path needed): progress %, then a decode check of
  every frame, then a green result (file, 3840 x 1920, length, size, time) and a frame, or a red one with Try this: SDK not
  found (lists every folder searched), stitcher failed (last lines), no X5 video, damaged output. Tested on a copy of the 9 s
  7 Dec clip: stitched in 0.3 min, decodes cleanly; SDK-missing and no-X5 cases in the browser; failed stitcher on the CLI.
- 2026-12-08 16:05 Data folder one level too high: the colleague's laptop had Sync_Workspace saved as its data folder, so its
  sessions went to Sync_Workspace\sessions and the session moved into Robot360_Data was "No such session". A data folder
  that holds a Robot360_Data folder now means that one (lib/paths.mjs dataFolderOf; also when set in the wizard). A session
  that is in another data folder is named with where it is and a Try this. Checked: Sync_Workspace setting resolves to
  Robot360_Data\sessions; moved-session message on a test folder.
- 2026-12-08 16:15 SDK lookup follows the laptop's data folder (Hafiz): Tools\Insta360_SDK in the same Sync_Workspace as its
  Robot360_Data comes first (e.g. G:\.shortcut-targets-by-id\<id>\Sync_Workspace), then My Drive, shared-folder shortcuts
  and Shared drives on every drive letter. Checked with a shortcut-style test folder: found there first.
- 2026-12-08 16:10 A failed stitch leaves nothing (Hafiz: colleague's disk filled up mid-stitch). Stitches were already made in
  the local temp folder and moved into export\ only after the decode check; now a failed or damaged one is deleted at once,
  parts of a stopped run are cleared, Stop ends the stitcher (taskkill /T) and deletes the session's parts, and the stitch
  first checks free space (2x the X5 file + 1 GB) with a disk-full Try this. Checked: sparse 2 TB fake file refused, stitcher
  killed mid-way (9 MB part deleted), Stop from the wizard (stitcher gone, part deleted), normal stitch still OK.
- 2026-12-08 16:25 Capture Wizard.cmd also in the Veridian_Robotic folder (next to Update), and "Update & restart" in the
  wizard's top bar: git pull, the server starts again in the same window (exit code 75, the launcher loops), the page reloads
  and says what was updated. Refused while recording, collecting, stitching or processing. A wizard started by an older
  launcher comes back in a new window. Checked: restart in place (new server, same window), refused during a stitch, old-launcher case.
- 2026-12-08 16:35 Process step says in plain words what Process does (Hafiz), shows its 11 stages live (done, running with %,
  to come, and what came out of each), and after it finishes how everything lined up (360 video vs. robot path, export
  first frame, front/rear camera offsets), which stitched video it used and where the viewer is. Checked with the 7 Dec log.
- 2026-12-08 16:45 Jobs run on whichever step is open (Hafiz): Process and Stitch already ran in the wizard server; Collect
  now also goes on in the background (and after a reload) until everything is in. A top-bar pill shows what runs
  (Processing 5/11 · 45%, Stitching 62%, Collecting) and goes to its step on click. Checked: collect kept polling on the
  Process step and stopped when all was in; a real stitch tracked 21%..100% from the Collect step, result there on return.
- 2026-12-08 17:40 Floor path swung on every turn (Hafiz, route 2): the X5 gyro clock counts from frames the video does
  not keep, so on route 2 it ran 0.89 s ahead of the picture and heading, position and the robot-clock cameras were late.
  process-session now measures that per run (gyroLag in lib/track.mjs: gyro turning vs the robot body turning in the
  picture; body tracking moved to step 7, before the cameras) instead of the fixed 0.19 s heading shift. Route 2
  reprocessed: image-vs-map direction within 6.6 deg on 95% of frames (was 29, worst 46 -> 11); front camera check
  agrees within 0.13 s (was 1.00), rear 0.29 s (was 1.21). Run 003 measures 0.164 s (hand fit 0.19), smoke test check added.
