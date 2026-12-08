# Floor mapping wizard (Map a floor)

Status, 8 Dec 2026 (evening): **built, not yet used on the robot.** The Capture Wizard's Map a floor tab now works like
route capture, the map library and map-to-map alignment exist (`lib/maplib.mjs`, `robot360 maps`), and the questions
left are the ones only the level 2 mapping with Hafiz can answer (section 6). First written 7 Dec as a plan (PR 19);
this version replaces it: what route capture taught us is in, what no longer applies is out (section 7).

Hafiz's ask: a wizard for mapping floors next to route capture. Every map is kept as its own dated copy and never
overwritten, a saved map can be used for route inspection, and a floor mapped again carries its history over.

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
| Routes vs maps | How routes saved on the controller relate to a map, and whether they survive a switch, is not documented (Q2 below) | unknown |

What this means for the wizard:
- **Map commands need SSH to the NOS**, and `drmap mapping` / `stop_mapping` / `apply` change the robot. They stay
  with the operator (copyable commands in the wizard, run in their own SSH window) until the level 2 mapping shows how
  they behave over SSH (Q8). The wizard itself only reads the robot's map list (`ls`, `readlink`) and copies maps.
- **"Loading a map for route inspection" = making it the robot's active map** (`drmap apply` + reboot), as far as the
  docs go. Whether the controller then shows it and keeps its routes is Q1 and Q2.
- **A re-mapped floor has a new coordinate frame** (a map starts where its mapping run started), so routes saved on the
  old map point to the wrong places and old runs need the two maps lined up (section 5).

---

## 2. The Map a floor tab (as built)

| Step | What happens |
| :- | :- |
| 1. Which floor? | Site and floor, typed or picked. Lists that floor's maps in the library and which one route runs use. If the floor has one, a warning: a re-map makes a new map beside it, routes must be saved again on the controller, and the old map is lined up afterwards. **Maps on the robot** lists the robot's map folders and the active one (read-only). |
| 2. Record the mapping run | One step, like Record the run: Check robot, Check X5; **Start all recording** = robot front and rear cameras + X5 (no path recording: the map's `.sessions/*/poses.txt` is the path, and processing uses it); the commands `ssh user@10.21.31.106`, `sudo drmap mapping -n <site>-<floor>`, `sudo drmap stop_mapping` to copy, with ticks (Building map / route walked with the end turn / mapping stopped); **Stop all recording**; start over (delete or set aside this attempt's cameras and X5 clip; a half-made map stays on the robot); one part at a time; the connection watch and the guards of route capture (session not today, robot check missing / failed / old, X5 not reached or under 25%). |
| 3. Collect the files | As on a route run, but the map copied is the newest robot folder named `<site>-<floor>-*`, whether or not it was made active, and only once `occ_grid.yaml`, `occ_grid.pgm` and `full_cloud.pcd` are there (mapping stopped). No path recording is asked for. As soon as the map is in the session it is saved in the library by itself. |
| 4. Save the map | The library result (saved / already there / refused, with why), the map's size, points and mapping path length, its floor plan. **Use this map for <floor>** (the first map of a floor is used by itself). After a re-map: **Line them up** (older map into this one, about a minute in the background), the overlay picture and the fit numbers, **accept**. |
| 5. Stitch, 6. Process and view | Shared with route capture. Processing a mapping session takes the path from the map, as for run 003. |

Route capture uses the library too: the map a floor's route runs expect comes from `floor.json` (in Drive, so every
laptop agrees) and falls back to what the laptop remembered. Check robot flags a different active map and says how
to load the right one (`sudo drmap apply ...` + restart, by the operator) or to make the new map the floor's map.

## 3. The map library (as built)

```
Robot360_Data\maps\
  <site>\<floor>\
    floor.json                       map in use for route runs, every map (robot date, session), alignments, history
    floor.bak.json                   floor.json before the last change
    <site>-<floor>-<date>-<time>\    the robot's folder, every file including .sessions, plus our map.json:
                                     site, floor, session, made by, grid size, point count, mapping path length,
                                     every file's size and SHA-256
    align_<old>__<new>.png           overlay of the last alignment of <old> into <new>
```

- Saving (`saveMap`): the folder is checked first (yaml and pgm open, the point cloud has all the points its header
  says, the mapping path is there), copied to `<name>.part`, compared file by file (size + SHA-256) with the source,
  then renamed. Already there with the same files: nothing written. Different files under the same name: refused,
  never written over. A broken source or copy: nothing kept.
