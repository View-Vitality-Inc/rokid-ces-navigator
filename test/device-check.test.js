import assert from 'node:assert/strict';
import {
  ONE_MB,
  TEST_IMAGE_DATA_URL,
  readInkVersion,
  describeQuery,
  makePayload,
  makeBytes,
  bytesMatch,
  keyCode,
  isConfirm,
  isBack,
  checkReport,
} from '../agent/lib/device-check.js';

assert.equal(readInkVersion({ versions: { ink: '0.21.1-RC-20261207-115832' } }), '0.21.1-RC-20261207-115832');
assert.equal(readInkVersion({}), '');
assert.equal(readInkVersion(null), '');

assert.deepEqual(describeQuery({}), { openedWithArgs: false, summary: 'opened with no arguments' });
assert.equal(describeQuery({ note: 'Hisense' }).openedWithArgs, true);
assert.match(describeQuery({ note: 'Hisense' }).summary, /note=Hisense/);

const payload = makePayload(ONE_MB);
assert.equal(payload.length, ONE_MB);
assert.equal(makePayload(8), 'CESNAV01');

const bytes = makeBytes(32);
assert.equal(bytes.length, 32);
assert.equal(bytesMatch(bytes, makeBytes(32)), true);
assert.equal(bytesMatch(bytes, makeBytes(31)), false);

assert.equal(keyCode({ code: 'Enter' }), 'Enter');
assert.equal(isConfirm('Enter'), true);
assert.equal(isBack('Backspace'), true);
assert.equal(isConfirm('GlobalHook'), false);
assert.equal(isBack('GlobalHook'), false);

assert.match(TEST_IMAGE_DATA_URL, /^data:image\/png;base64,/);
assert.match(checkReport({ ink: '0.21.1' }), /ink: 0.21.1/);

console.log('device-check PASS');
