import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createNav } from '../lib/navcore.js';
import { findRows } from '../agent/lib/find.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../data/dist/' + p, import.meta.url)));
const manifest = read('manifest.json');
const nav = createNav(read('exhibitors.json'), manifest);

const found = findRows(nav, manifest, 'rokid', null);
assert.equal(found.status, 'results');
assert.ok(found.rows.length >= 1);
assert.equal(found.rows[0].name, 'Rokid');
assert.equal(found.rows[0].booth, '20821');
assert.equal(found.rows[0].hall, 'B');

const local = findRows(nav, manifest, 'hisense', { hall: 'B', x: 0, y: 0 });
assert.match(local.rows[0].distance, /ft$/);

const none = findRows(nav, manifest, 'xyzzy nothing', null);
assert.equal(none.status, 'none');

console.log('find PASS');
