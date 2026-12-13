ROBOT360 - OPERATOR GUIDE
=========================

A route run (the robot walks a saved route with the Insta360 X5 on its mast) becomes a 360 walkthrough: floor plan,
front and rear cameras, notes, measuring, the point cloud (and LAS), a QA report, and, for repeat runs of a route,
the site viewer (compare at stops, issues across runs, run reports).
How it works inside: docs\HOW_IT_WORKS.md. Robot and camera details: docs\HARDWARE.md. Plan and status: docs\STATUS.md.

  Capture Wizard.cmd ... everything, one step at a time with buttons (also in the Veridian_Robotic folder).
                         Its window starts minimised in the taskbar; Quit (top right of the page) stops it.
                         If it stops with an error, its log opens in Notepad (%LOCALAPPDATA%\Robot360\wizard.log).
  Process Session.cmd .. process a session without the wizard (pick from the list, or drag a session folder onto it)
  Open Site.cmd ........ the site viewer (every run of a site)
  robot360.cmd ......... robot360 check | new | process | view | las | site | bim   (in PowerShell: .\robot360 ...)
  ..\Update (git pull).cmd   get the latest code (or "Update & restart" at the top of the wizard page)


NEW LAPTOP SETUP (to record or process)
  1. winget install OpenJS.NodeJS.LTS (Node 22.13 or newer; on an older one: winget upgrade OpenJS.NodeJS.LTS)   and   winget install Gyan.FFmpeg   and   winget install Git.Git
     Recording laptops also: winget install Python.Python.3.12   then (new window)   python -m pip install bleak
     (the wizard drives the X5 over Bluetooth with it; without it, the X5 goes over its Wi-Fi, slower)
  2. git clone https://github.com/Zephiz/Veridian_Robotic  to the Desktop (not inside Google Drive)
  3. Google Drive for desktop, signed in. Add the shared Sync_Workspace folder to My Drive (Add shortcut) if it isn't
     there. Sessions go to Sync_Workspace\Legacy\Robot360_Data (Sync_Workspace\Robot360_Data before 13 Dec); the stitcher comes from Sync_Workspace\Tools\Insta360_SDK
     (licensed: never into git).
  4. Double-click Capture Wizard.cmd. The top bar shows where sessions are saved; if it says "set the data folder",
     step 1 walks through it once.
  BIM compare only: "npm install" once in the Veridian_Robotic folder (web-ifc).


A ROUTE RUN (Capture Wizard, Route capture tab)
  Before (on internet): Update & restart in the wizard. X5 and robot charged, X5 card has room, X5 on the mast in
  the marked mount, same height and direction as last time.
  1. Which run?        Type or pick site, floor and route; Start this run makes the session folder.
  2. Record the run    Laptop on the robot Wi-Fi, robot standing at the start of the route.
                       Check robot + X5, then Start all recording (path on the robot, front and rear cameras, X5).
                       Run the saved route on the controller. Back at the start: Stop all recording.
                       Something went wrong? Start the whole run again: delete or set aside that attempt.
                       The top bar says if the robot is out of range (it keeps recording on the robot).
  3. Collect the files Copies the map, the path recording and the cameras from the robot, then the X5 clip
                       (over its Wi-Fi, or from the card in a card reader). Originals are never changed.
                       Then put the laptop on a Wi-Fi with internet so Drive uploads the session.
  4. Stitch            The Insta360 SDK stitches the 360 video at 4K into export\ (about as long as the run).
  5. Process and view  15-25 min, can run unattended. Any laptop with this code, ffmpeg and Drive can do it.
                       A route run's viewer starts just before the robot reaches point 1 and ends just after the last
                       point: the set-up, the walk to point 1 and the walk back are left out (the X5 files and the
                       export stay whole).
                       Close this run's viewers before you process it again: Drive can't replace a video that is
                       playing. If it still refuses, the old viewer stays as it was and the message says so.
                       To keep everything: robot360 process <session> --no-cut
                       Then open the viewer, or the site viewer for a run in a site.
                       C: nearly full? "Change temp folder" beside Free space puts Process's big temp files on another
                       drive of this laptop (e.g. D:\Robot360_temp). If Drive's cache row warns too, move Drive's cache:
                       Google Drive, Settings, Preferences, gear, Local cached files directory.
                       Wrong floor or route picked at the start? "Site, floor and route: ... change" under the session
                       list corrects it (session.json and the site; no need to process again). Not for mapping runs.
  A staged-changes run (repeat inspection with changes set up on purpose) adds a "Stage the changes" step.

