/*
 * Phase 0 device-check helpers. Plain JS so Node tests can cover result
 * formatting without the glasses runtime.
 */

export const ONE_MB = 1024 * 1024;

export const TEST_IMAGE_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export function readInkVersion(nav) {
  try {
    const ink = nav && nav.versions && nav.versions.ink;
    return ink ? String(ink) : '';
  } catch (err) {
    return '';
  }
}

export function describeQuery(query) {
  if (!query || typeof query !== 'object') {
    return { openedWithArgs: false, summary: 'opened with no arguments' };
  }
  const keys = Object.keys(query).filter((key) => {
    const value = query[key];
    return value != null && String(value) !== '';
  });
  if (!keys.length) {
    return { openedWithArgs: false, summary: 'opened with no arguments' };
  }
  return {
    openedWithArgs: true,
    summary: keys.map((key) => key + '=' + String(query[key])).join(' '),
  };
}

export function makePayload(size) {
  const n = size == null ? ONE_MB : size;
  const unit = 'CESNAV01';
  let out = '';
  while (out.length < n) out += unit;
  return out.slice(0, n);
}

export function makeBytes(size) {
  const n = size == null ? ONE_MB : size;
  const bytes = new Uint8Array(n);
  for (let i = 0; i < n; i++) bytes[i] = i % 251;
  return bytes;
}

export function bytesMatch(written, read) {
  if (!written || !read || written.length !== read.length) return false;
  for (let i = 0; i < written.length; i++) {
    if (written[i] !== read[i]) return false;
  }
  return true;
}

export function keyCode(event) {
  if (!event) return '';
  return event.code || event.key || (event.detail && event.detail.code) || '';
}

export function isConfirm(code) {
  return code === 'Enter';
}

export function isBack(code) {
  return code === 'Backspace';
}

export function formatLine(label, value) {
  return String(label) + ': ' + String(value);
}

export function checkReport(state) {
  const s = state || {};
  return [
    formatLine('ink', s.ink || 'missing'),
    formatLine('voice', s.voice || 'not opened by voice'),
    formatLine('model', s.model || 'not run'),
    formatLine('camera', s.camera || 'not run'),
    formatLine('localStorage', s.localStorage || 'not run'),
    formatLine('opfs', s.opfs || 'not run'),
  ].join('\n');
}
