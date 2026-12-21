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

export function opfsWriteValue(bytes) {
  if (typeof Blob === 'function') return new Blob([bytes]);
  return bytes;
}

export async function probeOpfs(storage, opts) {
  const options = opts || {};
  const name = options.name || 'ces-check-1mb.bin';
  const size = options.size == null ? ONE_MB : options.size;
  let step = 'start';
  try {
    if (!storage || !storage.getDirectory) return 'unavailable';
    step = 'getDirectory';
    const root = await storage.getDirectory();
    step = 'getFileHandle';
    const handle = await root.getFileHandle(name, { create: true });
    step = 'createWritable';
    const writer = await handle.createWritable();
    const written = makeBytes(size);
    step = 'write';
    try {
      await writer.write(opfsWriteValue(written));
    } catch (writeErr) {
      await writer.write(written);
    }
    step = 'close';
    await writer.close();
    step = 'getFile';
    const snapshot = await handle.getFile();
    step = 'arrayBuffer';
    const buffer = await snapshot.arrayBuffer();
    const read = new Uint8Array(buffer);
    step = 'removeEntry';
    // AIUI's OPFS binding documents removeEntry(name, { recursive? }). A
    // one-argument call throws "1 argument(s) while 2 where expected".
    await root.removeEntry(name, { recursive: false });
    if (bytesMatch(written, read)) return 'ok ' + formatBytes(size);
    return 'mismatch len ' + read.length;
  } catch (err) {
    const errName = err && err.name ? err.name : '';
    const message = err && err.message ? err.message : String(err);
    return 'fail ' + step + ' ' + errName + ' ' + message;
  }
}

function formatBytes(size) {
  if (size === ONE_MB) return '1 MB';
  return String(size) + ' B';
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
