---
paths:
  - "Robot360/pipeline/wizard/**"
  - "**/*.cmd"
  - "Robot360/README.txt"
---
# Capture Wizard and the Windows launchers
- The wizard is read-only toward the robot except the approved recordings (`ros2 bag record` and the camera recorders
  on the NOS). Anything else it would change on the robot needs Hafiz's go-ahead first.
- Any laptop with Drive, ffmpeg and this code processes; the capture laptop runs the wizard on the robot Wi-Fi, so
  nothing in a capture step may need internet.
- `.cmd` files must keep CRLF line endings (`.gitattributes`); `Update (git pull).cmd` also switches on the commit check.
- `Robot360/README.txt` is the operator guide: keep it in step with what the wizard shows.
