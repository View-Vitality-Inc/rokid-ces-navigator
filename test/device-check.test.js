import assert from 'node:assert/strict';
import {
  ONE_MB,
  TEST_IMAGE_DATA_URL,
  readInkVersion,
  describeQuery,
  makePayload,
  makeBytes,
  bytesMatch,
  probeOpfs,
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

assert.equal(await probeOpfs(null), 'unavailable');

function memoryOpfs(requireRemoveOptions) {
  const files = new Map();
  return {
    async getDirectory() {
      return {
        async getFileHandle(name, opts) {
          if (!opts || opts.create !== true) throw new Error('create required');
          if (!files.has(name)) files.set(name, new Uint8Array());
          return {
            async createWritable() {
              let buffer = new Uint8Array();
              return {
                async write(value) {
                  if (value instanceof Uint8Array) buffer = value;
                  else if (value && typeof value.arrayBuffer === 'function') {
                    buffer = new Uint8Array(await value.arrayBuffer());
                  } else {
                    throw new Error('unsupported write value');
                  }
                },
                async close() {
                  files.set(name, buffer);
                },
              };
            },
            async getFile() {
              const data = files.get(name) || new Uint8Array();
              return {
                async arrayBuffer() {
                  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
                },
              };
            },
          };
        },
        async removeEntry(name, opts) {
          if (requireRemoveOptions && arguments.length < 2) {
            throw new TypeError('Error calling function with 1 argument(s) while 2 where expected');
          }
          files.delete(name);
          return opts;
        },
      };
    },
  };
}

assert.equal(await probeOpfs(memoryOpfs(true), { size: 32 }), 'ok 32 B');
assert.equal(await probeOpfs({
  async getDirectory() {
    return {
      async getFileHandle() {
        throw new TypeError('Error calling function with 1 argument(s) while 2 where expected');
      },
    };
  },
}, { size: 8 }), 'fail getFileHandle TypeError Error calling function with 1 argument(s) while 2 where expected');

console.log('device-check PASS');
