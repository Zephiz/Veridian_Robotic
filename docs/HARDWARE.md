# Hardware: the robot, the X5 and the robot cameras

What Robot360 talks to and how. Read-only toward the robot except the two approved recordings (the on-board path
recording and the robot cameras). Robot motion, routes, mapping and map switches stay with the operator.
Never change the robot clock (no NTP, no time-sync messages): every clock offset is measured, never set.

## Robot: DEEP Robotics LYNX M20 Pro

Vendor manuals (markdown and figures): [vendor/](vendor/README.md).

- **Hosts:** AOS (motion); **NOS** `10.21.31.106` (mapping, navigation, ROS 2 Foxy; where Robot360 records);
  **GOS** `10.21.31.104` (user apps); services and camera streams at `10.21.31.103`.
- **Login:** SSH and VNC user `user`, password `'` (a single apostrophe; the vendor default, approved by Hafiz).
  Change the defaults before deploying on a JKR site.
- **Wi-Fi:** `CA9B_NO.xxx_5G`, subnet `10.21.41.0/24`. Neither NOS nor GOS has its own Wi-Fi.
- **Maps:** `/var/opt/robot/data/maps/<name>-<date>-<time>/` on the NOS, up to about 50 x 50 m, with an `active`
  symlink to the one in use (`readlink -f /var/opt/robot/data/maps/active`). A map folder holds `occ_grid.pgm/.yaml`,
  `full_cloud.pcd` and, for a mapping run, the hidden `.sessions/*/poses.txt` (its path).
