# Robot360 as an inspection tool: design plan

Written 5 Dec 2026, updated the same day for floor levels, the user's capture order (Monday and Tuesday) and
the user's priorities: point-cloud measuring first, then SDK stitching (wanted, to stop depending on Insta360 Studio, but
the first thing to slip). Status: **agreed direction**; I1 (site model with floors), I2 (compare at stops), I3 (issues across runs) and I5 (run
report) built 5 Dec on run 003 plus synthetic runs, waiting for the real level-3 repeat runs (see
`Robot360/pipeline/site-viewer/README.txt`). I4 measuring landed separately (PR 5). Status per item: the table in section 5. Still open before the demo: B3
stop stills as files (`stops.json`), phase C (SDK stitching) and B5 `WORKFLOW.md`. Fits into the phase plan in
[NEXT_SESSION_BRIEF.md](NEXT_SESSION_BRIEF.md) (phases A to D) and the 17 Dec JKR demo.

**The idea in one line:** every scheduled autonomous run of the same route becomes a dated capture of one site, and
the viewer opens the *site*, not a single run: pick a date, stand at the same spot, compare, and follow issues until
they are closed.

---

## 1. What JKR should be able to do (the target)

1. Open a site and see its inspections by date, newest first, each with a one-page report.
2. Stand at any inspection stop and step through the dates, or put two dates side by side, looking the same way.
3. See what changed since the last run, flagged automatically from the lidar, and turn a flag into an issue or
   dismiss it.
4. Pin an issue once. It stays at that spot on every later date until someone closes it, and each run records
   whether it was still there.
5. Measure point to point in the 360 view or the point cloud, with the precision shown next to the number. For
   survey-grade work, open the LAS export (full detail) in CloudCompare.
6. Later: overlay their floor plan or drawing and check the as-built against it.

The DroneDeploy video shows the loop we want (scheduled run, automatic upload and processing, issues, next run).
OpenSpace shows the review side: timeline at the bottom, **Split View** (two dates side by side), **Reveal**
(slider between dates), field notes tracked "raised, assigned, rectified, verified", and a distance tool. Our
advantage over OpenSpace: the robot repeats the route to within centimetres, and we have a lidar cloud for every
spot, so "same spot" and "what changed" can be exact rather than estimated.

---

## 2. Key design decisions (and why)

**2.1 One map per site, so every run shares one coordinate frame.**
Route runs on an existing map report their pose (1007/2) in that map's frame. So all runs on the same map line up
with no extra alignment: a note's world position, a stop's position and a measurement mean the same thing on every
date. This is why the pose logger matters beyond the demo.
- Each run records which map it ran on (the map folder name, e.g. `office-2026...`). The site build refuses to mix
  runs from different maps until they are aligned (section 6, "re-mapping").
- Construction sites change, so the map will go stale and localisation will degrade. Plan for re-mapping, with the
  new map aligned to the old one (ICP), so the site frame never changes. Re-map when the logged localisation
  confidence drops, not on a fixed schedule.

**2.1b A site has floors; each floor has its own map and routes.** The office is on level 3 and a level-2 route
is planned, so a site is a building with floors, not one map.
- Each run belongs to one floor, known from the map it ran on. A floor can have more than one route.
- The robot maps up to about 50 × 50 m per map, and the vendor guide mentions map packages with several grid maps
  (`occ_grid_<n>.pgm`) without saying whether those are floors. **Assume one map per floor** until a real
  multi-floor map package shows otherwise.
- A new floor needs its own mapping run (`drmap mapping`) before its route run, unless it's already mapped.
- Floors are shown one at a time with a level picker; their clouds are not stacked in 3D. Stacking needs the floors
  aligned vertically (for example through a stair run that sees both), which is after the demo.
- Captures are compared **within a floor and route**. An "inspection" on the site page is a group of runs
  recorded close together (one visit), across floors.

