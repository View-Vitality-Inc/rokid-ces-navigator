import { shortName } from './navcore.js';

export function findRows(nav, manifest, query, here) {
  const q = String(query || '').trim();
  if (!q) return { status: 'empty', message: 'Say a company or booth.', rows: [] };
  const hits = nav.search(q, { hall: here && here.hall, limit: 5 });
  if (!hits.length) return { status: 'none', message: 'No match for ' + q + '.', rows: [] };
  return {
    status: 'results',
    message: hits.length + ' matches. Top one, ' + shortName(hits[0].name) + '.',
    rows: hits.map((hit) => formatRow(hit, manifest, here)),
  };
}

export function formatRow(hit, manifest, here) {
  const hall = ((manifest && manifest.halls) || []).find((item) => item.id === hit.hall);
  const hallName = hall && hall.name ? String(hall.name).replace(/,\s*/g, ' ') : hit.hall;
  let distance = hallName;
  if (here && here.hall === hit.hall && here.x != null && here.y != null) {
    distance = '~' + Math.round(Math.hypot(hit.x - here.x, hit.y - here.y)) + ' ft';
  }
  return {
    name: shortName(hit.name),
    fullName: hit.name,
    booth: hit.booth,
    hall: hit.hall,
    hallName,
    distance,
    label: shortName(hit.name) + '  ' + hit.hall + '/' + hit.booth + '  ' + distance,
  };
}
