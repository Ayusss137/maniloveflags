"""Builds Flag Atlas data files from raw datasets + Wikidata + curated history.
Outputs into public/data and public/geo/admin1 (per-country TopoJSON with stable `fid`)."""
import json, os, re, sys, subprocess, unicodedata
sys.path.insert(0, os.path.dirname(__file__))
from curated import CURATED, HIST_MAP, INDIA_NOTE, INDIA_SOURCE, JK

ROOT = '/home/user/flag-atlas'
os.chdir(ROOT)
OUT = 'public/data'
os.makedirs(f'{OUT}/a1', exist_ok=True); os.makedirs(f'{OUT}/a2', exist_ok=True)
J = lambda p: json.load(open(p))
caps = J('raw/wd_capitals.json') if os.path.exists('raw/wd_capitals.json') else {}
wd0 = J('raw/wd_admin0.json'); wd1 = J('raw/wd_admin1.json')
ne0 = J('raw/ne_admin0_50m.geojson'); mled = J('raw/mledoze.json')
local_flags = {f[:-4] for f in os.listdir('public/flags/country')}
WDURL = lambda q: {"label": f"Wikidata — {q}", "url": f"https://www.wikidata.org/wiki/{q}"}

def year(d):
    if d is None: return None
    return int(str(d)[:4])

FLAGITEM = J('raw/wd_flagitems.json') if os.path.exists('raw/wd_flagitems.json') else {}
def wd_records(entry, local=None):
    """Turn Wikidata P41 statements into flag records. Statements with a 'nature of statement'
    qualifier (e.g. unofficial / proposed) are skipped."""
    recs = []
    if not entry: return recs
    q = entry['id']
    flags = [f for f in entry.get('flags', []) if not f.get('nature')]
    current = [f for f in flags if not f.get('end')]
    pref = [f for f in current if f['rank'] == 'preferred'] or current
    for f in flags:
        if f.get('end') and f.get('start'):
            recs.append({"from": f['start'][0], "to": f['end'][0], "file": f['file'], "title": f['file'][:-4].replace('_', ' '),
                         "note": "Historical flag recorded in Wikidata.", "source": WDURL(q), "origin": "wikidata"})
    if pref:
        f = pref[0]
        start = f['start'][0] if f.get('start') else None
        src = WDURL(q); note = "Current flag recorded in Wikidata."
        if not start:
            for fi in entry.get('flagItems', []):
                if FLAGITEM.get(fi):
                    start = FLAGITEM[fi]; src = WDURL(fi); note = "Current flag; adoption date taken from the Wikidata item for this flag (inception)."; break
        if not start: note += " Adoption date not recorded."
        r = {"from": start, "to": None, "title": "Current flag", "note": note, "source": src, "origin": "wikidata"}
        if local: r['local'] = local
        else: r['file'] = f['file']
        recs.append(r)
    recs.sort(key=lambda r: (r['from'] or '0000'))
    return recs

AFG_CURRENT = {"from": "2021-08-15", "to": None, "local": "af-ie", "title": "Flag of the Islamic Emirate of Afghanistan", "note": "White flag with the Shahada in black. It has flown over Afghanistan since the Taliban took Kabul on 15 August 2021, and is the flag of the de facto government (the Islamic Emirate). Most countries do not formally recognise that government, and Afghanistan's UN seat is still held by representatives of the former Islamic Republic, whose black-red-green tricolour is still flown at the UN and at some embassies.", "source": {"label": "Wikipedia — Flag of Afghanistan", "url": "https://en.wikipedia.org/wiki/Flag_of_Afghanistan"}}
AFG_OLD_NOTE = "Flag of the Islamic Republic of Afghanistan, used until the Taliban took Kabul on 15 August 2021. It is still flown at the UN and at some Afghan embassies."

def finalize(recs):
    for r in recs:
        r['fromYear'] = year(r['from']); r['toYear'] = year(r['to'])
        r['status'] = 'none' if r.get('none') else ('official' if r['to'] is None else 'historical')
    return recs

# ---------------- countries ----------------
mled_n3 = {m['ccn3']: m for m in mled if m.get('ccn3')}
mled_a3 = {m['cca3']: m for m in mled}
countries = {}; entities = {}
ne_by_a3 = {}
for f in ne0['features']:
    p = f['properties']
    a3 = p['ISO_A3'] if p['ISO_A3'] != '-99' else p['ADM0_A3']
    ne_by_a3[a3] = p
