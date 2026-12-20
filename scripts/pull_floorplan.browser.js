/*
 * Pull the CES 2027 floor plan (every hall) and save it as ces27_floorplan_raw.json.
 *
 * HOW TO RUN (about 30 seconds):
 *   1. Open https://exhibitors.ces.tech/8_0/floorplan/index.cfm in a desktop browser and let it load.
 *   2. Open DevTools > Console, paste this whole file, press Enter.
 *   3. The browser downloads ces27_floorplan_raw.json. Move it to data/ and run:
 *        python3 scripts/build_dataset.py
 *
 * Why the browser: the floor-plan endpoint answers only same-site XHR requests (it returns 403
 * without the X-Requested-With header and the site's own context). This is the same data the
 * public floor-plan page loads for itself. Unofficial; keep it to personal use and don't republish it.
 *
 * Hall IDs: if CES adds a hall, the page requests GetBGTileDims for it on load. Check the
 * Network tab for new hallid= values and add them to HALL_IDS.
 */
(async () => {
  const SHOW = 'CES27';
  const HALL_IDS = ['NN','EE','RR','N','A','E','B','L','D','C','M','X','H','Y','J','K','U','GG','Z','UU','CC','SS','DD','II','AA','BB','JJ','PP','QQ','P','W','YY','ZZ','O','AAA','F','FF','FFF','G','TT','MM'];
  const H = { headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json, text/javascript, */*; q=0.01' } };
  const R = Math.round;
  const api = (action, hall, extra = '') =>
    fetch(`/8_0/floorplan/remote-proxy.cfm?action=${action}&method=${action}&showid=${SHOW}&hallid=${hall}${extra}`, H).then(r => {
      if (!r.ok) throw new Error(`${action} ${hall}: HTTP ${r.status}`);
      return r.json();
    });
  const out = { pulledAt: new Date().toISOString(), units: 'inches (Map Your Show CAD, imperial)', halls: [], errors: [] };
  for (const h of HALL_IDS) {
    try {
      const dj = await api('GetBGTileDims', h);
      const dc = dj.data.COLUMNS, dd = dj.data.DATA[0] || [], g = k => dd[dc.indexOf(k)];
      const bj = await api('GetBoothByHall', h, '&selectedbooth=&regid=0');
      const c = bj.data.COLUMNS, i = n => c.indexOf(n);
      const hall = { id: h, name: g('DISPLAY'), venue: g('VENUEID'), level: g('LEVEL'), order: g('DISPLAYORDER'),
                     hasWalkMatrix: !!g('WALKABLEMATRIX'), booths: [], landmarks: [], links: [] };
      if (g('WALKABLEMATRIX')) hall.walkMatrix = g('WALKABLEMATRIX');
      for (const r of bj.data.DATA) {
        const t = r[i('OBJECTTYPE')];
        let p = {}; try { p = JSON.parse(r[i('FEATUREPROPERTIES')]).properties || {}; } catch (e) {}
        const geo = p.CADGeometry;
        if (t === 'booth') {
          const co = p.centerObj || {};
          const ring = geo && geo.type === 'Polygon' ? geo.coordinates[0] : null;
          const bb = ring ? ring.reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [1e9, 1e9, -1e9, -1e9]) : null;
          const rec = [r[i('BOOTHDISPLAY')], r[i('EXHNAME')] || null, r[i('EXHID')] || null, r[i('BOOTHSTATUS')],
                       R(co.cx ?? (bb ? (bb[0] + bb[2]) / 2 : 0)), R(co.cy ?? (bb ? (bb[1] + bb[3]) / 2 : 0)),
                       R(co.width || 0), R(co.height || 0), R(co.angle || p.rotate || 0), bb ? bb.map(R) : null, p.pavilion || null];
          if (ring && (p.isIrregular || ring.length > 5)) rec.push(ring.map(([x, y]) => [R(x), R(y)]));
          hall.booths.push(rec);
        } else if (t === 'labels' || t === 'icons') {
          if (geo && geo.type === 'Point') hall.landmarks.push([t === 'labels' ? (p.label || '') : (p.icon || ''), t, R(geo.coordinates[0]), R(geo.coordinates[1])]);
        } else if (t === 'clickArea') {
          const ring = geo && geo.coordinates && geo.coordinates[0];
          hall.links.push([p.destinationAlias || '', ring ? ring.map(([x, y]) => [R(x), R(y)]) : null]);
        }
      }
      out.halls.push(hall);
      console.log(`${h}: ${hall.name} - ${hall.booths.length} booths`);
    } catch (e) { out.errors.push(String(e)); console.warn(e); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = 'ces27_floorplan_raw.json';
  document.body.appendChild(a); a.click();
  console.log('Done.', out.halls.length, 'halls,', out.errors.length, 'errors');
})();
