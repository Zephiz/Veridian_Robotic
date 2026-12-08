# X5 control over Wi-Fi (OSC)

Tested 7 Dec 2026 from the capture laptop. The X5 starts, stops and lists its files over its own Wi-Fi using the
Open Spherical Camera (OSC) API. It needs no SDK, no USB mode and no build. Code: `Robot360/pipeline/lib/x5osc.mjs`.
In the wizard, the **Start X5** and **Stop X5** buttons are in the record and stop steps.

## Connect

1. On the X5, swipe down, then go to **Settings > Wi-Fi Settings** and switch Wi-Fi on. The screen shows the network
   name and password. Our camera is `X5 6K4PBQ.OSC`. The password is random per camera, not 88888888.
2. Put both in `Robot360/pipeline/wizard/x5.local.json`. That file is git-ignored (`*.local.json`), so never
   commit the password:

       { "ssid": "X5 6K4PBQ.OSC", "password": "<from the camera screen>" }

3. The camera is at `192.168.42.1`. The laptop gets an address like `192.168.42.5`.

The laptop has one Wi-Fi adapter, so it is on either the robot Wi-Fi or the X5 Wi-Fi, never both. The wizard handles
this: it hops to the X5, sends the command, and hops back. Each press takes about 10-20 s (battery check on 7 Dec: 10 s, robot reachable again after), so press it while the robot
stands still. Internet stays up through the Ethernet cable. The X5 switches its Wi-Fi off by itself after a while
(it was gone about 5 minutes after the test), so switch it on again before a run. Ways to fix that: [X5_WIFI_OPTIONS.md](X5_WIFI_OPTIONS.md).

## Calls used (all worked)

Every request sends the headers `Content-Type: application/json;charset=utf-8`, `Accept: application/json` and
`X-XSRF-Protected: 1`. Commands go one at a time.

| What | Request | Answer on 7 Dec |
| --- | --- | --- |
| Camera info | `GET /osc/info` | Insta360 X5, serial IAHYA2506K4PBQ, firmware A3_1.14.21.520, apiLevel [2] |
| State | `POST /osc/state` | battery 0.57, `_cardState` pass |
| Video mode | `camera.setOptions {options:{captureMode:"video"}}` | done |
| Start | `camera.startCapture` | done, in about 1 s |
| Stop | `camera.stopCapture` | done; `results.fileUrls` = `.../DCIM/Camera01/VID_20261207_155613_00_011.mp4` |
| List | `camera.listFiles {fileType, startPosition, entryCount, maxThumbSize:0}` | see the limits below |
| Download | `GET <fileUrl>` (Range works; HEAD answers 401) | 265 Mbit/s |

`camera.getOptions` refused `captureMode`, `fileFormat` and `previewFormat` ("parameter is not supported"). So the
camera's mode can be set but not read back.

## Test result

- 10 s requested. The clip is 9.24 s (277 frames at 29.97 fps): recording starts about 1 s after the start call.
- File name time 15:56:13 = laptop clock 15:56:13 (+08). The X5 clock is right.
- **Files are `.mp4`, not `.insv`.** `VID_20261207_155613_00_011.mp4` (234 MB) holds two HEVC streams at
  3840x3840 (one per lens, as in an .insv) plus AAC audio. `LRV_..._011.lrv` (24.8 MB) is the 1664x832 preview.
  Sizes match the listing exactly. Both decode with no errors (`ffmpeg -v error -f null`).
- Download speed: 234 MB in 7.1 s, about 30 s per GB. A 10-minute run (about 15 GB at this bit rate) takes about
  7-8 minutes over Wi-Fi.
- Copies are in `Robot360_Data\tests\2026-12-07_x5_osc\`. The originals are still on the card.

## Limits and open points

- `listFiles` returns at most 15 entries per call, whatever `entryCount` says. Lists with "all" and "video" come in
  different orders; the new clip only showed under "video". `listAll()` pages through both and merges by name.
  Listed sizes of big .insv files are rounded (5000000000), so check downloads against Content-Length instead.
- The pipeline and the wizard's collect step look for `VID_*_00_*.insv` on the card. A Wi-Fi-started clip is
  `.mp4`. MediaSDK 3.2.0 stitches that .mp4 like an .insv (8 Dec, [SDK_STITCHING.md](SDK_STITCHING.md)); Studio
  is still untested with it.
- X5 Wi-Fi range is short and it drains the battery faster. Fine when the camera and the controller are close.
- For walking runs the controller has to ride on the robot. Neither gos (.104) nor nos (.106) has Wi-Fi. gos (RK3588,
  Ubuntu 20.04, kernel 5.10.198) has the driver for USB dongles with the **Realtek RTL8821CU** chip (USB IDs
  0bda:c811/c820/c821/c82a/c82b/c80c/b820/b82b/8731/8811) and usb_modeswitch. Plugging in a dongle, then adding one
  NetworkManager profile (never-default, so robot traffic stays on Ethernet), is a robot config change and needs
  Hafiz's go-ahead.
- USB from the robot (front USB-C, or the payload-panel port on gos) showed the X5 only as mass storage
  (070a:4027), dropping every 1-2 s. The SDK's Android mode is a picker on USB connect, not a menu item. That route
  is paused.

## Command line

    node Robot360/pipeline/lib/x5osc.mjs info | state | start | stop | list | files [n]
    node Robot360/pipeline/lib/x5osc.mjs test 10 log.jsonl      # record 10 s, stop, show the new files
    node Robot360/pipeline/lib/x5osc.mjs get <file name> <folder> # download one file from the card

These only work while this computer is on the X5 Wi-Fi.

## Deleting a clip (wizard redo, delete option)

`camera.delete` with `fileUrls` (OSC level 2). The OSC spec also accepts the special values `"all"`, `"image"` and
`"video"`, which wipe the card, so `x5osc.deleteClips()` refuses anything that is not 1-4 full camera URLs ending in a
`VID_`/`LRV_` clip name. The wizard deletes only the interrupted attempt's clip and its .lrv (same time and number),
then lists the card again to check they are gone. Not yet tried on the X5 (7 Dec: written at home without the camera).
