# Veridian_Robotic: Robot360

The LYNX M20 Pro robot dog carries an Insta360 X5. Robot360 turns one run (360 video plus the robot's map and path) into a
browser walkthrough: 360 view, floor plan, stop stills and the point cloud. Repeat runs of a route become a site (compare
at stops, issues across runs, run reports). Client: JKR. Live demo: 17 Dec 2026.
Docs: `docs/STATUS.md` (goal, what works, what's left, demo script), `docs/HOW_IT_WORKS.md` (data folder, session
layout, stitching, processing stages, timing), `docs/HARDWARE.md` (robot, X5, robot cameras), `Robot360/README.txt`
(operator guide), `docs/BACKLOG.md`, `HANDOFF.md` (log). Design records in `docs/design/`; `docs/archive/` is the 2-7 Dec
workflow (gaming PC, Studio, laptop pose logger): history only. Read only the parts your task needs.

# Commands (Node 18+, ffmpeg on PATH)
- Capture Wizard (the front door for capture, collect, stitch, process): `Capture Wizard.cmd`, or
  `node Robot360/pipeline/wizard/server.mjs [--port 8377] [--no-open]` (`npm run wizard`). Read-only toward the robot
  except the approved recordings (`ros2 bag record` and the camera recorders on the NOS).
- New session folder: `node Robot360/pipeline/new-session.mjs <name> [--no-open]`
- Process a session: `node Robot360/pipeline/process-session.mjs [session folder] [--redo all|stitch,transcode,front,body,calib,cloud] [--stitch 4k|8k|studio] [--no-wait]`
  (steps are cached in `<session>/work/steps.json`; outputs land in `<session>/viewer/`). With `export\` empty it stitches
  the 360 video itself with the Insta360 MediaSDK (`lib/stitch.mjs`, 4K at 30 Mbps by default; takes `MediaSDKTest.exe`
  from `INSTA360_MEDIASDK`, else the unzipped SDK in the shared Drive folder `Sync_Workspace\Tools\Insta360_SDK` (run in
  place), else `Desktop\Insta360_SDK`; a still-zipped Drive copy is unzipped once into `%LOCALAPPDATA%\Robot360\Insta360_SDK`). Results of the SDK test: `docs/design/SDK_STITCHING.md`.
- One entry point for all of these: `node Robot360/pipeline/robot360.mjs <check|new|process|view|las|site|bim>` (`Robot360\robot360.cmd`)
- Robot check (read-only, 1007/2 over UDP/TCP): `robot360 check` (`robot-check.mjs`; the wizard's step 1)
- View: `node Robot360/pipeline/viewer-template/serve.mjs [--session <name>] [--lan]`, then open the printed URL (`--lan` for tablets)
- Site (repeat runs, compare, issues across runs, run reports): `node Robot360/pipeline/robot360.mjs view --site <site>`;
  rebuild with `robot360 site build <site>` (sessions join a site via `site`/`floor`/`route` in session.json; see `Robot360/pipeline/site-viewer/README.txt`)
- BIM compare: `node Robot360/pipeline/robot360.mjs bim import <model.ifc> --site <s> --floor <f>` (needs `npm install`; `docs/design/BIM_COMPARE_PLAN.md`)
- Point-cloud check: `python tools/pcd-check/pcd_check.py <file.pcd> --report`; LAS of any map: `robot360 las <pcd|map|session>`
- Public 360 dataset (Holo360D, internal testing only) as a session: `tools/public-datasets/README.txt`
- Smoke test on the run 003 fixtures: `npm test` (about 3 min; `npm run test:quick` about 10 s). Fixtures: `ROBOT360_FIXTURES`,
  else `<data folder>/fixtures/run003`. `npm test` also runs `test/smoke-route2.mjs` on a route run (`ROBOT360_FIXTURES_ROUTE2`,
  else `<data folder>/fixtures/route2`). In the cloud, get them from the Drive folder `Robot360_Data/fixtures` first.
  Browser checks (Playwright): `test/viewer-browser.mjs`, `test/site-browser.mjs`, `test/bim-browser.mjs`, `test/measure-check.cjs`
  (how to run each: `Robot360/pipeline/README.txt`).

# Where things live
- Code: this repo only. Data: `ROBOT360_DATA` env var, else the folder set in the wizard on that laptop
  (`Robot360/data_folder.local.json`), else the one `Sync_Workspace/Robot360_Data` found in Google Drive
  (sessions/, sites/, fixtures/, camera_mount.json). Resolved in `Robot360/pipeline/lib/paths.mjs`.
- `sessions/_template/` is copied by new sessions; names starting with `_` aren't sessions.
- Any laptop with Drive, ffmpeg and this code processes; the capture laptop runs the wizard on the robot Wi-Fi.
- Logo (stand-in): `Robot360/brand/`, made by `tools/brand/make_logo.py`. Vendor manuals (markdown + figures): `docs/vendor/`. Reference decks/PDFs: Drive `Sync_Workspace/Reference/`.
- Insta360 SDK (licensed, never commit, never into Robot360_Data): shared Drive `Sync_Workspace/Tools/Insta360_SDK`
  (the full original package is also on the gaming PC at `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\`).

# Rules
- Never change original footage (`.insv`, `.lrv`, exports) or the robot's clock (no NTP/chrony, no 1101/15 or GPS sync).
- Robot motion (nav task 1003/1, velocity topics) only after the user says go in this conversation. Reading pose,
  maps and RTSP streams is always fine.
- Robot SSH/VNC: user `user`, password `'` (vendor default, user-approved) on NOS 10.21.31.106 and GOS 10.21.31.104.
- No git repo inside My Drive. No large media in git (see `.gitignore`).
- Nothing on the robot side may need internet: the laptop is on the robot Wi-Fi during runs.
- Note authors in the viewer are typed by the user, never filled in.

# Done means
- Show evidence: the command you ran and its output (or a screenshot of the viewer).
- After an encode, decode-check the file (`ffprobe` + one frame), since a damaged mp4 once passed silently.
- Commit and push work in progress on long tasks; add a dated line to `HANDOFF.md` when a phase ends.

# Gotchas
- Mapping runs write `.sessions/*/poses.txt`; route runs on an existing map write none, so the wizard records the
  path on the robot (`ros2 bag record` as root on the NOS; `lib/bag.mjs` reads `/ODOM`). Older sessions may hold a
  laptop `pose_log.jsonl` (the laptop pose logger was removed 8 Dec); `lib/poselog.mjs` still reads those.
- The X5 gyro clock runs ahead of the video by a different amount each run; `process` measures it (`gyroLag`).
- Interrupted runs once cached empty outputs: outputs are written to `%TEMP%/robot360_part` and moved into place.
- 8K H.264 hardware encode isn't possible (4096 px cap): use H.265 for 7680x3840.
- `.cmd` files must keep CRLF line endings.
