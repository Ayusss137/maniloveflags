/* maniloveflags — API + static server.
 * Runs two ways:
 *   - locally:   `node server.js`  (serves public/ and the API on port 3000, data in data/db.json)
 *   - on Vercel: this file is the serverless function (module.exports = app); public/ is served by Vercel's CDN,
 *                data lives in Upstash Redis (see store.js).
 * Geography/flags are prebuilt static JSON in public/data (scripts/build_data.py, scripts/build_local.py). */
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const FlagRender = require('./public/js/flag-render.js');
const store = require('./store');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const ON_VERCEL = !!process.env.VERCEL;
const PROD = ON_VERCEL || process.env.NODE_ENV === 'production';
const SESSION_DAYS = 30;

// ---------- passwords ----------
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? no(e) : ok(k.toString('hex')))));
async function checkPassword(u, pw) {
  const h = Buffer.from(await scrypt(pw, u ? u.salt : 'no-such-user-salt'), 'hex');
  if (!u) return false; // same work as a real check, so timing does not reveal which usernames exist
  const want = Buffer.from(u.pass, 'hex');
  return want.length === h.length && crypto.timingSafeEqual(want, h);
}
async function newUser(username, password, role = 'user') {
  const salt = crypto.randomBytes(16).toString('hex');
  return { id: 'u_' + crypto.randomBytes(8).toString('hex'), username, salt, pass: await scrypt(password, salt), role, created_at: new Date().toISOString() };
}

// ---------- admin account ----------
// The admin password comes from the ADMIN_PASSWORD environment variable. Change the variable (and redeploy) to change it.
// In production there is NO default password: without ADMIN_PASSWORD no admin account is created.
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
let adminReady = null;
function ensureAdmin() {
  return (adminReady ??= (async () => {
    const pw = process.env.ADMIN_PASSWORD || (PROD ? null : 'atlas-admin');
    if (!pw) { console.warn('ADMIN_PASSWORD is not set: no admin account (review page disabled).'); return; }
    if (PROD && pw.length < 12) { console.warn('ADMIN_PASSWORD must be at least 12 characters in production: admin account disabled.'); return; }
    const u = await store.userByName(ADMIN_USER);
    if (!u) { const a = await newUser(ADMIN_USER, pw, 'admin'); await store.addUser(a); return; }
    if (u.role !== 'admin') { console.warn(`User "${ADMIN_USER}" exists but is not an admin; not changing it.`); return; }
    if (!(await checkPassword(u, pw))) { const fresh = await newUser(ADMIN_USER, pw, 'admin'); await store.saveUser({ ...u, salt: fresh.salt, pass: fresh.pass }); }
  })().catch((e) => { adminReady = null; console.error('Admin setup failed:', e.message); }));
}

// ---------- location / flag status lookups (official-flag guard) ----------
// lookup.json is generated from public/data by scripts/build_lookup.js (`npm run build`; Vercel runs it on deploy).
let LOOKUP;
try { LOOKUP = require('./lookup.json'); } catch {
  require('./scripts/build_lookup.js'); // first local run: build it now
  LOOKUP = require('./lookup.json');
}
function lookupLocation(id) {
  if (typeof id !== 'string' || id.length > 120 || !Object.prototype.hasOwnProperty.call(LOOKUP, id)) return null;
  const [name, country, level, official, disputed] = LOOKUP[id];
  return { id, name, country, level, hasOfficial: !!official, disputed: !!disputed };
}

// ---------- app ----------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Vercel (and most hosts) sit behind one proxy: needed for the real client IP
// Same security headers as the live site (vercel.json), so problems show up locally too.
let SEC_HEADERS = [];
try { SEC_HEADERS = require('./vercel.json').headers.find((h) => h.source === '/(.*)').headers.filter((h) => h.key !== 'Strict-Transport-Security' || PROD); } catch { }
app.use((req, res, next) => {
  for (const h of SEC_HEADERS) res.setHeader(h.key, h.value);
  if (!PROD) { // local: plain http, and allow embedding in preview tools
    res.setHeader('Content-Security-Policy', String(res.getHeader('Content-Security-Policy') || '').replace('; upgrade-insecure-requests', '').replace("; frame-ancestors 'none'", ''));
    res.removeHeader('X-Frame-Options');
  }
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});
// Requests that change data must come from this site (blocks cross-site form/fetch tricks).
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || !req.path.startsWith('/api/')) return next();
  const origin = req.get('origin');
  if (origin) {
    try { if (new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Cross-site request blocked.' }); }
    catch { return res.status(403).json({ error: 'Cross-site request blocked.' }); }
  }
  const hasBody = Number(req.get('content-length') || 0) > 0 || !!req.get('transfer-encoding');
  if (hasBody && !req.is('application/json')) return res.status(415).json({ error: 'Expected JSON.' });
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', (req, res, next) => { ensureAdmin().then(() => next(), next); });

const ip = (req) => String(req.get('x-real-ip') || req.ip || 'unknown').slice(0, 64);
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
async function currentUser(req) {
  const tok = req.cookies.fa_session;
  if (typeof tok !== 'string' || !/^[a-f0-9]{48}$/.test(tok)) return null;
  const uid = await store.getSession(tok);
  return uid ? store.userById(uid) : null;
}
const pub = (u) => u && { id: u.id, username: u.username, role: u.role };
const requireUser = wrap(async (req, res, next) => { const u = await currentUser(req); if (!u) return res.status(401).json({ error: 'Please sign in first.' }); req.user = u; next(); });
const requireAdmin = wrap(async (req, res, next) => { const u = await currentUser(req); if (!u || u.role !== 'admin') return res.status(403).json({ error: 'Reviewer access required.' }); req.user = u; next(); });
async function startSession(res, u) {
  const tok = crypto.randomBytes(24).toString('hex');
  await store.setSession(tok, u.id, SESSION_DAYS * 86400);
  res.cookie('fa_session', tok, { httpOnly: true, sameSite: 'lax', secure: PROD, path: '/', maxAge: SESSION_DAYS * 86400 * 1000 });
}
const tooMany = (res) => res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });

