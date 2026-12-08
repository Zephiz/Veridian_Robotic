# Robot360: brief for the next work session

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.

Rewritten 5 Dec 2026. The user is Hafiz (Veridian Robotics, Malaysia, UTC+8).

**Deadline: JKR live demo on 17 Dec 2026.**

**North star:** the robot runs a scheduled capture by itself and comes back with outputs JKR can open and use.

**For now:** make the workflow simple and reliable enough for the demo, building in that direction.

**You're encouraged to find better solutions** than the ones written here. The user will happily switch if
they serve the goal. Propose them with your reasons, then build what's agreed.

**How to work:**
- Plan first. Show the user your plan for phase A before changing anything.
- Each phase ends in a working, committed, pushed state, with a `HANDOFF.md` log entry. Usage is limited, so
  the work may stop after any phase.

## 0. Status (5 Dec 2026, evening)

Built on 5 Dec (pull requests 1-17; details and evidence in `HANDOFF.md`). "Not tried on real data" means it passed
its checks on the run 003 fixtures, a stand-in robot or synthetic runs, and waits for Monday's office captures.

| Phase item | Status |
|---|---|
| A. Get oriented | **Done** (gaming PC): run 003 processes, fixtures in `Robot360_Data\fixtures\run003` |
| B1. Pose logger + route-run support | **Built** (`robot360 log`, `Robot Check.cmd`, `Pose Logger.cmd`; [POSE_LOGGER.md](POSE_LOGGER.md)). Not tried on the robot yet: Monday 7 Dec |
| B2. Issues 9a-9d, 9g | **Done** (gaming PC): run 003 verdict ok |
| B3. Stop stills | **Partly:** stops are found when a site is built (holds of 2 s or more, or task-point events from the pose log) and shown on the plan and in Compare, with the 8K frame from the export on demand. No `stops.json` per session yet |
| B4. Point cloud: PCD check in the QA report | Not done |
| B4. Point cloud: LAS export, cloud view in the viewer | **Done** (`viewer\data\cloud_full.las`, `robot360 las`; P in the viewer) |
| B5. `robot360` command | **Done**: `log`, `new`, `process`, `view`, `las`, `site`, `bim` (`log --check` is the check; no `export`) |
| B5. `docs/WORKFLOW.md` (demo script), `CHECKLIST.txt` rewrite | Not done. `CHECKLIST.txt` has a route-run section; the capture days are in [MONDAY_RUNBOOK.md](MONDAY_RUNBOOK.md) |
| C. SDK stitching | Viable (8 Dec): `MediaSDKTest.exe` matches Studio through the pipeline; results in [SDK_STITCHING.md](../design/SDK_STITCHING.md); not yet wired into `process` |
| Inspection layer I1-I5 | **Built** (site viewer, compare at stops, issues across runs, run reports, measuring); [INSPECTION_VIEWER_PLAN.md](../design/INSPECTION_VIEWER_PLAN.md) section 5 |
| D. Rehearse | Not started |

Also built 5 Dec, outside the phases: the viewer quick wins and layout ([BACKLOG.md](../BACKLOG.md) items 1-10), the
robot's path drawn on the floor of the 360 view, a stand-in Veridian logo (`Robot360/brand/`), BIM compare
([BIM_COMPARE_PLAN.md](../design/BIM_COMPARE_PLAN.md)), the pipeline on Linux and macOS with `npm test`, and the viewer tried on
a public 360 dataset (`tools/public-datasets/`).

---

## 1. Read first

You'll most likely run on the **gaming PC** (`desktop-33f2m8k`, user `hafee`, RTX 4070 SUPER), with nothing to
clone:

- **Repo:** `C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic` (GitHub `Zephiz/Veridian_Robotic`, `main`).
  Run `git pull` first.
- **Read in this order:**
  1. `docs/ROBOT360_CONTEXT.md`: everything built from 2 to 5 Dec, how it works, **open issues (section 9)**,
     **the user's rules (section 11)**
  2. this brief
  3. `HANDOFF.md`
  4. `docs/2026-12-05_reorganisation.md`
