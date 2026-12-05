ROBOT360 - from a robot mapping run to a 360 viewer
====================================================

One command turns a mapping run (robot map + X5 360 video + front-camera video) into the 360 viewer with
floor plan, front camera and notes, plus a QA report that says whether everything lined up.

  New Session.cmd ...... makes sessions\<date>_<name>\ from the template, with a folder for each recording
  Process Session.cmd .. processes a session (pick from the list, or drag a session folder onto it)
  CHECKLIST.txt ........ what to do in the field and afterwards, Studio export settings, what the QA colours mean
  Robot Check.cmd ...... checks the robot answers pose requests (laptop on the robot Wi-Fi; read-only)
  Pose Logger.cmd ...... logs the robot path during a route run into the newest session (docs\POSE_LOGGER.md)
  robot360.cmd ......... robot360 log | new | process | view  (in PowerShell: .\robot360 log)

Folders
  Code and data live in two places:
    Desktop\Veridian_Robotic\Robot360\        (GitHub)  this README, the .cmd launchers, pipeline\
    My Drive\Sync_Workspace\Robot360_Data\    (Google Drive, same on every PC)  sessions\ and camera_mount.json
  The scripts find the Drive folder by themselves (<home>\My Drive\Sync_Workspace\Robot360_Data). To use another
  folder, set the ROBOT360_DATA environment variable to it. Without either, sessions\ go next to this README.

  sessions\_template\               (in the Drive folder) what New Session copies; its README.txt says what goes where
  sessions\<date>_<name>\           (in the Drive folder)
    session.json         name, notes; "inputs" can point at files elsewhere instead of copying them
    robot\ x5\ frontcam\ export\    the recordings (see WHERE FILES GO.txt in each session)
    viewer\              the finished viewer: "Open 360 Viewer.cmd". Copy this folder to share it.
    qa\report.html       checks, numbers and pictures
    work\                in-between files and log.txt (can be deleted; the next run then redoes the slow steps)
  camera_mount.json      last good camera fit, used as the start for the next run (pipeline\camera_mount.json
                         in git is only the first starting value)
  pipeline\              (in git) the scripts and the viewer template (see pipeline\README.txt)
  pipeline\viewer-template\Open 360 Viewer.cmd   tries the viewer template on the first recorded session

What "Process Session" does
   1. Finds the files.                     Needs: map folder, VID_..._00_....insv, the stitched export.
   2. Reads the robot map, checks the path lies on open floor, draws qa\path.png.
   3. Lines up X5 and robot time: the X5's gyro against every turn between robot keyframes, searched over the
      whole recording (clocks are not used, so device clocks don't need syncing).
   4. Checks the stitched export. If it's missing, prints the Studio settings and waits for it to appear.
   5. Makes the 4K playback copy (the slowest step, ~10 min for a 4 min run).
   6. Checks the export starts at the first recorded frame (picture motion vs. the LRV, and sound).
   7. Lines up the front camera by matching movement (whole run, then start/middle/end for drift).
   8. Tracks the robot body at the bottom of every 360 frame, which gives where "robot forward" is.
   9. Builds the per-frame position and heading; finds the sync turns.
  10. Fits where the camera sits on the robot (height, offsets, direction) by matching lidar edges with
      edges in 12 frames; packs the lidar cloud for notes, the cloud view and measuring (3 cm grid), and
      writes every map point to viewer\data\cloud_full.las for CloudCompare.
  11. Writes viewer\ and qa\report.html.
  Slow steps are remembered: running it again only redoes what changed. Notes in viewer\data are kept.
  Force a step again with:  node pipeline\process-session.mjs <session> --redo transcode,front,body,calib,cloud  (or all)

Needs: Node.js and ffmpeg on the PC that processes.
  winget install OpenJS.NodeJS.LTS
  winget install Gyan.FFmpeg
  Get the code on a new PC with:  git clone https://github.com/Zephiz/Veridian_Robotic  (not inside My Drive)

Run 003 (3 Dec 2026) is in the Drive folder's sessions\2026-12-03_run003. All its recordings are inside that folder
(robot\ x5\ frontcam\ export\), and session.json uses paths relative to it, so it works on any PC.
The first hand-made viewer for this run (with its notes) is in extras\360_viewer.