A MAPPING RUN (Capture Wizard, Map a floor tab)
  1. Which floor?      Site and floor. Shows the maps of that floor already in the map library. Mapping a floor
                       again makes a NEW map beside the old one (nothing is written over), with its own coordinates:
                       routes on the controller must be set and saved again on the new map.
  2. Record the mapping run   Check robot, Check X5, Start all recording (front + rear robot cameras and the X5; no
                       path recording, the new map has the path). Then in your own SSH window (ssh user@10.21.31.106):
                       sudo drmap mapping -n <site>-<floor>, wait for "Building map", walk the route with the
                       controller (smooth, loops back through places already seen, doors open, at most about
                       50 x 50 m), one turn on the spot about 90 deg left and back at the end, sudo drmap
                       stop_mapping (again if it stutters). Then Stop all recording. Start over works as on a route
                       run; a half-made map stays on the robot.
  3. Collect the files The new map (<site>-<floor>-<date>-<time>, once mapping has stopped), the cameras and the X5
                       clip. The map is also saved in the map library by itself (Robot360_Data\maps\<site>\<floor>\,
                       a dated copy, checked file by file, never written over).
  4. Save the map      The floor plan; "Use this map for <floor>" (route runs on that floor expect it; the first map
                       of a floor is used by itself); after a re-map "Line them up": the old map's walls are fitted
                       onto the new map's (about a minute), you check the picture and accept.
  5-6. Stitch, Process and view as above.
  The wizard never moves the robot and never runs drmap itself. Loading another map on the robot (sudo drmap apply
  <map folder>, then a restart) is done by you, as before.

WITHOUT THE WIZARD (command line, in this folder)
  .\robot360 check                     does the robot answer? (read-only, laptop on the robot Wi-Fi)
  .\robot360 new "<name>" --site office --floor L3 --route l3-loop
  .\robot360 process [session] [--redo all|stitch,transcode,front,body,calib,cloud] [--stitch 4k|8k|studio]
  .\robot360 view --session <name>     (others on the same Wi-Fi open the printed address; --local-only: this PC only)
  .\robot360 view --site <site>        .\robot360 site build <site>
  .\robot360 las <pcd|map|session>     every map point as LAS (CloudCompare)
  .\robot360 maps list                 the map library: every floor's maps, the one in use, alignments
  .\robot360 maps import               save the map of every session that names a site and floor (once)
  .\robot360 maps align <site> <floor> line the older map up with the newer one (then: maps accept ...)
  Without the SDK on a laptop (or --stitch studio), Process waits for an Insta360 Studio export in export\:
  do NOT trim the start, FlowState ON, Tilt Recovery / Jitter restoration OFF, 360 Video 4K or larger,
  frame rate "match source".


