---
name: check-viewer
description: Show screenshot evidence that a viewer or site-viewer change works, on the run 003 test fixtures, with the repo's Playwright browser checks. Use after changing anything in viewer-template/, site-viewer/ or bim.js, before saying it's done.
argument-hint: "[viewer|measure|site|bim|all] [what to look at]"
---
Prove a viewer change on test data, the same way every time. Scope: $ARGUMENTS (default `viewer`).

1. **Fixtures.** Use `ROBOT360_FIXTURES` if set. Otherwise use `<data folder>/fixtures/run003`, or, in the cloud,
   run /get-fixtures first. Call that folder `$F`. Use a scratch folder outside the repo and outside Drive, for
   example `/tmp/r360_scratch` or `%TEMP%\r360_scratch`, called `$S`. Never run these checks on a real session in
   `Robot360_Data/sessions`, because they write notes, rooms and measurements.
2. **Build the test viewer.** Run `node Robot360/pipeline/test/viewer-run003.mjs $F $S`. It takes about 10 s and ends with `preview: ...`.
3. **Serve it in the background:** `node Robot360/pipeline/viewer-template/serve.mjs --session $S`, started with
   `run_in_background`, then wait until `http://127.0.0.1:8360/` answers. The port can move up if 8360 is taken, so
   read the printed URL.
4. **Run the checks for the scope**, each with `--shots $S/shots`:
   - `viewer`: `node Robot360/pipeline/test/viewer-browser.mjs <url> --shots ...` (38 checks, about 30 s)
   - `measure`: `node Robot360/pipeline/test/measure-check.cjs <url> $S/shots` and
     `node Robot360/pipeline/test/measure-drag-check.mjs <url> --shots ...`
   - `bim`: first `node Robot360/pipeline/test/bim-run003.mjs $F $S`, then
     `node Robot360/pipeline/test/bim-browser.mjs <url> --truth $S/bim_truth_align.json --shots ...`
   - `site`: run `node Robot360/pipeline/test/site-synthetic.mjs $F $S/data --notes <run003 annotations.json>` (the
     check "imported issues listed" needs those notes; a copy is in the project files `site-viewer/office/run003_notes/`), then
     `ROBOT360_DATA=$S/data node Robot360/pipeline/robot360.mjs site build hallway-test`, serve it with
     `ROBOT360_DATA=$S/data node Robot360/pipeline/robot360.mjs view --site hallway-test` (port 8370), then run
     `node Robot360/pipeline/test/site-browser.mjs <url> --shots ...`
   - Always: `node Robot360/pipeline/test/viewer-shot.mjs <url> --shots $S/shots --tablet --cloud --phone`. It is
     read-only and takes plain evidence shots at 10/50/90% of the run, plus tablet, phone (upright and on its side,
     layout checked) and point cloud views.
5. **Look at the screenshots** that show the thing you changed. Open 2 or 3 with Read; if the change is visible, a
   passing check isn't enough on its own. If a check fails, fix it and rerun only that check.
6. **Report.** Give the commands, the `N/N` or `all N checks passed` lines, and the screenshots that show the change.
   In a project thread, copy them to `/mnt/project-files/<topic>/` and attach them. Add a line to the HANDOFF.md
   entry, for example "`viewer-browser.mjs` 38/38".
7. **Stop the server** you started.

If a check fails on main without your change (check with `git stash`), say so rather than fixing unrelated code in
the same PR.
