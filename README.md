# Veridian_Robotic: Robot360

The LYNX M20 Pro robot dog walks a saved route with an Insta360 X5 on its mast. **Robot360** turns each run into a
browser walkthrough: 360 view, floor plan, front and rear cameras, notes, measuring, the point cloud with LAS export,
and a QA report. Repeat runs of a route become a **site**: compare at stops, issues across runs, run reports.
Client: JKR. Live demo: 17 Dec 2026.

## How it works now

1. **Capture** (laptop on the robot Wi-Fi): double-click `Capture Wizard.cmd`. It checks the robot and the X5, starts
   and stops every recording together (the robot's path and its front and rear cameras are recorded on the robot, the
   X5 over Bluetooth), and collects all files into a session folder in Google Drive.
2. **Stitch**: the Insta360 MediaSDK (shared Drive copy) stitches the 360 video at 4K. No Insta360 Studio needed.
3. **Process**: on any laptop with this code, ffmpeg and Drive. It lines the 360 video up with the robot's path from
   the robot's turns (clocks don't matter), fits the camera to the lidar map, and writes the viewer and the QA report.
4. **View**: the session's viewer, or the site viewer for every run of a route.

## Where things are

| What | Where |
| --- | --- |
| Code, launchers, docs | This repo, cloned to `Desktop\Veridian_Robotic` on each laptop (never inside Google Drive) |
| Sessions, sites, fixtures, camera fit | Google Drive `Sync_Workspace\Robot360_Data` (found by itself; the wizard asks if not) |
| Insta360 SDK (licensed, never in git) | Google Drive `Sync_Workspace\Tools\Insta360_SDK` |
| Reference decks, robot docs, photos | Google Drive `Sync_Workspace\Reference`; robot manuals as markdown in [docs/vendor/](docs/vendor/README.md) |

## Docs

| Doc | For |
| --- | --- |
| [Robot360/README.txt](Robot360/README.txt) | Operator guide: new laptop setup, a route run and a mapping run in the wizard, the command line, QA colours |
| [docs/STATUS.md](docs/STATUS.md) | Goal, what works, what's left before 17 Dec, the demo script, decisions |
| [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) | Data folder, session layout, stitching, the 11 processing stages, timing, outputs |
| [docs/HARDWARE.md](docs/HARDWARE.md) | Robot (hosts, maps, protocol, on-board recording), X5 control, robot cameras |
| [docs/BACKLOG.md](docs/BACKLOG.md) | What comes after the demo |
| [HANDOFF.md](HANDOFF.md) | Dated log of every change |
| [CLAUDE.md](CLAUDE.md) | Rules and commands for Claude |
| [docs/design/](docs/design/) | Design records: inspection/site viewer, BIM compare, SDK stitching test |
| [docs/archive/](docs/archive/) | The 2-7 Dec docs (gaming PC, Studio, pose logger era), kept for history |

## New laptop

Node.js, ffmpeg, Git (and Python 3.12 with `bleak` on recording laptops), Google Drive for desktop, then
`git clone https://github.com/Zephiz/Veridian_Robotic` to the Desktop. Steps: [Robot360/README.txt](Robot360/README.txt).
