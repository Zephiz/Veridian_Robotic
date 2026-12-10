# One UI system for Robot360 (Hafiz 9 Dec)

Hafiz, 9 Dec: the pages look like "jumble things added together". The ruler was on the right in the 360 view and on
the left in the cloud, Feedback was top left in one place and bottom left in the wizard, menus opened over the play
bar, text was repeated (Floor plan, the time twice), and the page bar was a dropdown he planned to turn back into
buttons. This note is the layout every page follows from now on, and the decision for every item on every page.
Before and after screenshots: project files `ui-overhaul/`.

## 1. The rules

1. **Four regions, each with one job.** On every page:
   - **Top left, the app bar:** `‹ Back` · `Wizard Site 360 Compare Report`, then the small round **Feedback** pill
     right after it (outside the bar's frame, the look it had before; Hafiz 10 Dec). Same order, same look, same
     place on every page (nav.js mounts the bar and the pill's slot together, so it can't drift).
   - **Under it, what you are looking at:** the run (360 view), the site name (site page), the floor and stop
     (compare). One line; details open on a click.
   - **Left edge (360 view only), the view rail:** how you look (360 | Cloud, then that mode's view buttons), the
     notes list, Share, Display. Same number of buttons in 360 and Cloud.
   - **Bottom right, the tools you use on the picture:** Note, Measure, then zoom + and −. The ruler is the button
     directly above zoom in both 360 and Cloud.
   - **Bottom, the player:** play, time and picture quality, timeline, speed, sound, full screen, help, hide.
   Page actions (Look for new runs, Split view, Update & restart, Quit...) stay on the right of a page's top bar.
2. **Menus open next to the button that opened them and never cover the player bar.** Rail menus open to the
   right, level with their button, and move up if they would reach the bar; if they are taller than the space,
   they scroll inside. Bottom-bar menus open upwards. The page menu opens under its button. One menu at a time;
   a click elsewhere or Esc closes it.
3. **Bars that come and go never cover the app bar.** The measuring bar, the note-drawing banner and the BIM bar
   sit at the top, centred in the free space between the top-left rows and the floor plan; when they don't fit
   there, under the rows. (A bottom-centre measuring bar was tried on paper first: it would sit on the robot camera
   panel and the measurements list, so it stays at the top, where people already look for it.)
4. **Say a thing once.** Labels are names, not sentences. The time is in the player, not also in the run box.
   Hints that explain a control live in its tooltip and in Help, not on the screen.
5. **One set of sizes.** Controls 32 px high (40 px on touch screens), 8 px corner radius on controls, 12 px on
   panels; spacing in steps of 4 px (gaps 4/8, panel padding 8/12, 10 px from the screen edge); text 13 px, 12 px for
   secondary, 11 px for captions, 600 weight for names; panels are the same dark glass (dark pages) or white card
   (wizard, report). The page you are on is the filled button in the app bar.
6. **Phones:** the app bar folds to `‹` + one `Pages ▾` menu + Feedback (as icons) at the start of the rail, which
   becomes a tab bar along the bottom (portrait) or a slim rail (landscape). Full screen and Help move to the end of
   the rail on a phone, where the player has no room.

## 2. Every item, page by page

Legend: **keep** (stays where it is), **move** (to where it says), **cut** (removed; where its job went), **merge**.

### App bar (nav.js, every page)
| Item | Was | Decision |
| :- | :- | :- |
| Page bar in the 360 view | `360 ▾` dropdown (feb9, to save space) | **move** to buttons `Wizard Site 360 Compare Report`, as on every other page. It sits in the top-left corner that was already taken by the dropdown and the run box, so it covers no more of the picture: the run box moves under it (below). Folds to the menu on phones only. |
| `‹ Back` | arrow, "Back", then the page and moment as grey text | **keep**, shorter: `‹ Back`; the page and moment it returns to are in its tooltip. |
| Greyed places (no site yet) | greyed with a tooltip | **keep**: shows what exists, tooltip says why not. |
| Feedback | top left beside the run box (360), after the site name (site page), after the title (compare), bottom left corner (wizard), last rail button (phones) | **move** right after the app bar, on every page: the small translucent pill it always was (light on the wizard and report), 8 px after the bar, centred on it; icon only where the bar folds. Still away from the important buttons on the right (Hafiz 9 Dec; 10 Dec: "keep the previous feedback button, just ensure it's in the same place"). |

### 360 view and point cloud (viewer-template)
| Item | Was | Decision |
| :- | :- | :- |
| Run box (title, moment, ‹ › runs) | top left beside the page menu | **move** under the app bar. Line 2 loses "1:22.68 into the run" (the player shows the time); in a site keeps the clock time and "run 1 of 3". |
| Run box details (frame, keyframe, robot, view) | open in the run box | **keep**. |
| Site run bar (Level · run chips · Inspection) | floating top centre, pushed down when it touched the run box | **move** into the run box row under the app bar, so the whole run context is one row. The run box's ‹ › hide there (the chips do the same; PageUp / PageDown still work). |
| "2K video (paused)" badge | floating top centre | **move** into the player after the time, as `2K` / `8K still` (green when the full-size still is shown). "(paused)" cut: the play button says it. |
| 360 \| Cloud switch | top of rail | **keep**. |
| Follow / Locked, Ahead (360); View ▾, Show ▾ (cloud) | rail | **keep**. |
| Note (add a note) | rail | **move** to the tool strip bottom right, above Measure: it is a tool you use on the picture, like the ruler. Hidden in the cloud (notes go on the 360 picture). |
| Measure | strip bottom right (360), rail (cloud) | **move**: strip bottom right in both modes, directly above zoom. The rail's cloud Measure button is cut. |
| Notes (list) | rail | **keep**. |
| Share, Display | rail | **keep**; their menus now stop above the player (Display ran over the time at 1366 x 700). |
| Full screen | rail | **move** to the player's right end, as in any video player. On a phone: end of the rail. |
| Help | rail | **move** to the player's right end, after full screen. On a phone: end of the rail. |
| Zoom + / − | strip | **keep** (hidden on touch phones: pinch). |
| Floor plan title "Floor plan" and the hint "click the path" | plan header | **cut**: the plan says what it is. The header keeps Rooms and the + − ⟲ ⤢ buttons, right-aligned. |
| Front / rear camera panel | bottom left on the bar | **keep**. |
| Speed, sound, hide controls (▾) | player | **keep**. |
| Measuring bar (Free/Level/Vertical, Snap to ends, Snap to edges, Undo point, Done) | top centre of the screen (covered the Feedback button at 1366 px) | **move**: top, centred in the free space between the top-left rows and the plan (layout.js `fitTop`). |
| Note banner (while drawing a note), BIM bar | top centre | **same as the measuring bar**. |
| Notes list, Measurements list | beside the rail / bottom right | **keep**. |
| Help box | centre | **keep**; its Feedback line says where the button is now. |

### Site page (site-viewer/site.html), second pass (Hafiz 9 Dec, evening)
The first pass only cut text. The page still put the inspection list in the wide column (mostly empty) and squeezed
the plan, stops and issues into a 520 px column; floor tabs sat inside a card while the inspections covered every
floor; "Level 3" was said three times; run rows were sentences; links were blue text that looked like buttons.

Layout: **top bar** (app bar · site name and "N runs · N floors" · page actions right), then **the floor** as the
main column (it is what people work on: plan, stops, issues) and **Inspections** as a 380 px column beside it that
stays in view while the floor scrolls (340 px under 1280 px; one column under 960 px, floor first).

| Item | Was | Decision |
| :- | :- | :- |
| Site name, facts | top bar | **keep**, one line; the name shortens with … on a phone. |
| Look for new runs | text button | **keep** with a ↻ icon (spins while looking); the toast says what it found ("1 new run added" / "Up to date: 3 runs"), not "Site rebuilt from the sessions". Icon only on phones. |
| On a phone | text button | **renamed Share**, with the share icon the 360 view's rail uses: same job (QR for this Wi-Fi, Share outside), same name on every page. Icon only on phones. |
| Floor tabs | inside the plan card | **move** above the floor column as a segmented control with each floor's open issues as a count; it picks what the plan, stops and issues below show. |
| Floor title "Level 3" under the tabs | heading | **cut**: the selected tab says it. "3 runs" stays at the right of the tab row; the map name is its tooltip. |
| Plan legend sentence | text under the plan | **replaced** by a legend with the real marks: Stop, Open issue, In progress, Closed; "Click a stop to compare it across runs" at its right (desktop). |
| Stop cards | picture, number + name box, Open 360, run date, Compare | **picture first** with the stop number on it (top left) and the run it is from (bottom right); the name is an inline field (no box until hover or focus); Open 360 and Compare as two equal buttons at the bottom. |
| Issues heading, "3 open, 0 closed", Open / Closed / All | three rows | **merge** into one row: Issues · [Open 3 · Closed 0 · All] · categories at the right. The counts live in the filter they belong to. |
| Issue table | picture, #, issue, first seen, each run, Close… | **#** joins the issue line (#1 · category · severity · status), each run is one chip per line ("4 Dec 14:30 · not checked"). On a phone each issue is a card (picture beside the text, runs and Close… below) instead of a table that scrolled sideways. |
| Inspection group heading | "Tue 8 Dec 2026 · Level 3" | **keep**, floors in grey. |
| Run row | time + date under it, then "Level 3 · route · Route run · 0:37 / Stops 3/3 · issues: 0 new, 3 open (3 not checked), 0 closed" | **time** only (the date is the group heading); line 1 "Route run · route · 0:37" (the floor only when the inspection covered more than one); line 2 **status chips** that appear only when they say something: Stops 3/3 (amber when one was missed), 3 new, 3 open, 3 not checked, closed; actions below: Open 360 (primary), Compare, Report. |
| Buttons that are links | blue text | **neutral** text like every other button; only Open 360 is the accent (primary). |
| Sizes | 30 px controls, 7/10 px radius | UI system sizes: 32 px (40 on touch), 8 px controls, 12 px cards, 16 px gaps. |

### Compare page (site-viewer/compare.html), second pass
| Item | Was | Decision |
| :- | :- | :- |
| Top bar | app bar · title · stop ‹ › · ▶ Play · speed · Split view · Reveal · Look ahead · ? | **only where and how to look**: app bar · "Level 3 · route" · stop stepper (‹ select › joined into one control) · right: [Split view · Reveal] segmented, Look ahead (icon + text; icon only on phones). |
| ▶ Play, speed | top bar, far from the timelines | **move** to the player at the bottom, left of the two timelines, like the 360 view's player (rule 1: the player is at the bottom). |
| ? Help | top bar | **move** to the player's right end, as in the 360 view. On a stacked phone the player's first row is Play · speed · Help. |
| 🔒 Linked | between the panes | **keep**: it is literally about the two sides. |
| Each side's date picker, distance, 360 | bottom of its pane | **keep** (just above its own timeline); slightly larger controls. |
| Strip of stills | "stop 3" on every picture | **said once** at the start of the strip: "Stop 3 · in every run"; each picture keeps its date (and "missed"). |

### Run report (lib/site.mjs renderReport; served with the bar by site-viewer/serve.mjs)
| Item | Was | Decision |
| :- | :- | :- |
| Top | the bar squeezed into the document column, a lone "Print / save as PDF" link under the title | a **white bar across the page** (like the wizard): the Robot360 bar left (now with Feedback, as on every page), **Print / save as PDF** as the one green button right. Not printed. |
| Title | "Level 3 · route · 1 Dec 09:00" | **eyebrow** "site · Run report", **title** "Level 3 · route", **line** "1 Dec 09:00 · Route run · 0 min 41 s". |
| Stops reached, issue counts | two rows in the facts table | **four tiles** at the top: Stops reached, New issues, Still open, Closed this run (red when a stop was missed or an open issue was not checked). The facts table keeps start, kind, map, processing check, point cloud. |
| Stops table | an empty header over "reached" | header **Status**; an unnamed stop says "not named". |
| Phones | 980 px desktop page shrunk | **viewport set**: tiles two by two, tables fit. |
| Print | | headings stay with their table, rows and tiles don't split. |

### Capture Wizard top bar (wizard/index.html; Hafiz 9 Dec: "the wizard top bar needs to be redesigned on the navigation part")
Was one row of eleven look-alike pills: page bar, Route capture | Map a floor, "site? floor? · route", X5, robot,
session, What's new, Update & restart, Quit. Status and actions looked the same, and at 1366 px it broke into two
rows with What's new / Update / Quit stranded on the left.

Now **two rows, each with one job**:
1. **App bar** (white, full width): logo · Robot360 bar (with Feedback) · right: What's new (quiet, ✦), Update &
   restart (↻), Quit (⏻, red on hover). Real buttons with icons, so they read as actions. Under 1100 px What's new
   is icon only; on phones all three are icons.
2. **Task bar** (light grey, lined up with the steps and the step card below): Route capture | Map a floor · the
   session in bold and the run's site / floor / route in grey (was two pills) · right: **status chips** with a
   coloured dot (green connected / recording, amber, red out of range, grey not checked): X5, robot, recording,
   what runs in the background. Clicking the X5 chip still checks the X5.
The title "Robot360 capture wizard" (hidden under 1700 px anyway) is cut: the logo and the filled Wizard say it.
Not changed: the steps list, the step cards, and the wizard body on phones (it is a laptop tool).

## 3. Self-critique, before building

- *Does moving Note off the rail break the "same rail in 360 and cloud" rule (feedback b1af)?* No, it makes it
  exact: both rails now have the switch, two view buttons, Notes, Share, Display. The strip differs by the Note
  button only, and it sits above Measure, so Measure does not move between modes.
- *Is the button bar wider than the dropdown it replaces (feb9: save space)?* Yes, about 330 px instead of 80.
  It lives in the corner where the run box used to sit; the run box moves under it, which costs nothing in the
  picture's centre. Phones keep the dropdown.
- *Full screen and Help in the player: will people find Help?* It sits where video players put their controls,
  and `H` still opens it. The rail had 11 buttons and scrolled on 700 px laptops; it now has 7 to 8.
- *Measuring bar: bottom (near the ruler) or top?* Bottom centre would sit on the front-camera panel and the
  measurements list on real runs, so it stays at the top, moved into the free space so it never covers the bar.
- *Moving the site run bar under the app bar:* in a site run the top centre is now free, so the picture's middle is
  clear, which is where people look.
- *Site page: floor or inspections as the main column?* The floor. People open the site page to see the plan,
  the stops and the open issues; the run list is an index into the runs, and as a side column it stays in view.
- *Compare: Play at the top or the bottom?* Bottom, next to the timelines it moves, so there is one place for
  playback on every page; the top bar now only says where you are and how you look.
- *Wizard: one row or two?* Two. One row did not fit at 1366 px and wrapped at random; two rows separate the app
  (pages, update, quit) from the task (what you capture, the session, the robot and X5), and the second row lines up
  with the steps below.
- *Not changed on purpose:* colours (blue on dark pages, green on the wizard and report) and the wizard's steps.
  One brand accent everywhere would be a separate decision for Hafiz.
