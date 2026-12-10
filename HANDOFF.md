# Handoff

Dated log of every change, newest first. Add one line (or a short paragraph) when a phase or piece of work ends:
date, time, machine, what changed, and the evidence. Where things are and how they work: [README.md](README.md),
[docs/STATUS.md](docs/STATUS.md), [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md). Entries from 2 to 6 Dec:
[docs/archive/HANDOFF_2-6_Dec.md](docs/archive/HANDOFF_2-6_Dec.md).

Machines: capture laptop `laptop-ndv2kjcb` (user `User`), gaming PC `desktop-33f2m8k` (user `hafee`); colleagues'
laptops run the wizard too. Code moves through git (`Update (git pull).cmd` or Update & restart in the wizard), data
through Google Drive. Don't process one session on two laptops at once (the wizard's `processing.json` guards it).

## Log
- 2026-12-09 08:40 (gaming PC): Real-data checks of #42-#45 on run 003 and the office L3 run. `test:quick` passes;
  `viewer-browser.mjs` 38/38 after a fix (the room naming bar widened the plan panel, so the plan moved under the mouse
  while drawing a room and the closing double-click missed); `measure-check.cjs` 8/8, `measure-drag-check.mjs` 13/13,
  `viewer-shot.mjs --tablet --cloud` 8/8; `site-browser.mjs` 25/25 after `site-synthetic.mjs` learnt to pin 3
  SYNTHETIC notes when no `--notes` is given (the long-standing "imported issues listed" failure); `compare-browser.mjs`
  22/22; `test:lan --site-data` 24/24 with the real Windows Firewall: this PC's Ethernet is set to Public with no
  Node.js rule, so the advice now says to make the network Private first (ticking "Private networks" alone left it
  blocked). Office L3 run (`2026-12-08_office_l3_route_2`) reprocessed: verdict warn (same 3 warnings: body tracking
  0.93, rear camera +0.25 s, gyro drift 3.68 deg rms), media decode cleanly, `viewer-shot` 8/8 with its notes, rooms
  and measurements kept. Playwright is not in package.json: on a new PC `npm install --no-save playwright` and
  `npx playwright install chromium` first.

- 2026-12-09 (cloud): Feedback button (Hafiz: report problems, ideas and questions from the screen, for us now and
  JKR later). In the 360 viewer (play bar), site page, compare page, a site run's viewer and the wizard: the screen is
  drawn into a picture (own DOM painter, WebGL redrawn in the same frame), drag a box (or whole screen), pick problem /
  idea / question, note, optional typed name, Send. Saved to `Robot360_Data/feedback/<id>.json` + `.jpg` (run, video
  time, mode, view, `#view=` link, browser, window, region, code commit, host) by `viewer-template/feedback-store.mjs`,
  over the LAN too; answers are `<id>.reply.json` (fixed, improved, explained, duplicate, hard-to-find, minimal,
  too-big) and show under "Sent earlier". `robot360 feedback list|show|answer|reopen`, /feedback skill, CLAUDE.md
  line, and the SessionStart hook says how many are open. Evidence on the Holo360D synthetic session and a 2-run
  synthetic site: `test/feedback-store.mjs` 22/22, `test/feedback-browser.mjs` 25/25 (picture vs real screenshot mean
  difference 0.3/255; cloud not blank; phone, tablet, site, run, wizard), `compare-browser.mjs` 22/22,
  `viewer-shot.mjs` 10/10, `test:lan` 17/17, `test:hooks` 60/60. `test:quick` not run: no fixtures in this thread.

