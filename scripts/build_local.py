#!/usr/bin/env python3
"""Build the local (below-district) layer for Mumbai, Navi Mumbai and Panvel.

Inputs (raw/local, see README "Local divisions"):
  bmc_wards.geojson     24 BMC administrative wards      datameet/Municipal_Spatial_Data (CC BY-SA 2.5 IN)
  ew.geojson            227 BMC electoral wards, 2017     datameet/Municipal_Spatial_Data (CC BY-SA 2.5 IN)
  nmmc_wards.geojson    111 NMMC electoral wards, 2015    datameet/Municipal_Spatial_Data (CC BY-SA 2.5 IN)
  osm_cities.json       OSM relations 13180880 (Navi Mumbai) + 13182526 (Panvel)   © OpenStreetMap (ODbL)
  osm_stations.json     railway / metro / monorail stations                         © OpenStreetMap (ODbL)
  osm_places.json       suburb / neighbourhood names (used only to *describe* wards) © OpenStreetMap (ODbL)

Outputs:
  public/data/local.json          {items:{key:rec}, children:{parentId:[ids]}, geo:{parentId:file}}
  public/geo/local/<file>.json    TopoJSON with the children of one parent (properties id, name, label)
  public/geo/local/stations.json  GeoJSON points (name, kind, lines)

No boundary is drawn by hand: every polygon comes from the files above. Station and area names are
attached to the ward they fall in; they never change a boundary. No ward has an official flag.
"""
import json, os, re, subprocess, tempfile
from shapely.geometry import shape, mapping, Point, LineString
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw', 'local')
OUT_D = os.path.join(ROOT, 'public', 'data')
OUT_G = os.path.join(ROOT, 'public', 'geo', 'local')
MAPSHAPER = os.path.join(ROOT, 'node_modules', '.bin', 'mapshaper')
os.makedirs(OUT_G, exist_ok=True)

def load(name): return json.load(open(os.path.join(RAW, name)))

SRC = {
    'bmc': {'label': 'datameet — Municipal Spatial Data: BMC wards', 'url': 'https://github.com/datameet/Municipal_Spatial_Data/tree/master/Mumbai'},
    'nmmc': {'label': 'datameet — Municipal Spatial Data: NMMC electoral wards (from nmmconline.com ward map)', 'url': 'https://github.com/datameet/Municipal_Spatial_Data/tree/master/NMMC'},
    'osm_nm': {'label': 'OpenStreetMap — Navi Mumbai (relation 13180880)', 'url': 'https://www.openstreetmap.org/relation/13180880'},
    'osm_pv': {'label': 'OpenStreetMap — Panvel (relation 13182526)', 'url': 'https://www.openstreetmap.org/relation/13182526'},
}

def none_rec(note, src):
    return [{'from': None, 'to': None, 'none': True, 'title': 'No known official flag', 'note': note,
             'source': src, 'fromYear': None, 'toYear': None, 'status': 'none'}]

# ------------------------------------------------------------------ districts (to attach parents)
def districts():
    tmp = tempfile.mktemp(suffix='.json')
    subprocess.run([MAPSHAPER, os.path.join(ROOT, 'public/geo/admin2/IND/IN-MH.json'), '-o', 'format=geojson', tmp], check=True, capture_output=True)
    g = json.load(open(tmp)); os.remove(tmp)
    return {f['properties']['id']: shape(f['geometry']).buffer(0) for f in g['features']
            if f['properties']['id'] in ('IN-MH-mumbai', 'IN-MH-mumbai-suburban', 'IN-MH-thane', 'IN-MH-raigarh')}

def best_parent(geom, cands):
    best, ba = None, 0
    for k, g in cands.items():
        a = geom.intersection(g).area
        if a > ba: best, ba = k, a
    return best

# ------------------------------------------------------------------ names: stations + places
def en(tags):
    n = tags.get('name:en') or tags.get('name') or ''
    return n if re.search('[A-Za-z]', n) else ''

def clean_station(n):
    n = re.sub(r'\s*(Railway Station|railway station|Station|Metro Station|Monorail Station)$', '', n).strip()
    n = re.sub(r'\s*\((Western|Central|Harbour|Trans-Harbour|Main) Line\)$', '', n)
    n = re.sub(r'\s*\(Suburban\)$', '', n)
    return n.strip()

