import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createNav } from '../lib/navcore.js';
import { resolveBrand, parseSignJson, matchSign, cameraLocateAllowed } from '../agent/lib/locate.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../data/dist/' + p, import.meta.url)));
const manifest = read('manifest.json');
const nav = createNav(read('exhibitors.json'), manifest);
nav.addHall(read('halls/B.json'));

const insta = resolveBrand(nav, 'insta 360', 'B');
assert.equal(insta.status, 'matched');
assert.equal(insta.match.name, 'Insta360');
assert.equal(insta.match.hall, 'B');

const hisense = resolveBrand(nav, 'Hisense', 'B');
assert.equal(hisense.match.booth, '27300');
assert.equal(hisense.match.hall, 'B');

const empty = resolveBrand(nav, '', null);
assert.equal(empty.status, 'need-brand');

const parsed = parseSignJson('noise {"brands":[{"text":"Hisense","confidence":0.9}],"boothNumber":"27300"} tail');
assert.equal(parsed.boothNumber, '27300');
const fromSign = matchSign(nav, parsed, 'B');
assert.equal(fromSign.status, 'matched');
assert.equal(fromSign.match.booth, '27300');

assert.equal(cameraLocateAllowed({ camera: 'camera: click to run' }), false);
assert.equal(cameraLocateAllowed({ camera: 'camera: fail 47 ms Failed to open browser media stream' }), false);
assert.equal(cameraLocateAllowed({ camera: 'camera: ok 420 ms 12000 B' }), true);

console.log('locate PASS');