- **Robot vendor guides:** `docs/vendor/` (user guide, development guide, hardware, update history), with every
  figure in `docs/vendor/figures/` (`INDEX.txt` maps each figure to its section). The originals, with figures in
  place, are in Drive `Reference\Lynx M20 Docs\`.
- **Reference files:** `C:\Users\hafee\My Drive\Sync_Workspace\Reference\`. That's the JKR proposal deck,
  OpenSpace PDFs, the DroneDeploy video, robot photos, the SDK email and the RTSP table.
- **Data** (Google Drive, Mirror mode, same on the laptop): `C:\Users\<user>\My Drive\Sync_Workspace\Robot360_Data\`
  - `sessions\_template\`
  - `sessions\2026-12-03_run003\` (the only real run; a mapping run)
  - `camera_mount.json`
- **Insta360 SDK** (licensed; keep it out of git; the user has backed up the original zips):
  - **Windows** (unzipped, ready): `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\Windows_CameraSDK-2.2.4_MediaSDK-3.2.0\`
  - **Linux** (still `.tar.gz`): `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\Linux_CameraSDK-2.2.4_MediaSDK-3.2.0\`
    - CameraSDK 2.2.4 for x86-64, and for **aarch64** in several toolchain builds (gcc-arm 11.2 / 9.2, linaro
      5.4 / 7.5, and a **Jetson** build); pick the one matching the robot GOS's gcc and glibc
    - MediaSDK 3.2.0 linux64 (about 2 GB)
    - InsMetaDataSDK linux64
  - **Android** demo project: `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\AndroidSDKDemo\` (Gradle). The mobile SDK
    connects to the camera over **Wi-Fi or Bluetooth**, not only USB. That's a possible way to control the X5
    without using its single USB-C, which the power bank occupies.
- **Laptop:** `laptop-ndv2kjcb` (user `User`), clone at `C:\Users\User\Desktop\Veridian_Robotic`. GTX 1660 Ti
  Max-Q; it crashes on 8K exports.

## 2. Rules

- **Code only in git, data only in Drive.** Never put a repo inside My Drive. Don't process one session on two
  PCs before Drive has synced.
- **Keep original footage untouched** (`.insv`, `.lrv`, exports).
- **Don't change the robot's time settings:** no NTP/chrony, and no protocol time-sync messages (1101/15, GPS).
  Log clock offsets instead.
- **Robot motion** (navigation tasks 1003/1, velocity topics) **only with the user's explicit go-ahead,** with
  an operator and a spotter on the emergency stop. Reading pose, maps and streams is always fine.
- **Robot login:** user `user`, password `'` (a single apostrophe; the vendor default, unchanged), on the NOS
  `10.21.31.106` and the GOS `10.21.31.104`, for SSH and VNC.
  - The user said to use it and automate as much as possible.
  - Set up an SSH key once with it, so scripts don't depend on the password.
  - Suggest changing the defaults before deploying on a JKR site.
- **Note authors are typed by the user.** Use the Insta360 Studio export settings in context section 11 while
  Studio is still used.
- If you can't run commands yourself, give the user exact commands, and check results through the files.

## 3. The demo, and what has to be true for it

The JKR deck's 30-minute demo:

1. Robot mobility.
2. **An autonomous route with inspection stops.**
3. 360 capture and walkthrough playback.
4. LiDAR map and data outputs.
5. Q&A.

Venue: test and rehearse in **Veridian's office** (JKR's venue comes later).

**Demo script (agree it with the user and write it into `docs/WORKFLOW.md`):**

- **Day before:** map the venue (`sudo drmap mapping`), save the route with stops, do a full rehearsal run
  while recording, and process it. That processed run is what gets played back.
- **On the day:**
  - The robot drives the route live, stopping at each inspection point, with lights off.
  - Play back the rehearsal run: 360 view, floor plan, stop stills and notes.
  - Show the point cloud: checker picture, PCD and the LAS export.
  - Recorded videos are the fallback.
- Processing takes 10–15 min, so **don't process live** unless it has become fast enough.

**Critical gap (fix first):** the pipeline only works on **mapping runs**.

- It reads the robot path from `.sessions/*/poses.txt` in the map folder (`lib/map.mjs`). `drmap mapping`
  writes that file; **a repeat inspection run on an existing map writes no new one.**
- So, as things stand, the demo's autonomous run can't be processed.
- **Fix: a pose logger.** Poll protocol message **1007/2** (pose in the map frame) over UDP
  `10.21.31.103:30000` or TCP `:30001`, at about 10 Hz. Write `robot\pose_log.jsonl` with the laptop's
  wall-clock time.
- Teach the pipeline to use it when there's no `poses.txt`:
  - the map comes from the active map folder (`/var/opt/robot/data/maps/active`)
  - the path comes from the pose log
  - the X5 sync still comes from matching gyro turns against the logged yaw
- **Get real test data early:** ask the user to record, in the office, **one mapping run and one autonomous
  route run with stops** (X5 plus front camera plus pose log), on Monday or Tuesday at the latest. Nothing
  proves the repeat-run path until that data exists.

## 4. Phases

### A. Get oriented (short)