RAIL_FIX = {'Mansarovar'}  # suburban (Harbour line) stations that OSM tags as metro
stations = []
for e in load('osm_stations.json')['elements']:
    t = e['tags']; n = en(t)
    if not n: continue
    lon, lat = (e['lon'], e['lat']) if 'lon' in e else (e['center']['lon'], e['center']['lat'])
    net = (t.get('network') or '') + ' ' + (t.get('name') or '')
    kind = ('monorail' if t.get('monorail') == 'yes' or t.get('station') == 'monorail' or 'Monorail' in net
            else 'metro' if t.get('station') in ('subway', 'light_rail') or t.get('subway') == 'yes' or t.get('light_rail') == 'yes' or 'Metro' in net
            else 'rail')
    if clean_station(n) in RAIL_FIX: kind = 'rail'
    stations.append({'name': clean_station(n), 'kind': kind, 'pt': Point(lon, lat), 'line': t.get('line') or t.get('operator') or ''})
# de-duplicate: same kind and same name within ~600 m, or two rail stations within ~300 m (platform nodes vs station areas)
stations.sort(key=lambda s: len(s['name']))
ded = []
for s in stations:
    if any(d['kind'] == s['kind'] and ((d['name'] == s['name'] and d['pt'].distance(s['pt']) < 0.006) or (s['kind'] == 'rail' and d['pt'].distance(s['pt']) < 0.003)) for d in ded): continue
    ded.append(s)
stations = ded
KIND_RANK = {'rail': 0, 'metro': 1, 'monorail': 2}

places = []
for e in load('osm_places.json')['elements']:
    t = e['tags']; n = en(t)
    if not n or re.search(r'\b(Building|Tower|Complex|CHS|Society)\b', n): continue
    places.append({'name': n, 'rank': {'city': 0, 'town': 1, 'suburb': 2, 'quarter': 3, 'village': 4, 'neighbourhood': 5}[t['place']], 'pt': Point(e['lon'], e['lat'])})

BUF = 0.0012  # ~130 m: stations sit on the tracks, which often *are* the ward boundary
def stations_in(geom, limit=6):
    c = geom.representative_point()
    hits = [s for s in stations if geom.buffer(BUF).contains(s['pt'])]
    hits.sort(key=lambda s: (KIND_RANK[s['kind']], s['pt'].distance(c)))
    out, seen = [], set()
    for s in hits:
        if s['name'] in seen: continue
        seen.add(s['name']); out.append({'name': s['name'], 'kind': s['kind']})
    return out[:limit]

def areas_in(geom, limit=5, max_rank=5):
    c = geom.representative_point()
    hits = [p for p in places if p['rank'] <= max_rank and geom.contains(p['pt'])]
    hits.sort(key=lambda p: (p['rank'], p['pt'].distance(c)))
    out = []
    for p in hits:
        if p['name'] not in out: out.append(p['name'])
    if not out and max_rank >= 5:
        near = min((p for p in places if p['rank'] <= 5), key=lambda p: p['pt'].distance(c), default=None)
        if near and near['pt'].distance(c) < 0.012: out = [near['name']]
    return out[:limit]

def nearest_station(geom):
    c = geom.representative_point()
    rail = [s for s in stations if s['kind'] == 'rail'] or stations
    s = min(rail, key=lambda s: s['pt'].distance(c))
    km = s['pt'].distance(c) * 106
    return {'name': s['name'], 'kind': s['kind'], 'km': round(km, 1)}

# ------------------------------------------------------------------ build
items, children, feats_by_parent = {}, {}, {}
def add(key, rec, geom, parent, label):
    lid = f'lc:IND:{key}'
    rec['parent'] = parent
    items[key] = rec
    children.setdefault(parent, []).append(lid)
    feats_by_parent.setdefault(parent, []).append({'type': 'Feature', 'properties': {'id': key, 'name': rec['name'], 'label': label}, 'geometry': mapping(geom)})
    return lid

