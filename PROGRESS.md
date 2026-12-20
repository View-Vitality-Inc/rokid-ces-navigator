# CES Navigator progress

## Phase 0 — device check

- Agent root: `agent/`
- Default page: `pages/check/index.ink`
- Checks: `navigator.versions.ink`, voice-open arguments, `LanguageModel` with one test image, telephoto capture timing, 1 MB `localStorage` and OPFS
- Local tests: `node test/navcore.test.js`, `node test/device-check.test.js`, `node test/agent-structure.test.js`
- Glasses: not run in this environment. Do not treat the Simulator as proof.
- Studio: not run here.
- Next: Phase 1 Navigate, only after Phase 0 is reported. Camera locate stays off until the glasses camera check passes.