IF THE QA REPORT SHOWS RED OR YELLOW (the wizard's "Try this" under each problem says what to do)
  X5 <-> robot timing       Too few turns to time on, or the X5 started after the robot's recording. Redo if red.
  Gyro drift                Shows on every run (the X5 gyro against the robot path); fine unless the path looks wrong.
  Export start              The start was trimmed in Studio. Corrected automatically; re-export untrimmed if it says
                            the picture and sound disagree.
  Front / rear camera       The camera recording doesn't move with the robot, or covers a different run.
  Camera direction fit      Check the red-line pictures; dark or featureless places can confuse it.
  Robot body tracking       Something covered the bottom of the 360 picture (cable, hand, bag on the robot).

GETTING AROUND (the same bar on every page)
  Top left of every page (wizard, site page, compare, run report, 360 view): ‹ Back · Wizard · Site · 360 · Compare ·
  Report. The page you are on is highlighted; a greyed place does not apply here (hover says why).
    - ‹ Back returns to the page you came from, at the same moment and looking the same way (it says where it goes).
    - Wizard shows only on this PC; phones, tablets and outside links never see it.
    - From a 360 view: Site, Compare (this spot against another run) and Report of this run. From the site page: 360,
      Compare and Report of the run you came from, else the newest run. From Compare: the side you last played or
      dragged. From the wizard: the chosen session's pages, in the same browser tab (the wizard starts the viewer or
      site viewer if needed). The point cloud is the 360 | Cloud switch inside the 360 view.
    - On a phone (and narrow windows) the places fold into one menu next to ‹ Back.
  The 360 view and the point cloud have the same layout (docs/design/UI_SYSTEM.md): under the bar the run; the rail
  on the left (360 | Cloud, the view buttons, Notes, Share, Display); bottom right Note, Measure (the ruler) and zoom;
  along the bottom the player (play, time, picture quality, timeline, speed, sound, full screen, Help, hide).
  What's new: after Update & restart the wizard lists what changed since your last version; "What's new" at the top
  of the wizard shows the whole list (Robot360\WHATS_NEW.md).

FEEDBACK (tell us what is wrong, what you wish for, or ask)
  The Feedback button is the small pill right after the bar, top left, on every page (360 view, site page, compare,
  run report, wizard);
  on a phone it is the speech-bubble icon next to the page menu.
    - Press it: the screen stands still. Drag a box around what you mean (or press Whole screen). Already copied a
      picture (Snipping Tool, Win+Shift+S)? Click "Use copied picture" under the bar, or press Ctrl+V. The left-most
      button opens the note without any picture.
    - To point at something, draw on the picture with the pen (red, yellow or blue; finger or mouse; Undo, Clear),
      or pick a shape beside the colours: box, ring, arrow or line (drag from start to end). Pen and shapes are the same
      colour. On the picture's corner: ↺ marks a different part (Reselect), × takes the picture off (what you wrote
      stays; Select area adds one again). An added area has the same ↺: it takes only that picture again, its caption
      stays; on an attached, pasted or dropped picture ↺ picks another file in its place (caption kept). Click an added
      picture to see it large (‹ › for the others, Esc back to the note).
    - Pick Something is wrong / Idea / Question, write what you see and what you expected, add your name if you like.
    - More pictures (the Add pictures row under your name): + Add area selects another part of the screen as it is now
      (once the note has any picture; with none yet, Select area takes the first). It is kept like a snip kept with + on the bar:
      counted on the Feedback button, and still there after Hide or on another page. Attach image takes a file; or
      paste one (Ctrl+V, e.g. from the Snipping Tool) or drop it on the box. Each is added under the note and kept the
      same way.
    - Something wrong with the Feedback box itself? Press Feedback again while it is open: a second box opens on it,
      and closing or sending that one brings yours back as it was.
    - Several places in one note: press + to keep a snip and move on (other pages too), then Note. Each kept snip and
      picture has a caption line under it: write what to change there. The note says what they have in common.
    - Not sure yet? Hide (top of the box) keeps the note, picture and marks and gives you the page back: play, move,
      look again. The button then says "Feedback · draft"; press it to carry on writing. × or Esc throws the note away.
    - Send. It is saved with where you were (run, video time, 360 / Cloud / BIM, which way you looked, a link back to
      that view, browser and screen size; for each snip also what was open, the app version, phone / tablet / desktop
      and the last browser errors, which the box does not show) in Robot360_Data\feedback on Google Drive, from any phone or laptop on the
      same Wi-Fi too.
    - "Sent earlier" in the same box lists what was sent and our answers: fixed, improved, explained, already there,
      hard to find (and where it is), a minimal version for now, or too big for now (planned separately).
  On the command line: .\robot360 feedback (open items), feedback show <id>, feedback answer <id> <status> "<reply>".