D = districts()
SIDE = {'E': 'East', 'W': 'West', 'N': 'North', 'S': 'South', 'C': 'Central'}

# Mumbai localities (Andheri, Vile Parle, Bandra …): each of BMC's 227 electoral wards (2017) goes to the nearest
# suburban railway station (East and West sides together) or to a well-known area without a station (Colaba, Worli, Juhu …).
# The wards of one place are merged into one chunk. These are approximate localities, not official boundaries.
MUM_RENAME = {'Mahim Junction': 'Mahim', 'Santa Cruz': 'Santacruz', 'Khar Road': 'Khar', 'Vadala Road': 'Wadala', 'Guru Tegh Bahadur Nagar': 'GTB Nagar',
              'Matunga Road': 'Matunga', 'Bandra Terminus': 'Bandra', 'Lokmanya Tilak Terminus': 'Kurla', 'Mumbai CSMT': 'CSMT (Fort)', 'Chuna Bhatti': 'Chunabhatti',
              'Kanjur Marg': 'Kanjurmarg'}
MUM_SKIP = {'Thane', 'New Thane', 'Nhava Sheva', 'Mumbai BKC'}
MUM_EXTRA = [('Colaba', 18.9151, 72.8260), ('Malabar Hill', 18.9582, 72.8034), ('Worli', 19.0117, 72.8179), ('Juhu', 19.1070, 72.8275),
             ('Powai', 19.1187, 72.9073), ('Gorai', 19.2410, 72.7822)]
ew = [(int(f['properties']['PRABHAG_NO']), shape(f['geometry']).buffer(0), f['properties'].get('POPULATION') or 0) for f in load('ew.geojson')['features']]
ew_union = unary_union([g for _, g, _ in ew])
ebox = ew_union.bounds
seeds = []
for st in stations:
    if st['kind'] != 'rail' or st['name'] in MUM_SKIP: continue
    if not (ebox[0] - 0.01 < st['pt'].x < ebox[2] + 0.01 and ebox[1] - 0.01 < st['pt'].y < ebox[3] + 0.01): continue
    if ew_union.distance(st['pt']) > 0.01: continue
    seeds.append((MUM_RENAME.get(st['name'], st['name']), st['pt'], 'station'))
for n, la, lo in MUM_EXTRA: seeds.append((n, Point(lo, la), 'area'))
KX = 0.946  # cos(19°): distances in roughly equal units east-west and north-south
def nearest_seed(pt): return min(seeds, key=lambda sd: ((sd[1].x - pt.x) * KX) ** 2 + (sd[1].y - pt.y) ** 2)
groups = {}
for no, g, pop in ew:
    sd = nearest_seed(g.representative_point())
    groups.setdefault(sd[0], {'kind': sd[2], 'wards': [], 'geoms': [], 'pop': 0})
    groups[sd[0]]['wards'].append(no); groups[sd[0]]['geoms'].append(g); groups[sd[0]]['pop'] += pop
# make every area one connected piece: stray wards join the neighbouring area they share the longest border with
seed_pt = {}
for n, pt, _ in seeds: seed_pt.setdefault(n, pt)
ew_g = {no: g for no, g, _ in ew}; ew_pop = {no: pop for no, _, pop in ew}
owner = {no: n for n, gr in groups.items() for no in gr['wards']}
for _ in range(6):
    moved = 0
    for n in list(groups):
        wards = [w for w, o in owner.items() if o == n]
        if not wards: continue
        u = unary_union([ew_g[w].buffer(0.00005) for w in wards])
        parts = list(getattr(u, 'geoms', [u]))
        if len(parts) < 2: continue
        keep = min(parts, key=lambda q: q.distance(seed_pt[n])) if any(q.distance(seed_pt[n]) == 0 for q in parts) else max(parts, key=lambda q: q.area)
        for w in wards:
            if keep.intersects(ew_g[w].representative_point()): continue
            best, bl = None, 0
            for w2, o2 in owner.items():
                if o2 == n or w2 == w: continue
                l = ew_g[w].buffer(0.00005).intersection(ew_g[w2].buffer(0.00005)).area
                if l > bl: best, bl = o2, l
            if best: owner[w] = best; moved += 1
    if not moved: break
