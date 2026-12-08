# X5 Wi-Fi turning itself off: options (research, 8 Dec 2026)

> **Archived 8 Dec 2026.** Research only. Option 1 (Bluetooth from the laptop) was chosen and built; how the X5 is
> controlled now is in [HARDWARE.md](../HARDWARE.md).

Research only: nothing here was tried on the X5 or the robot yet. Sources are listed at the end.

**Tried 8 Dec (option 1, capture laptop, X5 firmware A3_1.14.21):** works. `lib/x5ble.py` finds `X5 6K4PBQ` over
Bluetooth, the handshake is echoed, `0x0F` answers in about 1 s (`0a 06 08 00 10 00 50 00` = not recording). `0x22`
switched the hotspot off (200 OK) and `0x21` back on: the hotspot appeared 12 s later **only while the Bluetooth link
was held** (dropped right after sending, it never came up), so the wizard holds the link for the whole Wi-Fi hop.
Check X5 in the wizard, with the X5 Wi-Fi off: Bluetooth state, Wi-Fi on, hop, battery 37 % and card read, 14 s.
The X5 has no Bluetooth battery service (only BE80 and the generic ones), so battery and card come over the Wi-Fi.
Start/stop over Bluetooth not tried yet (no recording was started in this test).

## The problem

The wizard (`Robot360/pipeline/wizard`, `lib/x5wifi.mjs`, `lib/x5osc.mjs`, [X5_OSC.md](../HARDWARE.md)) reaches the X5
only through the camera's own hotspot: the laptop leaves the robot Wi-Fi, joins `X5 6K4PBQ.OSC`, sends an OSC
command and hops back. On firmware A3_1.14.21 the hotspot switches itself off about 2 minutes after the last
client leaves, and the "Always On" Wi-Fi choice is no longer in the menu. So **Check X5** works, but by the time
the route ends **Stop X5** and the Wi-Fi download find no hotspot, and someone has to swipe Wi-Fi on at the camera.

What the sources say about the timer:

- Insta360's manual: in Wi-Fi "Auto" mode the camera drops Wi-Fi after about 2 minutes of inactivity **when it is
  not connected to the Insta360 app**. The note names X3/X4; it matches what we see on the X5 (gone about 2 minutes after the laptop hops back).
- Gallofok/insta360-x5-remote (X5, measured): the Wi-Fi link is tied to the app's **Bluetooth (BLE) session**. It
  is torn down about 120 s after that session ends, and stays up indefinitely while a BLE session with a heartbeat
  is held (15 min, 0 drops). It is not a power-off: BLE stays alive.
- soul667/insta360-x5-toolkit (X5, firmware of Oct 2026, verified): over BLE, command `0x21 OPEN_CAMERA_WIFI`
  makes the hotspot appear, and `0x04`/`0x05` start and stop recording. The stop reply carries the file name.
- Insta360's own Android SDK (supports the X5) has the same functions officially: `bleWakeUp`, `connectBle`,
  `openCameraWiFi`, `closeCameraWiFi`, start/stop capture over BLE.

So the camera expects **a BLE connection to be the "app"**, and BLE can switch the hotspot back on. That is the
key to every good option below.

## Options

| # | Path | Works? | Hardware | Risk | Effort into the wizard |
|---|---|---|---|---|---|
| 1 | **BLE from the laptop, on demand** | Very likely: every command needed is verified on an X5 by soul667 | Laptop Bluetooth (built in on most laptops), Python + `bleak` | Unofficial protocol, could change with firmware | ~1 day incl. a test with the camera |
| 2 | BLE keeper on the robot + X5 joins the robot Wi-Fi | Likely (Gallofok runs exactly this) | Pi, or a USB BT dongle on the GOS | Robot-side change; unofficial; robot AP unknowns | 2-3 days + your go-ahead |
| 3 | Second USB Wi-Fi adapter on the laptop | Partly: no more hops, but the hotspot still dies once the robot walks out of range | 5 GHz USB Wi-Fi adapter (~RM60-100) | Low | ~half a day |
| 4 | USB + official CameraSDK on the GOS | Unproven: USB drops seen 7 Dec | USB-C hub with power pass-through | Robot config change; power on the X5's one USB-C | 3+ days |
| 5 | Official Android SDK app on a phone or the controller | Yes (official, X5 listed) | Spare Android phone | Low (official), but a whole app to build | 3-5 days |
| 6 | Downgrade firmware to 1.4.2 | No download found | none | Brick, warranty, MediaSDK, lost fixes | not recommended |
| 7 | Camera button + card reader | Yes, today | Card reader | None | done (runbook) |
| 8 | Root the camera (SD-card boot hook, in-memory patches) | Yes for the author | none | Modifies the camera; passwordless root shell | not recommended |
| 9 | ESP32 posing as the Insta360 GPS Remote | Yes (several X5 projects) | ESP32 / M5StickC (~RM40) | Low | 1-2 days; no Wi-Fi control, no file names |

