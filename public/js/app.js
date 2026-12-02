// Flag Atlas — map, hierarchy, time, panels, routing.
import {
  SITE_NAME, $, $$, esc, state, data, getJSON, api, loadCommunity, recURL, refURL, commonsPage, svgDataURL, snapshotFor, SNAPSHOTS, MODERN_FROM, MIN_YEAR, NOW_YEAR,
  fmtDate, fmtRange, fmtNum, flagAt, STATUS_LABEL, ensureA1, ensureA2, ensureA2Index, hasA2, getLoc, locFlag, flagImgFor, attachSearch, ensureSearch,
  ensureLocal, ensureLocalGeo, ensureStations, localKids, localDesc,
  toast, srcLink, refreshUser, onAuth, openAuth, setUser,
} from './common.js';

const stage = $('#stage');
const svg = d3.select('#map');
const root = svg.append('g').attr('class', 'root');
const cmDefs = svg.append('defs');
cmDefs.append('clipPath').attr('id', 'cm-out').attr('clipPathUnits', 'userSpaceOnUse').append('path').attr('clip-rule', 'evenodd');
cmDefs.append('clipPath').attr('id', 'cm-land').attr('clipPathUnits', 'userSpaceOnUse').append('path').attr('clip-rule', 'evenodd');
const gSphere = root.append('path').attr('class', 'sphere');
const gGrat = root.append('path').attr('class', 'graticule');
const gCountries = root.append('g');
const gHist = root.append('g');
const gA1 = root.append('g');
const gA2 = root.append('g');
const gLocalCtx = root.append('g');   // sibling wards (context) when drilled into a ward
const gLocal = root.append('g');      // local divisions: city wards (Mumbai, Navi Mumbai, Panvel)
const gOutline = root.append('g');
const flagsLayer = d3.select(stage).insert('div', '.legend').attr('class', 'flags-layer');
// Natural-colour basemap (Natural Earth II land cover, pre-projected to Natural Earth I; see scripts/landcover.py)
const BASE = { xmax: 2.735384723480633, ymax: 1.422390506730596, img: null, hi: false, op: 1 };
const baseCanvas = document.createElement('canvas');
baseCanvas.className = 'basemap-canvas';
stage.insertBefore(baseCanvas, stage.firstChild);
const bctx = baseCanvas.getContext('2d');
function loadBase(src) { const im = new Image(); im.onload = () => { BASE.img = im; drawBasemap(); }; im.src = src; }
loadBase('/geo/basemap/landcover-2400.jpg');
function sizeBasemap() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  baseCanvas.width = Math.round(W * dpr); baseCanvas.height = Math.round(H * dpr);
  baseCanvas.style.width = W + 'px'; baseCanvas.style.height = H + 'px';
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
let baseRAF = 0;
function drawBasemap() {
  if (baseRAF) return;
  baseRAF = requestAnimationFrame(() => {
    baseRAF = 0;
    bctx.clearRect(0, 0, W, H);
    drawLandcover();
    drawCity();
  });
}
function drawLandcover() {
  {
    if (!BASE.img || BASE.op <= 0) return;
    const kp = projection.scale(), [tx, ty] = projection.translate();
    // image rectangle in SVG user space (= CSS px), then through the zoom transform
    const x0 = tx - kp * BASE.xmax, y0 = ty - kp * BASE.ymax, w0 = 2 * kp * BASE.xmax, h0 = 2 * kp * BASE.ymax;
    const t = transform, iw = BASE.img.naturalWidth, ih = BASE.img.naturalHeight;
    const dx = t.x + t.k * x0, dy = t.y + t.k * y0, dw = t.k * w0, dh = t.k * h0;
    // crop to the visible part so the browser never scales a huge bitmap
    const vx0 = Math.max(0, dx), vy0 = Math.max(0, dy), vx1 = Math.min(W, dx + dw), vy1 = Math.min(H, dy + dh);
    if (vx1 <= vx0 || vy1 <= vy0) return;
    const sx = (vx0 - dx) / dw * iw, sy = (vy0 - dy) / dh * ih, sw = (vx1 - vx0) / dw * iw, sh = (vy1 - vy0) / dh * ih;
    bctx.imageSmoothingQuality = 'high';
    bctx.drawImage(BASE.img, sx, sy, sw, sh, vx0, vy0, vx1 - vx0, vy1 - vy0);
  }
}

// ---------------------------------------------------------------- detailed city basemap (Mumbai region, OpenStreetMap)
// Drawn on the canvas under the SVG in Google-Maps-like colours. Inside its bounding box the coarse world
// outline is clipped away, so the real coastline, creeks, mangroves, lakes, parks, roads and railways show.
const CM = { box: [72.76, 18.84, 73.22, 19.32], layers: null, minor: null, P: null, PM: null, bboxP: null, places: null, on: false, loading: false, minorLoading: false };
const CM_K = 90;
// The detailed street-level basemap is switched off (user preferred the simple map with sub-regions only).
const CITYMAP_ENABLED = false;
const SHOW_STATIONS = false;
const CM_COL = {
  water: '#aad3f2', land: '#f7f5f0', forest: '#cfe7c3', park: '#c1e5ad', wetland: '#c6e3cf', airport: '#e6e3ee', runway: '#cfcbd9',
  rail: '#a9adb4', metro: '#b7aac9', casing: '#dcd9d2', road: '#ffffff', motorway: '#fcd57a', motorwayC: '#e9b14a', trunk: '#fde49e', trunkC: '#ecc169',
};
const cmFeature = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[CM.box[0], CM.box[1]], [CM.box[0], CM.box[3]], [CM.box[2], CM.box[3]], [CM.box[2], CM.box[1]], [CM.box[0], CM.box[1]]]] } };
/** Google-equivalent zoom level for the current transform (Web Mercator z at latitude 19°). */
function gZoom() { const ppm = transform.k * projection.scale() / 6371000; return Math.log2(ppm / 6.757e-6); }
function cmVisible() {
  if (transform.k < CM_K) return false;
  const b = path.bounds(cmFeature);
  const [x0, y0] = transform.apply(b[0]), [x1, y1] = transform.apply(b[1]);
  return x1 > 0 && x0 < W && y1 > 0 && y0 < H;
}
async function ensureCitymap() {
  if (CM.layers || CM.loading) return;
  CM.loading = true;
  try {
    const [t, pl] = await Promise.all([getJSON('/geo/local/citymap.json'), getJSON('/geo/local/places.json')]);
    CM.layers = {};
    for (const [name, obj] of Object.entries(t.objects)) CM.layers[name] = topojson.feature(t, obj);
    CM.places = pl.features;
    await ensureStations().catch(() => {});
    buildCityPaths(); updateCity(); drawBasemap(); scheduleMarkers();
  } catch (e) { console.warn('city basemap unavailable', e); } finally { CM.loading = false; }
}
async function ensureMinor() {
  if (CM.minor || CM.minorLoading) return;
  CM.minorLoading = true;
  try { const t = await getJSON('/geo/local/citymap_minor.json'); CM.minor = topojson.feature(t, Object.values(t.objects)[0]); buildCityPaths(); drawBasemap(); }
  catch { CM.minor = { features: [] }; } finally { CM.minorLoading = false; }
}
function toPath2D(fc) { const p = new Path2D(); const gp = d3.geoPath(projection, p); for (const f of fc.features || [fc]) gp(f); return p; }
function buildCityPaths() {
  if (!CM.layers) return;
  CM.P = {}; for (const [n, fc] of Object.entries(CM.layers)) CM.P[n] = toPath2D(fc);
  if (CM.minor) CM.PM = toPath2D(CM.minor);
  CM.bboxP = toPath2D(cmFeature);
  // SVG clip paths: (1) everything outside the box, (2) outside the box + real land inside it
  const big = 'M-100000,-100000H100000V100000H-100000Z';
  const bd = path(cmFeature), ld = CM.layers.land ? path(CM.layers.land) || '' : '';
  cmDefs.select('#cm-out path').attr('d', big + bd);
  cmDefs.select('#cm-land path').attr('d', big + bd + ld);
}
function updateCity() {
  if (!CITYMAP_ENABLED) return;
  const on = !!CM.layers && state.year == null && cmVisible();
  if (!CM.layers && transform.k > CM_K * 0.6 && state.year == null) ensureCitymap();
  if (on && !CM.minor && gZoom() > 13) ensureMinor();
  if (on !== CM.on) {
    CM.on = on;
    document.body.classList.toggle('citymap', on);
    gCountries.attr('clip-path', on ? 'url(#cm-out)' : null);
    for (const g of [gA1, gA2, gLocalCtx, gLocal]) g.attr('clip-path', on ? 'url(#cm-land)' : null);
  }
}
function drawCity() {
  if (!CM.on || !CM.P) return;
  const t = transform, k = t.k, z = gZoom(), P = CM.P, c = bctx;
  const dpr = baseCanvas.width / W;
  c.save();
  c.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);
  c.clip(CM.bboxP);
  const fill = (n, col) => { if (P[n]) { c.fillStyle = col; c.fill(P[n]); } };
  const px = (v) => v / k;
  c.fillStyle = CM_COL.water; c.fill(CM.bboxP);
  fill('land', CM_COL.land);
  fill('wetland', CM_COL.wetland); fill('forest', CM_COL.forest); fill('park', CM_COL.park); fill('airport', CM_COL.airport);
  fill('water', CM_COL.water);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const stroke = (p, col, w, dash) => { if (!p || w <= 0) return; c.strokeStyle = col; c.lineWidth = px(w); c.setLineDash(dash ? dash.map(px) : []); c.stroke(p); };
  if (P.river) stroke(P.river, CM_COL.water, Math.max(1, 1.2 * 2 ** ((z - 12) * 0.7)));
  if (P.runway) stroke(P.runway, CM_COL.runway, Math.max(1.5, 45 * transform.k * projection.scale() / 6371000));
  const W_ = (a, z0 = 12, e = 0.8) => a * 2 ** ((z - z0) * e);
  const roads = [
    ['PM', 13.2, W_(0.9, 14, 0.9), CM_COL.road, '#e2dfd8'],
    ['tertiary', 11.3, W_(1.1), CM_COL.road, CM_COL.casing],
    ['secondary', 10.5, W_(1.45), CM_COL.road, CM_COL.casing],
    ['primary', 10, W_(1.8), CM_COL.road, CM_COL.casing],
    ['trunk', 9, W_(2.1), CM_COL.trunk, CM_COL.trunkC],
    ['motorway', 8, W_(2.4), CM_COL.motorway, CM_COL.motorwayC],
  ].map(([n, zmin, w, f, cs]) => ({ p: n === 'PM' ? CM.PM : P[n], zmin, w: Math.min(w, 22), f, cs })).filter((r) => r.p && z >= r.zmin);
  for (const r of roads) stroke(r.p, r.cs, r.w + Math.max(0.8, r.w * 0.22));
  for (const r of roads) stroke(r.p, r.f, r.w);
  // railways: grey line; metro: dashed violet-grey
  const rw = Math.max(1, 1.3 * 2 ** ((z - 12) * 0.5));
  stroke(P.rail, CM_COL.rail, rw);
  if (z > 12.5) stroke(P.rail, '#f7f5f0', rw * 0.45, [rw * 3, rw * 3]);
  stroke(P.metro, CM_COL.metro, rw * 0.9, [rw * 2.2, rw * 1.4]);
  c.restore();
}
/** Land-cover colours at world/country zoom; fades to flat land at district zoom (like web maps). */
function updateBasemap() {
  const k = transform.k, on = state.opts.landcover !== false;
  BASE.op = on ? Math.max(0, Math.min(1, 1 - (k - 14) / 16)) : 0;
  svg.style('--land-a', (1 - BASE.op).toFixed(3));
  document.body.classList.toggle('landcover', BASE.op > 0);
  if (on && !BASE.hi && k > 1.5) { BASE.hi = true; loadBase('/geo/basemap/landcover-6000.jpg'); }
  updateCity();
  drawBasemap();
}

