# CES Navigator for Rokid Glasses: Architecture Spec

Status: v0.1, written Dec 20, 2026 for a fast hackathon build. Target runtime: **AIUI 0.20.1** on first-gen Rokid Glasses (single-green display).

## 1. The problem

At a trade show, booths show brand names, not booth numbers. The official map is keyed by booth number. Finding "where am I" and "how do I get to X" means looking up brand → booth number → map location by hand, on a phone, while walking. CES 2027 has about 3,000 named booths across 13 venues.

## 2. What the app does (MVP)

One loop, entirely hands-free:

1. **Locate:** "Where am I?" The camera reads the brand on the nearest booth sign, and the app matches it to a booth on the floor plan. Fallback by voice: "I'm at Hisense."
2. **Find:** "Take me to Rokid" / "booth 20821" / "find Qualcomm". This uses a fuzzy search over every exhibitor.
3. **Guide:** Directions use booths the wearer can see: "Face XReal and walk 30 ft. Turn right at Chicken Run, then 120 ft…" The lens shows the current step and a small map. Each new step is also spoken.
4. **Re-locate any time:** Glance at another sign and say "where am I?", and the route recomputes from there.

Stretch goals, in order, only after the MVP works on the glasses:
- **"What's this booth?" card:** generated with A2UI from a sign photo, showing what the company does, whether it's on your list, and actions (Navigate / Save lead / Note).
- **Sweep mode:** load a target list (Liam Broza's MIT `ces-hall-sweep` workbook, CSV) and walk it stop by stop. "Done", "skip" and "note: …" update each stop's status.
- **Nearby interests:** "Anything on wearables near me?" gives a generated short list ranked by distance.

Not in scope: beacon or Bluetooth positioning, compass headings, a custom AI backend, the page-to-assistant session API (`getApp().getAgent()`; it isn't reliable on device, so it moves to the post-judging list).

## 3. Platform facts this design relies on (verified in Rokid's AIUI docs)

| Need | How | Notes |
|---|---|---|
| Voice opens our pages with arguments | Page `description` + `schema.data` in the `.ink` `<script def>` block make the page a callable tool. The system assistant fills the arguments, and the page reads them in `onLoad(query)`. | No speech or intent code of our own. **Test on device:** does the first-gen assistant open third-party pages by voice? |
| Read a booth sign | Camera: `ImageCapture.takePhoto()` (Web) or `wx.media.createCameraContext().takePhoto()`. Use **`mode: 'telephoto'`** (2016×1512, meant for text/vision). Downscale, then send to the `LanguageModel` session as an `image_url` Data URL. | Leave `model` unset (in 0.20 the runtime supplies the default). Verify on device that the default model accepts images. Declare `CAMERA` in `app.json`. |
| AI without our own keys | `LanguageModel.create({ initialPrompts, tools })`, `prompt()`, `promptStreaming()` | Only one request at a time per session. Keep a separate session for vision. |
| Generated UI | `<a2ui id commands>` plus `a2ui.createA2UIContext(id).write()` / `.startStream()`; A2UI protocol v0.9 | Only for the stretch-goal cards. Directions and the map are fixed UI. |
| Streaming text | `<streamdown content streaming>` | For any model text we display. |
| Spoken output | Speech Synthesis API | Speak only when the step changes. Never read whole cards. |
| Offline data | Bundle `data/dist` in the package. Refresh over HTTPS into `localStorage` / OPFS. | No published storage quota. Rokid says packages are kept under about 5 MB. Total data is about 1 MB. |
| Input | Voice (primary), temple tap/swipe, `onKeyDown` | Head nod/shake (`onHeadGesture`) is newer than 0.20. Don't depend on it. |

## 4. Data (already built, in `data/dist/`)

Pulled from the public CES floor plan (exhibitors.ces.tech, Map Your Show) on **Dec 20, 2026**. **Unofficial, for personal use only. Don't republish the raw data.**

| File | What | Size |
|---|---|---|
| `manifest.json` | show, pull time, list of halls (id, name, venue, booth count, routable flag, file) | 10 KB |
| `exhibitors.json` | search index `{cols, rows}`: `[name, booth, hall, x, y, pavilion, aliases[]]`, 3,053 named booths | 345 KB |
| `exhibitors.csv` | same rows plus hall name and venue, for spreadsheets and the hall-sweep workbook | 500 KB |
| `halls/<ID>.json` | one per hall: `bounds`, `booths[]`, `landmarks[]`, `grid` (if routable) | 1–110 KB each |

**Coordinates are feet, x right, y DOWN**, with the origin at the hall's CAD origin. Booth record:
`{ b: "20821", n: "Rokid", s: "R"|"H", x, y, bb: [x0,y0,x1,y1], p?: pavilion, poly?: [[x,y]...] }`
- `s`: R = reserved, H = on hold. Unnamed booths have no `n`.
- `poly`: included only for irregular booths. Otherwise the `bb` rectangle is the outline.

Landmarks: `{ t: "label"|"icon", v: "C5 Entrance" | "escalator" | "first-aid" | "arrow-right" …, x, y }`.

**Walk grid** (routable halls: the 7 main exhibit halls; hotel suite floors are not routable): `grid = { cols, rows, cellFt: 4, origin: [x,y], encoding, data }`. Decode with `decodeGrid()` in `lib/navcore.js`: 0 = walkable, 1 = booth footprint. **It's approximate.** Walls, columns, rigging and closed areas are not in the data, so never show it as an exact path. Directions are phrased with landmarks for exactly this reason.

Main halls: B = LVCC Central Hall (Rokid is in booth **20821**) · D = LVCC South 1–2 · C = LVCC South 3 · A = LVCC North · NN = LVCC West · M = Venetian L1 (Hall G) · X = Venetian L2 (Halls A–D) · J = Venetian Exhibit Suites (search only, not routable).

## 5. Core logic (already built and tested: `lib/navcore.js`)

Plain JavaScript with no dependencies. `node test/navcore.test.js` passes. Port it into the AIUI project as a module (or paste it in). Don't rewrite it.

- `createNav(exhibitorsJson, manifestJson)` → nav
- `nav.addHall(hallJson)`: decodes the grid. Load lazily, only the hall you're in and the destination hall.
- `nav.search(query, {hall, limit})`: fuzzy brand search. Handles "rokid glasses"→Rokid, "hisense"→Hisense Visual Technology, "insta 360"→Insta360, typos ("qualcom"). Returns `[]` below the confidence threshold.
- `nav.locateByName(name, hallHint)`: best match, plus `ambiguous` and `alternatives`.
- `nav.nearbyBooths(hall, x, y, radiusFt)`: named booths near a point, for "what's near me".
- `nav.route(hall, fromBooth, toBooth)` → `{ path, distanceFt, steps[] }`. Each step is `{kind: start|turn|pass|arrive, text, landmark, distanceFt, at:[x,y]}`. Uses A* on the grid with line-of-sight smoothing. About 1 ms per route.
- `shortName(name)`: lens-friendly brand name ("Guangzhou Chicken Run Network Technology Co., Ltd." → "Chicken Run").

**No compass.** The first step always orients the wearer with a visible booth ("Face XReal…"), and every later turn is relative (left/right) to the walking direction. Cross-hall routes (MVP): tell the user which hall to go to, then route once they're in it and have relocated.

## 6. App structure (AIUI 0.20.1)

```
ces-navigator/
  app.json            pages, permissions: CAMERA, RECORD_AUDIO only if used
  app.js              loads data once (bundled → cached → refreshed), holds nav + state
  AGENTS.md           what the agent does, its boundaries, tone (short, spoken-first)
  lib/navcore.js      copied from this kit
  data/               copied from data/dist (manifest, exhibitors, halls/*.json)
  pages/
    navigate/index.ink   IMMERSIVE main page: HUD with step text + mini-map canvas
                         tool schema: { destination: string, from?: string }
    locate/index.ink     camera → model → match → sets current position
                         tool schema: { brand?: string }  (brand given = no camera)
    find/index.ink       conversational card: search results list, tap to navigate
                         tool schema: { query: string }
    booth/index.ink      (stretch) A2UI "what's this booth" card
```

**State, held in `app.js` and shared by the pages:** `here = {hall, booth, x, y, at}`, `target`, `route`, `stepIndex`, `dataVersion`. Persist `here` and `target` to `localStorage` so a page reload keeps the trip going.

**Step advance (no positioning):** the wearer advances with a temple tap or swipe-forward, or by saying "next". Relocating ("where am I?") recomputes the route and jumps to the nearest step. Speak each new step once.

**Voice tool descriptions** (these are what the assistant matches on, so be specific):
- navigate: "Guides the wearer on foot to an exhibitor booth at CES. Use when the user asks to go to, find their way to, or get directions to a company or booth number at CES."
- locate: "Works out where the wearer is standing on the CES show floor from the booth sign they are looking at, or from a brand they say."
- find: "Searches CES exhibitors by company or brand name and shows booth number and hall."

## 7. Locate pipeline (camera)

1. `takePhoto({ mode: 'telephoto', quality: 'normal', enableSystemPreview: false })`.
2. Decode with `createImageBitmap`. Draw it onto an offscreen canvas at no more than 1024 px on the long side, encode as JPEG at about 0.7, then convert to a Data URL.
3. Make a `LanguageModel` session with a system prompt that says: "Return only JSON: {\"brands\":[{\"text\":string,\"confidence\":0-1}],\"boothNumber\":string|null}. List the largest brand names or logos visible on trade-show booth signage, biggest first. If you can read a booth number, include it."
4. Parse the JSON, defensively. If there's a booth number and it exists in the current hall, use it. Otherwise call `nav.search()` on each brand and pick the best score, preferring the current hall.
5. If the score is below 0.75 or the match is ambiguous, show the top 2–3 as choices ("Did you mean…?"). Never pick silently.
6. Show progress states (Capturing → Reading sign → Matched). Time out after 8 seconds with an offer to say the brand instead.

## 8. Data refresh

- Bundled `data/` always works offline.
- On app open, and when the user says "refresh map": fetch `<REFRESH_BASE_URL>/manifest.json` (a static host such as GitHub Pages, set at build time). If `pulledAt` is newer than the cached copy, fetch `exhibitors.json` and the halls you need, then store them (OPFS preferred, `localStorage` as fallback). Fail quietly and keep the cached data.
- The owner refreshes the source data on a laptop: `scripts/pull_floorplan.browser.js` in the browser console on the CES floor-plan page, then `python3 scripts/build_dataset.py`, then push `data/dist` to the static host. See `docs/REFRESH.md`.
- The glasses never call exhibitors.ces.tech directly. It's unofficial, the requests need a special header, and the response is large.

## 9. Risks and device checks (do these first, on the glasses)

1. The system assistant opens our pages by voice, with arguments (first-gen glasses, 0.20.1).
2. The default `LanguageModel` accepts an image and reads a sign. Test with a photo of any printed logo.
3. Camera `telephoto` mode is available. Measure capture-to-answer time.
4. Size limits for `localStorage` / OPFS. Write 1 MB and read it back.
5. Canvas performance when redrawing the mini-map (target: under 16 ms per frame, or redraw only on step change).

If check 1 fails, the app still works when launched from the app list, using in-page speech recognition or tap-only input.

## 10. Credits and licensing

- Floor-plan data: CES / CTA via Map Your Show public floor plan. Unofficial, personal use.
- Optional sweep workflow: Liam Broza, `companionintelligence/ces-hall-sweep` (MIT). Credit it if used.
