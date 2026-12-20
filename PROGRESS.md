# CES Navigator progress

## Phase 0 — device check

- Page: `pages/check/index.ink`
- OPFS probe now calls `removeEntry(name, { recursive: false })` and writes a Blob, matching the AIUI OPFS docs.
- Glasses: not run in this environment. Do not treat the Simulator as proof.
- Studio: OPFS fix is in code. Re-run the check page in the simulator. Camera still needs a real webcam or glasses.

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

## Phase 5 — Studio exercise path

- Voice `schema.data` routing is unchanged. Pages still read `destination`, `from`, `brand`, and `query` in `onLoad`.
- Opening Navigate, Locate, or Find with no arguments now shows a temple picker and a typed input so the Studio page list can exercise the features.
- Navigate asks for a start booth when `from` and stored `here` are both missing.
- Studio retest of `b9ee693`: check, Locate picker, and Find picker passed. Navigate start-booth click did not start the route. Console showed a QuickJS exception and the 2000 ms script timeout.
- Locate already loads hall B, so hall decode is not the failure. A* for Insta360 to Rokid is cheap. The start-booth click timed out because Navigate ran four full exhibitor searches in one synchronous job before the first yield.
- Studio retest of `f1c45c5`: the first Rokid click stayed on Pick a booth and hit the 2000 ms timeout. That click only locates Rokid and loads the hall. `f1c45c5` changed that locate path with bigram precompute and a search cache. Those search changes are reverted. Navigate still yields between the later start-booth searches so the Insta360 click can finish.
- One temple click counts as one confirm. Swipe moves the picker on key down or key up.
- Studio retest of `9026047`: Navigate Insta360 to Rokid showed the first step and a later click advanced. The step counter at the top right showed only `2/`.
- Studio retest of `2802151` stayed on Routing after the Insta360 click and timed out, twice. Diff against `9026047`: trip, navcore, session, and the Navigate script were identical. Navigate page and styles differed only in the counter placement. Locate and Find descriptions had also changed. The Navigate page, styles, and those descriptions are restored to `9026047`. After the route finishes, `showStep` writes the count into the verb and leaves the right-side counter empty.
- Studio retest of `a6273b0` after reload: Navigate showed `FACE 1/5` then `TURN RIGHT 2/5`. Locate Insta360 and Find Rokid passed. Device check storage and OPFS ok, camera fail with no webcam, model ok. The model line clipped at the right edge. The displayed model text is now clipped to 42 characters, and the check line is width 100%.
- Studio voice on Locate typed `I'm at insta 360`. Send turned red, the typed text stayed in the box, logs stayed empty, and the page stayed on Say the brand. Locate, Find, and Navigate now start `SpeechRecognition` from a page click or `onVoiceWakeup`, and a final transcript is used as the booth, brand, or search. `RECORD_AUDIO` is declared because `SpeechRecognition.start()` requests the microphone. Schema `onLoad` routing and the temple pickers stay in place. This is not a Studio voice result.
- Glasses: not run. Do not treat this note as simulator success.
