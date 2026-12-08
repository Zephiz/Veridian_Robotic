# Pose logger (`robot360 log`)

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.

A route run on an existing map leaves no `poses.txt` on the robot, so the pipeline has no robot path for it. The pose
logger records that path from the laptop: it asks the robot where it is (protocol message **1007/2**, map frame)
10 times a second and writes one line per answer to `<session>\robot\pose_log.jsonl`, stamped with the laptop clock.
When a session has a pose log, `process` uses it for the path and the map folder only for the floor plan and lidar.

**Read-only.** It sends only queries (1007/2 pose, 1007/1 navigation task state, and the 100/100 heartbeat only if you
add `--heartbeat`). It never moves the robot, changes its settings or maps, or touches its clock. It needs no internet.

Launchers in `Desktop\Veridian_Robotic\Robot360\`:

| Double-click | Same as typing (in the Robot360 folder) | What it does |
| :- | :- | :- |
| `Robot Check.cmd` | `robot360 log --check` | Asks the robot for its pose for about 5 s over UDP and TCP and says PASS / WARN / FAIL. Writes nothing. |
| `Pose Logger.cmd` | `robot360 log` | Logs into the newest session made today until you press Ctrl+C. |

In PowerShell type `.\robot360 log`; in a plain Command Prompt `robot360 log` works.

---

## Monday morning: the 2-minute check (laptop on the robot Wi-Fi)

Before leaving the office Wi-Fi (this needs internet):

1. In `Desktop\Veridian_Robotic`: `git pull`. You should see `Robot360\Robot Check.cmd` and `Robot360\Pose Logger.cmd`.

Then, with the robot on and standing on the office map:

2. Connect the laptop to the robot Wi-Fi (`CA9B_NO...`).
3. Double-click **`Robot Check.cmd`**. If Windows asks whether Node.js may use the network, allow it (private and public).
4. A good result looks like this:

   ```
     UDP 30000: 30 of 30 pose requests answered
       reply time: median 12 ms, worst 40 ms
       pose now: x 3.41 m, y -1.07 m, heading 87.0 deg; localisation OK, confidence 0.95
       robot clock: 2026-12-07 09:02:11 = laptop +3 s (robot sends whole seconds; logged only, nothing is changed)
       navigation task: point 0, state 0 (0 idle, 3 navigating, 4 complete), error 0
     TCP 30001: 10 of 10 pose requests answered
     ...
   RESULT: PASS - UDP works (30 of 30).
   ```

5. While the operator moves the robot with the controller (setting the route anyway), run the check once more:
   x, y and heading should change, and localisation should stay OK.
6. Send us the two outputs (copy the window text). That is the first real evidence of how the robot answers.

If it says **FAIL**:
- `ping 10.21.31.103` from the laptop. No reply = not on the robot network.
- Allow Node.js through the Windows firewall, run the check again.
- Try `robot360 log --check --heartbeat` once (the robot may only talk to clients that send heartbeats).
- If only TCP works, log with `robot360 log --tcp` (or `Pose Logger.cmd --tcp` from a terminal).
- If **localisation is LOST**: relocalise the robot on the office map before the route run.
- Still failing: keep recording the run anyway (X5, front camera) and see "Backup" below.

Also note which map is active (read-only; you need the name for copying the map after the run):

```
ssh user@10.21.31.106 "readlink -f /var/opt/robot/data/maps/active"
```

## The route run (Monday)

1. `New Session.cmd` (or `robot360 new "office L3 route" --site office --floor L3 --route l3-loop`, which also puts
   the run in the office site). Works offline; Drive uploads later.
2. `Pose Logger.cmd`. Check the window shows the session name and a line like
   `00:12  121 poses (10.0/s)  x 3.41 y -1.07 hdg   87  localised 0.95`.
3. Start the front-camera recording on the controller, then press record on the X5.
4. Robot stands still 10 s. **Sync turn** with the controller: about 90 deg left and back. Stand 2 s.
5. Start the route on the controller. The robot walks it by itself. Leave the logger window open.
6. When the route ends: sync turn again, stand 5 s.
7. Stop the X5, stop the front-camera recording, then press **Ctrl+C** in the logger window. It prints how many
   poses it saved. (If the window was closed by mistake, a copy is in `%TEMP%\robot360_poselog\`.)
8. Copy the active map into the session's `robot\` folder (PowerShell; the password is `'`). First its real name
   (`active` is a link, and copying the link itself may not copy the folder):

   ```
   ssh user@10.21.31.106 "readlink -f /var/opt/robot/data/maps/active"
   scp -r user@10.21.31.106:/var/opt/robot/data/maps/<the map-... name it printed> "<session folder>\robot\"
   ```

   That map's own `poses.txt` is from the old mapping run; the pipeline ignores it because the session has a pose log.