world = J('public/geo/world-50m.json')
n3_to_iso = {}
for g in world['objects']['countries']['geometries']:
    n3 = g.get('id'); name = g['properties']['name']
    m = mled_n3.get(n3) if n3 else None
    if not m:
        m = next((x for x in mled if x['name']['common'] == name), None)
    if not m: continue
    a3 = m['cca3']
    if n3: n3_to_iso[n3] = a3
    ne = ne_by_a3.get(a3) or {}
    q = ne.get('WIKIDATAID'); w = wd0.get(q) if q else None
    cca2 = m['cca2'].lower()
    cap_q = (w or {}).get('capitals', [None])[:1]
    countries[a3] = {
        "id": f"c:{a3}", "iso3": a3, "iso2": cca2, "n3": n3, "name": m['name']['common'], "official": m['name']['official'],
        "capital": ", ".join(m.get('capital') or []) or None, "area": m.get('area'),
        "population": (w or {}).get('population') or ne.get('POP_EST'),
        "popYear": ((w or {}).get('population_date') or '')[:4] or ne.get('POP_YEAR'),
        "popSource": WDURL(q) if (w and w.get('population')) else {"label": "Natural Earth", "url": "https://www.naturalearthdata.com/"},
        "region": m.get('subregion') or m.get('region'), "wikidata": q, "enwiki": (w or {}).get('enwiki'),
        "flagLocal": cca2 if cca2 in local_flags else None,
    }
    if a3 in CURATED or f"c:{a3}" in CURATED:
        cur = CURATED[f"c:{a3}"]
        recs = [dict(r) for r in cur['records']]
        ent = {"records": recs, "symbolism": cur.get('symbolism', []), "related": cur.get('related', []), "curated": True}
    else:
        recs = wd_records(w, countries[a3]['flagLocal'])
        if not recs and countries[a3]['flagLocal']:
            recs = [{"from": None, "to": None, "local": cca2, "title": "Current flag", "note": "Flag image from the flag-icons collection. Adoption date not yet recorded in Flag Atlas.", "source": {"label": "flag-icons (ISO 3166-1)", "url": "https://github.com/lipis/flag-icons"}}]
        ent = {"records": recs, "symbolism": [], "related": [], "curated": False}
    ent.update({"name": countries[a3]['name'], "official": countries[a3]['official'], "level": "Country", "country": a3})
    entities[f"c:{a3}"] = ent
    if a3 == 'AFG' and ent['records'] and ent['records'][-1].get('local') == 'af':
        # flag-icons still ships the pre-2021 tricolour as "af"; Wikidata's current flag is the Islamic Emirate flag.
        ent['records'][-1] = AFG_CURRENT; ent['official'] = countries[a3]['official'] = 'Islamic Emirate of Afghanistan (de facto)'
        countries[a3]['flagLocal'] = 'af-ie'
        if len(ent['records']) > 1: ent['records'][-2]['note'] = AFG_OLD_NOTE
    for r in ent['records']:
        if r.get('local') and r['local'] not in local_flags: r.pop('local'); r['none'] = True
    finalize(ent['records'])

# historical (non-modern) entities
for k, v in CURATED.items():
    if not k.startswith('h:'): continue
    if v.get('alias'):
        base = entities.get(v['alias'], {})
        entities[k] = {"name": v['name'], "official": v['official'], "level": v['level'], "alias": v['alias'],
                       "records": base.get('records', []), "symbolism": base.get('symbolism', []), "related": [v['alias']], "curated": True}
    else:
        entities[k] = {"name": v['name'], "official": v['official'], "level": v['level'], "records": finalize([dict(r) for r in v.get('records', [])]),
                       "symbolism": v.get('symbolism', []), "related": v.get('related', []), "curated": True}

# hist name map
hist_map = dict(HIST_MAP)
name_idx = {}
for a3, c in countries.items():
    name_idx[c['name']] = a3; name_idx[c['official']] = a3
    ne = ne_by_a3.get(a3)
    if ne: name_idx[ne['NAME']] = a3; name_idx[ne['NAME_LONG']] = a3
names = set()
for y in [1880, 1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010]:
    for f in J(f'raw/hist_{y}.geojson')['features']:
        n = f['properties'].get('NAME')
        if n: names.add(n)