- `git pull`, read section 1, check run 003 still processes (mostly "already done").
- Ask the section 7 questions in one batch.
- Propose your plan, including any better approach you see.

### B. Demo-critical (most of the time before 17 Dec)

1. **Pose logger + repeat-run support** (section 3). Start the logger with a simple command, for example
   `robot360 log` on the laptop on the robot Wi-Fi. The laptop may switch between the robot Wi-Fi and a
   hotspot, so **no step may need internet while on the robot**. Drive catches up later.
2. **Context issues:**
   - **9a:** run 003's `controller.mp4` is damaged; redo it and add a decode check after every encode. That's
     the cause of the skipped front-camera QA pictures.
   - **9b:** export start: sound decides.
   - **9c:** merge split sync turns.
   - Then run 003 `--redo front,calib`, and do **9d** (track comparison) and **9g** (browser checks of the
     pipeline-built viewer).
3. **Stop stills:**
   - find stops (stand-stills in the track, or task-point arrivals)
   - export one stitched 8K still per stop, with its map pose (`stops.json`)
   - in the viewer, stop markers on the floor plan that open the still

   Stills come from the video. The user only needs video; there's no separate photo mode.
4. **Point cloud for the demo's "outputs" part:**
   - run `tools/pcd-check/pcd_check.py` on the map's `full_cloud.pcd` during processing, with its verdict and
     picture in the QA report
   - add a **LAS export** (the user chose LAS; standard library or `laspy`; check it opens in CloudCompare)
5. **One entry point and one page:** a `robot360` command (`log`, `new`, `process`, `view`, `check`,
   `export`), with the old `.cmd` launchers still working. Write `docs/WORKFLOW.md` (the demo script plus the
   operator routine) and rewrite `CHECKLIST.txt` with the vendor's `drmap` commands. **Time-box: about half a
   day. Don't polish.**

### C. Stitching without Studio (time-boxed exploration before the demo)

- The SDK ships a **ready-made command-line stitcher**, `bin\MediaSDKTest.exe`. Options are in
  `example\main.cc`:
  - `-inputs x.insv -output y.mp4 -stitch_type optflow|aistitch -output_size 7680x3840 -enable_h265_encoder`
  - FlowState is on by default; `-enable_directionlock` is available
  - `-export_frame_index` exports individual stills
- If `export\` is empty, `process` stitches first.
- Validate against run 003's Studio export: frames, duration, the export-start check, and the track and fit
  results.
- **Time-box: about half a day.** If it fights back, Studio stays for the demo and this continues afterwards.

### Inspection layer (proposal, 5 Dec)

Repeat runs as dated inspections of one site: timeline and Split view at stops, issues that persist until closed,
run reports, measuring, and later lidar change flags. Plan, with what fits before 17 Dec:
[INSPECTION_VIEWER_PLAN.md](../design/INSPECTION_VIEWER_PLAN.md). Agreed 5 Dec: point-cloud measuring first, then SDK stitching (C), which slips first if time runs short. I1-I5 and
measuring were built 5 Dec; see section 0.

### D. Rehearse (before 17 Dec)

- Full office rehearsal following `docs/WORKFLOW.md`, using the user's test runs.
- Fix what breaks. Freeze the code two days before the demo.

### After the demo (direction, not commitments)

- **Front camera from RTSP** (`rtsp://10.21.31.103:8554/video1`, rear `/video2`) recorded by ffmpeg on the
  laptop, replacing the controller screen recording.
- **`start` / `stop` / `preflight`:**
  - one green or red screen: robot battery, localisation confidence, X5 battery and storage, streams alive,
    free disk
  - automatic map pull over SSH
- **X5 control.** Two routes:
  - the Linux CameraSDK (aarch64) on the robot's GOS over USB. The X5 has a single USB-C, also used for its
    power bank, so power and data must share it. The robot's rear USB-C, likely wired to the GOS, supplies
    only 5 V 1.4 A.
  - the **Android SDK over Wi-Fi or Bluetooth** from a phone or the controller, which leaves the USB-C to the
    power bank.

  Weigh both.
- **Capture agent on the GOS:**
  - scheduled run
  - saved route of task points
  - holds at each stop
  - returns to the dock (the robot supports autonomous charging)
  - hands the session over when a network is available
- **Routes without coding:** drive once and save the stops, or click stops on the floor plan.
- **The gaming PC processes automatically** when a complete session arrives, then publishes and notifies.
- **JKR-facing outputs without our tools:**
  - a static viewer
  - an index page per site with runs by date
  - compare-by-stop between dates, with change highlights
