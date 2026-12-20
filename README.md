# CES Navigator kit (Rokid Glasses)

Everything a coding agent needs to build the CES Navigator AIUI app.

Target AIUI 0.21.1; temple click, double-click, and swipe are the primary controls; voice starts a trip and names a booth.

- `AGENT_PROMPT.md`: paste this into Cursor / Grok Build
- `docs/SPEC.md`: architecture, platform facts, data format, locate pipeline, device checks
- `docs/DESIGN.md`: single-green HUD design system and screen layouts
- `docs/REFRESH.md`: how to re-pull booth data before the show
- `docs/preview_hall_B_route.png`: Central Hall booths with a computed route (Insta360 → Rokid)
- `data/dist/`: CES 2027 booth data, built Dec 20, 2026 (3,053 named booths, 41 halls)
- `lib/navcore.js`: search, routing and landmark directions (no dependencies), tested by `test/navcore.test.js`
- `scripts/`: `pull_floorplan.browser.js` (browser console) and `build_dataset.py`

The AIUI Studio import root is `agent/`. Import that subdirectory from GitHub. Run the tests with `npm test`. They need Node 18 or later.

The data comes from the public CES floor plan (exhibitors.ces.tech, Map Your Show). It is unofficial and for personal use only, so don't republish the raw data.
