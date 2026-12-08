# BIM compare (design model against the 360 capture)

JKR have BIM models of their sites and want to check as built against design, the way OpenSpace's BIM compare
does it: the 360 photo on one side, the design model on the other, locked to the same spot and view direction,
with measuring in the model and a mini floor plan. Prototype built 2026-12-05 (cloud) on the run 003 fixtures with
a public sample IFC and a stand-in office model. No JKR model yet.

## Decisions (and why)

| Question | Choice | Why |
|---|---|---|
| Read IFC how | **web-ifc** (That Open Company, MPL-2.0, npm), in the **pipeline** (`robot360 bim import`), not in the browser | Reads IFC2x3, IFC4, IFC4x3 (what Revit, ArchiCAD, Tekla export). Converting once keeps the viewer dependency free, offline (no CDN, the laptop is on the robot Wi-Fi) and fast to open for JKR: no 1-4 MB WASM, no IFC parse in every browser. Big models load as one binary like `cloud.bin`. |
| Viewer renderer | Our own WebGL2 (same maths as notes.js / cloudview.js), no three.js | Both panes then use exactly the same camera (test: 0.000 px between them), and the viewer stays one folder of plain files. |
| What the web model keeps | Per element: triangles, colour, feature edges, IFC type, name, GlobalId, tag, storey | Enough to see, click, measure and name things. Property sets can be added later (from the same import). |
| Coordinates | Metres, z up, IFC frame minus a whole-metre origin | Georeferenced models (eastings of 400 km) keep millimetres in float32. |
| Placing it on the robot map | **Manual 2-3 point alignment** per floor: click a corner on the model's plan, then the same corner on the robot map; rotation about z + shift (least squares), floor height from the storey | The robot map has no relation to the building's grid; corners (wall ends, columns) are easy to find in both. 3 points give a check: the fit (±cm) and a scale check (flags wrong units or the wrong storey). |
| Where it is saved | Next to the model: `sites/<site>/bim/<floor>/` (model.json, model.bin, align.json, measurements.json) | One model and one placement per floor, shared by every run on it, like the named rooms. A session can have its own (`--session`). |

## How it works now

1. `robot360 bim import <model.ifc> --site office --floor L3` (or `--session <name>`). Needs `npm install` once.
2. Open the run (site viewer or session viewer). **BIM** in the left rail (or **J**): 360 photo left, model right.
   The lock in the middle unlocks them. **Overlay** (or **O**) draws the model over the photo with an opacity slider.
3. **Align…** places the model: 2-3 corner pairs, fine-tune arrows (5 cm / 0.25°, Shift finer), floor height ±1 cm,
   storey picker. Saved for the floor.
4. Click an element: type, name, storey, GlobalId. **Measure** (in the BIM bar): two clicks on the model, snapping to
   corners and edges; the design dimension is drawn on the photo too, so the as-built measurement (D) sits beside it.
5. The model's walls (a section 1.2 m above the storey floor) are drawn on the floor plan; in the point cloud view the
   model is drawn over the cloud.

## Tests (run 003 fixtures, no recordings)

- `node Robot360/pipeline/test/bim-run003.mjs <fixtures/run003> <scratch> [--sample example.ifc]` (9 checks):
  imports a stand-in office model (the lidar's own walls written as IFC4, mm, turned 23.5°, georeferenced) and checks
  the walls land on the lidar walls with the true placement (median 3 cm), that 20 cm off is clearly worse, that the
  3-point fit finds the placement (0.01° / 1.6 cm), the unit check, and the public sample (web-ifc's `example.ifc`,
  Revit IFC2x3 in mm, two storeys).
- `node Robot360/pipeline/test/bim-browser.mjs <url> --truth <scratch>/bim_truth_align.json [--shots dir]` (14 checks):
  aligns by clicking 3 corner pairs in the Align panel and checks the saved placement against the truth (0.07°,
  0.7 cm), same view in both panes, lock, element info, design measuring, overlay, plan, point cloud, no page errors.
- In the cloud without the 360 video: `test/pano-standin.mjs` renders the lidar as an equirect video in the run's frame
  numbering, labelled STAND-IN on every frame. Only for checking geometry.

## Not done yet / next

1. **A real JKR model.** Working assumptions (Hafiz, 8 Dec), to revisit when JKR answer:
   - Format: the most common one, IFC2x3 as Revit exports it; IFC4 (and IFC4x3) also read. The importer already
     handles both: the public sample is IFC2x3 (Revit, mm), the office stand-in IFC4 (mm, georeferenced). Native
     Revit (.rvt) or Navisworks (.nwd) files can't be read: JKR would export IFC from Revit (File > Export > IFC).
   - One model per floor: `robot360 bim import <ifc> --site <site> --floor <floor>`, placed once per floor with
     Align. If JKR send one model for the whole building, the same file can be imported per floor and the storey
     picked in Align; at that size splitting per storey at import (item 3) becomes worth doing.
   - Size not known yet.
2. Try it on the real 360 video of an aligned floor (a processed office route run, e.g. 7 or 8 Dec, plus an office model).
3. Big models: split per storey at import (`--storey`), drop small furniture, maybe a BVH for faster picking.
4. Deviation check: colour model walls by their distance to the lidar cloud (as built vs design, automatically).
5. Property sets (fire rating, material) in the element card; IFC links in notes/issues (GlobalId).
6. Alignment from the survey: if JKR's model and our map share control points, read them instead of clicking.
