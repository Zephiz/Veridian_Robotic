PUBLIC DATASET TEST
===================

Tries the Robot360 viewer on someone else's site and capture rig: Holo360D (ECCV 2026), indoor scenes walked with a
hand-held 360 camera plus a lidar scanner, 3 frames a second, every frame with a pose and a lidar depth map.
https://huggingface.co/datasets/ouou123/Holo360D   Licence CC BY-NC 4.0: internal testing only, never in client material.
The data is not in git (no large media): keep it in Robot360_Data or a scratch folder.

  holo360d-fetch.mjs        downloads only what we need from one scene's zip with range requests (frames, poses, every
                            8th depth map; ~520 MB for Indoor_016 instead of 7.6 GB), CRC-checked, as two stored zips
                              node tools/public-datasets/holo360d-fetch.mjs --scene test/Indoor_016 --out <folder>
  holo360d-to-session.mjs   scene zip(s) or folder -> <session>/viewer (video, floor plan, cloud, LAS, track.js)
                              node tools/public-datasets/holo360d-to-session.mjs <zips...> --out <session>
                            Works out the image / pose convention from the depth maps, levels the tilted hand-held
                            frames (the viewer assumes a level camera, like the X5 on the robot), keeps the dataset's
                            own frame rate (3 fps) and writes the camera height per frame (camZ).
  test-synthetic.mjs        self-test without the dataset: renders a small tilted hand-held walk in a room, converts
                            it and checks floor, ceiling, path and levelling against the truth (7 checks, ~40 s)
  viewer-check.mjs          browser check of the viewer on ANY converted session (times are shares of the run,
                            expected values from the session's own data; 17 checks)
                              node Robot360/pipeline/viewer-template/serve.mjs --session <session>
                              node tools/public-datasets/viewer-check.mjs http://127.0.0.1:8360/ --shots <folder>
  lib.mjs                   stored-zip and OpenEXR readers (no dependencies)

Results on Indoor_016 (2026-12-05): converter 4.4 min; 455 video frames (151.7 s), 859k-point cloud, viewer-check 17/17.
