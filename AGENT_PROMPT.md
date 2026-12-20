# Prompt for the coding agent (Cursor / Grok Build)

Copy everything below the line into the agent.

---

You are building **CES Navigator**, an AIUI agent for **Rokid Glasses (first-gen, single-green display, AIUI runtime 0.20.1)**. It helps a person on the CES 2027 show floor work out where they are and get to any exhibitor's booth, hands-free. This is a second hackathon entry with a hard deadline of **Sun Dec 20, 8:59 PM PT**. The required demo is a 1–3 minute video of one complete workflow **running on the glasses**. Ship the smallest polished version that works on the device first, then add to it.

## Read first (in this repo)
1. `docs/SPEC.md`: the architecture, platform facts, page list, locate pipeline and device checks. **This is the source of truth.**
2. `docs/DESIGN.md`: the visual system for the single-green HUD (tokens, gradients and fades, layouts, voice rules). Follow it exactly.
3. `lib/navcore.js` + `test/navcore.test.js`: tested search, routing and direction logic. **Reuse it as-is.** Change it only to fix a bug, and keep the test passing (`node test/navcore.test.js`).
4. `data/dist/`: the real CES 2027 booth data (3,053 named booths, 41 halls; feet, y down). Bundle it into the app.

Use the Rokid AIUI coding skill if it's installed (`BreezeLife/rokid-aiui-agent-skill`). Use the **0.20** docs: https://open.rokid.com/aiui/guide/quickstart/intro?lang=en-US&version=0.20.0. Before using any API, confirm it exists in 0.20 (the docs site has a version switcher). Don't invent APIs, events or permission names.

## Hard constraints
- No backend of our own and no API keys. AI comes only from the platform: voice → pages via page `description` + `schema.data`, and the in-page `LanguageModel` API (leave `model` unset; the 0.20 runtime supplies the default).
- Don't use `getApp().getAgent()` (page-to-assistant session), Bluetooth/beacon positioning, a compass or GPS. Head gestures are not in 0.20.
- Declare only the permissions the code actually uses (`CAMERA` for locate-by-photo).
- The project folder must be a complete AIUI Studio import root (`app.json`, `app.js`, `AGENTS.md`, `pages/*/index.ink`, `lib/`, `data/`). Keep tests, scripts and video material outside it.
- Never show the approximate walk-grid path as exact. Directions are landmark sentences from `navcore`.

## Build order (stop and report after each phase; don't start the next until the current one runs in the Simulator)

**Phase 0: device check page (30 min).** A throwaway page that checks, on the glasses: (a) the system assistant can open a page by voice with an argument; (b) `LanguageModel` with one test image returns text; (c) `takePhoto({mode:'telephoto'})` works and how long it takes; (d) writing and reading 1 MB to `localStorage`/OPFS. Show the results on screen and log them. Report back before continuing. The answers decide whether Phase 2 uses voice tools or an in-app fallback.

**Phase 1: Navigate (MVP core).** `pages/navigate` is the immersive HUD from DESIGN.md §4A. Its tool schema is `{destination: string, from?: string}`. In `onLoad(query)`: resolve `destination` with `nav.locateByName`, and resolve `from` the same way (or use the stored `here`). Load only the halls needed, call `nav.route`, and show step 1. A temple tap, swipe-forward or "next" advances, swipe-back goes back. Speak each step once (8 words or fewer). Arrival state. Mini-map on Canvas: track-up, radial fade, glowing route. If the destination is in another hall, show "Rokid is in LVCC Central Hall, booth 20821. Head there, then say where am I."
- Acceptance: in the Simulator, "from Insta360 to Rokid" gives the same steps as the test output, the map renders at 60fps or redraws only on step change, and no text is clipped at 480 px.

**Phase 2: Locate.** `pages/locate` with schema `{brand?: string}`. If `brand` is given, match it by name. Otherwise use the camera pipeline in SPEC §7 (telephoto → resize → `LanguageModel` JSON → `nav.search`). Show the progress states, and offer choices when confidence is low. Set `here` and hand off to Navigate if there's an active target.
- Acceptance: a photo of a printed "Hisense" logo resolves to Central Hall 27300. "I'm at insta 360" resolves to Insta360.

**Phase 3: Find.** `pages/find`, a conversational card list (DESIGN §4C), with schema `{query: string}`. Tapping a result opens Navigate.

**Phase 4: Polish and demo.** Motion per DESIGN §3.6, empty and error states, `AGENTS.md` (purpose, boundaries, short spoken style), app icon. Then record the demo workflow: *"Take me to Rokid" → glasses show "Face XReal…" → walk/advance through steps → "Where am I?" camera reads a sign → route updates → arrival "Rokid, on your left."*

**Stretch (only if Phases 1–4 are done and on the glasses):** the A2UI "What's this booth?" card (DESIGN §4D); data refresh from `REFRESH_BASE_URL` (SPEC §8); sweep mode that loads a `ces-hall-sweep` CSV (`name, booth, hall, owner, action`) and walks the stops in order.

## How to work
- Keep a short `PROGRESS.md` (what works, on Simulator vs glasses, what's next, blockers). Update it after every phase.
- Run `node test/navcore.test.js` after touching `lib/`.
- When an API's behavior is unclear, write the smallest probe page and run it instead of guessing.
- Ask me before adding any dependency, network call, or permission not listed in SPEC.md.
