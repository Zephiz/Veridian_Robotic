---
name: feedback
description: Read the open items people sent with the Feedback button (viewer, site viewer, wizard), then fix, improve or explain each one and answer it. Use at the start of a session and before or after a git push to see what is waiting, or when asked to go through feedback.
argument-hint: "[list | <item id> | all]"
---
Go through the Feedback items ($ARGUMENTS, default: every open one). Check them at the start of a session and around
every `git push` (CLAUDE.md; the `push-feedback` hook prints them after a push when the data folder is here), and tell
Hafiz how many are waiting. They are in `Legacy/Robot360_Data/feedback/` on Google
Drive: `<id>.json` (the note, kind, optional typed name, and the context: page, run, video time, mode 360 / Cloud /
BIM, view direction, a `#view=` link back to that view, browser, window size, the marked region, the code commit),
`<id>.jpg` (the marked part of the screen), `<id>.a1.jpg`... (snips kept with + on other pages, or pictures attached
from their device; listed in `attachments`, `pictures` says which page each snip came from; look at them too), and
`<id>.reply.json` once answered. People can edit or delete their own items from Sent earlier: an edited item has
`edited`, the earlier versions are in `feedback/history/`, deleted ones in `feedback/deleted/`; an item edited after
its answer counts as open again. Never change or delete the item or
its picture; never commit the pictures.

1. **Read the open items.**
   - On a computer with Drive and this code: `node Robot360/pipeline/robot360.mjs feedback` (open items, newest
     first), then `robot360 feedback show <id>` for each. Open the picture path it prints with Read.
   - In a cloud thread: read `C:\Users\hafee\My Drive\Sync_Workspace\Legacy\Robot360_Data\feedback` on Hafiz's computer
     (`device_list_dir`, then stage the `.json` and `.jpg` files; the Sync_Workspace folder is approved), or find the
     `feedback` folder under `Legacy/Robot360_Data` with the Google Drive connector. An item is open when it has no
     `<id>.reply.json`, or that file says `"status": "open"`. If neither can be reached, say so in one line and stop.
2. **Add it to the backlog.** Every item not listed yet gets a line under "From Feedback" in `docs/BACKLOG.md`
   (Hafiz 9 Dec): its id, when it was sent (local time from `context.localTime`), the page, and the note quoted with
   what it asks. Strike the line through (`~~...~~`, plus the answer and PR) once the item is answered.
3. **Understand each one.** Look at the picture and the context. The `link` reopens the exact moment and view;
   `server.code.commit` says which code it was sent from (it may already be fixed on main). Check `docs/BACKLOG.md`
   and `docs/STATUS.md` for the same request.
4. **Decide, one answer per item** (`robot360 feedback statuses` lists them):
   - `fixed`: it was wrong and is fixed (say how, and the PR).
   - `improved`: it worked but now works better.
   - `explained`: it works as meant; say why the view looks like that.
   - `duplicate`: the feature already exists; say where it is.
   - `hard-to-find`: it exists but was not where they looked; move it or make it easier to find, or say where it is.
   - `minimal`: a minimal working version covers it for now; the fuller request is kept (add it to `docs/BACKLOG.md`).
   - `too-big`: too large to build straight away; plan it separately (BACKLOG or a design note) and say where.
   Small fixes and improvements go into one PR, like any other change, with the item ids in the PR text. Anything
   that changes how the workflow is operated, or is big, goes to Hafiz first as a numbered question.
5. **Answer each item** once its change is merged (or straight away for explained / duplicate / hard-to-find /
   too-big). The reply is shown to the person under "Sent earlier", so write it for them in plain words.
   - With the code: `robot360 feedback answer <id> <status> "<reply>" --by "PR 52"`.
   - In a cloud thread without the CLI: create `<id>.reply.json` in the same folder (a new file; never edit the item):
     `{ "version": 1, "status": "<status>", "reply": "<reply>", "by": "PR 52", "at": "<ISO time>" }`.
   - Reopen if needed: `robot360 feedback reopen <id> "why"`.
6. **Report**: per item, the id, the answer and the PR. Add a dated line to `HANDOFF.md` when you changed code.
