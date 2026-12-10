# Porting Robot360 to a new agentic development environment

Written 9 Dec 2026 (phase 1), finished 10 Dec 2026 (phase 2), last brought up to date 10 Dec evening (PRs up to 106).

The goal: a new environment (ADE), with new agents as contributors, picks up this project in about 10 minutes.
Almost everything lives in this repo and on Google Drive already. What the old setup kept outside them is below:
the project instructions, the setup a new environment needs, and the work in flight. Chat history from the old
threads is not carried over; their decisions are in the docs, `HANDOFF.md` and the merged PRs.

## 0. The move, in order (Hafiz)

1. Copy what only lives in the old Claude project's files into Drive (section 3, "Project files").
2. In the new ADE, add the repo `Zephiz/Veridian_Robotic` and give each new agent access to it.
3. Paste section 1 into the new ADE's project rules.
4. Give the agents Google Drive access to `Sync_Workspace/Robot360_Data` (and `Tools/Insta360_SDK` for agents
   that stitch), and a way to run commands on the gaming PC and the capture laptop if they process or capture.
5. Make sure cloud agents have Node 22.13+, ffmpeg and Chromium with Playwright.
6. Have the first agent run the smoke test at the end of section 3 and show you the output.
7. If the new ADE is not Claude Code, follow the list at the end of section 2 so the guardrails still run.

## 1. Project instructions (paste into the new tool's rules)

Copy this block into the new ADE's project rules (its system prompt, rules file or `AGENTS.md`), as written. It is
Hafiz's text as configured on 9 Dec; only the robot SSH password is left out.

```text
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
file over 10 MB. Robot SSH is user `user`, password: ask Hafiz.
```

With more agents: "at most 2 threads" means at most 2 agents working at once, and a new agent still starts only
after Hafiz's go-ahead.

## 2. What is already in the repo (read, don't copy)

| File | What it holds |
| :- | :- |
| `CLAUDE.md` | Entry point: commands, where things live, rules, what "done" means, the Feedback routine |
| `docs/STATUS.md` | Goal, what works, what's left before 17 Dec, demo script, decisions |
| `docs/HOW_IT_WORKS.md` | Data folder, session layout, stitching, processing stages, timing |
| `docs/HARDWARE.md` | Robot, X5, robot cameras, network addresses |
| `HANDOFF.md` | Dated log of every phase; the newest lines are the most recent work |
| `docs/BACKLOG.md` | Everything planned after the demo, and the "From Feedback" list |
| `docs/design/` | Design records: `UI_SYSTEM.md` (the layout every page follows; read it before any UI change), mapping wizard, auto-stop, edge snapping, steady view, BIM, SDK stitching, viewer plan |
| `Robot360/README.txt`, `Robot360/pipeline/README.txt` | Operator guide; code map and every test |
| `.claude/settings.json`, `.claude/hooks/` | Guardrails: `guard.mjs` asks before robot motion, clock, robot config, deletes, footage edits and turning the guardrails off; `stop-check.mjs` runs `npm run test:quick` and decode checks; `push-feedback.mjs` lists open Feedback after a push; `session-start.mjs` switches the git pre-commit check on |
| `.claude/rules/` | Area rules (robot, pipeline, viewer, wizard) for the code they name |
| `.claude/skills/` | `/check-viewer`, `/process-session`, `/get-fixtures`, `/feedback` |
| `.githooks/pre-commit` | Refuses SDK files, footage, point clouds, bags and anything over 10 MB |

If the new ADE is not Claude Code, it will not run `.claude/` by itself:

- Point it at `CLAUDE.md` (many tools read `AGENTS.md`: a one-line `AGENTS.md` that says "Read CLAUDE.md" is enough).
- Wire `guard.mjs` into its "before a tool runs" hook if it has one (input is Claude Code's PreToolUse JSON on stdin;
  output is an "ask" decision). If it has none, the rules in section 1 still apply and agents follow them by hand.
- Run `git config core.hooksPath .githooks` once per clone, so the pre-commit check works whatever the tool.
- The skills are plain Markdown procedures (`.claude/skills/*/SKILL.md`); any agent can follow them.
- Check the guardrails still work: `npm run test:hooks`.

## 3. Setup checklist

- [ ] **Repo access** for each new agent: `Zephiz/Veridian_Robotic` (read, branch, PR, merge for cloud agents).
- [ ] **Google Drive**: `Sync_Workspace/Robot360_Data` (sessions/, sites/, maps/, feedback/, fixtures/). Cloud agents
      need at least read access to `fixtures/` (run003, route2) and read/write to `feedback/`; see `/get-fixtures`.
- [ ] **Insta360 SDK**: Drive `Sync_Workspace/Tools/Insta360_SDK` (original on the gaming PC,
      `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK`). Licensed: never commit it, never copy it into Robot360_Data.
- [ ] **Hafiz's computers**: the gaming PC (`C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic`, Drive at
      `C:\Users\hafee\My Drive\Sync_Workspace`) and the capture laptop. An agent that processes runs, stitches or
      talks to the robot needs a way to run commands on one of them.
