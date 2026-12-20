export function keyCode(event) {
  if (!event) return '';
  return event.code || event.key || (event.detail && event.detail.code) || '';
}

export function isAdvance(code) {
  return code === 'Enter' || code === 'ArrowDown';
}

export function isRetreat(code) {
  return code === 'Backspace' || code === 'ArrowUp';
}
