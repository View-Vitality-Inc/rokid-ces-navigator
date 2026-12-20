import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agent = path.join(root, 'agent');

function read(rel) {
  return fs.readFileSync(path.join(agent, rel), 'utf8');
}

for (const rel of ['AGENTS.md', 'app.json', 'app.js', 'pages/check/index.ink', 'lib/device-check.js', 'lib/navcore.js', 'data/manifest.json', 'data/exhibitors.json']) {
  assert.equal(fs.existsSync(path.join(agent, rel)), true, rel + ' missing');
}

const app = JSON.parse(read('app.json'));
assert.deepEqual(app.pages, ['pages/check/index']);
assert.deepEqual(app.permissions, ['CAMERA']);
assert.equal(app.permissions.includes('RECORD_AUDIO'), false);

const ink = read('pages/check/index.ink');
const defMatch = ink.match(/<script def>\s*([\s\S]*?)\s*<\/script>/);
assert.ok(defMatch, 'script def missing');
const def = JSON.parse(defMatch[1]);
assert.match(def.description, /device check/i);
assert.equal(def.schema.data.properties.note.type, 'string');
assert.match(ink, /<page>/);
assert.match(ink, /export default/);
assert.equal(ink.includes('Page('), false);
assert.equal(ink.includes('GlobalHook'), false);
assert.match(ink, /navigator\.versions|readInkVersion/);
assert.match(ink, /LanguageModel/);
assert.match(ink, /telephoto/);
assert.match(ink, /font-size: 15px/);

const setup = ink.match(/<script setup>\s*([\s\S]*?)\s*<\/script>/);
assert.ok(setup, 'script setup missing');
assert.match(setup[1], /from 'language-model'/);
assert.match(setup[1], /onKeyDown/);

const appJs = read('app.js');
assert.match(appJs, /export default/);
assert.equal(appJs.includes('App('), false);

console.log('agent-structure PASS');