groups = {}
for no, n in owner.items():
    gr = groups.setdefault(n, {'wards': [], 'geoms': [], 'pop': 0})
    gr['wards'].append(no); gr['geoms'].append(ew_g[no]); gr['pop'] += ew_pop[no]
seed_kind = {}
for n, _, k in seeds: seed_kind[n] = 'station' if k == 'station' or seed_kind.get(n) == 'station' else 'area'
for name in sorted(groups, key=lambda n: -unary_union(groups[n]['geoms']).centroid.y):
    gr = groups[name]
    g = unary_union(gr['geoms']).buffer(0.00002).buffer(-0.00002)
    par = best_parent(g, {k: v for k, v in D.items() if 'mumbai' in k})
    st = stations_in(g, 6); ar = [a for a in areas_in(g, 6, 3) if a != name]
    ws = sorted(gr['wards'])
    is_st = seed_kind[name] == 'station'
    add('mum-' + re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-'), {
        'name': name, 'type': 'Area of Mumbai', 'level': 'local1', 'status': 'none',
        'city': 'Mumbai', 'body': 'Brihanmumbai Municipal Corporation (BMC)', 'stations': st, 'areas': ar,
        'population': gr['pop'] or None, 'popYear': '2011 census (sum of 2017 electoral wards)' if gr['pop'] else None,
        'area_km2': round(g.area * 111.32 * 105.2, 1), 'boundary': SRC['bmc'],
        'note': (f'Approximate area made of {len(ws)} BMC electoral ward{"s" if len(ws) > 1 else ""} (2017) that are closest to '
                 + (f'{name} railway station, on both its East and West sides.' if is_st else f'{name}.') + ' Not an official boundary.'),
        'records': none_rec('No official flag is documented for this area.', SRC['bmc']),
    }, g, f'a2:IND:{par}', name)
print(len(groups), 'Mumbai areas:', ', '.join(f"{n}({len(groups[n]['wards'])})" for n in groups))

INCLUDE_ELECTORAL_WARDS = False  # the map stops at areas/nodes (user preference)
# Navi Mumbai + Panvel city outlines from OSM
def osm_poly(rel):
    lines = [LineString([(q['lon'], q['lat']) for q in m['geometry']]) for m in rel['members'] if m['type'] == 'way' and m.get('role') in ('outer', '') and m.get('geometry')]
    u = unary_union(lines)
    return unary_union(list(polygonize(linemerge(u) if u.geom_type == 'MultiLineString' else u))).buffer(0)
rels = {r['id']: r for r in load('osm_cities.json')['elements']}
nm_g, pv_g = osm_poly(rels[13180880]), osm_poly(rels[13182526])
nmmc_w = [(f['properties']['Name'], shape(f['geometry']).buffer(0)) for f in load('nmmc_wards.geojson')['features']]
nm_union = unary_union([g for _, g in nmmc_w])

