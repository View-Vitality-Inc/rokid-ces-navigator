#!/usr/bin/env python3
"""Turn the raw CES 2027 floor-plan pull into the compact files the glasses app loads.

Input : data/ces27_floorplan_raw.json   (made by scripts/pull_floorplan.browser.js)
Output: data/dist/
          manifest.json            version, pull time, hall list, file sizes
          exhibitors.json          search index: one row per named booth (all halls)
          exhibitors.csv           same rows, for spreadsheets / Liam's ces-hall-sweep
          halls/<HALLID>.json      per-hall geometry: booths, landmarks, walk grid

Units: Map Your Show stores CAD coordinates in inches. Everything we emit is in FEET
(rounded to 0.5 ft), with x to the right and y DOWN the screen (same as the source).
The walk grid is an approximation: cells covered by a booth footprint are blocked,
everything else inside the hall's booth envelope is treated as aisle. Walls, columns
and closed-off areas are NOT in the data, so routes must be phrased as landmark
directions, never as exact paths.
"""
import base64, csv, json, math, os, re, sys, unicodedata
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "ces27_floorplan_raw.json")
OUT = os.path.join(ROOT, "data", "dist")
CELL_FT = 4.0          # walk-grid resolution
MARGIN_FT = 24.0       # aisle margin around the booth envelope
ROUTABLE_MIN_BOOTHS = 60

def ft(v):  # inches -> feet, 0.5 ft precision
    return round(v / 12.0 * 2) / 2

SUFFIXES = r"\b(inc|incorporated|llc|ltd|limited|co|corp|corporation|company|gmbh|ag|sa|srl|bv|plc|pte|pty|kk|oy|ab|as|technologies|technology|tech|electronics|group|holdings|international|intl|global)\b"

def norm(name):
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\(.*?\)", " ", s)
    s = s.replace("&", " and ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def aliases(name):
    base = norm(name)
    out = {base}
    short = re.sub(SUFFIXES, " ", base)
    short = re.sub(r"\s+", " ", short).strip()
    if short:
        out.add(short)
    # brand in a "Brand (Legal Name)" pattern, e.g. "Play For Dream (Shanghai) ..."
    first = re.split(r"[,(]", name)[0]
    if first.strip():
        out.add(norm(first))
    out.add(base.replace(" ", ""))
    return sorted(a for a in out if len(a) >= 2)

def rle_bits(bits):
    """Run-length encode a flat 0/1 list as base64 of uint16 run lengths, starting with a run of 0s."""
    runs, cur, n = [], 0, 0
    for b in bits:
        if b == cur:
            n += 1
        else:
            runs.append(n); cur = b; n = 1
    runs.append(n)
    buf = bytearray()
    for r in runs:
        while r > 65535:
            buf += (65535).to_bytes(2, "little") + (0).to_bytes(2, "little"); r -= 65535
        buf += r.to_bytes(2, "little")
    return base64.b64encode(bytes(buf)).decode()

def point_in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-9) + xi:
            inside = not inside
        j = i
    return inside

def simplify(poly, tol):
    """Douglas-Peucker on an open ring (closing point removed by caller)."""
    if len(poly) < 4:
        return poly
    def rdp(pts):
        if len(pts) < 3:
            return pts
        (x1, y1), (x2, y2) = pts[0], pts[-1]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy) or 1e-9
        idx, dmax = 0, -1
        for i in range(1, len(pts) - 1):
            d = abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L
            if d > dmax:
                idx, dmax = i, d
        if dmax > tol:
            return rdp(pts[: idx + 1])[:-1] + rdp(pts[idx:])
        return [pts[0], pts[-1]]
    return rdp(poly + [poly[0]])[:-1]

