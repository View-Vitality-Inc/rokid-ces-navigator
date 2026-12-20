# CES Navigator: Visual and Interaction Design for a Single-Green HUD

Applies to Rokid Glasses with the **Monochrome / Green** display (RokidGlasses1/2), AIUI 0.21.1. Based on Rokid's AIUI Monochrome spec, plus the techniques that make one hue look polished.

## 1. How the display actually behaves

- **Black is see-through.** The lens is additive: anything you paint `#000` shows the real world. "Background" really means "transparent", so every pixel of green you draw covers the person's view of the show floor.
- **One hue, many brightness levels.** You get exactly one color, `#40ff5e`, at any opacity. Hierarchy, state and emphasis all come from **brightness, line weight, size, type and motion**. There is never a second color.
- **Drop CSS gradients unless verified on device.** Canvas `createLinearGradient` / `createRadialGradient` are documented for 0.21 and may be used on the mini-map. CSS `linear-gradient()` is not in the confirmed WXSS surface, so do not use it until a glasses check shows it. Glow on the route comes from a wider dim stroke under a narrower bright stroke.
- **Small canvas:** **480 px wide**, at least 120 px and at most **352 px tall**. Past that, content scrolls. Plan for the person to glance at it for half a second while walking.

## 2. Tokens (use these names; don't hard-code values)

```css
--g:     #40ff5e;                 /* primary: titles, key data, active route, "you" */
--g-60:  rgba(64,255,94,0.60);    /* secondary text, default borders, upcoming route */
--g-40:  rgba(64,255,94,0.40);    /* light fills, highlight surfaces, booth outlines near you */
--g-20:  rgba(64,255,94,0.20);    /* map context: aisles, far booths (our addition, map only) */
--g-08:  rgba(64,255,94,0.08);    /* input / error container fill, tint wash */
--bg:    #000000;                 /* = transparent on the lens */

/* type: mono for headings/numbers, sans for body (Rokid baseline) */
/* Walking text is at least 15 px. */
--display: 700 24px monospace;  --heading: 700 18px monospace;
--body: 400 15px sans-serif;    --body-sm: 400 15px sans-serif;
--label: 600 15px sans-serif;   --caption: 400 15px sans-serif;

/* spacing 4 / 8 / 12 / 18 / 24 / 32 · radius 12 · borders 1 / 2 / 4 */
```

The rule: **100% is for the single thing that matters right now.** On any screen, only the current instruction, the "you" dot and the next turn are at full brightness. Everything else is 60% or below.

## 3. Polish techniques for a one-color display

