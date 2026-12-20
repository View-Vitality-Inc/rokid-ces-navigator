import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createNav } from '../lib/navcore.js';
import { planTrip, hudFromStep } from '../agent/lib/trip.js';
import { clipWords, timedGateMs, speakOnce } from '../agent/lib/speech.js';
import { isAdvance, isRetreat, keyCode } from '../agent/lib/keys.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../data/dist/' + p, import.meta.url)));
const manifest = read('manifest.json');
const nav = createNav(read('exhibitors.json'), manifest);
for (const id of ['B', 'D', 'NN', 'M', 'X', 'A', 'C']) nav.addHall(read('halls/' + id + '.json'));

const plan = planTrip(nav, manifest, { destination: 'Rokid', from: 'Insta360' }, null);
assert.equal(plan.status, 'route');
assert.equal(plan.steps[0].text, 'Face XReal and walk 30 ft.');
assert.equal(plan.steps[1].text, 'Turn right at Chicken Run, then 120 ft.');
assert.equal(plan.steps[plan.steps.length - 1].text, 'Rokid is on your left.');

const hud = hudFromStep(plan.steps[0], 0, plan.steps.length, plan.steps[1]);
assert.equal(hud.verb, 'FACE');
assert.equal(hud.hero, 'XReal');

const cross = planTrip(nav, manifest, { destination: 'Qualcomm', from: 'Insta360' }, null);
assert.equal(cross.status, 'cross-hall');
assert.match(cross.message, /Head there, then say where am I/);

const missing = planTrip(nav, manifest, { destination: 'Rokid' }, null);
assert.equal(missing.status, 'need-from');

assert.equal(clipWords('Face XReal and walk 30 ft now please extra'), 'Face XReal and walk 30 ft now please');
assert.ok(timedGateMs('Turn right') >= 1200);
assert.equal(isAdvance('Enter'), true);
assert.equal(isAdvance('ArrowDown'), true);
assert.equal(isRetreat('Backspace'), true);
assert.equal(isRetreat('ArrowUp'), true);
assert.equal(isAdvance('GlobalHook'), false);
assert.equal(keyCode({ code: 'Enter' }), 'Enter');

const spoken = await speakOnce('Face XReal and walk 30 ft.', {
  wait: async () => {},
});
assert.equal(spoken.mode, 'timed');

console.log('trip PASS');
console.log(plan.steps.map((step, i) => (i + 1) + '. ' + step.text).join('\n'));
