# Refreshing the booth data

Booth assignments change until the show opens, so re-pull the data whenever you want it fresh. It takes about 2 minutes.

1. On a laptop, open https://exhibitors.ces.tech/8_0/floorplan/index.cfm and wait for the map to load.
2. Open DevTools (Cmd+Option+J), paste the contents of `scripts/pull_floorplan.browser.js`, and press Enter. `ces27_floorplan_raw.json` downloads.
3. Move it to `data/ces27_floorplan_raw.json`, then run:
   ```
   python3 scripts/build_dataset.py   # rebuilds data/dist
   node test/navcore.test.js          # sanity check: searches + routes must pass
   ```
4. Publish `data/dist/` to the static URL the app uses as `REFRESH_BASE_URL`. A public GitHub Pages repo works, but since the data is CES's, a private host is better. The app compares `manifest.json` → `pulledAt` and downloads only when it's newer.

If CES adds a hall, it shows up in the browser's Network tab as a new `hallid=` value on `GetBGTileDims`. Add it to `HALL_IDS` in the pull script.

The data is unofficial and for personal use only. Don't republish the raw floor plan.
