# Floor mapping wizard: plan (7 Dec 2026, for review)

Hafiz's ask: a wizard for mapping floors (level 2 next), next to the route capture wizard. Every map is kept as its
own dated copy and is never overwritten, and a saved map can be loaded on the robot for route inspection.

Status: **plan only.** Nothing here has been run on the robot. The capture wizard code is on the laptop and not yet
on `main`, so section 5 names the pieces to add without assuming its internals. Questions are at the end (Q1-Q7).

---

## 1. What the vendor docs say about maps

Sources: Software User Guide V1.0.2, chapter 3 (`docs/vendor/LYNX_M20_Pro_Software_User_Guide_V1.0.2.md`), and
the Software Development Guide V1.3.1 (`docs/vendor/LYNX_M20_Software_Development_Guide_V1.3.1.md`).
**D** = documented, **S** = seen on our robot (run 003), **I** = inferred, not checked.

| Topic | Fact | |
| :- | :- | :- |
| Where maps live | On the NOS (`10.21.31.106`) in `/var/opt/robot/data/maps/`, one folder per map package | D |
| Folder name | `[name]-[date]-[time]`, default `map-[date]-[time]`; `-n xxx` sets the name part | D |
| Never overwritten on the robot | Every mapping run makes a new folder because the name carries date and time | I (from the naming rule) |
| Active map | `maps/active` is a symlink to the one map used for localisation, navigation and planning. Only one at a time | D |
| Contents | `occ_grid.pgm` + `occ_grid.yaml` (grid), `full_cloud.pcd` (cloud), hidden `.sessions/*/poses.txt` (mapping path) | D for grid and cloud; S for `.sessions` |
| Several grids | A package can hold `occ_grid_<n>.pgm`; nav task 1003/1 has a `MapID` field ("No. of the grid map") | D. Whether these are floors is not said |
| Size limit | Small-area mapping only, about 50 × 50 m | D |
| Make a map | `sudo drmap mapping [-n name] [-s no RViz] [-b don't activate]`; wait for "正在建图，Building map" (3-5 s); drive the route with the controller; `sudo drmap stop_mapping` (repeat if it stutters) | D |
| New map becomes active | Yes by default; `-b` keeps the old one active | D |
| Pack (back up) | `drmap pack` zips "the current map package" into the robot's `/home/user/Downloads` | D. Which map "current" means, and whether it takes a name, is not said |
| Unpack | `drmap unpack <zip>` unzips into the maps folder | D |
| Load / switch | `sudo drmap apply <map folder>`; "a reboot is required for the activation to take effect" | D. Which reboot (NOS or whole robot) is not said |
| Do not | Change or replace single files inside a package; use `drmap` for whole packages | D |
| List maps | No command or protocol message. `ls` the maps folder and `readlink -f maps/active` | I (plain Linux; read-only) |
| Protocol (UDP/TCP 30000/30001) | No message lists, saves or switches maps. Related: 2101/1 relocalise at a given pose, 2002/1 localisation OK/lost, 1007/2 pose plus relocalisation state, error `0xA349` "Map Switch Failed" | D |
| Controller app | Firmware notes (V1.2.0.1) mention relocalisation from the app and a fix for "abnormal restart when switching maps", so the app may switch maps itself. No user guide for the app is in `docs/vendor/` | I |
| Routes vs maps | How routes saved on the controller relate to a map, and whether they survive a switch, is not documented (already the runbook's Q3) | unknown |

What this means for the wizard:
- **Map operations need SSH to the NOS.** The protocol can only check the result (localised or lost).
- **"Loading a map onto the controller" = making it the robot's active map** (`drmap apply` + reboot), as far as
  the docs go. Whether the controller then shows it, and keeps its routes, is Q1 and Q2.
- **Re-mapping a floor that already has runs splits that floor's history.** The site build keeps one map per floor
  and leaves out runs on another map until they're aligned (`lib/site.mjs`). The wizard must say so before it starts
  a mapping run on a floor that already has a map in use.

---

## 2. The wizard

Three tabs on the same local page:

| Tab | What it's for |
| :- | :- |
| **Route capture** | The existing wizard, unchanged, plus a "Map in use" line at the top (active map name, its site/floor, localised yes/no) and a link to the Maps tab when it isn't the map this route expects. |
| **Map a floor** (new) | Guided mapping run, ending with the map saved to the library. |
| **Maps** (new) | Every map, on the robot and in the library, with load/switch. |

### 2a. Map a floor: steps

1. **Floor.** Site (picked from `Robot360_Data\sites` or typed) and floor (e.g. `L2`). Map name defaults to
   `<site>-<floor>` (e.g. `office-L2`), so the robot names the folder `office-L2-<date>-<time>`. Letters, digits,
   `-` and `_` only. Tick box "Record the X5 too" (on by default): makes the session as in runbook 6a
   (`--site office --floor L2 --route l2-mapping`).
2. **Checks** (read-only, automatic). Robot answers (1007/2), SSH works, free space on the NOS maps disk, the active map
   now, and whether it's already in the library (if not: **Back it up first**, which is a read-only copy). If this
   floor already has a map, the warning from section 1 and the date of the existing map. Operator ticks: doors open,
   few people, route planned with loops (vendor figure), lidar clear, robot standing still.
3. **Start mapping** (confirm box showing the exact command). Runs `sudo drmap mapping -n <name> -s` and waits for
   "Building map". Option "Make this the active map when done" (on = vendor default, needed for a route run on this
   floor straight after; off adds `-b`). The wizard notes which map was active before.
4. **Walk it** (you, with the controller). Timer, the 50 × 50 m reminder, prompts for the 10 s stand and the sync
   turns if the X5 is recording. The wizard sends nothing to the robot during this step.
5. **Stop mapping** (confirm). `sudo drmap stop_mapping`, waits for the end message; a "Send it again" button for the
   stutter case the vendor describes.
6. **Save** (automatic). Finds the new folder (newest `office-L2-*`), copies it to the library (section 3), checks the
   copy, and if the X5 was recording also puts it in the session's `robot\` folder. Shows the floor plan picture, size,
   cloud point count and the mapping path length.
7. **Accept.** "Use this map for floor L2" (records it as the floor's map in use) or "Keep as a draft". Free-text note.
8. **Next.** If the active map changed: "Switch back to `<previous map>`" (goes to the Maps tab with it chosen), or
   "Route capture on this map".

### 2b. Maps tab

One list of all maps, merged from the robot (`ls` + `readlink`) and the library, newest first, grouped by site and
floor. Per map: name, date, floor plan thumbnail, size, **Active** badge, **On robot** / **In library** /
**Both**, "in use for floor L2" badge, note.

Actions:
- **Back up** (read-only on the robot): copy a robot map into the library. Offered for every map not yet in it.
- **Load for route inspection** (confirm). The box says: from `<active>` to `<chosen>`; floor and site; that the
  robot reboots; that routes on the controller may belong to the old map (until Q2 is answered); that the new map
  must be backed up first (the button does that if needed). Then:
  1. `sudo drmap apply /var/opt/robot/data/maps/<chosen>`
  2. the reboot (Q3)
  3. after the robot is back: `readlink -f maps/active` must equal the chosen map, then the robot check (1007/2,
     2002/1). If localisation is lost: relocalise on the controller app (or RViz as the vendor guide shows); the
     wizard shows the state until it reads OK. The wizard does not relocalise by itself in v1.
- **Put back on the robot** (later, only if Q5 is yes): for a library map that's no longer on the robot, copy its
  vendor zip to the robot and `drmap unpack` it. Not in v1.
- **No delete button**, on either side. Low space on the NOS is shown as a warning for you to handle.

---

## 3. The map library (never overwritten)

```
Robot360_Data\maps\
  index.json                         every map: site, floor, robot name, date, status, on-robot last seen
  log.jsonl                          every robot command the wizard ran: time, command, exit code, output
  office\
    L3\
      floor.json                     map in use for this floor, routes recorded on it (typed), history
      map-20261203-162418\           run 003's map (imported from the session copy, once)
    L2\
      floor.json
      office-L2-20261208-101500\     the robot's folder, byte for byte, hidden .sessions included
        map.json                     ours: site, floor, made by (wizard / imported), copied at, note,
                                     file list with sizes and SHA-256, grid size, origin, cloud point count
        pack.zip                     the vendor zip from drmap pack (only if Q5 is yes)
```

- The folder name is the robot's folder name, which already carries date and time. Two mappings of the same floor
  are two folders.
- Copying: `ssh ... tar -C /var/opt/robot/data/maps -cf - <name>` streamed into `<name>.part\` in the library, then
  checked (every file present, sizes match `ls` on the robot, `occ_grid.yaml` parses, PGM opens, PCD header reads,
  SHA-256 written), then renamed. Same pattern as the pipeline's `%TEMP%\robot360_part`.
- If the folder already exists: compare the file list and hashes. Same = "already backed up", nothing written.
  Different = stop and show it; never write over it.
- `floor.json` changes are versioned (previous kept as `floor.bak.json`, as `issues.json` does).
- Lives in Drive, so the gaming PC and laptop both see it. `Robot360/pipeline/lib/paths.mjs` gets `MAPS`.
- Sessions keep their own `robot\` copy as today; `session.json` `map` names the library folder, which the site
  build already reads.

---

## 4. Safety

- **The wizard never moves the robot.** No nav tasks (1003), no velocity topics, no gait or motion messages. You drive
  the mapping route with the controller.
- **Robot changes only behind a confirm box** that shows the exact command. Clicking confirm is your go-ahead for
  that one command. Commands are a fixed list in code, with names checked against `[A-Za-z0-9_-]` and against the
  maps the robot listed:
  - change the robot: `drmap mapping -n <name> -s [-b]`, `drmap stop_mapping`, `drmap apply <existing map folder>`,
    the reboot (Q3), `drmap pack` (Q5)
  - read-only: `ls`, `readlink`, `df`, `cat occ_grid.yaml`, `tar -c` of one map folder, `drmap -h`
- Never: `rm` of anything, editing files inside a map package, anything about the clock, SSH keys or services.
- Before a switch, the active map is backed up if it isn't already, so there's always a way back.
- Every command and its output goes to `maps\log.jsonl`.
- Works with no internet (the laptop is on the robot Wi-Fi). The SSH library is installed with `npm install` beforehand.

---

## 5. How it's built (once approved and the wizard code is on main)

- `Robot360/pipeline/lib/nos.mjs`: SSH to the NOS (Q4), the command list above, streaming output to the page.
- `Robot360/pipeline/lib/maplib.mjs`: library read/write, copy and check, `index.json`, import of the maps already in
  sessions (run 003's, Monday's level 3).
- `robot360 maps list | backup <name> | import <session> | apply <name>`: the same actions without the wizard, for
  SSH-only days and for tests.
- The two new tabs and the "Map in use" line in the wizard page.
- Tests in the cloud: a fake NOS (a temp folder with map packages and a fake `drmap` that logs its arguments) behind
  the same interface. Checks: names, never-overwrite, copy check catching a truncated file, apply refused for a map
  not on the robot, and no command outside the list. A Playwright pass over both tabs with screenshots.
- First real use: `robot360 maps list` and `drmap -h` on the robot (read-only), then the level-2 mapping run with you.

---

## 6. Questions

- **Q1.** Does the controller app show a list of maps, or a way to switch maps? Or does it always show whatever map is
  active on the robot? (A look through the app's menus answers it.) If it can switch maps itself, the wizard should
  read the result rather than switch.
- **Q2.** Are the routes you save on the controller kept per map? Is the level-3 route still there after the robot
  has switched to the level-2 map and back? (Same as the runbook's Q3.)
- **Q3.** After `drmap apply`, which reboot do you use: power-cycling the whole robot, or a restart of the NOS? May the
  wizard send `sudo reboot` to the NOS after a confirm, or should it tell you to power-cycle and wait?
- **Q4.** For SSH from the wizard, I suggest a Node SSH library that logs in with the vendor password you've
  approved, which changes nothing on the robot. The other way is installing an SSH key on the robot, which changes
  its config. OK with the library?
- **Q5.** May the wizard run `drmap pack` after each mapping run? It writes a zip into the robot's
  `/home/user/Downloads` and gives us the vendor's own restore format (`drmap unpack`). The folder copy is enough for
  our pipeline either way.
- **Q6.** Map with `-s` (no RViz)? Over SSH there's no screen for RViz, so I'd turn it off. Keep it on only if you
  watch the map build in VNC.
- **Q7.** After mapping a new floor, make it the active map straight away (the vendor default; the wizard then offers
  "Switch back"), or keep the old map active (`-b`) until you load the new one?

---

## 7. Update 8 Dec: dropping the controller step

Hafiz would like the wizard to load maps itself, with no step on the controller. As far as the docs go, the map
lives only on the robot (the NOS), and the controller app is a client that shows the robot's active map. If that
holds, "load on the robot" (`drmap apply` + reboot) is all it takes, and the controller shows the new map when it
reconnects. **This is inferred, not documented.** The vendor docs don't cover the controller app at all, and the
wizard has no documented way to drive the app (it's an Android app on the controller).

Check during the level-2 mapping on 9 Dec (watch only, no extra steps):
1. After `drmap stop_mapping` (the new map becomes active), and after any reboot, open the map screen on the
   controller. Does it show level 2 on its own, or did you have to load or import anything in the app? Note each tap.
2. After switching back to level 3: same question, and is the saved level-3 route still there (Q2)?

If the controller picks it up on its own, the Maps tab's "Load for route inspection" replaces the controller step.
If the app needs its own load step, the wizard shows that as a tick box, as it does today for routes.

The capture wizard is now on main (`Robot360/pipeline/wizard/`), with a mapping mode that shows the `drmap` commands
for you to run in your own SSH window. The build will extend that wizard rather than add a separate page.

---

## 8. Update 8 Dec: more routes, a new area, re-mapping a floor

- **Another route on the same floor:** no new map. Save it on the controller and give the session its own route tag
  (`--route l3-east`). The site keeps routes per floor, and runs compare within a route.
- **A new area on the same floor:** the vendor docs have no "extend a map" command. `drmap mapping` always makes a
  whole new map, so the floor is mapped again with the new area included (up to about 50 × 50 m per map). If the floor
  is bigger than that, the extra area becomes its own map with its own floor id (e.g. `L2-east`) until maps can be
  joined.
- **Re-mapping a floor to improve it:** the new map is a new dated folder; the old one stays on the robot and in the
  library. What changes:
  - **Routes.** A new map has its own coordinate frame (it starts where that mapping run started), so stops saved
    on the old map point to the wrong places. Expect to set and save the routes again on the new map (inferred; Q2
    checks how the controller keeps routes).
  - **Site history.** The site build keeps the floor on its oldest run's map and leaves out runs on any other map
    (`lib/site.mjs`). So runs on the new map would not show until the two maps are aligned.
- **Fix to build: map-to-map alignment.** Once per new map: fit the new cloud to the old one (ICP on
  `full_cloud.pcd`, started from 2-3 matching points picked on the two floor plans, as BIM compare does), check it,
  and store the transform in the library (`floor.json`: map, aligned to, x/y/yaw, fit error). The site build then
  moves old-map runs into the floor's current map frame, so compare, issues and reports carry on across the re-map.
  The wizard offers this as the last step after a re-map ("Align to the previous level-2 map").
