/*
 * Load bundled booth JSON from the agent package. Local packaged fetch only.
 * No remote refresh in the MVP.
 */

export async function loadJson(path, fetchFn) {
  const fetchImpl = fetchFn || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) throw new Error('fetch missing');
  const candidates = [path, path.replace(/^\//, ''), '.' + path];
  let lastError = null;
  for (const url of candidates) {
    try {
      const res = await fetchImpl(url);
      if (!res) continue;
      if (res.ok === false && res.status && res.status !== 0) continue;
      return await res.json();
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('could not load ' + path);
}