- [ ] **Robot**: SSH/VNC user `user` on NOS 10.21.31.106 and GOS 10.21.31.104; password: ask Hafiz. Only from a
      computer on the robot's Wi-Fi. Read-only by default (section 1 and `.claude/rules/robot.md`).
- [ ] **Tools on a computer that processes or captures**: Node 22.13+ (22.5-22.12 work with
      `--experimental-sqlite`), ffmpeg on PATH, Git; recording laptops also Python 3.12 + `bleak`. Full steps:
      `Robot360/README.txt`, "NEW LAPTOP SETUP".
- [ ] **Capture Wizard**: `Capture Wizard.cmd` (or `npm run wizard`); it sets the data folder on first start.
- [ ] **Cloud agents**: Node 22.13+ and ffmpeg in the environment; Chromium + Playwright for the browser checks.
- [ ] **Project files**: the old Claude project's shared folder is not in the repo or on Drive and does not move by
      itself. Download and keep in Drive (for example `Sync_Workspace/Robot360_Project_Files/`): `Reference/` (robot
      manuals, OpenSpace and DroneDeploy references, the JKR proposal deck, SDK approval email), `tape-check/office-l3/`
      (the office tape sheet and its `measurements.json`) and `ceo-showcase/` (the walkthrough video). The other
      folders are screenshot evidence from finished PRs; keep them only if you want the history.
- [ ] **claude.ai links**: two plans also exist as private claude.ai pages (the feature comparison linked from
      `docs/BACKLOG.md`, and `LOCAL_FIRST_PLAN.md`'s doc). They stay on Hafiz's claude.ai account; the repo copy of
      the local-first plan is complete, so nothing is lost if they can't be opened from the new ADE.
- [ ] **Smoke test**: `npm run test:hooks`, `npm run test:feedback` (no fixtures needed), then `npm run test:quick`
      with fixtures (exit code 2 means fixtures or ffmpeg are missing).

## 4. Work in flight (10 Dec 2026, evening)

Done since phase 1 (details in `HANDOFF.md`):

- Feedback tool, finished and frozen on 10 Dec (PRs 70, 78, 81, 85-103): icon bar, + to keep snips across pages,
  pen and shapes, several pictures with captions (Select area, + Add area, attach, paste, drop, ↺ per picture),
  Hide keeps a draft, Feedback on the box, debug details with each snip, Sent earlier with answers, edit and delete.
  No more Feedback feature work unless something breaks or a new Feedback item asks for it.
- 360 view: steady view and the camera direction wobble fix in processing (PRs 72, 74).
- UI overhaul for every page (PRs 73, 75, 80, 82; `docs/design/UI_SYSTEM.md`).
- Processing: cut to the route also from the robot's planner path when a run has no navigation log; the 9 Dec office
  run was reprocessed on the PC with it (route end 142 s -> 101 s, the walk back left out). Drive time shifts no
  longer force a re-stitch.
- Site: a second hold right after one at the same place counts as the same stop; office `l3-loop` stops 3-5 removed
  (backup `site.before-stop-cleanup-2026-12-10.json`).
- Wizard: the data folder seen twice through two Drive accounts counts as one (PR 79); Update & restart only waits
  for risky actions, not checks (PR 91); New session retries Drive copies and finishes a half-made folder (PR 104);
  Check X5 is amber when only Bluetooth answers (PR 105).

Still open:

- **Calibration (tape check)**: waiting on Hafiz's tape lengths for the 9-item office sheet
  (`tape-check/office-l3/`, see "Project files" above). Then enter them in Measurements > Tape check.
- **Robot auto-stop**: phases 0 and 1 are built (navigation state logged during route runs; processing cuts to the
  route). The watcher on the robot waits on the robot (`docs/design/ROBOT_AUTOSTOP_PLAN.md`).
- **ESP32 X5 wake**: waiting on the board.
- **CEO showcase**: deck and walkthrough video, in the project files `ceo-showcase/` (move it with them).
- **Feedback**: `fb-20261209-182354-feb9` (collapse the 360 view's bar into a dropdown) is kept open by Hafiz, who
  plans to edit it; `fb-20261209-102449-fee7` was edited to "test" on 10 Dec and is left until Hafiz says. See
  `docs/BACKLOG.md` "From Feedback".
- **Planned, parked, not built**: local-first capture and storage (collect, stitch and process on the laptop; about
  0.33 GB per run to Drive instead of about 2 GB), `docs/design/LOCAL_FIRST_PLAN.md`.
- **Before the demo**: the "Left before 17 Dec" list in `docs/STATUS.md` (code freeze 15 Dec, rehearsal capture the
  day before).

## 5. Decisions

- Robot SSH password: stays in `CLAUDE.md`, `docs/HARDWARE.md` and `Robot360/README.txt` (Hafiz 9 Dec: "Just keep
  it"), so any agent with repo access can read it. Only this guide's copy of the instructions leaves it out. If the
  repo is shared more widely later, replace it there with "ask Hafiz".
- Feedback tool frozen (Hafiz 10 Dec): fixes only, or a change a new Feedback item asks for.
- Local-first storage parked (Hafiz 10 Dec): keep the Drive data folder as it is until he picks it up again.
