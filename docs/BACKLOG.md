# Robot360 backlog

Written 5 Dec 2026 from a feature comparison with OpenSpace and DroneDeploy Ground Robotics (Boston Dynamics
Spot), using the OpenSpace PDFs, the DroneDeploy video in Drive `Reference\` and both vendors' help centres.
Full analysis with the feature matrix: <https://claude.ai/artifact/Yar8ewuKFEnbmEYnXmZHj9> (private to the owner).

Items already in [INSPECTION_VIEWER_PLAN.md](design/INSPECTION_VIEWER_PLAN.md) (site model, floors, split view, reveal,
issues across runs, run report, measuring) are not repeated here.

GitHub issues (synced 11 Dec): every open item here has an issue, linked at the end of its line as [#n]. The items
before the demo are in [STATUS.md](STATUS.md) "Left before 17 Dec" ([#111](https://github.com/Zephiz/Veridian_Robotic/issues/111), [#112](https://github.com/Zephiz/Veridian_Robotic/issues/112), [#113](https://github.com/Zephiz/Veridian_Robotic/issues/113), [#114](https://github.com/Zephiz/Veridian_Robotic/issues/114)). A new item
gets its issue link when the issue is made; strike the line through when the issue closes.

## Done (5-7 Dec)

The quality-of-life shortlist (items 1-10: view links, plan zoom and hover pictures, snapshot and full 360 frame,
brightness, double-click to go there, one-page PDF, note filters with assignee and due date, rooms, full screen and
tablets, robot cover toggle) was built 5 Dec (PRs 11-12, `test/viewer-browser.mjs`), plus the path on the floor (PR 13),
the icon-rail layout (PR 14), BIM compare (PR 15), the logo (PR 16) and draggable ruler ends on the plan (PR 20).
Left from it: floor chevrons, and redrawing an existing room's corners (delete and redraw for now) ([#126](https://github.com/Zephiz/Veridian_Robotic/issues/126)). The full table is in
git history (this file before 8 Dec).

## Built 9 Dec (were in progress)

- Unified navigation (Hafiz 9 Dec): one standard bar top left on every page (wizard, site, compare, report, 360 view):
  ‹ Back · Wizard · Site · 360 · Compare · Report, same order, names and place everywhere; Back returns to the page
  you came from at the same moment and direction; on a phone the places fold into one Pages menu.
- What's new (Hafiz 9 Dec): a plain-language changelog kept in the repo (`Robot360/WHATS_NEW.md`), shown in the
  wizard after Update & restart and from a "What's new" link in its bar.

## Parked (Hafiz 9 Dec)

- ~~Explore edge detection (e.g. for measuring: snap the ruler to edges and corners in the 360 view and the cloud).~~
  Explored 9 Dec: prototype behind `?edges=1`, numbers and next steps in `docs/design/EDGE_SNAPPING.md`.
- Measurement calibration: Claude measures chosen lengths with the ruler in the 360 view and the point cloud, the
  team measures the same lengths on site (tape or laser), and the difference calibrates the measuring. The tool is
  built (Tape check, 9 Dec, see Measuring below); still to do: the measuring and taping itself ([#116](https://github.com/Zephiz/Veridian_Robotic/issues/116)).
- ~~Feedback "Sent earlier": click a picture to see it large, open an item to read it in full.~~ Done 9 Dec (PR 65).
- Local-first capture and storage (parked by Hafiz 10 Dec): collect, stitch and process on the laptop's own disk,
  delete the laptop's .insv, LRV, whole export and untrimmed camera files after a passed Process, and sync only the
  cut 4K video, camera viewer copies, robot log, gyro file and viewer outputs to Drive (about 0.33 GB per run instead
  of about 2 GB). Robot and X5 card copies stay as the backup. Plan with safeguards, sizes and open questions:
  [design/LOCAL_FIRST_PLAN.md](design/LOCAL_FIRST_PLAN.md) ([#115](https://github.com/Zephiz/Veridian_Robotic/issues/115)).

## From Feedback

New Feedback items are listed here as they come in (Hafiz 9 Dec), with their id and when they were sent, as well as
being answered (/feedback). Struck through once answered.

- ~~fb-20261209-100243-fd3c (9 Dec 10:02, Capture Wizard step 6): "this is currently looking at my C:/ drive but my D:/
  drive has enough space": the Free space check only looked at C:.~~ Fixed 9 Dec (PR 54): the check names the drive and
  checks each place Process writes to on its own; "Change temp folder" sends the big temp files to D:, and a second row
  warns about Google Drive's own cache on C:.
- ~~fb-20261209-112626-5894 (9 Dec 11:26, 360 viewer): "when u open the info panel, the notes gets pushed down,
  suggestion move the info panel top left, let the navigation bar go down".~~ Fixed 9 Dec (PR 59): the run box sits top
  left and opens downwards, and the rail goes all the way down to the play bar.
- ~~fb-20261209-113046-13fb (9 Dec 11:30, 360 viewer): "ui issue, the 360 is over the menu": the 360 / Cloud buttons
  were a few pixels wider than their frame.~~ Fixed 9 Dec (PR 59): they fit inside the frame.
- ~~fb-20261209-113214-f84a (9 Dec 11:32, 360 viewer, Cloud): "the cone view in cloud mode doesnt update quick enough
  when u pan".~~ Fixed 9 Dec (PR 59): the floor plan's cone turns with the cloud on every move of the drag.
- ~~fb-20261209-113513-1e8a (9 Dec 11:35, 360 viewer, Cloud, idea): "to be able to remove all measurements in one
  button click".~~ Improved 9 Dec (PR 59): a Clear button in the Measurements header, asking once ("Delete 3?"), with
  Undo / Ctrl+Z to bring them back.
- ~~fb-20261209-140641-2182 (9 Dec 14:06, Capture Wizard step 2): "the clear button doesnt reset the ongoing
  process".~~ Fixed 9 Dec (PR 62): Clear stops waiting for a running check, says under Clear what it stopped and drops
  the late answer; Start, Stop and delete keep their answers.
- ~~fb-20261209-142214-9558 (9 Dec 14:22, Capture Wizard step 5): "robot map is already present but error still
  occurs": Node 22.9 could not open the robot's .db3 path recording, and the log held the reason.~~ Fixed 9 Dec (PR 62):
  Process reads the path itself, the row is "Reading the robot map and path", and a step that stops says why on its row.
- ~~fb-20261209-154410-df2a (9 Dec 15:43, 360 viewer, Share menu): "we should not join this after we generate the qr
  code": the options, the phone QR code and the outside QR code stacked into one long menu that had to be scrolled.~~
  Fixed 9 Dec: a picked option shows on its own with "‹ All share options"; Share outside is its own entry.
- ~~fb-20261209-102449-fee7 (9 Dec 10:23, Capture Wizard step 6, idea): "Use TCP tunnelling like ngrok so that JKR can
  have live demo of the website".~~ Built 9 Dec (PR 57): Share outside this network (Cloudflare quick tunnel). Its
  10 Dec edit only added "test"; closed again as duplicate 11 Dec (Hafiz: Q1 okay) ([#129](https://github.com/Zephiz/Veridian_Robotic/issues/129)).
- fb-20261209-182354-feb9 (9 Dec 18:21, site viewer run page, 360 view): "this should be collapse into a dropdown to
  save space". Done 9 Dec: over the 360 picture the Robot360 bar is always ‹ Back + one "360 ▾" menu. Kept for now
  (Hafiz 10 Dec 00:39): he plans to change the nav bar to buttons and will edit this item (Sent earlier > Edit).
- ~~fb-20261209-182552-b1af (9 Dec 18:24, site viewer run page, 360 view): the 360 and the cloud should have the same
  menu (number of icons), so switching between them doesn't feel odd: fold the cloud's extra icons into the menu.~~
  Fixed 9 Dec: both rails have 10 buttons; the cloud's Robot / Free / Top are one View menu, what is drawn one Show
  menu, Measure takes Note's place, the LAS download moved into Share.
- ~~fb-20261210-082948-6d7d (10 Dec 08:29, site viewer run page, floor plan): "include floor level so later we could
  jump between floor".~~ Improved 10 Dec (PR 82): the floor's name is on the plan's header; with more floors it is a
  menu that opens the newest run of the floor you pick (run-panel.js floorPick).
- ~~fb-20261210-083118-e394 (10 Dec 08:30, site viewer run page, a note's card): "In progress" was cut off and the
  three-part Status pill had an odd middle button.~~ Fixed 10 Dec (PR 82): segmented buttons are joined, rounded at
  the ends only, labels on one line (layout.css; site.css's .seg frame no longer leaks into the run pages).
- ~~fb-20261210-094319-c498 (10 Dec 09:43, Capture Wizard step 5, another laptop): "while waiting for 360 viewer to
  open, other functions such as opening the whats new modal stalls (waits for the 360 to open)".~~ Fixed 10 Dec (PR 88,
  Hafiz 13:11: "place the loading for the buttons in wizard"): Open 360 viewer / Open site say "Starting the … viewer"
  with a spinner until the viewer answers with its link; QA report, Viewer folder and Open session folder say
  "Opening…". The wizard server no longer reads the session's viewer files on Drive synchronously, which held up
  every other request (What's new) meanwhile.
- ~~fb-20261210-112909-d446 (10 Dec 11:28, site viewer run page, new note hint): "text: click pionts around the
  object".~~ Fixed 10 Dec (PR 88): the hints say "object" instead of "thing".
- ~~fb-20261210-113041-a131 (10 Dec 11:30, site viewer run page, measuring bar): "similar section issue with the one in
  notes that u have fixed": Free / Level / Vertical, the middle one oddly shaped.~~ Fixed 10 Dec (PR 88): one joined
  row like a note's Status row.
- ~~fb-20261210-133038-d662 (10 Dec 13:30, 360 viewer, the Feedback marking bar, another laptop): "if the user has
  images in their clipboard, give users the option to immediately use that image in the feedback rather than requiring
  another snippet of the screen".~~ Built 10 Dec (PR 89; Hafiz 13:32-13:33: the blue box = a button that opens the note
  without snipping, "show a pill below so users can click that as main image"): a "Use copied picture" pill with its
  preview under the bar while a picture is copied (without a preview where the browser has to ask first); Ctrl+V or a
  drop while marking does the same; a left-most bar button opens the note without a snip.
- ~~fb-20261210-133840-a519 (10 Dec 13:38, Capture Wizard step 5): "when i click feedback this is what i see" (and "but
  when i scroll down, it works properly"): the Feedback picture drew the closed "How it works" and site "change" texts
  over the page.~~ Fixed 10 Dec (PR 90): feedback.js draws only the summary of a closed <details> and skips what the
  browser hides with content-visibility (checkVisibility).
- ~~fb-20261210-134001-5fca (10 Dec 13:40, Capture Wizard, the Feedback box): "you dont need to add snip or hide button
  here in thank you".~~ Fixed 10 Dec (PR 90): the Thank-you box has only ×, Sent earlier and Close.
- ~~fb-20261210-164144-d976 (10 Dec 16:41, Capture Wizard step 1, New session): the session folder stopped half made
  with "ECONNRESET: connection reset by peer, copyfile ..._template\robot\README.txt" (Google Drive dropped the
  copy).~~ Fixed 10 Dec: new-session.mjs copies the template file by file with retries (lib/drivecopy.mjs); a README
  that still fails is skipped and named, the folders and session.json are always made; the wizard says to press New
  session again if Drive keeps failing, and that press finishes the half-made folder instead of making a _2.
- ~~fb-20261210-165321-f2f0 (10 Dec 16:53, Capture Wizard step 2, Check X5): "why is this green", on "X5 not recording
  (Bluetooth) · battery and card not read: the X5 Wi-Fi was not reached".~~ Fixed 10 Dec: half an answer (Bluetooth
  yes, X5 Wi-Fi not reached) is amber with the Try this hint; a full answer stays green, a failure red.

## After the demo

Towards the north star
- Scheduled missions on the robot (DroneDeploy runs a daily 06:00 mission from a schedule screen): a capture agent on
  the GOS that runs a saved route of task points, holds at each stop, returns to the dock, and hands the session over
  when a network is there ([#121](https://github.com/Zephiz/Veridian_Robotic/issues/121)).
- Routes without coding: drive once and save the stops, or click stops on the floor plan ([#122](https://github.com/Zephiz/Veridian_Robotic/issues/122)).
- ~~Map library in the wizard: every map kept as a dated copy, load a saved map for route runs (plan: PR 19).~~ Built 8 Dec
  (PR 41, Map a floor tab). Still open: the live level 2 mapping test on the robot and the site build using accepted
  map alignments ([#118](https://github.com/Zephiz/Veridian_Robotic/issues/118)).
- Robot-side auto-stop: a script on the robot stops the path and camera recording when the route ends or the robot
  is back at its start, because the laptop often isn't reconnected when the robot returns. The X5 is stopped on
  reconnect and processing cuts the X5 copy where the robot stopped. On hold 8 Dec; Hafiz asked for it again 9 Dec:
  plan in [design/ROBOT_AUTOSTOP_PLAN.md](design/ROBOT_AUTOSTOP_PLAN.md). Anything on the robot needs his yes.
  Phases 0 and 1 are built (navigation log, cut to the route); phase 2, the watcher on the robot, is open ([#117](https://github.com/Zephiz/Veridian_Robotic/issues/117)).
- Automatic hand-over and processing after each run ([#121](https://github.com/Zephiz/Veridian_Robotic/issues/121)).
- Notification with the run report link when processing finishes ([#121](https://github.com/Zephiz/Veridian_Robotic/issues/121)).
- Live remote view: robot cameras (RTSP, read-only) and live position on the plan, to check an issue remotely ([#122](https://github.com/Zephiz/Veridian_Robotic/issues/122)).
- Robot lights (1101/2) for dark sites, constant within a run; a capture-status colour (1101/14), with Hafiz's OK ([#122](https://github.com/Zephiz/Veridian_Robotic/issues/122)).
- X5 on the robot instead of the laptop: a Bluetooth keeper on the robot with the X5 joined to the robot Wi-Fi
  (needs a USB Wi-Fi dongle on the GOS: a robot config change). Options: [archive/X5_WIFI_OPTIONS.md](archive/X5_WIFI_OPTIONS.md) ([#123](https://github.com/Zephiz/Veridian_Robotic/issues/123)).
- Wake a switched-off X5 for scheduled runs (parked by Hafiz 9 Dec, keep in view): an ESP32 (e.g. ESP32-C3, about
  RM20) on the laptop's or robot's USB, sending the paired remote's wake beacon from the remote's address. The laptop
  replay and the robot's Bluetooth were ruled out. Findings are in [HARDWARE.md](HARDWARE.md) (Insta360 X5). First
  test: does the ESP32 wake the X5 at all. Until then, keep the X5 from switching itself off on capture days ([#119](https://github.com/Zephiz/Veridian_Robotic/issues/119)).

Inspection across runs ([design/INSPECTION_VIEWER_PLAN.md](design/INSPECTION_VIEWER_PLAN.md) section 6)
- Change flags from stop scans (lidar at each stop, compared run to run) ([#124](https://github.com/Zephiz/Veridian_Robotic/issues/124)).
- Re-mapping with alignment: align a new map to the site's first map and keep issues and stops in place. Map-to-map
  alignment is built (PR 41); keeping the runs of an older map in the site is open ([#118](https://github.com/Zephiz/Veridian_Robotic/issues/118)).
- Full-detail tiles for measuring ([#124](https://github.com/Zephiz/Veridian_Robotic/issues/124)).

Review and issues
- ~~Comments and history on each note.~~ Built 10 Dec: Comments and History tabs on the 360 viewer's note card and an expandable drawer per issue on the site page (typed commenter name never remembered, change log of status/severity/assignee/due/category/notes/points/observations/close/reopen, live sync from the Inspection panel, list badge + search, print report, run report and CSV export).
- A note made in split view keeps both pictures (OpenSpace, May 2026) ([#126](https://github.com/Zephiz/Veridian_Robotic/issues/126)).
- Export to JKR's own system (Procore, Autodesk or BCF), once we know which they use ([#126](https://github.com/Zephiz/Veridian_Robotic/issues/126)).
- Voice dictation into notes, with every field reviewed and names still typed ([#126](https://github.com/Zephiz/Veridian_Robotic/issues/126)).
- People blur on stills and video ([#126](https://github.com/Zephiz/Veridian_Robotic/issues/126)).

Measuring and as-built
- Accuracy check: tape or laser-meter distances against the cloud (Hafiz believes about 1.5 cm; the lidar is rated
  about ±1 cm per point). Tool done 9 Dec: Measurements > Tape check (type tape lengths, error per measurement and
  overall, scale and camera-height fit, printed tape sheet and report). Still open: the office measurements themselves
  (6-10 items on the office L3 run, taped on site), and a site-wide calibration if the runs agree ([#116](https://github.com/Zephiz/Veridian_Robotic/issues/116)).
- Edge detection (Hafiz 9 Dec): snap ruler clicks to edges in the 360 picture and the cloud (door frames, corners,
  table edges), so a click near an edge takes the edge. Prototype 9 Dec (`?edges=1`: corners, wall-floor / ceiling
  lines, wall ends, top edges from the lidar map; `docs/design/EDGE_SNAPPING.md`). ~~On by default with edges computed
  in the pipeline, door / opening sides~~ done 9 Dec (Snap to edges toggle, data/edges.json, door sizes), plus the
  edge alignment of the 360 video to the map in processing. Still open: edges on the floor plan, the edge kind in the
  measurement list and CSV, a whole real run checked on the PC, table / window edges ([#125](https://github.com/Zephiz/Veridian_Robotic/issues/125)).
- Stabilization (Hafiz 9 Dec): tested on the 9 Dec office run, `docs/design/STEADY_VIEW.md`. ~~Steady view~~ done 9 Dec
  (Display menu, on by default). Not built, data says little to gain: pitch / roll removal (0.13 deg left after
  FlowState), bob removal by lidar re-projection (0.1-0.2 deg up/down). ~~Smooth the track's camera direction in
  processing~~ done 9 Dec (STEADY_VIEW.md "Open"; walking-rhythm error vs the edges about halved). Open: camera tilt
  check on a new-mast run ([#127](https://github.com/Zephiz/Veridian_Robotic/issues/127)).
- ~~Measurements to CSV.~~ Done (CSV button in the measurements panel, PR 5).
- Area, slope and height profile ([#127](https://github.com/Zephiz/Veridian_Robotic/issues/127)).
- Drawing or BIM overlay and as-built deviation (plan 4.7). BIM overlay, element info, design measuring and 2-3 point
  alignment: prototype done 5 Dec (PR 15), waiting on a JKR model. Still open: drawing (PDF/DXF) overlay and the
  automatic deviation check ([#120](https://github.com/Zephiz/Veridian_Robotic/issues/120)).
- Planned vs actual progress by area ([#124](https://github.com/Zephiz/Veridian_Robotic/issues/124)).

Feedback button
- ~~"Sent earlier": click a picture to see it large, open an item to read its whole note and answer.~~ Done 9 Dec.
- ~~Marking bar as icons, like the Robot360 bar, after a snipping tool, with + to keep snips from several pages (wizard,
  site, 360, compare) on one item (Hafiz 9 Dec 18:31).~~ Done 9 Dec: Snip, Add (+), Whole screen, Note (n), Close, Sent
  earlier. Kept snips wait on this PC (temp folder, one list per device) until the note is sent.
- ~~Edit or delete a sent item from Sent earlier (Hafiz 9 Dec 18:36).~~ Done 9 Dec: Edit (note, kind, name, pictures off
  and on, kept snips) and Delete (asks first). The version before goes to feedback/history/, a deleted item to
  feedback/deleted/. An item edited after its answer counts as open again.
- ~~Hide the write-up and come back to it (Hafiz 10 Dec 08:59): a button on the Feedback box that hides an unfinished
  note (text, kind, name, pictures and highlights kept) so you can play, move or go to other places to confirm what you
  saw, then reopen it and carry on where you left off.~~ Built 10 Dec (PR 85): Hide in the box's header; the button
  says "Feedback · draft" with an amber dot; leaving the page with a written draft asks first (the draft is kept on
  that page only).
- ~~Captions on the pictures, for bulk changes across the feedback (Hafiz 10 Dec 09:14), with details for testing kept
  automatically (Hafiz 10 Dec, Q1 yes).~~ Built 10 Dec (PR 86): a caption under each kept snip, each picture in the
  note box and in Edit; shown under the picture in Sent earlier and in `robot360 feedback show`. Each snip also keeps
  the page state (view, mode, open menus), the app version, the device and the last 5 browser errors, not shown in
  the box.
- ~~Four more for the Feedback box (Hafiz 10 Dec 12:57): paste a picture with Ctrl+V or drag and drop; shapes in the
  highlighter like a snipping tool; the Feedback button still works while the box is open, to give feedback on the box
  itself; + to add another snip after the main picture.~~ Built 10 Dec (PR 87): paste and drop (also in Edit); box,
  ring, arrow and line beside the pen colours; a copy of the Feedback button over the open box opens a second, plain
  box on it; + Snip in the header takes a fresh picture of the page and adds the part you drag like an attached image.

Sharing and access
- JKR-facing outputs without our tools: a static viewer, an index page per site with runs by date (plan 4.8), then hosted ([#128](https://github.com/Zephiz/Veridian_Robotic/issues/128)).
- Public read-only link and simple roles (plan 4.8) ([#128](https://github.com/Zephiz/Veridian_Robotic/issues/128)).
- Offline package for a client laptop ([#128](https://github.com/Zephiz/Veridian_Robotic/issues/128)).
- Search across runs and notes ([#128](https://github.com/Zephiz/Veridian_Robotic/issues/128)).
