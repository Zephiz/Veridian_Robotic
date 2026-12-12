# Robot auto-stop, X5 stopped on reconnect, X5 trimmed in processing

Status, 9 Dec 2026: **plan; phase 0 and phase 1 built.** Hafiz answered the questions (section 6). The read-only
navigation-state log is in the wizard and runs by itself on the next route run (colleague's laptop). Nothing is
installed on the robot and no robot setting changes until Hafiz says yes (section 7). Revives the BACKLOG item
"Robot-side auto-stop" (on hold since 8 Dec).

Hafiz's ask (9 Dec): the robot's own recording stops by itself when the route is finished or something interrupts it.
When the robot is back near the laptop, the wizard stops the X5. Processing then cuts the X5 video at the moment the
robot stopped, so the walk back is not in the run.

---

## 1. Why this works with the current sync

- Processing lines up the X5 with the robot by **motion** (robot turns against the X5 gyro, `lib/sync.mjs`
  `fitRobot`), not by start/stop times. The 8 Dec rule "start and stop together" was about keeping things simple, not
  about the sync itself. The sync only needs the X5 video to **cover** the robot's recording: X5 started at or before
  the robot, stopped at or after it. With auto-stop the X5 always stops later, so that holds.
- The stitched export's start must not be trimmed, but its end may be (`process-session.mjs` step 6 checks the
  start only). Cutting the processed copy at the end is safe.
- The original `.insv`/`.lrv` and the full stitched export stay untouched. Only the viewer's copies
  (`pano_4k.mp4`, the robot camera copies, thumbs, stop stills) end at the cut.

## 2. What the vendor guide gives us (and what it does not)

Source: `docs/vendor/LYNX_M20_Software_Development_Guide_V1.3.1.md` §1.4.4-1.4.7. Query only: **1007/1**
(navigation task state) answers `Value` (point number of the current task), `Status` (0 idle, 1 leaving dock,
2 preprocessing, 3 navigating, **4 navigation complete**, 5 entering dock, 0xff paused) and `ErrorCode`
(0x2300 point reached, 0x2302 cancelled, 0x8605 timeout, 0xA301 fall/soft stop, 0xA302 battery under 20%,
0xA34B stuck at an obstacle, 0xA313 lost localisation, and so on).

Not in the guide, and not yet seen on our robot:

- **Whether a route started from the controller app shows up in 1007/1.** We have only ever read 1007/1 while idle
  (`robot-check.mjs`). The controller may send 1003/1 point by point (then it shows) or run its own task manager.
- **There is no "route finished" message.** 1007/1 is per point: Status 4 / 0x2300 comes at every stop. The robot
  doesn't know which point is the last one of the route.
- How long the robot waits at an inspection stop before the next point arrives.

So phase 0 is a read-only look at a normal route run before anything is built on the robot.

## 3. Design

### 3.1 On the robot: a per-run watcher, not an installed service

- A small Python 3 script (standard library only; the NOS runs Ubuntu 20.04 with ROS 2, so `python3` is there:
  to confirm in phase 0) is **uploaded by the wizard with each Start all recording**, into `~/robot360_bags/`, the
  same way `frontcam.mjs` uploads its `rec.sh`. It is started detached (`setsid nohup`) next to the recorder and
  **exits once the run is over**.
- No systemd unit, no cron, no boot entry, no change to any robot file outside `~/robot360_bags/`. A reboot leaves
  nothing running. Removing it means deleting two files. This is the same footprint as the on-board recorder
  Hafiz approved on 7 Dec, plus one process.
