# One UI system for Robot360 (Hafiz 9 Dec)

Hafiz, 9 Dec: the pages look like "jumble things added together". The ruler was on the right in the 360 view and on
the left in the cloud, Feedback was top left in one place and bottom left in the wizard, menus opened over the play
bar, text was repeated (Floor plan, the time twice), and the page bar was a dropdown he planned to turn back into
buttons. This note is the layout every page follows from now on, and the decision for every item on every page.
Before and after screenshots: project files `ui-overhaul/`.

## 1. The rules

1. **Four regions, each with one job.** On every page:
   - **Top left, the app bar:** `‹ Back` · `Wizard Site 360 Compare Report` · `Feedback`. Same order, same look,
     same place on every page (nav.js). Feedback is part of it, so it can't drift.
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
| Feedback | top left beside the run box (360), after the site name (site page), after the title (compare), bottom left corner (wizard), last rail button (phones) | **move** into the app bar, after a divider, on every page. Still away from the important buttons on the right (Hafiz 9 Dec). |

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

### Site page (site-viewer/site.html)
| Item | Was | Decision |
| :- | :- | :- |
| Top bar: app bar, site name, "4 runs · 2 floors" | one row | **keep**; Feedback now comes from the app bar (the page's own slot is cut). |
| "built Dec 9, 05:46 PM" | top right text | **move** into the tooltip of Look for new runs. |
| Look for new runs, On a phone | top right | **keep**. |
| Inspections heading hint "newest first; runs recorded within 4 hours…" | under the heading | **cut** to a tooltip on the heading. |
| Floor tabs, plan, stop pictures, Open 360 | right column | **keep**. |
| Plan legend paragraph ("Numbered circles are the route's stops…") | under the plan | **cut** to one line: "Circles: stops · dots: issues". |
| Issues footnote ("Each run's column shows…") | under the issues list | **cut** to the panel heading's tooltip. |

### Compare page (site-viewer/compare.html)
| Item | Was | Decision |
| :- | :- | :- |
| App bar, "Level 3 · hallway", Feedback | top left | **keep**; Feedback from the app bar. |
| Stop ‹ select ›, Play, speed, Split view \| Reveal, Look ahead, ? | top bar | **keep**. |
| Run picker per side "video still, 1920 px · 0 cm from the stop" | over each picture | **cut** "video still, 1920 px": keeps "4 cm from the stop"; the source is in the tooltip. |

### Run report (site-viewer, printed)
| Item | Decision |
| :- | :- |
| App bar | **keep** (hidden when printed). |
| Everything else | **keep**: it is a document for print; its layout is already plain. |

### Capture Wizard (wizard/index.html)
| Item | Was | Decision |
| :- | :- | :- |
| Logo, app bar | top left | **keep**. |
| Feedback | bottom left corner | **move** into the app bar, like every page. |
| Route capture \| Map a floor, session chip, X5 / robot / session status chips, What's new, Update & restart, Quit | header | **keep**. |
| Steps list, step card, Back / Next | body | **keep** (Hafiz has tuned the wizard steps; out of scope here). |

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
- *Not changed on purpose:* colours (blue on dark pages, green on the wizard and report) and the wizard's steps.
  One brand accent everywhere would be a separate decision for Hafiz.