nm_par = best_parent(nm_union, D)
add('navi-mumbai', {
    'name': 'Navi Mumbai', 'type': 'City (municipal corporation)', 'level': 'local1', 'status': 'none', 'wd': 'Q61445',
    'city': 'Navi Mumbai', 'body': 'Navi Mumbai Municipal Corporation (NMMC)', 'stations': stations_in(nm_union, 12), 'areas': areas_in(nm_union, 10, 2),
    'area_km2': round(nm_union.area * 111.32 * 105.2, 1), 'boundary': SRC['nmmc'],
    'records': none_rec('No official flag is documented for Navi Mumbai. NMMC uses an emblem, not a flag.', SRC['osm_nm']),
}, nm_union, f'a2:IND:{nm_par}', 'Navi Mumbai')
# Navi Mumbai nodes: the 111 electoral wards grouped by the node named in their official 2015 ward names
# (e.g. "Vashi Node-3", "Nerul Gaon-1", "Belapur Shahabaj"; list in raw/local/nmmc_2015_ward_names.json).
NM_NAMES = {int(k): v for k, v in load('nmmc_2015_ward_names.json').items()}
NM_NODES = [  # key, display name, ward numbers
    ('digha', 'Digha', range(1, 10)),
    ('airoli', 'Airoli', range(10, 24)),
    ('ghansoli', 'Ghansoli', range(24, 37)),
    ('koparkhairane', 'Koparkhairane', range(37, 53)),
    ('vashi', 'Vashi', range(53, 66)),
    ('turbhe', 'Turbhe', range(66, 74)),
    ('sanpada', 'Sanpada & Juinagar', range(74, 84)),
    ('nerul', 'Nerul', list(range(84, 101)) + list(range(108, 112))),
    ('belapur', 'CBD Belapur', range(101, 108)),
]
NM_SRC = {'label': 'Navi Mumbai Lifestyles — NMMC 2015 wards information (official ward names), archived', 'url': 'https://web.archive.org/web/20201205025843/http://navimumbailifestyles.com/nmmc-2015-wards-information/'}
nm_ward_node = {}
wg = {int(n): g for n, g in nmmc_w}
for key, disp, nos in NM_NODES:
    nos = list(nos)
    for n in nos: nm_ward_node[n] = key
    g = unary_union([wg[n] for n in nos]).buffer(0.00002).buffer(-0.00002)
    st = stations_in(g, 6); ar = [a for a in areas_in(g, 6, 3) if a != disp]
    add(f'nm-{key}', {
        'name': disp, 'type': 'Node (area of Navi Mumbai)', 'level': 'local1', 'status': 'none',
        'city': 'Navi Mumbai', 'body': 'Navi Mumbai Municipal Corporation (NMMC)', 'stations': st, 'areas': ar,
        'area_km2': round(g.area * 111.32 * 105.2, 1), 'boundary': SRC['nmmc'], 'wards_from': NM_SRC,
        'note': f'Made of NMMC electoral wards {nos[0]}–{nos[-1]}' + (' and 108–111' if key == 'nerul' else '') + ' (2015), grouped by the node named in each ward\'s official name.' if key != 'nerul' else 'Made of NMMC electoral wards 84–100 and 108–111 (2015), grouped by the node named in each ward\'s official name.',
        'records': none_rec('No official flag is documented for this node.', SRC['nmmc']),
    }, g, 'lc:IND:navi-mumbai', disp)
assert len(nm_ward_node) == 111

for name, g in (sorted(nmmc_w, key=lambda x: int(x[0])) if INCLUDE_ELECTORAL_WARDS else []):
    no = int(name)
    st = stations_in(g, 3); ar = areas_in(g, 4); ns = nearest_station(g)
    label = f"{no} · {NM_NAMES.get(no) or (st[0]['name'] if st else ar[0] if ar else ns['name'])}"
    add(f'nmmc-{no:03d}', {
        'name': f'NMMC Ward {no}' + (f' — {NM_NAMES[no]}' if no in NM_NAMES else ''), 'type': 'Electoral ward', 'level': 'local2', 'status': 'none',
        'city': 'Navi Mumbai', 'body': 'Navi Mumbai Municipal Corporation (NMMC)', 'number': no,
        'stations': st, 'areas': ar, 'nearest_station': ns, 'delimitation': '2015',
        'area_km2': round(g.area * 111.32 * 105.2, 2), 'boundary': SRC['nmmc'],
        'records': none_rec('No official flag is documented for this electoral ward.', SRC['nmmc']),
    }, g, f'lc:IND:nm-{nm_ward_node[no]}', label)