9. X5 files into `x5\`, front camera into `frontcam\`, Studio export into `export\`, then `Process Session.cmd`.

Started the logger twice in one session? Each start writes a new file (`pose_log.jsonl`, `pose_log_2.jsonl`, ...);
the pipeline merges them.

## What the pipeline does with it

- Reads all `robot\pose_log*.jsonl`, drops poses where the robot said it was not localised, and thins the 10 Hz log
  to keyframes (one a second, or every 0.5 m or 10 deg) so the existing sync and track code runs unchanged.
- Lines up the X5 with the log by matching X5 gyro turns with the logged heading (same as mapping runs; clocks are
  not used), trims the log to the video and fits again.
- New QA checks: **Pose log** (poses per second and longest gap during the video), **Robot localised**,
  **X5 covered the whole route**, and **Robot path is from this run** (red if a session without a pose log has a
  map path from another day: that is a route run processed without its log).
- Navigation task changes (1007/1) are kept; "point reached" moments appear as events on the viewer timeline
  ("Task point N reached"), ready for the stop stills work.

## Log format

One JSON object per line. The first line is a header (`type: "header"`), the last a footer (`type: "footer"`, written
on Ctrl+C) with counts and the robot-minus-laptop clock difference.

| Line | Fields |
| :- | :- |
| pose (no `type`) | `t` laptop clock in s since 1970 (midpoint of request and reply), `rtt` ms, `x y z` m and `roll pitch yaw` rad in the map frame, `loc` 0 = localised / 1 = lost, `conf` 0-1, `reloc`, `rtime` robot clock (whole seconds) |
| `type: "nav"` | written when the navigation task state changes: `value` task point, `status` (0 idle, 3 navigating, 4 point reached, ...), `err` |
| `type: "msg"` | anything else the robot sent (status reports with `--heartbeat`) |

The laptop clock is read once at start and then advanced by the monotonic clock, so a Windows time correction during
a run can't bend the log.

## Backup: the robot records its own pose (your choice, not set up)

If the Wi-Fi is unreliable on a site, the robot can record its pose topic itself on the navigation host (NOS), and
we copy it off afterwards. It writes a few MB under `/home/user` on the robot and changes no settings, but it is
something running on the robot, so it's your call. We would need the pose topic's name first (read-only):

```
ssh user@10.21.31.106
source /opt/robot/scripts/setup_ros2.sh
ros2 topic list | grep -i -E "pose|odom|loc"
```

Then, during a run, in the same SSH window:

```
ros2 bag record -o ~/robot360_bags/office_route_001 <topic from the list>
```

Ctrl+C after the run and `scp -r user@10.21.31.106:~/robot360_bags/office_route_001 "<session>\robot\"`. The pipeline
can't read a bag yet; we'd add a converter only if the laptop log turns out unreliable. The vendor guide doesn't name
the pose topic, so the list above is the first step, not a guess at the name.

## Tests (no robot needed)

```
node Robot360/pipeline/test/fake-robot.mjs <poses.txt>      # a stand-in that answers like the guide describes
node Robot360/pipeline/pose-logger.mjs --check --host 127.0.0.1
node Robot360/pipeline/test/poselog-run003.mjs <Robot360_Data/fixtures/run003>
```

The second test builds a stand-in pose log from run 003 (10 Hz, laptop clock 1234.5 s off, jitter, a Wi-Fi gap, lost
poses, a cut-off last line) and runs the pipeline's pose-log path against the mapping-path reference. Neither test
says how the real robot answers: Monday's check does.
