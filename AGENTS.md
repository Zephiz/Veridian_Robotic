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

## T3 Code workflow (Coordinator + visible threads)

- **Coordinator first:** One main thread acts as the coordinator. Hafiz gives initial context, discusses priorities, and
  asks quick questions here (answered inline rather than starting a thread).
- **Visible worker threads (`t3_thread_launch`):** Propose at most 2 threads at once (scope, workspace, and target PC)
  and wait for Hafiz's go-ahead. Launch them as **visible top-level threads** — not hidden subagents — with full
  initial context in the first message so Hafiz can watch progress in the sidebar and message any thread directly
  without going through the coordinator.
- **Workspace per task:**
  - Independent code, viewer, wizard, or fixture-tested tasks: use an isolated git worktree
    (`workspaceStrategy: { type: "worktree", baseRef: "origin/main", startFromOrigin: true }`), open one PR, merge it
    once checks pass, and report evidence.
  - Tasks needing the main folder, real recordings, GPU/ffmpeg, the Insta360 SDK, or the robot: run in the project root
    (`workspaceStrategy: { type: "root" }`) on the connected PC (`git pull` first; commit and push to `main` when
    checks pass).
- **Autonomous thread lifecycle (auto report-back & auto-settle):**
  - Default model: **Gemini 4 Neon (High)** for both the coordinator and worker threads unless Hafiz asks otherwise.
  - Every worker prompt includes the coordinator's `threadId` and tells the worker to call `t3_thread_send` (`mode: "auto"`)
    back to the coordinator with a concise summary as soon as it finishes or hits a blocker/question — so the coordinator
    wakes automatically and briefs Hafiz on results or pending items.
  - Once a worker thread finishes cleanly (merged PR or pushed to `main` with evidence and a `HANDOFF.md` line, nothing
    pending), **auto-settle the worker thread** via `t3_thread_organize` (`action: "settle"`) — either by the worker at
    turn end or by the coordinator on receiving its final report. Leave any thread waiting on Hafiz's numbered questions
    (`Q1`, `Q2`...) active/unsettled until resolved.
  - The coordinator reads status (`t3_thread_read`) when coordinating or asked, without getting in the way when Hafiz
    messages a thread directly.
- **Switching between PCs:** Threads use the files and folders on whichever PC is currently connected. When multiple
  machines (capture laptop, gaming PC) are paired via **Settings → Labs → Linked environments**, the coordinator checks
  `t3_environment_links` and launches or hands off threads (`t3_thread_handoff`) to the connected PC that fits the task.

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
