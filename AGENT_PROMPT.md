# Prompt for the coding agent (Cursor / Grok Build)

Copy everything below the line into the agent.

---

You are building **CES Navigator**, an AIUI agent for **Rokid Glasses (first-gen, single-green display, AIUI runtime 0.21.1)**. Glasses engine confirmed on device: `0.21.1-RC-20261207-115832`. It helps a person on the CES 2027 show floor work out where they are and get to any exhibitor's booth. Voice starts a trip and names a booth. Temple click, double-click, and swipe are the primary controls. This is a second hackathon entry with a hard deadline of **Sun Dec 20, 8:59 PM PT**. The required demo is a 1–3 minute video of one complete workflow **running on the glasses**. Ship the smallest polished version that works on the device first, then add to it.

## Read first (in this repo)
1. `docs/SPEC.md`: the architecture, platform facts, page list, locate pipeline and device checks. **This is the source of truth.**
2. `docs/DESIGN.md`: the visual system for the single-green HUD (tokens, layouts, voice rules). Follow it exactly.
3. `lib/navcore.js` + `test/navcore.test.js`: tested search, routing and direction logic. **Reuse it as-is.** Change it only to fix a bug, and keep the test passing (`node test/navcore.test.js`).
4. `data/dist/`: the real CES 2027 booth data (3,053 named booths, 41 halls; feet, y down). Bundle it into the app.

Use the Rokid AIUI coding skill if it's installed (`BreezeLife/rokid-aiui-agent-skill`). Use the **0.21** docs: https://open.rokid.com/aiui/guide/quickstart/intro?lang=en-US. Before using any API, confirm it exists in 0.21. Don't invent APIs, events or permission names.

The Studio import root is `agent/` (`AGENTS.md`, `app.json`, `app.js`, `pages/*/index.ink`, `lib/`, `data/`). Keep tests, scripts and video material outside it.

## Hard constraints
- No backend of our own and no API keys. AI comes only from the platform: voice → pages via page `description` + `schema.data`, and the in-page `LanguageModel` API (leave `model` unset; the 0.21 runtime supplies the default). In-page speech, if used, is the platform `SpeechRecognition` API.
- Don't use `getApp().getAgent()` (page-to-assistant session), Bluetooth/beacon positioning, a compass or GPS. Head gestures are not the control path for 0.21.
- Declare only the permissions the code actually uses (`CAMERA` for locate-by-photo). If in-page speech is used, declare `RECORD_AUDIO` in the app manifest.
- The project folder must be a complete AIUI Studio import root (`app.json`, `app.js`, `AGENTS.md`, `pages/*/index.ink`, `lib/`, `data/`).
- Never show the approximate walk-grid path as exact. Directions are landmark sentences from `navcore`.
- Temple click, double-click, and swipe are the primary controls. Also map the documented key codes `Enter`, `Backspace`, `ArrowUp`, and `ArrowDown`. Do not use `GlobalHook` to distinguish confirm from back.
- Speak a step once and wait. Do not depend on `speechSynthesis.speak` ending, because it has no documented end event. Use `speechSynthesis.synthesize` plus a `SpeechAudioPlayer`, or a timed gate.
- Walking text is at least 15 px.
- Find, Locate, and Navigate are interactive full-screen pages, not display-only conversation cards.
- Drop CSS gradients unless verified on device.
- Glasses checks before treating the Simulator as proof.

## Build order (stop and report after each phase; glasses checks come before treating the Simulator as proof)

**Phase 0: device check page (30 min).** A throwaway page that checks, on the glasses: (a) records the glasses ink version from `navigator.versions.ink`; (b) the system assistant can open a page by voice with an argument; (c) `LanguageModel` with one test image returns text; (d) `takePhoto({mode:'telephoto'})` works and how long it takes; (e) writing and reading 1 MB to `localStorage`/OPFS. Show the results on screen and log them. Report back before continuing. The answers decide whether Phase 2 uses the camera and whether voice tools or an in-app fallback are needed. Camera locate runs only after this device check.

**Phase 1: Navigate (MVP core).** `pages/navigate` is the immersive full-screen HUD from DESIGN.md §4A. Its tool schema is `{destination: string, from?: string}`. In `onLoad(query)`: resolve `destination` with `nav.locateByName`, and resolve `from` the same way (or use the stored `here`). Load only the halls needed, call `nav.route`, and show step 1. Temple click, `Enter`, or swipe-forward advances. Double-click, `Backspace`, or swipe-back goes back. Speak each step once (8 words or fewer) with synthesize plus a speech player, or a timed gate, then wait. Arrival state. Mini-map on Canvas, redrawn on step change. If the destination is in another hall, show "Rokid is in LVCC Central Hall, booth 20821. Head there, then say where am I."
- Acceptance: glasses first. "from Insta360 to Rokid" gives the same steps as the test output, the map redraws only on step change, walking text is at least 15 px, and no text is clipped at 480 px. The Simulator is not proof.

**Phase 2: Locate.** `pages/locate` is an interactive full-screen page with schema `{brand?: string}`. Brand-name locate comes first. If `brand` is given, match it by name and do not use the camera. Camera locate runs only after the Phase 0 device check. Show the progress states, and offer choices when confidence is low. Set `here` and hand off to Navigate if there's an active target.
- Acceptance: "I'm at insta 360" resolves to Insta360. After the device check, a photo of a printed "Hisense" logo resolves to Central Hall 27300.

**Phase 3: Find.** `pages/find` is an interactive full-screen page, not a display-only conversation card (DESIGN §4C), with schema `{query: string}`. Temple click or `Enter` on a result opens Navigate. Swipe moves the selection.

**Phase 4: Polish and demo.** Empty and error states, `AGENTS.md` (purpose, boundaries, short spoken style), app icon. Motion only after the static HUD works on the glasses. Then record the demo workflow: *"Take me to Rokid" → glasses show "Face XReal…" → walk/advance through steps → "Where am I?" with a brand name, or the camera after the device check → route updates → arrival "Rokid, on your left."*

**Stretch (only if Phases 1–4 are done and on the glasses):** the A2UI "What's this booth?" card (DESIGN §4D); data refresh from `REFRESH_BASE_URL` (SPEC §8); sweep mode that loads a `ces-hall-sweep` CSV (`name, booth, hall, owner, action`) and walks the stops in order.

## How to work
- Keep a short `PROGRESS.md` (what works, on Simulator vs glasses, what's next, blockers). Update it after every phase.
- Run `node test/navcore.test.js` after touching `lib/`.
- When an API's behavior is unclear, write the smallest probe page and run it on the glasses instead of guessing. Do not treat the Simulator as proof.
- Ask me before adding any dependency, network call, or permission not listed in SPEC.md.
