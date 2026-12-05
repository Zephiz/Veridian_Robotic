# Brief for the next Robot360 work session (written 5 Dec 2026)

You are continuing work on **Robot360**, Veridian Robotics' pipeline that turns a robot mapping run into a
360° site viewer with a floor plan, notes and a QA report. This brief gives you the context, the goal and a
phased plan. **Plan before you code:** read sections 1–5, then write your own plan for phase A and show it to
the user before changing anything. Keep the phase order unless the user says otherwise.

The user (Hafiz, Veridian Robotics, Malaysia, UTC+8) will paste the same reference files given to the session
that wrote this brief: the JKR proposal deck, two OpenSpace PDFs, a DroneDeploy ground-robotics video, robot
photos, the Insta360 SDK approval email and the robot's RTSP table. Section 4 summarises what matters in them,
so you don't need to reread them all in full.

---

## 1. Start here

1. Repo: `github.com/Zephiz/Veridian_Robotic`, branch `main`. Read in this order:
   - `HANDOFF.md`: where things are and the switching routine. Add a log entry when you finish a phase.
   - `docs/2026-12-05_reorganisation.md`: what changed on 5 Dec. All the old paths are gone.
   - `Robot360/README.txt`, `Robot360/CHECKLIST.txt` (field routine), `Robot360/PROGRESS.txt`,
     `Robot360/pipeline/README.txt`
   - The code: `Robot360/pipeline/process-session.mjs` (11 steps), `lib/*.mjs`, `viewer-template/`.
2. Machines (Windows 11, both have Node and ffmpeg via winget):
   - Laptop `laptop-ndv2kjcb`, user `User`: clone at `C:\Users\User\Desktop\Veridian_Robotic`.
     Its GPU crashes on 8K exports.
   - Gaming PC `desktop-33f2m8k`, user `hafee`: clone at `C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic`
     (the user wants it there). NVIDIA GPU: the right place for stitching and heavy processing.