# ------------------------------------------------------------------ helpers for big, clean chunks
KM2 = 111.32 * 105.2
def parts_of(g): return [q for q in getattr(g, 'geoms', [g]) if not q.is_empty]
def contact(a, b): return a.buffer(0.0004).intersection(b).area
def tidy(pieces, fixed=(), min_km2=0.0, region=None):
    """pieces: {name: geom}. Fills gaps inside `region`, moves stray bits and too-small chunks into the neighbour
    they touch most, so every chunk ends up as one solid piece."""
    if region is not None:
        cov = unary_union(list(pieces.values()))
        for q in parts_of(region.difference(cov)):
            if q.area * KM2 < 0.05: continue
            best = max((n for n in pieces), key=lambda n: contact(q, pieces[n]))
            if contact(q, pieces[best]) > 0 and best not in fixed: pieces[best] = unary_union([pieces[best], q])
    for _ in range(4):
        changed = False
        for n in list(pieces):
            if n in fixed or n not in pieces: continue
            ps = sorted(parts_of(pieces[n]), key=lambda q: -q.area)
            small = pieces[n].area * KM2 < min_km2
            move = ps if small else ps[1:]
            for q in move:
                others = [m for m in pieces if m != n and m not in fixed]
                if not others: break
                best = max(others, key=lambda m: contact(q, pieces[m]))
                if contact(q, pieces[best]) <= 0: continue
                pieces[best] = unary_union([pieces[best], q]); changed = True
                pieces[n] = pieces[n].difference(q)
            if pieces[n].is_empty or pieces[n].area * KM2 < 0.05: del pieces[n]
        if not changed: break
    return {n: g.buffer(0.00002).buffer(-0.00002) for n, g in pieces.items()}

TSRC = {'label': 'geoBoundaries — India ADM3 sub-districts (talukas), 2018, from lgdirectory.gov.in (ODbL)', 'url': 'https://www.geoboundaries.org/countryDownloads.html'}
OSRC = lambda rid, n: {'label': f'OpenStreetMap — {n} (relation {rid})', 'url': f'https://www.openstreetmap.org/relation/{rid}'}
VSRC = {'label': 'datameet — Indian Village Boundaries (Census 2011), Maharashtra', 'url': 'https://github.com/datameet/indian_village_boundaries/tree/master/mh'}
tal = {}
for f in load('talukas_thane_raigad.geojson')['features']:
    tal[(f['properties']['district'], f['properties']['shapeName'])] = shape(f['geometry']).buffer(0)
def chunk(key, name, typ, g, parent, src, note=None, body=None):
    add(key, {'name': name, 'type': typ, 'level': 'local1', 'status': 'none', 'city': name, 'body': body,
              'stations': stations_in(g, 6), 'areas': [a for a in areas_in(g, 6, 3) if a != name], 'area_km2': round(g.area * KM2, 1),
              'boundary': src, 'note': note, 'records': none_rec(f'No official flag is documented for {name}.', src)}, g, parent, name)
slug = lambda n: re.sub(r'[^a-z0-9]+', '-', n.lower()).strip('-')

# ------------------------------------------------------------------ Thane district: cities + rural talukas
TH = 'IN-MH-thane'
th_region = unary_union([g for (d, _), g in tal.items() if d == TH])
orels = {r['id']: r for r in load('osm_thane_cities.json')['elements']}
TH_CITIES = [(7120000, 'Thane', 'Thane Municipal Corporation'), (13180677, 'Mira-Bhayandar', 'Mira-Bhayandar Municipal Corporation'),
             (13184538, 'Kalyan-Dombivli', 'Kalyan-Dombivli Municipal Corporation'), (13184109, 'Bhiwandi', 'Bhiwandi-Nizampur Municipal Corporation'),
             (13184432, 'Ulhasnagar', 'Ulhasnagar Municipal Corporation'), (13184373, 'Ambernath', 'Ambernath Municipal Council'),
             (7119985, 'Badlapur', 'Kulgaon-Badlapur Municipal Council')]
taken = nm_union
th = {}
for rid, n, body in TH_CITIES:
    g = osm_poly(orels[rid]).intersection(th_region).difference(taken).buffer(0)
    th[n] = g; taken = unary_union([taken, g])
TH_RURAL = {'Thane': 'Thane (rural)', 'Kalyan': 'Kalyan (rural)', 'Bhiwandi': 'Bhiwandi (rural)', 'Ambarnath': 'Ambernath (rural)',
            'Ulhasnagar': 'Ulhasnagar (rural)', 'Murbad': 'Murbad', 'Shahapur': 'Shahapur'}
for (d, tn), g in tal.items():
    if d != TH: continue
    rest = g.difference(taken).buffer(0)
    if rest.area * KM2 > 0.05: th[TH_RURAL[tn]] = rest
