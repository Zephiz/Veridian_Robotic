# Edge snapping for the ruler (exploration, 9 Dec 2026)

Backlog item (Hafiz 9 Dec): snap ruler clicks to structural edges (corners, wall-floor lines, door and opening sides)
for more accurate measuring, and later BIM comparison. This note records what was tried, the numbers, and the
recommendation. The prototype is in the viewer behind `?edges=1` (off by default; nothing changes without it).

## Two approaches tried

**A. Edges in the 360 picture** (Sobel / Canny on the 4K frame, move the click onto the strongest edge within 12 px,
then ray-cast as today). Tried in Python on run 003 (4K clip 0:25-0:45, frames 749-1349).
- Gains little: median error to the map's own corner 11 cm -> 9 cm, wall-floor lines 9.8 -> 10.5 cm.
- Why: the picture and the lidar map disagree by about 1 deg (corners: 0.8 deg mean, wall ends 1.4, floor lines
  1.2 deg up/down), which is 4-8 cm at 3-5 m. Snapping to the picture's edge puts the click on the picture's corner,
  then the ray-cast lands beside the map's corner. Image edges are also busy (skirting, shadows, glass reflections,
  signage).
- Side finding: the same edge score can measure the video-to-map fit per frame. A free fit on 5 frames gave yaw
  -0.6 to +1.5 deg and camera height -3 to -15 cm, but with pitch / roll free it moved to about 0 cm, so height and
  tilt can't be told apart from a few frames. The pipeline's heading check (`lib/calib.mjs` yawOffsets, 7 Dec) already
  corrects yaw per frame on new runs; the run 003 reference predates it.

**B. Edges from the lidar map** (chosen for the prototype). Walls are found on the floor plan (points between floor
+0.3 m and ceiling -0.3 m counted in 3 cm cells, Hough transform, least-squares refit, merged, cut at gaps), each
wall's height from its own points. From them: **corners** (two walls meeting, floor to top), **wall ends** (a wall
that stops with open floor beyond: door / opening sides), **wall-floor lines**, **wall-ceiling lines**, and **top
edges** of things that stop short of the ceiling (a crate, a counter). Computed in the browser from `data/cloud.bin`
once (40-400 ms), so it works on every processed session without reprocessing.
- Snapping: within 14 px of an edge (26 px for a finger), a corner's foot or top first, else the nearest line. On a
  floor / ceiling / top line the point is where the ray meets that height (the closest point to the ray slides along a
  line seen end-on). An edge behind a nearer surface is not taken. Works the same in the 360 view and the cloud.
- While measuring, the edges near the camera are drawn faintly (dashed: red corners, magenta wall ends, blue lines).

## Numbers