const tooltip = $('#tooltip');

const projection = d3.geoNaturalEarth1();
const path = d3.geoPath(projection);
let W = 0, H = 0;
let transform = d3.zoomIdentity;
let countryFeatures = [];   // modern
let worldRes = 110;
const PANEL_W = 420;

let userMoved = false, navLock = 0;
const zoom = d3.zoom().scaleExtent([1, 4000]).on('zoom', (e) => {
  transform = e.transform;
  root.attr('transform', transform);
  gGrat.style('display', transform.k > 150 ? 'none' : null);   // world grid is invisible at city zoom; skip painting it
  updateBasemap();
  scheduleMarkers();
  if (e.sourceEvent) userMoved = true;
}).on('end', () => { if (userMoved) scheduleAutoFocus(); userMoved = false; maybeUpgradeWorld(); });
svg.call(zoom).on('dblclick.zoom', null);
// Flag markers sit in an HTML layer above the SVG: forward wheel + drag so zoom/pan work everywhere.
{
  const fl = flagsLayer.node(); let down = null, dragged = false;
  fl.addEventListener('wheel', (e) => {
    e.preventDefault();
    svg.node().dispatchEvent(new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, bubbles: true, cancelable: true, view: window }));
  }, { passive: false });
  fl.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    down = [e.clientX, e.clientY]; dragged = false;
    svg.node().dispatchEvent(new MouseEvent('mousedown', { clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, button: 0, buttons: 1, bubbles: true, cancelable: true, view: window }));
  });
  window.addEventListener('mousemove', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) dragged = true; });
  window.addEventListener('mouseup', () => { down = null; });
  fl.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
}

// ---------------------------------------------------------------- boot
async function boot() {
  document.title = `${SITE_NAME}${window.SITE?.tagline ? ' — ' + window.SITE.tagline : ''}`;
  $('#brand-name').textContent = SITE_NAME;
  const themeBtn = $('#btn-theme');
  const syncThemeTitle = () => { const d = document.documentElement.classList.contains('dark'); themeBtn.title = d ? 'Light mode' : 'Dark mode'; };
  syncThemeTitle();
  themeBtn.addEventListener('click', () => {
    const d = document.documentElement.classList.toggle('dark');
    try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch {}
    syncThemeTitle();
  });
  const [countries, entities, n3, histMap, w110] = await Promise.all([
    getJSON('/data/countries.json'), getJSON('/data/entities.json'), getJSON('/data/n3.json'), getJSON('/data/hist_map.json'), getJSON('/geo/world-110m.json'),
  ]);
  Object.assign(data, { countries, entities, n3, histMap });
  setWorld(w110, 110);
  resize();
  buildTimeline();
  wireUI();
  await Promise.all([loadCommunity(), refreshUser(), ensureA2Index()]);
  route();
  $('#boot').classList.add('gone');
  setTimeout(() => $('#boot').remove(), 500);
  ensureSearch();
}

const nameToA3 = () => {
  const m = {}; for (const c of Object.values(data.countries)) m[c.name] = c.iso3; return m;
};
function setWorld(topo, res) {
  worldRes = res;
  const n2a = nameToA3();
  countryFeatures = topojson.feature(topo, topo.objects.countries).features.map((f) => {
    f.a3 = (f.id && data.n3[f.id]) || n2a[f.properties.name] || null;
    f.locId = f.a3 ? `c:${f.a3}` : null;
    return f;
  });
  if (W) { computeAnchors(countryFeatures); drawCountries(); }
}
let upgrading = false;
async function maybeUpgradeWorld() {
  if (worldRes === 50 || upgrading || transform.k < 2.2) return;
  upgrading = true;
  const t = await getJSON('/geo/world-50m.json');
  setWorld(t, 50);
  refreshFocusClasses();
  scheduleMarkers();
}

// ---------------------------------------------------------------- geometry helpers
function largestPart(f) {
  const g = f.geometry;
  if (!g || g.type !== 'MultiPolygon') return f;
  let best = null, ba = -1;
  for (const coords of g.coordinates) {
    const p = { type: 'Polygon', coordinates: coords };
    const a = path.area(p);
    if (a > ba) { ba = a; best = p; }
  }
  return { type: 'Feature', geometry: best, properties: {} };
}
function computeAnchors(features) {
  for (const f of features) {
    const lp = largestPart(f);
    let c = path.centroid(lp);
    if (!isFinite(c[0])) c = path.centroid(f);
    f._xy = c; f._area = path.area(lp); f._bounds = path.bounds(f);
  }
}
function resize() {
  W = stage.clientWidth; H = stage.clientHeight;
  svg.attr('viewBox', `0 0 ${W} ${H}`);
  projection.fitExtent([[12, 12], [W - 12, H - 12]], { type: 'Sphere' });
  zoom.translateExtent([[-W * 0.5, -H * 0.5], [W * 1.5, H * 1.5]]).extent([[0, 0], [W, H]]);
  gSphere.attr('d', path({ type: 'Sphere' }));
  gGrat.attr('d', path(d3.geoGraticule10()));
  sizeBasemap(); buildCityPaths(); updateBasemap();
  computeAnchors(countryFeatures);
  drawCountries();
  for (const a3 in data.a1Geo) computeAnchors(data.a1Geo[a3]);
  for (const k in data.a2Geo) computeAnchors(data.a2Geo[k]);
  for (const k in data.localGeo) computeAnchors(data.localGeo[k]);
  for (const s in data.hist) computeAnchors(data.hist[s]);
  redrawAll();
}
window.addEventListener('resize', debounce(resize, 150));

// ---------------------------------------------------------------- drawing
function isHistMode() { return state.year != null && snapshotFor(state.year) !== 'modern'; }

function drawCountries() {
  gCountries.selectAll('path').data(countryFeatures, (d) => d.id || d.properties.name).join('path')
    .attr('class', (d) => 'country' + (d.a3 ? '' : ' no-entity'))
    .attr('d', path)
    .on('click', (e, d) => { if (d.locId) select(d.locId, { zoom: true }); })
    .on('mousemove', (e, d) => showTip(e, d.locId ? data.countries[d.a3]?.name : d.properties.name, d.locId ? tipStatus(d.locId) : `Not in ${SITE_NAME} dataset`))
    .on('mouseleave', hideTip);
  gCountries.style('display', isHistMode() ? 'none' : null);
}

function drawHist() {
  const snap = snapshotFor(state.year);
  const show = isHistMode();
  gHist.style('display', show ? null : 'none');
  if (!show) { gHist.selectAll('path').remove(); return; }
  const feats = data.hist[snap] || [];
  gHist.selectAll('path').data(feats, (d, i) => snap + ':' + i).join('path')
    .attr('class', (d) => 'hist-poly' + (d.entKey ? '' : ' unknown'))
    .attr('d', path)
    .on('click', (e, d) => selectHist(d))
    .on('mousemove', (e, d) => showTip(e, d.properties.NAME || 'Unnamed territory', histTip(d)))
    .on('mouseleave', hideTip);
}

async function loadHist(snap) {
  if (data.hist[snap]) return data.hist[snap];
  const t = await getJSON(`/geo/hist/world_${snap}.json`);
  const feats = topojson.feature(t, Object.values(t.objects)[0]).features.filter((f) => f.geometry);
  for (const f of feats) { const n = f.properties.NAME; f.entKey = n ? data.histMap[n] || null : null; f.histId = `${snap}:${n || ''}`; }
  computeAnchors(feats);
  data.hist[snap] = feats;
  return feats;
}

function drawA1() {
  const show = !isHistMode() && state.year == null;
  const list = show ? activeA1Countries() : [];
  const groups = gA1.selectAll('g.a1c').data(list, (d) => d).join('g').attr('class', 'a1c');
  groups.each(function (a3) {
    const feats = data.a1Geo[a3] || [];
    d3.select(this).selectAll('path').data(feats, (d) => d.properties.fid).join('path')
      .attr('class', 'admin1').attr('d', path)
      .on('click', (e, d) => { e.stopPropagation(); select(`a1:${a3}:${d.properties.fid}`, { zoom: true }); })
      .on('mousemove', (e, d) => showTip(e, d.properties.name, tipStatus(`a1:${a3}:${d.properties.fid}`)))
      .on('mouseleave', hideTip);
  });
}
function drawA2() {
  const f = state.focus;
  const show = f.level === 'admin1' && state.year == null && data.a2Geo[`${f.a3}:${f.fid}`];
  const feats = show ? data.a2Geo[`${f.a3}:${f.fid}`] : [];
  gA2.selectAll('path').data(feats, (d) => d.properties.id).join('path')
    .attr('class', 'admin2').attr('d', path)
    .on('click', (e, d) => { e.stopPropagation(); select(`a2:${f.a3}:${d.properties.id}`, { zoom: false }); })
    .on('mousemove', (e, d) => showTip(e, d.properties.name, tipStatus(`a2:${f.a3}:${d.properties.id}`)))
    .on('mouseleave', hideTip);
}
// ---- local divisions -------------------------------------------------------
const lcKey = (id) => id.split(':').slice(2).join(':');
const lcRec = (id) => data.local?.items[lcKey(id)];
/** parent whose children are the "context" (siblings) of the current local focus */
function localCtxParent(f) { return f.local && f.local.startsWith('lc:') ? lcRec(f.local)?.parent : null; }
function drawLocalGroup(g, parentId, cls) {
  const feats = parentId ? data.localGeo[parentId] || [] : [];
  g.selectAll('path').data(feats, (d) => parentId + d.properties.id).join('path')
    .attr('class', cls).attr('d', path)
    .on('click', (e, d) => { e.stopPropagation(); select(`lc:IND:${d.properties.id}`, { zoom: true }); })
    .on('mousemove', (e, d) => { const r = data.local.items[d.properties.id]; const ds = localDesc(r, 3); showTip(e, d.properties.name, ds ? ds : r.type); })
    .on('mouseleave', hideTip);
}
function drawLocal() {
  const f = state.focus, on = f.level === 'admin1' && state.year == null && f.local;
  document.body.classList.toggle('local-on', !!on);
  drawLocalGroup(gLocalCtx, on ? localCtxParent(f) : null, 'local local-ctx');
  drawLocalGroup(gLocal, on ? f.local : null, 'local');
}
/** feature for an a2 or lc id (if loaded) */
function featureFor(id) {
  if (!id) return null;
  if (id.startsWith('a2:')) { const f = state.focus; return (data.a2Geo[`${f.a3}:${f.fid}`] || []).find((x) => `a2:${f.a3}:${x.properties.id}` === id) || null; }
  if (id.startsWith('lc:')) { const r = lcRec(id); return r ? (data.localGeo[r.parent] || []).find((x) => x.properties.id === lcKey(id)) || null : null; }
  return null;
}
async function loadLocalFor(id) {
  const out = [];
  for (let cur = id; cur && (cur.startsWith('lc:') || cur.startsWith('a2:')); cur = cur.startsWith('lc:') ? lcRec(cur)?.parent : null) {
    const feats = await ensureLocalGeo(cur); if (feats) { computeAnchors(feats); out.push(cur); }
    if (cur.startsWith('lc:')) { const p = lcRec(cur)?.parent; if (p) { const pf = await ensureLocalGeo(p); pf && computeAnchors(pf); } }
  }
  return out;
}
async function setLocal(id) {
  const f = state.focus;
  if ((f.local || null) === (id || null)) return;
  if (id) { await loadLocalFor(id); ensureStations().then(scheduleMarkers); }
  setFocus({ ...f, local: id || undefined });
}

function redrawAll() {
  drawCountries(); drawHist(); drawA1(); drawA2(); drawLocal(); refreshFocusClasses(); scheduleMarkers();
}

