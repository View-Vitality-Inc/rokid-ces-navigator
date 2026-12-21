import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agent = path.join(root, 'agent');

function read(rel) {
  return fs.readFileSync(path.join(agent, rel), 'utf8');
}

for (const rel of [
  'AGENTS.md',
  'app.json',
  'app.js',
  'pages/check/index.ink',
  'pages/navigate/index.ink',
  'pages/locate/index.ink',
  'pages/find/index.ink',
  'lib/locate.js',
  'lib/find.js',
  'lib/device-check.js',
  'lib/page-args.js',
  'lib/navcore.js',
  'lib/trip.js',
  'lib/speech.js',
  'lib/listen.js',
  'data/manifest.json',
  'data/exhibitors.json',
  'assets/icon.png',
]) {
  assert.equal(fs.existsSync(path.join(agent, rel)), true, rel + ' missing');
}

const app = JSON.parse(read('app.json'));
assert.equal(app.pages[0], 'pages/navigate/index');
assert.equal(app.entryPagePath, 'pages/navigate/index');
assert.ok(app.pages.includes('pages/locate/index'));
assert.ok(app.pages.includes('pages/find/index'));

const find = readDef('pages/find/index.ink');
assert.match(find.def.description, /Searches CES exhibitors/);
assert.equal(find.def.schema.data.properties.query.type, 'string');
assert.match(find.ink, /queryField/);
assert.match(find.ink, /SpeechRecognition|createPageListener/);
assert.match(find.ink, /onVoiceWakeup/);
assert.match(find.ink, /DEMO_SEARCHES/);
assert.match(find.ink, /<input /);
assert.equal(find.ink.includes('GlobalHook'), false);
assert.match(find.ink, /font-size: 15px/);
assert.equal(find.ink.includes('linear-gradient'), false);
assert.ok(app.pages.includes('pages/check/index'));

const locate = readDef('pages/locate/index.ink');
assert.match(locate.def.description, /brand they say/);
assert.equal(locate.def.schema.data.properties.brand.type, 'string');
assert.match(locate.ink, /queryField/);
assert.match(locate.ink, /SpeechRecognition|createPageListener/);
assert.match(locate.ink, /onVoiceWakeup/);
assert.match(locate.ink, /DEMO_BRANDS/);
assert.match(locate.ink, /choice.on/);
assert.equal(locate.ink.includes('GlobalHook'), false);
assert.match(locate.ink, /font-size: 15px/);
assert.equal(locate.ink.includes('linear-gradient'), false);
assert.deepEqual(app.permissions, ['CAMERA', 'RECORD_AUDIO']);

function readDef(rel) {
  const ink = read(rel);
  const defMatch = ink.match(/<script def>\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(defMatch, rel + ' script def missing');
  return { ink, def: JSON.parse(defMatch[1]) };
}

const check = readDef('pages/check/index.ink');
assert.match(check.def.description, /device check/i);
assert.equal(check.def.description.includes('open CES Navigator'), false);
assert.equal(check.ink.includes('GlobalHook'), false);
assert.match(check.ink, /probeOpfs/);
assert.equal(check.ink.includes('removeEntry(OPFS_NAME)'), false);
assert.match(check.ink, /slice\(0, 42\)/);
assert.equal(check.ink.includes('slice(0, 80)'), false);

const nav = readDef('pages/navigate/index.ink');
assert.match(nav.def.description, /booth at CES/);
assert.equal(nav.def.schema.data.properties.destination.type, 'string');
assert.match(nav.ink, /queryField/);
assert.match(nav.ink, /SpeechRecognition|createPageListener/);
assert.match(nav.ink, /onVoiceWakeup/);
assert.match(nav.ink, /planTripAsync/);
assert.match(nav.ink, /DEMO_DESTINATIONS/);
assert.match(nav.ink, /<input /);
assert.match(nav.ink, /<canvas id="minimap"/);
assert.match(nav.ink, /font-size: 15px/);
assert.match(nav.ink, /font-size: 24px/);
assert.match(nav.ink, /hud\.verb \+ '  ' \+ hud\.progress/);
assert.match(nav.ink, /justify-content: space-between/);
assert.equal(nav.ink.includes('width: 480px'), false);
assert.equal(nav.ink.includes('ink:if="{{progress}}"'), false);
assert.equal(nav.ink.includes('linear-gradient'), false);
assert.equal(nav.ink.includes('GlobalHook'), false);
assert.match(nav.ink, /speech|speakOnce/);
assert.match(nav.ink, /onKeyDown/);
assert.match(nav.ink, /planTripAsync/);
assert.match(read('lib/navcore.js'), /routeAsync/);

const speech = read('lib/speech.js');
assert.match(speech, /synthesize/);
assert.match(speech, /SpeechAudioPlayer/);
assert.equal(speech.includes('.speak('), false);

const agents = read('AGENTS.md');
assert.match(agents, /short and spoken-first/i);
assert.match(agents, /Camera locate runs only after/);
assert.match(agents, /Opening CES Navigator by name starts on Navigate/);

const appJs = read('app.js');
assert.match(appJs, /export default/);
assert.equal(appJs.includes('App('), false);

console.log('agent-structure PASS');