for n in names:
    if n not in hist_map and n in name_idx: hist_map[n] = f"c:{name_idx[n]}"
json.dump(hist_map, open(f'{OUT}/hist_map.json', 'w'), ensure_ascii=False)

# ---------------- admin1 ----------------
a1 = J('raw/admin1_s.json')
by = {}
for f in a1['features']: by.setdefault(f['properties']['adm0_a3'], []).append(f)
search = []
for a3, c in countries.items():
    cur = next((r for r in entities[c['id']]['records'] if r['to'] is None), None)
    ok = cur and cur['status'] == 'official'
    ref = ('l:' + cur['local']) if ok and cur.get('local') else ('w:' + cur['file']) if ok and cur.get('file') else ''
    search.append([c['id'], c['name'], c['official'] if c['official'] != c['name'] else '', 'Country', ref, 'official' if ok else 'none', ''])
for k, e in entities.items():
    if k.startswith('h:') and not e.get('alias') or k == 'h:british-raj':
        yrs = [r['fromYear'] for r in e['records'] if r['fromYear']] or [None]
        rec = next((r for r in e['records'] if r.get('file')), None)
        search.append([k, e['name'], e['official'], e['level'], ('w:' + rec['file']) if rec else '', 'historical', str(min(yrs) if yrs[0] else '')])

wd_fix_types = {"IN-HP": "State", "IN-GJ": "State", "IN-JK": "Union Territory"}
os.makedirs('raw/a1fid', exist_ok=True)
for a3, fs in by.items():
    seen = {}
    data = {}
    for f in fs:
        p = f['properties']
        iso = p.get('iso_3166_2') or ''
        fid = iso if iso and '-99' not in iso and not iso.endswith('~') else p['adm1_code']
        if fid in seen: fid = p['adm1_code']
        seen[fid] = 1
        p['fid'] = fid
        w = wd1.get(p.get('wikidataid') or '')
        typ = wd_fix_types.get(iso) or p.get('type_en') or 'Region'
        cap = caps.get(((w or {}).get('capitals') or [''])[0])
        rec = {"name": p['name'], "type": typ, "wd": p.get('wikidataid'), "enwiki": (w or {}).get('enwiki'), "capital": cap, "population": (w or {}).get('population'), "popYear": ((w or {}).get('population_date') or '')[:4]}
        if a3 == 'IND':
            recs = [dict(JK)] if iso == 'IN-JK' else []
            recs.append({"from": None, "to": None, "none": True, "title": "No official flag", "note": INDIA_NOTE, "source": INDIA_SOURCE})
            rec['noteOverride'] = INDIA_NOTE
        else:
            recs = wd_records(w)
        rec['records'] = finalize(recs)
        cur = next((r for r in recs if r['to'] is None and r['status'] == 'official'), None)
        rec['status'] = 'official' if cur else 'none'
        data[fid] = rec
        search.append([f"a1:{a3}:{fid}", p['name'], countries.get(a3, {}).get('name', a3), typ, ('w:' + cur['file']) if cur else '', rec['status'], f"c:{a3}"])
    json.dump(data, open(f'{OUT}/a1/{a3}.json', 'w'), ensure_ascii=False)
    json.dump({'type': 'FeatureCollection', 'features': fs}, open(f'raw/a1fid/{a3}.json', 'w'))
    subprocess.run(['node_modules/.bin/mapshaper', f'raw/a1fid/{a3}.json', '-filter-fields', 'fid,name', '-o', f'public/geo/admin1/{a3}.json', 'format=topojson', 'quantization=1e5'], capture_output=True)

SOI_SOURCE = {"label": "Survey of India — Political map of India (2019, J&K and Ladakh UTs)", "url": "https://surveyofindia.gov.in/"}
POV_AREAS = {
    "IN-LA-gilgit-baltistan": {"type": "Area (Pakistan-administered)", "note": "Shown by the Government of India as part of the Union Territory of Ladakh (Gilgit, Gilgit Wazarat, Chilhas and Tribal Territory districts). The area is administered by Pakistan as Gilgit-Baltistan; the Shaksgam valley in the north-east has been administered by China since 1963. Flag Atlas follows India's official map here, and no official flag is recorded."},
}