// countries whose admin1 layer is visible: the focused one plus neighbours that are on screen & large enough
let extraA1 = new Set();
function activeA1Countries() {
  const s = new Set(extraA1);
  if (state.focus.a3) s.add(state.focus.a3);
  return [...s].filter((a3) => data.a1Geo[a3]);
}

function refreshFocusClasses() {
  const f = state.focus, sel = state.selected;
  gCountries.selectAll('path')
    .classed('is-focus', (d) => f.a3 && d.a3 === f.a3)
    .classed('is-dim', (d) => !!f.a3 && d.a3 !== f.a3 && !extraA1.has(d.a3))
    .classed('is-sel', (d) => sel === d.locId);
  gA1.selectAll('path.admin1')
    .classed('is-focus', (d) => f.level === 'admin1' && d.properties.fid === f.fid)
    .classed('is-dim', (d) => f.level === 'admin1' && d.properties.fid !== f.fid)
    .classed('is-sel', function (d) { const a3 = this.parentNode.__data__; return sel === `a1:${a3}:${d.properties.fid}`; });
  gA2.selectAll('path').classed('is-sel', (d) => sel === `a2:${f.a3}:${d.properties.id}`)
    .classed('has-local', (d) => !!localKids(`a2:${f.a3}:${d.properties.id}`))
    .classed('is-dim', (d) => !!f.local && !(f.local === `a2:${f.a3}:${d.properties.id}` || lcRoot(f.local) === `a2:${f.a3}:${d.properties.id}`));
  gLocal.selectAll('path').classed('is-sel', (d) => sel === `lc:IND:${d.properties.id}`).classed('has-local', (d) => !!localKids(`lc:IND:${d.properties.id}`));
  gLocalCtx.selectAll('path').classed('is-sel', (d) => sel === `lc:IND:${d.properties.id}`).classed('is-focus', (d) => f.local === `lc:IND:${d.properties.id}`);
  gHist.selectAll('path').classed('is-sel', (d) => sel && sel === 'hist:' + d.histId);
  updateLevelLabel();
}

function lcRoot(id) { let cur = id; while (cur && cur.startsWith('lc:')) cur = lcRec(cur)?.parent; return cur; }

// ---------------------------------------------------------------- markers (flags)
let markerRAF = 0;
function scheduleMarkers() { if (!markerRAF) markerRAF = requestAnimationFrame(() => { markerRAF = 0; renderMarkers(); }); }

function candidateList() {
  const out = [];
  const k = transform.k, year = state.year, f = state.focus;
  if (isHistMode()) {
    const feats = data.hist[snapshotFor(year)] || [];
    const seen = new Map();
    for (const d of feats) { const n = d.properties.NAME || ''; const p = seen.get(n); if (!p || d._area > p._area) seen.set(n, d); }
    for (const d of seen.values()) {
      if (!d.properties.NAME) continue;
      const ent = d.entKey && data.entities[d.entKey];
      const fl = ent ? flagAt(ent.records, year) : { status: 'unavail' };
      out.push({ key: 'h' + d.histId, id: 'hist:' + d.histId, feat: d, name: d.properties.NAME, status: fl.status, img: recURL(fl.rec, 160), pri: 3, max: 58, lvl: 0 });
    }
    return out;
  }
  // countries
  for (const d of countryFeatures) {
    if (!d.locId) continue;
    if (f.a3 === d.a3 || extraA1.has(d.a3)) continue; // replaced by its regions
    const ent = data.entities[d.locId];
    const fl = flagAt(ent?.records, year);
    let st = fl.status, img = recURL(fl.rec, 160);
    out.push({ key: d.locId, id: d.locId, feat: d, name: data.countries[d.a3].name, status: st, img, pri: f.a3 ? 1 : 3, max: 60, lvl: 0, dim: !!f.a3 });
  }
  if (year != null) return out;
  // admin1
  for (const a3 of activeA1Countries()) {
    const dd = data.a1[a3]; if (!dd) continue;
    for (const g of data.a1Geo[a3]) {
      const fid = g.properties.fid, id = `a1:${a3}:${fid}`;
      if (f.level === 'admin1' && f.fid === fid) continue;
      const rec = dd[fid]; if (!rec) continue;
      const fl = locFlag({ id, records: rec.records }, null);
      out.push({ key: id, id, feat: g, name: rec.name, status: fl.status, img: flagImgFor(fl, 160), pri: a3 === f.a3 ? 4 : 2, max: 52, lvl: 1, dim: f.level === 'admin1' });
    }
  }
  // admin2
  if (f.level === 'admin1') {
    const feats = data.a2Geo[`${f.a3}:${f.fid}`] || [];
    const dd = data.a2[f.a3] || {};
    for (const g of feats) {
      const id = `a2:${f.a3}:${g.properties.id}`; const rec = dd[g.properties.id]; if (!rec) continue;
      const fl = locFlag({ id, records: rec.records }, null);
      out.push({ key: id, id, feat: g, name: rec.name, status: fl.status, img: flagImgFor(fl, 160), pri: 5, max: 46, lvl: 2, dim: !!f.local });
    }
    for (const pid of [f.local, localCtxParent(f)].filter(Boolean)) {
      for (const g of data.localGeo[pid] || []) {
        const id = `lc:IND:${g.properties.id}`; if (id === f.local) continue;
        const rec = data.local.items[g.properties.id]; if (!rec) continue;
        const fl = locFlag({ id, records: rec.records }, null);
        out.push({ key: id, id, feat: g, name: rec.name, status: fl.status, img: flagImgFor(fl, 160), pri: pid === f.local ? 6 : 5, max: 44, lvl: 3, local: true });
      }
    }
  }
  return out;
}

function renderMarkers() {
  const o = state.opts;
  if (!o.showFlags) { flagsLayer.selectAll('.fm').remove(); renderLocalLabels([], () => false, () => {}); return; }
  const k = transform.k;
  const cands = candidateList();
  const placed = [];
  const grid = new Map(); const CELL = 80;
  const cellKeys = (b) => { const ks = []; for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) ks.push(x + ',' + y); return ks; };
  const hits = (b) => { for (const ck of cellKeys(b)) for (const p of grid.get(ck) || []) if (!(b[2] < p[0] || b[0] > p[2] || b[3] < p[1] || b[1] > p[3])) return true; return false; };
  const add = (b) => { for (const ck of cellKeys(b)) { if (!grid.has(ck)) grid.set(ck, []); grid.get(ck).push(b); } };

  for (const c of cands) {
    const [x0, y0] = c.feat._xy || [NaN, NaN];
    c.x = transform.applyX(x0); c.y = transform.applyY(y0);
    c.side = Math.sqrt(Math.max(c.feat._area, 0)) * k;
    // within one level, places with a flag are placed before name-only labels, so a label never pushes a flag out
    c.score = c.pri * 1e7 + ((c.status === 'none' || c.status === 'unavail') ? 0 : 5e6) + Math.min(c.side, 4.9e6);
    if (c.id === state.selected) c.score += 1e9;
  }
  cands.sort((a, b) => b.score - a.score);
  const shown = [];
  const wardsOn = state.focus.level === 'admin1' && state.focus.local && state.year == null;
  for (const c of cands) {
    if (!isFinite(c.x) || c.x < -40 || c.y < -40 || c.x > W + 40 || c.y > H + 40) continue;
    const isNone = c.status === 'none' || c.status === 'unavail';
    if (isNone && !o.showNone) {
      // no flag: show just the name (no empty box). City chunks get their own labels in renderLocalLabels.
      if (c.dim || (c.local && wardsOn)) continue;
      const lw = Math.min(c.name.length * 6.2 + 8, 150);
      if (c.side < Math.max(30, lw * 0.6) && c.id !== state.selected) continue;
      const box = [c.x - lw / 2, c.y - 8, c.x + lw / 2, c.y + 8];
      if (hits(box) && c.id !== state.selected) continue;
      add(box);
      c.w = 0; c.h = 0; c.showLabel = true; c.labelOnly = true;
      shown.push(c);
      continue;
    }
    if (c.status === 'community' && !o.showCommunity) continue;
    let w = Math.min(c.max, Math.max(14, c.side * 0.3)) * o.flagScale;
    if (c.side < (c.lvl === 0 ? 11 : 16) && c.id !== state.selected) continue;
    if (isNone) w = Math.min(w, 26 * o.flagScale);
    if (c.dim) w = Math.min(w, 24);
    const h = w * 0.66;
    const showLabel = !c.dim && ((c.lvl >= 1 && w >= 20) || (c.lvl === 0 && w >= 34) || isNone && w >= 18 && c.lvl > 0);
    const lw = showLabel ? Math.min(c.name.length * 6 + 6, 140) : 0;
    const bw = Math.max(w * 1.15, lw) / 2, bh = h / 2 + (showLabel ? 14 : 2);
    const box = [c.x - bw, c.y - h / 2 - 2, c.x + bw, c.y + bh];
    if (hits(box) && c.id !== state.selected) continue;
    add(box);
    c.w = w; c.h = h; c.showLabel = showLabel;
    shown.push(c);
  }
  const sel = flagsLayer.selectAll('.fm').data(shown, (d) => d.key);
  sel.exit().remove();
  const ent = sel.enter().append('div').attr('class', 'fm')
    .on('click', (e, d) => { e.stopPropagation(); if (d.id.startsWith('hist:')) selectHist(d.feat); else select(d.id, { zoom: true }); })
    .on('mousemove', (e, d) => showTip(e, d.name, STATUS_LABEL[d.status] + (d.status === 'community' ? ' · not official' : '')))
    .on('mouseleave', hideTip);
  ent.append('div').attr('class', 'fm-img');
  ent.append('div').attr('class', 'fm-label');
  const all = ent.merge(sel);
  all.attr('class', (d) => `fm is-${d.status}${d.labelOnly ? ' is-labelonly' : ''}${d.id === state.selected ? ' is-sel' : ''}`)
    .style('left', (d) => d.x + 'px').style('top', (d) => d.y + 'px').style('opacity', (d) => (d.dim ? 0.75 : 1));
  all.select('.fm-img')
    .style('width', (d) => d.w + 'px').style('height', (d) => d.h + 'px')
    .style('background-image', (d) => (d.img ? `url("${d.img}")` : null))
    .style('background-size', (d) => (d.img ? '100% 100%' : null));
  all.select('.fm-label').text((d) => (d.showLabel ? d.name : '')).style('display', (d) => (d.showLabel ? null : 'none'));
  renderLocalLabels(shown, hits, add);
}