### 1. BLE from the laptop, on demand (recommended)

The laptop keeps its single Wi-Fi on the robot and talks to the X5 over Bluetooth instead:

- **Start X5 / Stop X5 over BLE** (`0x04` / `0x05`): about 2-3 s, no Wi-Fi hop at all, so the robot checks never
  pause. The stop reply gives the clip name (`VID_..._00_NNN.insv` in soul667's capture). If a BLE-started clip is
  an `.insv` like a button press, the ".mp4 from Wi-Fi start" issue in X5_OSC.md also goes away (to check).
- **Check X5** over BLE: `0x0F GET_CURRENT_CAPTURE_STATUS` says whether it records. Battery over BLE isn't mapped
  yet, but the X5 has the standard Battery Service (`0x180F`), which any BLE client can read.
- **Download over Wi-Fi**: send `0x21 OPEN_CAMERA_WIFI`, wait about 10 s for `X5 6K4PBQ.OSC` to appear, then the
  existing `withX5()` hop and OSC download. Holding the BLE link during the download keeps the hotspot up.
- If BLE fails, the wizard falls back to today's OSC hop, then to the camera button.

How to build it: a small `Robot360/pipeline/lib/x5ble.py` (Python, `bleak`, which works on Windows 10/11 through
WinRT) with `status | start | stop | wifi-on | hold <s>`, called from the wizard like the other helpers. Protocol:
service `0xBE80`, write `0xBE81`, notify `0xBE82`, frames `[u32 length][type][12-byte header][protobuf]`, `syNceNdinS`
handshake, keep-alive every 2 s (full spec in soul667's `docs/x5-ble-protocol.md`, MIT). About 150 lines.

Hardware: the capture laptop's own Bluetooth. Start and stop happen at the door, where the laptop is, so BLE range
(about 10 m, less through the robot body) is enough.

Risks and unknowns, in the order to test them:
1. Whether the X5 accepts a BLE link from Windows while it is also paired with Hafiz's phone (close the app first).
2. Whether `0x21` works on 1.14.21 (soul667 tested Oct 2026 firmware; ours is the current one).
3. Waking a camera that has gone to standby needs a BLE "wake" advertisement (iBeacon format with the camera's
   6-character code, see the ESP32 projects). Windows may refuse that kind of advertisement. Simplest answer: set
   the X5's Auto Power Off to **Never** while it runs on the power bank. If wake is needed, a ~RM40 ESP32 does it.
4. A firmware update can change the protocol. Don't update the X5 before the demo; keep option 7 as the fallback.

### 2. BLE keeper on the robot + the X5 joins the robot Wi-Fi

Gallofok's setup: a Linux box holds a BLE session (their `x5keeper.sh` on `insta360ctl` + soul667's patches) and
sends `SET_WIFI_CONNECTION_INFO` so the X5 joins an existing network as a client. Here that network would be the
robot Wi-Fi (`CA9B_NO.xxx_5G`, which is 5 GHz, the only band the X5 supports). The laptop would then reach the X5 at
a robot-Wi-Fi address with no hopping, along the whole route, and the files download over the robot Wi-Fi. This is
the best fit for the north star (scheduled runs with no one at the camera).

But: it needs a BLE box riding on the robot (a Pi with power, or a USB Bluetooth dongle on the GOS: a robot change
that needs your go-ahead), the robot Wi-Fi's plaintext password stored in the camera, and checks that the robot's
access point gives the X5 an address and lets the laptop reach it (no client isolation). Download speed over the
robot Wi-Fi is unknown. Do it after the demo, building on option 1's code.

### 3. Second USB Wi-Fi adapter on the laptop

The built-in Wi-Fi stays on the robot, the dongle stays on the X5 hotspot: no more hops and no 10-20 s of lost robot
contact. It does not fix the timer on its own: when the robot walks out of hotspot range the client drops, and 2
minutes later the hotspot is gone. Whether a connected OSC client even counts as "the app" is untested (quick test:
leave a phone joined to the hotspot for 5 minutes). Worth it later as an add-on to option 1, for downloads.

### 4. USB with the official CameraSDK on the GOS

Official and offline (CameraSDK 2.2.4 has aarch64 builds; it does start/stop, file list and download over USB). But
the X5's only USB-C feeds its power bank, the rear USB-C gives 5 V 1.4 A, on 7 Dec the X5 showed up only as mass
storage and dropped every 1-2 s, and the "Android" USB mode is a tap on the camera screen at every plug-in. Installing
on the GOS is a robot change. Paused, as in X5_OSC.md.

### 5. Official Android SDK on a phone or the controller

The licensed Android SDK on the gaming PC (`AndroidSDKDemo`) does everything option 1 does, officially:
`bleWakeUp`, `connectBle`, `openCameraWiFi`, capture over BLE. The cost is building and maintaining an Android app
plus a link back to the wizard. Keep it as the plan B if a firmware update breaks the reverse-engineered protocol.

### 6. Firmware downgrade to 1.4.2

Insta360 only offers the current `Insta360X5FW.bin`; no old builds are published, and no copy of 1.4.2 turned up.
A downgrade may be refused or brick the camera, would void the warranty, could change the files MediaSDK 3.2.0 now
stitches, and we couldn't confirm the old build had an X5 "Always On". Not recommended.

### 7. Camera button + card reader (fallback, works today)

Already in [MONDAY_RUNBOOK.md](MONDAY_RUNBOOK.md): press record on the camera, note the time, copy
`VID_..._00_NNN.insv` + `.lrv` from the card. The wizard's collect step finds the clip by its name time. Keep it as
the fallback whatever we build.

### 8. Rooting the camera

Gallofok gets a root shell through an SD-card boot script and patches the camera's network daemon in memory, to get
the live preview over a LAN. We don't need the live preview, and it changes how the camera runs (with a passwordless
root shell on the network). Not recommended.

