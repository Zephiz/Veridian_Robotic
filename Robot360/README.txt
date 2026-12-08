ROBOT360 - OPERATOR GUIDE
=========================

A route run (the robot walks a saved route with the Insta360 X5 on its mast) becomes a 360 walkthrough: floor plan,
front and rear cameras, notes, measuring, the point cloud (and LAS), a QA report, and, for repeat runs of a route,
the site viewer (compare at stops, issues across runs, run reports).
How it works inside: docs\HOW_IT_WORKS.md. Robot and camera details: docs\HARDWARE.md. Plan and status: docs\STATUS.md.

  Capture Wizard.cmd ... everything, one step at a time with buttons (also in the Veridian_Robotic folder).
                         Its window starts minimised in the taskbar; Quit (top right of the page) stops it.
                         If it stops with an error, its log opens in Notepad (%LOCALAPPDATA%\Robot360\wizard.log).
  Process Session.cmd .. process a session without the wizard (pick from the list, or drag a session folder onto it)
  Open Site.cmd ........ the site viewer (every run of a site)
  robot360.cmd ......... robot360 check | new | process | view | las | site | bim   (in PowerShell: .\robot360 ...)
  ..\Update (git pull).cmd   get the latest code (or "Update & restart" at the top of the wizard page)


NEW LAPTOP SETUP (to record or process)
  1. winget install OpenJS.NodeJS.LTS   and   winget install Gyan.FFmpeg   and   winget install Git.Git
     Recording laptops also: winget install Python.Python.3.12   then (new window)   python -m pip install bleak
     (the wizard drives the X5 over Bluetooth with it; without it, the X5 goes over its Wi-Fi, slower)
  2. git clone https://github.com/Zephiz/Veridian_Robotic  to the Desktop (not inside Google Drive)
  3. Google Drive for desktop, signed in. Add the shared Sync_Workspace folder to My Drive (Add shortcut) if it isn't
     there. Sessions go to Sync_Workspace\Robot360_Data; the stitcher comes from Sync_Workspace\Tools\Insta360_SDK
     (licensed: never into git).
  4. Double-click Capture Wizard.cmd. The top bar shows where sessions are saved; if it says "set the data folder",
     step 1 walks through it once.
  BIM compare only: "npm install" once in the Veridian_Robotic folder (web-ifc).


A ROUTE RUN (Capture Wizard, Route capture tab)
  Before (on internet): Update & restart in the wizard. X5 and robot charged, X5 card has room, X5 on the mast in
  the marked mount, same height and direction as last time.
  1. Which run?        Type or pick site, floor and route; Start this run makes the session folder.
  2. Record the run    Laptop on the robot Wi-Fi, robot standing at the start of the route.
                       Check robot + X5, then Start all recording (path on the robot, front and rear cameras, X5).
                       Run the saved route on the controller. Back at the start: Stop all recording.
                       Something went wrong? Start the whole run again: delete or set aside that attempt.
                       The top bar says if the robot is out of range (it keeps recording on the robot).
  3. Collect the files Copies the map, the path recording and the cameras from the robot, then the X5 clip
                       (over its Wi-Fi, or from the card in a card reader). Originals are never changed.
                       Then put the laptop on a Wi-Fi with internet so Drive uploads the session.
  4. Stitch            The Insta360 SDK stitches the 360 video at 4K into export\ (about as long as the run).
  5. Process and view  15-25 min, can run unattended. Any laptop with this code, ffmpeg and Drive can do it.
                       Then open the viewer, or the site viewer for a run in a site.
  A staged-changes run (repeat inspection with changes set up on purpose) adds a "Stage the changes" step.

A MAPPING RUN (Capture Wizard, Map a floor tab)
  The wizard shows the steps and the commands to copy; you run them in your own SSH window (ssh user@10.21.31.106):
  sudo drmap mapping -n <name>, walk the route with the controller (smooth, loops back through places already
  seen), one turn on the spot about 90 deg left and back at the end, stand 5 s, sudo drmap stop_mapping.
  The new map becomes the active one. Then Collect, Stitch, Process as above.

WITHOUT THE WIZARD (command line, in this folder)
  .\robot360 check                     does the robot answer? (read-only, laptop on the robot Wi-Fi)
  .\robot360 new "<name>" --site office --floor L3 --route l3-loop
  .\robot360 process [session] [--redo all|stitch,transcode,front,body,calib,cloud] [--stitch 4k|8k|studio]
  .\robot360 view --session <name>     (--lan: tablets on the same Wi-Fi open the printed address)
  .\robot360 view --site <site>        .\robot360 site build <site>
  .\robot360 las <pcd|map|session>     every map point as LAS (CloudCompare)
  Without the SDK on a laptop (or --stitch studio), Process waits for an Insta360 Studio export in export\:
  do NOT trim the start, FlowState ON, Tilt Recovery / Jitter restoration OFF, 360 Video 4K or larger,
  frame rate "match source".


IF THE QA REPORT SHOWS RED OR YELLOW (the wizard's "Try this" under each problem says what to do)
  X5 <-> robot timing       Too few turns to time on, or the X5 started after the robot's recording. Redo if red.
  Gyro drift                Shows on every run (the X5 gyro against the robot path); fine unless the path looks wrong.
  Export start              The start was trimmed in Studio. Corrected automatically; re-export untrimmed if it says
                            the picture and sound disagree.
  Front / rear camera       The camera recording doesn't move with the robot, or covers a different run.
  Camera direction fit      Check the red-line pictures; dark or featureless places can confuse it.
  Robot body tracking       Something covered the bottom of the 360 picture (cable, hand, bag on the robot).

SHARING
  Copy the session's viewer\ folder; the other person double-clicks "Open 360 Viewer.cmd" (needs Node.js).
  Viewer keys and tools: pipeline\viewer-template\README.txt (or ? / H in the viewer).
