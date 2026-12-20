import assert from 'node:assert/strict';
import { spokenQuery, finalTranscript, createPageListener } from '../agent/lib/listen.js';

assert.equal(spokenQuery("I'm at insta 360"), 'insta 360');
assert.equal(spokenQuery('I am at Insta360'), 'Insta360');
assert.equal(spokenQuery('take me to Rokid'), 'Rokid');
assert.equal(spokenQuery('Rokid'), 'Rokid');
assert.equal(spokenQuery(''), '');

assert.equal(finalTranscript(null), '');
assert.equal(finalTranscript({ results: [{ 0: { transcript: 'interim' }, isFinal: false }] }), '');
assert.equal(
  finalTranscript({ resultIndex: 0, results: [{ 0: { transcript: ' insta 360 ' }, isFinal: true }] }),
  'insta 360',
);

const missing = createPageListener({}, {});
assert.equal(missing.available, false);
assert.deepEqual(missing.start(), { ok: false, error: 'SpeechRecognition unavailable' });

let started = 0;
let delivered = '';
function FakeRecognition() {
  this.lang = '';
  this.interimResults = true;
}
FakeRecognition.prototype.start = function start() {
  started += 1;
  this.onresult({
    resultIndex: 0,
    results: [{ 0: { transcript: "I'm at insta 360" }, isFinal: true }],
  });
};
FakeRecognition.prototype.abort = function abort() {};

const listener = createPageListener({
  onFinal(text) {
    delivered = text;
  },
}, { SpeechRecognition: FakeRecognition });
assert.equal(listener.available, true);
assert.equal(listener.start().ok, true);
assert.equal(started, 1);
assert.equal(delivered, "I'm at insta 360");
assert.equal(spokenQuery(delivered), 'insta 360');

console.log('listen PASS');
