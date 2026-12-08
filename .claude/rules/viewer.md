---
paths:
  - "Robot360/pipeline/viewer-template/**"
  - "Robot360/pipeline/site-viewer/**"
  - "Robot360/pipeline/test/*browser*"
  - "Robot360/pipeline/test/measure*"
  - "Robot360/pipeline/test/{site-synthetic,bim-run003,viewer-run003}.mjs"
  - "Robot360/brand/**"
---
# Viewer and site viewer
- Evidence for viewer work is a screenshot (Playwright) on a fixture session: `test/viewer-run003.mjs` builds a scratch
  viewer, then `viewer-template/serve.mjs --session <scratch>`. Browser checks: `test/viewer-browser.mjs`,
  `test/site-browser.mjs` (after `test/site-synthetic.mjs`), `test/bim-browser.mjs`, `test/measure-check.cjs`,
  `test/measure-drag-check.mjs`; each file's first lines say how to start it. Check desktop and tablet sizes.
- Note authors are typed by the user, never filled in.
- Sites: sessions join via `site`/`floor`/`route` in session.json; rebuild with `robot360 site build <site>`
  (`site-viewer/README.txt`). BIM compare: `robot360 bim import <model.ifc> --site <s> --floor <f>` (needs
  `npm install`; `docs/design/BIM_COMPARE_PLAN.md`).
- Logo (stand-in): `Robot360/brand/`, made by `tools/brand/make_logo.py`.
