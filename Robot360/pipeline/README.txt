PIPELINE - the code behind New Session and Process Session
==========================================================

  new-session.mjs        makes sessions\<date>_<name>\ from sessions\_template in the data folder
  process-session.mjs    turns one session into viewer\ and qa\report.html (see ..\README.txt for the steps)
  camera_mount.json      first starting value for the camera fit; after a run the data folder's copy is used
  lib\paths.mjs          where the data folder is (Drive: My Drive\Sync_Workspace\Robot360_Data, or ROBOT360_DATA)
  lib\util.mjs           ffmpeg/ffprobe helpers, logging, the step cache (re-runs skip finished slow steps)
  lib\map.mjs            reads the robot map (occupancy grid, poses, lidar clouds), path check picture
  lib\insv.mjs           X5 gyro and frame times from the .insv
  lib\sync.mjs           robot <-> X5 timing, front-camera matching, export start check
  lib\bodyshift.mjs      robot-forward direction in every 360 frame
  lib\track.mjs          per-frame position and heading, sync turns, viewer data
  lib\calib.mjs          camera mount fit to the lidar, PCD reading, the viewer's web cloud
  lib\las.mjs            LAS 1.2 export of every map point (data\cloud_full.las), with a read-back check
  pcd-to-las.mjs         the same for any PCD or map folder:  robot360 las <pcd | map folder | session> [out.las]
  lib\qa.mjs             the QA report
  viewer-template\       the viewer copied into each session (see its README.txt)

Run from the Robot360 folder:  node pipeline\process-session.mjs [session] [--redo all|transcode,front,body,calib,cloud]
(--redo cloud also rewrites the LAS export)