app.get('/api/auth/me', wrap(async (req, res) => res.json({ user: pub(await currentUser(req)) })));
app.post('/api/auth/register', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!(await store.hit('reg:' + ip(req), 5, 3600))) return tooMany(res);
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) return res.status(400).json({ error: 'Username must be 3–24 letters, numbers, dots, dashes or underscores.' });
  if (/^(admin|administrator|root|moderator|reviewer|maniloveflags|manilovemaps|support)/i.test(username)) return res.status(400).json({ error: 'That username is reserved.' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) return res.status(400).json({ error: 'Password must be 8–200 characters.' });
  const u = await newUser(username, password);
  if (!(await store.addUser(u))) return res.status(409).json({ error: 'That username is taken.' });
  await startSession(res, u); res.json({ user: pub(u) });
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const name = String(username || '').toLowerCase().slice(0, 40);
  if (!(await store.hit('login-ip:' + ip(req), 20, 900)) || !(await store.hit('login-u:' + name, 10, 900))) return tooMany(res);
  if (typeof password !== 'string' || password.length > 200) return res.status(401).json({ error: 'Incorrect username or password.' });
  const u = await store.userByName(name);
  if (!(await checkPassword(u, password))) return res.status(401).json({ error: 'Incorrect username or password.' });
  await startSession(res, u); res.json({ user: pub(u) });
}));
app.post('/api/auth/logout', wrap(async (req, res) => {
  const tok = req.cookies.fa_session;
  if (typeof tok === 'string') await store.delSession(tok);
  res.clearCookie('fa_session', { path: '/' }); res.json({ ok: true });
}));

// Eligibility check: community flags only for locations without an official flag.
app.get('/api/eligibility', wrap(async (req, res) => {
  const loc = lookupLocation(req.query.location_id);
  if (!loc) return res.status(404).json({ error: 'Unknown location.' });
  const approved = (await store.allSubs()).some((s) => s.location_id === loc.id && s.status === 'approved');
  res.json({ location: loc, eligible: !loc.hasOfficial && !loc.disputed, disputed: !!loc.disputed, hasApprovedCommunity: approved });
}));

// The SVG is always re-drawn from the cleaned design, never taken from storage as-is.
const preview = (s) => FlagRender.render(s.design_data, { width: 300, height: 200 });
async function nameOf(s, names) {
  if (s.submitted_by) return s.submitted_by;
  if (!names.has(s.user_id)) names.set(s.user_id, (await store.userById(s.user_id))?.username || 'unknown');
  return names.get(s.user_id);
}
async function subView(s, withUser, names = new Map()) {
  const o = { id: s.id, location_id: s.location_id, location_name: s.location_name, country: s.country, level: s.level, preview_svg: preview(s), design_data: s.design_data, title: s.title, description: s.description, inspiration: s.inspiration, status: s.status, public_reason: s.public_reason, created_at: s.created_at, reviewed_at: s.reviewed_at, submitted_by: await nameOf(s, names) };
  if (withUser) { o.user_id = s.user_id; o.review_notes = s.review_notes; o.reviewed_by = s.reviewed_by; }
  return o;
}