**2.1c Runs are told apart by start time, not by date.** Captures may all happen on one day, and scheduled runs may
run twice a day, so every place this plan says "date" means a run, identified by its start time (from the X5
recording and the pose log). Two runs on the same day compare exactly like runs a week apart; the viewer labels
them "7 Dec 10:15" and "7 Dec 14:40".

**2.2 Stops (task points) are the unit of comparison.** *Better idea than comparing arbitrary positions.*
The robot holds still at task points (`PointInfo` 1) "with high precision". The same task point on two dates is the
same spot within a few centimetres, seen from a standing robot, with an 8K still. That gives:
- clean side-by-side and slider comparisons, with almost no parallax
- a natural checklist for the report ("12 of 12 stops reached")
- a place to name things once ("Stop 4: plant room door") that carries over to every run

Stops are matched across runs by task-point number (the pose logger also logs the navigation state, 1007/1, once a
second) and checked by position (within 0.5 m). Comparing anywhere along the path, not only at stops, comes free
once runs share a frame (nearest frame by position), but it is a secondary feature: between stops the robot is
moving and the views differ more.

**2.3 Look the same way across dates.** The camera conventions (context section 6) already give the image
longitude of any world direction: `lon = fwd + (heading - az) + dyaw`. Switching dates keeps the *world* direction
of the view, not the screen direction, so the same wall stays in front of you even if the robot stood at a slightly
different heading.

**2.4 Issues belong to the site, not to one run.** Today notes live in each run's
`viewer/data/annotations.json`. They move to one `issues.json` per site, with a history of what each run saw.
Notes are already pinned in world coordinates (`anchor 'world'`), so on a shared map they appear in the right place
on every date with no new geometry work.

**2.5 Never close or fill anything in automatically.** Change flags can *suggest* "possibly fixed" or "possibly
new", but only a person closes an issue, and every author, observer or closer name is typed each time (the viewer
stopped remembering names on 5 Dec, commit `d386e93`). Lidar change detection will have false positives (people,
doors, chairs); the person decides.

**2.6 Per-run lidar is needed for honest measuring and for change flags.** *This is the main open technical
question.* A route run on an existing map produces no new point cloud: the viewer's cloud is the map's
`full_cloud.pcd` from the mapping day. So, without more capture:
- a measurement in the 360 view of a 10 Dec run is taken against the cloud of the mapping day; if a partition was
  built since, the number is wrong
- there is nothing to compare between dates

Until per-run capture exists, the viewer must say so: "Point cloud from the 3 Dec mapping run" next to every
measurement and on the cloud view. Options for per-run capture, in order of preference:
1. **Stop scans.** Record `/LIDAR/POINTS` (PointCloud2, 10 Hz) only while the robot holds at each task point,
   2 to 3 s each. Static, dense, small, and exactly where comparisons happen. Register each scan to the map with
   the logged pose, then refine by ICP against the map cloud.
2. **Whole-run recording** of `/LIDAR/POINTS` with the pose log, accumulated along the path. More coverage, much more
   data (to be measured; possibly several GB per 10-minute run), and motion blur to handle.
3. **A fresh mapping run per inspection** (`drmap mapping -b`, not activated). Best cloud quality, but it probably
   can't run during an autonomous route, so it means a second walk. Useful for periodic as-built captures.

Vendor facts that limit this (development guide, ROS 2 topics): `/LIDAR/POINTS` is only published on the robot's own
hosts (the GOS since V1.1.7), needs root via `su`, and depends on `multicast-relay.service`. So recording runs **on
the robot**, not the laptop. Its frame (sensor or map) is unknown. **Nothing about this is assumed here; it needs a
read-only check on the robot first (section 7).**

---

## 3. Data layout

Sessions stay as they are. A site is a light layer on top, built from them, so nothing in the per-run pipeline has
to change shape.

