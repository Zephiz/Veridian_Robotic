# Robot360 status (8 Dec 2026)

**Client:** JKR. **Live demo: 17 Dec 2026**, rehearsed in Veridian's office first (JKR's venue comes later).
**North star:** the robot runs a scheduled capture by itself and comes back with outputs JKR can open without us.
**For now:** keep the capture-to-viewer workflow simple and reliable for the demo, building in that direction.
Better ideas than this plan are welcome: propose them with reasons.

Update this page when something lands; the dated detail goes in [HANDOFF.md](../HANDOFF.md).

## What works (end to end since 8 Dec)

| Part | State |
| :- | :- |
| Capture Wizard: Route capture tab | Robot check, session with site / floor / route, Start / Stop all recording (on-board path recording, robot front and rear cameras, X5), start over (delete or set aside an attempt), connection watch, Collect, Stitch, Process, viewer. Used on the 7 and 8 Dec office route runs. |
| Capture Wizard: Map a floor tab | Same recording as a route run (cameras + X5, no path recording), copyable `drmap` commands the operator runs, the new map copied and saved in the map library (`Robot360_Data\maps`, dated copies, never written over), "use this map for the floor", and after a re-map a map-to-map alignment with an overlay to accept. Tested on synthetic maps and the page; not yet on the robot (level 2 mapping). |
| X5 control | Bluetooth first (status, start, stop, Wi-Fi on), Wi-Fi hop as fallback and for downloads. |
| Stitching | Insta360 MediaSDK from the shared Drive copy, 4K at 30 Mbps by default, decode-checked. Studio is a fallback only. |
| Processing | Any laptop with Drive, ffmpeg and this code. Per-run gyro offset (8 Dec): the floor path follows turns. |
| 360 viewer | Floor plan, front / rear camera, notes, measuring (360 and point cloud), LAS export, view links, PDF, rooms, tablets, the path on the floor, BIM compare (prototype, waiting on a JKR model). Shared on the Wi-Fi (link + QR), and outside the network through a Cloudflare quick tunnel (view only or with edit + password; served from this PC, demo stopgap). |
| Site viewer | Runs of a route by start time and floor, compare (split or reveal: each side picks a date and plays, Linked keeps both at the same place and direction; contact sheet of a stop), issues across runs, run reports. |
| Tests | `npm test` on the run 003 fixtures (a mapping run) and the route 2 fixtures (8 Dec route run: on-board recording, robot cameras, SDK 4K, gyro offset); browser checks for viewer, site, BIM, measuring. |

## Left before 17 Dec

1. **Demo script** (below) agreed with Hafiz and rehearsed in the office ([#114](https://github.com/Zephiz/Veridian_Robotic/issues/114)).
2. **Stop stills as files** (`stops.json` per session): stops are found when a site is built and shown on the plan and
   in Compare; there is no per-session file yet ([#112](https://github.com/Zephiz/Veridian_Robotic/issues/112)).
3. **PCD check in the QA report** (`tools/pcd-check/pcd_check.py` on the map's `full_cloud.pcd`) ([#113](https://github.com/Zephiz/Veridian_Robotic/issues/113)).
4. **Code freeze on 15 Dec**, then the rehearsal capture the day before the demo, processed ([#114](https://github.com/Zephiz/Veridian_Robotic/issues/114)).
5. **Check the cut to the route** at both the start and the end on the 10 Dec office run
   (`2026-12-10_office_l3_route_2`; `lib/cut.mjs`, navigation log or planner path). Where the work is now ([#111](https://github.com/Zephiz/Veridian_Robotic/issues/111)).

Waiting on others: a JKR BIM model (BIM compare) ([#120](https://github.com/Zephiz/Veridian_Robotic/issues/120)); the level 2 mapping with Hafiz, which answers the open mapping
questions (docs/design/MAPPING_WIZARD_PLAN.md, section 6). Not built yet: the site build using accepted map
alignments (runs on an older map of a floor are still left out of the site) ([#118](https://github.com/Zephiz/Veridian_Robotic/issues/118)). Tape lengths for the
office calibration sheet ([#116](https://github.com/Zephiz/Veridian_Robotic/issues/116)).

## Demo script (draft, to agree with Hafiz)

JKR deck's 30 minutes: robot mobility; an autonomous route with inspection stops; 360 capture and walkthrough;
LiDAR map and data outputs; Q&A.

- **Day before:** map the venue if needed (Map a floor), save the route with its stops on the controller, do a full
  rehearsal run with the Capture Wizard, and process it. That run is what gets played back.
- **On the day:**
  - The robot walks the route live, stopping at each inspection point, while the wizard records.
  - Play back the rehearsal run: 360 view, floor plan, stops, cameras, notes; then the site viewer with an earlier
    run: compare at a stop, then play both runs side by side, an issue across runs, a run report.
  - Point cloud: the cloud view with measuring, and `cloud_full.las` in CloudCompare.
  - Processing takes about 15-25 minutes, so don't process live. Recorded videos are the fallback.

## Decisions made

- Video only; stop stills come from the video.
- LAS for the point-cloud export; the PCD is also shown in the viewer (JKR asked).
- The robot records its own path (`ros2 bag` on the NOS) and its cameras; the laptop pose logger and the controller
  screen recording are gone (7-8 Dec).
- Route runs have no sync turns; start and stop of every recording stay together from the laptop, so they stay in
  sync (a robot-side auto-stop is in the backlog and needs Hafiz's yes).
- The SDK stitches at 4K by default; 8K on request. Studio only as a fallback.
- Tape measurements were dropped from the runs (8 Dec).
- Any laptop with Drive processes; the SDK lives in the shared Drive `Tools` folder (licensed: never in git).
- The X5 is powered by a power bank on the robot.

## After the demo

The list is in [BACKLOG.md](BACKLOG.md): scheduled missions, automatic hand-over and processing, notifications,
change flags from the lidar, JKR-facing outputs without our tools, and more.