- **Mapping** (the wizard's Map a floor tab shows these to copy; you run them): `sudo drmap mapping -n <name>`, wait
  for "Building map", walk the route with the controller, `sudo drmap stop_mapping` (repeat if it stutters). The
  new map becomes active. `drmap pack` / `unpack` / `apply` exist; see the vendor user guide chapter 3.
- **Protocol** (development guide chapter 1, used by `robot360 check`): 16-byte header `eb 91 eb 90` + length (LE) +
  message ID, then JSON `{"PatrolDevice":{"Type","Command","Time","Items"}}`, over UDP `10.21.31.103:30000` or TCP
  `:30001`. **1007/2** pose in the map frame (`PosX/Y/Z`, `Roll/Pitch/Yaw`, `Location` 0 = OK, `Confidence`);
  1007/1 navigation task state (logged by the wizard during route runs, `robot\navstate.jsonl`, `lib/navlog.mjs`); 1003/1 go to point (motion: never without Hafiz's go-ahead); heartbeat 100/100.
- **On-board path recording** (wizard Start/Stop all, `lib/bag.mjs` reads it): `ros2 bag record` on the NOS, run as
  root (as `user` the topics list but no data arrives), detached so a Wi-Fi drop can't stop it, into
  `~/robot360_bags/<session>`. Topics: `/LIO_ODOM`, `/ODOM`, `/fibo_fusion_pose_`, `/LOCATION_STATUS`,
  `/LOCATION_STATUS/MATCHING_ERROR`, `/RELOC_STATUS`, `/pose_in_apriltag_corrected`, `/local_path`, `/tf`, `/tf_static`.
  `/ODOM` is the localised pose in the map frame (equal to `/tf` map->base_link). About 20 MB a minute; Start refuses
  under 1 GB free. A set-aside attempt goes to `~/robot360_bags/discarded` and `~/robot360_cams/discarded`.
- **Rear panel:** USB 3.0 Type-C, 4 x 24 V + Ethernet, Ethernet, 72 V; 360 W external in total.

## Insta360 X5

On a mast on the robot, powered by a power bank. The mast was changed to a stiffer one after run 003 (Hafiz 9 Dec):
run 003 (3 Dec, the test fixtures) is the old mast, so judge stabilization, shake and alignment on runs from 9 Dec on
(reference: `2026-12-09_office_l3_route`), not on run 003. Records 8K 360 video (`.insv` from the camera button or Bluetooth,
`.mp4` with two lens streams when started over Wi-Fi) plus an `.lrv` preview. Camera `X5 6K4PBQ`.

How the wizard drives it (`lib/x5ble.py`, `lib/x5ble.mjs`, `lib/x5wifi.mjs`, `lib/x5osc.mjs`):

1. **Bluetooth first** (needs Python 3.12 + `pip install bleak` on the laptop; close the Insta360 phone app, the X5
   takes one Bluetooth client). Start, stop, "is it recording?", battery, and switching the camera's Wi-Fi on. The
   laptop Wi-Fi stays on the robot. One Python process keeps the link with a keep-alive every 2 s and drops it after
   5 idle minutes. Protocol from the MIT-licensed [soul667/insta360-x5-toolkit](https://github.com/soul667/insta360-x5-toolkit) description.
2. **Wi-Fi hop** as the fallback and for downloads: the X5 Wi-Fi is switched on over Bluetooth, the laptop joins it,
   sends OSC commands, and rejoins the robot Wi-Fi (10-20 s a hop; one hop at a time, a lock file in `%TEMP%`).
3. **Card reader** as the last resort: Collect copies the clip from the card. The card is never wiped.

The X5 Wi-Fi turns itself off about 2 minutes after the last Bluetooth session. The options that were weighed are in
[archive/X5_WIFI_OPTIONS.md](archive/X5_WIFI_OPTIONS.md).

**Waking a switched-off X5 (tested 9 Dec 2026, not solved).** A switched-off X5 does not advertise, so nothing can
connect to it. It wakes when its paired **Insta360 Mini Remote** (address `86:17:61:7B:CD:4E`) sends a wake broadcast
on a power-button press. The camera was visible over Bluetooth 12 s after the press. The broadcast is an Apple
iBeacon carrying the camera code. Manufacturer data, company `0x004C`:
`0215 094f5242495409ff0f00 364b34504251 0000 0000 e4 01` (`364b34504251` = "6K4PBQ"). Bluetooth Wakeup is on in the
camera's Settings > General. Insta360 says only an iPhone or the remote can wake X-series cameras, not Android.
The laptop sent the same bytes (WinRT advertisement publisher, status Started) for 30-60 s, five times, once after
pairing the laptop with the X5 in Windows. The X5 stayed off every time. Best guess: the camera only accepts the
wake from the paired remote's address, which Windows cannot send from. The candidate fix is an ESP32 on the laptop's
USB that sends the beacon from the remote's address (not built). The robot cannot send it as it is (checked
read-only 9 Dec): nos and gos have BlueZ and a `wireless-bluetooth` device-tree node, but no Bluetooth device
(`/sys/class/bluetooth` empty, rfkill `bt_default` soft-blocked, no USB adapter). When the X5 is on, it advertises "X5 6K4PBQ"
(`F0:23:AE:13:76:1D`), manufacturer `0x1A2B` `00 NN 0S`, where NN counts down once a second after boot.

### X5 over Wi-Fi (OSC)

Tested 7 Dec 2026 from the capture laptop. The X5 starts, stops and lists its files over its own Wi-Fi using the
Open Spherical Camera (OSC) API. It needs no SDK, no USB mode and no build. Code: `Robot360/pipeline/lib/x5osc.mjs`.
In the wizard this is the fallback and the download path; Bluetooth comes first (above).

#### Connect

1. On the X5, swipe down, then go to **Settings > Wi-Fi Settings** and switch Wi-Fi on. The screen shows the network
   name and password. Our camera is `X5 6K4PBQ.OSC`. The password is random per camera, not 88888888.
2. Put both in `Robot360/pipeline/wizard/x5.local.json`. Other `*.local.json` files are git-ignored; this one is
   committed on purpose (Hafiz, 8 Dec) so the wizard works on every laptop:

       { "ssid": "X5 6K4PBQ.OSC", "password": "<from the camera screen>" }

3. The camera is at `192.168.42.1`. The laptop gets an address like `192.168.42.5`.

The laptop has one Wi-Fi adapter, so it is on either the robot Wi-Fi or the X5 Wi-Fi, never both. The wizard handles
this: it hops to the X5, sends the command, and hops back. Each press takes about 10-20 s (battery check on 7 Dec: 10 s, robot reachable again after), so press it while the robot
stands still. Internet stays up through the Ethernet cable. The X5 switches its Wi-Fi off by itself after a while
(it was gone about 5 minutes after the test), so switch it on again before a run. Since 8 Dec the wizard switches it on over Bluetooth before each hop (above).

#### Calls used (all worked)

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

#### Test result

- 10 s requested. The clip is 9.24 s (277 frames at 29.97 fps): recording starts about 1 s after the start call.
- File name time 15:56:13 = laptop clock 15:56:13 (+08). The X5 clock is right.
- **Files are `.mp4`, not `.insv`.** `VID_20261207_155613_00_011.mp4` (234 MB) holds two HEVC streams at
  3840x3840 (one per lens, as in an .insv) plus AAC audio. `LRV_..._011.lrv` (24.8 MB) is the 1664x832 preview.
  Sizes match the listing exactly. Both decode with no errors (`ffmpeg -v error -f null`).
- Download speed: 234 MB in 7.1 s, about 30 s per GB. A 10-minute run (about 15 GB at this bit rate) takes about
  7-8 minutes over Wi-Fi.
- Copies are in `Robot360_Data\tests\2026-12-07_x5_osc\`. The originals are still on the card.

#### Limits and open points

- `listFiles` returns at most 15 entries per call, whatever `entryCount` says. Lists with "all" and "video" come in
  different orders; the new clip only showed under "video". `listAll()` pages through both and merges by name.
  Listed sizes of big .insv files are rounded (5000000000), so check downloads against Content-Length instead.
- The pipeline and the wizard's collect step look for `VID_*_00_*.insv` on the card. A Wi-Fi-started clip is
  `.mp4`. MediaSDK 3.2.0 stitches that .mp4 like an .insv (8 Dec, [SDK_STITCHING.md](design/SDK_STITCHING.md)); Studio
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

#### Command line

    node Robot360/pipeline/lib/x5osc.mjs info | state | start | stop | list | files [n]
    node Robot360/pipeline/lib/x5osc.mjs test 10 log.jsonl      # record 10 s, stop, show the new files
    node Robot360/pipeline/lib/x5osc.mjs get <file name> <folder> # download one file from the card

These only work while this computer is on the X5 Wi-Fi.

#### Deleting a clip (wizard redo, delete option)

`camera.delete` with `fileUrls` (OSC level 2). The OSC spec also accepts the special values `"all"`, `"image"` and
`"video"`, which wipe the card, so `x5osc.deleteClips()` refuses anything that is not 1-4 full camera URLs ending in a
`VID_`/`LRV_` clip name. The wizard deletes only the interrupted attempt's clip and its .lrv (same time and number),
then lists the card again to check they are gone. Not yet tried on the X5 (7 Dec: written at home without the camera).

## Robot front and rear cameras, recorded on the robot

Tested 7 Dec 2026 on the capture laptop. This replaces the controller's screen recording (controller, ShareMe,
Downloads). Code: `Robot360/pipeline/lib/frontcam.mjs`. Hafiz approved recording on board and deleting the robot
copy once the laptop copy is verified.

### How it works

- The streams come from aos (vendor guide): front `rtsp://10.21.31.103:8554/video1`, rear `.../video2`.
- nos (10.21.31.106) records them. It already has ffmpeg 4.2.7, so nothing is installed. It runs as user `user`, not
  root. Files go to `~/robot360_cams/` on the eMMC (/userdata, 18 GB free), not RAM.
- `start()` uploads a small loop script (`rec.sh`) and starts one detached recorder per camera
  (`setsid nohup`, pid files), so the laptop can lose the robot Wi-Fi. Each recorder runs `ffmpeg -c copy`
  (no re-encode) into Matroska. If a stream stalls for more than 5 s, ffmpeg exits and the loop starts a new part
  (`_p02`, ...).
- `stop()` removes the run flag and sends SIGINT, so ffmpeg closes the file cleanly ("Exiting normally").
- `copy(sessionDir)` copies each closed file, then checks size, md5 and a full decode. It writes
  `robot\cams.json` and deletes the robot copy of each file that passed. Failed files stay on the robot.

### Session layout

    <session>\frontcam\front_t<launch epoch>_p01.mkv
    <session>\rearcam\rear_t<launch epoch>_p01.mkv
    <session>\robot\cams.json

The file names hold a Unix epoch on purpose. The pipeline's date-in-name parser reads names like
`2026-12-07-16-23-42` as laptop local time, and the robot clock is neither local time nor laptop time.

### Timing

Every frame is stamped with the nos clock when it arrives (`-use_wallclock_as_timestamps 1`):

    robot clock (UTC epoch seconds) = first_frame_epoch + frame pts

`first_frame_epoch` comes from ffmpeg's `start:` line on the robot and is saved in `cams.json`. The on-board pose bag
uses the same nos clock. Never change the robot clock. On 7 Dec it was 95.7 s ahead of the laptop.

Arrival stamps include the network's jitter: on 7 Dec the front frame gaps had an sd of 24 ms (max 144 ms). Frames
that arrive in one burst can share a millisecond, so ffmpeg prints "non monotonically increasing dts" when decoding.
That is harmless: every packet decoded to a frame.

#### X5 against the robot clock (test on 7 Dec)

During a robot-camera recording, the X5 was started and stopped over its Wi-Fi with `withX5` (lib/x5wifi.mjs). Its file
`VID_20261207_162940_00_012.mp4` is named 08:29:40 UTC (X5 clock, +08). The start call left the laptop at
08:29:39.79, so the X5 clock agrees with the laptop clock to within about 1 s. That gives:

    robot clock = X5 time + (robot minus laptop)      (95.76 s on 7 Dec, steady over 20 min)

The X5 file name only has whole seconds and recording starts up to about 1 s after the call, so this lines the X5 up
with the robot to about 1 s. For frame-level sync, match motion between the X5 and the front camera, whose frames carry
robot-clock times. Details: `Robot360_Data\tests\2026-12-07_robotcams_x5_sync\sync.json`.

### Measured on 7 Dec (108.6 s run, front + rear together)

| | Front | Rear |
| --- | --- | --- |
| Codec | HEVC Main 800x600 | HEVC 800x600 |
| Frame rate | 29.96 fps | 13.43 fps (irregular, gaps up to 0.44 s) |
| Size | 13.6 MB/min | 6.0 MB/min |
| Copy over robot Wi-Fi | 24.6 MB in 5.6 s | 10.9 MB in 2.7 s |

A 30-minute walk is about 590 MB for both cameras. Test files: `Robot360_Data\tests\2026-12-07_robotcams_sync\`.

### Command line

    node Robot360/pipeline/lib/frontcam.mjs start [front,rear]
    node Robot360/pipeline/lib/frontcam.mjs status
    node Robot360/pipeline/lib/frontcam.mjs stop
    node Robot360/pipeline/lib/frontcam.mjs copy <sessionDir> [--keep]