```
Robot360_Data/
  sessions/
    2026-12-07_office_r01/            one run, as today
      session.json                    + "site": "office", "floor": "L3", "route": "l3-loop", "map": "<map folder name>"
      robot/pose_log.jsonl            from the pose logger
      viewer/data/stops.json          from phase B item 3 (stop stills), + task-point number per stop
      viewer/data/scans/stop_<n>.bin  later: per-stop lidar scan (2.6 option 1)
  sites/
    office/
      site.json                       name; floors [{id "L3", name "Level 3", map id, floor plan, resolution,
                                      origin, routes [{id, stop names}]}]; run list (derived)
      issues.json                     site-wide issues with per-run observations (4.3)
      changes/<run>.json              later: change flags against the previous run (4.4)
      reports/<run>.html              one printable page per run (4.5)
      index.html ...                  the site viewer (same template, "site mode")
```

- `robot360 site build office` (re-)builds `sites/office/` from every session whose `session.json` says
  `"site": "office"`. It is idempotent, so a scheduled run can call it after processing.
- `robot360 view --site office` serves the site; each run's video and stills are served from its own session
  folder, so nothing large is copied. A single-run viewer keeps working as now.
- Run names: `YYYY-MM-DD_HHMM_<site>_<floor>` (e.g. `2026-12-07_1015_office_L3`), with the exact start time in
  `session.json`. Runs sort by start time; nothing assumes one run per day.
- Issues, stops and changes carry their floor; a run on one floor never shows another floor's issues.
- Existing notes: the first site build imports each run's `annotations.json` into `issues.json` (keeping `id`,
  `num`, times and authors), and that run's viewer then reads the site file. The `.bak.json` and atomic-write
  behaviour of `serve.mjs` carries over.

