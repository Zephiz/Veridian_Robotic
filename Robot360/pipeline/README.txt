PIPELINE - the code behind New Session, Process Session, the pose logger and the site viewer
==========================================================================================

  robot360.mjs           one entry point: robot360 log | new | process | view | las | site | bim  (..\robot360.cmd)
  new-session.mjs        makes sessions\<date>_<name>\ from sessions\_template in the data folder
                         (--site <s> --floor <f> --route <r> puts the run in a site straight away)
  process-session.mjs    turns one session into viewer\ and qa\report.html (see ..\README.txt for the steps);
                         rebuilds the run's site at the end when session.json names one
  pose-logger.mjs        robot360 log: the robot's pose (1007/2) 10 times a second into <session>\robot\pose_log.jsonl,
                         read-only; --check = the 2-minute robot check (docs\POSE_LOGGER.md)
  site.mjs               robot360 site build|list [site]: (re)builds Robot360_Data\sites\<site>\ from its sessions
  pcd-to-las.mjs         robot360 las <pcd | map folder | session> [out.las]: every map point as LAS 1.2
  bim.mjs                robot360 bim import <model.ifc> --site <s> --floor <f> (or --session): the design model for
                         BIM compare (needs "npm install" once, for web-ifc); bim info: how it is placed
  camera_mount.json      first starting value for the camera fit; after a run the data folder's copy is used

  lib\paths.mjs          where the data folder is (Drive: My Drive\Sync_Workspace\Robot360_Data, or ROBOT360_DATA),
                         and its sessions\ and sites\ folders
  lib\util.mjs           ffmpeg/ffprobe helpers (decode check after every encode), logging, the step cache
                         (re-runs skip finished slow steps), hover-preview thumbnails
  lib\map.mjs            reads the robot map (occupancy grid, poses, lidar clouds), path check picture
  lib\poselog.mjs        reads pose_log*.jsonl and turns it into keyframes the sync and track code use
  lib\robotproto.mjs     the robot's UDP/TCP protocol (16-byte header + JSON), as the development guide describes it
  lib\insv.mjs           X5 gyro and frame times from the .insv
  lib\sync.mjs           robot <-> X5 timing, front-camera matching, export start check
  lib\bodyshift.mjs      robot-forward direction in every 360 frame
  lib\track.mjs          per-frame position and heading, sync turns, viewer data
  lib\calib.mjs          camera mount fit to the lidar, PCD reading, the viewer's web cloud
  lib\las.mjs            LAS 1.2 export of every map point (data\cloud_full.las), with a read-back check
  lib\site.mjs           sites: runs by start time, floors, stops, issues across runs, run reports
  lib\bim.mjs            IFC -> web model (data\bim or sites\<site>\bim\<floor>), point-pair alignment fit
  lib\qa.mjs             the QA report
  viewer-template\       the viewer copied into each session (see its README.txt)
  site-viewer\           the site viewer: runs of one site, compare at stops, issues, reports (see its README.txt)

Run from the Robot360 folder:  node pipeline\process-session.mjs [session] [--redo all|transcode,front,body,calib,cloud]
(--redo cloud also rewrites the LAS export)

Tests (from the repo folder). Fixtures: ROBOT360_FIXTURES, else <data folder>\fixtures\run003
  npm test   (quick: npm run test:quick)   test\smoke-run003.mjs (the processing steps against the reference outputs)
                                           and test\poselog-run003.mjs (pose-log path, stand-in log)
  test\fake-robot.mjs        a stand-in robot for trying the pose logger without the robot
  test\viewer-run003.mjs     builds a scratch viewer from the fixtures (then: viewer-template\serve.mjs --session <scratch>)
  Browser checks (Playwright + Chromium; each file's first lines say how to start it):
    test\viewer-browser.mjs  the viewer's tools, desktop and tablet (35 checks)
    test\measure-check.cjs   point cloud view and measuring against the cloud
    test\measure-drag-check.mjs  dragging a measurement's end on the floor plan, any session (17 checks)
    test\site-synthetic.mjs  makes a synthetic site from run 003 (labelled SYNTHETIC); test\site-browser.mjs checks it (25)
    test\bim-run003.mjs      BIM import on a stand-in office model (9 checks); test\bim-browser.mjs aligns and checks it (14)
  test\pano-standin.mjs      a STAND-IN 360 video rendered from the lidar, for cloud machines without the real video
  The public-dataset converter and its own checks: ..\..\tools\public-datasets\README.txt
