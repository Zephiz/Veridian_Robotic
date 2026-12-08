---
name: process-session
description: Process one recorded Robot360 session into its viewer and QA report, then show the evidence (verdict, decode check, viewer screenshot). Use when asked to process, reprocess or redo a run; needs the computer with the recordings (gaming PC or capture laptop), not the cloud.
argument-hint: "[session name or folder] [--redo steps]"
---
Process the session $ARGUMENTS (if none is given, use the newest session in the data folder) and prove the result.

1. **Right machine.** This needs the recordings, ffmpeg and, to stitch, the Insta360 SDK. Run
   `node -e "import('./Robot360/pipeline/lib/paths.mjs').then(p=>console.log(p.DATA_SOURCE, p.SESSIONS))"`. If it prints
   `none`, there's no data folder (always the case in the cloud), so stop. Say it has to run on the gaming PC, through Remote Control
   in the `Veridian_Robotic` folder, and do nothing else. Run `git pull` first on that machine.
2. **Pick the session.** List `SESSIONS` (names starting with `_` aren't sessions). Read the chosen session's
   `session.json`, and check what's there:
   - `x5/` `.insv`/`.lrv`
   - `export/` (if it's empty, process stitches 4K with the SDK)
   - `robot/` (map, plus a `.db3` bag for route runs)
   - the camera `.mkv` files

   If something is missing, say exactly which file and stop. Don't guess or make up robot data.
3. **Run.** `node Robot360/pipeline/process-session.mjs "<session folder>" --no-wait [--redo ...]`. Run it in the
   background and follow its log, because it can take 10 to 40 minutes. Only use `--redo` for the steps the task
   needs (steps are cached in `work/steps.json`). Use `--redo stitch` or `--stitch 8k` only when asked. Never touch
   `x5/` or `export/` originals.
4. **Result.** `work/last_result.txt` has the verdict, report path and viewer path. Read the verdict and the failing
   or warning rows of `qa/report.html`. The pipeline decode-checks each encode itself. Still show `ffprobe` on
   `viewer/media/*.mp4`, plus one decoded frame:
   `ffmpeg -v error -i <file> -frames:v 1 -f null -`
5. **Viewer evidence.** Serve the session in the background:
   `node Robot360/pipeline/viewer-template/serve.mjs --session "<session folder>"`
   Then take read-only shots with `node Robot360/pipeline/test/viewer-shot.mjs <url> --shots <session>/qa/shots --cloud`.
   Never run `viewer-browser.mjs` or the measure checks on a real session, because they write test notes and
   measurements. Stop the server afterwards.
6. **Report** in a few lines:
   - the command
   - the verdict and the key numbers (`gyroLag`, path source, camera fit)
   - the ffprobe line
   - 2 screenshots
   - anything the report flags

   Add a dated line to `HANDOFF.md` if this closes a phase.
