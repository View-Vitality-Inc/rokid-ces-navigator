export function keyCode(event) {
  if (!event) return '';
  if (event.code) return event.code;
  if (event.key) return event.key;
  const detail = event.detail;
  if (detail && detail.code) return detail.code;
  if (detail && detail.key) return detail.key;
  return '';
}

export function pickerDelta(code) {
  if (code === 'ArrowDown' || code === 'ArrowRight') return 1;
  if (code === 'ArrowUp' || code === 'ArrowLeft') return -1;
  return 0;
}

export function createGestureGate(windowMs) {
  const wait = windowMs == null ? 350 : windowMs;
  let lastConfirm = 0;
  let lastMove = 0;
  return {
    allowConfirm(now) {
      const t = now == null ? Date.now() : now;
      if (t - lastConfirm < wait) return false;
      lastConfirm = t;
      return true;
    },
    allowMove(now) {
      const t = now == null ? Date.now() : now;
      if (t - lastMove < 250) return false;
      lastMove = t;
      return true;
    },
  };
}

export function isAdvance(code) {
  return code === 'Enter' || code === 'ArrowDown';
}

export function isRetreat(code) {
  return code === 'Backspace' || code === 'ArrowUp';
}
