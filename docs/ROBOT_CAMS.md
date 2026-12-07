# Robot front and rear cameras, recorded on the robot

Tested 7 Dec 2026 on the capture laptop. This replaces the controller's screen recording (controller, ShareMe,
Downloads). Code: `Robot360/pipeline/lib/frontcam.mjs`. Hafiz approved recording on board and deleting the robot
copy once the laptop copy is verified.

## How it works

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

## Session layout

    <session>\frontcam\front_t<launch epoch>_p01.mkv
    <session>\rearcam\rear_t<launch epoch>_p01.mkv
    <session>\robot\cams.json

The file names hold a Unix epoch on purpose. The pipeline's date-in-name parser reads names like
`2026-12-07-16-23-42` as laptop local time, and the robot clock is neither local time nor laptop time.

## Timing

Every frame is stamped with the nos clock when it arrives (`-use_wallclock_as_timestamps 1`):

    robot clock (UTC epoch seconds) = first_frame_epoch + frame pts

`first_frame_epoch` comes from ffmpeg's `start:` line on the robot and is saved in `cams.json`. The on-board pose bag
uses the same nos clock. Never change the robot clock. On 7 Dec it was 95.7 s ahead of the laptop.

Arrival stamps include the network's jitter: on 7 Dec the front frame gaps had an sd of 24 ms (max 144 ms). Frames
that arrive in one burst can share a millisecond, so ffmpeg prints "non monotonically increasing dts" when decoding.
That is harmless: every packet decoded to a frame.

## Measured on 7 Dec (108.6 s run, front + rear together)

| | Front | Rear |
| --- | --- | --- |
| Codec | HEVC Main 800x600 | HEVC 800x600 |
| Frame rate | 29.96 fps | 13.43 fps (irregular, gaps up to 0.44 s) |
| Size | 13.6 MB/min | 6.0 MB/min |
| Copy over robot Wi-Fi | 24.6 MB in 5.6 s | 10.9 MB in 2.7 s |

A 30-minute walk is about 590 MB for both cameras. Test files: `Robot360_Data\tests\2026-12-07_robotcams_sync\`.

## Command line

    node Robot360/pipeline/lib/frontcam.mjs start [front,rear]
    node Robot360/pipeline/lib/frontcam.mjs status
    node Robot360/pipeline/lib/frontcam.mjs stop
    node Robot360/pipeline/lib/frontcam.mjs copy <sessionDir> [--keep]
