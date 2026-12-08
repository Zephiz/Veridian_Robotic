# SDK stitching (phase C): results, 8 Dec 2026

> Design record: the test that made the SDK the stitcher. How `process` finds and runs it now: [HOW_IT_WORKS.md](../HOW_IT_WORKS.md#stitching).

Can the Insta360 MediaSDK replace Studio for stitching? **Yes, on the evidence below.** Tested on the laptop
(`laptop-ndv2kjcb`, GTX 1660 Ti Max-Q 6 GB, driver 565.90), where Studio crashes on 8K exports. The SDK ran without
trouble at 8K.

## Setup

- SDK: `Windows_CameraSDK-2.2.4_MediaSDK-3.2.0.zip` from Drive `Sync_Workspace\Tools\Insta360_SDK\`, inner
  `MediaSDK-3.2.0-...-win64.zip` unzipped to `C:\Users\User\Desktop\Insta360_SDK\MediaSDK-3.2.0-win64\` (laptop).
  On the gaming PC it is under `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\`. Licensed: never commit it.
- How `process` finds it (`lib/stitch.mjs`, first hit wins): `INSTA360_MEDIASDK`; then the unzipped SDK in the shared
  Drive folder `Sync_Workspace\Tools\Insta360_SDK\` (any subfolder with `bin\MediaSDKTest.exe`, run in place; looked for
  under `<home>\My Drive` and each drive letter's `My Drive` and `Shared drives\*`); then `Desktop\Insta360_SDK`; last, a
  still-zipped `MediaSDK-3.2.0-...-win64.zip` (or the package `.zip`) in that Drive folder, unzipped once per PC into
  `%LOCALAPPDATA%\Robot360\Insta360_SDK\` (6 s from the inner zip, 50 s from the package zip on the laptop).
  On 8 Dec the Drive copy's `MediaSDK-...-win64` was still a .zip as seen from the laptop; unzipped there, every PC runs it from Drive.
- No build needed: `bin\MediaSDKTest.exe` is the ready-made command-line stitcher (`-help` prints `SDK version: 3.2.0`).
- X5 support: the headers name the X5 (`ins_common.h`: X5 ND filters, lens guards; `ins_stitcher.h`: "single-file
  dual-track devices (X4/X5/X6 etc.)"), and both X5 files below stitched.
- Defaults that matter: FlowState **on** (as in Studio), direction lock off, stitch fusion off, bitrate = source
  (about 94-100 Mbps whatever the output size).

## Runs

Originals were read in place, and their SHA-256 hashes are the same before and after. Outputs were written to `C:\Robot360_sdk_test\stitch\` (laptop).

| Input | Command (after `MediaSDKTest.exe -inputs <file> -output <out>`) | Time | Size | Decode |
| :- | :- | -: | -: | :- |
| 7 Dec OSC clip `VID_20261207_155613_00_011.mp4` (9.2 s, Wi-Fi start) | `-stitch_type optflow -output_size 7680x3840 -enable_h265_encoder` | 30 s | 111 MB | full decode, 0 errors |
| 7 Dec office route `VID_20261207_111225_00_006.insv` (159.5 s) | same, 8K H.265 | 8.5 min | 1.80 GB | full decode, 0 errors |
| same | `-output_size 5760x2880 -enable_h265_encoder` | 5.9 min | 1.80 GB | full decode, 0 errors |
| same | `-output_size 3840x1920` (H.264) | 4.0 min | 1.78 GB | full decode, 0 errors |
| same | `-output_size 3840x1920 -bitrate 30000000` | 2.7 min | 0.56 GB | full decode, 0 errors |
| same | `-stitch_type template -output_size 3840x1920 -bitrate 30000000` | 4.1 min | 0.56 GB | full decode, 0 errors |

Studio's export of the same route: 8K H.265, 3.58 GB (189 Mbps), 4532 frames (end trimmed). SDK: 4781 frames, the whole recording.
All outputs carry `Spherical Mapping: equirectangular`. The OSC `.mp4` stitches like an `.insv`, which answers the open question in `X5_OSC.md`.
The lighter 4K version only saves space when `-bitrate` is set; without it, 4K is as big as 8K.

## Same results through the pipeline

Four local test sessions (`C:\Robot360_sdk_test\data\sessions\`, `ROBOT360_DATA` pointed there so the Drive
`camera_mount.json` and sites were not touched), all with the same map, on-board bag, `.insv`, LRV and front camera,
differing only in the export:

| | Studio 8K | SDK 8K optflow | SDK 4K optflow 30 Mbps | SDK 4K template 30 Mbps |
| :- | -: | -: | -: | -: |
| Process time | 11.9 min | 12.4 min | 9.9 min | 10.5 min |
| X5 <-> robot sync | -0.809 s, 0.82 deg | -0.809 s, 0.82 deg | -0.809 s, 0.82 deg | -0.809 s, 0.82 deg |
| Export starts at first frame (motion vs LRV) | 0 frames (0.92) | 0 frames (0.95) | 0 frames (0.95) | 0 frames (0.95) |
| Camera height / mount yaw | 1.19 m / -85.08 deg | 1.19 m / -85.08 deg | 1.185 m / -84.73 deg | 1.19 m / -84.88 deg |
| Camera fit score (lower is better) | 1.57 | 1.48 | 1.50 | 1.54 |
| Heading corrected to the map | 3.4 deg rms | 3.1 deg rms | 2.9 deg rms | 2.9 deg rms |
| Front camera offset | 16.65 s | 16.65 s | 16.65 s | 16.65 s |
| Verdict | warn (gyro drift) | warn (gyro drift) | warn (gyro drift + 4K size) | same as 4K |

The gyro-drift warning comes from the X5 gyro and the robot path, so it appears with every export.

## Look

- `compare_0s.jpg`, `compare_60s.jpg`: Studio (top) vs SDK 8K (bottom). Same first frame and same heading. Seams look
  as clean. The horizon levelling differs a little (Studio sits a few degrees lower at the start). The pipeline's camera fit absorbs
  this (table above).
- `detail_60s.jpg`: the exit sign over the door at 60 s: Studio 8K, SDK 8K, SDK 4K optflow and 4K template (both upscaled to match).
  At 8K, Studio and the SDK are equally sharp. Both 4K versions are visibly softer, but the sign is still readable.
  Optflow and template look the same here. Seams near the robot body were not compared closely. Optflow, the SDK default, was faster on this run.
- Evidence copies: Drive `Robot360_Data\tests\2026-12-08_sdk_stitch\`.

## Still to do

- 4K / 24 fps: derive it from the 8 Dec office run's 8K recording once it is in Drive and compare stop stills and the 360 view.
  The pipeline flags an export whose frame rate differs from the `.insv`, so a real 24 fps test needs a 24 fps recording.
- Wired in (8 Dec): `process` stitches by itself when `export\` is empty (`lib/stitch.mjs`). 4K at 30 Mbps is the default
  (Hafiz, 8 Dec: 4K detail is enough for now). Use `--stitch 8k` or session.json `"stitch": "8k"` for full size, and
  `--stitch studio` to wait for a Studio export. A Studio export in `export\` is always used as it is.
