# Brief for the next Robot360 work session (written 5 Dec 2026, updated with the user's answers)

You are continuing work on **Robot360**, Veridian Robotics' pipeline that turns a robot mapping run into a
360° site viewer with a floor plan, notes and a QA report. This brief gives you the context, the goal and a
phased plan. **Plan before you code:** read sections 1–5, then write your own plan for phase A and show it to
the user before changing anything.

**Deadline: the JKR live demonstration is on 17 Dec 2026.** Phases A–D are ordered so the demo workflow is
solid and simpler first. Anything that risks the demo comes after it.

The user is Hafiz, Veridian Robotics, Malaysia (UTC+8). You'll most likely run **on the gaming PC**, so you
won't need to clone anything:

- **Repo:** already at `C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic`. Run `git pull` first.
- **Reference files:** in `C:\Users\hafee\My Drive\Sync_Workspace\Reference\`. That's the JKR proposal deck,
  the two OpenSpace PDFs, the DroneDeploy ground-robotics video, the robot photos with the X5 mast, the
  Insta360 SDK approval email and the robot's RTSP table. A README there lists them; section 4 summarises
  what matters in them.
- **Robot vendor guides:** in the repo under `docs/vendor/` (section 3).

---

## 1. Start here

1. Repo: `github.com/Zephiz/Veridian_Robotic`, branch `main`. Read in this order:
   - **`docs/ROBOT360_CONTEXT.md`**: the earlier session's full context, read this first. It covers what was
     built from 2 to 5 Dec, how the recordings are lined up, the camera model, the viewer and notes, the
     pipeline steps, **the open issues (section 9)** and **the rules the user set (section 11)**.
   - `HANDOFF.md`: where things are and the switching routine. Add a log entry when you finish a phase.
   - `docs/2026-12-05_reorganisation.md`: what changed on 5 Dec. All the old paths are gone.
   - `Robot360/README.txt`, `Robot360/CHECKLIST.txt` (field routine), `Robot360/PROGRESS.txt`,
     `Robot360/pipeline/README.txt`
   - The code: `Robot360/pipeline/process-session.mjs` (11 steps), `lib/*.mjs`, `viewer-template/`.
   - `docs/vendor/`: the robot's vendor guides, converted on 5 Dec from the vendor's DingTalk pages (most
     figures were not kept):
     - `LYNX_M20_Pro_Software_User_Guide_V1.0.2.md`
     - `LYNX_M20_Software_Development_Guide_V1.3.1.md`
     - `LYNX_M20_Hardware_Parameters.md`
     - `LYNX_M20_Software_Update_History.md`
     - `figures/m20pro_rear_interfaces.jpg`

     The original saved pages, with figures, are on the gaming PC in `Desktop\Lynx M20 Docs\`.
2. Machines (Windows 11, both have Node and ffmpeg via winget):
   - Laptop `laptop-ndv2kjcb`, user `User`: clone at `C:\Users\User\Desktop\Veridian_Robotic`.
     Its GPU crashes on 8K exports.
   - Gaming PC `desktop-33f2m8k`, user `hafee`: clone at `C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic`
     (the user wants it there). **NVIDIA RTX 4070 SUPER**: the place for stitching and heavy processing.
3. Data, in Google Drive for desktop (Mirror mode, same account on both PCs):
   `C:\Users\<user>\My Drive\Sync_Workspace\Robot360_Data\`
   - `sessions\_template\`: copied by New Session
   - `sessions\2026-12-03_run003\`: the only real run so far (5.4 GB `.insv`, 3.9 GB 8K Studio export,
     robot map, front-camera mp4, processed viewer)
   - `camera_mount.json`: the last camera fit
4. **Insta360 SDK** (downloaded, Windows), on the gaming PC at
   `C:\Users\hafee\OneDrive\Desktop\Windows_CameraSDK-2.2.4_MediaSDK-3.2.0\`.
   It's licensed, so keep it out of git. Point to it with a setting such as `INSTA360_SDK`. See section 3.
5. Rules:
   - Code lives only in git: commit and push. Data lives only in Drive. Never put a git repo inside My Drive.
   - Don't process the same session on two PCs before Drive has synced.
   - **Never command robot motion without the user's explicit go-ahead,** and only with a trained operator and
     a spotter on the emergency stop. Navigation tasks (type 1003) are robot motion. Reading pose, maps and
     camera streams is fine.
   - **The user's standing rules** (context, section 11), with one change from 5 Dec: **the robot password may be
     used** (see the next point). Keep original footage untouched; **don't change the robot's time settings**
     (NTP/chrony, or the protocol's time-sync messages 1101/15 and GPS sync); note authors are typed by the
     user. The Insta360 Studio export settings are listed there too.
   - **Robot login:** user `user`, password `'` (a single apostrophe; the vendor default, unchanged) on the NOS
     (`10.21.31.106`) and the GOS (`10.21.31.104`), for SSH and VNC. The user said on 5 Dec to use it and to
     automate as much as possible.
     - Prefer setting up an SSH key once with it, so scripts don't depend on the password.
     - Before deploying on a JKR site, suggest changing the default passwords.
   - If you can't run commands on the user's PC (no shell), give exact commands for the user to run, and
     check results through the files.

## 2. What exists today (working, verified 5 Dec)

**Field routine (manual, about 10 steps; see CHECKLIST):**

1. Start the controller's screen recording of the front camera.
2. Press record on the X5.
3. In MobaXterm, run `sudo drmap mapping` on the navigation host.
4. Stand still for 10 s, do a 90° "sync turn", walk the route, then sync turn and stand still again.
5. Run `sudo drmap stop_mapping`.
6. Stop the recordings.
7. Run New Session.
8. Copy into the session: the map (`scp` from `user@10.21.31.106:/var/opt/robot/data/maps/<map>`), the X5
   card files, and the controller recording.
9. Stitch in **Insta360 Studio by hand** on the gaming PC (8K, FlowState on, start not trimmed).
10. Run Process Session. It takes about 15–25 min, or about 9 min when slow steps are cached.

**Pipeline (`process-session.mjs`):**

- Finds the inputs and reads the robot map (occupancy grid, poses, lidar clouds).
- Syncs X5 and robot time by matching the X5 gyro against robot turns. Clocks aren't used.
- Checks the export, makes a 4K playback copy and checks the export's start frame.
- Matches the front camera by motion.
- Tracks the robot body in the 360 frame to find "robot forward".
- Builds the per-frame track, fits the camera mount to the lidar, and writes `viewer\` and `qa\report.html`.
- Slow steps are cached in `work\steps.json`, keyed by file name, size and time.
- Outputs are built in `%TEMP%\robot360_part` and moved into place when finished.

**Viewer:**

- A static page plus `serve.mjs` (a Node server: HTTP range requests, 8K paused frames via ffmpeg, a notes
  API).
- Features: 360 view, floor plan with path, front-camera inset, notes, follow-robot and lock-to-building
  modes.
- `pipeline\viewer-template\Open 360 Viewer.cmd` previews the template on the first session.

**Run 003 result:** verdict **warn**. Camera 1.21 m above the floor; yaw -84.7°;
`x5_t = robot_t + 0.696 s`; front camera = export - 3.27 s.

**Known issues:** see context section 9. Most urgent:

- **9a:** run 003's `viewer\media\controller.mp4` is damaged (decode errors). That's why the front-camera QA
  pictures are skipped. Fix with `--redo front`, then add a decode check after every encode.
- **9b:** the export-start decision should trust sound over picture motion. The current −1 frame is wrong.
- **9c:** sync turns are detected split in two.
- **9d, 9e:** compare tracks frame by frame against the hand-built viewer, and check floor and ceiling height.
- **9g:** the pipeline-built viewer still needs browser checks.

## 3. Hardware and interfaces (from the vendor guides and the SDK package)

### DEEP Robotics LYNX M20 Pro

- Wheeled-legged quadruped. 2 LiDARs, 2 wide-angle cameras. Maps up to about 50 × 50 m. About 2.5–3 h runtime.
- Three onboard hosts on the robot network:
  - **AOS** motion host
  - **NOS** navigation host: `10.21.31.106`; mapping, localisation, navigation; ROS 2 Foxy
  - **GOS** general host: `10.21.31.104`; *for user applications*
  - Robot services also answer at `10.21.31.103`
- Wi-Fi: `CA9B_NO.xxx_5G`; the Wi-Fi subnet is `10.21.41.0/24`. SSH `user@10.21.31.106` (NOS) and
  `user@10.21.31.104` (GOS).
- **Rear interface panel (M20 Pro):**
  - Port ① **USB 3.0 Type-C**: a usable USB host for the X5. Its output is limited to 5 V 1.4 A, so the X5
    still runs on its own battery.
  - 4 × 24 V 3 A + Ethernet, 1 × Ethernet, 1 × 72 V 5 A (360 W total external power).
  - The user guide's network diagram appears to wire the USB 3.0 port to the **GOS**; confirm with `lsusb`
    on the GOS when the X5 is plugged in.
  - The panel is an aviation-plug panel at the back. Official cables are needed, and there's an external-power
    switch under the cover.
- **Front and rear lights:** switched on and off with protocol message 1101/2 (`Front`/`Back` 0 or 1); colour
  effects with 1101/14.
  - **Not used for the demo** (the office is lit). Later it's useful for dark sites (unlit floors, plant rooms,
    stairwells), mainly for the front camera.
  - If used: keep the lights **on or off for the whole run, never switched mid-run**. A sudden brightness change
    disturbs the pipeline's motion matching and body tracking.
  - A capture-status colour (for example during inspection stops) is a nice touch for later. Only with the
    user's OK.
- **Sleep mode** (firmware ≥1.1.2): the robot lies down after a period with no messages. Keep this in mind
  for long idle periods; the protocol has a heartbeat (1.2.1) and sleep settings (1.2.9).
- **Mapping** on NOS:
  - `sudo drmap mapping [-n name] [-s no RViz] [-b don't activate]`, then `sudo drmap stop_mapping` (vendor
    guide; the user confirmed these are the right commands. Older notes saying `dr map mapping` are wrong.)
  - Maps are in `/var/opt/robot/data/maps/<name>-<date>-<time>/`, with an `active` symlink
  - `drmap pack` zips the active map to `/home/user/Downloads`
  - Map↔pixel conversion uses `occ_grid.yaml` (resolution, origin)
- **Inspection protocol** (development guide, chapter 1):
  - TCP `10.21.31.103:30001` or UDP `10.21.31.103:30000`, request/response.
  - Header: 16 bytes, starting `eb 91 eb 90`, then the ASDU length (little-endian) and a message ID.
  - Body: JSON or XML `{"PatrolDevice":{"Type":…,"Command":…,"Time":…,"Items":{…}}}`.
  - Useful messages:
    - **1007/2: pose in the map frame** (`PosX/Y/Z`, `Roll/Pitch/Yaw`, `Location` 0 = OK, `Confidence`)
    - 2002/1: localisation and obstacle state
    - **1003/1: navigation task** (go to a point; `PointInfo` 1 = task point, where the robot stops and holds)
    - 1003-series messages to cancel and query task state, plus navigation error notifications
    - 1101/15: external time sync (sets the robot's system time on all hosts). **Don't use it:** the user's
      rule is to leave the robot's time settings alone.
    - heartbeat and status reports
  - Appendix 1 has UDP sample code.
- **ROS 2 topics** (`su`, then `source /opt/robot/scripts/setup_ros2.sh`):
  - `/IMU` (200 Hz) and `/LIDAR/POINTS` (10 Hz; robot-internal only)
  - `/MOTION_INFO` (20 Hz), `/NAV_CMD`, `/CHARGE_STATUS`
- **RTSP:** front `rtsp://10.21.31.103:8554/video1`, rear `rtsp://10.21.31.103:8554/video2`.

### LiDAR and accuracy

- DEEP Robotics publishes **no mapping-accuracy figure** for the M20 Pro. Its LiDAR is listed as 2 × 96-line,
  360° × 90°, about 860,000 points/s. That matches the RoboSense Airy 96-beam, whose spec is ±1 cm ranging
  accuracy per point. The match is an inference: DEEP doesn't name the sensor.
- The user's working belief is **about 1.5 cm**. Treat that as a hypothesis to measure. Per-point sensor
  accuracy is not map accuracy: SLAM drift over a 30–70 m floor adds error, which needs measuring.
- The JKR deck promises an accuracy validation against site measurements. A useful tool for that:
  `robot360 accuracy`, which takes pairs of points picked in the cloud and the tape or laser-distance-meter
  measurements between the same features, and reports the error statistics.

### Insta360 X5

- Mounted on a rigid mast above the robot body. Records `.insv` with both lenses in one file, plus gyro data.
- **Long runs:** the team will fix a battery or power bank on the robot, wired to the X5's USB-C.
- **Note for later:** the X5 has one USB-C port. If the CameraSDK later controls the X5 over USB from the
  robot, power and data must share that port. That needs a USB-C hub with power pass-through, or the robot's
  own port, which supplies only 5 V 1.4 A.

### Insta360 SDK package (on the gaming PC; Windows x64)

- **`bin\MediaSDKTest.exe` is a ready-made command-line stitcher.** No C++ build is needed to start.
  Source and options are in `example\main.cc`. Options:
  - `-inputs <insv> -output <mp4>`
  - `-stitch_type template|optflow|dynamicstitch|aistitch`
  - `-output_size WxH` (default 1920x960; use 7680x3840)
  - FlowState is on by default; `-enable_directionlock`
  - `-enable_h265_encoder` (needed above 4096 px wide: H.264 hardware encoding is capped there)
  - `-bitrate`, `-model_root_dir` (default `<exe>\models`), `-enable_denoise`, `-enable_defringe`,
    `-image_sequence_dir` / `-image_type` / `-export_frame_index` (export chosen frames as stitched stills),
    colour and exposure options
- `bin\RealTimeStitcherSDKTest.exe` and `example\realtime_stitcher_demo.cc`: live stitching of the camera's
  preview stream. Not needed for the demo.
- **InsMetaDataSDK** (`InsMetaDataSDK-…\include\metaData.h`): `MetaDataParser::Parse(insv)`, `GetGyroData`,
  `GetExposureData`, `GetFirstTimeStamp()` (absolute start time of the recording), `GetSerialNumber`.
  It can replace our own `.insv` parsing in `lib\insv.mjs`, and gives a clock-based start time.
- **CameraSDK 2.2.4** (`CameraSDK-2.2.4-…-win64\`, with `CameraSDKDemo.exe` and its source):
  - USB control: the X5 must be in "Android" USB mode; Windows needs the libusbK driver (zadig).
  - `StartRecording`/`StopRecording`, `TakePhoto`, `GetCameraFilesList`/`DownloadCameraFile`,
    `GetBatteryStatus`, `GetStorageState`, `SyncLocalTimeToCamera`, `StartLiveStreaming`.
  - The docs also list a Linux build for x86-64 and aarch64 (that's what the robot's GOS would need). The
    user would have to download it separately.
- SDK docs: github.com/Insta360Develop/Insta360-Developer_Docs, under `docs/en/sdk/x-ace-go/desktop/`
  (`camera.md`, `media.md`).

## 4. Reference material: what it means for us

- **JKR proposal deck** (Veridian × Jabatan Kerja Raya):
  - Pilot of about 10 weeks: map once, repeat routes with LiDAR plus 360 at fixed inspection points.
  - **Live demo, 30 min:** robot mobility; autonomous route with inspection stops; 360 capture and
    walkthrough playback; LiDAR map and outputs; Q&A. The venue is mapped the day before, and recorded
    videos are the backup.
  - Capability table:
    - Available now: mapping, routes, 360 walkthrough video, point-cloud export, alignment.
    - **In development:** "location-tagged 360° photos at every stop".
    - Planned: scheduled runs with online review and issue tracking.
- **OpenSpace** (industry benchmark; BIMAGE is the Malaysian reseller):
  - Captures are auto-mapped onto drawing "sheets", with a timeline per sheet.
  - Split View compares two dates.
  - Field notes are pinned to a location; BIM overlay.
  - Video walks, or stationary 360 photos for dark areas.
  - Our equivalent: robot map = sheet, robot pose = location, run = capture date.
- **DroneDeploy Ground Robotics video** (Spot): scheduled autonomous run, 360 plus LiDAR, **automatic upload
  and processing**, issue reporting, remote validation, next run.

## 5. North star, and the goal for now

**North star (the user's words):** make it autonomous. The robot runs a **scheduled capture**, comes back, and
**outputs are ready for JKR to check and use**, with no one copying files or pressing buttons. Simpler
processes are the way there. **Be creative:** the user wants creative solutions, not only the steps written
below. Propose better ones when you see them.

Ideas worth weighing (not commitments; the demo comes first):

- **A capture agent on the robot's GOS** (`10.21.31.104`, the host for user apps) does the whole run. It reads
  pose (1007/2), runs a saved route of task points (1003/1), holds still at each stop, records the RTSP
  cameras, controls the X5 over the rear USB-C (Linux CameraSDK), returns to the dock (the robot supports
  autonomous charging), then hands the session over when a network is available. Robot motion runs only with
  the user's explicit go-ahead and an operator present until they say otherwise.
- **Routes without coding:** drive the route once while the pose log records. Stops are found automatically
  (stand-stills) and saved as a reusable route file. Or click stops on the floor plan in the viewer, which
  becomes a route editor.
- **Processing with no one at the PC:** the gaming PC watches the sessions folder. When a session arrives
  complete (a marker file), it stitches with the MediaSDK, processes and publishes. A notification says it's
  ready.
- **Outputs JKR can open without our tools:** a static version of the viewer (no Node server), with stop
  stills pre-made. An index page per site and map listing runs by date. Compare-by-stop between dates, and
  change highlights between runs at the same stop.
- **Preflight check before every run:** robot battery and localisation confidence, X5 battery and storage,
  RTSP streams alive, free disk. One green/red screen.
- **Time sync from data, not clocks:** pose log plus X5 gyro plus RTSP timestamps, so sync turns can
  eventually become optional (keep them until proven).

## 5b. The goal for this session: a streamlined workflow

The user wants the process **simpler: fewer manual steps, fewer tools, obvious commands.** Target:

```
FIELD (laptop on the robot Wi-Fi)              OFFICE (gaming PC)
  robot360 start "hallway run 004"               robot360 process <session>
    - new session from template                    - stitch .insv with MediaSDKTest.exe (no Studio)
    - X5: press record (later: CameraSDK)          - existing pipeline -> viewer + QA report
    - record front camera from RTSP                - stop stills (8K) at each inspection stop
    - log robot pose (1007/2) with wall clock    robot360 view <session>
  robot360 stop                                  robot360 compare <run A> <run B>   (after the demo)
    - stop recording; pull the map from the NOS
    - copy the .insv in (card or CameraSDK)
```

**Capture decision (made with the user): video stays the main capture.** "Photos at stops" come **from the
video, not a second capture**:

- The robot stands still at each inspection stop.
- The pipeline finds the stops from its own track (speed ≈ 0 for a few seconds), or from task-point
  arrivals once the API is logged.
- It exports one stitched 8K still per stop (MediaSDKTest `-export_frame_index`, or ffmpeg from the 8K
  export) and tags it with the map pose.
- That delivers the deck's "location-tagged 360° photos at every stop" without touching the camera mid-run.

Real photo mode via CameraSDK (`TakePhoto`) is optional later, for dark areas.

## 6. Phased plan

Each phase ends in a working, committed, pushed state, with a `HANDOFF.md` log entry. Stop after any phase if
usage runs low. **Phases A–D are aimed at the 17 Dec demo.**

### Phase A: get oriented and settle the blockers (short)

- `git pull`, read section 1, and confirm run 003 processes cleanly (mostly "already done").
- Ask the user the section-7 questions in one batch, then write the plan for B–F.

### Phase B: one command and a single how-to

- Add `Robot360\robot360.cmd`, wrapping a Node CLI (`pipeline\cli.mjs`). Subcommands: `new`, `process`,
  `view`, `status`, and later `start`, `stop`, `stitch`, `stills`, `compare`.
- Keep the old `.cmd` launchers working.
- Rewrite `CHECKLIST.txt` as the short operator routine, with the real `drmap` commands.
- Add `docs/WORKFLOW.md`, one page: what to run, where, what comes out.
- Fix context issues **9a, 9b, 9c** (then `--redo front,calib` on run 003), and run the **9d** comparison and
  the **9g** browser checks.
- Wire in `tools/pcd-check`: run it on the map in Process Session, and add `robot360 check <session|pcd>`.

### Phase C: stitching without Studio (biggest manual step removed)

- Add `pipeline\lib\stitch.mjs`, which calls `MediaSDKTest.exe` (path from `INSTA360_SDK`). Defaults:
  `-stitch_type optflow -output_size 7680x3840 -enable_h265_encoder`, FlowState on, direction lock off.
- `process`: if `export\` has no `.mp4` but `x5\` has an `.insv`, stitch first into
  `export\<insv-name>_8k.mp4`. Stitch through the temp folder like the other slow outputs.
- Validate on run 003 against its Studio export:
  - frame count, frame rate and duration
  - the step 6 export-start check
  - the robot-forward track and camera fit, within tolerance

  Write the comparison into the QA report. Time `optflow` vs `aistitch` on the RTX 4070 SUPER and pick one.
- **Done when:** a session with only `x5\`, `frontcam\` and `robot\` processes end to end on the gaming PC.

### Phase D: stills at inspection stops, and demo polish

- Detect stops from the track. Export one stitched 8K still per stop, as JPG with the pose in `stops.json`.
- Viewer: stop markers on the floor plan; click to open the 360 still (or jump the video there).
- Demo rehearsal checklist (in `docs/WORKFLOW.md`):
  - map the venue the day before
  - route with stops
  - record, process, play back
  - backup videos ready
  - Q&A on outputs: point cloud (PCD, checked by `tools/pcd-check`, plus the LAS/E57 export from phase B or D)
  - Rehearse in Veridian's office.

### Phase E: field capture automation (only what's safe before the demo; the rest after)

- **Front camera:** record `rtsp://10.21.31.103:8554/video1` with ffmpeg (`-rtsp_transport tcp -c copy`,
  segmented), with the wall-clock start in `session.json`. This replaces the controller screen recording; the
  existing motion matching stays as the check.
- **Pose log:** poll 1007/2 over UDP or TCP at about 10 Hz into `robot\pose_log.jsonl` with the laptop's
  wall-clock timestamps. This is read-only and safe. **Don't set the robot's time** (user rule). Log clock
  offsets instead, and keep the sync-turn motion matching as the source of truth.
- **Map pull:** `scp` the newest map from the NOS over an SSH key, or use `drmap pack`.
- **`.insv` start time** from InsMetaDataSDK `GetFirstTimeStamp`, compared with the gyro sync.
- `robot360 start` / `stop` tie this together and print a clear on-screen checklist.
- **Later:** X5 control via CameraSDK. That needs a USB host on the robot: the **GOS** (`10.21.31.104`) is the
  candidate (Linux SDK, aarch64?), or a small companion PC. Scripted routes with 1003/1 task points come after
  the demo, and only with the user present.

### Phase F: compare runs (after the demo; OpenSpace Split View, JKR repeatability)

- Group sessions by site and map. Show the same stop from two runs side by side, with a linked view direction.
- Report the pose difference per stop.

## 7. Answers so far, and what's still open

**Answered by the user (5 Dec):**

- **X5 over USB:** the robot has a rear USB-C port (section 3), which can come later. For now the X5 is
  started by hand and its card is copied afterwards. To do it later: check the GOS OS and CPU
  (`uname -a`, `lsb_release -a`); the CameraSDK needs the Linux aarch64 or x86-64 build, a separate download.
- **Field laptop:** on the robot's Wi-Fi during runs, switching between the robot Wi-Fi and a hotspot or
  internet. So `start`/`stop` must work **with no internet**. Google Drive uploads catch up by themselves when
  the laptop is back online. Don't need internet and the robot at the same time.
- **SSH key:** the user didn't know the term. Explain it simply ("lets the script pull the map from the robot
  without typing the password each time") and set it up with them: `ssh-keygen`, then append the public key
  to `~/.ssh/authorized_keys` on the NOS, using the vendor's default password once.
- **Demo venue:** JKR will say later. Don't plan around it: **test in Veridian's office**, which can be mapped
  at any time. Run 003 stays as the backup dataset.
- **Point-cloud checker:** now in the repo at `tools/pcd-check/pcd_check.py` (see its README).
  - Standard-library Python with a window and a command line.
  - Checks a `.pcd` and draws a top-down picture coloured by height. The packaged `.exe` stays outside git.
  - **It does not export LAS or E57**, although the deck says the data "exports to LAS and E57". Add an export
    (`robot360 export <session> --las`). **The user chose LAS.** LAS 1.2/1.4 can be written with the standard
    library or `laspy`. Validate the export by opening it in CloudCompare.
  - Also run the checker in Process Session on the map's `full_cloud.pcd`, and put its verdict and picture in
    the QA report.
- **Insta360 SDK:** the team hasn't used it yet; it's **exploration they want**. Phase C is the place for it,
  starting with the ready-made `MediaSDKTest.exe`.
- **Accuracy:** see section 3, "LiDAR and accuracy".
- SDK location: section 1. GPU: RTX 4070 SUPER. Video is the main capture; stop stills come from the video
  (section 5).

**Still open:** none blocking phases A–D.

## 8. Working style the user expects

- Plan first, then execute in phases. Commit small, push often, and update `HANDOFF.md` and the docs as you go.
- Plain-language summaries.
- Exact commands for anything the user must run.
- Say clearly what's verified and what isn't.
- Prefer removing manual steps over adding options. Don't guess hardware or vendor interfaces: read
  `docs/vendor/` or ask.