3. Data, in Google Drive for desktop (Mirror mode, same account on both PCs):
   `C:\Users\<user>\My Drive\Sync_Workspace\Robot360_Data\`
   - `sessions\_template\`: copied by New Session
   - `sessions\2026-12-03_run003\`: the only real run so far (5.4 GB `.insv`, 3.9 GB 8K export, robot map,
     front-camera mp4, processed viewer)
   - `camera_mount.json`: the last camera fit
4. Rules:
   - Code lives only in git: commit and push. Data lives only in Drive. Never put a git repo inside My Drive.
   - Don't process the same session on two PCs before Drive has synced.
   - The Insta360 SDK is licensed and needs the user's login to download. Ask the user to download it.
     Keep it out of git: add a gitignored `third_party/insta360/` or similar.
   - **Never command robot motion without the user's explicit go-ahead.** A trained operator and a spotter
     on the emergency stop must be present. Reading data, maps and camera streams from the robot is fine.
   - If you can't run commands on the user's PC (no shell), give exact commands for the user to run, and
     check results through the files.

## 2. What exists today (working, verified 5 Dec)

**Field routine (manual, about 10 steps; see CHECKLIST):**

1. Start the controller's screen recording of the front camera.
2. Press record on the X5.
3. In MobaXterm, run `dr map mapping` on the robot.
4. Stand still for 10 s, do a 90° "sync turn", walk the route, then sync turn and stand still again.
5. Stop everything.
6. Run New Session.
7. Copy into the session: the map (via `scp` from `user@10.21.31.106:/var/opt/robot/data/maps/<map>`), the
   X5 card files, and the controller recording.
8. Stitch in **Insta360 Studio by hand** on the gaming PC (8K, FlowState on, start not trimmed).
9. Run Process Session. It takes about 15–25 min, or about 9 min when slow steps are cached.

**Pipeline (`process-session.mjs`):**

- Finds the inputs and reads the robot map (occupancy grid, poses, lidar clouds).
- Syncs X5 and robot time by matching the X5 gyro against robot turns. Clocks aren't used.
- Checks the export, makes a 4K playback copy and checks the export's start frame.
- Matches the front camera by motion.
- Tracks the robot body in the 360 frame to find "robot forward".
- Builds the per-frame track, fits the camera mount to the lidar (height, offsets, yaw), and writes
  `viewer\` and `qa\report.html`.
- Slow steps are cached in `work\steps.json`, keyed by file name, size and time.
- Outputs are built in `%TEMP%\robot360_part` and moved into place when finished.

**Viewer:**

- A static page plus `serve.mjs` (a Node server: HTTP range requests, 8K paused frames via ffmpeg, a notes
  API).
- Features: 360 view, floor plan with path, front-camera inset, notes pinned in time and space, follow-robot
  and lock-to-building modes.
- `pipeline\viewer-template\Open 360 Viewer.cmd` previews the template on the first session.

**Run 003 result:** verdict **warn**. Camera 1.21 m above the floor; yaw -84.7°;
`x5_t = robot_t + 0.696 s`; front camera = export - 3.27 s.

**Known bug:** the three front-camera QA pictures are skipped ("ffmpeg failed: Invalid data found when
processing input"). It also happened on 4 Dec.

## 3. Hardware and interfaces (known facts, plus what to find out)

- **Robot:** DEEP Robotics LYNX M20 Pro, a wheeled-legged quadruped.
  - 2 LiDARs (front and rear), 2 wide-angle cameras.
  - About 50 × 50 m per map. About 2.5–3 h runtime. 15 kg payload.
  - Built in: mapping, localisation, autonomous routes.
  - Robot host for SSH/scp: `10.21.31.106` (from CHECKLIST). Mapping command `dr map mapping`.
    Maps in `/var/opt/robot/data/maps/`.
  - **RTSP:** front `rtsp://10.21.31.103:8554/video1`, rear `rtsp://10.21.31.103:8554/video2` (from the
    user's screenshot of the vendor docs).
  - Vendor docs (DingTalk; they need a browser and can't be fetched as plain pages):
    - Software user guide: https://alidocs.dingtalk.com/i/p/OlnXRl7ed542DGLp/docs/YMyQA2dXW79PAgZPCDoKA70QJzlwrZgb
    - Development guide: https://alidocs.dingtalk.com/i/p/OlnXRl7ed542DGLp/docs/EpGBa2Lm8azb3ZNbCZEA3LMGWgN7R35y

    **Ask the user to export or paste the development guide's sections** on:
    - the protocol (ROS 2? UDP? gRPC?)
    - pose/localisation output
    - navigation tasks and waypoints, and "arrived" events
    - map files
    - time sync

    Don't guess these interfaces.
- **360 camera:** Insta360 X5 on a rigid mast above the robot body (see the photos).
  - Records `.insv` with both lenses in one file, plus gyro data.
  - The user now has **Insta360 SDK access** (approved; download via their account at insta360.com/sdk/record;
    docs at github.com/Insta360Develop/Insta360-Developer_Docs, under `docs/en/sdk/x-ace-go/desktop/`).
- **Desktop CameraSDK** (C++):
  - **USB only.** The X5 must be switched to "Android" mode when plugged in. Runs on Windows (libusbK driver
    via zadig) and Ubuntu 22.04 on x86-64 and aarch64 (needs `sudo` and libusb).
  - Recording and photos: `TakePhoto`, `StartRecording`/`StopRecording`.
  - Files: `GetCameraFilesList`, `DownloadCameraFile` (served over an internal HTTP port, 9099 by default),
    `DeleteCameraFile`.
  - Status and time: `GetBatteryStatus`, `GetStorageState`, `SyncLocalTimeToCamera`.
  - Preview: `StartLiveStreaming` gives unstitched dual-fisheye H.264/H.265 at about 1920×960, plus gyro
    callbacks.
- **Desktop MediaSDK** (C++):
  - Stitches `.insv`/`.insp` with no Studio needed. Windows x64 or Ubuntu 22.04 x64.
  - Needs an NVIDIA driver ≥470 (CUDA runtime bundled); encodes with NVENC.
  - API: `VideoStitcher` (async, with progress callback) and `ImageStitcher`. Stitch types `TEMPLATE`,
    `OPTFLOW`, `DYNAMICSTITCH`, `AIFLOW` (needs `models/ai_stitcher.ins`).
  - Options: `EnableFlowState`, `EnableDirectionLock`, `SetOutputSize` (2:1), H.264 by default
    (H.264 hardware encoding is capped at 4096 px; use H.265 for 8K).
  - Call `ins::InitEnv()` and `ins::SetModelFileRootDir()` first.
  - Verify all of this against the SDK package the user downloads. Versions in the docs: Windows Camera 2.1.x,
    Media 3.1.x.

## 4. Reference material: what it means for us

- **JKR proposal deck** (Veridian × Jabatan Kerja Raya):
  - Pilot of about 10 weeks on one JKR site: map once, then repeat routes with LiDAR plus 360 at fixed
    inspection points.
  - Its capability table is our roadmap:
    - Available now: mapping, routes, 360 walkthrough video, point-cloud export, manual alignment to
      drawings.
    - **In development:** "location-tagged 360° photos at every stop, using the Insta360 SDK with robot route
      points".
    - **Planned:** scheduled runs with online review and issue tracking.
  - Deliverables promised per run: 360 walkthrough video and inspection-point imagery.
  - Success criteria include repeatability of capture positions between runs, and time compared with a
    manual walk.
- **OpenSpace** (the industry benchmark; BIMAGE is the Malaysian reseller):
  - Captures are auto-mapped onto uploaded drawing "sheets", with a timeline of captures per sheet.
  - **Split View** compares two dates side by side.
  - Field notes are pinned to a location; BIM compare and overlay.
  - Capture modes: continuous video walk, or stationary 360 photos for poorly lit areas.
  - Turnaround is about 15 minutes.
  - Our equivalent: robot map = sheet, robot pose = location, run = capture date.
- **DroneDeploy Ground Robotics video** (Boston Dynamics Spot), the target experience:
  - Scheduled autonomous run (countdown to 6 am).
  - 360 images plus continuous LiDAR.
  - **Automatic data upload and processing.**
  - Issue identification and reporting, on-site notification, remote validation, next run.

## 5. The goal of this session: a streamlined workflow

The user wants the process **simpler and easier: fewer manual steps, fewer tools, and obvious commands.**
Target operator experience, built incrementally:

```
FIELD (one laptop on the robot network)       OFFICE (gaming PC)
  robot360 start "hallway run 004"              robot360 process 2026-12-10_hallway_run_004
    - new session from template                  - stitch .insv with MediaSDK (no Studio)
    - sync clocks, start X5 recording             - existing pipeline -> viewer + QA report
    - record front camera from RTSP              robot360 view <session>
    - (later) start mapping/route via API         robot360 compare <run A> <run B>   (later)
  robot360 stop
    - stop recordings, pull map from robot
    - download .insv from the X5 into the session
```

Every manual step removed counts.

The two biggest wins, roughly in order:

1. **No Insta360 Studio:** stitch automatically with the MediaSDK.
2. **No screen recording and no card copying:** record RTSP directly, and pull the files from the robot and
   the X5 automatically.

## 6. Phased plan

Each phase ends in a working, committed, pushed state, with a `HANDOFF.md` log entry. Stop after any phase if
the user's usage runs low.

### Phase A: get oriented and settle the blockers (short)

- `git pull`, read section 1's files, and confirm run 003 processes cleanly
  (`node pipeline\process-session.mjs 2026-12-03_run003`; it should mostly report "already done").
- Ask the user **all the section-7 questions in one batch**, then write a plan for phases B–F with the answers.

### Phase B: one command-line entry point and a single how-to

- Add `Robot360\robot360.cmd`, a thin wrapper over a Node CLI (`pipeline\cli.mjs`). Subcommands: `new`,
  `process`, `view`, `status`, and later `start`, `stop`, `stitch`, `compare`.
- Keep the existing `.cmd` launchers working; they can call the CLI.
- Rewrite `CHECKLIST.txt` as the short operator routine built on these commands.
- Add `docs/WORKFLOW.md`, one page: what to run, where, what comes out.
- Fix the front-camera QA picture bug.
- **Done when:** the user can process and view run 003 with one documented command.

### Phase C: automatic stitching with the Insta360 MediaSDK (biggest manual step removed)

- The user downloads the Desktop SDK for Windows. Build a small C++ CLI, e.g.
  `robot360-stitch.exe in.insv out.mp4 --size 7680x3840 --flowstate on --h265`.
  - Ship the source in git. Ship binaries and models only outside git.
  - CMake plus the SDK's own examples.
- In `process-session`: if `export\` is empty and `x5\*.insv` exists, run the stitcher first. The output is an
  untrimmed export, so the existing start-frame check should pass trivially.
- Validate on run 003: stitch its `.insv` and compare with the Studio export in `export\`:
  - frame count, frame rate and duration
  - the step 6 "export start" check
  - the body-tracking and camera-fit results within tolerance

  Write the comparison into the QA report.
- Choose the stitch type: `OPTFLOW` vs `AIFLOW` for quality and time. Record the timing on the gaming PC.
- **Done when:** a session with only `x5\`, `frontcam\` and `robot\` processes end to end without Studio, on
  the gaming PC.

### Phase D: automatic field capture (needs the answers about where the X5 connects and the dev guide)

- **Front camera:** record `rtsp://10.21.31.103:8554/video1` (optionally the rear `video2`) with ffmpeg
  (`-rtsp_transport tcp -c copy`, segmented so a dropout doesn't lose everything), and write the wall-clock
  start into `session.json`. This replaces the controller screen recording; motion matching stays as the check.
- **X5 control via the CameraSDK** on whatever machine the X5 is plugged into over USB (section 7):
  - sync the time, start and stop recording, check battery and storage, then download the `.insv`/`.lrv` into
    `x5\` (`DownloadCameraFile`)
  - optionally delete from the card afterwards, only with the user's OK
- **Map pull:** `scp` the newest `map-*` from `10.21.31.106` using an SSH key, never a stored password.
  Identify the map by the run's start time.
- `robot360 start` / `stop` tie this together and print a clear checklist on screen: what's recording, battery,
  free space.
- Keep the sync turns: the gyro sync stays the source of truth until clock sync is proven equally good.
- **Done when:** one field run needs only `start`, drive the route, `stop`, and every file lands in the session
  folder.

### Phase E: location-tagged 360 photos at inspection stops (the "in development" item in the JKR deck)

- Needs the robot API from the dev guide: the current pose, and route or waypoint events.
- At each stop: the robot reports "arrived" with its pose, then `TakePhoto` (or a frame grab from the video),
  then store `stops.json` with pose, time and photo, and stitch with `ImageStitcher`.
- Viewer: stop markers on the floor plan that open the 360 photo.
- **Done when:** a run produces a positioned photo tour with the same stop IDs every run.

### Phase F: compare runs (the OpenSpace Split View equivalent; also the JKR repeatability criterion)

- Group sessions by site and map. In the viewer, pick two runs and show the same stop (or the nearest pose)
  side by side, with linked view direction.
- Report repeatability: the pose difference per stop between runs.

Later, and not for this session unless asked:

- scheduled runs
- auto-upload
- issue tracking with notifications
- BIM or drawing alignment
- LAS/E57 export (the deck says it already exists as a separate in-house tool; ask the user)

## 7. Questions to ask the user in phase A

1. **Where does the X5 plug in over USB during a run?** The CameraSDK is USB-only.
   - Options: a small computer on the robot (which? x86 or ARM? Ubuntu 22.04?), the robot's own payload
     computer (does the M20 Pro have one with USB?), or keep pressing record by hand and download over USB
     afterwards.
   - Also ask whether the X5's Wi-Fi/OSC route is worth considering.
2. Which machine is the field laptop, and is it on the robot's network (`10.21.31.x`) during runs?
   SSH user and key for `10.21.31.106`?
3. Can they paste or export the **development guide** sections listed in section 3?
4. Has the Insta360 **Desktop SDK** (Windows, and Linux if needed) been downloaded? Where is it?
5. Does the gaming PC have an NVIDIA GPU with a recent driver? Which model?
6. Video or photos at stops: keep continuous video **and** add stop photos (the deck promises both), or only
   one?
7. Any deadline: the JKR demo date and venue?

## 8. Working style the user expects

- Plan first, then execute in phases. Commit small, push often, and update `HANDOFF.md` and the docs as you go.
- Plain-language summaries.
- Exact commands for anything the user must run.
- Say clearly what's verified and what isn't.
- Prefer removing manual steps over adding options. When in doubt, ask one short question rather than guess
  at hardware or vendor interfaces.
