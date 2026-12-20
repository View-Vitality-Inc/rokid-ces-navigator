/*
 * navcore.js: CES Navigator core logic. Plain JavaScript, no dependencies, no DOM.
 * Works in Node (for tests) and inside an AIUI page (import or paste into a module).
 *
 *   const nav = createNav(exhibitorsJson, manifestJson);
 *   nav.addHall(hallJson);                      // per-hall geometry from data/dist/halls/<id>.json
 *   nav.search('rokid')                         // -> [{name, booth, hall, x, y, score}, ...]
 *   nav.locateByName('Samsung', 'B')            // -> best booth match in a hall (or anywhere)
 *   nav.route('B', fromBooth, toBooth)          // -> {path:[[x,y]...], distanceFt, steps:[...]}
 *
 * Coordinates are feet, x to the right, y DOWN (screen convention, matches the source CAD).
 * The walk grid is approximate (booth footprints only, no walls), so directions are
 * phrased with visible booth names, never as exact turn-by-turn geometry.
 */

const SUFFIX_RE = /\b(inc|incorporated|llc|ltd|limited|co|corp|corporation|company|gmbh|ag|sa|srl|bv|plc|pte|pty|kk|oy|ab|as|technologies|technology|tech|electronics|group|holdings|international|intl|global)\b/g;