- It **only reads**: 1007/1 (and 1007/2 pose) over UDP `10.21.31.103:30000`, the same queries the laptop already
  sends. It never sends 1003/1004 or any other command, never moves the robot, never touches the clock (the
  request's `Time` field is informational; same as `lib/robotproto.mjs`).
- When it decides the run is over, it does **exactly what the wizard's Stop does for the robot side**, nothing else:
  remove the camera run flags and SIGINT the two ffmpeg recorders (`frontcam.mjs` stop), and SIGINT the
  `ros2 bag record` process (`bagScript('stop')`). The bag recorder runs as root, so the watcher is started with
  the same `sudo` as the recorder.
- It writes `~/robot360_bags/<session>.autostop.json`: robot-clock times of route start, last point reached, the
  end decision, the stop, the reason, and the 1007/1 log (one line per change). The wizard copies it into the
  session's `robot\` folder with the bag.

### 3.2 When is the run over

Checked once a second. Times are defaults, settable per run from the wizard:

| Case | Rule | Reason written |
| :- | :- | :- |
| Route finished (point count known) | Status 4 + 0x2300 on the route's last point, robot still for 10 s | `finished` |
| Route finished (count not known) | Status 4 or 0 after navigation was seen, no new point for **90 s** (longer than a stop's wait), robot still | `finished (no new point for 90 s)` |
| Cancelled | 0x2302, then no new point for 30 s | `cancelled` |
| Interrupted | Any error code in the table (fall, battery, stuck, lost localisation...), then no navigation for **30 s** (Hafiz, Q4) | `interrupted: <code> <meaning>` |
| Safety caps | Recording longer than 3 h, or robot storage under 1 GB | `cap: ...` |

- A 30 s grace before an interruption counts as the end (Hafiz, Q4), in case the operator clears an obstacle and
  carries on. If Status goes back to 3 (navigating) within the grace, the watcher carries on as if nothing happened.
- The **cut point** for processing is not the stop moment but the **end decision's trigger** (last point reached,
  or the error) plus 5 s, so the waiting time is cut too.
- The point count: the wizard can take it from the route's previous run (the largest `Value` seen in its
  `autostop.json`), or the operator types it. Without it the 90 s rule applies.
- Never during a mapping run (no navigation task then): Map a floor keeps today's manual stop.
- The wizard's Stop all keeps working at any time and wins: it also ends the watcher.

### 3.3 In the wizard

- **Start stays on the laptop** (robot check, X5 over Bluetooth, the bag and cameras, plus the watcher). Starting
  needs the X5 and the laptop next to the robot anyway.
- Step 2 shows "The robot stops its own recording when the route is done" and, while connected, what the watcher
  sees (point 3 of 7, navigating).
- On reconnect (top bar "robot connected"), the wizard reads `autostop.json`. Hafiz (Q3): reconnecting alone must
  not stop anything, because the laptop can't tell from a reconnect that the route is over. So:
  - the robot **has** stopped itself (`autostop.json` says so, and the bag and cameras are not running): the wizard
    shows why and when, and stops the X5 over Bluetooth by itself;
  - otherwise nothing stops by itself; the operator presses Stop all as today.
  `runStop` already treats a stopped bag as fine; the camera stop gets the same "already stopped" handling.
- `session.json` `run` gains `robotStopped` (robot clock), `stopReason` and `cutAt` (robot clock); `stopped` stays
  the time the last recording (the X5) stopped, so Collect still finds the files by time.
- The Collect check that warns when the X5 clip is much shorter than the path stays; a much longer X5 clip is now
  normal and gets an info line ("X5 ran 4 min longer: cut in processing").

### 3.4 In processing (`process-session.mjs`)

1. After the X5-robot fit (step 3), the cut in video time is
   `cut_x5 = (cutAt or the bag's last pose) - r0 - D + 5 s`, kept inside the video.
2. Step 5 makes `pano_4k.mp4` (and the motion and body-band files) only up to `cut_x5` (`-t`). The front and
   rear camera copies, thumbs, stills and the floor-plan track end at the same moment.
3. Optional, later: the SDK stitch only up to the cut (saves stitching the walk back) if the MediaSDK takes a time
   range; otherwise the full stitch stays and only the copy is cut.
4. The fit's search range is narrowed with the clocks: X5 file name time against the bag start (clocks are within a
   minute or two), so the extra turns of the walk back can't pull the match to a wrong offset. The existing
   "Timing is unambiguous" check stays.
