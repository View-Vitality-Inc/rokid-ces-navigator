# CES Navigator progress

## Phase 0 — device check

- Page: `pages/check/index.ink`
- Glasses: not run in this environment. Do not treat the Simulator as proof.
- Studio: not run here.

## Phase 1 — Navigate

- Page: `pages/navigate/index.ink`
- "from Insta360 to Rokid" matches the kit test steps.
- Glasses: not run. Studio: not run.

## Phase 2 — Locate

- Page: `pages/locate/index.ink`
- Brand-name locate first. Camera locate stays off until the glasses camera check stores `ok`.
- Glasses: not run. Studio: not run.

## Phase 3 — Find

- Page: `pages/find/index.ink`
- Temple click or `Enter` opens Navigate. Swipe moves the selection.
- Glasses: not run. Studio: not run.

## Phase 4 — polish

- Empty and error states on Navigate, Locate, and Find.
- `AGENTS.md` states purpose, boundaries, and short spoken style.
- App icon: `agent/assets/icon.png`.
- Motion is not added. The static HUD has not been verified on the glasses.
- Demo workflow to record on the glasses, not recorded here: "Take me to Rokid" → "Face XReal…" → advance steps → "Where am I?" with a brand name, or the camera after the device check → route updates → "Rokid, on your left."
- Local tests: `node test/navcore.test.js` and `npm test`.
- Glasses: not run. Studio GitHub import of `agent/`: not run.
- Stretch items are not started. They wait until Phases 1–4 work on the glasses.
