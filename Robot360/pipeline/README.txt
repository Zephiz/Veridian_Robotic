PIPELINE - the code behind the Capture Wizard, Process, the viewer and the site viewer
=====================================================================================
How it fits together: docs\HOW_IT_WORKS.md. Robot and camera side: docs\HARDWARE.md.

  wizard\               the Capture Wizard (server.mjs = local page + jobs: robot check, session, Start/Stop all
                         recording, Collect, Stitch, Process, Update & restart; index.html the page; fixes.js the
                         "Try this" list of known problems; x5.local.json the X5 Wi-Fi name and password)
  robot360.mjs           one entry point: robot360 check | new | process | view | las | site | maps | bim | feedback
                         (..\robot360.cmd)
  robot-check.mjs        robot360 check: does the robot answer pose requests (1007/2, UDP and TCP)? read-only
  new-session.mjs        makes sessions\<date>_<name>\ from sessions\_template in the data folder
                         (--site <s> --floor <f> --route <r> puts the run in a site straight away)
  process-session.mjs    turns one session into viewer\ and qa\report.html (the 11 stages: docs\HOW_IT_WORKS.md);
                         stitches first when export\ is empty; --only stitch = just that (the wizard's Stitch step);
                         rebuilds the run's site at the end when session.json names one
  site.mjs               robot360 site build|list [site]: (re)builds Robot360_Data\sites\<site>\ from its sessions
  maps.mjs               robot360 maps list|save|import|use|align|accept: the map library (Robot360_Data\maps)
  pcd-to-las.mjs         robot360 las <pcd | map folder | session> [out.las]: every map point as LAS 1.2
  bim.mjs                robot360 bim import <model.ifc> --site <s> --floor <f> (or --session): the design model for
                         BIM compare (needs "npm install" once, for web-ifc); bim info: how it is placed
  feedback.mjs           robot360 feedback [list|show <id>|answer <id> <status> "<reply>"|reopen <id>|statuses]: what
                         people sent with the Feedback button (Robot360_Data\feedback), and the answers to it
  camera_mount.json      first starting value for the camera fit; after a run the data folder's copy is used

  lib\paths.mjs          where the data folder is (Drive: My Drive\Sync_Workspace\Legacy\Robot360_Data since 13 Dec, used
                         even where a setting still names Sync_Workspace\Robot360_Data; or ROBOT360_DATA),
                         and its sessions\ and sites\ folders
  lib\util.mjs           ffmpeg/ffprobe helpers (decode check after every encode), logging, the step cache
                         (re-runs skip finished slow steps), hover-preview thumbnails
  lib\map.mjs            reads the robot map (occupancy grid, poses, lidar clouds), path check picture
  lib\bag.mjs            reads the robot's on-board recording (ros2 bag .db3: /ODOM, else /tf) as path samples
  lib\poselog.mjs        reads older sessions' laptop pose_log*.jsonl; turns path samples into keyframes for sync and track
  lib\robotproto.mjs     the robot's UDP/TCP protocol (16-byte header + JSON), as the development guide describes it
  lib\safemove.mjs       puts finished outputs in place: the old file stays until the new one is complete, Drive's
                         busy refusals are tried again (test\safemove.mjs)
  lib\cut.mjs            route runs cut to the route (point 1 reached to the last point from robot\navstate.jsonl, else the on-board
                         recording's planner path /local_path, else the robot's movement)
  lib\navlog.mjs         read-only navigation-state log during a route run (1007/1 + pose) -> robot\navstate.jsonl
  lib\frontcam.mjs       records the robot's front and rear cameras on the NOS, copies and checks them (docs\HARDWARE.md)
  lib\stitch.mjs         finds the Insta360 MediaSDK and stitches the X5 clip (4K default, 8K on request)
  lib\x5ble.py, x5ble.mjs   the X5 over Bluetooth (Python + bleak): status, start, stop, camera Wi-Fi on
  lib\x5wifi.mjs, x5osc.mjs the X5 over its own Wi-Fi: the laptop hops to it, sends OSC commands, hops back
  lib\insv.mjs           X5 gyro and frame times from the .insv
  lib\sync.mjs           robot <-> X5 timing, front-camera matching, export start check
  lib\bodyshift.mjs      robot-forward direction in every 360 frame
  lib\track.mjs          per-frame position and heading, sync turns, viewer data
  lib\calib.mjs          camera mount fit to the lidar, PCD reading, the viewer's web cloud
  lib\edges.mjs          structural edges for Snap to edges (data/edges.json), with viewer-template\edges-core.js
  lib\edgealign.mjs      fine heading alignment of the 360 video to those edges, measured per frame on every run
  lib\las.mjs            LAS 1.2 export of every map point (data\cloud_full.las), with a read-back check
  lib\site.mjs           sites: runs by start time, floors, stops, issues across runs, run reports
  lib\maplib.mjs         map library: save a map folder (checked, never written over), floor.json (map in use),
                         map-to-map alignment (FFT correlation over turns, then ICP on the walls) and its overlay
  lib\bim.mjs            IFC -> web model (data\bim or sites\<site>\bim\<floor>), point-pair alignment fit
  lib\qa.mjs             the QA report
  viewer-template\       the viewer copied into each session (see its README.txt)
  site-viewer\           the site viewer: runs of one site, compare at stops, issues, reports (see its README.txt)

Run from the Robot360 folder:  node pipeline\process-session.mjs [session] [--redo all|transcode,front,body,calib,cloud]
(--redo cloud also rewrites the LAS export)

Tests (from the repo folder). Fixtures: ROBOT360_FIXTURES, else <data folder>\fixtures\run003
  Run 003 was recorded on the OLD mast (changed for a stiffer one before 9 Dec) and stitched in Studio, whose picture
  turns with the robot; the SDK stitch holds it still. Use the fixtures to test that code works, not to judge shake,
  stabilization or alignment numbers: for those use a run from 9 Dec on (2026-12-09_office_l3_route).
  npm test   (quick: npm run test:quick)   test\smoke-run003.mjs (the processing steps against the reference outputs)
                                           and test\poselog-run003.mjs (pose-log path, stand-in log)
  npm test also runs test\smoke-route2.mjs   (a route run: on-board .db3 path, robot-clock cameras, gyro lag;
                                           fixtures ROBOT360_FIXTURES_ROUTE2, else <data folder>\fixtures\route2)
  npm test also runs test\cut-route2.mjs     (cut to the route on route2: window, frame-exact cut video, shifted
                                           export check, track, events and robot-camera times; a made-up nav log)
  npm test also runs test\edgealign-run003.mjs  (edge alignment on run 003's real video, 25-45 s: heading error
                                           picture vs map with the 7 Dec track, after the heading check and after
                                           the edge alignment, judged on frames the fit never saw; before / after
                                           pictures in the out folder; about 35 s)
  test\edges-synthetic.mjs   (test:quick, no fixtures) the edges the ruler snaps to, in a SYNTHETIC room: corners, a
                             door, a double door, an opening to the ceiling, a crate's top; door widths within 2 cm (15)
  test\edgealign-synthetic.mjs  (test:quick, no fixtures, 1 s) the edge alignment on a rendered room with known heading
                             errors (+1.3, -2.2, +0.4, +3.6 deg) found within 0.1 deg, a blank picture not a match (6)
  test\camdir-synthetic.mjs  (test:quick, no fixtures) camera direction steadying (lib/track.mjs): a picture held still
                             in the building has its step wobble smoothed out, drift and turns kept; a picture that
                             turns with the robot (Studio stitch) is left exactly as it is (8)
  test\stepkey-synthetic.mjs (test:quick, no fixtures) step cache keys (lib/util.mjs sameStepKey): file times may
                             differ by up to 2 s (Google Drive shifts them by a few ms), names, sizes, settings not (10)
  npm run test:maps (also in npm test; no fixtures needed, about 10 s)
                             test\maps-synthetic.mjs: map library + alignment on SYNTHETIC maps (13 checks)
  test\lan-share.mjs         network sharing: QR codes, addresses, firewall verdicts, viewer + site viewer on the network
  test\outside-share.mjs     Share outside this network (viewer-template\outside.mjs): view only / can edit, password,
                            this PC only, start / link / stop, cloudflared ends with the server (test\fake-cloudflared.mjs
                            stands in for cloudflared: no internet). [--site-data <folder>] adds the site viewer
                             and --local-only (no fixtures; --site-data <folder from compare-synthetic> adds the site)
  npm run test:feedback      test\feedback-store.mjs: the Feedback button's store, HTTP side and CLI (no fixtures, 1 s)
  test\wizard-x5-partial-browser.mjs  Check X5 answered over Bluetooth but not over its Wi-Fi: amber, not green (f2f0);
                             a full answer green, a failure red (the X5 is answered by the test)
  test\drivecopy.mjs         New session on Google Drive: template copy retried on ECONNRESET/EBUSY, a file that keeps
                             failing is skipped and named, new-session.mjs makes the session (no fixtures; also in test:quick)
  npm run test:space         test\space-synthetic.mjs: the free-space check before Process on made-up drives (temp folder,
                             session folder, Google Drive's cache) and the temp folder setting (no fixtures; also in test:quick)
  test\feedback-browser.mjs the Feedback button in a browser: picture of the screen (360, cloud), box, note, saved
                             context, answers, phone / tablet, and with --site / --wizard the site viewer and the wizard.
                             It sends feedback: serve a scratch data folder (ROBOT360_DATA=<scratch>), never Robot360_Data
  test\feedback-earlier-browser.mjs  "Sent earlier": a picture opens large (arrows through the added ones), an item opens
                             with its whole note, pictures and answer, Esc steps back; phone (15). Sends one item: scratch data only
  test\feedback-snips-browser.mjs  the marking bar as icons; + keeps snips for one note across pages (two servers);
                             Note sends them all; edit and delete from Sent earlier; the 360 view's bar folded into
                             one menu (feb9); the same rail size in 360 and Cloud (b1af); phone (23). Scratch data only:
                             ROBOT360_DATA and ROBOT360_FEEDBACK_KEPT=<scratch>/kept on both servers
  test\feedback-captions-browser.mjs  a caption under each kept snip and picture: kept with the snip, shown in the note box,
                             saved per picture, shown in Sent earlier, changed in Edit; each snip keeps what was open,
                             the app version, the device and the last browser errors (stored, not shown)
  test\wizard-restart-busy.mjs  what holds up Update & restart: a running check does not, an X5 command does (reads
                             /api/status only, never restarts)
  test\wizard-opening-browser.mjs  the wizard's Results buttons while they wait: "Starting the 360 viewer…" until the
                             viewer answers, What's new still opens meanwhile (the opening is stood in for)
  test\feedback-markagain-browser.mjs  Reselect / Select area keep the note, kind, name and added pictures; a
                             new box starts empty; Reselect and Remove area under the picture, Remove area keeps the note
  test\feedback-wizard-picture-browser.mjs  the wizard's Feedback picture matches the page (closed <details> not drawn,
                             a519); the Thank-you box has no + Snip or Hide (5fca)
  test\feedback-clipboard-browser.mjs  a copied picture: the pill under the marking bar (with its preview) only while
                             one is copied, it becomes the note's picture; Ctrl+V while marking; Note without a snip
  test\feedback-more-browser.mjs  paste and drop a picture, shapes in the highlighter, + Add area in the Add pictures row, Feedback
                             on the open box (a second box; the first comes back as it was), paste in Edit
  test\feedback-hide-browser.mjs  Hide in the Feedback box: the note is kept while the page is used, Feedback carries on
  test\feedback-keepopen-browser.mjs  pressing Feedback leaves open menus, popovers, panels, focused fields and measuring
                             as they were, on the picture and afterwards: viewer desktop / tablet / phone, site page,
                             compare page, a run's viewer, wizard (50 checks with --site and --wizard; sends nothing)
  test\wizard-clear-browser.mjs  capture wizard, no robot or X5 (their answers are stood in): Clear stops waiting for a
                             check still running (Check X5), a busy button stays busy through re-renders, Start all
                             recording is not dropped, a stopped Process says why on its failed row (16 checks;
                             ROBOT360_DATA=<scratch with sessions/<name>/> node wizard/server.mjs --no-open --port 8399)
  npm run test:safemove      test\safemove.mjs: lib\safemove.mjs with Drive's refusals made up (busy, other drive,
                             copy refused, swap refused, folders); no fixtures, under 1 s
  node test\legacy-data.mjs  (in test:quick) lib\paths.mjs after the move to Sync_Workspace\Legacy\Robot360_Data: found
                             there, wins over a new Sync_Workspace\Robot360_Data, old settings follow it; no fixtures, 1 s
  npm run test:navlog        test\navlog-fake.mjs: lib\navlog.mjs against the stand-in robot with a made-up navigation
                             timeline (stop wait, obstacle error, out of range, end); no robot, no fixtures, about 12 s
  test\fake-robot.mjs        a stand-in robot for trying robot360 check without the robot (--host 127.0.0.1);
                             --nav / --silent play a made-up navigation-state timeline
  test\viewer-run003.mjs     builds a scratch viewer from the fixtures (then: viewer-template\serve.mjs --session <scratch>)
  Browser checks (Playwright + Chromium; each file's first lines say how to start it):
    test\viewer-browser.mjs  the viewer's tools, desktop and tablet (35 checks)
    test\viewer-layout-browser.mjs  laptop screen layout (1536 x 730): run box top left, notes list and robot camera
                             with the details open, 360|Cloud switch inside its frame, rail fits, free-view cone
                             follows a drag, measurements Clear / Undo (15 checks; 17 with a front-camera video)
    test\measure-check.cjs   point cloud view and measuring against the cloud
    test\camera-height-browser.mjs  camera height in the Display menu: default, set, saved, reload, Fitted (13 checks)
    test\viewer-shot.mjs     read-only evidence screenshots of ANY viewer, a real session too (8 checks; --phone adds 2)
    test\measure-drag-check.mjs  dragging a measurement on the floor plan and in the 360 view, any session (37 checks)
    test\measure-synthetic.mjs  renders a SYNTHETIC room with known sizes (12 x 6 x 2.6 m, pillar, crate) and its cloud,
                             no fixtures needed; test\measure-browser.mjs checks the ruler on it against the true sizes:
                             360 / cloud, Level / Vertical / Shift, snap to ends, 360 <-> Cloud keeps the selected one,
                             dragging in the cloud and the 360 view, Delete + Undo, Ctrl+Z, tablet (31);
                             test\tapecheck-browser.mjs checks the tape check on it: the "mast moved" case (viewer told
                             1.35 m, video at 1.20 m), typing tape lengths, the camera height fit finding 1.20 m, Use,
                             the scale fit, the printed tape sheet and report, CSV, tablet (27)
                             test\edges-browser.mjs checks Snap to edges on it: the toggle button (on by default, turns
                             off and stays off), the room's corners found, five edge-to-edge sizes within 2 cm (9)
    test\steady-browser.mjs  Steady view (Display menu) on the run 003 test viewer: on by default, steadier following
                             the robot, switching keeps the view, plan directions exact, Locked holds in a turn, remembered (7)
    test\site-synthetic.mjs  makes a synthetic site from run 003 (labelled SYNTHETIC); test\site-browser.mjs checks it (25)
    test\compare-synthetic.mjs  renders a room as three SYNTHETIC runs (no fixtures needed); test\compare-browser.mjs
                             checks compare playback on it: both sides play, follow, turn, switch dates, tablet / phone, unlinked sides turn alone (26)
                             test\nav-browser.mjs on the same site: the Robot360 bar on every page (order, current, greyed), Back to
                             the same moment and direction from site, compare and report, Share menu one option at a time, Open 360
                             per run and stop, phones / tablets folded, and with --wizard the wizard's bar (57)
                             test\comments-history-browser.mjs on the same site: Comments and History tabs on the note card,
                             typed names never remembered, live Inspection sync, site page issue drawer, run report, print and CSV (19)
    test\comments-history.mjs  (test:quick, no fixtures) note/issue comments and change history in lib\site.mjs and viewer-template\serve.mjs (16)
    test\bim-run003.mjs      BIM import on a stand-in office model (9 checks); test\bim-browser.mjs aligns and checks it, with the ruler, phones and tablet (19)
  test\pano-standin.mjs      a STAND-IN 360 video rendered from the lidar, for cloud machines without the real video
  The public-dataset converter and its own checks: ..\..\tools\public-datasets\README.txt
