SITE VIEWER (repeat inspections)
================================

Every run of the same route becomes a dated capture of one site. The site viewer opens the site, not one run:
pick a run by its start time, stand at the same stop, compare, and follow issues until a person closes them.
Plan and reasons: docs/design/INSPECTION_VIEWER_PLAN.md.

1. Say where a run belongs, in its session.json (or when making it: robot360 new "l3 route" --site office --floor L3 --route l3-loop):
     "site": "office", "floor": "L3", "route": "l3-loop"
   Optional: "start": "2026-12-07T10:15:04" if the X5 file name doesn't give the start time; "map": "<map folder name>"
   if session.json inputs.map doesn't name it. One map per floor; runs on another map are left out until aligned.
2. Process the run as usual. "process" rebuilds the site at the end; by hand: robot360 site build office
3. Open it: "Open Site.cmd" (or robot360 view --site office). http://127.0.0.1:8370/
   Phones and tablets on the same Wi-Fi: the printed address or QR code (or "On a phone" at the top of the page).
   --local-only keeps it to this PC.

What you get
  Site page       inspections newest first (runs within 4 hours = one inspection), per run: floor, route, length,
                  stops reached, issues new / open (not checked yet) / closed, and links to the 360 view, Compare
                  and the run report ("Open 360" opens a run in the 360 viewer). Level picker: floor plan with the route's stops and issue pins, a picture of
                  every stop (type a name once: "plant room door"), and the floor's issues with what each run saw.
  The bar        every page has the Robot360 bar top left (viewer-template/nav.js): ‹ Back · Wizard · Site · 360 ·
                  Compare · Report. "Site" in a 360 view opens this page with ‹ Back: it returns to that run at the
                  same moment, looking the same way; the run's card says "you came from this run", and 360 / Compare
                  / Report here open that run (else the newest). Back stays for this browser tab, also after Compare
                  and its own Back. The run report served here has the bar too (not the saved copy). Each stop picture
                  has "Open 360" (the latest run that reached it, at the stop) and Compare.
  360 view        each run opens in the normal viewer (notes, measuring, point cloud) plus a run bar: one button
                  per run on this floor. Choosing one opens that run at the same spot, looking the same way in the
                  building (PageUp / PageDown); the run bar sits under the Robot360 bar, beside the run box. "Inspection" (I): mark each open issue still there / gone / not
                  visible for THIS run, or close / reopen it. Your name is typed, never filled in.
  Compare         two runs side by side (stacked on an upright phone or tablet), or Reveal (one view, drag the white
                  bar to wipe between runs). Each side picks its own date and has its own timeline (the dots are the
                  stops) and play button. Linked (the button in the middle, L): the other side follows to the same
                  place on the floor, so both runs play the route together even when one robot drove slower or
                  waited, and both look the same way in the building, turning with the robot. Unlinked: each side
                  plays and turns on its own. The strip at the bottom shows the chosen stop in every run. Paused at a
                  stop a side shows the full-size export when it is there, else a frame of the 4K playback video;
                  playing, it shows the playback video. Keys: Space play, arrows 2 s, [ ] stop, S / V / L / R.
  Report          one printable page per run (Print / save as PDF): stops reached, new / still open / closed
                  issues with pictures and links, measurements. Also written to sites\<site>\reports\<run>.html
                  (its links work while the site viewer runs on port 8370).

Where things are kept (Robot360_Data\sites\<site>\)
  site.json     floors, routes, stops and their names (derived runs are rebuilt each time)
  issues.json   the site's issues (the previous version is kept as issues.bak.json); a run's notes from before it
                joined the site (viewer\data\annotations.json) are imported once, keeping their numbers and authors
  snapshots\    issue pictures         reports\   static run reports
  Measurements stay with their run (viewer\data\measurements.json).
  Rooms drawn on the plan are kept per floor in site.json, so every run on that floor shows them.

Stops: where the robot held still for 2 s or more. With an older laptop pose log, the task-point numbers it logged (1007/1)
name the stops; otherwise stops are matched across runs by position (within 0.5 m).

BIM compare (design model per floor): robot360 bim import <model.ifc> --site office --floor L3
  writes sites\<site>\bim\<floor>\ (model.json, model.bin). In any run on that floor: BIM (J), then Align... once:
  click 2-3 matching corners on the model and the robot map; align.json and the design measurements are kept there.
  Needs "npm install" once in the Veridian_Robotic folder (web-ifc). Plan and tests: docs/design/BIM_COMPARE_PLAN.md.

Test without new recordings (synthetic runs made from run 003, clearly labelled):
  node test/site-synthetic.mjs <Robot360_Data\fixtures\run003> <scratch folder> --cloud <run003 viewer\data\cloud.bin> --notes <annotations.json>
  set ROBOT360_DATA=<scratch folder>  then  node robot360.mjs view --site hallway-test
  node test/site-browser.mjs --shots <folder>      (25 checks; changes that scratch site's issues)
Compare playback without any fixtures (a rendered room, three SYNTHETIC runs on 1 / 4 / 8 Dec, ~1 min to make):
  node test/compare-synthetic.mjs <scratch folder>     then   set ROBOT360_DATA=<scratch folder>
  node robot360.mjs view --site compare-test           then   node test/compare-browser.mjs --shots <folder>   (26 checks)