export function norm(s) {
  return String(s || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bigrams(s) {
  const t = ` ${s} `;
  const out = new Map();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

function diceMaps(A, B) {
  if (!A || !B) return 0;
  let inter = 0, total = 0;
  for (const [g, n] of A) { total += n; if (B.has(g)) inter += Math.min(n, B.get(g)); }
  for (const n of B.values()) total += n;
  return (2 * inter) / total;
}

function dice(a, b) {
  if (!a || !b) return 0;
  return diceMaps(bigrams(a), bigrams(b));
}

/* ---------- grid decoding ---------- */

function decodeBase64(data) {
  const raw = String(data || '');
  if (typeof atob === 'function') {
    try {
      return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    } catch (err) {
      // Fall through to the manual decoder when atob rejects the payload.
    }
  }
  if (typeof Buffer === 'function') {
    return Uint8Array.from(Buffer.from(raw, 'base64'));
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = raw.replace(/[^A-Za-z0-9+/=]/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const a = alphabet.indexOf(clean[i]);
    const b = alphabet.indexOf(clean[i + 1]);
    const c = clean[i + 2] === '=' ? 0 : alphabet.indexOf(clean[i + 2]);
    const d = clean[i + 3] === '=' ? 0 : alphabet.indexOf(clean[i + 3]);
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    out.push((n >> 16) & 255);
    if (clean[i + 2] !== '=') out.push((n >> 8) & 255);
    if (clean[i + 3] !== '=') out.push(n & 255);
  }
  return Uint8Array.from(out);
}

export function decodeGrid(grid) {
  const bin = decodeBase64(grid.data);
  const cells = new Uint8Array(grid.cols * grid.rows);
  let pos = 0, val = 0;
  for (let i = 0; i + 1 < bin.length; i += 2) {
    const run = bin[i] | (bin[i + 1] << 8);
    if (val === 1) cells.fill(1, pos, pos + run);
    pos += run;
    val ^= 1;
  }
  return cells; // 0 = walkable, 1 = blocked
}

/* ---------- binary heap for A* ---------- */

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v; const top = v[0]; const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  get size() { return this.k.length; }
}

export function createNav(exhibitors, manifest) {
  const cols = exhibitors.cols;
  const ix = Object.fromEntries(cols.map((c, i) => [c, i]));
  const rows = exhibitors.rows.map(r => {
    const name = r[ix.name];
    const keys = [norm(name), ...(r[ix.aliases] || [])];
    return {
      name,
      booth: r[ix.booth],
      hall: r[ix.hall],
      x: r[ix.x],
      y: r[ix.y],
      pavilion: r[ix.pavilion],
      keys,
      grams: keys.map(bigrams),
    };
  });
  const hallMeta = Object.fromEntries((manifest?.halls || []).map(h => [h.id, h]));
  const halls = {};
  const locateCache = new Map();

  function addHall(h) {
    const hall = { ...h, boothById: new Map(), cells: null };
    for (const b of h.booths) hall.boothById.set(b.b, b);
    if (h.grid) hall.cells = decodeGrid(h.grid);
    halls[h.id] = hall;
    return hall;
  }

  /* Fuzzy search across every named booth. `hall` (optional) boosts same-hall matches. */
  function search(query, { hall = null, limit = 5 } = {}) {
    const q = norm(query);
    if (!q) return [];
    const qc = q.replace(/ /g, '');
    const qGrams = bigrams(q);
    const scored = [];
    for (const r of rows) {
      let best = 0;
      for (let ki = 0; ki < r.keys.length; ki++) {
        const k = r.keys[ki];
        let s;
        const kt = k.split(' '), qt = q.split(' ');
        if (k === q || k === qc) s = 1;
        else if (kt[0] === q || (qt.length > 1 && kt.slice(0, qt.length).join(' ') === q)) s = 0.92;   // "hisense" -> "hisense visual"
        else if (kt.length && kt.every(t => qt.includes(t))) s = 0.88;                                  // "rokid glasses" -> "rokid"
        else if (kt.includes(q)) s = 0.8;
        else if (k.startsWith(q) || q.startsWith(k)) s = 0.75 * Math.min(k.length, q.length) / Math.max(k.length, q.length) + 0.1;
        else s = diceMaps(qGrams, r.grams[ki]) * 0.85;
        if (s > best) best = s;
      }
      if (hall && r.hall === hall) best += 0.05;
      if (best >= 0.6) {
        scored.push({
          name: r.name,
          booth: r.booth,
          hall: r.hall,
          x: r.x,
          y: r.y,
          pavilion: r.pavilion,
          keys: r.keys,
          score: +best.toFixed(3),
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    const out = [], seen = new Set();
    for (const s of scored) { const key = s.hall + '|' + s.name; /* one result per company per hall */ if (!seen.has(key)) { seen.add(key); out.push(s); } if (out.length >= limit) break; }
    return out;
  }

  function locateByName(name, hallHint = null) {
    const cacheKey = String(name || '') + '\0' + String(hallHint || '');
    if (locateCache.has(cacheKey)) {
      const cached = locateCache.get(cacheKey);
      return cached ? { ...cached, alternatives: (cached.alternatives || []).slice() } : null;
    }
    const hits = search(name, { hall: hallHint, limit: 3 });
    if (!hits.length) {
      locateCache.set(cacheKey, null);
      return null;
    }
    const best = hits[0];
    const ambiguous = hits.length > 1 && hits[1].score > best.score - 0.05 && hits[1].name !== best.name;
    const result = { ...best, ambiguous, alternatives: hits.slice(1) };
    locateCache.set(cacheKey, result);
    return { ...result, alternatives: result.alternatives.slice() };
  }

  function nearbyBooths(hallId, x, y, radiusFt = 40, limit = 8) {
    const h = halls[hallId]; if (!h) return [];
    return h.booths
      .filter(b => b.n)
      .map(b => ({ b, d: distToBox(x, y, b.bb) }))
      .filter(o => o.d <= radiusFt)
      .sort((a, c) => a.d - c.d)
      .slice(0, limit)
      .map(o => ({ name: o.b.n, booth: o.b.b, x: o.b.x, y: o.b.y, distanceFt: Math.round(o.d) }));
  }

  /* ---- routing ---- */

  function toCell(h, x, y) {
    const g = h.grid;
    return [Math.floor((x - g.origin[0]) / g.cellFt), Math.floor((y - g.origin[1]) / g.cellFt)];
  }
  function cellCenter(h, c, r) {
    const g = h.grid;
    return [g.origin[0] + (c + 0.5) * g.cellFt, g.origin[1] + (r + 0.5) * g.cellFt];
  }

  /* Nearest walkable cell to a booth: breadth-first ring search from the booth center. */
  function accessCell(h, booth) {
    const g = h.grid; const [c0, r0] = toCell(h, booth.x, booth.y);
    for (let rad = 0; rad < 60; rad++) {
      let best = null, bd = Infinity;
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const c = c0 + dc, r = r0 + dr;
        if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) continue;
        if (h.cells[r * g.cols + c] === 0) { const d = dr * dr + dc * dc; if (d < bd) { bd = d; best = [c, r]; } }
      }
      if (best) return best;
    }
    return null;
  }

  function astarState(h, start, goal) {
    const g = h.grid, W = g.cols, H = g.rows, cells = h.cells;
    const N = W * H, s = start[1] * W + start[0], t = goal[1] * W + goal[0];
    const gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const hx = goal[0], hy = goal[1];
    const heur = i => { const dx = Math.abs((i % W) - hx), dy = Math.abs(((i / W) | 0) - hy); return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    const heap = new Heap(); gs[s] = 0; heap.push(heur(s), s);
    const D = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
    return { W, H, cells, t, gs, came, closed, heur, heap, D };
  }

  function astarStep(state) {
    const { W, H, cells, t, gs, came, closed, heur, heap, D } = state;
    const i = heap.pop(); if (closed[i]) return false; closed[i] = 1;
    if (i === t) return true;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy, w] of D) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (cells[j] || closed[j]) continue;
      if (dx && dy && (cells[y * W + nx] || cells[ny * W + x])) continue; // no corner cutting
      const ng = gs[i] + w; if (ng < gs[j]) { gs[j] = ng; came[j] = i; heap.push(ng + heur(j), j); }
    }
    return false;
  }

  function astarPath(state) {
    if (!state.closed[state.t]) return null;
    const out = []; for (let i = state.t; i !== -1; i = state.came[i]) out.push([i % state.W, (i / state.W) | 0]);
    return out.reverse();
  }

  function astar(h, start, goal) {
    const state = astarState(h, start, goal);
    while (state.heap.size) {
      if (astarStep(state)) break;
    }
    return astarPath(state);
  }

  /* AIUI 0.20 interrupts a script that stays synchronous for 2000 ms.
     QuickJS has no JIT, so a full-hall A* can exceed that budget even when
     Node finishes the same search in tens of milliseconds. Yield with a timer. */
  async function astarAsync(h, start, goal) {
    const state = astarState(h, start, goal);
    let sliceStart = Date.now();
    let pops = 0;
    while (state.heap.size) {
      if (astarStep(state)) break;
      pops += 1;
      if ((pops & 127) === 0 && Date.now() - sliceStart >= 12) {
        await yieldTick();
        sliceStart = Date.now();
      }
    }
    return astarPath(state);
  }

  /* Line-of-sight smoothing so the path follows aisles as straight runs. */
  function smooth(h, cellsPath) {
    if (cellsPath.length < 3) return cellsPath;
    const g = h.grid, W = g.cols;
    const clear = (a, b) => {
      const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2;
      for (let k = 0; k <= n; k++) {
        const x = Math.round(a[0] + (b[0] - a[0]) * k / n), y = Math.round(a[1] + (b[1] - a[1]) * k / n);
        if (h.cells[y * W + x]) return false;
      }
      return true;
    };
    const out = [cellsPath[0]]; let i = 0;
    while (i < cellsPath.length - 1) {
      let j = cellsPath.length - 1;
      while (j > i + 1 && !clear(cellsPath[i], cellsPath[j])) j--;
      out.push(cellsPath[j]); i = j;
    }
    return out;
  }

  async function smoothAsync(h, cellsPath) {
    if (cellsPath.length < 3) return cellsPath;
    const g = h.grid, W = g.cols;
    const clear = (a, b) => {
      const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 2;
      for (let k = 0; k <= n; k++) {
        const x = Math.round(a[0] + (b[0] - a[0]) * k / n), y = Math.round(a[1] + (b[1] - a[1]) * k / n);
        if (h.cells[y * W + x]) return false;
      }
      return true;
    };
    const out = [cellsPath[0]]; let i = 0;
    let sliceStart = Date.now();
    while (i < cellsPath.length - 1) {
      let j = cellsPath.length - 1;
      while (j > i + 1 && !clear(cellsPath[i], cellsPath[j])) {
        j--;
        if (Date.now() - sliceStart >= 12) {
          await yieldTick();
          sliceStart = Date.now();
        }
      }
      out.push(cellsPath[j]); i = j;
    }
    return out;
  }

  /* Pick the most visible named booth beside a point: close to it, and as big as possible. */
  function landmarkAt(h, x, y, exclude = new Set(), radius = 45) {
    let best = null, bs = -Infinity;
    for (const b of h.booths) {
      if (!b.n || exclude.has(b.b)) continue;
      const d = distToBox(x, y, b.bb); if (d > radius) continue;
      const area = (b.bb[2] - b.bb[0]) * (b.bb[3] - b.bb[1]);
      const s = Math.log(area + 1) * 6 - d - Math.max(0, shortName(b.n).length - 18) * 0.8;
      if (s > bs) { bs = s; best = b; }
    }
    return best;
  }

  function route(hallId, fromBoothId, toBoothId) {
    const h = halls[hallId];
    if (!h || !h.cells) return { error: 'hall-not-routable' };
    const A = h.boothById.get(fromBoothId), B = h.boothById.get(toBoothId);
    if (!A || !B) return { error: 'booth-not-found' };
    const s = accessCell(h, A), t = accessCell(h, B);
    if (!s || !t) return { error: 'no-access-cell' };
    const raw = astar(h, s, t);
    if (!raw) return { error: 'no-path' };
    return finishRoute(h, smooth(h, raw), A, B);
  }

  async function routeAsync(hallId, fromBoothId, toBoothId) {
    const h = halls[hallId];
    if (!h || !h.cells) return { error: 'hall-not-routable' };
    const A = h.boothById.get(fromBoothId), B = h.boothById.get(toBoothId);
    if (!A || !B) return { error: 'booth-not-found' };
    const s = accessCell(h, A), t = accessCell(h, B);
    if (!s || !t) return { error: 'no-access-cell' };
    await yieldTick();
    const raw = await astarAsync(h, s, t);
    if (!raw) return { error: 'no-path' };
    const smoothed = await smoothAsync(h, raw);
    return finishRoute(h, smoothed, A, B);
  }

  function finishRoute(h, cellsPath, A, B) {
    const pts = cellsPath.map(([c, r]) => cellCenter(h, c, r));
    let dist = 0; for (let i = 1; i < pts.length; i++) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return { path: pts, distanceFt: Math.round(dist), steps: directions(h, pts, A, B) };
  }

  /* Turn a polyline into short spoken/visible steps anchored on booth names.
     Turns under 35 deg are merged; left/right uses y-down screen coordinates. */
  function directions(h, pts, A, B) {
    const used = new Set([A.b, B.b]);
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      const len = Math.hypot(dx, dy); if (len < 1) continue;
      const last = segs[segs.length - 1];
      const ang = Math.atan2(dy, dx);
      if (last && Math.abs(angDiff(last.ang, ang)) < (35 * Math.PI) / 180) {
        last.to = pts[i]; last.len += len; last.ang = Math.atan2(last.to[1] - last.from[1], last.to[0] - last.from[0]);
      } else segs.push({ from: pts[i - 1], to: pts[i], len, ang });
    }
    // drop jitter: fold segments shorter than 15 ft into their neighbour
    for (let i = segs.length - 2; i >= 1; i--) {
      if (segs[i].len < 15) { const a = segs[i - 1], b = segs.splice(i, 1)[0]; a.to = b.to; a.len += b.len; a.ang = Math.atan2(a.to[1] - a.from[1], a.to[0] - a.from[0]); }
    }
    const steps = [];
    if (!segs.length) return [{ kind: 'arrive', text: `You're at ${B.n ? shortName(B.n) : 'booth ' + B.b}.`, booth: B.b }];
    // Step 1: no compass, so orient the wearer with a booth they can see down the first aisle.
    const first = segs[0];
    const ahead = landmarkAt(h, first.from[0] + Math.cos(first.ang) * Math.min(first.len, 60), first.from[1] + Math.sin(first.ang) * Math.min(first.len, 60), used);
    if (ahead) used.add(ahead.b);
    steps.push({ kind: 'start', text: ahead ? `Face ${shortName(ahead.n)} and walk ${round10(first.len)} ft.` : `Walk ${round10(first.len)} ft along the aisle.`,
                 landmark: ahead?.b || null, distanceFt: round10(first.len), at: first.from });
    for (let i = 1; i < segs.length; i++) {
      const prev = segs[i - 1], cur = segs[i];
      const turn = angDiff(prev.ang, cur.ang); // + = clockwise on screen = right (y down)
      const side = turn > 0 ? 'right' : 'left';
      const sharp = Math.abs(turn) > (120 * Math.PI) / 180;
      const lm = landmarkAt(h, cur.from[0], cur.from[1], used);
      if (lm) used.add(lm.b);
      steps.push({ kind: 'turn', side, sharp, landmark: lm?.b || null, distanceFt: round10(cur.len), at: cur.from,
                   text: `${sharp ? 'Turn back ' + side : 'Turn ' + side}${lm ? ' at ' + shortName(lm.n) : ''}, then ${round10(cur.len)} ft.` });
    }
    // long straight runs get "keep going past X" checkpoints every ~200 ft so the wearer can confirm progress
    const withCheckpoints = [];
    for (const st of steps) {
      withCheckpoints.push(st);
      const seg = segs[withCheckpoints.filter(x => x.kind !== 'pass').length - 1];
      if (!seg || seg.len < 260) continue;
      for (let d = 200; d < seg.len - 60; d += 200) {
        const px = seg.from[0] + Math.cos(seg.ang) * d, py = seg.from[1] + Math.sin(seg.ang) * d;
        const lm = landmarkAt(h, px, py, used, 35);
        if (!lm) continue;
        used.add(lm.b);
        withCheckpoints.push({ kind: 'pass', landmark: lm.b, at: [px, py], distanceFt: round10(seg.len - d),
                               text: `Keep going past ${shortName(lm.n)}.` });
      }
    }
    steps.length = 0; steps.push(...withCheckpoints);
    const end = segs[segs.length - 1].to;
    const side = sideOf(segs[segs.length - 1], B);
    steps.push({ kind: 'arrive', booth: B.b, at: end, text: `${B.n ? shortName(B.n) : 'Booth ' + B.b} is on your ${side}.` });
    return steps;
  }

  return { rows, halls, hallMeta, addHall, search, locateByName, nearbyBooths, route, routeAsync };
}

function yieldTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function sideOf(seg, booth) {
  const vx = Math.cos(seg.ang), vy = Math.sin(seg.ang);
  const wx = booth.x - seg.to[0], wy = booth.y - seg.to[1];
  const cross = vx * wy - vy * wx; // y down: + = right
  if (Math.hypot(wx, wy) < 6) return 'right here';
  return cross >= 0 ? 'right' : 'left';
}
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function round10(v) { return Math.max(10, Math.round(v / 10) * 10); }
function distToBox(x, y, bb) {
  const dx = Math.max(bb[0] - x, 0, x - bb[2]), dy = Math.max(bb[1] - y, 0, y - bb[3]);
  return Math.hypot(dx, dy);
}

/* Display name for the lens: drop legal suffixes, parentheticals and city prefixes. */
export function shortName(name) {
  let s = String(name || '').replace(/\(.*?\)/g, ' ');
  s = s.replace(/,?\s*\b(Inc|Incorporated|LLC|Ltd|Limited|Co|Corp|Corporation|Company|GmbH|AG|S\.?A|SRL|B\.?V|PLC|Pte|Pty)\b\.?/gi, ' ');
  s = s.replace(/\b(Technology|Technologies|Electronics|Electronic|Network|Intelligent|Information|Science and|Industrial|Group|Holdings|International)\b/gi, ' ');
  s = s.replace(/^(Shenzhen|Guangzhou|Shanghai|Beijing|Hangzhou|Dongguan|Ningbo|Suzhou|Xiamen|Zhuhai|Foshan|Wuhan|Chengdu|Nanjing|Qingdao)\s+/i, '');
  s = s.replace(/[\s,.]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  const words = s.split(' ');
  if (words.length > 3) s = words.slice(0, 3).join(' ');
  return s || String(name);
}
