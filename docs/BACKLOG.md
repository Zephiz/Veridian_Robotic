# Robot360 viewer backlog

Written 5 Dec 2026 from a feature comparison with OpenSpace and DroneDeploy Ground Robotics (Boston Dynamics
Spot), using the OpenSpace PDFs, the DroneDeploy video in Drive `Reference\` and both vendors' help centres.
Full analysis with the feature matrix: <https://claude.ai/artifact/Yar8ewuKFEnbmEYnXmZHj9> (private to the owner).

Items already in [INSPECTION_VIEWER_PLAN.md](INSPECTION_VIEWER_PLAN.md) (site model, floors, split view, reveal,
issues across runs, run report, measuring) are not repeated here.

## Quality-of-life shortlist (no new recordings needed)

Status 5 Dec 2026: items 1 to 10 are built (viewer-template tools.js, rooms.js, notes.js; browser check
`test/viewer-browser.mjs`), plus a two-row control bar that folds to the timeline and a seek preview on timeline
hover. Left for later: floor chevrons (item 5), drawing an existing room's corners again (delete and redraw for now).

Ranked; effort in the inspection plan's units. Monday set if time is short: 1 to 5 plus 9 (JKR will use tablets on site,
the user confirmed 5 Dec).

| # | Item | Seen in | Effort | Notes |
|---|---|---|---|---|
| 1 | Copy link to the exact view (time, look direction, zoom; later run and floor) | OpenSpace share link, DroneDeploy URL per frame | 0.25 d | Extends `#note=N` |
| 2 | Floor plan: zoom and pan, enlarge, picture preview on path hover, snapshot preview on note-pin hover | DroneDeploy, OpenSpace (Aug 2026) | 1 d | Pipeline writes a 1 fps thumbnail strip from the 4K copy |
| 3 | Snapshot: JPG of the current view stamped with run, time, position, heading; full 8K 360 frame | OpenSpace "Download 360° image" | 0.5 d | |
| 4 | Brightness slider and auto setting for dark sites | neither | 0.25 d | Shader uniform |
| 5 | Double-click the floor to jump to the nearest frame; optional floor chevrons | DroneDeploy | 0.5 d | Uses the notes ray-cast |
| 6 | One-page PDF of a view: picture, plan crop with cone, date, notes and measurements in view | DroneDeploy single media PDF, OpenSpace PDF report | 0.5 d | Share print style with the run report |
| 7 | Notes: filter by category, severity, area, author; sort; printable filtered report; typed "assigned to" and "due date" | OpenSpace field notes | 0.75 d | Build on the site `issues.json`. Assignee and due date go in as they are; adjust after JKR comment (user, 5 Dec) |
| 8 | Rooms (zones) drawn and named on the floor plan; notes get their room; filter by room | OpenSpace Zones | 0.75 d | Stored per floor in `site.json` |
| 9 | Full screen, pinch zoom, tablet layout | both (mobile apps) | 0.5 d | In the Monday set: JKR use tablets on site |
| 10 | Toggle that hides the robot at the bottom of the view under a small Veridian logo cap; robot visible by default | OpenSpace hides the walker | 0.25 d | Agreed as a toggle, off by default (user, 5 Dec) |

## Backlog (after Monday)

Towards the north star
- Scheduled missions on the robot (DroneDeploy runs a daily 06:00 mission from a schedule screen).
- Automatic hand-over and processing after each run.
- Notification with the run report link when processing finishes.
- Live remote view: robot cameras (RTSP, read-only) and live position on the plan, to check an issue remotely.

Review and issues
- Comments and history on each note.
- A note made in split view keeps both pictures (OpenSpace, May 2026).
- Export to JKR's own system (Procore, Autodesk or BCF), once we know which they use.
- Voice dictation into notes, with every field reviewed and names still typed.
- People blur on stills and video.

Measuring and as-built
- Measurements to CSV.
- Area, slope and height profile.
- Drawing or BIM overlay and as-built deviation (plan 4.7).
- Planned vs actual progress by area.

Sharing and access
- Public read-only link and simple roles (plan 4.8).
- Offline package for a client laptop.
- Search across runs and notes.