app.post('/api/submissions', requireUser, wrap(async (req, res) => {
  const { location_id, design_data, title, description, inspiration } = req.body || {};
  const loc = lookupLocation(location_id);
  if (!loc) return res.status(400).json({ error: 'Unknown location.' });
  if (loc.hasOfficial) return res.status(409).json({ error: 'This location already has an official flag. Community submissions are not available for this location.' });
  if (loc.disputed) return res.status(409).json({ error: 'Community flags are not accepted for disputed territories.' });
  if (!design_data) return res.status(400).json({ error: 'Missing flag design.' });
  const clean = FlagRender.sanitize(design_data);
  if (clean.elements.filter((e) => e.type === 'image').length > 3 || JSON.stringify(clean).length > 700000) return res.status(413).json({ error: 'The design is too large. Use at most 3 small images.' });
  const desc = String(description || '').trim().slice(0, 1200);
  if (desc.length < 10) return res.status(400).json({ error: 'Please describe your design (at least 10 characters).' });
  const mine = (await store.allSubs()).filter((s) => s.user_id === req.user.id && s.status === 'pending');
  if (mine.length >= 10) return res.status(429).json({ error: 'You already have 10 designs waiting for review. Please wait until they are reviewed.' });
  if (!(await store.hit('sub:' + req.user.id, 10, 86400))) return res.status(429).json({ error: 'You can submit up to 10 designs a day.' });
  const s = {
    id: 'sub_' + crypto.randomBytes(6).toString('hex'), user_id: req.user.id, submitted_by: req.user.username, location_id: loc.id, location_name: loc.name, country: loc.country, level: loc.level,
    design_data: clean,
    title: String(title || '').trim().slice(0, 80) || `Community flag for ${loc.name}`, description: desc, inspiration: String(inspiration || '').trim().slice(0, 1200),
    status: 'pending', review_notes: '', public_reason: '', created_at: new Date().toISOString(), reviewed_at: null, reviewed_by: null,
  };
  await store.saveSub(s);
  res.json({ submission: await subView(s) });
}));
app.get('/api/submissions/mine', requireUser, wrap(async (req, res) => {
  const list = (await store.allSubs()).filter((s) => s.user_id === req.user.id).reverse();
  const names = new Map();
  res.json({ submissions: await Promise.all(list.map((s) => subView(s, false, names))) });
}));

// Public: approved community flags (optionally for one location)
app.get('/api/community', wrap(async (req, res) => {
  let list = (await store.allSubs()).filter((s) => s.status === 'approved');
  if (req.query.location_id) list = list.filter((s) => s.location_id === req.query.location_id);
  const names = new Map();
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
  res.json({ flags: await Promise.all(list.map(async (s) => ({ id: s.id, location_id: s.location_id, location_name: s.location_name, country: s.country, title: s.title, description: s.description, inspiration: s.inspiration, preview_svg: preview(s), submitted_by: await nameOf(s, names), approved_at: s.reviewed_at, public_reason: s.public_reason, type: 'community' }))) });
}));

// Admin review
app.get('/api/admin/submissions', requireAdmin, wrap(async (req, res) => {
  const st = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const all = await store.allSubs();
  const counts = { pending: 0, approved: 0, rejected: 0 };
  all.forEach((s) => counts[s.status]++);
  const names = new Map();
  res.json({ counts, submissions: await Promise.all(all.filter((s) => s.status === st).reverse().map((s) => subView(s, true, names))) });
}));
app.post('/api/admin/submissions/:id/review', requireAdmin, wrap(async (req, res) => {
  const all = await store.allSubs();
  const s = all.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Not found.' });
  const { decision, public_reason, review_notes } = req.body || {};
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Decision must be approved or rejected.' });
  if (decision === 'approved') {
    const loc = lookupLocation(s.location_id);
    if (!loc || loc.hasOfficial) return res.status(409).json({ error: 'Location now has an official flag; community flags cannot be approved for it.' });
    // Only one approved community flag per location: earlier approvals are superseded.
    for (const x of all) if (x.id !== s.id && x.location_id === s.location_id && x.status === 'approved') { x.status = 'rejected'; x.public_reason = 'Superseded by a newer approved community design.'; await store.saveSub(x); }
  }
  Object.assign(s, { status: decision, public_reason: String(public_reason || '').slice(0, 600), review_notes: String(review_notes || '').slice(0, 1200), reviewed_at: new Date().toISOString(), reviewed_by: req.user.username });
  await store.saveSub(s);
  res.json({ submission: await subView(s, true) });
}));

app.all(/^\/api\//, (req, res) => res.status(404).json({ error: 'Not found.' }));

// Static files: only used locally — on Vercel, public/ is served by the CDN (see vercel.json for headers).
app.use(express.static(PUB, {
  setHeaders: (res, p) => {
    if (/\.(html|js|css|json)$/.test(p)) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  },
}));
// The app uses #/hash routes: "/" (and /index.html) is the map; any other unknown path goes back to it.
const INDEX = path.join(PUB, 'index.html');
app.get(['/', '/index.html'], (req, res) => { res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate'); res.sendFile(INDEX); });
app.use((req, res) => res.redirect(302, '/'));

// Errors: log the details, show the visitor a plain message.
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (err.status === 503) return res.status(503).json({ error: 'Sign-in is not available yet: ' + err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Site running on http://0.0.0.0:${PORT}  (storage: ${store.kind})`));
}
module.exports = app;