SHARING
  On the same Wi-Fi or network (nothing to switch on): the 360 viewer and the site viewer can be opened by phones,
  tablets and other laptops on the same network as the computer running them.
    - The wizard (after Open 360 viewer / Open site) shows the address and a QR code to scan with a phone camera.
    - The viewer's console window prints them too, and in the viewer: Share > Open on a phone or tablet (it opens
      that moment, looking that way). The site viewer: Share at the top right.
    - The address looks like http://192.168.1.23:8360/ (this computer's address on that Wi-Fi). It works while the
      viewer window is open on this computer; it changes when the computer joins another Wi-Fi.
    - Anyone on that network who opens it can add notes and measurements, as on this computer. To keep a viewer to
      this computer only: .\robot360 view ... --local-only (or set ROBOT360_LOCAL_ONLY=1).
    - On the robot Wi-Fi only devices on the robot Wi-Fi can open it; at the office, the office Wi-Fi.
  Others can't open the viewer (Windows Firewall)
    - The first time on a computer, Windows asks "Allow Node.js JavaScript Runtime to communicate on these
      networks?": tick Private networks, click Allow access (needs an administrator once). The viewer, the wizard's
      box and the Share box say so if Windows is still blocking it.
    - Clicked Cancel by mistake: Start > "Allow an app through Windows Firewall" > Change settings > tick Private on
      every "Node.js JavaScript Runtime" line > OK. Then close the viewer window and open it again.
    - The Wi-Fi or cable network is set to Public in Windows (Windows blocks others there, even after "Private
      networks" was ticked): Settings > Network & internet > Wi-Fi or Ethernet > this network > Network profile
      type: Private. Only on networks you trust (office, robot Wi-Fi).
    - Or, for the viewer ports only, in an administrator PowerShell:
        netsh advfirewall firewall add rule name="Robot360 viewer" dir=in action=allow protocol=TCP localport=8360-8379 profile=private
    - Still nothing: some guest / company Wi-Fi keeps devices apart ("client isolation"); use another Wi-Fi or the
      phone's hotspot for both.
  Share outside this network (people elsewhere: JKR, someone at home; demo and testing)
    - Open the 360 viewer or the site first (wizard step 5: Open 360 viewer / Open site). Under the Wi-Fi link the
      wizard shows "Outside this network"; in the viewer it is in Share > Open on a phone or tablet, in the site
      viewer in Share. Only this computer can switch it on.
    - Pick View only (default: they look and measure, nothing they do is saved here) or Can edit notes (they add and
      change notes and measurements in this session; needs a password of 4 characters or more). A password is
      optional for View only: with one, visitors see a password page first.
    - Click Share outside this network. The first time it downloads cloudflared (about 55 MB, from Cloudflare's
      GitHub releases, into %LOCALAPPDATA%\Robot360; on Windows it must be signed by Cloudflare). Then it shows a
      link like https://some-four-words.trycloudflare.com/ and a QR code: send the link (with the password).
    - Anyone with the link can open it while it is on. Stop sharing outside ends it; closing the viewer or site
      viewer window ends it too. The link is new every time.
    - It is served from this computer through a free Cloudflare quick tunnel: keep the computer on, awake and on the
      internet; speed is this computer's upload (a run is about 300 MB, mostly video). Cloudflare gives no uptime
      guarantee and allows at most 200 requests at once: fine for a demo, not for JKR long term (hosting is planned
      separately). Windows Firewall does not matter for it.
    - It does not start: check the internet; if C:\Users\<you>\.cloudflared\config.yml exists (from another
      Cloudflare setup), rename it for now. A viewer window opened before 9 Dec: close it and open it again.
  Elsewhere without this computer: copy the session's viewer\ folder; the other person double-clicks "Open 360 Viewer.cmd" (needs Node.js).
  Viewer keys and tools: pipeline\viewer-template\README.txt (or ? / H in the viewer).
