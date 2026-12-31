# Project Notes & Push Procedure

- **Pre-push test gate:** Always run `node tests/run.js` locally and confirm all checks pass before committing or pushing changes.
- **Version sync:** Whenever bumping `GAME.VERSION` in `js/config.js`, also update `APP_VERSION` in `sw.js` and all `?v=` cache-busting query strings in `index.html` and `sw.js` (verified automatically by `tests/sanity.test.js`).
- **Keep tests lightweight:** Prefer compact default output (`node tests/run.js`) unless debugging a specific failure (`node tests/run.js --verbose`), and avoid adding `npm` dependencies unless explicitly requested.
