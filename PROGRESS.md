# CES Navigator progress

## Phase 0 — device check

- Agent root: `agent/`
- Page: `pages/check/index.ink`
- Glasses: not run in this environment. Do not treat the Simulator as proof.
- Studio: not run here.

## Phase 1 — Navigate

- Default page: `pages/navigate/index.ink`
- Trip planning reuses `lib/navcore.js`. "from Insta360 to Rokid" matches the kit test steps.
- Temple click / `Enter` / `ArrowDown` advance. Double-click path / `Backspace` / `ArrowUp` go back.
- Speech uses `synthesize` plus `SpeechAudioPlayer`, with a timed gate fallback.
- Mini-map is north-up Canvas, redrawn on step change.
- Local tests: `npm test`
- Glasses: not run. Studio: not run.
- Next: Phase 2 Locate, brand name first. Camera locate stays off until the glasses camera check passes.

## Phase 2 — Locate

- Page: `pages/locate/index.ink`
- Brand-name locate comes first. "insta 360" resolves to Insta360. Hisense resolves to Central Hall 27300.
- Camera locate runs only after the Phase 0 camera check stores an `ok` result.
- Low-confidence matches show choices. A match sets `here` and opens Navigate when a target is stored.
- Glasses: not run. Studio: not run. Camera locate was not proven on device.
- Next: Phase 3 Find.

## Phase 3 — Find

- Page: `pages/find/index.ink`
- Search returns up to 5 booths. Temple click or `Enter` opens Navigate. Swipe moves the selection.
- Local tests cover Rokid → Central Hall 20821.
- Glasses: not run. Studio: not run.
- Next: Phase 4 polish. Motion stays off until the static HUD works on the glasses.