1. **Soft edges without CSS gradients.** Until a glasses check verifies CSS masks or CSS gradients, end the mini-map and lists with a 1 px `--g-40` outline or a clipped edge. A Canvas radial gradient on the mini-map is allowed after it has been drawn on device.
2. **Glow without a second color.** Draw the active route twice: first 8 px wide at `--g-20`, then 3 px wide at `--g`. Do the same for the "you" dot (a filled 6 px circle plus a 14 px ring at 40%). This reads as light, not as a line.
3. **Brightness is your z-axis.** Front is 100%, mid is 60%, back is 20%. Never use drop shadows. Rokid's spec forbids them, and they disappear on a see-through lens anyway.
4. **Use outlines for structure, fills only for the selected item.** Cards are a 2 px `--g-60` outline with 12 px radius. The selected or active card gets a `--g-08` fill. Buttons are outline plus label, never solid blocks (a solid green block is a light you shine into the user's eye).
5. **Type does the heavy lifting.** Show the destination or next landmark name in **mono 24/700 at 100%**. Show the distance as large mono digits with a small caption unit (`120` *ft*). Use sans 15 for any sentence. No more than 2 lines of text per step.
6. **Motion means change.** Animate only when something changes: a new step slides in from the right over 180 ms with an ease-out while the old one fades to 40%. The "you" dot gets a slow 2 s pulse (opacity 100→60). The route draws itself in over 400 ms when computed. Nothing loops just for decoration.
7. **Keep the middle of the view clear.** Put the HUD in the **top band** for walking. The bottom-center of the field of view is where people see the aisle in front of them. The map is a 140×140 corner element, not a full-screen layer.
8. **Errors stay green.** For a failure, use the `--g-08` fill, a dashed 1 px `--g-40` border, and plain text such as "Couldn't read that sign, say the brand name". Never flash the screen and never invert it.

## 4. Screens

All sizes in px within the 480-wide canvas. Use the minimum height you need.

### A. Navigate HUD (the screen people see 95% of the time), 480 × 160

```
┌────────────────────────────────────────────────────────────┐
│  ┌───────────┐  TURN RIGHT                  2/5      ←15 caption, 60%
│  │  minimap  │  at Chicken Run              ← mono 24/700, 100%
│  │  140×140  │  then 120 ft  ·  Rokid 400 ft ← sans 15, 60%
│  │           │  ▸ Next: left at PXN         ← sans 15, 40%
│  │           │
│  └───────────┘
└────────────────────────────────────────────────────────────┘
```
- The action verb ("TURN RIGHT", "FACE", "KEEP GOING", "ARRIVED") is a mono 15/600 label, letter-spaced 1px, at 60%. The landmark name below it is the hero at 100%. Walking text is at least 15 px.
- An arrow glyph for the turn direction can sit before the verb (drawn on canvas, 2 px stroke, 100%).
- **Mini-map** (Canvas): north-up from the hall coordinates (x right, y down) until a glasses check verifies rotation. Show the 120 ft around "you". Draw booths as `--g-20` outlines, the next-landmark booth as a `--g-40` fill with a 100% outline, and the destination with a 2 px outline plus a small flag. The route ahead is a glowing 100% line and the route already walked is 20%. Redraw only when the step changes. Do not use a CSS radial mask.
- On arrival: the map zooms in on the booth for 600 ms, the hero reads "Rokid" with the caption "on your left · booth 20821", and the TTS speaks once.

### B. Locate (interactive full-screen page), 480 × 160 → 240

Locate is an interactive full-screen page, not a display-only conversation card. Brand-name locate comes first. If a brand is given, match it and skip the camera. Camera states run only after the Phase 0 device check: `Capturing…` → `Reading sign…` → `You're at Hisense · Central Hall · 27300` (100%). Low confidence shows 2–3 outlined choices: "Did you mean: Hisense / KoziSense?" Temple click, swipe, or say the choice.

### C. Find results (interactive full-screen page), 480 × up to 352

Find is an interactive full-screen page, not a display-only conversation card. A list of up to 5 rows: the **short brand name** (mono 18/700) with hall and booth below it (sans 15, 60%), and the distance on the right ("~400 ft" if in the same hall, otherwise the hall name). The selected row gets the `--g-08` fill and a 2 px outline. Temple click or `Enter` navigates. Swipe moves the selection. Walking text is at least 15 px.

### D. "What's this booth?" (A2UI, stretch goal)

The model writes **only** into a fixed template. Allow these components: `Text`, `Row`, `Column`, `Divider`, `Button` (max 3), `Image` (none by default). Order: name (heading) → one-line "what they make" (body) → tag row (`On your list` / pavilion) → buttons `Navigate`, `Save lead`, `Note`. Stream it so the title appears first. Cap it at 4 lines of body text. The system prompt has to tell the model the screen is 480 px wide, monochrome, no colors, no emoji.

## 5. Voice and audio

- Speak **only** on a new step, on arrival, and on errors. Each line is 8 words or fewer: "Turn right at Chicken Run." "Rokid, on your left." Speak a step once and wait. Do not depend on `speechSynthesis.speak` ending. Use `speechSynthesis.synthesize` plus a `SpeechAudioPlayer`, or a timed gate.
- Never read lists aloud. Say the count and the top match: "Three matches. Top one, Hisense, Central Hall."
- Voice starts a trip and names a booth. Accept "next", "back", "repeat", "where am I", "cancel", and "take me to …" while navigating. Temple click, double-click, and swipe remain the primary controls.
- If in-page speech is used, declare `RECORD_AUDIO` in the app manifest.

## 6. Do / don't (quick checklist for the coding agent)

- **Do:** use the opacity ladder, a 1 px map outline, north-up map until rotation is verified, one hero line, mono digits, short names (`shortName()`), 2-line maximum per step, walking text at least 15 px, and animate only on change.
- **Don't:** use a second hue, red errors, drop shadows, solid filled buttons, full-screen maps, CSS gradients that have not been verified on device, more than 3 brightness levels in one component, hover states, autoplaying loops, or long legal company names on the lens.
- **Test** every screen on the glasses first, in a bright room and in a dim room. The Simulator is not proof. Opacity levels look different on the real optics.
