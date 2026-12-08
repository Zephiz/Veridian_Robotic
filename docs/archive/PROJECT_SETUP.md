# Setting up the Claude Code project for Robot360

> **Archived 8 Dec 2026.** This describes the workflow before the Capture Wizard (gaming PC processing, Studio export,
> laptop pose logger, controller screen recording, sync turns). Kept for history; the current docs are
> [README.md](../../README.md), [Robot360/README.txt](../../Robot360/README.txt), [STATUS.md](../STATUS.md),
> [HOW_IT_WORKS.md](../HOW_IT_WORKS.md) and [HARDWARE.md](../HARDWARE.md). Links in this file may point at old places.

Written 5 Dec 2026 from the Claude Code docs (Projects, best practices, memory, context window).

## How the work splits

A project is one coordinator conversation that starts **threads**. A thread runs either:

- **in the cloud**: clones this repo on its own branch, reads the project's uploaded files and Drive folders,
  and has no GPU, no robot Wi-Fi and no 5 GB recordings; or
- **on the gaming PC** ("Work in a local folder"), through Remote Control: it uses the real data, ffmpeg/GPU,
  the Insta360 SDK and the robot. It gets the project instructions, **not** project memory, so standing rules
  live in the instructions below and in `CLAUDE.md`.

| Cloud threads | Gaming-PC threads |
| :- | :- |
| Pose logger code, the `robot360` command, the LAS export, the PCD view in the viewer, stop markers, docs | Processing sessions, Insta360 SDK stitching, anything on the robot, browser checks of real output |

Cloud threads need small test data to check their own work. A gaming-PC thread should first make
`Robot360_Data/fixtures/` from run 003 (a 20 s cut of the 4K pano, the motion file, the map folder with
`poses.txt` and `full_cloud.pcd`, front-camera clip; each file under 480 MB) for upload to the project.

## One-time setup (about 10 minutes)

1. **Gaming PC, Claude desktop app:** Settings > Code (or Claude Code). Turn on *Let your phone and claude.ai
   start sessions here*, and add these folders:
   - `C:\Users\hafee\OneDrive\Desktop\Veridian_Robotic`
   - `C:\Users\hafee\My Drive\Sync_Workspace`
   - `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK`

   Also turn on *Keep this computer awake for Remote Control*.
2. **Create the project:** go to Code tab > Projects > New project.
   - Name: `Robot360 – JKR demo`
   - Goal: `Robot captures a route by itself and returns outputs JKR can open; demo 17 Dec 2026`
   - Context: repo `Zephiz/Veridian_Robotic`, plus the Drive folder `Sync_Workspace/Reference`. **Don't** add
     `Robot360_Data`, because of the 5 GB recordings.
   - Leave *Project coordinator* on.
3. **Project settings > General:** set threads to Opus 5.5 at high effort. A smaller model is fine for the
   coordinator.
4. **Project settings > Memory > Project instructions:** paste the block below.
5. **Project settings > Environment, setup script** (cloud threads):
   `apt-get update && apt-get install -y ffmpeg && pip install laspy numpy`
6. Make sure memory is on at claude.ai Settings > Capabilities.
7. **Phone notifications:** install the Claude app on your phone, sign in to the same account, allow
   notifications (on Android, exempt it from battery optimisation) and open it once. On the gaming PC, add
   these two lines to `%USERPROFILE%\.claude\settings.json` (or turn on *Push when actions required* and
   *Push when Claude decides* in `/config`):
   `"inputNeededNotifEnabled": true, "agentPushNotifEnabled": true`

## Project instructions (paste this)

As set in the project on 5 Dec 2026 (cloud threads now merge their own pull request; questions are numbered).

```
Robot360 for Veridian Robotics: a LYNX M20 Pro robot dog with an Insta360 X5 captures a route, and the pipeline
turns it into a browser walkthrough (360 view, floor plan, stop stills, point cloud with PCD view + LAS export).
Client JKR; live demo 17 Dec 2026 in our office first. North star: scheduled autonomous capture whose outputs JKR
can open without us. Better ideas than the plan are welcome: propose them with reasons.

Where things are:
- Code: repo Zephiz/Veridian_Robotic. Read CLAUDE.md first; the plan is docs/NEXT_SESSION_BRIEF.md
  (phases A-D, robot facts); history is docs/ROBOT360_CONTEXT.md. Read only what the task needs.
- Data (recordings, sessions): only on the gaming PC under My Drive\Sync_Workspace\Robot360_Data.
- Insta360 SDKs: gaming PC, C:\Users\hafee\OneDrive\Desktop\Insta360_SDK (licensed: never commit or upload).

Routing:
- Run a task on my computer (Veridian_Robotic folder) when it needs recordings, ffmpeg/GPU, the SDK or the robot.
  Everything else runs in the cloud and tests against Robot360_Data/fixtures once that exists.
- At most 2 threads at once. Usage is limited: propose threads and wait for my go-ahead, keep updates short,
  and answer quick questions here instead of starting a thread.

How to work:
- Plan before large changes; show me the plan when a task changes how the workflow is operated.
- Cloud threads: branch from main, one pull request per thread, then merge it yourself without asking and tell me
  what changed or what problem you hit.
  Gaming-PC threads: git pull first; commit and push to main when the check passes.
- Number every question to me (Q1, Q2...) so I can answer each one by number.
- Done means evidence: the command run and its output, or a viewer screenshot. Decode-check every encode.
- Commit and push work in progress on long tasks. End each phase with a dated line in HANDOFF.md.
- If something is missing (data, access, the robot), say exactly what in your first message and stop. Don't
  mock or guess robot behaviour.

Needs my go-ahead first: any robot motion (nav tasks, velocity), changing robot config or maps, deleting
recordings or Drive data.
Never: change original footage, change the robot clock (no NTP, no time-sync messages), commit the SDK or large
media. Robot SSH is user `user`, password ' (approved by me).

Monday 7 Dec: I record in the office (already mapped): set the route with the controller, then the robot walks it
by itself. Have the pose logger ready before then.
```

## First message to the project

```
Start with phase A from docs/NEXT_SESSION_BRIEF.md. On my computer: git pull, check run 003 still
processes, and build Robot360_Data/fixtures for cloud threads. Then propose the phase B threads,
pose logger first so it's ready for Monday's office recording.
```

## Habits that keep usage down

- Start a fresh thread for new work rather than waking a thread that's been idle a while: an idle thread re-reads
  its whole history.
- Tell Claude to "remember" any correction you give twice. It goes into project memory, which only cloud threads
  read, so also ask for it in `CLAUDE.md` if it matters on the PC.
- Turn a procedure that recurs into a skill under `.claude/skills/` (for example `/process-session`), rather than
  retyping it.