- `robot360 maps list | save <session|folder> | import | use | align | accept`: the same without the wizard.
  `import` saves the map of every session that names a site and floor (run 003's, the 8 Dec route runs'), oldest
  first, so the first map of each floor becomes its map in use.
- Not built from the 7 Dec plan: `index.json` (the folders and `floor.json` are the index), `log.jsonl` of robot
  commands (the wizard runs none), `drmap pack` zips (Q5), a delete button (never).

## 4. Safety

- The wizard never moves the robot and never runs `drmap`: mapping, stopping and loading maps stay with the operator.
- Toward the robot it only adds read-only `ls` / `readlink` / `test -s` and copies a map folder, as Collect did before.
- The library never deletes or overwrites; `floor.json` changes keep a backup and a history line.
- Nothing touches the robot clock.

## 5. Re-mapping a floor and lining maps up

- **Another route on the same floor:** no new map. Save it on the controller and give the session its own route.
- **A new area:** `drmap mapping` always makes a whole new map, so the floor is mapped again with the new area (up to
  about 50 x 50 m per map); a bigger floor gets a second floor id (e.g. `L2-east`) until maps can be joined.
- **Re-mapping to improve it:** the new map is a new dated folder; the old one stays on the robot and in the library.
  Routes are saved again on the controller on the new map (inferred; Q2 checks).
- **Alignment (built):** `fitMaps` takes the walls (occupied cells) of both floor plans, turns the older map in 2 deg
  steps and finds the best shift for each turn by FFT cross-correlation on a 0.2 m grid, refines the best six with ICP
  on 5-10 cm wall points, and keeps the one with the most walls on walls. It reports the share of the old map's walls
  within 10 cm of the new map's, and says when a clearly different placement fits almost as well (long repeating
  corridors). Only an accepted alignment counts; the overlay is for a person to check. Synthetic test (a floor turned
  37 deg and moved, one room gone, one new): found within 0.02 deg and 3 cm, 97% walls on walls, 9 s.
- **Not built yet:** the site build using an accepted alignment. Today `lib/site.mjs` keeps a floor on its oldest
  run's map and leaves runs on another map out. Next: move those runs' stops into the floor's frame with
  `alignFor()` and teach the site viewer to draw and link them. Also not yet tried on real maps (two office L3 maps
  would do).

## 6. Questions (for the level 2 mapping on 9 Dec)

Answered: Q4 (SSH: the wizard already uses the system ssh with the approved vendor password; no key installed).
Overtaken: Q6 (`-s`, no RViz) and Q7 (`-b`) are the operator's choice while they run the commands themselves; the
wizard copies the map whichever is active.

Watch during the mapping, no extra steps:
- **Q1.** After `drmap stop_mapping` (and after any reboot), does the controller's map screen show level 2 by itself,
  or did you load or import anything in the app? Note each tap.
- **Q2.** After switching back to level 3: is the saved level-3 route still there?
- **Q3.** After `drmap apply`, which restart did you use (power-cycle, or `sudo reboot` on the NOS)?
- **Q5.** Worth running `drmap pack` after each mapping (vendor zip in `/home/user/Downloads`)? The folder copy is
  enough for our pipeline.
- **Q8 (new).** Does `drmap mapping` keep running if its SSH window closes, and how long does `stop_mapping` take to
  write the map? If it survives a closed window, the wizard can run Start and Stop mapping itself behind a confirm box.

## 7. What changed from the 7 Dec plan

Removed: the separate Maps tab and wizard-run `drmap apply` / reboot (stays with the operator until Q1-Q3 are
answered); the 10 s and 5 s stand-stills and the stand-still timer (processing measures the gyro lag from the run's
own turns; the end turn stays because a mapping walk is smooth); the controller's ShareMe front-camera video (the
robot records its own front and rear cameras); the separate Start / Walk / Stop steps (one Record step); the
"comes once the plan is agreed" note.

Brought over from route capture: Start / Stop all recording, start over, one part at a time, connection watch and
guards; Collect in the background with the map saved by itself; Try this hints for map problems; data in Drive (the
library and the floor's map in use, not the laptop's memory); site / floor typed or picked; the warning before
re-mapping a floor that has runs.
