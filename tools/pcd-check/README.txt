PCD MAP CHECKER
===============

Checks a robot map's point cloud (.pcd) and draws it from above, coloured by height, with a scale bar.

  python pcd_check.py                                   opens the window
  python pcd_check.py full_cloud.pcd --report           prints the checks
  python pcd_check.py full_cloud.pcd --save top.png     also saves the picture

Checks: valid header with x/y/z, file complete, NaN/infinite points, mapped area and height range,
stray outlier points, extra fields that hold no data. Reads ascii, binary and binary_compressed PCD.
Standard library only (Python 3.8+). Exit code 1 means a FAIL line.

A packaged PCD_Map_Checker.exe of this script exists outside git. Rebuild it from this file if needed.
It checks files only: it does not export LAS or E57.