### 9. ESP32 posing as the Insta360 GPS Remote

Several X5 projects (M5Stack, ESP32 + Yeelight) let the camera connect to an ESP32 that acts as Insta360's own GPS
remote. It can start/stop recording, power off and wake the camera from standby. It cannot switch Wi-Fi on or report
file names, so it doesn't fix the download. Useful only as the wake helper for option 1, or a hardware record button.

## Recommendation

**Option 1: BLE from the laptop, on demand.** It uses hardware we already have, keeps the wizard's flow and its
OSC code, takes Start/Stop off the Wi-Fi entirely (the robot connection never drops), and switches the hotspot on
only when a download needs it. Every command is verified on an X5 by an MIT-licensed project, and the official SDK
confirms the camera is meant to be driven this way. Option 7 stays the fallback; option 2 is the step after the demo.

First test (with the camera, on the capture laptop, about 1 hour): close the Insta360 app; X5 Wi-Fi off; from Python
`bleak`: scan for `X5 6K4PBQ`, connect, handshake, `0x0F` status, `0x21` and see the SSID appear in
`netsh wlan show networks`, `0x04`/`0x05` for 10 s and note the file name and extension, then leave it 5 minutes and
check it still answers.

## Similar projects found (GitHub)

X5 BLE and Wi-Fi control:
- [Gallofok/insta360-x5-remote](https://github.com/Gallofok/insta360-x5-remote): Pi gateway that wakes the X5 over BLE, keeps it awake with a held BLE session, makes it join your Wi-Fi, then uses OSC; also roots the camera for live preview. The lead.
- [soul667/insta360-x5-toolkit](https://github.com/soul667/insta360-x5-toolkit): reverse-engineered X5 BLE protocol (frames, handshake, keep-alive, start/stop, `OPEN_CAMERA_WIFI`), patches for `insta360ctl`, dual-camera sync, clip fetch over the hotspot. Linux/BlueZ, MIT. The spec option 1 would follow.
- [xaionaro-go/insta360ctl](https://github.com/xaionaro-go/insta360ctl): Go CLI for Insta360 BLE and Wi-Fi control (X3/X4/X5), including `wifi join`; command table incl. `SET_WIFI_CONNECTION_INFO`, `OPEN_CAMERA_WIFI`. Linux only; X5 needs soul667's patches.
- [dalianblue/M5Stack_Insta360](https://github.com/dalianblue/M5Stack_Insta360): M5StickS3 remote for the X5, poses as the GPS remote, wakes the camera with an iBeacon packet.
- [adriannnpv/esp32-insta360-ble-remote](https://github.com/adriannnpv/esp32-insta360-ble-remote): ESP32 bridge from a cheap BLE button to the X5 (GPS-remote emulation, wake when disconnected).
- [ha-harbor-ws/insta360-x5](https://github.com/ha-harbor-ws/insta360-x5): Android app controlling the X5 over OSC on its hotspot (capture, download, delete).
- [ManeeshW/insta360_X5_wifistream](https://github.com/ManeeshW/insta360_X5_wifistream): Python sender/receiver for streaming from an X5 over Wi-Fi (no docs).

Other Insta360 models, same ideas:
- [kermit-r-wood/insta360-sync](https://github.com/kermit-r-wood/insta360-sync): Go tool that joins the camera hotspot (netsh on Windows) and downloads/deletes clips; experimental BLE wake. Tested on X3.
- [TheAngryRaven/insta360-ble-gps-spec](https://github.com/TheAngryRaven/insta360-ble-gps-spec): BLE GPS-remote protocol, confirmed on an X4.
- [SchrodiL/insta360-ble-protocol](https://github.com/SchrodiL/insta360-ble-protocol): GPS remote ↔ camera BLE air-protocol capture notes (nRF52840).
- [mockendon/OpenRemote-for-Insta360](https://github.com/mockendon/OpenRemote-for-Insta360): MIT ESP32 framework for an Insta360 BLE remote.
- [llazzaro/RideSync](https://github.com/llazzaro/RideSync): ESP32 Bluetooth remote + GPS logger for Insta360 (experimental).
- [nicecx/insta360-ai-content-studio](https://github.com/nicecx/insta360-ai-content-studio): GO 3S: record over BLE, fetch over Wi-Fi with `bleak`; the same "BLE to control, Wi-Fi to download" split.
- [sostenes-biz/360send](https://github.com/sostenes-biz/360send): GO 3S to Mac: wakes over Bluetooth, joins the camera Wi-Fi, imports.
- [RigacciOrg/insta360-wifi-api](https://github.com/RigacciOrg/insta360-wifi-api): Python client for the camera's Wi-Fi TCP protocol (port 6666).

Official:
- [Insta360Develop/Insta360_OSC](https://github.com/Insta360Develop/Insta360_OSC): the OSC API the wizard uses.
- [Insta360Develop/Insta360-Developer_Docs](https://github.com/Insta360Develop/Insta360-Developer_Docs): SDK docs. Android SDK: BLE connect, `bleWakeUp`, `openCameraWiFi`, capture (X5 supported). Desktop CameraSDK: USB only, Windows/Linux x86-64/aarch64.

## Sources

- Insta360 manual, X5 connect and Wi-Fi notes: https://onlinemanual.insta360.com/x5/en-us/operating-tutorials/connect/connect-app
  and Auto Power Off: https://onlinemanual.insta360.com/x5/en-us/operating-tutorials/step/auto-sleep
- Gallofok `README.md`, `docs/capabilities.md`, `AGENT_HANDOFF.md`, `gateway/x5keeper.sh` (read 8 Dec).
- soul667 `docs/x5-ble-protocol.md` (read 8 Dec).
- Insta360-Developer_Docs `docs/en/sdk/x-ace-go/android/camera-api.md`, `camera-integration.md` §2.5, §2.6, §8,
  `desktop/guide.md`, `desktop/camera.md` (read 8 Dec).
