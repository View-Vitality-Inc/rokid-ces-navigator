/*
 * Page invocation arguments. Voice routing and wx.navigateTo both land in
 * onLoad(query). Decode values, accept the documented schema fields, and
 * provide demo booth names so a page opened with no arguments can still be
 * exercised with temple click and swipe.
 */

export const DEMO_DESTINATIONS = ['Rokid', 'Hisense', 'Qualcomm'];
export const DEMO_ORIGINS = ['Insta360', 'Hisense', 'Sony'];
export const DEMO_BRANDS = ['Insta360', 'Hisense', 'Rokid'];
export const DEMO_SEARCHES = ['Rokid', 'Hisense', 'Qualcomm'];

export function decodeQueryValue(value) {
  if (value == null) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' ')).trim();
  } catch (err) {
    return raw;
  }
}

export function readPageQuery(query) {
  const src = query && typeof query === 'object' ? query : {};
  const out = {};
  for (const key of Object.keys(src)) {
    out[key] = decodeQueryValue(src[key]);
  }
  return out;
}

export function queryField(query, names) {
  const src = readPageQuery(query);
  const keys = Array.isArray(names) ? names : [names];
  for (const key of keys) {
    const value = src[key];
    if (value) return value;
  }
  return '';
}

export function pickRows(labels, selected) {
  const index = Math.max(0, Math.min(selected || 0, Math.max(labels.length - 1, 0)));
  return labels.map((label, i) => ({
    label,
    on: i === index,
  }));
}

export function moveIndex(current, delta, length) {
  if (!length) return 0;
  return Math.max(0, Math.min((current || 0) + delta, length - 1));
}

export function navigateUrl(destination, from) {
  let url = '/pages/navigate/index?destination=' + encodeURIComponent(destination || '');
  if (from) url += '&from=' + encodeURIComponent(from);
  return url;
}
