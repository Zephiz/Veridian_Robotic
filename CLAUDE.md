# Veridian_Robotic: Robot360

The LYNX M20 Pro robot dog carries an Insta360 X5. Robot360 turns one run (360 video plus the robot's map and path) into a
browser walkthrough: 360 view, floor plan, stop stills and the point cloud. Repeat runs of a route become a site (compare
at stops, issues across runs, run reports). Client: JKR. Live demo: 17 Dec 2026.
Docs: `docs/STATUS.md` (goal, what works, what's left, demo script), `docs/HOW_IT_WORKS.md` (data folder, session
layout, stitching, processing stages, timing), `docs/HARDWARE.md` (robot, X5, robot cameras), `Robot360/README.txt`
(operator guide), `Robot360/pipeline/README.txt` (code map, every test), `docs/BACKLOG.md`, `HANDOFF.md` (log). Design
records in `docs/design/`; `docs/archive/` is history only. Read only the parts your task needs.
Area rules load by themselves from `.claude/rules/` (robot, pipeline, viewer, wizard) when you open that code.
Skills in `.claude/skills/`: /check-viewer (screenshot evidence on the fixtures), /process-session (a real run, on
the PC), /get-fixtures (copy the test fixtures into a cloud thread), /feedback (go through Feedback items).
Start of a session, and again just before and right after every `git push`: check the open Feedback items
(`robot360 feedback`; in the cloud /feedback says how), tell Hafiz how many are waiting, and work from them where they
fit the task (the `push-feedback` hook lists them after a push). Each gets one answer: fixed, improved, explained,
duplicate (feature exists), hard-to-find (exists, not where they looked), minimal (a basic version covers it for now)
or too-big (planned separately). Every new item also gets a line in `docs/BACKLOG.md` "From Feedback": its id, when it
was sent, the page and what it asks (Hafiz 9 Dec); strike it through once answered.

# Commands (Node 22.13+, ffmpeg on PATH; 22.5-22.12 also read the robot's .db3, through --experimental-sqlite)
- One entry point: `node Robot360/pipeline/robot360.mjs <check|new|process|view|las|site|bim|feedback>` (`Robot360\robot360.cmd`)
- Capture Wizard (capture, collect, stitch, process): `npm run wizard` (`Capture Wizard.cmd`)
- Process a session: `node Robot360/pipeline/process-session.mjs [session folder] [--redo all|stitch,transcode,front,body,calib,cloud]`
- View: `node Robot360/pipeline/viewer-template/serve.mjs [--session <name>] [--local-only]`; site: `robot360 view --site <site>`.
  Both are open to the local network by default (`viewer-template/lan.mjs`); `--local-only` keeps them to this PC
- Tests: `npm run test:quick` (~10 s), `npm test` (~3 min, run 003 + route2 fixtures), `npm run test:hooks` (guardrails),
  `npm run test:feedback` (no fixtures).
  Fixtures: `ROBOT360_FIXTURES`, else `<data folder>/fixtures/run003`; in the cloud copy them from the Drive folder
  `Legacy/Robot360_Data/fixtures` first. Exit code 2 = no fixtures or no ffmpeg. Browser checks: `Robot360/pipeline/README.txt`.

# Where things live
- Code: this repo only. Data: `ROBOT360_DATA`, else the wizard's setting (`Robot360/data_folder.local.json`), else
  Google Drive `Sync_Workspace/Legacy/Robot360_Data` (sessions/, sites/, fixtures/; moved there 13 Dec, the new app in
  another repo writes to Sync_Workspace itself). Resolved in `Robot360/pipeline/lib/paths.mjs`.
- Insta360 SDK: licensed, never commit, never into Robot360_Data. Shared Drive `Sync_Workspace/Tools/Insta360_SDK`.

# Rules (the hooks in `.claude/settings.json` ask Hafiz before the risky ones; see `.claude/hooks/guard.mjs`)
- Never change original footage (`.insv`, `.lrv`, exports) or the robot's clock (no NTP/chrony, no 1101/15 or GPS sync).
- Robot motion (nav task 1003/1, velocity topics) only after the user says go in this conversation: say how far and how
  long first. Reading pose, maps and RTSP streams is always fine. Robot config or map changes and deleting recordings or
  Drive data also need a go-ahead.
- Robot SSH/VNC: user `user`, password `'` (vendor default, user-approved) on NOS 10.21.31.106 and GOS 10.21.31.104.
- No git repo inside My Drive. No large media in git: the pre-commit hook (`.githooks/`) refuses SDK files, footage,
  point clouds, bags and anything over 10 MB.
- Note authors in the viewer are typed by the user, never filled in.

# Done means
- Show evidence: the command you ran and its output (or a screenshot of the viewer). The Stop hook runs
  `npm run test:quick` when pipeline code changed and decode-checks new videos; don't finish while it fails.
- After an encode, decode-check the file (`ffprobe` + one frame), since a damaged mp4 once passed silently.
- Commit and push work in progress on long tasks; add a dated line to `HANDOFF.md` when a phase ends.
- A change people will notice gets one plain line in `Robot360/WHATS_NEW.md` (shown in the wizard after Update & restart).
- `.cmd` files must keep CRLF line endings.
