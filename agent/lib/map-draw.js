/*
 * North-up mini-map. x right, y down. Redraw only when the step changes.
 * No CSS mask. Glow is a wider dim stroke under a narrower bright stroke.
 */

const SIZE = 140;
const VIEW_FT = 120;

export function drawMiniMap(ctx, opts) {
  if (!ctx) return;
  const hall = opts && opts.hall;
  const here = opts && opts.here;
  const dest = opts && opts.dest;
  const path = (opts && opts.path) || [];
  const stepIndex = (opts && opts.stepIndex) || 0;
  const steps = (opts && opts.steps) || [];

  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = 'rgba(64,255,94,0.40)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, SIZE - 1, SIZE - 1);

  if (!here) {
    ctx.flush && ctx.flush();
    return;
  }

  const cx = here.x;
  const cy = here.y;
  const scale = SIZE / VIEW_FT;
  const toMap = (x, y) => [
    SIZE / 2 + (x - cx) * scale,
    SIZE / 2 + (y - cy) * scale,
  ];

  if (hall && hall.booths) {
    ctx.strokeStyle = 'rgba(64,255,94,0.20)';
    ctx.lineWidth = 1;
    for (const booth of hall.booths) {
      if (!booth.bb) continue;
      const [x0, y0] = toMap(booth.bb[0], booth.bb[1]);
      const [x1, y1] = toMap(booth.bb[2], booth.bb[3]);
      const w = x1 - x0;
      const h = y1 - y0;
      if (x1 < 0 || y1 < 0 || x0 > SIZE || y0 > SIZE) continue;
      ctx.strokeRect(x0, y0, w, h);
    }
  }

  const next = steps[Math.min(stepIndex + 1, Math.max(steps.length - 1, 0))];
  if (hall && next && next.landmark && hall.boothById) {
    const booth = hall.boothById.get(next.landmark);
    if (booth && booth.bb) {
      const [x0, y0] = toMap(booth.bb[0], booth.bb[1]);
      const [x1, y1] = toMap(booth.bb[2], booth.bb[3]);
      ctx.fillStyle = 'rgba(64,255,94,0.40)';
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.strokeStyle = '#40ff5e';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  if (path.length > 1) {
    const walkedUntil = stepPointIndex(path, steps, stepIndex);
    strokePath(ctx, path, toMap, 0, walkedUntil, 'rgba(64,255,94,0.20)', 3);
    strokePath(ctx, path, toMap, walkedUntil, path.length - 1, 'rgba(64,255,94,0.20)', 8);
    strokePath(ctx, path, toMap, walkedUntil, path.length - 1, '#40ff5e', 3);
  }

  if (dest) {
    const [dx, dy] = toMap(dest.x, dest.y);
    ctx.strokeStyle = '#40ff5e';
    ctx.lineWidth = 2;
    ctx.strokeRect(dx - 4, dy - 4, 8, 8);
  }

  const [ux, uy] = toMap(here.x, here.y);
  ctx.fillStyle = '#40ff5e';
  ctx.beginPath();
  ctx.arc(ux, uy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(64,255,94,0.40)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ux, uy, 7, 0, Math.PI * 2);
  ctx.stroke();

  if (ctx.flush) ctx.flush();
}

function strokePath(ctx, path, toMap, from, to, color, width) {
  if (to <= from) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  const start = toMap(path[from][0], path[from][1]);
  ctx.moveTo(start[0], start[1]);
  for (let i = from + 1; i <= to && i < path.length; i++) {
    const pt = toMap(path[i][0], path[i][1]);
    ctx.lineTo(pt[0], pt[1]);
  }
  ctx.stroke();
}

function stepPointIndex(path, steps, stepIndex) {
  const step = steps[stepIndex];
  if (!step || !step.at) return 0;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = Math.hypot(path[i][0] - step.at[0], path[i][1] - step.at[1]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
