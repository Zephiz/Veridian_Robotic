# Veridian_Robotic

Workspace for Veridian Robotics work.

## Projects

- **[Robot360](Robot360/README.txt)**: turns a robot mapping run (robot map + Insta360 X5 video + front camera) into a 360 viewer with a floor plan, notes and a QA report.

## Where things are

| What | Where |
|---|---|
| Code, launchers, notes | This repo, cloned to `Desktop\Veridian_Robotic` on each PC |
| Recordings, sessions, viewers | Google Drive: `My Drive\Sync_Workspace\Robot360_Data` |
| Handoff between machines | [HANDOFF.md](HANDOFF.md) |
| What changed on 5 Dec 2026 | [docs/2026-12-05_reorganisation.md](docs/2026-12-05_reorganisation.md) |

## New PC

1. Install Google Drive for desktop (Mirror files, same account), Node.js and ffmpeg:
   `winget install OpenJS.NodeJS.LTS` and `winget install Gyan.FFmpeg`
2. `git clone https://github.com/Zephiz/Veridian_Robotic` into `Desktop` (not inside My Drive).
3. Run `Robot360\New Session.cmd` / `Process Session.cmd` from the clone.
