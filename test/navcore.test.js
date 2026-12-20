import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createNav } from '../lib/navcore.js';
const read = p => JSON.parse(fs.readFileSync(new URL('../data/dist/' + p, import.meta.url)));
const nav = createNav(read('exhibitors.json'), read('manifest.json'));
for (const id of ['B', 'D', 'NN', 'M', 'X', 'A', 'C']) nav.addHall(read(`halls/${id}.json`));

const show = (q, h) => console.log(q.padEnd(22), JSON.stringify(nav.search(q, { hall: h, limit: 3 }).map(r => `${r.name} ${r.hall}/${r.booth} ${r.score}`)));
for (const q of ['Rokid', 'rokid glasses', 'Insta 360', 'samsung', 'sony', 'LG', 'hisense', 'TCL', 'Play for dream', 'qualcom', 'xyzzy nothing']) show(q);

const rokid = nav.locateByName('Rokid');
assert.equal(rokid.hall, 'B'); assert.equal(rokid.booth, '20821');
assert.deepEqual(nav.search('xyzzy nothing'), []);

// route inside Central Hall from a few starting booths to Rokid
const starts = ['Insta360', 'Hisense', 'Sony', 'Panasonic'].map(n => nav.locateByName(n, 'B')).filter(r => r && r.hall === 'B');
let t0 = Date.now(), ok = 0;
for (const s of starts) {
  const r = nav.route('B', s.booth, rokid.booth);
  if (r.error) { console.log('route error', s.name, r.error); continue; }
  ok++;
  console.log(`\n${s.name} (${s.booth}) -> Rokid: ${r.distanceFt} ft, ${r.path.length} pts`);
  r.steps.forEach((st, i) => console.log(`  ${i + 1}. ${st.text}`));
}
console.log('\nroutes ok', ok, '/', starts.length, 'in', Date.now() - t0, 'ms');
assert.ok(ok >= 2);
console.log('near Rokid:', JSON.stringify(nav.nearbyBooths('B', rokid.x, rokid.y, 30, 5).map(b => b.name)));
// whole-show timing: 200 random routes in the biggest hall
const D = nav.halls['D']; const named = D.booths.filter(b => b.n);
t0 = Date.now(); let fails = 0;
for (let i = 0; i < 200; i++) { const a = named[(i * 7919) % named.length], b = named[(i * 104729 + 13) % named.length]; if (nav.route('D', a.b, b.b).error) fails++; }
console.log('hall D: 200 routes in', Date.now() - t0, 'ms, failures', fails);
console.log('PASS');
