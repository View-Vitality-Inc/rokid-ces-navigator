import { shortName } from './navcore.js';

export function resolveBrand(nav, brand, hallHint) {
  const query = String(brand || '').trim();
  if (!query) {
    return { status: 'need-brand', message: 'Say the brand you are at.' };
  }
  const match = nav.locateByName(query, hallHint || null);
  if (!match) {
    return { status: 'none', message: 'No match for ' + query + '.' };
  }
  if (match.score < 0.75 || match.ambiguous) {
    const choices = [match].concat(match.alternatives || []).slice(0, 3);
    return {
      status: 'choices',
      message: 'Did you mean ' + choices.map((item) => shortName(item.name)).join(' / ') + '?',
      match,
      choices,
    };
  }
  return { status: 'matched', match, message: hereMessage(match) };
}

export function hereMessage(match) {
  if (!match) return '';
  return 'You are at ' + shortName(match.name) + ', booth ' + match.booth + '.';
}

export function parseSignJson(text) {
  const raw = String(text || '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    return { brands: [], boothNumber: null };
  }
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    const brands = Array.isArray(parsed.brands) ? parsed.brands : [];
    return {
      brands: brands
        .filter((item) => item && item.text)
        .map((item) => ({
          text: String(item.text),
          confidence: Number(item.confidence) || 0,
        })),
      boothNumber: parsed.boothNumber ? String(parsed.boothNumber) : null,
    };
  } catch (err) {
    return { brands: [], boothNumber: null };
  }
}

export function matchSign(nav, sign, hallHint) {
  if (sign && sign.boothNumber && hallHint && nav.halls[hallHint]) {
    const booth = nav.halls[hallHint].boothById.get(sign.boothNumber);
    if (booth) {
      return {
        status: 'matched',
        match: {
          name: booth.n || ('booth ' + booth.b),
          booth: booth.b,
          hall: hallHint,
          x: booth.x,
          y: booth.y,
          score: 1,
        },
        message: hereMessage({
          name: booth.n || ('booth ' + booth.b),
          booth: booth.b,
        }),
      };
    }
  }
  const brands = (sign && sign.brands) || [];
  let best = null;
  for (const brand of brands) {
    const hits = nav.search(brand.text, { hall: hallHint || null, limit: 3 });
    if (!hits.length) continue;
    if (!best || hits[0].score > best.score) best = hits[0];
  }
  if (!best) return { status: 'none', message: 'Could not read that sign. Say the brand.' };
  return resolveBrand(nav, best.name, hallHint);
}

export function cameraLocateAllowed(check) {
  const camera = check && (check.camera || check.cameraLine || '');
  return /(?:^|:\s*)ok\b/.test(String(camera));
}