- 2026-12-09 (cloud): Viewers open to the local network by default (Hafiz: others on the same Wi-Fi should see them
  with nothing to switch on). The 360 viewer, the site viewer and every launcher (Open 360 Viewer.cmd, Open Site.cmd,
  robot360 view, the wizard's buttons) listen on the network; `--local-only` / ROBOT360_LOCAL_ONLY=1 keeps one to the
  PC (`--lan` no longer needed). The link is printed with a console QR code, shown in the viewer (Share > Open on a
  phone or tablet, this moment's link), the site viewer ("On a phone") and the wizard (box with QR after Open 360
  viewer / Open site; it also refreshes viewers processed before this so they share too). New
  `viewer-template/lan.mjs` (addresses, /api/share, read-only Windows Firewall check that says what blocks others),
  `qr.js` (own QR encoder, no dependency; decoded with jsqr at every length 1-400). Fixed on the way: the rail's Share
  and Display menus were clipped on desktop and tablet since the rail scrolls (PR #40). Operator guide SHARING has the
  firewall first-run prompt and fixes. Checks: `test/lan-share.mjs` 23/23 (with the synthetic site), compare-browser
  22/22, screenshots in project files lan-share/. Firewall check not yet tried on a Windows PC.
- 2026-12-08 19:30 (cloud): Map a floor refreshed with what route capture taught (Hafiz: remove what no longer applies,
  bring over the route-capture lessons). One "Record the mapping run" step (Start/Stop all = robot cameras + X5, no
  path recording; drmap commands to copy; start over; guards and connection watch), the 5 s stand-still timer and the
  ShareMe front camera gone. Collect copies the newest `<site>-<floor>-*` robot map once mapping has stopped and saves
  it in the new map library `Robot360_Data\maps\<site>\<floor>\` (lib/maplib.mjs: checked, SHA-256, never written
  over; floor.json = map in use, backup kept). New step "Save the map": use it for the floor, and after a re-map line
  the older map up with the new one (FFT correlation over turns + ICP on the walls, overlay to accept). Route capture
  takes the floor's map from the library. `robot360 maps list|save|import|use|align|accept`. Plan rewritten as built:
  docs/design/MAPPING_WIZARD_PLAN.md (replaces PR 19). Checked: test/maps-synthetic.mjs 13/13 (alignment within
  0.02 deg / 3 cm on a turned, moved, partly changed synthetic floor, 9 s); the wizard page on a temp data folder
  (steps, save, line up, accept, use; no robot calls); `npm run test:hooks`. Not tried on the robot or on real maps;
  the site build does not use alignments yet.
- 2026-12-08 18:50 (gaming PC): Route-run test fixture and template READMEs (Hafiz: cleanup Q4, Q5). New Drive
  `Robot360_Data\fixtures\route2\` (318 MB, copies only; README.md there): route 2 of 8 Dec with its map (no
  lidar_cloud/.blocks), on-board `.db3`, cams.json, front/rear `.mkv`, `.insv` trailer (readImu identical to the original,
  106,992 samples), LRV, a 20 s stream-copy cut of the export (frames 144-623, framemd5-checked) and a 2K full copy
  (2,530 frames, decodes cleanly), plus the reference outputs. SHA-256 of the 14 originals unchanged before/after.
  New `test/smoke-route2.mjs` (15 checks: on-board path, X5 sync +0.306 s, export start, body tracking, gyroLag 0.891 s,
  front +4.921 / rear +4.814 s on the robot clock, track 0.4 cm rms, events), in `npm test`. Drive
  `sessions\_template\` READMEs now describe the wizard's Collect step and SDK stitching; new `rearcam\README.txt`.

- 2026-12-08 (cloud): Cleanup (Hafiz's go-ahead on docs/CLEANUP_PLAN.md Q1-Q4). New current docs: README.md (front
  page), Robot360/README.txt (operator guide, CHECKLIST.txt merged in), docs/STATUS.md, docs/HOW_IT_WORKS.md,
  docs/HARDWARE.md (ROBOT_CAMS.md and X5_OSC.md merged in); plans moved to docs/design/, the 2-7 Dec docs to
  docs/archive/ (brief, context, Monday runbook, pose logger, reorganisation, X5 Wi-Fi options, project setup, this
  log's 2-6 Dec entries); PROGRESS.txt removed. Code: `robot360 check` (robot-check.mjs) replaces `robot360 log --check`;
  the laptop pose logger, Pose Logger.cmd, Robot Check.cmd, New Session.cmd and tools/track-compare removed; the
  wizard's Process stage labels 7 and 8 were swapped against process-session (fixed); `npm run wizard` / `check`.
  Old sessions' pose_log.jsonl are still read. Checked: robot360 check against test/fake-robot.mjs PASS.
- 2026-12-08 17:40 Floor path swung on every turn (Hafiz, route 2): the X5 gyro clock counts from frames the video does
  not keep, so on route 2 it ran 0.89 s ahead of the picture and heading, position and the robot-clock cameras were late.
  process-session now measures that per run (gyroLag in lib/track.mjs: gyro turning vs the robot body turning in the
  picture; body tracking moved to step 7, before the cameras) instead of the fixed 0.19 s heading shift. Route 2
  reprocessed: image-vs-map direction within 6.6 deg on 95% of frames (was 29, worst 46 -> 11); front camera check
  agrees within 0.13 s (was 1.00), rear 0.29 s (was 1.21). Run 003 measures 0.164 s (hand fit 0.19), smoke test check added.
- 2026-12-08 16:45 Jobs run on whichever step is open (Hafiz): Process and Stitch already ran in the wizard server; Collect
  now also goes on in the background (and after a reload) until everything is in. A top-bar pill shows what runs
  (Processing 5/11 · 45%, Stitching 62%, Collecting) and goes to its step on click. Checked: collect kept polling on the
  Process step and stopped when all was in; a real stitch tracked 21%..100% from the Collect step, result there on return.
- 2026-12-08 16:35 Process step says in plain words what Process does (Hafiz), shows its 11 stages live (done, running with %,
  to come, and what came out of each), and after it finishes how everything lined up (360 video vs. robot path, export
  first frame, front/rear camera offsets), which stitched video it used and where the viewer is. Checked with the 7 Dec log.
- 2026-12-08 16:25 Capture Wizard.cmd also in the Veridian_Robotic folder (next to Update), and "Update & restart" in the
  wizard's top bar: git pull, the server starts again in the same window (exit code 75, the launcher loops), the page reloads
  and says what was updated. Refused while recording, collecting, stitching or processing. A wizard started by an older
  launcher comes back in a new window. Checked: restart in place (new server, same window), refused during a stitch, old-launcher case.
- 2026-12-08 16:15 SDK lookup follows the laptop's data folder (Hafiz): Tools\Insta360_SDK in the same Sync_Workspace as its
  Robot360_Data comes first (e.g. G:\.shortcut-targets-by-id\<id>\Sync_Workspace), then My Drive, shared-folder shortcuts
  and Shared drives on every drive letter. Checked with a shortcut-style test folder: found there first.
- 2026-12-08 16:10 A failed stitch leaves nothing (Hafiz: colleague's disk filled up mid-stitch). Stitches were already made in
  the local temp folder and moved into export\ only after the decode check; now a failed or damaged one is deleted at once,
  parts of a stopped run are cleared, Stop ends the stitcher (taskkill /T) and deletes the session's parts, and the stitch
  first checks free space (2x the X5 file + 1 GB) with a disk-full Try this. Checked: sparse 2 TB fake file refused, stitcher
  killed mid-way (9 MB part deleted), Stop from the wizard (stitcher gone, part deleted), normal stitch still OK.
- 2026-12-08 16:05 Data folder one level too high: the colleague's laptop had Sync_Workspace saved as its data folder, so its
  sessions went to Sync_Workspace\sessions and the session moved into Robot360_Data was "No such session". A data folder
  that holds a Robot360_Data folder now means that one (lib/paths.mjs dataFolderOf; also when set in the wizard). A session
  that is in another data folder is named with where it is and a Try this. Checked: Sync_Workspace setting resolves to
  Robot360_Data\sessions; moved-session message on a test folder.
- 2026-12-08 15:55 Stitch step has its own button (Hafiz: step 6 of Map a floor had nothing to press; it only had Check export).
  "Stitch the 360 video" runs process-session --only stitch (no map or path needed): progress %, then a decode check of
  every frame, then a green result (file, 3840 x 1920, length, size, time) and a frame, or a red one with Try this: SDK not
  found (lists every folder searched), stitcher failed (last lines), no X5 video, damaged output. Tested on a copy of the 9 s
  7 Dec clip: stitched in 0.3 min, decodes cleanly; SDK-missing and no-X5 cases in the browser; failed stitcher on the CLI.
- 2026-12-08 14:10 (capture laptop): today's runs deleted on Hafiz's go-ahead (Drive session 2026-12-08_office_l3_route,
  12 X5 files of 8 Dec, robot bags _route/_2/_3 + logs; maps, 7 Dec and code untouched). New in step 1: "Start today
  fresh" lists today's sessions, robot recordings and X5 clips with sizes and deletes the ticked ones after one confirm
  (checked with a dummy session + a dummy robot folder; X5 listing checked, X5 delete path is the one used above).
- 2026-12-08 13:10 (capture laptop): X5 over Bluetooth tried on the X5: status works (~1 s), Wi-Fi off/on over
  Bluetooth works (hotspot up 12 s after Wi-Fi-on while the link is held). Check X5 now = Bluetooth state, Wi-Fi on
  over Bluetooth, hop for battery and card (14 s, checked twice in a row). Start/stop over Bluetooth not tried yet.
- 2026-12-08 12:40 (capture laptop): wizard X5 over Bluetooth written (lib/x5ble.py + x5ble.mjs, Python 3.12 + bleak
  installed here): Start/Stop/Is it recording? go over Bluetooth first, Wi-Fi hop as fallback, X5 Wi-Fi switched on
  over Bluetooth before every hop. Only tested without the X5 (not found after ~12 s, falls back). Test with the X5
  waits until Hafiz is back at the office. Also: "Try this" hints under every failed result, from one list of known
  problems (wizard/fixes.js), with safe fix buttons (check again, open a step, start the X5, pick the data folder).
  Page-tested with stubbed robot calls.
- 2026-12-08 11:50 Data folder per laptop: Robot360_Data is found in My Drive (home or a drive letter), a shared-folder
  shortcut (G:\.shortcut-targets-by-id\...) or a shared drive. None or several: the wizard asks once (step 1, saved in
  Robot360\data_folder.local.json) and makes no session until then; it never quietly saves into the code folder.
  The page shows where sessions are saved. README: new laptop setup. Tested with a spare drive letter (subst).
  Also: git main ref here was zeroed at 11:23 (crash mid-commit), restored to db906b7 from the reflog; fsck clean.
- 2026-12-08 11:15 Wizard review (Hafiz: trim, generalise, anticipate issues). Runs are typed or picked (site, floor, route;
  staged changes is a tick), nothing office-specific built in; the map a floor used is remembered and a different one
  flagged. Step 2: ticks beside their buttons, parts table (Start / Stop / Is it recording? for path, cameras, X5),
  errors fold their details; removed Route paused, Clear ticks, Look again, the second QA button; notes are one box;
  Process and viewer are one step. Guards: Start all asks first if the session is not today, the robot check is
  missing / not passing / over 30 min old, or the X5 was not reached or is under 25%; says so if the X5 alone did not
  start. Processing laptop check (Drive files, ffmpeg, space, code, SDK); one laptop per session (processing.json);
  Drive found on G: etc. too. Tested on the page with robot calls stubbed; nothing sent to the robot.
- 2026-12-08 11:00 Wizard: two tabs, Route capture and Map a floor. The Level 2 mapping run left the route run list and
  is the Map a floor tab (its existing steps). Each tab keeps its own run, step and session. No new robot map commands:
  the map library and Maps tab wait for the mapping plan (docs/MAPPING_WIZARD_PLAN.md on its branch).
- 2026-12-08 10:50 Wizard: steps 2-5 of a route run (Robot ready, Start all, Run the route, Stop all) are one step,
  "Record the run": check robot + X5, Start/Stop all, route paused, start over (delete / set aside), one part at a time.
  The 10 s and 5 s stand-stills are gone (mapping run keeps its end turn). A saved place in the old step list is
  moved to the new one. Tested on the page only (layout, old-place move, waiting note); no robot buttons pressed.
- 2026-12-08 10:35 Wizard: X5 pill in the top bar beside the robot pill. Shows the last X5 contact (time, battery, or
  "recording since"), not a live link, since each check takes the laptop off the robot Wi-Fi; click it to check now.
  Tested: not-checked and not-reached states live (X5 SSID visible but the join failed today), connected/recording
  states rendered with test values. Check X5 on step 2 was pushed earlier (917d708).
- 2026-12-08 (laptop): `process` stitches by itself when `export\` is empty (`lib/stitch.mjs`, 4K at 30 Mbps by default,
  `--stitch 8k|studio`). Checked end to end on a copy of the 7 Dec office route with no export: stitched in 4.3 min (560 MB,
  decode-checked), whole run 14.2 min, sync -0.809 s, start offset 0 frames, mount yaw -84.93 deg, verdict warn (gyro drift
  only, as with Studio). `npm run test:quick` passes. Needs the SDK unzipped on the processing PC (`Desktop\Insta360_SDK` or
  `INSTA360_MEDIASDK`).
- 2026-12-08 (laptop): Phase C checked. MediaSDK 3.2.0 `MediaSDKTest.exe` stitches the X5 .insv and the Wi-Fi .mp4 at 8K on
  the laptop (8.5 min for the 160 s office route, 1.8 GB). The pipeline gives the same sync, start frame and camera fit as
  with Studio's export, and 4K at 30 Mbps (0.56 GB) does too. Results: [docs/SDK_STITCHING.md](docs/design/SDK_STITCHING.md).
  Not wired into `process` yet.
- 2026-12-07 18:20 (laptop, no robot): Start all recording first checks free space on the robot (~20 MB/min; refuses
  under 1 GB) and reports the X5 card space when the camera gives it; Is it recording? shows the robot space too.
  Redo – delete now also deletes that attempt's X5 clip + .lrv from the card (guarded: never "all"/"video", only
  exact clip URLs; checked gone afterwards). Guard tested offline; neither part tried on the robot or the X5 yet.
- 2026-12-07 18:00 (laptop, no robot): route runs have no sync turns (Hafiz; the X5 is timed on the route's own turns).
  Run the route step has "Start the whole run again": stops all recording, then the operator picks **Redo – delete
  this attempt** (asked to confirm) or **Redo – keep this attempt** (moved to ~/robot360_cams/discarded and
  ~/robot360_bags/discarded on the robot). Only that attempt's bag folder and <cam>_t<epoch>_pNN files are touched
  (both saved in session.json at Start); the X5 clip stays on its card. Shell logic dry-run on fake files (other
  runs' files untouched); robot-away refusal tested; not yet run on the robot.
- 2026-12-07 17:45 (laptop, no robot): wizard route run now follows Hafiz's flow (robot at the office door, Start all
  recording, sync turn + route, Stop all recording) and has a connection watch: every 5 s it checks the robot answers
  (TCP 22, no login) and shows "robot connected" / "robot out of range – still recording on the robot" in the top bar.
  Start and Stop refuse in 3 s when the robot does not answer, so a run is never half started or half stopped; while a
  run records, the laptop rejoins the robot Wi-Fi if Windows moved to another network. Tested robot-away only.
- 2026-12-07 17:30 (laptop, no robot or X5 here): wizard one-button recording. Step 3 **Start all recording** starts
  the on-board pose bag, the robot front and rear cameras (lib/frontcam.mjs) and the X5 over Wi-Fi; step 5 **Stop all
  recording** stops the X5 first, then the cameras and the bag; the single-part buttons are under a fold-out. Collect
  copies the robot camera files (robot copies deleted after the check) and downloads the X5 .mp4 over Wi-Fi when the
  card copy is missing. The pipeline places robot-camera .mkv files on the robot clock from robot\cams.json and the
  viewer shows a rear panel (Front / Rear / Both). Checked offline: 7 Dec run re-processed with the same result;
  the camera copy keeps all frames and their times within 1 ms on the 7 Dec test files (1649 front, 678 rear, both
  decode clean); robot-away messages in the page. Not yet tested with the robot: start, stop, copy, and a full run
  with rear camera. Studio export of the Wi-Fi .mp4 is parked (Hafiz, 7 Dec).
- 2026-12-07 16:05 (laptop): The X5 records when told to over its own Wi-Fi (OSC, `lib/x5osc.mjs`, `docs/X5_OSC.md`).
  The 10 s bench test passed: start, stop and download, with sizes matching and a clean decode. Copies are in
  `Robot360_Data\tests\2026-12-07_x5_osc\`. These clips are .mp4 (two 3840x3840 HEVC streams), not .insv, and
  stitching them is not tested yet. Downloads take about 30 s per GB. The wizard has Start/Stop X5 buttons that hop
  the laptop's Wi-Fi to the camera and back; the battery button was tested end to end at 16:09 (10 s round trip, robot reachable after); the first try failed while the X5 Wi-Fi had turned
  itself off. USB from the robot only shows mass storage and keeps dropping, so that route is paused. A robot-side
  controller needs an RTL8821CU USB Wi-Fi dongle on gos (neither gos nor nos has Wi-Fi).
- 2026-12-07 (cloud): Floor plan ruler ends are draggable. Drag either end of a measurement on the plan to where it should be
  (flat move, height kept); the distance updates live on the plan, the list, the 360 view and the point cloud, the moved end is
  marked `plan` (precision widened to the plan's cell) and saved to `measurements.json`; the clicked ends stay in `picked`
  so "reset" in the list puts them back; Esc cancels a drag, a plain click on an end shows it, panning a zoomed plan still works,
  works with a finger on tablets. New check `test/measure-drag-check.mjs` (any session) 18/18 and `viewer-check.mjs` 17/17
  on the public-dataset synthetic session (run 003 fixtures were not reachable from the cloud; run it there next).
- 2026-12-08 (cloud): Point cloud robot view. The cloud now opens from the 360 camera (its height, looking where the 360
  view looks, same field of view) and moves with the robot as the video plays or the timeline is scrubbed; dragging there
  turns the 360 view too, the wheel zooms it. "Robot view" button / V goes back to it; Top view (T, unchanged), Go to
  robot (G), right-drag and double-click switch to the free view. Fixed the free view being upside down (flipped right/up
  axes in `cloudview.js` and `bim.js`; the Top view is rotated to stay the same). `test/measure-check.cjs` now opens the
  cloud with `__cloud.show()` (the button click timed out on main). Checked on the run 003 fixtures: 12 robot-view
  checks, `viewer-browser.mjs` 35/35, `measure-check.cjs` all ok.
- 8 Dec 2026 (cloud): measurement dragging, part 2. Measurements on the floor plan can be picked and moved while measuring
  (D) too; grabbing the middle of a line on the plan moves both ends (heights kept); in the 360 view an end, or the middle,
  is dragged up and down (its spot on the plan kept), so plan + 360 place an end anywhere (ends marked `height` /
  `plan+height`). A click on a measurement in the 360 view selects it (while measuring it still places a point); a finger
  drags only the selected one. Also: the robot camera panel's title bar is one slim row (with both cameras only the
  Front/Rear/Both buttons), and a zoomed floor plan stays where it is panned to (it snapped back to the robot) until ⟲, a
  click on the path or the timeline. Checks on the run 003 fixtures: `measure-drag-check.mjs` 37/37, `viewer-browser.mjs` 38/38.
- 2026-12-08 (cloud): Guardrails for Claude threads. `.claude/settings.json` wires three hooks: `guard.mjs` (before each
  command or file write) asks Hafiz before robot motion (say how far and how long), robot clock changes, non-query
  protocol messages, robot config/map changes over SSH (writes in `~/robot360_bags` / `~/robot360_cams` are minor and go
  through), deleting recordings or Drive data, changing `.insv`/`.lrv`/exports, and switching the guardrails off. It only
  sees Claude's own calls, so the wizard is unaffected. `stop-check.mjs` runs `npm run test:quick` when pipeline code
  changed (skips with a note when there are no fixtures) and decode-checks videos written during the session.
  `.githooks/pre-commit` refuses SDK files, footage/point clouds/bags and files over 10 MB; Claude's session start and
  `Update (git pull).cmd` switch it on. CLAUDE.md is shorter; area rules moved to `.claude/rules/` (robot, pipeline,
  viewer, wizard). Checks: `npm run test:hooks` 60/60.
- 2026-12-08 (cloud): Skills. `.claude/skills/`: /check-viewer (builds the run 003 test viewer, runs the browser checks
  for the scope, screenshots), /process-session (a real run on the PC: input check, process, verdict, ffprobe, read-only
  viewer shots; stops in the cloud), /get-fixtures (copies the Drive fixtures into a cloud thread from Hafiz's computer).
  New `test/viewer-shot.mjs`: read-only evidence shots of any viewer. Checked in the cloud on fixtures copied that way:
  `npm run test:quick` all passed, `viewer-browser.mjs` 38/38, `viewer-shot.mjs` 8/8.
- 2026-12-08 (cloud): Note card UI. The note card moves by its header and stays where it is put; "✥ Edit points"
  (or "Move pin") lets you drag an outline's points on the 360 view (pinned notes slide along their lidar surface
  plane; Done saves, Cancel puts them back, Esc stops; the thumbnail is retaken when saved at the note's moment).
  Timeline 12 px taller with bigger note dots under the keyframe ticks. Run 003 fixtures: `test:quick` all passed,
  `viewer-browser.mjs` 38/38, measure checks passed, `viewer-shot.mjs` 8/8, plus a 20-check scratch script for the
  card drag and point editing (also 20/20 on the synthetic Holo360D room).
- 2026-12-08 (cloud): Camera height in the 360 viewer (Display menu). Default is the pipeline's lidar fit (run 003:
  1.21 m); a height set by hand moves the camera for measuring, new notes, pins, double-click and the floor path, and
  the point cloud's robot view. Saved per run in `viewer/data/camera.json` (`/api/camera` in both servers; the site
  build reads it in `readTour`). Saved notes and measurements keep their points. New `test/camera-height-browser.mjs`
  13/13 (single viewer and site run viewer), `viewer-browser.mjs` 38/38, `measure-check.cjs` and
  `measure-drag-check.mjs` pass, `viewer-shot.mjs` 8/8. `site-browser.mjs` fails "imported issues listed" on main too.
- 2026-12-08 (cloud): One info box and camera titles. The top-left info panel is gone as a separate box: its rows
  (video/frame, route/keyframe, robot, view, room) open inside the run box bottom left (click it, or ☀ "Info details";
  remembered). The robot camera inset always says which camera ("Front camera" / "Rear camera" / "Front + rear
  cameras") and sits on the run box. Run 003: `viewer-browser.mjs` 38/38, `viewer-shot.mjs` 8/8, measure drag passed,
  scratch check 11/11 (camera titles on a stand-in session). `site-browser.mjs`: "level 3: imported issues listed"
  fails on main too (not this change).
- 2026-12-08 (cloud): Point cloud mode with its own tools. "360 | Cloud" switch at the top of the left rail; the rail
  below changes with the mode (cloud: Robot, Free, Top, layers, Measure, LAS, Notes; New note, Follow, Ahead hidden).
  The cloud panel at the top is gone (its info is in the run box details, its hints in Help). Free view: click the floor
  plan to stand there, drag to look, wheel / arrows to walk, Q / E up / down. Layers: no ceiling, no ceiling or floor,
  everything, slice. Switching modes keeps the place you were looking at (free position, a measurement): the 360 goes
  to the nearest moment and looks at it, the cloud comes back as it was unless the 360 was moved. Alignment: the 360
  and cloud robot view put lidar points on the same pixel (0 px, scratch check); on the 8 Dec office L3 run the data
  is within about 1 deg (overlays). Run 003: `viewer-browser.mjs` 38/38, measure checks, `camera-height-browser.mjs`
  13/13, `bim-browser.mjs` 14/14, `viewer-shot.mjs` 8/8; cloud-mode scratch check 24/24 on run 003 (900 and 768 px
  tall) and on the office L3 run.
- 2026-12-08 (cloud): Site viewer compare plays both sides (OpenSpace style). Each side has its own date picker and
  timeline (stop dots) with play; Linked (default) makes the other side follow to the same place on the floor (its own
  run's nearest frame, played at a matched rate so a slower or waiting robot keeps up) and look the same way in the
  building, turning with the robot; Unlinked plays each side alone. Reveal plays too; upright phones / tablets stack the
  two runs. New `/api/track?run=` in the site server. No fixtures in this thread, so tested on a new rendered-room
  synthetic site (`test/compare-synthetic.mjs`, 3 SYNTHETIC runs): `compare-browser.mjs` 22/22 (follow gap median
  ~0.1 m, view turns 91 deg through the corner, tablet + phone sizes). `site-browser.mjs` not run here (needs run003
  fixtures): run it on the PC before the demo.
- 2026-12-08 (cloud): Phones and tablets. New `viewer-template/mobile.js` + `mobile.css` (copied by process-session):
  on a phone upright the icon rail is a row along the bottom with the play bar above it, run box top left, smaller
  plan top right; on its side a slim rail on the left. Pinch zooms (zoom buttons hidden), menus and lists open as
  sheets, robot camera starts hidden, safe areas kept clear, turning the phone keeps the zoom, a portrait screen opens
  with 90 deg up and down. Point cloud on touch: pinch zooms, two fingers move. Site page goes to one column under
  900 px; on the compare page (#42, already stacks upright) each run's label keeps to one row on a phone; the
  site run bar scrolls in one row. Desktop
  and tablet layouts unchanged (before/after shots). `viewer-browser.mjs` 38/38, `site-browser.mjs` 25/25 (with
  `site-synthetic.mjs --notes <run003 annotations.json>`: without it "imported issues listed" fails, also on main),
  measure checks pass, `compare-browser.mjs` 22/22, `viewer-shot.mjs --tablet --cloud --phone` 10/10, `test:quick` passes. Also fixed: the point
  cloud failed to start in the site viewer's run pages (cloudview.js used `P` before it was declared, from #40).
- 2026-12-08 (cloud): Ruler overhaul: one ruler in the 360 view, the cloud and the floor plan. Measuring opens a bar at
  the top (step, live distance, Free / Level / Vertical, Shift = the nearer of Level / Vertical, Snap to ends, Undo
  point, Done; finger sized on tablets, beside the rail / above the timeline on phones). Click a measurement in any
  view to select it; drag an end onto another surface in the 360 view and (new) the cloud, flat on the plan; the
  middle up / down. Delete + Undo in the message, Ctrl+Z, compact labels that don't pile up, a dashed right angle for
  sloping ones, Show: all / selected applies to the cloud too. Mode switch: a selected measurement on screen stays in
  view both ways (the cloud orbits it; the 360 goes to its moment and looks at it), the reported "jumps to the robot".
  Also fixed: measuring in a run without a lidar cloud threw errors (notes.js raycast). No fixtures in this thread
  (PC off): new `test/measure-synthetic.mjs` renders a room with known sizes + its cloud; `measure-browser.mjs` 31/31
  (12.000 / 6.000 / 0.900 / 2.594 m against 12 / 6 / 0.9 / 2.6), `measure-drag-check.mjs` 37/37, `viewer-shot.mjs`
  8/8 and `compare-browser.mjs` 22/22 on synthetic data. `measure-check.cjs` (run 003) not run: run it on the PC.
- 8 Dec 2026 (cloud): BIM compare checked after this week's viewer changes (camera height, info box, 360 | Cloud rail,
  compare, phones, ruler). Worked: BIM button in the rail, split 0.000 px between panes, overlay, cloud overlay, align.
  Fixed: on phones the BIM bar ran off the screen (portrait) and over the rail (landscape); portrait split is now photo
  on top, model below; on a 1024 px tablet the bar ran under the floor plan; the ruler's bar covered the BIM bar and
  both measuring tools could be on at once (now one stops the other). `bim-run003.mjs` 7/7, `bim-browser.mjs` 19/19
  (5 new checks: rail, ruler, phone portrait/landscape, tablet; 4 of them fail on main), `viewer-shot.mjs` 10/10,
  `viewer-browser.mjs` 36/38 (the 2 stand-in-video misses, same on main). `test:quick` not run: the Drive fixture copy
  here has no .insv trailer. Stand-in models only (JKR IFC still open).
- 2026-12-09 (cloud): Compare fix: Unlinked now gives each side its own look (turn, tilt, zoom); before, dragging one
  side also moved the other (shared azimuth / pitch / zoom). The Unlinked button is readable on bright pictures.
  `compare-browser.mjs` 26/26 on the synthetic room site (3 new unlinked checks + relink check).
- 2026-12-09 (cloud): Feedback fb-20261209-100243-fd3c ("looking at my C: drive but my D: drive has enough space"):
  the check before Process now measures each drive Process writes to (temp folder, session folder, Google Drive's
  cache), and "Change temp folder" puts the big temp files on another drive (e.g. D:). `test:space` 16/16, screenshots
  of the new rows. `test:quick` smoke not run here: no fixtures in this cloud thread (computer not connected).
- 2026-12-09 (laptop): X5 Bluetooth wake test. The remote's wake broadcast was captured (an iBeacon carrying 6K4PBQ, details in docs/HARDWARE.md). Replaying it from the laptop failed five times, once after pairing the laptop with the X5 in Windows. Suspect the camera checks the remote's address. Next: an ESP32 sending from the remote's address, or keep the X5 on during captures (Hafiz to choose).
- 2026-12-09 (laptop): The robot has no usable Bluetooth (nos and gos have BlueZ, but no Bluetooth device). Hafiz parked the ESP32 wake option, which is now in docs/BACKLOG.md. Wake test closed for now.
- 2026-12-09 (cloud): Feedback no longer closes what is open: presses on the button and in its box don't reach the page's close-on-click-elsewhere handlers, the button doesn't take the focus, and the page doesn't hear its fields lose focus while the box is open (feedback.js). New test/feedback-keepopen-browser.mjs: 50/50 on synthetic sessions (viewer desktop/tablet/phone, site, compare, run viewer, wizard); 31 of those fail on the old code.
- 2026-12-09 (cloud): Feedback: "Sent earlier" at the right of the marking bar; Attach image and Add screen picture (up to 4 more pictures per note, <id>.a1.jpg...); the Feedback button stays usable above the note box (adds the screen with the box). The wizard's Open viewer now refreshes a run's copied viewer code whenever it differs from the template (Hafiz's laptop served a run's 09:32 copy, so menus still closed). feedback-browser 31/31, keep-open 50/50, test:feedback 26/26.
- 2026-12-09 (cloud): Share outside this network (Hafiz: view only or with edit). The open 360 viewer / site viewer runs a free Cloudflare quick tunnel (viewer-template/outside.mjs; cloudflared downloaded once into %LOCALAPPDATA%\Robot360, Cloudflare-signed check on Windows) to a gate in the server: view only by default, Can edit needs a password, optional password page, only this PC can switch it on, ends with Stop or the window. Buttons in the wizard (step 5, under the Wi-Fi link), the viewer's Share > Open on a phone and the site's On a phone (outside-ui.js). test/outside-share.mjs 45/45 with a stand-in cloudflared; test:lan 18/18, feedback-keepopen 30/30. Not tried: a real tunnel (needs the PC on the internet); test:quick smoke (no fixtures here).
- 2026-12-09 (cloud): Site page back to the 360 view (Hafiz: from the site, go back, and open any run, not only Compare). "‹ Site" in a run's own viewer (layout.js, serve.mjs /site?back=) and in the site's run bar (run-panel.js) now hands the page and moment over; the site page shows "‹ Back to run <date time>" top left (kept for the tab through Compare), marks that run's card, returns at the same moment and direction; browser Back keeps the moment too. "360 view" on run cards is now a highlighted "Open 360"; each stop picture has Open 360 (latest run at that stop, robot's heading) and Compare. New test/site-back-browser.mjs 22/22 on the compare-synthetic site (desktop, iPhone 13, iPad portrait/landscape); compare-browser 26/26, test:feedback 26/26, test:hooks 60/60. Not run: site-browser and test:quick (run003 fixtures; the PC was offline).
- 2026-12-09 (cloud): This morning's viewer feedback (4 fixes, 1 answered). The run box moved top left beside "‹ Site" (layout.js; on a phone it stays where it was), so its details no longer push the notes list off the bottom; the rail has the whole left edge; the open notes list runs from under the run box to the bar and the robot camera moves beside it (notes.js placeList). The 360 | Cloud buttons fit their frame (they were 46 px in a 42 px frame). Cloud free view: the floor plan's yellow cone now turns in the same frame as a drag (cloudview.js; before, only walking redrew the plan). Measurements: Clear in the list header deletes all after a second click, Undo / Ctrl+Z bring them back. New push-feedback hook (PostToolUse on git push) and a CLAUDE.md rule: check open Feedback before and after every push. New test/viewer-layout-browser.mjs 15/15 (17/17 with a stand-in front camera; on the old code it fails every one of these fixes), viewer-shot 10/10 (tablet, phones), measure-check and measure-drag-check pass, test:hooks and test:feedback pass. Fixtures came through the Drive connector (the PC was offline), with test/pano-standin.mjs for the 360 video. Not run: test:quick (needs the x5 trailer, over the connector's 10 MB limit); viewer-browser stops at its rooms step on main too in this setup.
- 2026-12-09 (cloud): Plan for robot auto-stop (Hafiz: robot recording stops itself when the route ends or is interrupted, the wizard stops the X5 on reconnect, processing cuts the X5 copy at the robot's stop): docs/design/ROBOT_AUTOSTOP_PLAN.md. Per-run watcher uploaded with Start all (no installed service), read-only 1007/1; phase 0 checks whether controller routes show in 1007/1. Nothing on the robot yet; BACKLOG item points to the plan.
- 2026-12-09 (cloud): Auto-stop plan updated with Hafiz's answers (Start stays on the laptop; X5 stop stays a button unless the robot has already stopped itself; 30 s interruption grace) and phase 0 built: the wizard logs the navigation state (1007/1, 2 Hz) and pose (1 Hz) read-only during route runs to robot\navstate.jsonl (lib/navlog.mjs), shows it in the top bar, prints a summary at Stop all, and saves a read-only NOS look (python3, ROS_DISTRO, ros2 topic list) to robot\nos_info.txt. test:navlog 8/8 against fake-robot --nav/--silent. Not tried on the robot: needs the next route run on the colleague's laptop after git pull.
- 2026-12-09 (cloud): Two wizard feedback items. (1) Process stopped at "Reading the robot map" on the capture laptop although the map was there: the laptop has Node 22.9 and node:sqlite (reads the robot's path recording, robot\<session>\*.db3) is only built in from 22.13. lib/bag.mjs now reads it in a child node with --experimental-sqlite on 22.5-22.12 / 23.0-23.3 (same 1499 /ODOM samples as on 22.23 for 2026-12-09_office_l3_route); older Node gets a plain message that says the map is fine. The stage is now "Reading the robot map and path", a failed stage row shows its ERROR line, Try this has the Node fix, and the Process checks list Node. (2) Clear on Record the run didn't stop a running Check X5: busy buttons are now page state (stay busy through re-renders), and Clear / a box's Clear stop waiting for the read-only checks (Check robot, Check X5, Is it recording?) and drop their late answers; starts, stops and deletes keep going. New test/wizard-clear-browser.mjs 16/16; test:quick passes (run003 fixtures from the PC), test:hooks passes.
- 2026-12-09 (cloud): Auto-stop phase 1: route runs are cut to the route (Hafiz: start and end). lib/cut.mjs finds the start and end from robot\navstate.jsonl or the robot's movement in the on-board recording; process-session step 4b makes the 4K copy from export frames c0..c1 only (frame-exact input seek), drops keyframes outside and shifts the export-start check, robot-camera times and everything after by c0; viewer.json masterFrame0 keeps paused full-size stills (viewer and site) on the right export frame; site run start moves by the cut. --no-cut / session.json "cut": false. test/cut-route2.mjs 12/12 on the route2 fixtures (route2 cut 0:11.8-1:45.4 of 1:45.4; every cut frame identical to its export frame; track 0.4 cm / 0.03 deg from the reference; same turn events, front-camera times and export start). Not run: a full process on a real session (needs the PC), npm test / test:quick (run003 fixtures not copied here).
- 2026-12-09 (cloud): Feedback trimmed (Hafiz): no Add screen picture and no Feedback button over the note box; Attach image stays. Sent earlier: bigger pictures and opening an item to read it in full went to docs/BACKLOG.md (later, when credits allow). feedback-browser 30/30, keep-open 50/50, test:feedback 26/26.
- 2026-12-09 (cloud): Tape check (Hafiz: measure, tape, calibrate): Measurements > Tape check (viewer-template/tapecheck.js) takes the tape length for each measurement (m / cm / mm), shows the difference per row, in the list and in a summary, fits a scale ("Correct every length", saved as calib in measurements.json) and the camera height (new 360 measurements keep their clicks as rays; they are cast again from other heights; "Use" sets the height and re-places them, Ctrl+Z undoes), prints a tape sheet (a picture of each measurement, blanks for the tape) and a report; CSV has tape_m. test/tapecheck-browser.mjs 27/27 on the synthetic ruler room (viewer told 1.35 m, video at 1.20 m: the fit finds 1.20 m and floor measurements come within 4 cm). Feedback Sent earlier: pictures open large, items open in full (test/feedback-earlier-browser.mjs 15/15). measure-browser 31/31, feedback-browser 28/28, test:feedback 26/26. Not done: the office measurement list (the PC was offline, so no office run); test:quick stops for missing run003 fixtures here. Backlog: edge detection, getting around between pages, a changelog.
- 2026-12-09 (cloud): One standard bar on every page (Hafiz: "standardise" navigation): viewer-template/nav.js + nav.css, top left "‹ Back · Wizard · Site · 360 · Compare · Report" on the 360 view (own viewer and the site's /run/), site page, compare, served run report and the wizard. Back returns to the page you came from at the same moment and direction (?back=&bk=&bl=, kept per tab); Wizard only on this PC (probe of localhost:8377, greyed when not running); phones fold into Back + one menu (in the rail). Replaces the viewer's "‹ Site", the site page's "‹ Back to run", compare's "‹ Site" and the run bar's ‹ Site / Compare / Report. Own viewer's Compare / Report go through serve.mjs /site?go=. Wizard: navOpen starts the viewer / site viewer if needed and opens in the same tab. What's new: Robot360/WHATS_NEW.md (one plain line per change), shown after Update & restart (lines new since the commit it updated from) and under "What's new". Share menu shows one picked option at a time (feedback df2a). New rule: every Feedback item gets a BACKLOG "From Feedback" line (CLAUDE.md, /feedback, push hook). Checks on the synthetic compare site (no fixtures here): test/nav-browser.mjs 57/57 (with --wizard), compare-browser 26/26, wizard-clear-browser all passed, feedback-browser 34/35 (the point-cloud picture check needs run003's cloud), test:feedback 26/26, test:hooks 60/60, test:outside 29/29, test:lan 18/18. Not run: test:quick / viewer-browser (run003 fixtures not reachable: Hafiz's PC offline).
- 2026-12-09 (cloud): Office tape list: 9 measurements on the 8 Dec office L3 run (route 2; the 9 Dec run is not on Drive): 3 corridor widths, a narrow side corridor, the long corridor end to end (13.91 m), floor to ceiling (2.76 m), and 3 of them again on the point cloud. Tape sheet PDF and measurements.json in the project files (tape-check/office-l3/). The tape sheet now picks a picture where both ends are in view (not from the middle of a corridor), draws only that measurement, and adds a floor-plan crop with the measurement and where the robot stood. tapecheck-browser 27/27, measure-browser 31/31.
- 2026-12-09 (cloud): Edge detection explored (backlog). Image edges in the 360 frames (Python on the run 003 4K clip) gain little: the video and the lidar map disagree by about 1 deg, more than the click error. Edges from the lidar map work: viewer-template/edges.js (PROTOTYPE, only with ?edges=1) finds walls on the floor plan (Hough + fit), corners, wall ends, wall-floor / ceiling lines and top edges in the browser from cloud.bin, and the ruler snaps to them (Snap to edges in the measuring bar; 360 view and cloud). Synthetic room: snapped sizes within 1 cm (plain clicks up to 66 cm off); run 003: corner 0.4 cm vs 3.6 cm median, a far inner corner along a wall 1.8 cm vs 40 cm. Design note with numbers, limits and next steps: docs/design/EDGE_SNAPPING.md. test/edges-browser.mjs 8/8, measure-browser 31/31, test:quick passes (run003 fixtures from the PC; pano_2k_full can't be staged because it is hardlinked on Drive, so a stand-in with the real 4K clip spliced in at 0:25-0:45 was used), viewer-browser 37/38 (auto brightness fails on the stand-in video, same without this change).
- 2026-12-09 (cloud): Feedback tool (Hafiz: "I will be using that mostly to make changes"): the marking bar is icons in the style of the Robot360 bar (Snip, Add +, Whole screen, Note (n), Close, Sent earlier right-most; a hint line under it). + keeps each box for one note and stays in marking; kept snips wait on this PC in <temp>/robot360-feedback-kept/<device> (feedback-store.mjs: /api/feedback/kept, one list per device, shared by the wizard, site viewer and 360 viewers of one PC), show as a count on the Feedback button on every page and go with the note (item.pictures says which page each came from). Sent earlier: Edit (note, kind, name, pictures off / on, kept snips; PUT /api/feedback/<id>, earlier version in feedback/history/) and Delete (asks inline; DELETE moves the files to feedback/deleted/); neither through an outside link; an item edited after its answer is open again. Up to 8 added pictures. Feedback fix b1af (cloud rail = 360 rail, 10 buttons: View menu, Show menu, Measure in Note's place, LAS in Share). feb9: the 360 view's Robot360 bar always folded into ‹ Back + "360 ▾" (kept for now; Hafiz plans buttons and will edit the item). New test/feedback-snips-browser.mjs 23/23 (two viewers on run 003 fixtures; the 2K pano was the test/pano-standin.mjs stand-in because the Drive file is hardlinked and can't be staged); test:feedback 38/38, feedback-browser 30/30, feedback-earlier 15/15, keep-open 50/50 (with site + wizard), viewer-layout 15/15, nav-browser 57/57 (with wizard), test:quick passes. Wizard -> site page snips checked by hand (both in one note).
- 2026-12-09 (cloud): Edge snapping finished for use (Hafiz: toggle; go-ahead on edges in processing and door frames; then line up 360 and cloud with the wall edges). Snap to edges is a toggle in the ruler bar, on by default (no ?edges=1). process-session writes viewer/data/edges.json with the viewer's own code (viewer-template/edges-core.js via lib/edges.mjs). Doors / openings: jambs and head, jamb-to-jamb click shows width and height (synthetic 0.9/1.8/1.2 m found within 1.5 cm; run 003: 8, glass office door 0.915 m). New processing step after the edges: edge alignment (lib/edgealign.mjs), corners / door frames / wall-floor lines drawn into every 15th frame at 2048 px, slid +-4 deg, clear matches blended over +-2 s and added to the heading, measured per frame on each run (log + QA check 'Picture lined up with the building edges', qa/edge_align_before/after.jpg). Run 003 real video 25-45 s, frames the fit never saw: heading error median 1.75 deg (7 Dec track) -> 0.56 (heading check) -> 0.17 deg (edge alignment); this stretch turned -0.61 deg on top of the heading check. Tests: edges-synthetic 15/15 and edgealign-synthetic 6/6 (in test:quick), edgealign-run003 5/5 (in npm test), edges-browser 9/9, measure-browser 31/31, tapecheck 27/27, test:quick passes. Not done: the new step on a whole real run (needs the PC; the cloud's run 003 2K pano is a stand-in outside 25-45 s).
- 2026-12-09 (cloud): Porting guide, phase 1 (Hafiz: moving to a new agentic development environment with more agents): docs/PORTING.md has the project instructions to paste into the new tool (robot password left out), pointers to the repo docs and .claude guardrails (and how to keep them working outside Claude Code), a setup checklist (Drive, SDK, PC and laptop, robot SSH, Node/ffmpeg, Capture Wizard) and the work in flight. Phase 2 updates it when the open threads finish. Docs only.
- 2026-12-09 (cloud): Stabilization tested (Hafiz: stabilize the 360 view; test the solutions and compare) on the 9 Dec office L3 run (new mast; run 003 is the old mast, not for these numbers - noted in HARDWARE.md and the pipeline README). FlowState already steadies the picture (0.18 deg rotation, 0.13 deg tilt at the walking rhythm); the shake came from Follow turning the view with each step (0.59 deg; 2.3 deg rms on turns). Bob is 0.1-0.2 deg and the robot's /ODOM height doesn't match it, so lidar re-projection and pitch/roll removal were not built. Built: Steady view (index.html steadyTrack, Display menu, on by default): heading smoothed 1.5 s, camera direction smoothed 2 s when the stitch holds the picture still (turnShare per run), exact otherwise; clicks/notes/measuring keep camAt. 0.22 deg at the walking rhythm, 0.78 deg on turns. docs/design/STEADY_VIEW.md. Edge alignment on the latest run: held-out heading error 1.29 -> 0.58 deg median (run 003: 0.56 -> 0.17). steady-browser 7/7, measure-browser 31/31, edges-browser 9/9, tapecheck 27/27, viewer-browser 37/38 (auto brightness on the stand-in video, same on main).
- 2026-12-09 (cloud): UI overhaul (Hafiz: "ruler on the right for 360 and on the left for cloud, the feedback button on the top in one place and at the bottom in the wizard, menus overlap... make this look professional"). One layout system, every item decided in `docs/design/UI_SYSTEM.md`: the Robot360 bar is buttons again on every page with Feedback as its last item (wizard too; phones keep the folded menu); in the 360 view the run box sits under the bar and the rail under that (site runs: the run bar in the same row, the run box's ‹ › hidden there); Note and Measure bottom right above zoom in both 360 and Cloud (the cloud's rail Measure is gone, same 7 rail buttons in both); full screen, Help and the picture quality (2K / 8K still, was the "2K video (paused)" badge) in the player; rail menus stop above the player and scroll; the measuring / note / BIM bars sit in the free space beside the top-left rows; "Floor plan", "into the run" and the site page's long hints cut to tooltips; compare labels say only the distance from the stop. Checks on run 003 fixtures (2K video a looped stand-in: the real one could not be staged, hard link on Drive): viewer-browser 38/38, viewer-shot 10/10, nav-browser 55/55, feedback-keepopen 50/50, feedback-snips 22/22, feedback-earlier 15/15, site-browser 25/25, bim-browser 19/19, measure-check and measure-drag all ok, wizard-clear ok, test:quick 10/10; feedback-browser 34/35 (the red-highlight check fails on main too with the stand-in video). Before/after shots: project files `ui-overhaul/`.
- 2026-12-09 (cloud): Camera direction wobble fixed in processing (Hafiz Q2 yes). lib/track.mjs steadyCameraDirection, run after the heading check and before the edge alignment (its cache key now includes it): when the stitch holds the picture still (turnShare < 0.5, measured per run) K = fwd + heading is smoothed over 1 s; a turning-picture stitch (run 003 Studio) is untouched. Latest run (9 Dec office L3) vs the building edges, 3 stretches: walking-rhythm error 0.67/0.31/1.11 -> 0.39/0.14/0.74 deg, fast error 0.91/0.55/1.50 -> 0.51/0.25/1.27; on fast turns (track direction 4+ deg off, 9 of 900 measured frames) 5.1 -> 0.8 deg median. New test/camdir-synthetic.mjs 8/8 (test:quick). Not done: reprocessing the latest run on the PC (Hafiz Q1: leave it for now); takes effect at the next processing.
- 2026-12-09 (cloud): UI overhaul, second pass (Hafiz: same standard for the Site, Compare and Report pages, then "the wizard top bar needs to be redesigned on the navigation part"). Every item decided in `docs/design/UI_SYSTEM.md` section 2. Site page: floor (tabs with open-issue counts, plan with a real legend, stop cards with number and run on the picture, issues with the counts in the Open / Closed filter, cards on a phone) as the main column, Inspections as a side column that stays in view (run rows: time, kind · route · length, status chips only when they say something, Open 360 / Compare / Report); "On a phone" renamed Share with the rail's icon; Look for new runs says what it found. Compare: top bar only says where and how to look (stop stepper, Split view | Reveal, Look ahead); Play, speed and Help moved into the player; the stills strip says "Stop 3 · in every run" once. Run report: white top bar with the Robot360 bar (now with Feedback) and a green Print button, eyebrow / title / line, four summary tiles, Status column in Stops, viewport for phones, print breaks. Wizard header: two rows, app bar (logo, pages, What's new, Update & restart, Quit as icon buttons) and a task bar lined up with the steps (Route capture | Map a floor, session and run, status chips with coloured dots). Colours unchanged. Checks on the synthetic compare-test site (the PC was offline, so no run 003 fixtures; site-browser.mjs needs them and was not run): compare-browser 26/26, nav-browser 55/55 (with wizard), feedback-keepopen 37/37 (with site + wizard), wizard-clear all passed, feedback-browser 34/35 (point cloud picture blank: the synthetic session has no cloud). Before/after shots: project files `ui-overhaul-2/`.
- 2026-12-10 (cloud): PR 75 follow-up: with the PC back, site-browser.mjs 25/25 on the run 003 fixtures (2K pano: the pano-standin.mjs stand-in, the Drive file is hardlinked and could not be staged). Screenshot: project files `ui-overhaul-2/site_run003_desktop.png`.
- 2026-12-10 (PC): Reprocessed 2026-12-09_office_l3_route with the camera direction fix (PR 74) in 5.3 min, verdict warn (same 3 warnings as before: body tracking 0.80, rear camera +0.25 s, gyro drift 4.5 deg rms). camera direction steadied: 1.31 deg rms of step wobble removed (turns with the robot 0.00); heading corrected to the map 1.0 deg rms (max 3.4); fine-aligned to the building edges -0.61 deg median (rms 1.25, largest 3.63), 213 of 214 frames. Viewer steadyTrack.turnShare 0.005. First try re-stitched the 4K export because Google Drive had moved the X5 file's time by 8 ms; stopped before the export was replaced. Fix: lib/util.mjs sameStepKey lets file times in step keys differ by up to 2 s (names, sizes, settings exact; no key format change, so no cache is invalidated). New test/stepkey-synthetic.mjs 10/10 in test:quick. Shots in the session's qa/ folder.
- 2026-12-10 (cloud): Wizard "Not kept: No data folder is set" on the gaming PC. Cause: two Robot360_Data folders found (C:\Users\hafee\My Drive\Sync_Workspace mirrored, and G:\.shortcut-targets-by-id\<id>\Sync_Workspace from a second Google account streaming on G:), same sessions in both, so the wizard waited for "pick one" (DATA_SOURCE choose) and refused Feedback. lib/paths.mjs now treats copies with the same session list as one folder (the home My Drive first); PR 78 made + work without a data folder and hid the empty divider in the Feedback bar.
- 2026-12-10 (cloud): Feedback back to its previous small pill (fb-quiet), now in one place on every page: nav.js wraps the bar and the Feedback slot in `.r360bar`, so the pill is 8 px right of the bar, centred on it, on the 360/Cloud view, site page, compare, run report (whose white bar now starts at the left like the others), site run pages and wizard; icon only where the bar folds; in the phone rail with the bar. Compare: 360 and Report were "Loading…" (grey) until init() had every run's track and video; navLinks() now runs as soon as the two runs are known. Checks: nav-browser 55/55, compare-browser 26/26, feedback-keepopen 50/50, feedback-browser 34/35 and feedback-snips 21/22 (the cloud picture and LAS need a cloud.bin the synthetic site has none of), viewer-browser 36/38 (same 2 fail on main with the stand-in pano), test:feedback 38/38.
- 2026-12-10 (cloud): Feedback e394 and 6d7d (the only open items; read through the Drive connector). e394: layout.css `body.ly button {border-radius: 8px}` beat index.html's `.seg button {border-radius: 0}`, and site.css's page-wide `.seg` frame leaked into the site's run pages, so a note's Status row had a pill-shaped middle button and "In progress" wrapped; now `body.ly .seg > button` is joined (ends rounded, one divider) and nowrap, site.css's `.seg` is scoped to `.sv-page`. 6d7d: run-panel.js floorPick puts the floor on the plan header (a menu opening the newest run of the picked floor when the site has more floors); the run bar no longer repeats it. Checks: site-browser 25/25 (hallway-test, 2 floors), nav-browser 55/55, feedback-keepopen 50/50, test:quick passed.
- 2026-12-10 (cloud): Porting guide, phase 2: docs/PORTING.md now starts with the move in order (what Hafiz does), adds the old project's files that must be copied to Drive (Reference, tape-check, ceo-showcase), points to UI_SYSTEM.md, brings Work in flight up to 10 Dec (PRs 70-83 done; calibration, auto-stop watcher, ESP32 wake, CEO showcase, 1 Feedback item still open) and records the decision to keep the robot password in the docs. Docs only.
- 2026-12-10 (cloud): Feedback box Hide (backlog, Hafiz 10 Dec): feedback.js hide()/resume() keep the whole box (note, kind, name, picture, highlights, attached pictures) off the page while it is used; the button reads "Feedback · draft" with an amber dot; beforeunload asks when a written draft would be lost; × / Esc / Send clear it. New test/feedback-hide-browser.mjs 12/12 (360, site, wizard, phone); feedback-keepopen 50/50; feedback-browser 34/35 (cloud picture, synthetic site has no cloud.bin); test:feedback 38/38.
- 2026-12-10 (cloud): Feedback captions (Hafiz 10 Dec) and per-snip debug details (Q1 yes): feedback.js caption inputs in the tray (PATCH /api/feedback/kept/<k>, debounced), the note box (each extra, plus the marked picture when there are several) and Edit (`captions` in PUT); Sent earlier shows figcaptions, the lightbox the caption. context() adds device, open menus/panels (openThings) and the last 5 errors (window error, unhandledrejection, console.error); keepSnip stores the whole context with the snip and the server adds the code commit; item.pictures[n] carry caption and context, imageCaption for the main picture; brief() sends captions, never context; CLI `feedback show` prints both. New test/feedback-captions-browser.mjs 11/11; feedback-snips 21/22 (LAS in the cloud Share menu fails on main too: no cloud.bin), feedback-hide 12/12, feedback-keepopen 50/50, test:feedback 38/38.
- 2026-12-10 (cloud): Feedback box, four more (Hafiz 10 Dec): feedback.js window-level paste/dragover/drop (capture) add image files to the open note (card._addFiles) or the item being edited (.fb-editing._addFiles), from 'pasted'/'dropped'; highlighter SHAPES (pen, rect, ellipse, arrow, line; context.marks counts them); paintFloat() puts #fbBtnBox (copy of the button, computed look, top left where the box covers it) over the open box, feedbackOnBox() shoots with the box in it, parks the first box (ov, shot, ctxAt, extras, away, addOn, picking) and opens a plain second one (context.feedbackBox), close() restores it; + Snip (.fb-plus) in the header: fresh shoot(), choose(pic) in picking mode (Esc back), crop(b, pic) added to extras as from 'snip'. New test/feedback-more-browser.mjs 15/15; captions 11/11, hide 12/12, keepopen 50/50, snips 21/22 (LAS in cloud Share, fails on main too), test:feedback 38/38.
- 2026-12-10 (cloud): Feedback a131 and d446 fixed, c498 fixed (Hafiz 10 Dec). a131: layout.css `body.ly button {border-radius: 8px}` beat measure.css `.ms-seg button`, so Level (middle) was rounded; `body.ly .ms-seg > button` now joins like `.seg` (ends rounded, nowrap, the chosen one above its neighbours). d446: "thing" becomes "object" in the new note hints (notes.js banner, index.html button title and keys table, layout.js). c498 (Hafiz: loading on the wizard buttons): openRes/openF run through busy() (spinner, "Starting the 360 viewer…" until findShare finds the link); server.mjs freshViewer() is async (fs/promises), its synchronous reads of the session's viewer files on Drive stalled every request. New test/wizard-opening-browser.mjs 4/4 (openResult and viewerLink stood in for); feedback-keepopen 50/50.
- 2026-12-10 (cloud): Feedback d662 (Hafiz 10 Dec): choose() shows .fb-clippill under the hint when navigator.clipboard.read() finds an image (permission granted; 'prompt' shows it without a preview, a click asks); click, Ctrl+V or a drop while marking -> usePasted() -> form(null, {image}) with it as the main picture (context.region.pasted). New left-most bar button .fb-plain -> form(null, {noShot}) (hidden while snips are kept: Note (n) does it). New test/feedback-clipboard-browser.mjs 9/9; feedback-snips 21/22 (expects 6 bar buttons now; LAS cloud as before), more 15/15, captions 11/11, hide 12/12, keepopen 50/50, wizard-opening 4/4, test:feedback 38/38.
- 2026-12-10 (cloud): Feedback a519 and 5fca (Hafiz 10 Dec, wizard): collect() walked the children of a closed <details> (Chrome hides them with content-visibility on ::details-content, computed display stays block), so the wizard's picture had the closed How it works / change texts drawn over it; it now walks only the SUMMARY of a closed details and returns on content-visibility: hidden or checkVisibility() false (not for display: contents). done() removes + Snip and Hide from the Thank-you box. New test/feedback-wizard-picture-browser.mjs 3/3 (picture vs page 2.2% of pixels differ; 9.4% on main); feedback-browser 34/35 and snips 21/22 (the known cloud-only point cloud and LAS checks), keepopen 50/50, hide 12/12, more 15/15, clipboard 9/9.
- 2026-12-10 (PC): Cut to the route on runs without robot\navstate.jsonl (Hafiz 10 Dec: 9 Dec path ran past the route end): bag.mjs reads /local_path (planner path, published only while navigating) into plog.planner; cut.mjs plannerSpan() is the fallback after navSpan. 9 Dec: route end 142.0 s -> 100.9 s on the recording (the walk back to (0.87, 0.07) by hand is left out); 8 Dec unchanged. Reprocessed 9 Dec: kept 0:01.8-1:35.9 of 2:14.9, track ends at (2.67, -2.62), pano_4k 94.2 s decodes cleanly. cut-route2 13/13 (new planner check), test:quick passes. Open: site route l3-loop still has stops 3-5 made from the old 9 Dec walk back (3 duplicates 2); 9 Dec now 1/5.
- 2026-12-10 (PC): Site stops (Hafiz 10 Dec, yes): office l3-loop stops 3-5 removed from site.json (backup sites/office/site.before-stop-cleanup-2026-12-10.json; 4 and 5 came from the old 9 Dec walk back, 3 was a second hold at stop 2). site.mjs: a hold within 0.5 m and 5 s of the run's previous matched hold extends it instead of making a new stop (a later loop back stays a new visit). Rebuilt: l3-loop 2 stops, 8 Dec 2/2, 9 Dec 1/2 (no hold at stop 1 inside the cut). site-synthetic build same stop counts as main; test:quick passes.
- 2026-12-10 (cloud): Wizard Update & restart (Hafiz 10 Dec: "its for dangerous actions like creating, deleting or processing. checking is harmless to restart"): server.mjs counts running buttons by name (INFLIGHT); busyNow() refuses only for ones not in HARMLESS (read-only checks, status reads, opening a viewer or folder) and names them (RISKY_NAME); x5 stays risky (it can switch the Wi-Fi). /api/status gives busyWith and restartBlock. New test/wizard-restart-busy.mjs 2/2; wizard-opening 4/4; test:quick: every check that ran passed.
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec): "Mark again"/"Mark a part" renamed "Retake area"/"Highlight area" (Hafiz's names) and they keep what was typed: retake stores carry { note, kind, name } that the next form() restores (extras already stay; kept snips are no longer added twice); close() and the nested box clear or park it. New test/feedback-markagain-browser.mjs 4/4; more 15/15, clipboard 9/9, captions 11/11, snips 21/22 (LAS cloud, as on main).
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec: "the placement is weird for + snip and retake area, u cannot remove the highlighted area, the highlighter pen is not the same color as the shapes, make it smaller"): final names Reselect / Select area / + Add area (were Retake area / Highlight area / + Snip). Reselect and new × Remove area (form(null, {noShot}) with carry, keeps note/kind/name/extras) sit in .fb-picacts under the marked picture; + Add area, Attach image, paste hint in one "Add pictures" row (.fb-more), Select area joins it when there is no picture; footer is Sent earlier + Send. Pen: shapes' solid colour, width max(3.5, 1.2 %) (was 3.5 % see-through). Checks: feedback-markagain 7/7, feedback-more 16/16, clipboard 10/10, captions 11/11, hide 12/12, keepopen 50/50, earlier 15/15, wizard-picture 4/4, snips 21/22 and feedback-browser 29/30 (the cloud-only LAS menu and point-cloud checks, as on main).
- 2026-12-10 (cloud): Feedback box: + Add area is hidden until the note has its main picture (Select area alone then; agreed in the project chat). Checks: markagain 7/7, clipboard 10/10, more 16/16, captions 11/11, hide 12/12, keepopen 50/50, earlier 15/15, snips 21/22 (cloud-only LAS menu, as on main).
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec: "the add area doesnt increase this count and when u click hide and in draft, it wasnt save, they are the same feature"): + Add area now also keeps its area with keepSnip (the PC's kept list, with the page's context now), so the count on Feedback/+ includes it, it survives Hide and other pages, × on it drops it, Send empties the list. Not in the second box (feedback on the box). Checks: feedback-more 19/19 (3 new), markagain 7/7, clipboard 10/10, captions 11/11, hide 12/12, keepopen 50/50, earlier 15/15, wizard-picture 4/4, snips 21/22 (cloud-only LAS menu), test:feedback 38/38.
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec: "make it like icon", "the same reselect icon to the add area image so that we keep the caption"): Reselect and Remove are round icons (.fb-picicon in .fb-picacts) on the marked picture's top-right corner, like × on an added picture; the main caption now carries across Reselect. Each added area (from: snip) has ↺ (.fb-extra-re): snipArea() takes that picture again in place, caption kept, its kept snip replaced (drop old, keep new, caption re-saved). + Add area and ↺ share snipArea/keepArea. Checks: feedback-more 20/20, markagain 7/7, clipboard 10/10, captions 11/11, hide 12/12, keepopen 50/50, earlier 15/15, wizard-picture 4/4, snips 21/22 and feedback-browser 29/30 (cloud-only, as on main).
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec: "able to click on the image and it will enlarge"): added pictures in the note box open in the lightbox (‹ › through them, caption shown, Esc closes only it); the lightbox now scales small pictures up to fit the screen (up to 4x, refit on resize, also for Sent earlier) and hides the Feedback-on-the-box button while open. Checks: feedback-more 21/21, keepopen 50/50, earlier 15/15, captions 11/11, hide 12/12, markagain 7/7, clipboard 10/10, wizard-picture 4/4, snips 21/22 (cloud-only LAS menu).
- 2026-12-10 (cloud): Feedback box (Hafiz 10 Dec: "the attach image doesnt show" in the bar's kept snips): pictures attached, pasted or dropped in the note box go into this PC's kept list too (keepSnip with { from, name }; feedback-store addKept keeps from file/pasted/dropped, else snip), so they count, show in the bar tray, survive Hide and other pages; loading kept into a note or an Edit keeps their kind and name. × on the note leaves them kept, as with bar snips. Checks: feedback-more 22/22 (1 new), markagain 8/8 (1 new), clipboard 10/10, captions 11/11, hide 12/12, keepopen 50/50, earlier 15/15, wizard-picture 4/4, test:feedback 38/38, snips 21/22 and feedback-browser 29/30 (cloud-only, as on main).
