/* Builds lookup.json: for every location id, the facts the server needs to accept or refuse a community flag
 * (name, country, level, has an official flag?, disputed?). Generated from public/data, run automatically by
 * `npm run build` (Vercel runs it on every deploy). */
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'public', 'data');
const rd = (p) => JSON.parse(fs.readFileSync(path.join(D, p), 'utf8'));
const countries = rd('countries.json');
const entities = rd('entities.json');
const out = {};
for (const [id, ent] of Object.entries(entities)) {
  if (!id.startsWith('c:')) continue;
  const c = countries[id.slice(2)]; if (!c) continue;
  out[id] = [c.name, c.name, 'Country', ent.records.some((r) => r.toYear == null && r.status === 'official') ? 1 : 0, 0];
}
for (const kind of ['a1', 'a2']) {
  const dir = path.join(D, kind); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    const a3 = f.replace('.json', ''); if (!/^[A-Z]{3}$/.test(a3) || !countries[a3]) continue;
    for (const [fid, r] of Object.entries(rd(`${kind}/${f}`))) out[`${kind}:${a3}:${fid}`] = [r.name, countries[a3].name, r.type, r.status === 'official' ? 1 : 0, r.disputed ? 1 : 0];
  }
}
for (const [key, r] of Object.entries(rd('local.json').items)) {
  out[`lc:IND:${key}`] = [r.name + (r.city && !r.name.includes(r.city) ? `, ${r.city}` : ''), countries.IND.name, r.type, r.status === 'official' ? 1 : 0, 0];
}
fs.writeFileSync(path.join(__dirname, '..', 'lookup.json'), JSON.stringify(out));
console.log(Object.keys(out).length, 'locations →', 'lookup.json', Math.round(fs.statSync(path.join(__dirname, '..', 'lookup.json')).size / 1024), 'KB');