/** City-zoom labels (Google-style): stations, area names, airports, and ward names when wards are shown. */
function renderLocalLabels(flagged, hits, add) {
  const f = state.focus, k = transform.k, z = gZoom();
  const wardsOn = f.level === 'admin1' && f.local && state.year == null;
  const cityOn = CM.on;
  const inView = (x, y, m = 30) => x > -m && y > -m && x < W + m && y < H + m;
  const proj = (c) => { const p = projection(c); return p ? [transform.applyX(p[0]), transform.applyY(p[1])] : [NaN, NaN]; };
  // 1) stations (highest priority after flags)
  const sts = [];
  // Station icons are off: the city view shows only its sub-region chunks with their names (user preference).
  if (SHOW_STATIONS && (cityOn || wardsOn) && data.stations && z >= 11.6) {
    const cand = [];
    for (const s of data.stations) {
      const kind = s.properties.kind;
      if (kind !== 'rail' && z < 13.3) continue;
      const [x, y] = proj(s.geometry.coordinates); if (!inView(x, y, 0)) continue;
      cand.push({ id: s.properties.name + kind, name: s.properties.name, kind, x, y, pri: kind === 'rail' ? 2 : 1 });
    }
    cand.sort((a, b) => b.pri - a.pri);
    for (const c of cand) {
      const w = c.name.length * 6.3 + 22;
      const box = [c.x - 8, c.y - 9, c.x + w, c.y + 9];
      if (hits(box)) continue; add(box); sts.push(c);
    }
  }
  // 2) area names + airports
  const pls = [];
  if (cityOn && CM.places) {
    const minRank = z < 10.5 ? 0 : z < 11.4 ? 1 : z < 12.6 ? 2 : z < 13.6 ? 3 : 4;
    const cand = [];
    for (const p of CM.places) {
      const r = p.properties.rank; if (r > minRank) continue;
      const [x, y] = proj(p.geometry.coordinates); if (!inView(x, y)) continue;
      cand.push({ id: 'p' + p.properties.name + p.geometry.coordinates[0], name: p.properties.name, kind: p.properties.kind, rank: r, x, y });
    }
    cand.sort((a, b) => (a.kind === 'airport' ? -1 : a.rank) - (b.kind === 'airport' ? -1 : b.rank));
    for (const c of cand) {
      const fs = c.kind === 'airport' ? 11.5 : c.rank <= 1 ? 14 : c.rank === 2 ? 12.5 : 11;
      const w = (c.name.length * fs * 0.56 + (c.kind === 'airport' ? 20 : 0)) / 2 + 3, h = fs * 0.7;
      const box = [c.x - w, c.y - h, c.x + w, c.y + h];
      if (hits(box)) continue; add(box); c.fs = fs; pls.push(c);
    }
  }
  // 3) ward names (quiet, like admin labels)
  const labels = [];
  if (wardsOn) {
    const hasFlag = new Set(flagged.map((c) => c.id));
    for (const pid of [f.local, localCtxParent(f)].filter(Boolean)) for (const g of data.localGeo[pid] || []) {
      const id = `lc:IND:${g.properties.id}`; if (hasFlag.has(id) || id === f.local) continue;
      const side = Math.sqrt(Math.max(g._area, 0)) * k; if (side < 44) continue;
      const x = transform.applyX(g._xy[0]), y = transform.applyY(g._xy[1]); if (!inView(x, y)) continue;
      const rec = data.local.items[g.properties.id];
      const main = rec.ward && rec.level === 'local1' ? `${rec.ward} Ward` : rec.number ? `Ward ${rec.number}` : rec.name;
      const official = rec.number && rec.name.includes(' — ') ? rec.name.split(' — ')[1] : '';
      const sub = rec.level === 'local1' ? '' : official ? (side > 60 ? official : '') : side > 70 ? localDesc(rec, side > 150 ? 2 : 1) : '';
      labels.push({ id, x, y, main, sub, ctx: pid !== f.local, pri: (pid === f.local ? 2 : 1) * 1e6 + side, sel: id === state.selected });
    }
    labels.sort((a, b) => (b.sel - a.sel) || b.pri - a.pri);
  }
  const placedL = [];
  for (const l of labels) {
    const w = Math.max(l.main.length * 6.4, l.sub.length * 5.6) / 2 + 3, h = l.sub ? 14 : 8;
    const box = [l.x - w, l.y - h, l.x + w, l.y + h];
    if (hits(box) && !l.sel) continue; add(box); placedL.push(l);
  }
  const ls = flagsLayer.selectAll('.lc-label').data(placedL, (d) => d.id);
  ls.exit().remove();
  const le = ls.enter().append('div').attr('class', 'lc-label')
    .on('click', (e, d) => { e.stopPropagation(); select(d.id, { zoom: true }); });
  le.append('b'); le.append('span');
  const la = le.merge(ls).classed('is-ctx', (d) => d.ctx).classed('is-sel', (d) => d.sel).classed('on-city', cityOn)
    .style('left', (d) => d.x + 'px').style('top', (d) => d.y + 'px');
  la.select('b').text((d) => d.main);
  la.select('span').text((d) => d.sub).style('display', (d) => (d.sub ? null : 'none'));

  const pp = flagsLayer.selectAll('.cm-place').data(pls, (d) => d.id);
  pp.exit().remove();
  pp.enter().append('div').merge(pp)
    .attr('class', (d) => `cm-place cm-r${d.rank}${d.kind === 'airport' ? ' cm-air' : ''}`)
    .style('left', (d) => d.x + 'px').style('top', (d) => d.y + 'px').style('font-size', (d) => d.fs + 'px')
    .text((d) => d.name);

  const ss = flagsLayer.selectAll('.stn').data(sts, (d) => d.id);
  ss.exit().remove();
  const se = ss.enter().append('div').attr('class', 'stn');
  se.append('i'); se.append('span');
  se.merge(ss).attr('class', (d) => `stn stn-${d.kind}`).style('left', (d) => d.x + 'px').style('top', (d) => d.y + 'px')
    .attr('title', (d) => `${d.name} ${d.kind === 'rail' ? 'railway station' : d.kind + ' station'}`)
    .select('span').text((d) => d.name);
}

// ---------------------------------------------------------------- auto level-of-detail focus
let afT = 0;
function scheduleAutoFocus() { clearTimeout(afT); afT = setTimeout(autoFocus, 140); }
function screenArea(f) { return Math.max(f._area, 0) * transform.k * transform.k; }
function featureAtCenter(features) {
  const cx = (W - (document.body.classList.contains('panel-open') ? PANEL_W : 0)) / 2, cy = H / 2;
  const pt = projection.invert(transform.invert([cx, cy]));
  if (!pt) return null;
  return features.find((f) => d3.geoContains(f, pt)) || null;
}
let autoBusy = false;
async function autoFocus() {
  if (Date.now() < navLock) { scheduleAutoFocus(); return; }
  if (autoBusy || state.year != null) return;
  autoBusy = true;
  try {
    const vp = W * H, k = transform.k, f = state.focus;
    // neighbouring admin1 layers: at state-level zoom, reveal regions for other big on-screen countries too
    if (k >= 3) {
      const vis = countryFeatures.filter((c) => c.a3 && c.a3 !== f.a3 && screenArea(c) > vp * 0.12 && onScreen(c)).slice(0, 4);
      const want = new Set(vis.map((c) => c.a3));
      await Promise.all([...want].map((a3) => ensureA1(a3).then(() => computeAnchors(data.a1Geo[a3])).catch(() => want.delete(a3))));
      const changed = want.size !== extraA1.size || [...want].some((a) => !extraA1.has(a));
      if (changed) { extraA1 = want; drawA1(); refreshFocusClasses(); scheduleMarkers(); }
    } else if (extraA1.size) { extraA1 = new Set(); drawA1(); refreshFocusClasses(); scheduleMarkers(); }

    if (f.level === 'world') {
      if (k < 1.8) return;
      const c = featureAtCenter(countryFeatures);
      if (c && c.a3 && screenArea(c) > vp * 0.08) await focusCountry(c.a3, { quiet: true });
    } else if (f.level === 'country') {
      const cf = countryFeatures.find((c) => c.a3 === f.a3);
      if (cf && (screenArea(cf) < vp * 0.03 || k < 1.6)) { setFocus({ level: 'world' }); return; }
      const c = featureAtCenter(countryFeatures);
      if (c && c.a3 && c.a3 !== f.a3 && screenArea(c) > vp * 0.08) { await focusCountry(c.a3, { quiet: true }); return; }
      const a1 = featureAtCenter(data.a1Geo[f.a3] || []);
      if (a1 && hasA2(f.a3, a1.properties.fid) && screenArea(a1) > vp * 0.18) await focusAdmin1(f.a3, a1.properties.fid, { quiet: true });
    } else if (f.level === 'admin1') {
      const a1 = (data.a1Geo[f.a3] || []).find((x) => x.properties.fid === f.fid);
      if (a1 && screenArea(a1) < vp * 0.06) { setFocus({ level: 'country', a3: f.a3 }); return; }
      const other = featureAtCenter(data.a1Geo[f.a3] || []);
      if (other && other.properties.fid !== f.fid && hasA2(f.a3, other.properties.fid) && screenArea(other) > vp * 0.15) { await focusAdmin1(f.a3, other.properties.fid, { quiet: true }); return; }
      await autoLocal(vp);
    }
  } finally { autoBusy = false; }
}
/** Local level of detail: districts with city wards (Mumbai, Thane → Navi Mumbai, Raigad → Panvel). */
async function autoLocal(vp) {
  await ensureLocal();
  const f = state.focus;
  // zoomed out of the current local parent (or panned away from it) → go up one level
  if (f.local) {
    const pf = featureFor(f.local);
    const inside = pf && featureAtCenter([pf]);
    if (!pf || screenArea(pf) < vp * 0.05 || (!inside && screenArea(pf) < vp * 0.3)) {
      const up = f.local.startsWith('lc:') ? lcRec(f.local)?.parent : null;
      await setLocal(up && (up.startsWith('lc:') || up.startsWith('a2:')) ? up : null);
    }
  }
  // zoomed into a child that has its own subdivisions → go down one level
  const pool = state.focus.local ? data.localGeo[state.focus.local] || [] : data.a2Geo[`${f.a3}:${f.fid}`] || [];
  const c = featureAtCenter(pool); if (!c) return;
  const cid = state.focus.local ? `lc:IND:${c.properties.id}` : `a2:${f.a3}:${c.properties.id}`;
  const need = state.focus.local ? 0.28 : 0.22;
  if (localKids(cid) && screenArea(c) > vp * need) await setLocal(cid);
}
function onScreen(f) {
  const b = f._bounds; if (!b) return false;
  const [x0, y0] = transform.apply(b[0]), [x1, y1] = transform.apply(b[1]);
  return x1 > 0 && x0 < W && y1 > 0 && y0 < H;
}

// ---------------------------------------------------------------- focus / selection
function setFocus(f) {
  state.focus = f;
  if (f.level !== 'country' && f.level !== 'admin1') extraA1.delete(f.a3);
  drawA1(); drawA2(); drawLocal(); refreshFocusClasses(); renderCrumbs(); scheduleMarkers();
}
async function focusCountry(a3, opts = {}) {
  try { await ensureA1(a3); computeAnchors(data.a1Geo[a3]); } catch { /* country without admin1 data */ }
  extraA1.delete(a3);
  setFocus({ level: 'country', a3 });
  if (!opts.quiet && data.a1Geo[a3]?.length) toast(`${data.countries[a3].name}: ${data.a1Geo[a3].length} first-level divisions`, 1800);
}
async function focusAdmin1(a3, fid, opts = {}) {
  await ensureA1(a3); computeAnchors(data.a1Geo[a3]);
  const feats = await ensureA2(a3, fid);
  if (feats) computeAnchors(feats);
  let local;
  if (feats && opts.local) { await loadLocalFor(opts.local); local = opts.local; ensureStations().then(scheduleMarkers); }
  setFocus({ level: feats ? 'admin1' : 'country', a3, fid: feats ? fid : undefined, local });
}

export async function select(id, opts = {}) {
  hideTip();
  navLock = Date.now() + 1500; clearTimeout(afT);
  const loc = await getLoc(id);
  if (!loc) return;
  if (loc.kind === 'h') return selectHistEntity(id);
  if (state.year != null && loc.kind !== 'c') setYear(null, { silent: true });
  state.selected = id;
  let feat = null;
  if (loc.kind === 'c') {
    feat = countryFeatures.find((f) => f.a3 === loc.a3);
    if (isHistMode()) {
      // In a historical year: find the matching historical polygon instead.
      const h = (data.hist[snapshotFor(state.year)] || []).filter((d) => d.entKey === id).sort((a, b) => b._area - a._area)[0];
      if (h) return selectHist(h, opts);
    }
    if (state.year == null) await focusCountry(loc.a3, { quiet: true });
  } else if (loc.kind === 'a1') {
    await ensureA1(loc.a3);
    computeAnchors(data.a1Geo[loc.a3]);
    if (loc.hasChildren) await focusAdmin1(loc.a3, loc.fid); else setFocus({ level: 'country', a3: loc.a3 });
    feat = data.a1Geo[loc.a3].find((f) => f.properties.fid === loc.fid);
  } else if (loc.kind === 'a2') {
    const [, pa3, ...pf] = loc.parent.split(':');
    await focusAdmin1(pa3, pf.join(':'), { local: loc.localKids ? id : null });
    feat = (data.a2Geo[`${pa3}:${pf.join(':')}`] || []).find((f) => f.properties.id === loc.fid);
    if (loc.localKids) opts = { ...opts, zoom: true, fill: 0.85 };
  } else if (loc.kind === 'lc') {
    const a2 = await getLoc(loc.a2);
    const [, pa3, ...pf] = a2.parent.split(':');
    await focusAdmin1(pa3, pf.join(':'), { local: loc.localKids ? id : loc.parent });
    feat = featureFor(id);
    opts = { ...opts, fill: loc.localKids ? 0.85 : 0.45 };
  }
  await openPanel(loc);
  refreshFocusClasses(); renderCrumbs(); scheduleMarkers();
  if (feat && opts.zoom !== false) zoomTo(feat, opts.fill || (loc.kind === 'a2' ? 0.5 : 0.82));
  else if (feat && loc.kind === 'a2') ensureVisible(feat);
  setHash(id);
}

