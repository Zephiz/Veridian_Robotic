ROBOT360 - from a robot run to a 360 viewer
===========================================

One command turns a run (robot map and path + X5 360 video + front-camera video) into the 360 viewer with
floor plan, front camera, notes, measuring and the point cloud, plus a QA report that says whether everything lined up.
The run can be a mapping run (the map holds its path) or a route run on an existing map (the pose logger records the
path). Repeat runs of the same route become a site: compare at stops, issues across runs, run reports.

  New Session.cmd ...... makes sessions\<date>_<name>\ from the template, with a folder for each recording
  Process Session.cmd .. processes a session (pick from the list, or drag a session folder onto it)
  CHECKLIST.txt ........ what to do in the field and afterwards, Studio export settings, what the QA colours mean
  Capture Wizard.cmd ... capture day, one step at a time with buttons: robot check, session, pose logger, copy map,
                         notes (pipeline\wizard\; read-only toward the robot; keep its window open while logging)
  Robot Check.cmd ...... checks the robot answers pose requests (laptop on the robot Wi-Fi; read-only)
  Pose Logger.cmd ...... logs the robot path during a route run into the newest session (docs\POSE_LOGGER.md)
  Open Site.cmd ........ opens the site viewer (every run of a site; pipeline\site-viewer\README.txt)
  robot360.cmd ......... robot360 log | new | process | view | las | site | bim  (in PowerShell: .\robot360 log)
                         Capture days step by step: docs\MONDAY_RUNBOOK.md

Folders
  Code and data live in two places:
    Desktop\Veridian_Robotic\Robot360\        (GitHub)  this README, the .cmd launchers, pipeline\
    My Drive\Sync_Workspace\Robot360_Data\    (Google Drive, same on every PC)  sessions\ and camera_mount.json
  The scripts find the Drive folder by themselves: Sync_Workspace\Robot360_Data in My Drive (home folder or a drive
  letter such as G:), in a shortcut to a shared folder (G:\.shortcut-targets-by-id\...) or in a shared drive. If there is
  none or more than one, the wizard asks once and remembers it for that laptop (Robot360\data_folder.local.json, not in
  git). ROBOT360_DATA (environment variable) overrides it.

New laptop setup (to record or process)
  1. winget install OpenJS.NodeJS.LTS   and   winget install Gyan.FFmpeg   (ffmpeg only to process)
     Recording laptops also: winget install Python.Python.3.12   then (new window)   python -m pip install bleak
     (the wizard drives the X5 over Bluetooth with it; without it, the X5 goes over its Wi-Fi, slower)
  2. git clone https://github.com/Zephiz/Veridian_Robotic  to the Desktop (not inside Google Drive)
     To update later: press "Update & restart" at the top of the wizard page, or double-click "Update (git pull).cmd"
     in the Veridian_Robotic folder. "Capture Wizard.cmd" is in that folder too.
  3. Google Drive for desktop, signed in. Add the shared Sync_Workspace folder to My Drive (Add shortcut) if it isn't there.
  4. Double-click Robot360\Capture Wizard.cmd. The top bar shows where sessions are saved; if it says
     "set the data folder", step 1 walks through it once.
  5. Stitching uses the shared Drive copy of the Insta360 SDK in Sync_Workspace\Tools\Insta360_SDK, unpacked once per
     laptop by itself (licensed: never into git). Without Drive, export the 360 video in Insta360 Studio instead.

  sessions\_template\               (in the Drive folder) what New Session copies; its README.txt says what goes where
  sessions\<date>_<name>\           (in the Drive folder)
    session.json         name, notes; "inputs" can point at files elsewhere instead of copying them;
                         "site", "floor", "route" put the run in a site (robot360 new "<name>" --site office --floor L3)
    robot\ x5\ frontcam\ export\    the recordings (see WHERE FILES GO.txt in each session)
    viewer\              the finished viewer: "Open 360 Viewer.cmd". Copy this folder to share it.
    qa\report.html       checks, numbers and pictures
    work\                in-between files and log.txt (can be deleted; the next run then redoes the slow steps)
  sites\<site>\         (in the Drive folder) built from the sessions that name the site: site.json, issues.json,
                         reports\, snapshots\, and bim\<floor>\ for a design model
  camera_mount.json      last good camera fit, used as the start for the next run (pipeline\camera_mount.json
                         in git is only the first starting value)
  pipeline\              (in git) the scripts and the viewer template (see pipeline\README.txt)
  pipeline\viewer-template\Open 360 Viewer.cmd   tries the viewer template on the first recorded session

What "Process Session" does
   1. Finds the files.                     Needs: map folder, VID_..._00_....insv, the stitched export.
   2. Reads the robot map, checks the path lies on open floor, draws qa\path.png. The path comes from the
      pose log (robot\pose_log.jsonl) when the session has one, else from the mapping run's poses.txt.
   3. Lines up X5 and robot time: the X5's gyro against every turn between robot keyframes, searched over the
      whole recording (clocks are not used, so device clocks don't need syncing).
   4. Stitches the 360 video with the Insta360 MediaSDK when export\ is empty (4K; --stitch 8k for full size).
      Without the SDK on this PC (or with --stitch studio) it prints the Studio settings and waits for an export.
   5. Makes the 4K playback copy (the slowest step, ~10 min for a 4 min run), decode-checked, and one small
      picture per second for the timeline and floor-plan hover previews (viewer\data\thumbs).
   6. Checks the export starts at the first recorded frame (picture motion vs. the LRV, and sound).
   7. Lines up the front camera by matching movement (whole run, then start/middle/end for drift).
   8. Tracks the robot body at the bottom of every 360 frame, which gives where "robot forward" is.
   9. Builds the per-frame position and heading; finds the sync turns.
  10. Fits where the camera sits on the robot (height, offsets, direction) by matching lidar edges with
      edges in 12 frames; packs the lidar cloud for notes, the cloud view and measuring (3 cm grid), and
      writes every map point to viewer\data\cloud_full.las for CloudCompare.
  11. Writes viewer\ and qa\report.html. If session.json names a site, rebuilds that site.
  Slow steps are remembered: running it again only redoes what changed. Notes in viewer\data are kept.
  Force a step again with:  node pipeline\process-session.mjs <session> --redo transcode,front,body,calib,cloud  (or all)

Needs: Node.js and ffmpeg on the PC that processes.
  winget install OpenJS.NodeJS.LTS
  winget install Gyan.FFmpeg
  BIM compare only: "npm install" once in Desktop\Veridian_Robotic (web-ifc).
  Get the code on a new PC with:  git clone https://github.com/Zephiz/Veridian_Robotic  (not inside My Drive)

Viewer keys and tools: pipeline\viewer-template\README.txt (or ? / H in the viewer).

Run 003 (3 Dec 2026, a mapping run; QA verdict ok since the 5 Dec fixes) is in the Drive folder's sessions\2026-12-03_run003. All its recordings are inside that folder
(robot\ x5\ frontcam\ export\), and session.json uses paths relative to it, so it works on any PC.
The first hand-made viewer for this run (with its notes) is in extras\360_viewer.
