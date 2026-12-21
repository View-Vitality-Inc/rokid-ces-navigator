import assert from 'node:assert/strict';
import {
  DEMO_DESTINATIONS,
  DEMO_ORIGINS,
  DEMO_BRANDS,
  DEMO_SEARCHES,
  decodeQueryValue,
  readPageQuery,
  queryField,
  pickRows,
  moveIndex,
  navigateUrl,
} from '../agent/lib/page-args.js';

assert.equal(decodeQueryValue('Insta360'), 'Insta360');
assert.equal(decodeQueryValue('insta%20360'), 'insta 360');
assert.equal(decodeQueryValue('Hisense+Visual'), 'Hisense Visual');
assert.equal(decodeQueryValue(''), '');
assert.equal(decodeQueryValue(null), '');

assert.deepEqual(readPageQuery({ destination: 'Rokid', from: 'Insta%20360' }), {
  destination: 'Rokid',
  from: 'Insta 360',
});
assert.equal(queryField({ destination: ' Rokid ' }, 'destination'), 'Rokid');
assert.equal(queryField({}, 'destination'), '');
assert.equal(queryField({ query: 'hisense' }, ['query', 'q']), 'hisense');

assert.deepEqual(pickRows(['Rokid', 'Hisense'], 1), [
  { label: 'Rokid', on: false },
  { label: 'Hisense', on: true },
]);
assert.equal(moveIndex(0, 1, 3), 1);
assert.equal(moveIndex(0, -1, 3), 0);
assert.equal(moveIndex(2, 1, 3), 2);

assert.equal(
  navigateUrl('Rokid', 'Insta360'),
  '/pages/navigate/index?destination=Rokid&from=Insta360',
);
assert.match(navigateUrl('Play For Dream'), /destination=Play%20For%20Dream/);

assert.ok(DEMO_DESTINATIONS.includes('Rokid'));
assert.ok(DEMO_ORIGINS.includes('Insta360'));
assert.ok(DEMO_BRANDS.includes('Hisense'));
assert.ok(DEMO_SEARCHES.includes('Qualcomm'));

console.log('page-args PASS');
