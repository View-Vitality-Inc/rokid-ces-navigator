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
