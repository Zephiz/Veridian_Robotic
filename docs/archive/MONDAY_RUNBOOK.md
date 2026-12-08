# Capture runbook: Monday 7 Dec (office) and Tuesday 8 Dec (repeat)

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.

One page to print or keep on the phone. It pulls together [POSE_LOGGER.md](POSE_LOGGER.md),
[INSPECTION_VIEWER_PLAN.md](../design/INSPECTION_VIEWER_PLAN.md) (sections 5 and 7) and `Robot360/CHECKLIST.txt`; those stay
the reference if anything here is unclear.

**What these two days give the demo:** two real level-3 runs of the same route (compare at stops, issues across
runs), a level-2 capture for the level picker, the first real pose-logger evidence, and tape distances to check
measuring against.

**Who does what:** every robot movement, route setting, mapping and map switch is done by you with the controller or
SSH. Nothing here moves the robot or changes its maps by itself. The pose logger and the robot check only ask the
robot questions (read-only).

**Never:** change the robot clock (no NTP, no time sync), touch the original X5 files (`.insv`, `.lrv`), or put the
Insta360 SDK in git or Drive.

Robot addresses: NOS (navigation) `10.21.31.106`, GOS (user apps) `10.21.31.104`, services `10.21.31.103`.
SSH user `user`, password `'`. Commands below are typed in PowerShell in `Desktop\Veridian_Robotic\Robot360`
(PowerShell needs the `.\` in `.\robot360`).

---

## 0. Before you leave the office Wi-Fi (needs internet)

- [ ] Laptop, in `Desktop\Veridian_Robotic`: `git pull`. Check that `Robot360\Robot Check.cmd`,
      `Robot360\Pose Logger.cmd` and `Robot360\Open Site.cmd` are there.
- [ ] `node --version` prints 18 or newer.
- [ ] Robot, X5 and controller charged.
- [ ] X5 card has room: about 1.5 GB per minute at 8K. Monday is a route run, a mapping run and maybe a second
      route run, so allow for about 45 minutes of recording (about 70 GB), or empty the card first (after the
      files are safely copied off).
- [ ] X5 in the marked mount on the robot, same height and direction as run 003; 360 video mode, 29.97 fps, same
      settings as last time.
- [ ] Bring: tape measure or laser meter, masking tape and a marker, phone for photos, this page.

## 1. Monday: robot check on the robot Wi-Fi (about 5 minutes)

Robot on, standing, on the office level-3 map.

- [ ] Connect the laptop to the robot Wi-Fi (`CA9B_NO...`).
- [ ] Double-click **`Robot Check.cmd`**. If Windows asks whether Node.js may use the network, allow it.
      It must end with `RESULT: PASS`, `localisation OK` and a confidence near 1.
- [ ] While you move the robot with the controller (you're setting the route anyway), run the check again:
      x, y and heading change and localisation stays OK.
- [ ] Copy both outputs (window text) into a text file for us: `extras\robot_check.txt` in the first session
      (step 3), or anywhere for now.
- [ ] Note the active map's real name (read-only):

      ssh user@10.21.31.106 "readlink -f /var/opt/robot/data/maps/active"

      Level-3 map name: `____________________________` (you need it for copying and for switching back tonight).

**If it says FAIL:**
1. `ping 10.21.31.103`. No reply means the laptop isn't on the robot network.
2. Allow Node.js through the Windows firewall and run the check again.
3. Try once from a terminal: `.\robot360 log --check --heartbeat`.
4. If only TCP works, use `.\robot360 log --tcp` instead of `Pose Logger.cmd` for every run below.
5. If localisation is LOST: relocalise the robot on the level-3 map before the route run.
6. Still failing: record the run anyway (X5 and front camera) and use the backup in section 9.

## 2. Monday: read-only checks (about 15 minutes, any time the robot is on)

These only read. They decide whether per-stop lidar scans (change flags) are possible later.

- [ ] Lidar topic, on the GOS as root:

      ssh user@10.21.31.104
      su
      source /opt/robot/scripts/setup_ros2.sh
      ros2 topic list
      ros2 topic info /LIDAR/POINTS
      ros2 topic hz /LIDAR/POINTS              (Ctrl+C after about 10 s)
      ros2 topic echo /LIDAR/POINTS --no-arr | head -n 30     (header: frame_id, width, height)
      df -h /home

      If `/LIDAR/POINTS` has no data, note it and stop there: the vendor guide says it depends on
      `multicast-relay.service`; don't change services without asking us first.
- [ ] Pose topic names on the NOS (needed only for the backup in section 9):

      ssh user@10.21.31.106
      source /opt/robot/scripts/setup_ros2.sh
      ros2 topic list | grep -i -E "pose|odom|loc"

- [ ] Paste all of it into `extras\robot_checks.txt` in the first session.
- [ ] Answer, if you can see it: **Q1** Is the active level-3 map the same as run 003's (`map-20261203-162418`)?
      Yes = run 003 joins the office site as its first level-3 run. **Q2** Does the map folder hold one
      `occ_grid.pgm` or several `occ_grid_<n>.pgm`? (We assume one map per floor.)

## 3. Monday: set the level-3 route (you, with the controller)

- [ ] Set the route with **task points (stops)** where the robot holds still. Stops are what runs are compared at,
      so put them at places worth comparing: doors, the plant room, a corridor junction, and the spots where you'll
      stage Tuesday's changes (section 7).
- [ ] **Save the route.** Tuesday repeats exactly this route. Route name for our files: `l3-loop`.

## 4. Monday run 1: level-3 route run (X5 + pose logger)

Sync rule: the X5 must be recording before the robot moves. Route runs need no sync turns (dropped 7 Dec, Hafiz):
the X5 is timed against the route's own turns, which on the 7 Dec run fitted 9x better than any other offset. The
QA check "Timing is unambiguous" says so if a route is too straight. The level-2 mapping walk keeps its turns.

- [ ] New session (works offline; Drive uploads later):

      .\robot360 new "office L3 route" --site office --floor L3 --route l3-loop

- [ ] Double-click **`Pose Logger.cmd`**. The window shows the session name and a line like
      `00:12  121 poses (10.0/s)  x 3.41 y -1.07 hdg 87  localised 0.95`. Leave it open for the whole run.
- [ ] Start the front-camera recording on the controller.
- [ ] Press record on the X5. Write the time: `____:____`
      (Or use **Start X5** in the wizard, which works over the X5's Wi-Fi and takes about 20 s. See
      `docs/X5_OSC.md`. Those clips come out as .mp4, and stitching them is not tested yet, so press the camera's
      button for real runs.)
      (New, not yet tried with the robot: the wizard's **Start all recording** starts the on-board pose recording,
      the robot's own front and rear cameras and the X5 in one press, and **Stop all recording** stops them. Copy
      then pulls the robot camera files in and deletes the robot copies once each is checked. Same .mp4 caveat.
      In the wizard all of this is one step, **Record the run**: check, start, stop and start over in one place.)
- [ ] Start the saved route on the controller. The robot walks it by itself. Keep people out of the X5's view at
      the stops where you can.
- [ ] Route done, robot back at the door. (No stand-still at the start or end any more: the X5 is timed against
      the route's own turns.)
- [ ] Stop the X5, then stop the front-camera recording.
- [ ] **Ctrl+C** in the logger window. Note the pose count it prints: `________`
      (Closed it by mistake? A copy is in `%TEMP%\robot360_poselog\`.)
- [ ] Copy the active map into the session's `robot\` folder (password `'`), using the name from step 1:

      scp -r user@10.21.31.106:/var/opt/robot/data/maps/<level-3 map name> "<session folder>\robot\"

      Keep `robot\pose_log.jsonl`: it's this run's path. The map's own `poses.txt` is from the mapping day and is
      ignored.
- [ ] Note in `extras\notes.txt`: start time, stops the robot missed or skipped, anything odd.

## 5. Monday: tape measurements (about 30 minutes)

**Dropped on 8 Dec: tape measurements are no longer part of a run.** Kept below only as a record.

About five distances, used to check measuring in the 360 view and the point cloud, and in the demo.

- [ ] Measure: a door width, a corridor width, a room length, a floor-to-ceiling height, one long diagonal.
- [ ] Pick ends you can click in the viewer: corners, door frames, the edge of a skirting board. Mark each end with
      masking tape and a number (1a/1b, 2a/2b ...), and take a phone photo of each.
- [ ] Measure each twice. Write them in the level-3 session's `extras\tape_measurements.txt`, one line each:

      # name | from - to | metres | tool | nearest stop
      1 | door width, plant room | left frame - right frame, at 1.0 m height | 0.915 | tape | stop 4

- [ ] Leave the tape marks on until after Tuesday's run (they help find the same points again).

## 6. Monday: level 2

### 6a. Level-2 mapping run, with the X5 recording

A mapping run writes its own path (`poses.txt`) and cloud, so it's a complete level-2 capture on its own.
**Don't run the pose logger for it**: `process` would use the log instead of the mapping run's own path, which is
the one we've tested (run 003).

- [ ] Bring the robot to level 2.
- [ ] New session:

      .\robot360 new "office L2 mapping" --site office --floor L2 --route l2-mapping

- [ ] Start the front-camera recording, then press record on the X5.
- [ ] Start mapping on the NOS (this makes the new map **active**, which the level-2 route run needs):

      ssh user@10.21.31.106
      sudo drmap mapping -n office-L2

      Wait for "Building map".
- [ ] Robot stands still **10 s**, **sync turn**, stand **2 s**.
- [ ] Walk the mapping route with the controller: smooth, no sharp turns, make loops (come back through places
      already seen), doors open, few people walking about.
- [ ] Sync turn, stand **5 s**.
- [ ] `sudo drmap stop_mapping` (run it again if it stutters), wait for the end message.
- [ ] Stop the X5, then the front-camera recording.
- [ ] Copy the new map folder (its name starts `office-L2-`):

      ssh user@10.21.31.106 "ls -t /var/opt/robot/data/maps | head -n 3"
      scp -r user@10.21.31.106:/var/opt/robot/data/maps/<office-L2-... name> "<session folder>\robot\"

      Level-2 map name: `____________________________`

### 6b. Level-2 route run, only if time allows

- [ ] `Robot Check.cmd`: PASS and localised on the level-2 map (`readlink` from step 1 shows the `office-L2-...` map).
- [ ] Set and save a level-2 route with a few stops (route name for our files: `l2-loop`).
- [ ] New session: `.\robot360 new "office L2 route" --site office --floor L2 --route l2-loop`
- [ ] Then exactly as run 1 (section 4): Pose Logger, front camera, X5, 10 s, route, 5 s still, stop
      X5 and front camera, Ctrl+C, copy the **level-2** map into `robot\`.

### 6c. Switch the active map back to level 3 (Monday evening, before Tuesday)

Mapping made level 2 the active map. Tuesday's run needs level 3.

- [ ] Bring the robot back to level 3, then on the NOS:

      sudo drmap apply /var/opt/robot/data/maps/<level-3 map name from step 1>

- [ ] **Reboot the robot** (the vendor guide says activation needs a reboot).
- [ ] Check: `ssh user@10.21.31.106 "readlink -f /var/opt/robot/data/maps/active"` shows the level-3 name.
- [ ] Relocalise on level 3 if needed, then `Robot Check.cmd`: PASS, localisation OK.
- [ ] **Q3** Is the saved level-3 route still on the controller after the switch? If not, set it again with the
      same stops in the same order, and tell us (stop numbers must match Monday's).

## 7. Tuesday 8 Dec: the same level-3 route again

- [ ] On the office Wi-Fi first: `git pull` (the viewer is still being improved).
- [ ] Same X5 mount, settings and card check as section 0. Lights as on Monday, if you can.
- [ ] **Stage a few real changes before the run**, at or near stops, and write each one in the new session's
      `extras\staged_changes.txt` (what, where, nearest stop) with a phone photo:
  - [ ] move a box (about 0.5 m or more, so it's obvious)
  - [ ] add a tagged "defect" (for example a taped sign "DEFECT 1" on a wall)
  - [ ] open a door that was closed on Monday (or the other way round)
- [ ] Robot check (section 1): PASS, localised, active map is the level-3 one.
- [ ] New session:

      .\robot360 new "office L3 route 2" --site office --floor L3 --route l3-loop

- [ ] Then exactly as run 1 (section 4), with the same saved route: Pose Logger, front camera, X5, 10 s,
      route, 5 s still, stop X5 and front camera, Ctrl+C, copy the level-3 map into `robot\`.
- [ ] Undo the staged changes afterwards (or leave them for the rehearsal; note which).

## 8. Afterwards: processing on the gaming PC

The laptop's GPU crashed on 8K exports, so stitching and processing happen on the gaming PC.

- [ ] Laptop back on the office Wi-Fi: let Google Drive finish uploading the sessions.
- [ ] Copy the X5 originals (`VID_..._00_....insv` and the matching `LRV_..._01_....lrv`) into each session's
      `x5\`, and the front-camera recordings into `frontcam\`. Copy, don't move or rename, and keep the card's
      files until processing has passed.
- [ ] Gaming PC: `git pull` in `Desktop\Veridian_Robotic`; wait until Drive shows the sessions fully downloaded.
- [ ] Insta360 Studio, for each session: import the `.insv` (LRV next to it). **Don't trim the start.**
      FlowState on, Direction Lock either, Tilt Recovery off. Export 360 video, 8K 7680x3840, frame rate "match
      source", **H.265**, default bitrate, into the session's `export\`.
- [ ] Decode-check each Studio export before processing:

      ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames -show_entries format=duration -of compact "<export>.mp4"
      ffmpeg -v error -ss 10 -i "<export>.mp4" -frames:v 1 -y "%TEMP%\export_check.jpg"

      Expect hevc, 7680x3840, about 30000/1001, a duration close to the recording, and a sensible picture.
- [ ] `Process Session.cmd` and pick the session (or `.\robot360 process "<session folder>"`). Order: L3 route,
      L2 mapping, L2 route, then Tuesday's L3 route. The QA report opens at the end: green fine, yellow look,
      red redo. Check the new rows **Pose log**, **Robot localised**, **X5 covered the whole route** and
      **Robot path is from this run**.
- [ ] Site: `.\robot360 site build office` (process does it at the end too), then **`Open Site.cmd`**.
      Expect level 3 with two runs (one if Tuesday isn't processed yet) and level 2 in the level picker.
- [ ] Measuring check: in the level-3 run, press **D** (or the ruler on the right edge) and measure each taped
      distance in the 360 view, then press **P** (or **Cloud** in the left rail) and measure it in the point cloud. Add both viewer values next to the tape value in
      `extras\tape_measurements.txt`.
- [ ] Compare: open Compare at a stop with a staged change; split view and Reveal should show it.
- [ ] Send us: the robot check and read-only check outputs, the QA verdict of each session, the tape table with
      viewer values, Q1 to Q3 answers, and a screenshot of the site page.
- [ ] Add a dated line to `HANDOFF.md` ("Office captures 7-8 Dec: ...") and push.

## 9. Backup if the laptop's pose log fails (your choice, not set up)

Only if the pose logger keeps failing on Monday. This runs a recording **on the robot** (a few MB under
`/home/user`, no settings changed), so it's your call. Uses the topic name found in section 2:

    ssh user@10.21.31.106
    source /opt/robot/scripts/setup_ros2.sh
    ros2 bag record -o ~/robot360_bags/office_route_001 <pose topic from section 2>

Start it before the run, Ctrl+C after, then
`scp -r user@10.21.31.106:~/robot360_bags/office_route_001 "<session folder>\robot\"`. The pipeline can't read a bag
yet; we'd add a converter only if this is what we have. Record the X5 and front camera as usual either way.

---

## SDK stitching viability (Monday, gaming PC, your exploration)

Goal: can the Insta360 MediaSDK replace Studio for stitching? Time-box: about half a day. If it fights back,
Studio stays for the demo.

**Rules:** the SDK stays where it is (`C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\`). Never copy it into
`Desktop\Veridian_Robotic` or `Robot360_Data`, never commit or upload it. Read the `.insv` originals in place and
write outputs only to a scratch folder such as `C:\Robot360_sdk_test\`, never into a session's `x5\`.

- [ ] Find the stitcher: `Windows_CameraSDK-2.2.4_MediaSDK-3.2.0\...\bin\MediaSDKTest.exe`. Its options are in
      `example\main.cc` (look for `-inputs`, `-output`, `-stitch_type`, `-output_size`, `-enable_h265_encoder`,
      `-enable_directionlock`, `-export_frame_index`).
- [ ] Stitch run 003 (Studio export to compare with is in its `export\`):

      MediaSDKTest.exe -inputs "<run003 session>\x5\VID_..._00_....insv" -output C:\Robot360_sdk_test\run003_optflow.mp4 -stitch_type optflow -output_size 7680x3840 -enable_h265_encoder

      Use H.265 at 8K: hardware H.264 stops at 4096 px wide. Note how long it took: `________`
- [ ] Decode-check it (same `ffprobe` and one-frame `ffmpeg` as section 8). Compare with the Studio export:
  - [ ] same frame count and duration (within a frame or two)
  - [ ] starts at the first recorded frame (the first second looks the same as Studio's)
  - [ ] seams look as good: grab the same frame from both (`-ss 60`) and look at them side by side
  - [ ] stabilisation: FlowState is on by default; the horizon stays level when the robot turns
  - [ ] robot body at the bottom of the picture is where it is in Studio's export (the pipeline tracks it)
- [ ] Try once with `-stitch_type aistitch` and compare quality and time.
- [ ] If there's time, the same on Monday's level-3 run.
- [ ] Send us: the commands, the console output, the times, the two `ffprobe` lines and the side-by-side frame.
      If it passes, we wire `process` to stitch by itself when `export\` is empty and check sync, track and camera
      fit against the Studio results.

| Check | run 003 | Monday L3 |
| :- | :- | :- |
| Runs without error | | |
| Time to stitch (8K, optflow) | | |
| Frames / duration match Studio | | |
| Starts at first frame | | |
| Seams and stabilisation OK | | |
| aistitch better or worse | | |
