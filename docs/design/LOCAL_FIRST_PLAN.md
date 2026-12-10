# Local-first capture and storage (plan, parked 10 Dec 2026)

Status: **parked** by Hafiz on 10 Dec (in the backlog, not built). Written 10 Dec from the code on main (PR 105). The
same plan as a Claude doc: <https://claude.ai/artifact/UMYF2dx1NPcDTPRVvoJZ9Y> (private to the owner).

Why: Drive is slow for big files and dropped a copy mid-way on 10 Dec (New session, ECONNRESET), and the Drive budget
is about 20 GB for Hafiz and the developer.

## Summary

Every run is collected, stitched and processed on the laptop's own disk, and only about 0.33 GB per run goes to Drive
instead of about 2 GB today: about 60 office-length runs in 20 GB instead of about 10. The .insv is deleted after
Process, not right after the stitch, because Process reads the X5 gyro, sound and start time from it
(`process-session.mjs` stages 3 and 6). A gyro file (`x5\<VID>.insv.trailer`, about 16 MB, the format the tests
already use) is kept so a run can be processed again later without the card.

## The new flow

1. **New session (changed):** made in a local runs folder (default `Robot360_runs` beside the temp folder, e.g.
   `D:\Robot360_runs`), template from the repo, so New session doesn't touch Drive.
2. Start all recording; the robot runs the route and walks back; reconnect and Stop all recording: unchanged.
3. **Collect (changed):** map, on-board recording, robot cameras, X5 .insv and LRV into the local session; the X5
   file's name and size on the card are recorded. Robot copies stay on the robot.
4. **Stitch:** unchanged (4K, 30 Mbps), into the local session.
5. **Decode check (changed):** today's frame-by-frame check, plus the stitched length must match the .insv within 0.5 s.
6. **Process (changed):** same 11 stages, locally; saves and reads back the gyro file; paused stills come from the 4K
   viewer video (same size as the 4K export).
7. **Slim (new):** after a passed Process and every safeguard below, delete the laptop copy of the .insv, LRV, whole
   export, robot camera .mkv files and `work\`.
8. **Sync to Drive (new):** in the background, copy the kept files into `Robot360_Data\sessions\<run>` with retries,
   read each back (size and SHA-256), rebuild the site on Drive, then delete the local folder. Until then the wizard
   shows "Not on Drive yet" and retries at the next start.

Processing again later: a "from kept files" mode reprocesses from what Drive keeps (4K video, gyro file, robot files,
caches). An 8K re-stitch or a longer cut needs the .insv copied back from the X5 card.

## What Drive keeps per run

Measured on the 9 Dec office route (about 2.3 min recorded), sizes as on Drive on 10 Dec.

| File | Today (MB) | Plan (MB) |
| --- | --- | --- |
| X5 original .insv | 907 | deleted |
| X5 preview .lrv | 159 | deleted |
| Stitched export, whole run, 4K | 519 | deleted |
| 360 viewer video cut to the route (`viewer\media\pano_4k.mp4`) | 218 | 218 |
| Front and rear camera .mkv, untrimmed | 61 | deleted |
| Front and rear viewer copies (`controller.mp4`, `rear.mp4`) | 54 | 54 |
| X5 gyro file (`.insv.trailer`) | none | about 16 |
| LAS + map PCD | 23 | 23 |
| Robot log (.db3, navigation log) | 3 | 3 |
| Plan, path, stops, stills, thumbnails, cloud view, QA, notes, Feedback | about 20 | about 20 |
| **Total** | **about 1,960** | **about 334** |

A 10-minute route: about 1.3 GB (estimate, about 125 MB a minute). The robot camera viewer copies stay whole
(trimming saves under 20 MB). 8K runs keep their whole export. The laptop needs about 2.5x the .insv free while
processing, nothing after sync.

## Delete safeguards

All must pass, or nothing is deleted and the wizard says why:

1. The 4K video decodes frame by frame and its length matches the .insv within 0.5 s.
2. Process verdict ok or warn (not fail); viewer video and robot camera copies passed their decode checks.
3. The gyro file reads back with the same number of gyro samples as the .insv.
4. Collect recorded the same file name and size on the X5 card (or the camera's file list for a Wi-Fi download).
5. Deletes only inside the local runs folder: never the X5 card, Downloads or Drive.
6. The local session folder goes only after every kept file is read back from Drive (size and SHA-256).
7. Each delete is listed in `qa\deleted.txt` (name, size, SHA-256), which goes to Drive with the run.
8. Per-run off switch: "Keep the X5 original for this run" (session.json `keepOriginals: true`).

## Robot and X5 card copies (agreed with Hafiz 10 Dec)

- Robot log and robot cameras stay on the robot as the backup (today Collect deletes the robot camera files after a
  checked copy, approved 7 Dec; that changes to keep).
- The robot had 18 GB free on `/userdata` and a run fills about 20 MB a minute: about 15 hours of runs. The wizard
  warns below 3 GB free, lists runs already on Drive with sizes, and clears them only when Hafiz presses Clear and
  confirms. Start already refuses under 1 GB.
- Nothing in this flow deletes from the X5 card (about 400 MB a minute). Clearing it stays the operator's choice in
  "Start today fresh".

## Existing runs on Drive

Nothing is deleted by the change itself. `robot360 slim` lists per run what it would delete and how much it frees,
and deletes only after Hafiz says go for that run: it saves the gyro file first, points paused stills at the viewer
video, checks the viewer and site still open, then removes the same files as the new flow. Estimate: 8 Dec route 2
about 1.3 GB, 9 Dec route about 1.65 GB. `fixtures\`, `tests\`, `maps\`, `sites\` and `Tools\Insta360_SDK` are left
alone.

## Files touched

| File | Change |
| --- | --- |
| `lib/paths.mjs` | Local runs folder setting; find a session locally first, then on Drive |
| `lib/keep.mjs` (new) | Keep list, delete safeguards, `qa\deleted.txt` |
| `lib/drivecopy.mjs` | Sync a session to Drive: retries, size + SHA-256 read back, resumable, state in session.json |
| `new-session.mjs` | Make the session locally from a template in the repo |
| `process-session.mjs` | Gyro file; length check after stitch; stills from the viewer video; "from kept files" mode; slim |
| `wizard/server.mjs`, `wizard/index.html` | Collect locally; keep robot camera copies; Slim and Sync steps; "Not on Drive yet"; robot space warning and Clear |
| `viewer-template/serve.mjs`, `site-viewer/serve.mjs` | Paused stills from the viewer video when the export is gone |
| `robot360.mjs` | `robot360 slim` (lists by default), `robot360 sync` |
| Docs | HOW_IT_WORKS, README.txt, WHATS_NEW, HANDOFF |

Tests: no-fixture tests for the keep list, each safeguard failing alone (must keep all files) and Drive sync with a
flaky copy; route 2 fixtures: Process, slim, then "from kept files" gives the same sync, cut and track; viewer and
site browser checks with the export removed; one real office route on the laptop with sizes before and after.

## Open questions (asked 10 Dec, unanswered when parked)

- Q1. Build before the 15 Dec code freeze or after the 17 Dec demo?
- Q2. Which drive on the capture laptop for the local runs folder?
- Q3. Delete the .insv after Process (keeping the gyro file) instead of right after the stitch?
- Q4. Drop the whole 4K export from Drive (stills from the re-encoded viewer video), or keep it for demo-route runs?
- Q5. Run `robot360 slim` as a list on the 8 and 9 Dec runs first and show the result before any delete?
