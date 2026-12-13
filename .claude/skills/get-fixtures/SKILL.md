---
name: get-fixtures
description: Get the run 003 (or route2) test fixtures onto this machine so npm test, test:quick and the viewer browser checks can run. Use in a cloud thread before any test that says "no fixtures", or before /check-viewer.
argument-hint: "[run003|route2|both]"
---
Get the Robot360 test fixtures ($ARGUMENTS, default run003) and point the tests at them.

1. Already here? On a laptop with Drive, `<data folder>/fixtures/run003` is found by itself: run `npm run test:quick`.
   If it doesn't say `STOP fixture missing`, you're done.
2. In the cloud, copy them from Hafiz's computer (the Drive folder `Sync_Workspace\Legacy\Robot360_Data\fixtures`). This is
   read-only and copies about 125 MB for run003.
   - `device_list_dir` on `C:\Users\hafee\My Drive\Sync_Workspace\Legacy\Robot360_Data\fixtures` with `recursive: true`.
     If it only shows names, call `device_request_folder_access` once for that exact folder, which is approved for
     this project.
   - `device_stage_files` for every file under `run003/` (and `route2/` if asked). Skip `desktop.ini` and
     `.nav_maps/`, and keep at most 50 files per call. You need `pano/`, `frontcam/`, `x5/*.trailer`, the map folder
     (`full_cloud.pcd`, `occ_grid.*`, `.sessions/session_0/*`, `.optimizers/optimizer_0/loops.txt`), every file in
     `reference/`, and `run003/robot/map-20261203-162418_path.png`.
   - The files land in `/mnt/user-data/uploads/fixtures/run003/...` with the same layout. Wait a few seconds, then
     `export ROBOT360_FIXTURES=/mnt/user-data/uploads/fixtures/run003` (route2: `ROBOT360_FIXTURES_ROUTE2=.../route2`).
3. Check: `ROBOT360_FIXTURES=... npm run test:quick` must end with `all 10 checks passed` plus the pose-log PASS lines.
4. If the computer isn't reachable (device tools missing, or the desktop app is closed), say exactly that in one line,
   and use the public-dataset session (`tools/public-datasets/README.txt`) for viewer-only work. Never make up fixtures.

Never change or delete anything in the Drive fixtures folder. It is the shared reference.