function selectHist(d, opts = {}) {
  state.selected = 'hist:' + d.histId;
  openHistPanel(d);
  refreshFocusClasses(); renderCrumbs(); scheduleMarkers();
  if (opts.zoom !== false) zoomTo(d, 0.7);
  setHash(d.entKey || ('hist:' + encodeURIComponent(d.properties.NAME || '')));
}
async function selectHistEntity(id) {
  const e = data.entities[id];
  const years = e.records.filter((r) => r.fromYear).map((r) => r.fromYear);
  let y = state.year;
  const inRange = (yy) => e.records.some((r) => r.fromYear && r.fromYear <= yy && (r.toYear == null || yy < r.toYear));
  if (y == null || !inRange(y) || !isHistMode()) {
    // pick a snapshot year when this entity existed
    const cands = SNAPSHOTS.filter((s) => inRange(s) || inRange(s + 5));
    y = cands.length ? (inRange(cands[0]) ? cands[0] : cands[0] + 5) : (years[0] || 1900);
  }
  await setYear(y);
  const feats = data.hist[snapshotFor(y)] || [];
  const h = feats.filter((d) => d.entKey === id || (e.alias && d.entKey === e.alias)).sort((a, b) => b._area - a._area)[0];
  if (h) selectHist(h); else { state.selected = null; openEntityPanelOnly(id); }
}

function zoomTo(feat, fill = 0.8) {
  const b = feat._bounds || path.bounds(feat);
  const panel = document.body.classList.contains('panel-open') ? PANEL_W : 0;
  const vw = W - panel, vh = H;
  const dx = b[1][0] - b[0][0], dy = b[1][1] - b[0][1];
  const k = Math.max(1, Math.min(4000, fill / Math.max(dx / vw, dy / vh)));
  const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
  const t = d3.zoomIdentity.translate(vw / 2 - k * cx, vh / 2 - k * cy).scale(k);
  navLock = Date.now() + 1000; clearTimeout(afT);
  svg.transition().duration(850).ease(d3.easeCubicInOut).call(zoom.transform, t);
}
function ensureVisible(feat) {
  const [x, y] = transform.apply(feat._xy);
  const panel = document.body.classList.contains('panel-open') ? PANEL_W : 0;
  if (x < 40 || x > W - panel - 40 || y < 40 || y > H - 40) {
    const t = d3.zoomIdentity.translate((W - panel) / 2 - transform.k * feat._xy[0], H / 2 - transform.k * feat._xy[1]).scale(transform.k);
    svg.transition().duration(600).call(zoom.transform, t);
  }
}
function resetView() {
  navLock = Date.now() + 1000; clearTimeout(afT);
  state.selected = null; closePanel(); extraA1 = new Set(); setFocus({ level: 'world' });
  svg.transition().duration(800).ease(d3.easeCubicInOut).call(zoom.transform, d3.zoomIdentity);
  setHash('');
}

// ---------------------------------------------------------------- breadcrumbs + level label
function renderCrumbs() {
  const el = $('#crumbs'); const f = state.focus; const parts = [];
  parts.push({ label: state.year == null ? 'World' : `World · ${state.year}`, act: () => resetView() });
  if (isHistMode()) {
    if (state.selected && state.selected.startsWith('hist:')) parts.push({ label: state.selected.split(':').slice(2).join(':') || 'Territory' });
  } else {
    if (f.a3) parts.push({ label: data.countries[f.a3].name, act: () => select(`c:${f.a3}`, { zoom: true }) });
    if (f.level === 'admin1') parts.push({ label: data.a1[f.a3]?.[f.fid]?.name || f.fid, act: () => select(`a1:${f.a3}:${f.fid}`, { zoom: true }) });
    const s = state.selected;
    const tip = s && (s.startsWith('lc:') || s.startsWith('a2:')) ? s : f.level === 'admin1' ? f.local : null;
    if (tip) {
      const chain = [];
      for (let cur = tip; cur && (cur.startsWith('lc:') || cur.startsWith('a2:')); cur = cur.startsWith('lc:') ? lcRec(cur)?.parent : null) chain.unshift(cur);
      for (const id of chain) {
        const [, a3, ...r] = id.split(':');
        const label = id.startsWith('a2:') ? data.a2[a3]?.[r.join(':')]?.name : lcRec(id)?.name;
        parts.push({ label, act: id === s ? null : () => select(id, { zoom: true }) });
      }
    }
    else if (s && s.startsWith('a1:') && f.level !== 'admin1') { const [, a3, ...r] = s.split(':'); parts.push({ label: data.a1[a3]?.[r.join(':')]?.name }); }
  }
  el.innerHTML = parts.map((p, i) => `${i ? '<span class="sep">/</span>' : ''}<button class="${i === parts.length - 1 ? 'is-last' : ''}" data-i="${i}">${esc(p.label)}</button>`).join('');
  $$('button', el).forEach((b) => (b.onclick = () => parts[+b.dataset.i].act?.()));
}
function updateLevelLabel() {
  const f = state.focus; let s = 'Countries';
  if (isHistMode()) s = `Territories in ${state.year}`;
  else if (state.year != null) s = `Countries in ${state.year}`;
  else if (f.level === 'admin1' && f.local) {
    const kid = data.local?.items[lcKey((localKids(f.local) || [''])[0])];
    const pname = f.local.startsWith('lc:') ? lcRec(f.local)?.name : data.a2[f.a3]?.[f.local.split(':').slice(2).join(':')]?.name;
    const types = new Set((localKids(f.local) || []).map((id) => data.local.items[lcKey(id)]?.type));
    const t = kid?.level === 'local2' ? 'Electoral wards' : /^(Node|Area|Assembly)/.test(kid?.type || '') || types.size > 1 ? 'Areas' : kid?.type.startsWith('City') ? 'Cities' : kid?.type.startsWith('Village') ? 'Villages' : 'Wards';
    s = `${t} of ${pname}`;
  }
  else if (f.level === 'admin1') { const t = data.a2[f.a3] && Object.values(data.a2[f.a3])[0]?.type || 'District'; s = `${t === 'County' ? 'Counties' : 'Districts'} of ${data.a1[f.a3]?.[f.fid]?.name}`; }
  else if (f.level === 'country') { const t = Object.values(data.a1[f.a3] || {})[0]?.type || 'Region'; s = `${pluralType(t)} of ${data.countries[f.a3].name}`; }
  $('#lvl-name').textContent = s;
}
const pluralType = (t) => ({ State: 'States', Province: 'Provinces', Region: 'Regions', County: 'Counties', Prefecture: 'Prefectures', Department: 'Departments', District: 'Districts', 'Union Territory': 'States' }[t] || 'Divisions');

// ---------------------------------------------------------------- tooltips
function tipStatus(id) {
  const [kind, a3, ...r] = id.split(':'); const fid = r.join(':');
  let recs = null;
  if (kind === 'c') recs = data.entities[id]?.records;
  else if (kind === 'a1') recs = data.a1[a3]?.[fid]?.records;
  else if (kind === 'a2') recs = data.a2[a3]?.[fid]?.records;
  else if (kind === 'lc') recs = data.local?.items[fid]?.records;
  const fl = locFlag({ id, records: recs }, state.year);
  return STATUS_LABEL[fl.status];
}
function histTip(d) {
  const ent = d.entKey && data.entities[d.entKey];
  if (!ent) return 'Historical flag data unavailable';
  const fl = flagAt(ent.records, state.year);
  return fl.status === 'unavail' ? 'Historical flag data unavailable' : `${STATUS_LABEL[fl.status]} · ${fl.rec.title}`;
}
function showTip(e, name, sub) {
  const r = stage.getBoundingClientRect();
  tooltip.innerHTML = `<div>${esc(name)}</div>${sub ? `<div class="tt-sub">${esc(sub)}</div>` : ''}`;
  tooltip.classList.remove('hidden');
  tooltip.style.left = Math.min(e.clientX - r.left + 14, W - 200) + 'px';
  tooltip.style.top = e.clientY - r.top + 14 + 'px';
}
function hideTip() { tooltip.classList.add('hidden'); }

// ---------------------------------------------------------------- panel
const panel = $('#panel');
function openPanelHTML(html) {
  panel.innerHTML = `<div class="p-head"><span>Location</span><button class="icon-btn" data-close aria-label="Close">×</button></div><div class="p-body">${html}</div>`;
  panel.classList.add('open'); document.body.classList.add('panel-open');
  $('[data-close]', panel).onclick = () => { closePanel(); state.selected = null; refreshFocusClasses(); scheduleMarkers(); setHash(''); };
  panel.scrollTop = 0;
}
function closePanel() { panel.classList.remove('open'); document.body.classList.remove('panel-open'); }