**Issue record** (extends today's note schema, context section 7):

```
{ ...existing note fields (id, num, category, status, severity, notes, author, created, world{...}, snapshot),
  site, firstRun,
  observations: [ { run, date, state: "present" | "gone" | "not visible" | "not checked",
                    by (typed), note, frame, snapshot } ],
  history:      [ { at, field, from, to, by (typed) } ],
  closed:       { run, date, by (typed), note } | null }
```

Measurements are notes with `category: "Measurement"` and two world points, so they persist, list and export like
any note. *As built (PR 5): measurements went into their own file per run, `viewer/data/measurements.json`, with a
list, labels and a CSV export, so they stay with their run and clear of `issues.json`.*

---

## 4. Features

### 4.1 Site page and timeline

- Site page: inspections by date, each split by floor (e.g. "8 Dec: Level 3, Level 2"), with duration, stops
  reached, open issues, changes found, and a link to the report. Open issues are also counted per floor.
- In the viewer, a level picker next to the floor plan switches floor: plan, path, cloud, issues and dates all
  follow. On a floor with one run so far, the date bar says so instead of offering a comparison.
- In the viewer, a date bar along the bottom (one chip per run, labelled with date and time). Choosing a date jumps to the same spot (same stop,
  or the nearest frame within 0.5 m) and keeps the world view direction. If that date never passed within 0.5 m,
  say so instead of jumping somewhere else.
- Keyboard: `,`/`.` already step frames, so dates get `PageUp`/`PageDown`.

### 4.2 Compare two dates at a stop

- **Split view:** two panes, each with its own date; dragging one turns both (world-locked); zoom is shared.
- **Reveal:** one pane with a vertical slider wiping between two dates.
- Both use the 8K stop stills, so they work paused and need no video seeking.
- Stops panel: a strip of thumbnails of one stop across all dates, like a contact sheet.

### 4.3 Issues across dates

- An issue shows on every date after the one it was raised on, at the same world position. On dates before it was
  raised, it is hidden (or greyed, toggle).
- On each new run, open issues show as "not checked yet" for that run. The reviewer, looking at that run, marks
  each one *still there* / *gone* / *not visible*, typing their name. "Gone" does not close it.
- Closing is separate: status Closed, a typed name and an optional note. Re-opening keeps the history.
- Filters: open only, by category, severity, stop, "new this run", "closed this run".
- Export: the existing CSV gains first seen, last seen, state per run and closed by; the run report (4.5) is the
  printable version.

### 4.4 Change flags (needs per-run lidar, 2.6)

Per stop, compare this run's scan with the previous run's, and with the baseline map:
1. Voxelise both at 5 cm, in the shared map frame, after ICP refinement against the map cloud.
2. Only compare space that **both** scans could see (ray-cast free space), so "not visible" is never reported as
   "removed".
3. Occupied now and empty before = **added**; the opposite = **removed**. Group neighbouring voxels into clusters.
4. Drop clusters under about 10 cm or a few hundred points, and anything that moves during the 2 to 3 s hold
   (people).
5. Write `changes/<run>.json`: cluster centre, box, added/removed, size, stop, and the best frame on each date.

The viewer shows flags as coloured boxes in the 360 view and dots on the floor plan; each can be turned into an
issue (pre-placed at the cluster, but category, text and name are typed) or dismissed with a typed reason.
Dismissals are remembered so the same chair isn't flagged every week.

Image-based change detection (comparing stills pixel by pixel) is deliberately **not** proposed: lighting changes
between runs make it noisy. Split view and Reveal let a person do that job well. Constant robot lights (1101/2,
with the user's OK) would help both.

### 4.5 Run report

One printable HTML page per run (print to PDF from the browser), written by the pipeline:
- date, start and end time, duration, route, map, robot localisation confidence (lowest value and where)
- stops reached against the route (missed stops are listed with the reason from the navigation state, if any)
- new issues, issues still open (with days open), issues closed this run, each with its thumbnail and a link that
  opens the viewer at that issue (`#note=N` already works)
- changes found (when 4.4 exists), and measurements taken
- the processing QA verdict (link to `qa/report.html`)

This is also the natural "notification" for scheduled runs later: the gaming PC processes the run and sends the
report link.

### 4.6 Measuring

**In the 360 view:** press `D`, click two points. Each click is ray-cast into the lidar cloud with the code that
already pins notes (`raycast`, `anchor` in `notes.js`), giving two 3D points. Show the distance, plus horizontal and
vertical parts (useful for ceiling heights and door widths). If a click hits no surface, say so rather than guess.

**In the point-cloud view** (phase B item 4): click two points, snapping to the nearest cloud point under the cursor.

**Precision, shown next to every number:**
- the web cloud is decimated to a 3 cm grid (run 003: 612,734 points, 3.7 MB), so web measurements are good to
  about ±3 cm plus the map's own error
- the LAS export keeps every point; CloudCompare gives full detail
- the map's real accuracy hasn't been measured yet (the user believes about 1.5 cm; the RoboSense Airy is rated
  ±1 cm per point). **Measure it at the first capture** with a tape or laser meter (section 7) and print the result in the
  report and the viewer's help.

After the demo: load full-detail cloud tiles around the two clicked points, so web measurements snap to real points
instead of the 3 cm grid (an octree format such as Potree's, or our own tiles). This removes the web-vs-LAS gap for
measuring without shipping the whole cloud.

### 4.7 As-built against the plan (after the demo)

- Import the client's floor plan (PDF page, image, or DXF). Align it to the occupancy grid by clicking 2 or 3
  matching points. Show it under the floor plan panel, with an opacity slider.
- Deviation: slice the cloud between 1.0 and 1.5 m, measure each wall point's distance to the nearest plan line, and
  colour by deviation (within 2 cm green, 2 to 5 cm amber, beyond red). This needs a current cloud (2.6), not the
  mapping-day one.
- IFC/BIM comparison is a later, separate step. *Prototype built 5 Dec (PR 15): IFC import, model beside or over the
  360 view, 2-3 point alignment per floor, design measuring; see [BIM_COMPARE_PLAN.md](BIM_COMPARE_PLAN.md). The
  drawing overlay and the deviation colouring are still open.*

### 4.8 Zero-setup package (after the demo)

- Read-only static export of a site (no server needed; issues as a read-only file).
- Hosted option, so JKR open a link; editing issues there needs a small backend. Decide with the user, since JKR
  may have data-hosting rules.

---

## 5. What's realistic before 17 Dec

The demo-critical phase B work comes first; this layer sits on top of it. The order below assumes the pose logger
lands this weekend and the user records the office captures early in the week.

| Item | Needs | Effort | Before 17 Dec? | Status (5 Dec evening) |
|---|---|---|---|---|
| I1 Site model with floors: `site`/`floor`/`map`/`route` in `session.json`, `robot360 site build`, site page, level picker | B1 (pose log) | 0.5 to 1 day | **Yes** | Built (PR 8); tested on synthetic runs |
| I2 Compare at stops: date bar, Split view, Reveal, stops strip | B3 (stop stills), two runs | 1 to 1.5 days | **Yes** | Built (PR 8); stops found at site build, pictures from the 8K export on demand (else the 4K video) |
| I3 Issues across dates: site `issues.json`, observations, close flow, migration | I1 | 1 day | **Yes** | Built (PR 8) |
| I4 Measure in the 360 view, with precision label | nothing new | 0.5 day | **Yes** | Built (PR 5) |
| I4b Measure in the cloud view | B4 (cloud view) | 0.5 day | **Yes** | Built (PR 5) |
| I5 Run report | I1, I3 | 0.5 day | **Yes** | Built (PR 8) |
| Accuracy check against tape (5 distances) | tape measurements at the first capture | 1 hour | **Yes** | Monday 7 Dec ([MONDAY_RUNBOOK.md](MONDAY_RUNBOOK.md) section 5) |
| Lidar topic check (read-only) | first capture, robot on | 15 min | **Yes** | Monday 7 Dec (runbook section 2) |
| I6 Stop scans + change flags | lidar check passes, user OK to record on the robot | 2 to 3 days | Stretch only | Not started |
| Same spot anywhere on the path (not only stops) | I1 | 0.5 day | Stretch | Built (PR 8): switching runs keeps the spot (within 0.5 m) and the world view direction |
| Full-detail tiles for measuring, plan overlay, as-built deviation, static/hosted package, re-mapping alignment | | | After | BIM overlay prototype built (PR 15); the rest not started |

**Order of work** (not tied to days; at most 2 threads at once):

1. **B4 cloud view, I4 and I4b measuring, LAS export.** Needs no new data (run 003 and the fixtures are enough), so
   it starts now. Checked against the tape distances once they exist.
2. **B1 finished** on the first level-3 route run, as soon as it's recorded.
3. **Phase C: SDK stitching viability** on the gaming PC (`MediaSDKTest.exe` on run 003 and the new runs, checked
   against the Studio export), time-boxed to about half a day.
4. **B3 stop stills**, then **I1 site model with floors** and **I2 compare at stops** (testable once the level-3
   route has two runs).
5. **I3 issues across runs**, **I5 run report**, **B5 `WORKFLOW.md`** with the demo script.
6. **Code freeze two days before the demo** (15 Dec), then the rehearsal capture the day before, processed; it becomes
   the demo's "latest inspection".

**Capture order (agreed):**

- **Monday 7 Dec:**
  1. Level 3 route run (X5 + pose logger), plus the read-only lidar check and tape measurements.
  2. Level 2: a mapping run with the X5 recording.
  3. Level 2 route run, if time allows.
  4. Switch the active map back to level 3.
- **Tuesday 8 Dec:** **the same level-3 route again**, with a few real changes staged (move a box, add a tagged
  "defect", open a door). This gives two real dates to compare on level 3.
- **The day before the demo:** the rehearsal run on level 3.

Runs are still identified by start time (2.1c), so extra same-day runs compare too.

**Priorities (the user's, 5 Dec):** point-cloud measuring comes first, in both the 360 view and the cloud view,
since it's why JKR want the PCD. **SDK stitching (phase C) comes next**: it's wanted so we stop depending on Insta360
Studio, so it gets a real viability check right after measuring. If it works, `process` stitches by itself when `export\` is
empty; if it fights back, Studio stays for the demo and C continues after. If the schedule slips, cut in this
order: **SDK stitching first** (Studio still works), then Reveal (keep Split view), then the run report becomes a
printed issue list. Measuring is not cut.

**What the demo shows** (added to the demo's part 3, "360 capture and walkthrough playback"):
1. The site page: the inspections by floor (level 3, and level 2), with reports.
2. On level 3, stand at a stop; step through the runs; Split view and Reveal on the staged change. Switch to level 2
   with the level picker.
3. An issue raised in the first run, seen again in the second, closed in the rehearsal run by a typed name; the run
   report as a PDF.
4. Measure a door width in the 360 view and in the cloud, against the tape-measured value; then the same in the
   LAS export in CloudCompare.
5. Say plainly what's next: automatic change flags from per-stop lidar scans, and scheduled runs. Staged changes
   are presented as staged.

---

## 6. After the demo (order of value)

1. **Change flags from stop scans** (2.6 option 1, 4.4), once the lidar check and a test recording pass.
2. **Scheduled capture end to end** (the brief's "after the demo" list): capture agent on the GOS, automatic
   hand-over, the gaming PC processes, runs `site build`, and sends the run report.
3. **Full-detail tiles for measuring** (4.6), then **plan overlay and as-built deviation** (4.7).
4. **Re-mapping with alignment:** when a site is re-mapped, align the new map to the site's first map (2D grid match
   for a start, 3D ICP to refine), store the transform in `site.json`, and apply it to every run on the new map, so
   issues and stops stay put.
5. **Zero-setup package** (4.8): static export, then hosted.
6. Nice to have: area measurement, a site-wide issue list across sites. (Typed "assigned to" and "due date" on
   notes were built 5 Dec, BACKLOG item 7.)

---

## 7. What's needed from the user

1. **At the first capture, read-only checks on the robot** (reading is always allowed; nothing is changed): on the GOS,
   as root, `ros2 topic list`, `ros2 topic info /LIDAR/POINTS`, `ros2 topic hz /LIDAR/POINTS`, and one message's
   header (frame id, point count), plus free disk space. This decides whether stop scans are feasible.
2. **Permission (later, not yet asked):** recording `/LIDAR/POINTS` on the robot during a run writes files on the
   robot and runs a process as root. That needs the user's OK before anything is tried.
3. **Tape or laser measurements** of about five distances in the office (a door width, corridor width, a room length,
   a ceiling height, one long diagonal), written in the session folder. Used for the accuracy check and the demo.
4. **Captures (agreed):** in the capture order in section 5 (Monday: level 3 route, then level 2; Tuesday: the
   level-3 route again). For level 2:
   - map it with the X5 recording, `sudo drmap mapping -n office-L2` (a mapping run writes its own `poses.txt`
     and cloud, so it's a complete level-2 capture even without a route run, and that's all the level picker needs)
   - if time allows, set a level-2 route on the controller and record one route run with the pose logger
   - switch the active map back to level 3 before the next level-3 run, since mapping activates the new map
5. **Question:** does one map cover one floor (or can a map package hold several)? Until we know, level 2 gets
   its own map.
6. **Question:** is the office map that's active now the same map as run 003's (3 Dec)? If yes, run 003 can join the
   office site as its baseline; if not, it stays a separate site.
7. **Question:** which terms JKR use for issue states. The plan keeps today's Open / In progress / Closed and adds
   per-run "still there / gone / not visible"; OpenSpace uses raised, assigned, rectified, verified.