def build():
    raw = json.load(open(RAW))
    os.makedirs(os.path.join(OUT, "halls"), exist_ok=True)
    manifest = {"show": "CES 2027", "source": "exhibitors.ces.tech floor plan (Map Your Show), unofficial, personal use",
                "pulledAt": raw["pulledAt"], "units": "feet, y down", "cellFt": CELL_FT, "halls": []}
    index = []
    for h in raw["halls"]:
        booths = h["booths"]
        if not booths:
            continue
        hb = []
        footprints = []
        for b in booths:
            booth, name, exhid, status, cx, cy, w, hgt, ang, bb, pav = b[:11]
            poly = b[11] if len(b) > 11 else None
            if bb is None:
                continue
            x0, y0, x1, y1 = (ft(v) for v in bb)
            rec = {"b": booth, "s": "R" if status == "Reserved" else "H",
                   "x": ft(cx), "y": ft(cy), "bb": [x0, y0, x1, y1]}
            if name:
                rec["n"] = name
            if pav:
                rec["p"] = pav
            fp = None
            if poly and len(poly) >= 4:
                pts = [[v / 12.0 for v in p] for p in poly]
                if pts[0] == pts[-1]:
                    pts = pts[:-1]
                area_bb = (x1 - x0) * (y1 - y0)
                sp = simplify(pts, 1.0)
                # keep the outline only when it is clearly not just its bounding box
                shoelace = abs(sum(sp[i][0] * sp[i - 1][1] - sp[i - 1][0] * sp[i][1] for i in range(len(sp)))) / 2
                if len(sp) >= 3 and area_bb > 0 and shoelace / area_bb < 0.92:
                    rec["poly"] = [[round(px * 2) / 2, round(py * 2) / 2] for px, py in sp]
                    fp = rec["poly"]
            footprints.append((x0, y0, x1, y1, fp))
            hb.append(rec)
            if name and not booth.startswith("TEMP_"):
                index.append({"name": name, "aliases": aliases(name), "booth": booth, "hall": h["id"],
                              "hallName": h["name"], "venue": h["venue"], "pavilion": pav or "",
                              "x": rec["x"], "y": rec["y"], "exhid": exhid or ""})
        lms = []
        for label, kind, x, y in h["landmarks"]:
            label = (label or "").strip()
            if not label:
                continue
            k = "icon" if kind == "icons" else "label"
            if k == "icon":
                label = label.replace("icon-circle-", "")
            lms.append({"t": k, "v": label, "x": ft(x), "y": ft(y)})
        xs = [f[0] for f in footprints] + [f[2] for f in footprints]
        ys = [f[1] for f in footprints] + [f[3] for f in footprints]
        bounds = [min(xs) - MARGIN_FT, min(ys) - MARGIN_FT, max(xs) + MARGIN_FT, max(ys) + MARGIN_FT]
        hall = {"id": h["id"], "name": h["name"], "venue": h["venue"], "level": h["level"],
                "bounds": [round(v, 1) for v in bounds], "booths": hb, "landmarks": lms}
        # hotel suite floors are rooms off corridors, not open halls: no grid routing there
        routable = len(hb) >= ROUTABLE_MIN_BOOTHS and not re.search(r"Suites|Hospitality", h["name"] or "")
        if routable:
            cols = int(math.ceil((bounds[2] - bounds[0]) / CELL_FT))
            rows = int(math.ceil((bounds[3] - bounds[1]) / CELL_FT))
            grid = [0] * (cols * rows)  # 0 = walkable, 1 = blocked
            for x0, y0, x1, y1, fp in footprints:
                c0 = max(0, int((x0 - bounds[0]) / CELL_FT)); c1 = min(cols - 1, int((x1 - bounds[0]) / CELL_FT))
                r0 = max(0, int((y0 - bounds[1]) / CELL_FT)); r1 = min(rows - 1, int((y1 - bounds[1]) / CELL_FT))
                for r in range(r0, r1 + 1):
                    cyc = bounds[1] + (r + 0.5) * CELL_FT
                    for c in range(c0, c1 + 1):
                        cxc = bounds[0] + (c + 0.5) * CELL_FT
                        if fp is None or point_in_poly(cxc, cyc, fp):
                            grid[r * cols + c] = 1
            hall["grid"] = {"cols": cols, "rows": rows, "cellFt": CELL_FT, "origin": bounds[:2],
                            "encoding": "rle-u16-base64, runs alternate 0(walkable)/1(blocked) starting with 0",
                            "data": rle_bits(grid)}
        hall["routable"] = routable
        path = os.path.join(OUT, "halls", f"{h['id']}.json")
        with open(path, "w") as f:
            json.dump(hall, f, separators=(",", ":"))
        manifest["halls"].append({"id": h["id"], "name": h["name"], "venue": h["venue"], "level": h["level"],
                                  "booths": len(hb), "named": sum(1 for b in hb if "n" in b),
                                  "routable": routable, "file": f"halls/{h['id']}.json",
                                  "bytes": os.path.getsize(path)})
    index.sort(key=lambda r: (r["name"].lower(), r["hall"], r["booth"]))
    # compact search index: column header + rows; hall names live in manifest.json
    cols = ["name", "booth", "hall", "x", "y", "pavilion", "aliases"]
    rows = [[r["name"], r["booth"], r["hall"], r["x"], r["y"], r["pavilion"],
             [a for a in r["aliases"] if a != norm(r["name"])]] for r in index]
    with open(os.path.join(OUT, "exhibitors.json"), "w") as f:
        json.dump({"cols": cols, "rows": rows}, f, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(OUT, "exhibitors.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["name", "booth", "hall_id", "hall", "venue", "pavilion", "x_ft", "y_ft", "exhibitor_id"])
        for r in index:
            w.writerow([r["name"], r["booth"], r["hall"], r["hallName"], r["venue"], r["pavilion"], r["x"], r["y"], r["exhid"]])
    manifest["exhibitorRows"] = len(index)
    manifest["totalBytes"] = sum(x["bytes"] for x in manifest["halls"]) + os.path.getsize(os.path.join(OUT, "exhibitors.json"))
    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
    return manifest

if __name__ == "__main__":
    m = build()
    print(json.dumps({k: v for k, v in m.items() if k != "halls"}, indent=1))
    for h in m["halls"]:
        print(f"{h['id']:4} {h['booths']:5} booths {h['named']:4} named  routable={h['routable']!s:5} {h['bytes']/1024:7.1f} KB  {h['name']}")
