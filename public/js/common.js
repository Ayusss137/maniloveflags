// Flag Atlas — shared state, data access, helpers.
export const SITE_NAME = (window.SITE && window.SITE.name) || 'Flag Atlas';   // set in /config.js
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

export const SNAPSHOTS = [1880, 1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010];
export const MODERN_FROM = 2012; // Natural Earth (modern) boundaries used from this year on
export const MIN_YEAR = 1880;
export const NOW_YEAR = new Date().getFullYear();

export const state = {
  year: null,                  // null = Current
  focus: { level: 'world' },   // {level:'country',a3} | {level:'admin1',a3,fid}
  selected: null,              // selected location id
  opts: { showFlags: true, showNone: false, showCommunity: true, flagScale: 1, landcover: true },
  user: null,
};

export const data = {
  countries: null, entities: null, n3: null, histMap: null, search: null,
  a1: {}, a1Geo: {}, a2: {}, a2Geo: {}, a2Index: null, usIndex: null, hist: {}, local: null, localGeo: {}, stations: null,
  community: new Map(),        // location_id -> approved community flag
};

const jcache = new Map();
export function getJSON(url) {
  if (!jcache.has(url)) jcache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }).catch((e) => { jcache.delete(url); throw e; }));
  return jcache.get(url);
}

export async function api(path, opts = {}) {
  const r = await fetch(path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: opts.body ? { 'Content-Type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Request failed'), { status: r.status });
  return j;
}

export async function loadCommunity() {
  try {
    const j = await api('/api/community');
    data.community = new Map(j.flags.map((f) => [f.location_id, f]));
  } catch { /* offline preview */ }
}

