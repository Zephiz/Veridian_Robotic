# Cleanup plan (8 Dec 2026, for Hafiz's go-ahead)

Hafiz's ask (7 Dec): once the office run works cleanly, clean up the project, keeping what's needed and removing or
updating what isn't. The run now works end to end: Capture Wizard, X5 over Bluetooth, the SDK stitching at 4K by
itself from the shared Drive copy, the gyro offset measured per run, Process and the viewer.

**Status (8 Dec, later):** Hafiz answered Q1-Q5 (archive; launchers and the laptop pose logger can go; any laptop
processes; tidy the project files and the Drive template; add a route-run fixture). Sections 2-3 are done in the repo
(see HANDOFF.md, 8 Dec cleanup), except the shared code helpers and the `robotcams.mjs` rename (after the demo).
Q6-Q8 are still open. The original plan follows, unchanged.

Never touched by this cleanup: original footage and recordings, anything in Drive (`Robot360_Data`, `Tools`,
`Reference`), the licensed SDK, the robot and its maps. The robot password stays where it is. "Remove" below means
taking it off `main`. Git history keeps every removed file.

---

## 1. What's out of date (the main findings)

The docs describe the 5 Dec workflow. The code has moved on since 7 Dec. These are the gaps that mislead someone today:

| Then (docs say) | Now (code does) | Where the old version still is |
| :- | :- | :- |
| The **gaming PC** stitches and processes; the laptop only captures | Any laptop with Drive processes: the wizard checks the laptop, the SDK comes from Drive `Sync_Workspace\Tools\Insta360_SDK` | CLAUDE.md, NEXT_SESSION_BRIEF, ROBOT360_CONTEXT §2, reorganisation, MONDAY_RUNBOOK §8, PROJECT_SETUP, INSPECTION plan §5, BIM plan |
| **Insta360 Studio** export is the main path (8K, H.265, don't trim the start) | `process` stitches with the MediaSDK when `export\` is empty, **4K at 30 Mbps** by default; Studio is a fallback (`--stitch studio`) | CHECKLIST.txt, Robot360/README.txt, ROBOT360_CONTEXT §11, new-session.mjs fallback text, MONDAY_RUNBOOK |
| **Laptop pose logger** (`Pose Logger.cmd`, 1007/2 at 10 Hz) is the critical path for route runs | The wizard records the path **on the robot** (`ros2 bag record` on the NOS, `lib/bag.mjs`); the logger was dropped on 7 Dec. Only `log --check` (the robot check) is still used, by the wizard | CLAUDE.md Commands and Gotchas, POSE_LOGGER.md, CHECKLIST.txt, README.md, Robot360/README.txt, PROGRESS.txt, pipeline/README.txt, site-viewer README, MONDAY_RUNBOOK |
| **Front camera = the controller's screen recording** (ShareMe .mp4) | Front and rear cameras recorded on the robot (`lib/frontcam.mjs`, .mkv with robot-clock times) | CHECKLIST.txt, new-session.mjs fallback text, NEXT_SESSION_BRIEF |
| **Sync turns** at start and end; stand still 10 s / 5 s | Route runs have no sync turns (the X5 is timed on the route's own turns); stand-stills dropped | CHECKLIST.txt, Robot360/README.txt, POSE_LOGGER.md, MONDAY_RUNBOOK |
| **MobaXterm**, manual `scp` of the map, files dropped by hand into folders | The wizard's Collect step finds and copies everything (map, bag, cameras, X5, export) | CHECKLIST.txt, MONDAY_RUNBOOK, new-session.mjs fallback text |
| **Tape measurements** on Monday | Dropped from the run (8 Dec) | MONDAY_RUNBOOK §5, INSPECTION plan §5, HANDOFF "Current state" |
| **8K** export and "the 8K frame when paused" | 4K default; 8K only with `--stitch 8k` | viewer-template and site-viewer READMEs, CHECKLIST.txt, ROBOT360_CONTEXT, reorganisation |
| SDK "never in git **or Drive**", SDK on the gaming PC desktop | The SDK is in the shared Drive `Tools` folder on purpose (never in git) | MONDAY_RUNBOOK header, CLAUDE.md "Where things live", NEXT_SESSION_BRIEF §1 |
| "Never type or handle passwords" | Hafiz approved the robot password for scripts | ROBOT360_CONTEXT §11 |
| Old paths: `Desktop\Robot360\`, `Robot360/sessions/`, `Hallway_Video` | Code in the clone, data in `Robot360_Data` found per laptop (`data_folder.local.json`) | reorganisation doc, `.gitignore` line `Robot360/sessions/` |
| Status tables say "5 Dec evening", phase C "not wired in" | Phase C done and wired in; wizard built; route runs recorded 7 and 8 Dec | NEXT_SESSION_BRIEF §0, PROGRESS.txt, HANDOFF "Current state", INSPECTION plan header |

---

## 2. Item by item

### Docs at the repo root and in `Robot360/`

| Item | Action | Reason |
| :- | :- | :- |
| `README.md` | **Update** | Becomes the short "how it works now" front page (section 3). Its "New PC" steps repeat Robot360/README.txt and miss Python, bleak and the wizard. |
| `CLAUDE.md` | **Update** | Commands list the pose logger first and miss the wizard; the Gotchas call the pose logger the demo's critical path; SDK location is the gaming PC; fixtures note says "gaming PC". Keep it short and point at the new docs. |
| `HANDOFF.md` | **Update** | Keep as the dated log only. The "Where things are", "Switching machines" and "Current state" blocks move to README / STATUS. Sort the log newest first (7 Dec entries currently sit below 5 Dec ones). Move entries before 7 Dec to `docs/archive/HANDOFF_2-6_Dec.md`. |
| `Robot360/README.txt` | **Update** | Becomes the operator guide next to the launchers (wizard first, then what Process does). Drop Studio as the main path, sync turns, the pose logger, the run 003 / `extras\360_viewer` paragraph. |
| `Robot360/CHECKLIST.txt` | **Merge** into `Robot360/README.txt`, then remove | Describes the manual 5 Dec flow (MobaXterm, `drmap` by hand, controller screen recording, sync turns, `scp`, Studio). The wizard now carries the steps; only "If the QA report shows red or yellow" is still useful. |
| `Robot360/PROGRESS.txt` | **Remove** | A third copy of the status, frozen at 5 Dec. STATUS.md replaces it. |

### `docs/`

| Item | Action | Reason |
| :- | :- | :- |
| `NEXT_SESSION_BRIEF.md` | **Merge** into a new `docs/STATUS.md`, then archive | Its goal, rules, demo script and robot facts are still needed, but its status (5 Dec), phase plan (A-D, most done), "gaming PC" read-first list and pose-logger "critical gap" are history. STATUS.md keeps: goal, demo script (the missing `WORKFLOW.md`), what's done, what's next to 17 Dec. Robot facts go to HARDWARE.md. |
| `ROBOT360_CONTEXT.md` | **Archive** (`docs/archive/`) | History of 2-5 Dec. Sections 5-6 (how recordings line up, camera model) are still the best explanation: copy them into HOW_IT_WORKS.md first. §11 has rules that are now wrong (passwords, Studio on the gaming PC). |
| `2026-12-05_reorganisation.md` | **Archive** | Only useful to someone who worked before 5 Dec; every path in it is gone. |
| `MONDAY_RUNBOOK.md` | **Archive** | Written for 7-8 Dec; built around the pose logger, tape and the gaming PC. The wizard replaces it. Its robot-side commands (map switch, `readlink active`) go to HARDWARE.md. |
| `POSE_LOGGER.md` | **Archive**; keep a short "Robot check" section in OPERATOR guide | The logger is not used in runs any more; the 2-minute check still is (wizard step 1). |
| `SDK_STITCHING.md` | **Merge**: setup and lookup order into HOW_IT_WORKS.md; results tables kept as `docs/design/SDK_STITCHING.md` | The test results are the evidence for 4K at 30 Mbps; the "how it finds the SDK" part is operating knowledge. |
| `ROBOT_CAMS.md` | **Merge** into HARDWARE.md (how) and HOW_IT_WORKS.md (timing) | Current and accurate, but one of four separate capture-hardware docs. |
| `X5_OSC.md` | **Merge** into HARDWARE.md ("X5 control") | Current; belongs with Bluetooth and robot cameras. |
| `X5_WIFI_OPTIONS.md` | **Archive** (research) after its outcome goes into HARDWARE.md | Option 1 (Bluetooth on demand) was chosen and built; the rest is background. |
| `INSPECTION_VIEWER_PLAN.md` | **Move** to `docs/design/`, **update** the header status | Design record for the site viewer. §5 still lists tape, pose logger and gaming PC as next steps; §6 "after the demo" moves to BACKLOG. |
| `BIM_COMPARE_PLAN.md` | **Move** to `docs/design/`, small **update** | Still accurate (waiting on a JKR model); "needs the gaming PC" goes. |
| `BACKLOG.md` | **Keep**, **update** | Items 1-10 are done: fold them into one line. Add "after the demo" items from the brief §4 and the inspection plan §6, so there is one list of what's next. |
| `PROJECT_SETUP.md` | **Archive** | One-time setup of the Claude project (done). Its pasted project instructions are older than the current ones and mention gaming-PC threads. |
| `docs/vendor/` | **Keep** | Vendor manuals and figures, still the reference. |
| Mapping wizard plan (open PR 19, branch `claude/project-thread-1a7atp`) | **Merge** as `docs/design/MAPPING_WIZARD_PLAN.md` with a status line, or close (Q6) | The wizard now has a Map a floor tab using its existing steps; the map library from the plan is not built. |

### Launchers (`.cmd`)

| Item | Action | Reason |
| :- | :- | :- |
| `Capture Wizard.cmd` (repo root) and `Robot360/Capture Wizard.cmd` | **Keep** both | The root one is the easy-to-find shortcut; it calls the real one, which loops on "Update & restart". |
| `Update (git pull).cmd` | **Keep** | Used on colleagues' laptops. |
| `Robot360/Open Site.cmd` | **Keep** | The wizard starts it to open a site. |
| `Robot360/Process Session.cmd` | **Keep** | Reprocessing without the wizard (e.g. `--redo`). |
| `Robot360/robot360.cmd` | **Keep** | The command-line entry point. |
| `viewer-template/Open 360 Viewer.cmd` | **Keep** | Copied into every viewer. |
| `Robot360/Pose Logger.cmd` | **Remove** (Q2) | Route runs record the path on the robot; a laptop log next to it only confuses. |
| `Robot360/Robot Check.cmd` | **Remove** (Q2) | The wizard's step 1 runs the same check with a result on the page. |
| `Robot360/New Session.cmd` | **Remove** (Q2) | The wizard makes sessions with site/floor/route; this one makes them without. |

### Code (`Robot360/pipeline/`)

The code is in good shape: every file is used. These are small tidy-ups, none of them changes what Process outputs.

| Item | Action | Reason |
| :- | :- | :- |
| `pose-logger.mjs` | **Keep** `--check`; keep logging as a fallback (Q2) | `--check` is the wizard's robot check. Logging mode is unused in runs but is a working backup if the on-board bag fails. |
| `lib/poselog.mjs`, `lib/robotproto.mjs`, `test/fake-robot.mjs`, `test/poselog-run003.mjs` | **Keep** | Read older sessions' `pose_log.jsonl`; needed by the robot check and its tests. |
| `lib/x5ble.py`, `x5ble.mjs`, `x5wifi.mjs`, `x5osc.mjs` | **Keep** | Bluetooth first, Wi-Fi hop as fallback, OSC for the calls: all three used by the wizard. |
| `lib/frontcam.mjs` | **Keep**; rename to `lib/robotcams.mjs` (optional) | It records front and rear; the name says front only. |
| Front camera output named `media/controller.mp4` | **Keep for now** | Name left over from the controller recording. Renaming touches the viewer and every processed session; not worth it before the demo. |
| `process-session.mjs` Studio path (`--stitch studio`, wait for export) | **Keep** | The fallback on a laptop without the SDK. Docs should present it as the fallback. |
| `new-session.mjs` inline fallback (`WHERE FILES GO.txt`) | **Update** | Used only when Drive's `_template` is missing; its text says Studio, controller recording and `scp`. Point it at the wizard instead. |
| `run()` helper in `wizard/server.mjs`, `lib/frontcam.mjs`, `lib/x5wifi.mjs` | **Merge** into one in `lib/util.mjs` (after the demo) | Three copies of the same spawn-with-timeout helper. |
| `sendFile`, `readBody`, `prune` in `viewer-template/serve.mjs` and `site-viewer/serve.mjs` | **Merge** into a small shared module (after the demo) | Copied code; a fix in one is easy to miss in the other. |
| `lib/track.mjs` `lonOf` | **Remove** | Defined, never used. |
| `pipeline/README.txt` | **Update** | Code map misses `wizard/`, `lib/stitch.mjs`, `lib/bag.mjs`, `lib/frontcam.mjs`, `lib/x5*`; lists the pose logger first. |
| `viewer-template/README.txt`, `site-viewer/README.txt` | **Update** | "8K" becomes "full-size export"; stops "with the pose logger" becomes "from the robot's recording". |
| `wizard/` | **Keep** | The current front door. |

### Tests and tools

| Item | Action | Reason |
| :- | :- | :- |
| `test/*` | **Keep** | All referenced by `npm test` or the browser checks in pipeline/README.txt. |
| Fixtures (run 003 only, in Drive `fixtures/`) | **Add** a route-run fixture (Q5) | Run 003 is a mapping run with Studio 8K, a controller front camera and sync turns: none of today's path (on-board bag, robot-camera .mkv, SDK 4K, gyro offset) is covered by `npm test`. A small cut of a 7 or 8 Dec route run would be. Drive data, so only with your OK. |
| `tools/track-compare/` | **Remove** | One-off for issue 9d (done 5 Dec); only the archived context doc mentions it. |
| `tools/pcd-check/` | **Keep** | Still planned for the QA report (B4). |
| `tools/public-datasets/` | **Keep** | Internal testing on Holo360D; small. |
| `tools/brand/` | **Keep** | Makes the logo set. |

### Repo hygiene

| Item | Action | Reason |
| :- | :- | :- |
| `.gitignore` `Robot360/sessions/` | **Remove** the line | Sessions have not lived in the repo since 5 Dec. |
| 17 merged branches on GitHub (`claude/project-thread-*`, `claude/floor-path-*`, ...) | **Remove** (Q7) | All their PRs (1-18, 20, 21) are merged; they only clutter the branch list. A deleted branch can be restored from its PR page. |
| `package.json` | **Update** | Add `"wizard": "node Robot360/pipeline/wizard/server.mjs"` next to `new`, `process`, `view`. |
| `wizard/x5.local.json` (X5 hotspot password) and the robot password in the docs | **Keep** as agreed, but see Q8 | The repo is **public** on GitHub. |

### Outside the repo (only with your OK; listed so nothing is missed)

| Item | Action | Reason |
| :- | :- | :- |
| Drive `Robot360_Data\sessions\_template\` READMEs | **Update** (Q4) | Very likely still say Studio export and controller recording, like the code's fallback text. Not checked from here. |
| Project files `Veridian_Robotic/` folder (copy of the repo docs from 5 Dec 13:29) | **Remove** (Q4) | Every file differs from `main` now; a thread reading it gets the old workflow. |
| Project files `X5_OSC.md`, `x5-wifi/X5_WIFI_OPTIONS.md` | **Remove** (Q4) | Older copies of the repo docs. |
| Project files `README.md` | **Rename** to `fixtures/README.md` (Q4) | It is the run 003 fixtures README, sitting at the top level. |
| Project instructions (project settings) | **Update** (Q3) | Say the SDK is only on the gaming PC and "Monday 7 Dec: have the pose logger ready". Only you can edit them. |

---

## 3. The "how it works now" docs (proposed structure)

Eight current docs (today there are about twenty, several saying different things), each with one job. Everything
else is a design record or archive.

```
README.md                  Front page: what Robot360 is, the flow in 6 lines, where code / data / SDK live,
                           new-laptop setup (Node, ffmpeg, Python + bleak, Drive, git clone), links below.
CLAUDE.md                  For Claude threads: rules, commands, gotchas. Short; points to the docs below.
HANDOFF.md                 Dated log only, newest first.
Robot360/README.txt        OPERATOR GUIDE, next to the launchers:
                             1. Capture Wizard: Route capture tab (check robot + X5, Start all, run the route,
                                Stop all, Collect, Stitch, Process, viewer) and Map a floor tab
                             2. What Process does (the 11 stages, as shown in the wizard)
                             3. If the QA report is yellow or red; common "Try this" fixes
                             4. Without the wizard: robot360 commands, --redo, --stitch 8k|studio
docs/STATUS.md             Goal and north star, demo script for 17 Dec (replaces the never-written WORKFLOW.md),
                           what's done, what's left before the demo, decisions made. Replaces NEXT_SESSION_BRIEF
                           section 0, PROGRESS.txt and HANDOFF "Current state".
docs/HOW_IT_WORKS.md       Technical: data folder lookup, session layout (robot\ x5\ frontcam\ rearcam\ export\
                           viewer\ qa\ work\), stitching (SDK lookup order, sizes), timing (X5 gyro vs robot turns,
                           per-run gyro offset, robot-clock cameras), camera fit, viewer and site data files.
docs/HARDWARE.md           Robot (hosts, Wi-Fi, maps, drmap, protocol, ros2 bag topics), X5 control (Bluetooth,
                           Wi-Fi hop, OSC), robot cameras (RTSP, recording on the NOS), what is read-only.
docs/BACKLOG.md            One list of what's next, after the demo.
docs/design/               INSPECTION_VIEWER_PLAN, BIM_COMPARE_PLAN, MAPPING_WIZARD_PLAN, SDK_STITCHING (results)
docs/archive/              ROBOT360_CONTEXT, NEXT_SESSION_BRIEF, MONDAY_RUNBOOK, POSE_LOGGER, reorganisation,
                           X5_WIFI_OPTIONS, PROJECT_SETUP, HANDOFF entries 2-6 Dec. Header on each: "archived
                           8 Dec 2026, describes the workflow before the Capture Wizard".
docs/vendor/               Unchanged.
pipeline/, viewer-template/, site-viewer/ README.txt   Code maps, updated.
```

Code that names doc paths in comments or messages (`frontcam.mjs`, `stitch.mjs`, `x5ble.py`, `x5wifi.mjs`,
`pose-logger.mjs`, `site.mjs`, `site-viewer/serve.mjs`) gets its links changed in the same PR.

## 4. How it would be done

1. **PR 1 (cloud, docs only):** new README, STATUS, HOW_IT_WORKS, HARDWARE, operator guide; move to `design/` and
   `archive/`; CLAUDE.md, HANDOFF, BACKLOG, the three code READMEs; doc links in code comments. Merged by me.
2. **PR 2 (cloud, small code):** remove the three launchers (per Q2), `tools/track-compare/`, `lonOf`, the
   `.gitignore` line; `new-session.mjs` fallback text; `npm run wizard`. Checked with `npm run test:quick` once the
   fixtures are reachable, else on the capture laptop after `git pull`.
3. **With your OK only:** delete the merged GitHub branches; tidy the project files; Drive template READMEs and a
   route-run fixture (a laptop thread, since it's Drive data).
4. After the demo: the shared `run()` and server helpers, `robotcams.mjs` rename.

About half a day of thread time for 1 and 2. Both leave Process and the viewer outputs unchanged.

## 5. Questions for Hafiz

- **Q1.** Archive or delete? I suggest moving old docs to `docs/archive/` (still readable on GitHub, out of the
  way). Deleting them outright is also fine, since git keeps them.
- **Q2.** Launchers: OK to remove `Pose Logger.cmd`, `Robot Check.cmd` and `New Session.cmd`, since the wizard does
  all three? And keep the laptop pose logger's code as a backup for a failed on-board recording, or remove it too
  (keeping only the robot check)?
- **Q3.** Which PC processes from now on: any laptop with Drive, as the wizard assumes? Then "gaming PC" goes from
  every doc. Your project instructions also still say the SDK is only on the gaming PC and "have the pose logger
  ready for Monday"; you'd need to update those in project settings (I can draft the text).
- **Q4.** May I tidy the project files (remove the 5 Dec repo copy and the two old X5 docs, move the fixtures README
  into a `fixtures/` folder)? And should a laptop thread update the Drive `_template` READMEs?
- **Q5.** Add a route-run fixture (about 20 s cut of a 7 or 8 Dec route run: bag, robot-camera clips, `.insv`
  trailer, map) to Drive `fixtures/`, so `npm test` covers today's path? It needs a laptop thread.
- **Q6.** The mapping wizard plan (open PR 19): merge it as a design doc with a status line, or close it?
- **Q7.** OK to delete the 17 merged branches on GitHub?
- **Q8.** The repo is public, and it holds the robot password (vendor default) and the X5 hotspot password. You
  approved both. Do you want the repo made private (Settings > General > Danger Zone on GitHub), or leave it as is?
