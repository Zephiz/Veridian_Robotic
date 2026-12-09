# Steady view and 360 stabilization (tests, 9 Dec 2026)

Hafiz asked whether the 360 viewer needs stabilization: the view shakes on turns and seems to bob while the robot walks.
Each option was tested on the latest run (`2026-12-09_office_l3_route`, new stiffer mast, SDK 4K stitch, 24 fps), 17.5-52.5 s
with three turns. Run 003 is the old mast and a Studio stitch: not used for numbers (see HARDWARE.md).

## How it was measured

- What the picture itself does: frame-to-frame rotation of the 360 video from tracked features, with the travel direction
  from the track so walking forward isn't read as turning (scratch Python, not in the repo).
- What the viewer shows: a 90 x 60 deg view rendered for each way of pointing it, and the frame-to-frame image shift
  measured by phase correlation. "Walking rhythm" = the 0.8-6 Hz band (steps); "all" = everything faster than ~0.5 s.

## Results (degrees rms on screen, looking ahead)

| | sideways, walking rhythm | up/down, walking rhythm | sideways, all |
|---|---|---|---|
| Now: view follows the robot's nose | 0.59 | 0.15 | 2.26 |
| Steady view (shipped) | 0.22 | 0.08 | 0.78 |
| The stitched picture itself, held still | 0.18 | 0.12 | 0.35 |

- **FlowState already stabilizes the picture.** Its own rotation shake is 0.18 deg; the tilt (pitch / roll) wobble left
  is 0.13 deg. The SDK stitch holds the picture still in the building when the robot turns (turnShare 0.005).
- **The shake came from the viewer.** Follow turned the view with the robot's nose every frame, and the track's camera
  direction (heading + robot-forward) wobbles about 0.7 deg per step where the picture moves 0.18.
- **Bob is small.** Up/down at the walking rhythm is 0.1-0.2 deg (under 1 cm at 3 m). The robot's recorded height
  (/ODOM, 10 Hz, 0.8 cm rms fast part) does not match the picture's up/down movement (correlation about 0), so it can't
  drive a correction. Lidar re-projection from a smoothed path was therefore not built (days of work for little).

## What Steady view does (index.html, Display menu, on by default)

- Follow: the view follows the robot heading smoothed over 1.5 s (Gaussian), not each step.
- The camera direction used for pointing the view is smoothed over 2 s when the picture holds still in the building
  (turnShare < 0.5, measured per run from the turns); otherwise (Studio-style stitch that turns with the robot) the
  exact per-frame direction is kept and only the heading is smoothed.
- Only where the view points changes. Clicks, notes and measuring use the exact per-frame camera (camAt); plan
  directions (links, Look at) land exactly. Switching keeps the view where it is.
- Check: `test/steady-browser.mjs` (7).

## Open

- ~~The track's camera direction wobbles ~0.7 deg per step against the picture.~~ Done 9 Dec in processing
  (`lib/track.mjs` steadyCameraDirection, before the edge alignment): when the stitch holds the picture still in the
  building (turnShare < 0.5, measured per run) the camera direction K = robot-forward + heading is smoothed over 1 s;
  a stitch that turns the picture with the robot is left as it is. On the 9 Dec office run, against the building edges
  frame by frame (3 stretches), the error at the walking rhythm went 0.67 / 0.31 / 1.11 -> 0.39 / 0.14 / 0.74 deg and
  the fast (under 1 s) error 0.91 / 0.55 / 1.50 -> 0.51 / 0.25 / 1.27 deg. 360 clicks and notes use it, so they move
  less with each step. On fast turns the track's direction is further off (the gyro heading and robot-forward don't
  turn together): on 900 measured frames, where the smoothing moves it 4 deg or more (9 frames, turning ~25 deg/s) the
  error against the edges went 5.1 -> 0.8 deg median, 2-4 deg (45 frames) 2.5 -> 0.9, 1-2 deg (118) 2.0 -> 1.1, under
  1 deg (728) 0.50 -> 0.47. Takes effect when a run is processed again. Test: `test/camdir-synthetic.mjs` (8).