Synthetic ruler room (`test/edges-browser.mjs`, true sizes known, each size measured 12 times with the clicks off by
a hand's wobble, 5 px sd):

| size | plain clicks: median / worst | Snap to edges: median / worst |
|---|---|---|
| pillar side 0.60 m, edge to edge | 2.4 / 64.9 cm | 0.0 / 0.1 cm |
| crate length 1.20 m, top corners | 1.7 / 66.3 cm | 0.0 / 0.0 cm |
| crate height 0.90 m | 0.6 / 4.8 cm | 0.0 / 1.0 cm |
| room height 2.60 m in a corner | 3.3 / 5.9 cm | 0.0 / 0.2 cm |
| pillar height 2.60 m, outside corner | 0.8 / 1.9 cm | 0.0 / 0.1 cm |

Run 003 (real map and video, 5 viewpoints x 6 clicks; reference = the map's own edge; plain clicks aimed exactly at
the map's edge, so they are a best case: a person aims at the video, about 1 deg off):

| size | plain clicks | Snap to edges |
|---|---|---|
| up a wall corner, floor to 1.53 m | median 3.6 cm, worst 7.6 cm | median 0.4 cm, worst 1.9 cm (30/30 snapped) |
| along a wall to the far inner corner, 3.08 m at 3-5 m, seen at a grazing angle | median 40 cm short, worst 64 cm | median 1.8 cm; 28/30 snapped; 2 failed because the first click hit stray map points in mid-air (someone walking past during mapping), as plain clicks do |

Without snapping, a corner seen at a shallow angle lands short (the ray meets the wall's own points first) or up the
wall; that is where snapping helps most.

## Limits seen

- Walls the lidar saw thinly, glass, and walls mapped twice (two passes 5-15 cm apart) give missing or doubled lines.
  Wall ends next to glass are unreliable (run 003: the end of the Kenanga side wall is ~0.4 m past where the glass
  starts in the video). On run 003 about 3/4 of the main walls and corners near the route are found.
- Only straight vertical walls: no door frames inside a wall, window frames, table edges in mid-room, or slopes.
- Snapping gives the map's corner. Where the video and map disagree (camera height, yaw) the snapped point is drawn
  off the corner in the video (run 003 floor lines sit lower than the video's skirting), which can look wrong even
  though the length is right. Camera height from the Tape check (PR 65) fixes the look.
- The ± shown stays the cloud's (3 cm grid); the edge itself is fitted to 1-2 cm.

## Recommendation

1. Keep B as a prototype behind `?edges=1` until after the 17 Dec demo (feature freeze 14 Dec). Try it on the office
   L3 run with the Tape check measurements (Q1).
2. After the demo, if the tape agrees: switch it on by default with a toggle in the measuring bar, about 1-2 days:
   compute the edges in the pipeline (process-session writes `data/edges.json`, checked by a test on run 003 and
   route2), use the full cloud there, drop doubled walls, show the edges on the floor plan, and add the edge kind to
   the measurement list and CSV.
3. Door frames and openings: a better wall-end test (look for the lintel above an opening and the floor continuing
   through it), about 1 day. Door widths are the most asked-for measurement on site walks.
4. Not recommended now: image-edge snapping (A). Its gain is under the video-to-map mismatch. Worth revisiting only
   as an automatic per-run fit of camera height and tilt (feeds the Tape check), about 1 day.
5. BIM comparison: the same wall lines are what an as-built vs design check needs (wall position and length per
   wall, compared with the IFC walls). That is a separate plan.

## Update, 9 Dec evening: on by default, doors, and alignment

Hafiz asked for a toggle button and the go-ahead covered recommendations 2 and 3 now, plus using the wall edges to
line the 360 video up with the map.
- **Toggle.** "Snap to edges" is a button in the ruler bar, on by default, remembered per browser; `?edges=1` is gone.
- **Edges at processing time.** `lib/edges.mjs` runs the viewer's own code (`viewer-template/edges-core.js`) on the
  web cloud and writes `viewer/data/edges.json`; older runs without it work the edges out in the browser as before.
- **Doors and openings.** Collinear wall pieces with a 0.55-2.6 m gap, open floor through it and (for doors) a lintel
  above give an opening with two jambs (feet and tops snap) and a head line. Clicking jamb to jamb shows
  "door / opening: X wide, Y high". Synthetic room: 0.9 / 1.8 / 1.2 m openings found as 0.915 / 1.815 / 1.185 m;
  run 003: 8 doors / openings (the glass office door 0.915 m).
- **Edge alignment** (`lib/edgealign.mjs`, a processing step after the edges). The ~1 deg mismatch found above is
  measured per frame on every run, never fixed: the structural edges are drawn into every 15th frame at 2048 px and
  slid sideways +-4 deg; the shift where the gradient across each line is strongest wins, clear matches (best 15%
  above the curve's mean) are blended over +-2 s and added to the heading, on top of the existing heading check.
  Run 003, real video 25-45 s, judged on frames the fit never saw (`test/edgealign-run003.mjs`):

  | heading error, picture vs map | median | rms | worst |
  |---|---|---|---|
  | 7 Dec track | 1.75 deg | 2.00 | 4.95 |
  | + heading check (1024 px depth edges) | 0.56 deg | 0.95 | 2.48 |
  | + edge alignment | 0.17 deg | 0.71 | 2.65 |

  At 8 m, 0.56 deg is about 8 cm sideways and 0.17 deg about 2 cm. The correction found on this stretch was -0.61 deg
  median on top of the heading check (+1.75 deg in all from the 7 Dec track). The heading check alone overshoots by
  about 0.6-1 deg here (it matches rendered depth edges, which include clutter); the edge step brings it back.
  Latest run (`2026-12-09_office_l3_route`, new mast, whole run, the reference since run 003 is the old mast): held-out
  heading error 1.29 deg median as processed -> 0.58 deg after the edge alignment (215 of 216 frames matched; -0.49 deg
  median correction, up to -5.2 deg at 22.5 s). This run had 4.5 deg rms gyro drift, so some stretches stay noisier.

## Files

- `Robot360/pipeline/viewer-template/edges-core.js`: walls, corners, openings, lines (shared by viewer and pipeline).
- `Robot360/pipeline/viewer-template/edges.js`: loads `data/edges.json` (or builds), snapping, drawing.
- `Robot360/pipeline/viewer-template/measure.js`: the Snap to edges button, the snap in pickPoint, the labels and the
  door size, `edgeA` / `edgeB` on a snapped measurement.
- `Robot360/pipeline/lib/edges.mjs`, `lib/edgealign.mjs`: edges.json and the edge alignment in processing.
- Tests: `test/edges-synthetic.mjs` (15), `test/edgealign-synthetic.mjs` (6), `test/edges-browser.mjs` (9),
  `test/edgealign-run003.mjs` (5, fixtures).
- The Python exploration (approach A, the fit) was scratch work and is not in the repo; the run 003 numbers are above.