function flagBlock(fl, name) {
  if (fl.status === 'community') {
    return `<div class="p-flag"><div class="p-flag-svg" style="outline:2px dashed var(--community);outline-offset:4px">${fl.comm.preview_svg}</div></div>
      <div class="note comm"><b>⚑ Community-contributed flag</b><br>Not an official flag of this location. Designed by ${esc(fl.comm.submitted_by)} and approved by ${esc(SITE_NAME)} reviewers.</div>`;
  }
  if (fl.status === 'official' || fl.status === 'historical') {
    return `<div class="p-flag"><img src="${recURL(fl.rec, 640)}" alt="Flag of ${esc(name)}"></div>`;
  }
  return '';   // no flag: nothing is drawn; the status line below says so
}
function statusChip(fl) {
  const map = { official: ['st-official', state.year != null ? `Official flag in ${state.year}` : 'Official flag'], historical: ['st-historical', `Historical flag · in use ${fl.rec ? fmtRange(fl.rec) : ''}`], community: ['st-community', 'Community-contributed · not official'], none: ['st-none', 'No known official flag'], unavail: ['st-unavail', state.year != null ? 'Historical data unavailable for this location' : 'Data unavailable'] };
  const [c, t] = map[fl.status]; return `<span class="status ${c}">${esc(t)}</span>`;
}
function miniTimeline(records, locId) {
  const recs = records.filter((r) => !(r.status === 'none' && !r.fromYear && records.length === 1));
  if (!recs.length) return '';
  const fl = flagAt(records, state.year);
  return `<div class="p-section"><h3>Flag history</h3><ul class="mini-tl">${recs.map((r, i) => {
    const img = recURL(r, 120);
    return `<li data-flag="${esc(locId)}" data-rec="${records.indexOf(r)}" class="${fl.rec === r ? 'is-now' : ''}"><div class="mt-f ${img ? '' : 'none'}" style="${img ? `background-image:url('${img}')` : ''}"></div><div><div class="mt-t">${esc(r.title)}</div><div class="mt-d">${esc(fmtRange(r))}</div></div></li>`;
  }).join('')}</ul></div>`;
}
function localFacts(r) {
  const stList = (k) => (r.stations || []).filter((s) => s.kind === k).map((s) => esc(s.name)).join(', ');
  return [
    ['Civic body', r.body && esc(r.body)],
    ['Administrative ward', r.level === 'local2' && r.ward ? esc(r.ward + ' Ward') : null],
    ['Railway stations', stList('rail') || null],
    ['Metro / monorail', [stList('metro'), stList('monorail')].filter(Boolean).join(', ') || null],
    ['Nearest station', !(r.stations || []).some((s) => s.kind === 'rail') && r.nearest_station ? `${esc(r.nearest_station.name)} <span class="src-mini">(~${r.nearest_station.km} km)</span>` : null],
    ['Areas', r.areas?.length ? esc(r.areas.join(', ')) : null],
    ['Area', r.area_km2 ? `${r.area_km2} km²` : null],
    ['Boundaries', r.boundary ? `${srcLink(r.boundary)}${r.delimitation ? ` <span class="src-mini">(${esc(r.delimitation)} delimitation)</span>` : ''}` : null],
    ['Stations & areas', '<span class="src-mini">© OpenStreetMap contributors</span>'],
  ];
}
function facts(rows) {
  return `<dl class="facts">${rows.filter((r) => r && r[1] != null && r[1] !== '').map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
function adoptedText(fl) {
  if (!fl.rec || fl.status === 'none' || fl.status === 'unavail') return null;
  return fl.rec.from ? esc(fmtDate(fl.rec.from)) : '<span class="src-mini">Not recorded</span>';
}
function wirePanelLinks() {
  $$('[data-flag]', panel).forEach((el) => (el.onclick = () => openDetail(el.dataset.flag, el.dataset.rec != null ? +el.dataset.rec : null)));
  $$('[data-go]', panel).forEach((el) => (el.onclick = (e) => { e.preventDefault(); select(el.dataset.go, { zoom: true }); }));
  $$('[data-create]', panel).forEach((el) => (el.onclick = () => openCreatorFor(el.dataset.create)));
  $$('[data-explore]', panel).forEach((el) => (el.onclick = () => explore(el.dataset.explore)));
}
async function explore(id) {
  const loc = await getLoc(id);
  if (loc.kind === 'c') { await focusCountry(loc.a3); const f = countryFeatures.find((x) => x.a3 === loc.a3); f && zoomTo(f, 0.92); }
  if (loc.kind === 'a1') { await focusAdmin1(loc.a3, loc.fid); const f = data.a1Geo[loc.a3].find((x) => x.properties.fid === loc.fid); f && zoomTo(f, 0.9); }
  if ((loc.kind === 'a2' || loc.kind === 'lc') && loc.localKids) select(id, { zoom: true });
}

async function openPanel(loc) {
  const year = state.year;
  const fl = locFlag(loc, year);
  const c = loc.country;
  let html = flagBlock(fl, loc.name);
  if (loc.kind === 'c') {
    html += `<div class="p-kicker">Country${c.region ? ' · ' + esc(c.region) : ''}</div><h1 class="p-title">${esc(loc.name)}</h1>`;
    if (c.official && c.official !== c.name) html += `<div class="p-sub">${esc(c.official)}</div>`;
    html += statusChip(fl);
    if (year != null && fl.status === 'unavail') html += `<div class="note warn">Historical data unavailable for this location in ${year}. The modern flag is <b>not</b> shown in its place.</div>`;
    html += facts([
      ['Capital', c.capital && esc(c.capital)],
      ['Population', c.population && `${fmtNum(c.population)}${c.popYear ? ` <span class="src-mini">(${esc(c.popYear)}, ${srcLink(c.popSource)})</span>` : ''}`],
      ['Area', c.area && `${fmtNum(Math.round(c.area))} km²`],
      ['Administrative level', 'Country'],
      ['Flag adopted', adoptedText(fl)],
    ]);
    const n1 = data.a1Geo[loc.a3]?.length || 0;
    html += `<div class="p-actions">`;
    if (n1 && year == null) html += `<button class="link-row" data-explore="${loc.id}"><span>Explore ${pluralType(Object.values(data.a1[loc.a3] || {})[0]?.type || 'Region').toLowerCase()}<small>${n1} first-level divisions</small></span><span class="arr">→</span></button>`;
    if (loc.records.length) html += `<button class="link-row" data-flag="${loc.id}"><span>View flag details<small>History, symbolism, sources</small></span><span class="arr">→</span></button>`;
    html += `</div>`;
    html += miniTimeline(loc.records, loc.id);
    if (n1 && year == null) html += childrenGrid(loc.a3, Object.entries(data.a1[loc.a3]).map(([fid, r]) => ({ id: `a1:${loc.a3}:${fid}`, name: r.name, type: r.type, records: r.records })), 'Divisions');
  } else {
    const parentName = loc.kind === 'a2' || loc.kind === 'lc' ? (await getLoc(loc.parent))?.name : null;
    html += `<div class="p-kicker">${esc(loc.level)} · ${parentName ? esc(parentName) + ', ' : ''}${esc(loc.kind === 'lc' && loc.rec.city && parentName !== loc.rec.city && loc.rec.city !== loc.name ? loc.rec.city + ', ' : '')}${esc(c?.name || '')}</div><h1 class="p-title">${esc(loc.name)}</h1>`;
    if (loc.kind === 'lc') { const ds = localDesc(loc.rec, 4); if (ds) html += `<div class="p-sub">${esc(ds)}</div>`; }
    html += statusChip(fl);
    if (loc.note && fl.status !== 'community') html += `<div class="note">${esc(loc.note)} <span class="src-mini">${srcLink(fl.rec?.source || fl.base?.rec?.source)}</span></div>`;
    else if (fl.status === 'none' && fl.rec?.note) html += `<div class="note">${esc(fl.rec.note)}</div>`;
    if (fl.status === 'community' && loc.note) html += `<div class="note">${esc(loc.note)}</div>`;
    html += facts([
      ['Administrative level', esc(loc.level)],
      ['Capital', loc.rec?.capital && esc(loc.rec.capital)],
      ['Country', c && `<a href="#/loc/c:${c.iso3}" data-go="c:${c.iso3}">${esc(c.name)}</a>`],
      parentName ? [loc.kind === 'a2' || loc.kind === 'lc' ? 'Part of' : 'Parent', `<a href="#" data-go="${loc.parent}">${esc(parentName)}</a>`] : null,
      ...(loc.kind === 'lc' ? localFacts(loc.rec) : []),
      ['Population', loc.rec?.population && `${fmtNum(loc.rec.population)}${loc.rec.popYear ? ` <span class="src-mini">(${esc(loc.rec.popYear)}${loc.kind === 'lc' ? '' : ', Wikidata'})</span>` : ''}`],
      ['Flag adopted', fl.status === 'official' ? adoptedText(fl) : null],
      ['Data', loc.rec?.wd ? `<a class="src-mini" href="https://www.wikidata.org/wiki/${esc(loc.rec.wd)}" target="_blank" rel="noopener">Wikidata ${esc(loc.rec.wd)}</a>` : null],
    ]);
    html += `<div class="p-actions">`;
    if (loc.localKids && year == null) {
      const kid = data.local.items[lcKey(loc.localKids[0])];
      const what = kid.level === 'local2' ? 'electoral wards' : loc.localKids.length === 1 ? kid.name : new Set(loc.localKids.map((k) => data.local.items[lcKey(k)]?.type)).size > 1 || /^(Node|Area|Assembly)/.test(kid.type) ? 'areas' : kid.type.startsWith('City') ? 'cities' : 'wards';
      html += `<button class="link-row" data-explore="${loc.id}"><span>Explore ${esc(what)}<small>${loc.localKids.length > 1 ? loc.localKids.length + ' ' + esc(what) : 'Show on the map'}</small></span><span class="arr">→</span></button>`;
    }
    if (loc.hasChildren) {
      const n = (data.a2Geo[`${loc.a3}:${loc.fid}`] || []).length;
      html += `<button class="link-row" data-explore="${loc.id}"><span>Explore ${loc.a3 === 'USA' ? 'counties' : 'districts'}<small>${n ? n + ' ' + (loc.a3 === 'USA' ? 'counties' : 'districts') : 'Next administrative level'}</small></span><span class="arr">→</span></button>`;
    }
    if (loc.records.some((r) => r.file || r.local) || fl.status === 'community') html += `<button class="link-row" data-flag="${loc.id}"><span>View flag details<small>History and sources</small></span><span class="arr">→</span></button>`;
    if (fl.status !== 'official' && year == null) {
      html += `<button class="link-row is-community" data-create="${loc.id}"><span>${fl.status === 'community' ? 'Propose another community design' : 'Create a community flag'}<small>This place has no official flag, so community designs can be submitted for review</small></span><span class="arr">→</span></button>`;
    }
    html += `</div>`;
    if (loc.records.length > 1 || loc.records.some((r) => r.toYear)) html += miniTimeline(loc.records, loc.id);
    if (loc.hasChildren && data.a2[loc.a3]) {
      const feats = data.a2Geo[`${loc.a3}:${loc.fid}`] || [];
      html += childrenGrid(loc.a3, feats.map((g) => { const r = data.a2[loc.a3][g.properties.id]; return r && { id: `a2:${loc.a3}:${g.properties.id}`, name: r.name, type: r.type, records: r.records }; }).filter(Boolean), loc.a3 === 'USA' ? 'Counties' : 'Districts');
    }
    if (loc.localKids && year == null) {
      const kids = loc.localKids.map((id) => { const r = data.local.items[lcKey(id)]; const ds = r && r.level !== 'local1' ? localDesc(r, 2) : ''; return r && { id, name: r.name + (ds ? ` — ${ds}` : ''), type: r.type, records: r.records, num: r.number }; }).filter(Boolean);
      const kid = data.local.items[lcKey(loc.localKids[0])];
      html += childrenGrid(loc.a3, kids, kid.level === 'local2' ? 'Electoral wards' : /^(Node|Area|Assembly)/.test(kid.type) || new Set(kids.map((k) => k.type)).size > 1 ? 'Areas' : kid.type.startsWith('City') ? 'Cities' : 'Wards', true);
    }
  }
  openPanelHTML(html);
  wirePanelLinks();
}
function childrenGrid(a3, items, title, natural = false) {
  const enriched = items.map((it) => ({ ...it, fl: locFlag(it, null) }));
  enriched.sort((a, b) => (b.fl.status === 'official') - (a.fl.status === 'official') || (b.fl.status === 'community') - (a.fl.status === 'community') || (natural ? (a.num || 0) - (b.num || 0) || a.name.localeCompare(b.name, undefined, { numeric: true }) : a.name.localeCompare(b.name)));
  const withFlag = enriched.filter((x) => x.fl.status === 'official').length;
  const flagged = enriched.filter((x) => flagImgFor(x.fl, 160));
  const plain = enriched.filter((x) => !flagImgFor(x.fl, 160));
  const shown = flagged.slice(0, 90);
  const names = plain.length ? `<div class="plain-list"><span class="pl-k">${flagged.length ? 'No official flag' : 'None have an official flag'}</span>${plain.map((it) => `<button class="pl-item" data-go="${esc(it.id)}">${esc(it.name)}</button>`).join('')}</div>` : '';
  return `<div class="p-section"><h3>${esc(title)} <span class="src-mini" style="font-family:var(--sans);font-weight:400">· ${withFlag} of ${enriched.length} with an official flag</span></h3>${shown.length ? `<div class="children">${shown.map((it) => {
    const img = flagImgFor(it.fl, 160);
    const cls = it.fl.status === 'community' ? 'comm' : img ? '' : 'none';
    return `<button class="child" data-go="${esc(it.id)}"><div class="ch-f ${cls}" style="${img ? `background-image:url('${img}');background-size:100% 100%` : ''}"></div><div class="ch-n">${esc(it.name)}</div><div class="ch-s">${esc(STATUS_LABEL[it.fl.status])}</div></button>`;
  }).join('')}</div>` : ''}${flagged.length > shown.length ? `<p class="src-mini">+ ${flagged.length - shown.length} more — use search or zoom the map.</p>` : ''}${names}</div>`;
}

function openHistPanel(d) {
  const p = d.properties; const ent = d.entKey && data.entities[d.entKey];
  const fl = ent ? flagAt(ent.records, state.year) : { status: 'unavail' };
  const precision = { 1: 'Approximate', 2: 'Moderately precise', 3: 'Determined by international law' }[p.BORDERPRECISION] || 'Unknown';
  let html = flagBlock(fl, p.NAME);
  html += `<div class="p-kicker">${state.year} · ${esc(ent?.level || 'Historical territory')}</div><h1 class="p-title">${esc(p.NAME || 'Unnamed territory')}</h1>`;
  if (ent && ent.name && ent.name !== p.NAME) html += `<div class="p-sub">Linked to: ${esc(ent.official || ent.name)}</div>`;
  html += statusChip(fl);
  if (fl.status === 'unavail') html += `<div class="note warn">Historical data unavailable for this location in ${state.year}. ${esc(SITE_NAME)} does not substitute a modern flag.</div>`;
  else if (fl.rec?.note) html += `<div class="note">${esc(fl.rec.note)} <span class="src-mini">${srcLink(fl.rec.source)}</span></div>`;
  html += facts([
    ['Name in dataset', esc(p.NAME)],
    p.SUBJECTO && p.SUBJECTO !== p.NAME ? ['Subject to', esc(p.SUBJECTO)] : null,
    p.PARTOF && p.PARTOF !== p.NAME ? ['Part of', esc(p.PARTOF)] : null,
    ['Flag in use', fl.rec && fl.status !== 'unavail' ? esc(fl.rec.title) : null],
    ['Border precision', precision],
    ['Boundaries', `historical-basemaps ${snapshotFor(state.year)} snapshot <span class="src-mini">(<a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">source</a>)</span>`],
  ]);
  if (ent) {
    html += `<div class="p-actions"><button class="link-row" data-flag="${d.entKey}"><span>View flag details<small>Full timeline and sources</small></span><span class="arr">→</span></button>`;
    if (d.entKey.startsWith('c:')) html += `<button class="link-row" data-today="${d.entKey}"><span>See this place today<small>Switch to Current</small></span><span class="arr">→</span></button>`;
    html += `</div>` + miniTimeline(ent.records, d.entKey);
  }
  openPanelHTML(html);
  wirePanelLinks();
  $$('[data-today]', panel).forEach((el) => (el.onclick = async () => { await setYear(null); select(el.dataset.today, { zoom: true }); }));
}
function openEntityPanelOnly(id) {
  const e = data.entities[id];
  openPanelHTML(`<div class="p-kicker">${esc(e.level)}</div><h1 class="p-title">${esc(e.name)}</h1><div class="note warn">This entity is not drawn in the boundary snapshot for ${state.year}.</div><div class="p-actions"><button class="link-row" data-flag="${id}"><span>View flag details</span><span class="arr">→</span></button></div>${miniTimeline(e.records, id)}`);
  wirePanelLinks();
}