// ---------- flag images ----------
export function commonsURL(file, width = 160) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/ /g, '_'))}?width=${width}`;
}
export function commonsPage(file) { return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`; }
export function recURL(rec, width = 160) {
  if (!rec) return null;
  if (rec.local) return `/flags/country/${rec.local}.svg`;
  if (rec.file) return commonsURL(rec.file, width);
  return null;
}
export function refURL(ref, width = 80) {
  if (!ref) return null;
  if (ref.startsWith('l:')) return `/flags/country/${ref.slice(2)}.svg`;
  if (ref.startsWith('w:')) return commonsURL(ref.slice(2), width);
  return null;
}
export function svgDataURL(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

// ---------- time ----------
export function snapshotFor(year) {
  if (year == null || year >= MODERN_FROM) return 'modern';
  let s = SNAPSHOTS[0];
  for (const y of SNAPSHOTS) if (y <= year) s = y;
  return s;
}
export function fmtDate(d) {
  if (!d) return null;
  const s = String(d);
  if (/^\d{4}$/.test(s)) return s;
  if (s.includes('T')) { const t = new Date(s); if (!isNaN(t)) return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  const [y, m, day] = s.split('-').map(Number);
  if (!m || (m === 1 && day === 1 && s.length > 4 && false)) return String(y);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${day} ${months[m - 1]} ${y}`;
}
export function fmtRange(r) {
  const a = r.from ? fmtDate(r.from) : 'Date unknown';
  const b = r.to ? fmtDate(r.to) : 'present';
  return `${a} – ${b}`;
}
export const fmtNum = (n) => (n == null || n === '' ? null : Number(n).toLocaleString('en-US'));

/** Which flag record applies for a set of records in a given year (null = current). */
export function flagAt(records, year) {
  if (!records || !records.length) return { status: 'unavail' };
  if (year == null) {
    const r = records.find((x) => x.toYear == null);
    if (!r) return { status: 'unavail' };
    return { status: r.status === 'none' ? 'none' : 'official', rec: r };
  }
  const r = records.find((x) => x.fromYear != null && x.fromYear <= year && (x.toYear == null || year < x.toYear));
  if (!r) return { status: 'unavail' };
  if (r.status === 'none') return { status: 'none', rec: r };
  return { status: r.toYear == null ? 'official' : 'historical', rec: r };
}

export const STATUS_LABEL = {
  official: 'Official flag', historical: 'Historical flag', community: 'Community-contributed', none: 'No known official flag', unavail: 'Data unavailable',
};

// ---------- location model ----------
// id formats: c:IND | a1:IND:IN-TN | a2:USA:06037 | a2:IND:IN-TN-chennai | h:ussr
export async function ensureA1(a3) {
  if (!data.a1[a3]) {
    const [d, g] = await Promise.all([getJSON(`/data/a1/${a3}.json`), getJSON(`/geo/admin1/${a3}.json`)]);
    data.a1[a3] = d;
    const obj = Object.values(g.objects)[0];
    data.a1Geo[a3] = topojson.feature(g, obj).features;
  }
  return data.a1[a3];
}
export async function ensureA2Index() {
  if (!data.a2Index) {
    data.a2Index = await getJSON('/data/a2/index.json');
    data.usIndex = await getJSON('/data/a2/USA_index.json'); // US-CA -> "06"
  }
  return data.a2Index;
}
export function hasA2(a3, fid) {
  return !!(data.a2Index && data.a2Index[a3] && data.a2Index[a3].includes(fid));
}
export async function ensureA2(a3, fid) {
  await ensureA2Index();
  if (!hasA2(a3, fid)) return null;
  const key = `${a3}:${fid}`;
  if (!data.a2[a3]) data.a2[a3] = await getJSON(`/data/a2/${a3}.json`);
  if (!data.a2Geo[key]) {
    const file = a3 === 'USA' ? data.usIndex[fid] : fid;
    const g = await getJSON(`/geo/admin2/${a3}/${file}.json`);
    data.a2Geo[key] = topojson.feature(g, Object.values(g.objects)[0]).features;
  }
  return data.a2Geo[key];
}

// ---------- local divisions (below districts: city wards etc.) ----------
// id format: lc:IND:<key>   e.g. lc:IND:mum-KW (BMC K/W ward), lc:IND:mum-ew-063, lc:IND:navi-mumbai, lc:IND:nmmc-012
let localP = null;
export function ensureLocal() {
  if (data.local) return Promise.resolve(data.local);
  return (localP ??= getJSON('/data/local.json').then((d) => (data.local = d)));
}
export function localKids(id) { return (data.local && data.local.children[id]) || null; }
export async function ensureLocalGeo(parentId) {
  await ensureLocal();
  const file = data.local.geo[parentId];
  if (!file) return null;
  if (!data.localGeo[parentId]) {
    const g = await getJSON(`/geo/local/${file}.json`);
    data.localGeo[parentId] = topojson.feature(g, Object.values(g.objects)[0]).features;
  }
  return data.localGeo[parentId];
}
export async function ensureStations() {
  if (!data.stations) data.stations = (await getJSON('/geo/local/stations.json')).features;
  return data.stations;
}
/** Short human description of a local division: its stations / areas. */
export function localDesc(rec, n = 3) {
  if (!rec) return '';
  const st = (rec.stations || []).filter((s) => s.kind === 'rail').map((s) => s.name);
  const names = [...new Set([...st, ...(rec.areas || [])])];
  if (!names.length && rec.nearest_station) return `near ${rec.nearest_station.name}`;
  return names.slice(0, n).join(' · ');
}

/** Resolve a location id to a normalized record (loads data as needed). */
export async function getLoc(id) {
  if (!id) return null;
  const [kind, a, ...rest] = id.split(':');
  if (kind === 'c') {
    const c = data.countries[a]; const e = data.entities[id];
    if (!c) return null;
    return { id, kind, a3: a, name: c.name, official: c.official, level: 'Country', records: e?.records || [], entity: e, country: c, parent: null };
  }
  if (kind === 'h') {
    const e = data.entities[id]; if (!e) return null;
    return { id, kind, name: e.name, official: e.official, level: e.level, records: e.records, entity: e, parent: null, alias: e.alias };
  }
  if (kind === 'a1') {
    const fid = rest.join(':'); const d = (await ensureA1(a))[fid];
    if (!d) return null;
    await ensureA2Index();
    return { id, kind, a3: a, fid, name: d.name, level: d.type, records: d.records, rec: d, country: data.countries[a], parent: `c:${a}`, hasChildren: hasA2(a, fid), note: d.noteOverride };
  }
  if (kind === 'a2') {
    const fid = rest.join(':');
    if (!data.a2[a]) data.a2[a] = await getJSON(`/data/a2/${a}.json`);
    const d = data.a2[a][fid]; if (!d) return null;
    if (a === 'IND') await ensureLocal();
    return { id, kind, a3: a, fid, name: d.name, level: d.type, records: d.records, rec: d, country: data.countries[a], parent: d.parent, note: d.noteOverride, disputed: !!d.disputed, localKids: localKids(id) };
  }
  if (kind === 'lc') {
    const fid = rest.join(':');
    await ensureLocal();
    const d = data.local.items[fid]; if (!d) return null;
    let a2 = d.parent; while (a2 && a2.startsWith('lc:')) a2 = data.local.items[a2.split(':').slice(2).join(':')]?.parent;
    return { id, kind, a3: a, fid, name: d.name, level: d.type, records: d.records, rec: d, country: data.countries[a], parent: d.parent, a2, note: d.note, disputed: false, localKids: localKids(id) };
  }
  return null;
}
export function locFlag(loc, year) {
  const r = flagAt(loc.records, year);
  if (year == null && r.status !== 'official') {
    const comm = data.community.get(loc.id);
    if (comm && state.opts.showCommunity) return { status: 'community', comm, base: r };
  }
  return r;
}
export function flagImgFor(f, width = 160) {
  if (!f) return null;
  if (f.status === 'community') return svgDataURL(f.comm.preview_svg);
  return recURL(f.rec, width);
}

// ---------- search ----------
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let searchIdx = null;
export async function ensureSearch() {
  if (!data.search) {
    const [rows, loc] = await Promise.all([getJSON('/data/search.json'), ensureLocal().catch(() => null)]);
    if (loc) for (const [k, r] of Object.entries(loc.items)) {
      const where = r.city && !r.name.includes(r.city) ? `${r.city}${r.ward && r.level === 'local2' ? ' · ' + r.ward + ' Ward' : ''}` : 'Maharashtra';
      const desc = localDesc(r, 3);
      rows.push([`lc:IND:${k}`, r.name, `${where}${desc ? ' · ' + desc : ''}`, r.type, '', r.status, '', [...(r.stations || []).map((s) => s.name), ...(r.areas || [])].join(' | ')]);
    }
    data.search = rows;
  }
  if (!searchIdx) searchIdx = data.search.map((r) => ({ r, n: norm(r[1]), alt: norm(r[2]), kw: r[7] ? norm(r[7]) : '' }));
  return searchIdx;
}
const LEVEL_BONUS = (lvl, id) => (id.startsWith('c:') ? 18 : id.startsWith('h:') ? 10 : id.startsWith('a1:') ? 8 : id.startsWith('lc:') ? -2 : 0);
export async function searchLocations(q, filter) {
  const idx = await ensureSearch();
  const n = norm(q.trim());
  if (!n) return [];
  const out = [];
  for (const it of idx) {
    if (filter && !filter(it.r)) continue;
    let s = 0;
    if (it.n === n) s = 100;
    else if (it.n.startsWith(n)) s = 75;
    else if (it.n.includes(' ' + n) || it.n.includes('-' + n)) s = 55;
    else if (it.n.includes(n)) s = 35;
    else if (it.alt && it.alt.includes(n) && it.r[0].startsWith('c:')) s = 30;
    else if (it.alt && it.alt.startsWith(n) && n.length > 2) s = 20;
    else if (it.kw && n.length > 2 && (it.kw.startsWith(n) || it.kw.includes('| ' + n))) s = it.r[0].includes(':mum-ew-') || it.r[0].includes(':nmmc-') ? 14 : 24;
    if (!s) continue;
    s += LEVEL_BONUS(it.r[3], it.r[0]) - Math.min(it.n.length, 30) * 0.15;
    out.push([s, it.r]);
  }
  out.sort((a, b) => b[0] - a[0]);
  return out.slice(0, 14).map((x) => x[1]);
}
export function searchRowHTML(r, i) {
  const [id, name, ctx, level, ref, status, extra] = r;
  const img = refURL(ref, 80);
  const comm = data.community.get(id);
  const thumb = comm && status !== 'official' ? `<img class="sr-flag" src="${svgDataURL(comm.preview_svg)}" alt="" style="outline:1.5px dashed var(--community);outline-offset:1px">`
    : img ? `<img class="sr-flag" src="${img}" alt="" loading="lazy" style="object-fit:contain;background:#f6f5f1">`
    : '';
  const isH = id.startsWith('h:');
  const st = comm && status !== 'official' ? 'Community' : isH ? `Historical${extra ? ' · from ' + extra : ''}` : status === 'official' ? 'Official' : 'No known flag';
  const ctxTxt = id.startsWith('c:') ? (ctx || 'Country') : ctx;
  return `<div class="sr" data-i="${i}" data-id="${esc(id)}" role="option">${thumb}<div><div class="sr-name">${esc(name)}</div><div class="sr-meta">${esc(level)}${ctxTxt && !id.startsWith('c:') ? ' · ' + esc(ctxTxt) : ''}</div></div><div class="sr-meta">${st}</div></div>`;
}
export function attachSearch(input, box, onPick, filter) {
  let rows = [], active = -1, t = null;
  const render = () => {
    box.innerHTML = rows.length ? rows.map(searchRowHTML).join('') : (input.value.trim() ? '<div class="sr-empty">No matching locations in the atlas.</div>' : '');
    box.classList.toggle('open', !!input.value.trim());
    active = -1;
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { rows = await searchLocations(input.value, filter); render(); }, 90); });
  input.addEventListener('focus', () => { ensureSearch(); if (input.value.trim()) box.classList.add('open'); });
  input.addEventListener('keydown', (e) => {
    const items = $$('.sr', box);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle('is-active', i === active)); items[active]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { const r = rows[Math.max(active, 0)]; if (r) { pick(r); } }
    else if (e.key === 'Escape') { box.classList.remove('open'); input.blur(); }
  });
  const pick = (r) => { box.classList.remove('open'); onPick(r); };
  box.addEventListener('mousedown', (e) => { const el = e.target.closest('.sr'); if (el) { e.preventDefault(); pick(rows[+el.dataset.i]); } });
  document.addEventListener('mousedown', (e) => { if (!box.contains(e.target) && e.target !== input) box.classList.remove('open'); });
}

// ---------- UI helpers ----------
let toastT;
export function toast(msg, ms = 2800) {
  const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), ms);
}
export function srcLink(src) {
  if (!src) return '';
  return `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.label)}</a>`;
}

// ---------- auth ----------
const authListeners = [];
export function onAuth(fn) { authListeners.push(fn); }
export function setUser(u) { state.user = u; authListeners.forEach((f) => f(u)); }
export async function refreshUser() { try { const j = await api('/api/auth/me'); setUser(j.user); } catch { setUser(null); } }
export function requireLogin(reason) {
  return new Promise((resolve) => {
    if (state.user) return resolve(state.user);
    openAuth(reason, resolve);
  });
}
export function openAuth(reason, done, mode = 'login') {
  const wrap = $('#auth');
  const draw = () => {
    wrap.innerHTML = `<form class="modal" autocomplete="on">
      <h2>${mode === 'login' ? 'Sign in' : 'Create an account'}</h2>
      <p>${esc(reason || 'Sign in to submit community flags and track your submissions.')}</p>
      <div class="field"><label>Username</label><input name="username" required minlength="3" autocomplete="username"></div>
      <div class="field"><label>Password</label><input name="password" type="password" required ${mode === 'login' ? '' : 'minlength="8" maxlength="200"'} autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></div>
      <div class="err" id="auth-err"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" data-x>Cancel</button><button class="btn btn-ink" type="submit">${mode === 'login' ? 'Sign in' : 'Create account'}</button></div>
      <div class="switch">${mode === 'login' ? `New to ${esc(SITE_NAME)}? <button type="button" data-sw>Create an account</button>` : 'Already have an account? <button type="button" data-sw>Sign in</button>'}</div>
      ${mode === 'login' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '<div class="demo-hint">Local test reviewer: <b>admin</b> / <b>atlas-admin</b> (only on your computer)</div>' : ''}
    </form>`;
    const f = $('form', wrap);
    $('[data-x]', wrap).onclick = () => { wrap.classList.add('hidden'); done && done(null); };
    $('[data-sw]', wrap).onclick = () => { mode = mode === 'login' ? 'register' : 'login'; draw(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      try {
        const j = await api(`/api/auth/${mode === 'login' ? 'login' : 'register'}`, { body: { username: f.username.value.trim(), password: f.password.value } });
        setUser(j.user); wrap.classList.add('hidden'); toast(`Signed in as ${j.user.username}`); done && done(j.user);
      } catch (err) { $('#auth-err', wrap).textContent = err.message; }
    };
    setTimeout(() => f.username.focus(), 30);
  };
  draw();
  wrap.classList.remove('hidden');
  wrap.onclick = (e) => { if (e.target === wrap) { wrap.classList.add('hidden'); done && done(null); } };
}
