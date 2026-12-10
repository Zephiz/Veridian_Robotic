VIEWER TEMPLATE
===============

These files become each session's viewer\ when "Process Session" runs (index.html, notes.js, notes.css,
cloudview.js, measure.js, measure.css, tapecheck.js, tools.js, tools.css, veridian-logo.js, veridian-mark.svg, rooms.js, bim.js, bim.css, layout.js, layout.css, mobile.js, mobile.css, serve.mjs, lan.mjs, qr.js, outside.mjs, outside-ui.js, feedback.js, feedback.css, feedback-store.mjs, Open 360 Viewer.cmd are copied
(the list: VIEWER_FILES in lib\paths.mjs);
data\ and media\ are written for that run).

  notes.js       notes pinned to the building (data\annotations.json)
  cloudview.js   P: the point cloud in 3D (data\cloud.bin, 3 cm grid), linked to the path and the 360 view;
                 opens in robot view (V): from the 360 camera, looking where the 360 view looks, moving with the
                 robot as the video plays; Top view (T) / Go to robot (G) / right-drag switch to the free view;
                 K cycles ceiling hidden / everything / a 1.0-1.5 m slice; "Download LAS" = data\cloud_full.las
  measure.js     D: the ruler, the same in the 360 view, the cloud and on the floor plan (data\measurements.json). A bar at
                 the top while measuring: live distance, Free / Level / Vertical (Shift: the nearer of the two), Snap
                 to ends, Undo point, Done. Click a measurement anywhere to select it; drag an end onto another
                 surface (360 / cloud) or flat on the plan, the middle up / down (flat on the plan); Delete + Undo,
                 Ctrl+Z; "Reset ends"; a selected measurement stays in view when switching 360 / Cloud
  tapecheck.js   Measurements > Tape check: type the length measured on site with a tape for each measurement (m, cm
                 or mm); each row and the summary say how far off the viewer is. Scale: the best fit, and "Correct
                 every length" (saved as calib in measurements.json). Camera height: casts the 360 clicks again from
                 other heights and offers the one that fits the tape best ("Use" sets it and re-places them). Tape
                 sheet prints each measurement with a picture and a blank for the tape; Report prints the comparison
  notes.js also  assigned to and due date (typed, never filled in), comments (typed name) and change history on
                 each note card (also shown on the site page, run reports, notes list, Print and CSV), filters by
                 category / severity / room, sort, Print = report of the listed notes (browser Print / Save as PDF)
  tools.js       Share menu: link to this exact view (#view=time,direction,pitch,zoom,mode), S = picture of the
                 view stamped with run, time, position, direction; full 360 frame (full size when the export is there);
                 one-page PDF of the view (picture, plan, notes and measurements in view).
                 Display menu (☀): brightness (slider, auto), robot cover (the Veridian logo over the robot, from veridian-logo.js;
                 off by default), plan / front camera / info panel on and off, camera height above the floor (the
                 pipeline's fit by default; set by hand if the X5 mast moved or clicks land high or low: moves the camera
                 for measuring, new notes, pins and the floor path; saved per run in data\camera.json, "Fitted" removes
                 it; saved notes and measurements keep their points). ⛶ full screen.
                 Double-click (double-tap) the floor or a thing: go to the nearest moment there, same direction.
                 W (or the Display menu): the robot's path drawn on the floor of the 360 view, walked part deeper blue,
                 the part ahead light blue, hidden behind walls; on by default.
                 Hover the timeline or the plan's path: a picture of that moment (data\thumbs, 1 per second,
                 written by the pipeline; older sessions get them from the server on demand).
  rooms.js       "Rooms" on the plan: click corners, double-click, type the name (data\rooms.json; in the site
                 viewer per floor in site.json). The info panel says which room; notes get their room.
  bim.js         BIM compare (J, or BIM in the rail): the design model beside the 360 view, same spot and view
                 direction (lock in the middle), or over the photo (O, opacity slider). Click an element for its IFC
                 type, name, GlobalId; Measure = design dimensions (snaps to corners), drawn on the photo too; the
                 model's walls on the plan and over the point cloud. Align... = place the model on the robot map with
                 2-3 matching corners, saved per floor. Model: data\bim (robot360 bim import, see docs/design/BIM_COMPARE_PLAN.md);
                 serve.mjs finds the floor's model in Robot360_Data\sites\<site>\bim\<floor> from session.json.
                 Phone portrait: photo on top, model below. The ruler (D) and the design Measure are never on together.
  index.html     plan zoom (wheel, pinch, ＋ −), pan (drag), ⤢ enlarge; tablets: one finger turns, two fingers zoom.
  layout.js/css  screen layout (docs/design/UI_SYSTEM.md): the Robot360 bar top left, the run box under it (in the
                 site viewer beside the run bar), the icon rail under those (360 | Cloud, follow/ahead or the cloud's
                 View / Show, notes list, share, display), mini plan top-right, Note / Measure / zoom bottom right
                 (the ruler in the same place in 360 and Cloud), one slim player bar (play, time, quality, timeline,
                 speed, mute, full screen, help, ▾); bars that come and go at the top (measuring, a note being drawn,
                 BIM) sit in the free space beside the top-left rows. ▾ or Tab hides everything but the
                 timeline; the bar fades while playing. The info panel is off by default (the Display menu turns it on).
  mobile.js/css  phones (shorter side under 520 px): upright, the icon rail is a row along the bottom with the play
                 bar above it and the run box top left; on its side, a slim rail on the left. Pinch zooms (the
                 zoom buttons go), menus and lists open as sheets, the robot camera starts hidden, notch and home bar
                 kept clear. Turning the phone keeps the zoom. A portrait screen opens with 90 deg up and down.
                 Point cloud on touch: pinch zooms, two fingers move. Desktop and tablet layouts are unchanged.
  nav.js/css     the Robot360 bar, the same on every page (also the site viewer's pages and the wizard): ‹ Back · Wizard ·
                 Site · 360 · Compare · Report top left; Back returns to the page you came from at the same moment and
                 direction (?back=&bk=&bl=, kept per browser tab); Wizard only on this PC; Feedback is its last
                 item; folded into one menu on phones (in the rail) and narrow windows. In a run's own viewer the site's places go through serve.mjs
                 /site (?go=compare|report). Check: test\nav-browser.mjs.
  feedback.js/css  the Feedback button (the last item of the Robot360 bar on every page; phone: an icon beside the page menu): the
                 screen is drawn into a picture at once (WebGL views redrawn in the same frame), the person drags a
                 box, can highlight on it (see-through pen: red, yellow or blue; Undo, Clear), picks problem / idea / question, writes a note (name optional, typed), and it goes to
                 /api/feedback with the run, moment, mode, view, a #view= link back and the device. Saved by
                 feedback-store.mjs into <data folder>\feedback (one <id>.json + <id>.jpg each; answers in
                 <id>.reply.json). "Sent earlier" shows the answers. Read and answer them: robot360 feedback.
  Help (? or H) lists every key; tools.js, bim.js and the site viewer's run-panel.js add their own rows to it.

Phones, tablets and laptops on the same Wi-Fi as the PC running the viewer can open it (by default since 9 Dec):
  serve.mjs prints the address and a QR code; in the viewer Share > Open on a phone or tablet (lan.mjs, qr.js; the
  server's /api/share gives the links and what blocks others, such as Windows Firewall). --local-only (or
  ROBOT360_LOCAL_ONLY=1) keeps it to this PC. --lan, the old switch, is no longer needed. Firewall help:
  Robot360\README.txt, SHARING.
People on other networks (9 Dec): Share > Open on a phone or tablet > Outside this network, on this PC (also in the
  wizard and the site viewer's Share). outside.mjs runs a Cloudflare quick tunnel (cloudflared, downloaded
  once into %LOCALAPPDATA%\Robot360) to a small gate in this server: view only, or can edit with a password; it ends
  with Stop or when this window closes. outside-ui.js draws the box. Robot360\README.txt, SHARING.

Try changes before processing a run
  Double-click "Open 360 Viewer.cmd" in this folder. It opens the template with the data of the first
  recorded session (sessions\2026-12-03_run003 in the Drive data folder): the page, script and styles come
  from here, the track, floor plan, videos and notes from that session's viewer. Edit, then reload the page.
  Another session:  node serve.mjs --open --session 2026-12-10_hallway_run_004   (or set PREVIEW_SESSION)

Test without recordings (run 003 fixtures):
  node ..\test\viewer-run003.mjs <Robot360_Data\fixtures\run003> <out folder>
  node serve.mjs --session <out folder>
  node ..\test\measure-check.cjs        (browser check: needs Playwright + Chromium)
  node ..\test\measure-drag-check.mjs  (browser check, any session: dragging a measurement on the floor plan and in the 360 view)
  node ..\test\measure-synthetic.mjs <scratch>, then serve it and node ..\test\measure-browser.mjs  (the ruler against known sizes)
  node ..\test\viewer-browser.mjs --shots <folder>   (35 checks of the tools above, desktop and tablet; adds a test
                                                      note and room to that scratch viewer)
  BIM compare: node ..\test\bim-run003.mjs, then ..\test\bim-browser.mjs (see docs/design/BIM_COMPARE_PLAN.md)
  Any converted session (public dataset): tools/public-datasets/viewer-check.mjs (17 checks)

Notes made in the preview are saved into that session's viewer\data, the same as in its own viewer.
Sessions processed before a template change keep their old copy; run "Process Session" again to update them.

Needs Node.js (winget install OpenJS.NodeJS.LTS). Paused frames at full size also need ffmpeg and the session's export.
