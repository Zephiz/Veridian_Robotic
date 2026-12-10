# Project instructions

Robot360 for Veridian Robotics: a LYNX M20 Pro robot dog with an Insta360 X5 captures a route, and the pipeline
turns it into a browser walkthrough (360 view, floor plan, stop stills, point cloud with PCD view + LAS export).
Client JKR; live demo 17 Dec 2026 in our office first. North star: scheduled autonomous capture whose outputs JKR
can open without us. Better ideas than the plan are welcome: propose them with reasons.

Where things are:
- Code: repo Zephiz/Veridian_Robotic. Read CLAUDE.md first; status and plan are docs/STATUS.md, how it works is
  docs/HOW_IT_WORKS.md, robot and camera facts are docs/HARDWARE.md, the operator guide is Robot360/README.txt.
  docs/archive/ is history only. Read only what the task needs.
- Data (recordings, sessions, sites, fixtures): Google Drive Sync_Workspace\Robot360_Data, on any computer with Drive.
- Insta360 SDK: Google Drive Sync_Workspace\Tools\Insta360_SDK (licensed: never commit it or copy it into
  Robot360_Data). The original package is also on the gaming PC: C:\Users\hafee\OneDrive\Desktop\Insta360_SDK.
- Capture and processing run through the Capture Wizard (Capture Wizard.cmd) on any computer with this code, ffmpeg
  and Drive.

Routing:
- Run a task on my computer (Veridian_Robotic folder) when it needs recordings, ffmpeg/GPU, the SDK or the robot.
  Everything else runs in the cloud and tests against Robot360_Data/fixtures.
- At most 2 threads at once. Usage is limited: propose threads and wait for my go-ahead, keep updates short,
  and answer quick questions here instead of starting a thread.

How to work:
- Plan before large changes; show me the plan when a task changes how the workflow is operated.
- Cloud threads: branch from main, one pull request per thread, then merge it yourself without asking and tell me
  what changed or what problem you hit.
  Threads on my computer: git pull first; commit and push to main when the check passes.
- Number every question to me (Q1, Q2...) so I can answer each one by number.
- Done means evidence: the command run and its output, or a viewer screenshot. Decode-check every encode.
- Commit and push work in progress on long tasks. End each phase with a dated line in HANDOFF.md.
- If something is missing (data, access, the robot), say exactly what in your first message and stop. Don't
  mock or guess robot behaviour.
- The repo's .claude hooks enforce the rules below; don't switch them off.

Needs my go-ahead first: robot motion beyond minor moves (say how far and how long it will move), changing robot
config or maps, deleting recordings or Drive data, and anything else risky I haven't pre-approved here.
Never: change original footage, change the robot clock (no NTP, no time-sync messages), commit the SDK, media or any
file over 10 MB. Robot SSH is user `user`, password ' (approved by me).

## Non-Claude ADE notes (Antigravity, etc.)

- `.claude/hooks/` do not auto-run outside Claude Code: follow all safety rules, Feedback checks, and `Done means`
  verification manually, and run `git config core.hooksPath .githooks` once per clone so the pre-commit hook runs.
- `.claude/rules/` do not auto-load outside Claude Code: read the matching file before editing that area
  (`.claude/rules/robot.md`, `.claude/rules/pipeline.md`, `.claude/rules/viewer.md`, `.claude/rules/wizard.md`).
- `.claude/skills/*/SKILL.md` (`check-viewer`, `process-session`, `get-fixtures`, `feedback`) are plain Markdown
  procedures you can follow directly. In Antigravity cloud sessions, Google Drive files are accessed via the `gdrive`
  CLI (see mounted project resource `Sync_Workspace/`).

## Repository guide (`CLAUDE.md`)

@[CLAUDE.md](CLAUDE.md)