th['Navi Mumbai'] = nm_union
th = tidy(th, fixed=('Navi Mumbai',), min_km2=6, region=th_region)
th.pop('Navi Mumbai')
for n, g in sorted(th.items(), key=lambda x: -x[1].centroid.y):
    city = next((c for c in TH_CITIES if c[1] == n), None)
    if city: chunk('th-' + slug(n), n, 'City', g, f'a2:IND:{TH}', OSRC(city[0], n), body=city[2])
    else: chunk('th-' + slug(n), n, 'Rural area (taluka)', g, f'a2:IND:{TH}', TSRC,
                note=f'The part of {n.replace(" (rural)", "")} taluka outside the city limits.' if '(rural)' in n else None)
print('Thane district:', ', '.join(th))

# ------------------------------------------------------------------ Raigad district: Panvel split into the areas people name, other talukas whole
RG = 'IN-MH-raigarh'
pv_tal = tal[(RG, 'Panvel')]
vill = [(f['properties']['NAME'] or '', shape(f['geometry']).buffer(0)) for f in load('villages_panvel_uran_full.geojson')['features']
        if f['properties']['SUB_DIST'] == 'Panvel']
vc = {n: g.representative_point() for n, g in vill if n}
# seeds: common names (station names where people use them; Bamandongri/Kharkopar/Targhar stations are all "Ulwe")
PV_SEEDS = [('Kharghar', 19.040, 73.070), ('Kamothe', 19.019, 73.096), ('Kalamboli', 19.036, 73.106), ('Taloja', 19.070, 73.100),
            ('Panvel', 18.993, 73.122), ('Karanjade', vc['Karanjade'].y, vc['Karanjade'].x), ('Ulwe', 18.972, 73.024),
            ('Nere', 19.011, 73.170), ('Vavanje', vc['Vavanje'].y, vc['Vavanje'].x),
            ('Karnala', vc['Karnala'].y, vc['Karnala'].x)]
sp = {n: Point(lo, la) for n, la, lo in PV_SEEDS}
def near(pt): return min(sp, key=lambda n: ((sp[n].x - pt.x) * KX) ** 2 + (sp[n].y - pt.y) ** 2)
# the airport area is shared between Panvel and Ulwe (user's choice), not given to Kamothe/Kharghar/Karanjade
AIRPORT = Point(73.068, 18.988)
def near_pv(pt):
    k = near(pt)
    if k in ('Panvel', 'Ulwe', 'Navi Mumbai Airport'): return k
    if pt.distance(AIRPORT) < min(pt.distance(sp[n]) for n in sp):
        return min(('Panvel', 'Ulwe'), key=lambda n: ((sp[n].x - pt.x) * KX) ** 2 + (sp[n].y - pt.y) ** 2)
    return k
pv = {}
for n, g in vill:
    g = g.intersection(pv_tal)
    if g.is_empty: continue
    k = near_pv(g.representative_point()); pv[k] = unary_union([pv.get(k, Point()), g]) if k in pv else g
pv = tidy(pv, min_km2=3, region=pv_tal)
rg = {}
for (d, tn), g in tal.items():
    if d == RG and tn != 'Panvel': rg[tn] = g
for n, g in sorted(pv.items(), key=lambda x: -x[1].centroid.y):
    chunk('rg-' + slug(n), n, 'Area (Panvel taluka)', g, f'a2:IND:{RG}', VSRC,
          note=('Approximate area in Panvel taluka: census villages and town blocks grouped by the place people name them after. Not an official boundary.'
                + (' Includes the areas around Bamandongri, Kharkopar and Targhar stations.' if n == 'Ulwe' else '')))
for n, g in sorted(rg.items(), key=lambda x: -x[1].centroid.y):
    chunk('rg-' + slug(n), n, 'Taluka', g, f'a2:IND:{RG}', TSRC, body=f'{n} taluka, Raigad district')
print('Raigad district:', ', '.join(list(pv) + list(rg)))

