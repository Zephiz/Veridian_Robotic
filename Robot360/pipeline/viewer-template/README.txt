VIEWER TEMPLATE
===============

These files become each session's viewer\ when "Process Session" runs (index.html, notes.js, notes.css,
cloudview.js, measure.js, measure.css, serve.mjs, Open 360 Viewer.cmd are copied; data\ and media\ are written
for that run).

  notes.js       notes pinned to the building (data\annotations.json)
  cloudview.js   P: the point cloud in 3D (data\cloud.bin, 3 cm grid), linked to the path and the 360 view;
                 K cycles ceiling hidden / everything / a 1.0-1.5 m slice; "Download LAS" = data\cloud_full.las
  measure.js     D: point-to-point measuring in the 360 view or the cloud, with the precision next to the number
                 (data\measurements.json)

Try changes before processing a run
  Double-click "Open 360 Viewer.cmd" in this folder. It opens the template with the data of the first
  recorded session (sessions\2026-12-03_run003 in the Drive data folder): the page, script and styles come
  from here, the track, floor plan, videos and notes from that session's viewer. Edit, then reload the page.
  Another session:  node serve.mjs --open --session 2026-12-10_hallway_run_004   (or set PREVIEW_SESSION)

Test without recordings (run 003 fixtures):
  node ..\test\viewer-run003.mjs <Robot360_Data\fixtures\run003> <out folder>
  node serve.mjs --session <out folder>
  node ..\test\measure-check.cjs        (browser check: needs Playwright + Chromium)

Notes made in the preview are saved into that session's viewer\data, the same as in its own viewer.
Sessions processed before a template change keep their old copy; run "Process Session" again to update them.

Needs Node.js (winget install OpenJS.NodeJS.LTS). Paused frames in full 8K also need ffmpeg and the session's export.