// ---------------------------------------------------------------- flag detail page
async function openDetail(id, recIdx = null) {
  const ov = $('#detail');
  const loc = await getLoc(id);
  if (!loc) return;
  const records = loc.records || [];
  const comm = data.community.get(id);
  let fl = locFlag(loc, state.year);
  let rec = recIdx != null ? records[recIdx] : fl.rec;
  const showComm = recIdx == null && fl.status === 'community';
  if (!rec && !showComm) rec = records.find((r) => r.file || r.local) || records[0];
  const st = showComm ? 'community' : rec ? (rec.status === 'none' ? 'none' : rec.toYear == null ? 'official' : 'historical') : 'unavail';
  const c = loc.country; const ent = loc.entity;
  const parentName = loc.parent ? (await getLoc(loc.parent))?.name : null;
  const big = showComm ? comm.preview_svg : rec && (rec.file || rec.local) ? `<img src="${recURL(rec, 1200)}" alt="${esc(rec.title)}">` : '';
  const sym = ent?.symbolism || [];
  const related = [...(ent?.related || [])];
  if (loc.kind === 'a1' || loc.kind === 'a2') {
    related.push(loc.parent);
    const sib = loc.kind === 'a1' ? Object.entries(data.a1[loc.a3]).filter(([f, r]) => f !== loc.fid && r.status === 'official').slice(0, 8).map(([f]) => `a1:${loc.a3}:${f}`) : [];
    related.push(...sib);
  }
  if (loc.kind === 'c' && !related.length) {
    // a country's own regional flags (sourced records only)
    try { await ensureA1(loc.a3); Object.entries(data.a1[loc.a3] || {}).filter(([, r]) => r.status === 'official').slice(0, 8).forEach(([f]) => related.push(`a1:${loc.a3}:${f}`)); } catch { }
  }
  if (loc.alias) related.unshift(loc.alias);
  const rel = (await Promise.all([...new Set(related)].filter(Boolean).map((r) => getLoc(r).catch(() => null)))).filter((r) => r && flagImgFor(locFlag(r, null), 240));
  const sources = new Map();
  records.forEach((r) => r.source && sources.set(r.source.url, r.source));
  sym.forEach((s) => s.source && sources.set(s.source.url, s.source));
  records.forEach((r) => r.file && sources.set(commonsPage(r.file), { label: `Wikimedia Commons — ${r.file}`, url: commonsPage(r.file) }));

  ov.innerHTML = `<div class="ov-head"><span class="ov-t">${esc(SITE_NAME)} · Flag record</span><div style="display:flex;gap:8px"><button class="btn" data-show>Show on map</button><button class="icon-btn" data-x aria-label="Close">×</button></div></div>
  <div class="ov-body">
    <div class="fd-hero${big ? '' : ' no-flag'}">
      ${big ? `<div class="fd-flag" ${showComm ? 'style="outline:2px dashed var(--community);outline-offset:-10px"' : ''}>${big}</div>` : ''}
      <div>
        <div class="p-kicker">${esc(loc.level)}${c ? ' · ' + esc(c.name) : ''}</div>
        <h1 class="fd-title">${esc(showComm ? comm.title : rec?.title && rec.title !== 'Current flag' ? rec.title : 'Flag of ' + loc.name)}</h1>
        <div class="p-sub">${esc(loc.name)}${loc.official && loc.official !== loc.name ? ' — ' + esc(loc.official) : ''}</div>
        ${statusChip({ status: st, rec })}
        ${showComm ? `<div class="note comm"><b>⚑ Community-contributed flag</b><br>Not an official flag of this location. Designed by <b>${esc(comm.submitted_by)}</b>; approved by ${esc(SITE_NAME)} reviewers on ${esc(fmtDate(comm.approved_at?.slice(0, 10)))}.</div>` : ''}
        ${facts([
          ['Name', esc(showComm ? comm.title : !rec ? '—' : /^(current|national) flag$/i.test(rec.title || '') ? `Flag of ${loc.name}` : rec.title || '—')],
          ['Location', esc(loc.name)],
          ['Administrative level', esc(loc.level)],
          ['Country', c ? esc(c.name) : loc.kind === 'h' ? 'Former state' : null],
          ['Part of', parentName && esc(parentName)],
          ['Capital', (c && loc.kind === 'c' && c.capital) ? esc(c.capital) : loc.rec?.capital ? esc(loc.rec.capital) : null],
          ['Adopted', showComm ? 'Not applicable (community design)' : rec?.from ? esc(fmtDate(rec.from)) : rec && rec.status !== 'none' ? '<span class="src-mini">Not recorded</span>' : null],
          ['Retired', !showComm && rec?.to ? esc(fmtDate(rec.to)) : null],
          ['Status', esc(STATUS_LABEL[st])],
          ['Current / historical', showComm ? 'Current (community)' : rec ? (rec.toYear == null ? 'Current' : 'Historical') : null],
        ])}
        ${showComm && comm.description ? `<p style="color:var(--ink-2)">${esc(comm.description)}</p>${comm.inspiration ? `<p class="src-mini">Inspiration: ${esc(comm.inspiration)}</p>` : ''}` : ''}
        ${rec?.note && !showComm ? `<p style="color:var(--ink-2)">${esc(rec.note)} <span class="src-mini">${srcLink(rec.source)}</span></p>` : ''}
      </div>
    </div>
    <div class="fd-cols">
      <div>
        <h2 class="fd-h">History</h2>
        ${records.length ? `<ol class="tl">${records.map((r, i) => {
          const img = recURL(r, 400);
          return `<li class="${r.toYear == null ? 'is-cur' : ''}"><div class="tl-y">${r.fromYear || '—'}</div><div class="tl-dot"></div>${img ? `<div class="tl-f" style="background-image:url('${img}')"></div>` : `<div class="tl-f none">No flag</div>`}<div><div class="tl-t">${esc(r.title)}</div><div class="tl-r">${esc(fmtRange(r))}</div><div class="tl-n">${esc(r.note || '')}</div><div class="tl-s">${srcLink(r.source)}</div></div></li>`;
        }).join('')}${comm ? `<li class="is-cur"><div class="tl-y">${esc(comm.approved_at?.slice(0, 4) || '')}</div><div class="tl-dot" style="border-color:var(--community)"></div><div class="tl-f" style="background-image:url('${svgDataURL(comm.preview_svg)}');outline:1.5px dashed var(--community);outline-offset:2px"></div><div><div class="tl-t">${esc(comm.title)} <span class="comm-tag">· Community design</span></div><div class="tl-r">Approved ${esc(fmtDate(comm.approved_at?.slice(0, 10)))}</div><div class="tl-n">Not an official flag. Shown because this location has no official flag.</div></div></li>` : ''}</ol>` : '<p class="empty">No flag history is recorded for this location.</p>'}
        ${!ent?.curated && loc.kind === 'c' ? '<div class="note warn">This country\'s flag history comes from Wikidata and has not been reviewed by hand yet. Earlier flags may be missing.</div>' : ''}
        <h2 class="fd-h">Symbolism</h2>
        ${sym.length ? `<ul class="sym">${sym.map((s) => `<li><b>${esc(s.element)}</b>${esc(s.meaning)}<div class="src-mini">${srcLink(s.source)}</div></li>`).join('')}</ul>` : `<p class="empty">No sourced symbolism has been recorded for this flag yet. ${esc(SITE_NAME)} only publishes documented meanings.</p>`}
      </div>
      <div>
        <h2 class="fd-h">Related flags</h2>
        ${rel.length ? `<div class="related">${rel.map((r) => { const f = locFlag(r, null); const img = flagImgFor(f, 240); return `<button class="child" data-rel="${esc(r.id)}"><div class="ch-f ${img ? '' : 'none'}" style="${img ? `background-image:url('${img}');background-size:100% 100%` : ''}"></div><div class="ch-n">${esc(r.name)}</div><div class="ch-s">${esc(r.level)}</div></button>`; }).join('')}</div>` : '<p class="empty">No related flags recorded.</p>'}
        <h2 class="fd-h">Sources</h2>
        <ol class="sources">${[...sources.values()].map((s) => `<li>${srcLink(s)}</li>`).join('') || '<li>No sources recorded.</li>'}</ol>
        <p class="src-mini">Flag images: Wikimedia Commons (various licences) and the flag-icons project (MIT). Boundaries: Natural Earth, us-atlas, geoBoundaries and historical-basemaps.</p>
      </div>
    </div>
  </div>`;
  ov.classList.remove('hidden');
  ov.scrollTop = 0;
  const close = () => { ov.classList.add('hidden'); if (location.hash.startsWith('#/flag/')) history.replaceState(null, '', state.selected ? '#/loc/' + state.selected : '#/'); };
  $('[data-x]', ov).onclick = close;
  $('[data-show]', ov).onclick = () => { close(); id.startsWith('h:') ? selectHistEntity(id) : select(id, { zoom: true }); };
  $$('[data-rel]', ov).forEach((b) => (b.onclick = () => openDetail(b.dataset.rel)));
  history.replaceState(null, '', '#/flag/' + id + (state.year ? '?y=' + state.year : ''));
}