# ---------------- admin2: USA counties ----------------
us_state_fips = {}
for f in by.get('USA', []):
    p = f['properties']
    if p.get('fips'): us_state_fips[p['fips'][2:]] = p['fid']
wdc = J('raw/wd_us_counties.json')
cty = {}
for x in wdc:
    fips = x['fips']['value']
    e = cty.setdefault(fips, {"wd": x['item']['value'].rsplit('/', 1)[1], "label": x.get('itemLabel', {}).get('value')})
    if 'flag' in x and 'file' not in e:
        e['file'] = urllib_unquote = re.sub(r'^.*/Special:FilePath/', '', x['flag']['value'])
import urllib.parse
usa2 = {}
uscounties = J('raw/us_counties.json')
for f in uscounties['features']:
    fid = str(f.get('id')); name = f['properties'].get('name')
    e = cty.get(fid, {})
    file = urllib.parse.unquote(e['file']) if e.get('file') else None
    st = us_state_fips.get(fid[:2])
    recs = []
    if file:
        recs.append({"from": None, "to": None, "file": file, "title": "County flag", "note": "Current flag recorded in Wikidata. Adoption date not recorded.", "source": WDURL(e['wd'])})
    else:
        recs.append({"from": None, "to": None, "none": True, "title": "No known official flag", "note": "No flag is recorded for this county in Wikidata or the Flag Atlas dataset.", "source": WDURL(e['wd']) if e.get('wd') else None})
    finalize(recs)
    usa2[fid] = {"name": name, "type": "County", "wd": e.get('wd'), "parent": f"a1:USA:{st}" if st else None, "records": recs, "status": 'official' if file else 'none'}
    search.append([f"a2:USA:{fid}", name, "United States", "County", ('w:' + file) if file else '', 'official' if file else 'none', f"a1:USA:{st}" if st else ''])
json.dump(usa2, open(f'{OUT}/a2/USA.json', 'w'), ensure_ascii=False)
json.dump({k: v[2:] for k, v in {s: f for s, f in us_state_fips.items()}.items()}, open(f'{OUT}/a2/USA_states.json', 'w'))
json.dump({fid: fips for fips, fid in us_state_fips.items()}, open(f'{OUT}/a2/USA_index.json', 'w'))

# ---------------- admin2: India districts ----------------
ind2 = {}
for fn in os.listdir('raw/ind_split'):
    st = fn[:-5]
    for f in J(f'raw/ind_split/{fn}')['features']:
        p = f['properties']
        if p['id'] in POV_AREAS:
            a = POV_AREAS[p['id']]
            recs = finalize([{"from": None, "to": None, "none": True, "title": "No official flag (Government of India)", "note": a['note'], "source": SOI_SOURCE}])
            ind2[p['id']] = {"name": p['name'], "type": a['type'], "parent": f"a1:IND:{st}", "records": recs, "status": "none", "disputed": True, "noteOverride": a['note']}
            search.append([f"a2:IND:{p['id']}", p['name'], "India", a['type'], '', 'none', f"a1:IND:{st}"])
            continue
        recs = finalize([{"from": None, "to": None, "none": True, "title": "No known official flag", "note": "No official flag is documented for this district. Districts in India do not normally adopt flags.", "source": INDIA_SOURCE}])
        ind2[p['id']] = {"name": p['name'], "type": "District", "parent": f"a1:IND:{st}", "records": recs, "status": "none"}
        search.append([f"a2:IND:{p['id']}", p['name'], "India", "District", '', 'none', f"a1:IND:{st}"])
json.dump(ind2, open(f'{OUT}/a2/IND.json', 'w'), ensure_ascii=False)
json.dump({"USA": sorted(set(us_state_fips.values())), "IND": sorted(fn[:-5] for fn in os.listdir('raw/ind_split'))}, open(f'{OUT}/a2/index.json', 'w'))

json.dump(countries, open(f'{OUT}/countries.json', 'w'), ensure_ascii=False)
json.dump(entities, open(f'{OUT}/entities.json', 'w'), ensure_ascii=False)
json.dump(search, open(f'{OUT}/search.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(n3_to_iso, open(f'{OUT}/n3.json', 'w'))
print('countries', len(countries), 'entities', len(entities), 'search', len(search))
print('admin1 official', sum(1 for l in search if l[0].startswith('a1:') and l[5] == 'official'), 'US county flags', sum(1 for v in usa2.values() if v['status'] == 'official'))
