---
paths:
  - "Robot360/pipeline/process-session.mjs"
  - "Robot360/pipeline/new-session.mjs"
  - "Robot360/pipeline/{site,bim,pcd-to-las,robot360}.mjs"
  - "Robot360/pipeline/lib/**"
  - "Robot360/pipeline/test/**"
  - "tools/**"
---
# Processing pipeline
- `process-session.mjs [session] [--redo ...] [--stitch 4k|8k|studio] [--no-wait]`: steps are cached in
  `<session>/work/steps.json`; outputs land in `<session>/viewer/`. With `export\` empty it stitches the 360 video itself
  with the Insta360 MediaSDK (`lib/stitch.mjs`, 4K at 30 Mbps by default). `MediaSDKTest.exe` comes from
  `INSTA360_MEDIASDK`, else the unzipped SDK in Drive `Sync_Workspace\Tools\Insta360_SDK` (run in place), else
  `Desktop\Insta360_SDK`; a still-zipped Drive copy is unzipped once into `%LOCALAPPDATA%\Robot360\Insta360_SDK`.
  SDK test results: `docs/design/SDK_STITCHING.md`. Original package on the gaming PC:
  `C:\Users\hafee\OneDrive\Desktop\Insta360_SDK\`.
- New session: `node Robot360/pipeline/new-session.mjs <name> [--no-open]` (copies `sessions/_template/`; names starting
  with `_` aren't sessions).
- The X5 gyro clock runs ahead of the video by a different amount each run; `process` measures it (`gyroLag`).
- Interrupted runs once cached empty outputs: outputs are written to `%TEMP%/robot360_part` and moved into place.
  Keep that pattern for any new output.
- 8K H.264 hardware encode isn't possible (4096 px cap): use H.265 for 7680x3840.
- Every encode gets decode-checked (`decodeCheck` in `lib/util.mjs`); a damaged mp4 once passed silently.
- `npm test` also runs `test/smoke-route2.mjs` on a route run (`ROBOT360_FIXTURES_ROUTE2`, else
  `<data folder>/fixtures/route2`).
- Point clouds: `python tools/pcd-check/pcd_check.py <file.pcd> --report`; LAS: `robot360 las <pcd|map|session>`.
- Public 360 dataset (Holo360D, internal testing only) as a session: `tools/public-datasets/README.txt`.
