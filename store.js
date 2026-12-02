/* Storage for users, sessions, community submissions and rate limits.
 *  - On Vercel (or whenever Redis env vars are set): Upstash Redis over its REST API.
 *    Vercel → Storage → Upstash for Redis sets KV_REST_API_URL / KV_REST_API_TOKEN
 *    (or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN) automatically.
 *  - Locally: the JSON file data/db.json (same as before).
 * Every function is async, so server.js does not care which one is used. */
const fs = require('fs');
const path = require('path');

// Vercel names the variables after the prefix chosen when connecting (KV_…, STORAGE_…, etc.), so look for any of them.
function findEnv(suffixes) {
  for (const k of ['UPSTASH_REDIS', 'KV', 'STORAGE']) for (const sfx of suffixes) if (process.env[`${k}_${sfx}`]) return process.env[`${k}_${sfx}`];
  for (const sfx of suffixes) { const k = Object.keys(process.env).find((x) => x.endsWith('_' + sfx) && !x.includes('READ_ONLY')); if (k) return process.env[k]; }
  return '';
}
const URL_ = findEnv(['REST_URL', 'REST_API_URL']);
const TOKEN = findEnv(['REST_TOKEN', 'REST_API_TOKEN']);
const P = 'fa:'; // key prefix

// ------------------------------------------------------------------ Redis (Upstash REST)
function redisStore() {
  async function cmd(...args) {
    const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args.map(String)) });
    const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
    if (!r.ok || j.error) throw new Error('Database error: ' + (j.error || r.status));
    return j.result;
  }
  const getJ = async (k) => { const v = await cmd('GET', k); return v ? JSON.parse(v) : null; };
  return {
    kind: 'redis',
    async userById(id) { return getJ(P + 'user:' + id); },
    async userByName(name) { const id = await cmd('GET', P + 'uname:' + String(name).toLowerCase()); return id ? getJ(P + 'user:' + id) : null; },
    async addUser(u) {
      // NX: fails if the name was taken a moment ago by someone else
      const ok = await cmd('SET', P + 'uname:' + u.username.toLowerCase(), u.id, 'NX');
      if (ok !== 'OK') return false;
      await cmd('SET', P + 'user:' + u.id, JSON.stringify(u));
      return true;
    },
    async saveUser(u) { await cmd('SET', P + 'user:' + u.id, JSON.stringify(u)); },
    async setSession(tok, uid, ttlSec) { await cmd('SET', P + 'sess:' + tok, uid, 'EX', ttlSec); },
    async getSession(tok) { return cmd('GET', P + 'sess:' + tok); },
    async delSession(tok) { await cmd('DEL', P + 'sess:' + tok); },
    async allSubs() {
      const ids = await cmd('ZRANGE', P + 'subs', 0, -1);
      if (!ids || !ids.length) return [];
      const vals = await cmd('MGET', ...ids.map((i) => P + 'sub:' + i));
      return vals.filter(Boolean).map((v) => JSON.parse(v));
    },
    async saveSub(s) {
      await cmd('SET', P + 'sub:' + s.id, JSON.stringify(s));
      await cmd('ZADD', P + 'subs', Date.parse(s.created_at) || Date.now(), s.id);
    },
    /** true if this action is still allowed: at most `limit` hits per `windowSec` for `key` */
    async hit(key, limit, windowSec) {
      const k = P + 'rl:' + key;
      const n = await cmd('INCR', k);
      if (n === 1) await cmd('EXPIRE', k, windowSec);
      return n <= limit;
    },
  };
}

// ------------------------------------------------------------------ JSON file (local)
function fileStore() {
  const DB_PATH = path.join(__dirname, 'data', 'db.json');
  let db;
  try { db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch { db = {}; }
  db.users ||= []; db.sessions ||= {}; db.flag_submissions ||= [];
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
      fs.writeFileSync(DB_PATH + '.tmp', JSON.stringify(db, null, 1));
      fs.renameSync(DB_PATH + '.tmp', DB_PATH);
    }, 50);
  };
  const rl = new Map();
  const now = () => Date.now();
  return {
    kind: 'file',
    async userById(id) { return db.users.find((u) => u.id === id) || null; },
    async userByName(name) { const n = String(name).toLowerCase(); return db.users.find((u) => u.username.toLowerCase() === n) || null; },
    async addUser(u) { if (db.users.some((x) => x.username.toLowerCase() === u.username.toLowerCase())) return false; db.users.push(u); save(); return true; },
    async saveUser(u) { const i = db.users.findIndex((x) => x.id === u.id); if (i >= 0) db.users[i] = u; else db.users.push(u); save(); },
    async setSession(tok, uid, ttlSec) { db.sessions[tok] = { uid, exp: now() + ttlSec * 1000 }; save(); },
    async getSession(tok) {
      const s = db.sessions[tok]; if (!s) return null;
      if (typeof s === 'string') return s; // sessions from older versions
      if (s.exp < now()) { delete db.sessions[tok]; save(); return null; }
      return s.uid;
    },
    async delSession(tok) { delete db.sessions[tok]; save(); },
    async allSubs() { return db.flag_submissions.slice(); },
    async saveSub(s) { const i = db.flag_submissions.findIndex((x) => x.id === s.id); if (i >= 0) db.flag_submissions[i] = s; else db.flag_submissions.push(s); save(); },
    async hit(key, limit, windowSec) {
      const e = rl.get(key);
      if (!e || e.reset < now()) { rl.set(key, { n: 1, reset: now() + windowSec * 1000 }); return true; }
      e.n++; return e.n <= limit;
    },
  };
}

// On Vercel files cannot be saved, so without Redis the site still shows the map but sign-in is switched off.
function noStore() {
  const off = async () => { const e = new Error('The database is not connected yet (Vercel → Storage → Upstash for Redis).'); e.status = 503; throw e; };
  return { kind: 'none', userById: async () => null, userByName: async () => null, getSession: async () => null, allSubs: async () => [],
    addUser: off, saveUser: off, setSession: off, delSession: async () => {}, saveSub: off, hit: async () => true };
}
const store = URL_ && TOKEN ? redisStore() : process.env.VERCEL ? noStore() : fileStore();
if (store.kind === 'none') console.warn('No Redis environment variables: accounts and submissions are disabled.');
module.exports = store;
