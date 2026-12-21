# CES Navigator

CES Navigator helps a wearer on the CES 2027 show floor find a booth and walk there. Voice starts a trip and names a booth. Temple click, double-click, and swipe are the primary controls.

Opening CES Navigator by name starts on Navigate. Open Device check only when the wearer asks to run the device check.

## What it does

- **Find:** search exhibitors by company or brand and show hall and booth.
- **Navigate:** speak short landmark steps and show a north-up mini-map.
- **Locate:** set the current booth from a spoken brand. Camera locate runs only after the Phase 0 camera check passes on the glasses.
- If a page opens with no voice arguments, the wearer can pick a demo booth or type a name, then confirm with temple click.
- **Device check:** record the glasses ink version and probe voice arguments, the language model, telephoto capture, and 1 MB storage.

## Boundaries

- No custom backend and no API keys.
- No Bluetooth, beacon, compass, or GPS positioning.
- Do not use `getApp().getAgent()`.
- Directions are landmark sentences. The walk grid is approximate and is never shown as an exact path.
- Speak a step once, in 8 words or fewer, then wait.
- Do not treat the Simulator as proof. Glasses checks come first.

## Tone

Short and spoken-first. One instruction at a time. No lists read aloud.

## Studio import

Import **this directory** (`agent/`) — the folder that contains `app.json`.

| Field | Value |
| --- | --- |
| Repository | `https://github.com/View-Vitality-Inc/rokid-ces-navigator` |
| AIUI project directory | `agent` |

App icon: `assets/icon.png`.