- **Accuracy check tool:** tape or laser-meter distances against the cloud. The user believes about 1.5 cm; the
  sensor looks like a RoboSense Airy rated ±1 cm per point; map-level accuracy still needs measuring.
- **Robot lights** (1101/2) for dark sites. Keep them constant within a run. A capture-status colour (1101/14)
  is a nice touch, with the user's OK.

## 5. Facts you'll need

**Robot (DEEP Robotics LYNX M20 Pro):**
- Hosts:
  - AOS (motion)
  - **NOS** `10.21.31.106`: mapping and navigation; ROS 2 Foxy
  - **GOS** `10.21.31.104`: user apps
  - services at `10.21.31.103`
- Robot Wi-Fi `CA9B_NO.xxx_5G`, subnet `10.21.41.0/24`.
- Maps up to about 50 × 50 m, in `/var/opt/robot/data/maps/<name>-<date>-<time>/`, with an `active` symlink.
  `drmap pack` zips one.
- Mapping: `sudo drmap mapping [-n name] [-s no RViz] [-b don't activate]`, then `sudo drmap stop_mapping`.
- **Protocol** (development guide, chapter 1):
  - 16-byte header `eb 91 eb 90` + length (LE) + message ID, then JSON
    `{"PatrolDevice":{"Type","Command","Time","Items"}}`. UDP sample code is in appendix 1.
  - **1007/2:** pose `PosX/Y/Z`, `Roll/Pitch/Yaw`, `Location` (0 = OK), `Confidence`.
  - 2002/1: localisation and obstacle state.
  - **1003/1:** go to point (`PointInfo` 1 = task point, holds there), plus cancel, query and error messages.
  - Heartbeat; sleep mode (the robot lies down after idling).
- ROS 2: `/IMU`, `/LIDAR/POINTS` (robot-internal), `/MOTION_INFO`, `/NAV_CMD`, `/CHARGE_STATUS`.
- Rear panel: USB 3.0 Type-C, 4 × 24 V + Ethernet, Ethernet, 72 V; 360 W external total.

**Insta360 SDK package:**
- `MediaSDKTest.exe`: the command-line stitcher above. Needs NVIDIA; H.264 hardware encoding is capped at
  4096 px wide, so use H.265 for 8K.
- `RealTimeStitcherSDKTest.exe`: live stitching from the camera's preview stream.
- **InsMetaDataSDK**: `GetGyroData` and `GetFirstTimeStamp` (the recording's absolute start). It can replace
  our own `.insv` trailer parsing.
- **CameraSDK 2.2.4**, over USB: record, photo, list and download files, battery and storage, time sync to the
  camera, preview.
- Docs: `github.com/Insta360Develop/Insta360-Developer_Docs` → `docs/en/sdk/x-ace-go/desktop/`.

**Run 003 reference:**
- verdict warn
- camera 1.21 m above the floor; yaw -84.6° (moves about 0.35° between runs, see context 9d)
- `x5_t = robot_t + 0.696 s`
- front camera `controller_t = x5_t − 3.237 s` (after fix 9b)

**Reference takeaways:**
- **JKR deck:**
  - "available now": mapping, routes, 360 video, point-cloud export, alignment
  - "in development": location-tagged 360 at every stop
  - "planned": scheduled runs and online review
- **OpenSpace:** auto-placed 360 on drawings, timeline and Split View by date, pinned field notes, results in
  about 15 min.
- **DroneDeploy (Spot):** scheduled run, automatic upload and processing, issue reporting, next run.

## 6. Status of decisions

- **Video only;** stop stills come from the video.
- **LAS** for the point-cloud export.
- **SDK stitching** is exploration the user wants (phase C).
- **The X5 is powered by a power bank** on the robot for long runs.
- **Test venue** is the office; JKR's venue comes later.
- The user **may adopt better solutions** you propose.

## 7. Questions to ask in phase A

1. When can the user record the office test runs (one mapping run, one autonomous route with stops)? Who
   operates the robot, and how are routes and stops created today (app, or something else)?
2. Is it OK to run the pose logger from the laptop on the robot Wi-Fi during runs? It's read-only.
3. Anything JKR has asked to see that isn't in the deck?

## User answers (5 Dec, late)
1. **Office recording on Monday 7 Dec.** The office is already mapped. Next, the operator sets the route with the controller, and then the robot walks that route on its own. Plan the Monday capture around this flow: record the X5 video and a pose log during the autonomous route run.
2. **On the open question about adding a component:** the user's view is to first ask whether it's needed at all. If it is, do what's necessary (your call).
3. **JKR also want the PCD in the 360 viewer.** Add a point-cloud view (convert the map PCD, decimated for the web) linked to the 360 path, as a demo item next to the LAS export.