5. QA report: "Cut at 12:41:07 (robot: finished at point 7); 3 min 40 s of walk back left out" and the reason
   from `autostop.json`. A run that ended on an error says so in its run box ("interrupted at point 4: stuck at an
   obstacle").
6. Sessions without `autostop.json` and without a long X5 tail process exactly as today.

## 4. Costs and risks

- **X5 card:** about 1.5 GB per minute at the current bit rate (HARDWARE.md: 15 GB per 10 min). A 5-minute walk
  back is about 7.5 GB more on the card and about 4 min more to copy over Wi-Fi (30 s per GB). The X5 runs off the
  robot's power bank, so battery is not the limit; card space is. The wizard's start check could warn under 30 GB.
- **Stopping the X5 still needs the laptop.** If nobody reconnects, the X5 records until its card fills. The ESP32
  / Bluetooth-on-robot items in BACKLOG would close that later.
- **Wrong "finished" call** (a stop longer than 90 s): the robot's recording stops early and the rest of the route
  is lost from the bag and robot cameras (the X5 still has it). The point-count rule avoids this; phase 0 measures
  the real stop times; the dry run (phase 2a) shows it before anything is really stopped.
- **30 s grace is short:** if clearing an obstacle takes longer, the robot's recording ends there and the rest of
  the route is only in the X5 video. Phase 0's log shows how long real interruptions last; the grace is one setting.
- **Robot side:** a new process on the NOS during runs. It reads and signals only our own recorders. Its CPU and
  network load is one small UDP query a second.

## 5. Phases

| Phase | Where | What | Needs |
| :- | :- | :- | :- |
| 0. Look | Wizard, on the next normal route run (colleague's laptop) | **Built 9 Dec (Hafiz OK, Q1).** While a route run records, the wizard logs 1007/1 twice a second and the pose once a second to `robot\navstate.jsonl` (`lib/navlog.mjs`, read-only); the top bar shows "robot connected · point 3, navigating"; Stop all prints a summary (points, longest stop wait, errors, gaps). Once per Start it saves `python3`/`node` versions, `ROS_DISTRO` and `ros2 topic list -t` from the NOS to `robot\nos_info.txt`. The laptop only hears the robot while in Wi-Fi range, so gaps are logged. Answers section 2. | Done; needs one route run with the updated wizard (`git pull` on that laptop) |
| 1. Cut in processing | Cloud | **Built 9 Dec** (Hafiz: cut the start too). Every route run is cut to the route: from 3 s before the start to 5 s after the end, start and end from `robot\navstate.jsonl` when there is one, else from the robot's movement (`lib/cut.mjs`, process-session step 4b). Only the 4K copy is cut; keyframes outside are dropped, and everything after (export check, body, gyro lag, cameras, track, events, stills via `viewer.json` `masterFrame0`) is shifted by the cut. `--no-cut` / `"cut": false`. `test/cut-route2.mjs` 14/14 on route2. Checked on the real 10 Dec run (Hafiz). **12 Dec (Hafiz):** the start is now the moment point 1 is reached (1 s kept before it), so the robot's walk to point 1 is left out; with the navigation log both ends are used to the millisecond, and the robot's time zone comes from the log, not from the processing computer. Step 2 of section 3.4 (end at `cutAt` from `autostop.json`) waits for phase 2. | Done |
| 2a. Watcher, dry run | Laptop + robot | Watcher uploaded and started with Start all, but it only **logs** "would stop now (reason)". The wizard still stops everything. Two or three runs, compare its call with what happened. | **Hafiz's yes** (new process on the robot) |
| 2b. Watcher stops | Laptop + robot | Same watcher allowed to stop; wizard stops the X5 on reconnect. | **Hafiz's yes** after 2a |
| 3. Docs | Repo | HARDWARE.md, HOW_IT_WORKS.md, operator guide, STATUS decisions line, HANDOFF. | |

Phase 1 is useful on its own: any run where the X5 was stopped late is cut to the robot's run.

## 6. Hafiz's answers (9 Dec)

1. Phase 0 logging: yes, on his colleague's laptop, where the wizard runs. So it is a wizard feature, not a separate
   session.
2. Start stays on the laptop: yes.
3. X5 stop: a button, because a reconnect doesn't mean the route is over. Automatic only when the wizard knows the
   robot has already stopped itself.
4. Interruption grace: 30 s.

## 7. Not done without a yes

Uploading or running the watcher on the robot (2a), the watcher stopping recordings (2b), any robot config change.
Phase 0's `ros2 topic list` is a read over the same SSH the wizard already uses, covered by Q1. Never: the robot clock,
navigation commands, original footage.
