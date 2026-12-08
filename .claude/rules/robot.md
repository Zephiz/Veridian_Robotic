---
paths:
  - "Robot360/pipeline/robot-check.mjs"
  - "Robot360/pipeline/lib/{robotproto,bag,frontcam,map,x5ble,x5wifi,x5osc}.mjs"
  - "Robot360/pipeline/lib/x5ble.py"
  - "Robot360/pipeline/wizard/server.mjs"
  - "Robot360/pipeline/test/fake-robot.mjs"
  - "docs/HARDWARE.md"
  - "docs/vendor/**"
---
# Robot side (LYNX M20 Pro, NOS 10.21.31.106, GOS 10.21.31.104, protocol host 10.21.31.103 UDP 30000 / TCP 30001)
- Protocol (development guide V1.3.1, `docs/vendor/`): only queries are free to send: 100/100 heartbeat, 1002/x
  status, 1007/1 nav state, 1007/2 pose, 2002/1 perception, 1101/7 sleep query. Everything else changes the robot.
  Motion: 2/21 axis, 2/22 motion state, 2/23 gait, 2/24 charging, 1003/1 nav task, 1004/1 cancel nav, ROS2 `/NAV_CMD`,
  `/MOTION_STATE`, `/GAIT`. Clock: 1101/15, 1101/16 (never). `lib/robotproto.mjs` is a read-only client; keep it so.
- Before asking for a motion go-ahead, say how far and how long the robot will move. Minor moves are fine to ask for.
- `.claude/hooks/guard.mjs` asks Hafiz before: motion, clock, non-query protocol messages, ros2 service/param/launch,
  SSH writes outside `~/robot360_bags` and `~/robot360_cams`, deleting recordings. Don't route around it (no wrapper
  scripts or encoded commands to dodge the prompt).
- Nothing on the robot side may need internet: the laptop is on the robot Wi-Fi during runs.
- Mapping runs write `.sessions/*/poses.txt`; route runs on an existing map write none, so the wizard records the path
  on the robot (`ros2 bag record` as root on the NOS; `lib/bag.mjs` reads `/ODOM`). Older sessions may hold a laptop
  `pose_log.jsonl` (logger removed 8 Dec); `lib/poselog.mjs` still reads those.
- Try protocol code without the robot: `test/fake-robot.mjs` then `robot360 check --host 127.0.0.1`.