// ---------------------------------------------------------------- timeline
function buildTimeline() {
  const ticks = $('#tb-ticks');
  const span = NOW_YEAR - MIN_YEAR;
  let h = '';
  for (let y = 1880; y <= NOW_YEAR; y += 10) h += `<div class="tb-tick" style="left:${((y - MIN_YEAR) / span) * 100}%">${y % 20 === 0 ? `<span>${y}</span>` : ''}</div>`;
  for (const s of SNAPSHOTS) h += `<div class="tb-snap" title="Boundary snapshot ${s}" style="left:${((s - MIN_YEAR) / span) * 100}%"></div>`;
  h += `<div class="tb-snap" title="Modern boundaries from ${MODERN_FROM}" style="left:${((MODERN_FROM - MIN_YEAR) / span) * 100}%;border-color:var(--official)"></div>`;
  ticks.innerHTML = h;
  $('#tb-range').max = NOW_YEAR;
  updateTimeUI();
}
function updateTimeUI() {
  const tb = $('#timebar'); const y = state.year;
  tb.classList.toggle('is-current', y == null);
  $('#tb-current').classList.toggle('is-on', y == null);
  $('#tb-current').setAttribute('aria-pressed', y == null);
  $('#tb-year-input').value = y == null ? NOW_YEAR : y;
  $('#tb-range').value = y == null ? NOW_YEAR : y;
  const snap = snapshotFor(y);
  let note = '';
  if (y == null) note = '<b>Current</b> boundaries &amp; flags · Natural Earth';
  else if (snap === 'modern') note = `Modern boundaries (Natural Earth) · flags as of <b>${y}</b>`;
  else note = `Boundaries: <b>${snap}</b> snapshot${snap !== y ? ` (nearest before ${y})` : ''} · historical-basemaps, approximate`;
  $('#tb-note').innerHTML = note;
  const msg = $('#map-msg');
  if (y != null) {
    msg.innerHTML = snap === 'modern' ? `Viewing <b>${y}</b>. Countries show the flag in use that year where sourced. Sub-national history is not yet available.` : `Viewing <b>${y}</b>. Grey dotted markers mean historical flag data is unavailable. Modern flags are never substituted.`;
    msg.classList.remove('hidden');
  } else msg.classList.add('hidden');
}
let yearReq = 0;
export async function setYear(y, opts = {}) {
  if (y != null) y = Math.max(MIN_YEAR, Math.min(NOW_YEAR, Math.round(y)));
  if (y === NOW_YEAR && opts.fromSlider) y = null;
  const req = ++yearReq;
  state.year = y;
  updateTimeUI();
  const snap = snapshotFor(y);
  if (snap !== 'modern') await loadHist(snap);
  if (req !== yearReq) return;
  if (y != null) { extraA1 = new Set(); if (state.focus.level !== 'world') state.focus = { level: 'world' }; }
  if (state.selected && (state.selected.startsWith('hist:') && !isHistMode() || (isHistMode() && !state.selected.startsWith('hist:')))) { state.selected = null; closePanel(); }
  redrawAll(); renderCrumbs();
  if (!opts.silent && state.selected) { const s = state.selected; if (!s.startsWith('hist:')) getLoc(s).then((l) => l && openPanel(l)); }
  if (!opts.silent) setHash(state.selected && !state.selected.startsWith('hist:') ? state.selected : '');
}

// ---------------------------------------------------------------- routing
let suppressRoute = false;
function setHash(id) {
  const y = state.year ? `?y=${state.year}` : '';
  const h = id ? `#/loc/${id}${y}` : (y ? `#/${y}` : '#/');
  if (location.hash !== h) { suppressRoute = true; history.replaceState(null, '', h); setTimeout(() => (suppressRoute = false), 0); }
}
async function route() {
  if (suppressRoute) return;
  const h = decodeURIComponent(location.hash.slice(1));
  const [p, q] = h.split('?');
  const y = q && /y=(\d{4})/.exec(q)?.[1];
  if (y && +y !== state.year) await setYear(+y, { silent: true });
  else if (!y && state.year != null && !p.startsWith('/flag/')) await setYear(null, { silent: true });
  // overlays that don't belong to the new route are closed (back/forward, edited URLs)
  if (!p.startsWith('/flag/')) $('#detail').classList.add('hidden');
  if (p !== '/create') $('#creator').classList.add('hidden');
  if (p !== '/review') $('#review').classList.add('hidden');
  if (p.startsWith('/loc/')) { const id = p.slice(5); id.startsWith('h:') ? selectHistEntity(id) : select(id, { zoom: true }); }
  else if (p.startsWith('/flag/')) openDetail(p.slice(6));
  else if ((p === '/' || p === '') && (state.selected || state.focus.level !== 'world' || transform.k > 1.01)) resetView();
  else if (p === '/create') openCreatorFor(null);
  else if (p === '/review') openReview();
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------- creator / review (lazy modules)
async function openCreatorFor(locId) {
  const m = await import('./creator.js');
  m.openCreator(locId, { onDone: async () => { await loadCommunity(); scheduleMarkers(); } });
}
async function openReview() {
  const m = await import('./review.js');
  m.openReview({ onChange: async () => { await loadCommunity(); scheduleMarkers(); refreshReviewCount(); if (state.selected) { const l = await getLoc(state.selected); l && openPanel(l); } } });
}
async function refreshReviewCount() {
  if (state.user?.role !== 'admin') return;
  try { const j = await api('/api/admin/submissions?status=pending'); $('#review-count').textContent = j.counts.pending || ''; } catch { }
}

// ---------------------------------------------------------------- UI wiring
function wireUI() {
  attachSearch($('#search-input'), $('#search-results'), (r) => { $('#search-input').value = ''; $('#search-input').blur(); const id = r[0]; id.startsWith('h:') ? selectHistEntity(id) : select(id, { zoom: true }); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#search-input').focus(); }
    if (e.key === 'Escape') { if (!$('#detail').classList.contains('hidden')) $('[data-x]', $('#detail'))?.click(); }
  });
  $('[data-action=home]').onclick = (e) => { e.preventDefault(); resetView(); };
  $('#btn-create').onclick = () => openCreatorFor(state.selected && !state.selected.startsWith('hist:') && !state.selected.startsWith('h:') ? state.selected : null);
  $('#btn-review').onclick = () => openReview();
  $('#btn-account').onclick = async () => {
    if (!state.user) return openAuth();
    const m = $('#account-menu');
    if (!m.classList.contains('hidden')) return m.classList.add('hidden');
    m.innerHTML = `<div class="am-head"><span class="eyebrow">Signed in</span><b>${esc(state.user.username)}</b>${state.user.role === 'admin' ? ' <span class="am-role">Reviewer</span>' : ''}</div>
      <div class="am-sec"><span class="eyebrow">My submissions</span><div class="am-list"><span class="muted">Loading…</span></div></div>
      <button class="btn btn-ghost am-out" data-signout>Sign out</button>`;
    m.classList.remove('hidden');
    $('[data-signout]', m).onclick = async () => { m.classList.add('hidden'); await api('/api/auth/logout', { body: {} }); setUser(null); toast('Signed out'); };
    try {
      const j = await api('/api/submissions/mine');
      $('.am-list', m).innerHTML = j.submissions.length ? j.submissions.map((x) => `<button class="am-item" data-loc="${esc(x.location_id)}">
        <img src="${svgDataURL(x.preview_svg)}" alt=""><span><b>${esc(x.location_name)}</b><small>${esc(x.title)}</small>
        ${x.public_reason ? `<small class="am-reason">“${esc(x.public_reason)}”</small>` : ''}</span><em class="st st-${x.status}">${x.status}</em></button>`).join('')
        : '<span class="muted">None yet. Find a place with no official flag and design one.</span>';
      $$('.am-item', m).forEach((b) => (b.onclick = () => { m.classList.add('hidden'); select(b.dataset.loc, { zoom: true }); }));
    } catch (e) { $('.am-list', m).textContent = e.message; }
  };
  document.addEventListener('pointerdown', (e) => { const m = $('#account-menu'); if (!m.classList.contains('hidden') && !m.contains(e.target) && e.target.id !== 'btn-account') m.classList.add('hidden'); });
  onAuth((u) => {
    $('#btn-account').textContent = u ? u.username : 'Sign in';
    $('#btn-review').classList.toggle('hidden', !(u && u.role === 'admin'));
    refreshReviewCount();
  });
  // controls
  $$('#controls [data-ctl]').forEach((b) => (b.onclick = () => {
    const c = b.dataset.ctl;
    if (c === 'in') { svg.transition().duration(350).call(zoom.scaleBy, 2); setTimeout(scheduleAutoFocus, 400); }
    if (c === 'out') { svg.transition().duration(350).call(zoom.scaleBy, 0.5); setTimeout(scheduleAutoFocus, 400); }
    if (c === 'reset') resetView();
    if (c === 'flags') { $('#flag-menu').classList.toggle('hidden'); b.classList.toggle('is-on'); }
    if (c === 'full') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
    if (c === 'random') randomPlace();
  }));
  $$('#flag-menu [data-opt]').forEach((inp) => (inp.oninput = () => {
    const k = inp.dataset.opt; state.opts[k] = inp.type === 'checkbox' ? inp.checked : +inp.value; updateBasemap(); scheduleMarkers();
    $$('#legend .k-opt').forEach((li) => li.classList.toggle('hidden', !state.opts.showNone));
  }));
  // timeline
  const range = $('#tb-range');
  range.oninput = () => { const v = +range.value; $('#tb-year-input').value = v; throttledYear(v); };
  range.onchange = () => setYear(+range.value, { fromSlider: true });
  $('#tb-current').onclick = () => setYear(null);
  $$('.tb-step').forEach((b) => (b.onclick = () => setYear((state.year ?? NOW_YEAR) + +b.dataset.step)));
  const yi = $('#tb-year-input');
  yi.onkeydown = (e) => { if (e.key === 'Enter') { const v = +yi.value; if (v >= MIN_YEAR && v <= NOW_YEAR) setYear(v === NOW_YEAR ? null : v); else { toast(`Supported years: ${MIN_YEAR}–${NOW_YEAR}`); updateTimeUI(); } yi.blur(); } };
  yi.onfocus = () => yi.select();
  svg.on('click', (e) => { if (e.target === svg.node() || e.target.classList.contains('sphere') || e.target.classList.contains('graticule')) { /* clicking the sea keeps the view */ } });
}
const throttledYear = throttle((v) => setYear(v, { fromSlider: true, silent: true }), 120);

async function randomPlace() {
  await ensureSearch();
  const pool = data.search.filter((r) => r[5] === 'official' && (r[0].startsWith('a1:') || r[0].startsWith('c:') || r[0].startsWith('a2:')));
  const r = pool[Math.floor(Math.random() * pool.length)];
  if (state.year != null) await setYear(null, { silent: true });
  select(r[0], { zoom: true });
  toast(`Random place: ${r[1]}`);
}

// ---------------------------------------------------------------- utils
function debounce(f, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; }
function throttle(f, ms) { let last = 0, t; return (...a) => { const now = Date.now(); clearTimeout(t); if (now - last > ms) { last = now; f(...a); } else t = setTimeout(() => { last = Date.now(); f(...a); }, ms); }; }

boot().catch((e) => { console.error(e); $('#boot').innerHTML = `<div class="boot-in">Could not load the atlas: ${esc(e.message)}</div>`; });