# ------------------------------------------------------------------ Delhi: 70 assembly constituencies inside the districts
tmp = tempfile.mktemp(suffix='.json')
subprocess.run([MAPSHAPER, os.path.join(ROOT, 'public/geo/admin2/IND/IN-DL.json'), '-o', 'format=geojson', tmp], check=True, capture_output=True)
DLD = {f['properties']['id']: shape(f['geometry']).buffer(0) for f in json.load(open(tmp))['features']}; os.remove(tmp)
DSRC = {'label': 'datameet — Delhi municipal ward boundaries (MCD, NDMC, Delhi Cantonment), CC BY-SA 2.5 India', 'url': 'https://github.com/datameet/Municipal_Spatial_Data/tree/master/Delhi'}
import sys; sys.path.insert(0, os.path.dirname(__file__))
from delhi_areas import ward_groups
dl_n = 0
for n, ws in sorted(ward_groups().items(), key=lambda x: x[0]):
    g = unary_union([w['g'] for w in ws]).buffer(0.00003).buffer(-0.00003)
    ps = sorted(getattr(g, 'geoms', [g]), key=lambda q: -q.area)
    if len(ps) > 1 and ps[1].area < ps[0].area * 0.02: g = ps[0]  # drop slivers
    par = max(DLD, key=lambda k: DLD[k].intersection(g).area)
    wn = sorted({w['name'].title() for w in ws if w['raw'] and not w['raw'].startswith(('NDMC', 'DELHI CANTT'))})
    add('dl-' + slug(n), {'name': n, 'type': 'Area of Delhi', 'level': 'local1', 'status': 'none', 'city': 'Delhi',
         'body': 'New Delhi Municipal Council' if any(w['raw'].startswith('NDMC') for w in ws) else 'Delhi Cantonment Board' if any(w['raw'].startswith('DELHI CANTT') for w in ws) else 'Municipal Corporation of Delhi',
         'stations': [], 'areas': [x for x in wn if x != n][:8], 'area_km2': round(g.area * 111.32 * 97.8, 1), 'boundary': DSRC,
         'note': 'Area made of whole municipal wards grouped under the name people use. Not an official boundary.',
         'records': none_rec(f'No official flag is documented for {n}.', DSRC)}, g, f'a2:IND:{par}', n)
    dl_n += 1
print(dl_n, 'Delhi areas')

# ------------------------------------------------------------------ write
geo_files = {}
for parent, feats in feats_by_parent.items():
    fname = re.sub(r'[^A-Za-z0-9]+', '_', parent.split(':', 2)[2])
    src = tempfile.mktemp(suffix='.geojson')
    json.dump({'type': 'FeatureCollection', 'features': feats}, open(src, 'w'))
    dst = os.path.join(OUT_G, fname + '.json')
    subprocess.run([MAPSHAPER, src, '-simplify', *(['interval=15'] if 'mumbai' in parent and 'navi' not in parent else ['interval=8'] if 'IN-DL' in parent else ['35%']), 'keep-shapes', '-clean', '-rename-layers', 'local', '-o', 'format=topojson', 'quantization=100000', dst], check=True, capture_output=True)
    if 'navi' not in parent and 'IN-DL' not in parent:  # second pass: the first one snaps near-identical ward edges into shared arcs
        subprocess.run([MAPSHAPER, dst, '-simplify', 'interval=15' if 'mumbai' in parent else 'interval=40', 'keep-shapes', '-clean', '-o', 'format=topojson', 'quantization=100000', 'force', dst], check=True, capture_output=True)
    os.remove(src)
    geo_files[parent] = fname
    print(f'{parent:34s} {len(feats):4d} → geo/local/{fname}.json  {os.path.getsize(dst)//1024} KB')

json.dump({'type': 'FeatureCollection', 'features': [
    {'type': 'Feature', 'properties': {'name': s['name'], 'kind': s['kind']}, 'geometry': {'type': 'Point', 'coordinates': [round(s['pt'].x, 5), round(s['pt'].y, 5)]}}
    for s in stations]}, open(os.path.join(OUT_G, 'stations.json'), 'w'), separators=(',', ':'))

json.dump({'items': items, 'children': children, 'geo': geo_files,
           'sources': {'stations': '© OpenStreetMap contributors (ODbL)', 'wards': 'datameet Municipal Spatial Data (CC BY-SA 2.5 India)'}},
          open(os.path.join(OUT_D, 'local.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(items), 'local items;', len(stations), 'stations;', os.path.getsize(os.path.join(OUT_D, 'local.json')) // 1024, 'KB local.json')
