"""India point-of-view boundaries.

Rebuilds the map's boundary inputs so they follow the Government of India's
official depiction (Survey of India): the whole of the former princely state of
Jammu & Kashmir, including Pakistan-administered areas (shown by India as parts
of the UTs of Jammu & Kashmir and Ladakh) and Aksai Chin (part of Ladakh).

Source of truth: Natural Earth 10m Admin-0 "point of view: India" edition
(ne_10m_admin_0_countries_ind). Nothing is hand-drawn: every changed polygon is
a boolean combination of published Natural Earth / geoBoundaries geometry.

Writes:
  raw/world_ind.geojson                 world countries (India POV)
  raw/admin1.geojson                    NE admin1, with J&K / Ladakh extended and
                                        neighbours' overlapping areas removed
  raw/ind_split/IN-JK.json, IN-LA.json  + the geoBoundaries "DATA NOT AVAILABLE"
                                        area, split into PoK and Gilgit-Baltistan
  raw/hist_<y>.geojson  (y >= 1960)     same Kashmir depiction on post-1947 snapshots
Originals are kept as *_orig.geojson so the script is re-runnable.
"""
import json
from shapely.geometry import shape, mapping, box
from shapely.ops import unary_union

R = 'raw/'
J = lambda p: json.load(open(p))
MIN = 0.002   # deg² — below this, differences are just generalisation slivers


def polys(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def clean(g):
    return g.buffer(0)


# ------------------------------------------------------------------ world (admin 0)
pov = J(R + 'ne_10m_admin_0_countries_ind.geojson')
mled = J(R + 'mledoze.json')                        # ISO 3166 numeric <-> alpha-3
n3 = {m['ccn3']: m['cca3'] for m in mled if m.get('ccn3')}
a3_to_n3 = {v: k for k, v in n3.items()}
# Only India and the neighbours whose territory overlaps India's official boundary
# take the India-POV geometry; every other country keeps the default Natural Earth
# depiction (so e.g. Kosovo and Western Sahara are unchanged).
dflt = J(R + 'ne_10m_admin_0_countries.geojson')
ind = clean(next(shape(f['geometry']) for f in pov['features'] if f['properties']['ADM0_A3'] == 'IND'))
pov_by = {f['properties']['ADM0_A3']: f for f in pov['features']}
chosen = []
for f in dflt['features']:
    a = f['properties']['ADM0_A3']
    g = clean(shape(f['geometry']))
    if a == 'IND' or (g.intersects(ind) and g.intersection(ind).area > MIN):
        if a in pov_by: chosen.append(pov_by[a]); print('  world: India-POV geometry for', a)
        else: print('  world: dropped (inside India):', f['properties']['NAME'])
    else:
        chosen.append(f)
feats = []
for f in chosen:
    p = f['properties']
    nid = None
    for k in ('ISO_N3', 'ISO_N3_EH'):
        v = str(p.get(k) or '-99').zfill(3)
        if v in n3: nid = v; break
    if not nid:
        for k in ('ISO_A3', 'ISO_A3_EH', 'ADM0_A3', 'SU_A3', 'GU_A3'):
            if p.get(k) in a3_to_n3: nid = a3_to_n3[p[k]]; break
    feats.append({'type': 'Feature', 'id': nid, 'properties': {'name': p['NAME']}, 'geometry': f['geometry']})
    feats[-1]['properties']['id'] = nid or ''
json.dump({'type': 'FeatureCollection', 'features': feats}, open(R + 'world_ind.geojson', 'w'))
print('world features', len(feats), 'without ISO id:', sorted(f['properties']['name'] for f in feats if not f['id']))

# ------------------------------------------------------------------ admin 1
a1 = J(R + 'admin1_orig.geojson')
by_iso = {f['properties']['iso_3166_2']: f for f in a1['features']}
ajk = clean(shape(by_iso['PK-JK']['geometry']))      # "Azad Kashmir" (NE)

states = [f for f in a1['features'] if f['properties']['adm0_a3'] == 'IND']
union = unary_union([clean(shape(f['geometry'])) for f in states])
claim = [p for p in polys(ind.difference(union)) if p.area > MIN]
to_jk, to_la = [], []
for p in claim:
    jk = p.intersection(ajk.buffer(0.01))
    if not jk.is_empty and jk.area > MIN: to_jk.append(jk)
    rest = p.difference(ajk.buffer(0.01))
    if not rest.is_empty: to_la.append(rest)
add = {'IN-JK': to_jk, 'IN-LA': to_la}
print('claim pieces', [round(p.area, 2) for p in claim], '-> J&K', round(sum(g.area for g in to_jk), 2), 'Ladakh', round(sum(g.area for g in to_la), 2))

out = []
for f in a1['features']:
    p = f['properties']
    g = clean(shape(f['geometry']))
    if p['adm0_a3'] == 'IND':
        if p['iso_3166_2'] in add:
            g = clean(unary_union([g] + add[p['iso_3166_2']]))
            # drop pin-holes left between the two sources
            g = unary_union([type(q)(q.exterior) for q in polys(g)])
            f = dict(f, geometry=mapping(g))
        out.append(f); continue
    if g.intersects(ind) and g.intersection(ind).area > MIN:
        rest = g.difference(ind)
        keep = [q for q in polys(rest) if q.area > MIN or q.area > 0.5 * g.area]
        if not keep or sum(q.area for q in keep) < 0.02 * g.area:
            print('  admin1 removed (within India):', p['adm0_a3'], p['name']); continue
        print('  admin1 trimmed:', p['adm0_a3'], p['name'], round(g.area - rest.area, 2), 'deg²')
        f = dict(f, geometry=mapping(unary_union(keep)))
    out.append(f)
a1['features'] = out
json.dump(a1, open(R + 'admin1.geojson', 'w'))

# ------------------------------------------------------------------ admin 2 (India districts)
g2 = J(R + 'ind_adm2.geojson')
dna = clean(unary_union([shape(f['geometry']) for f in g2['features'] if f['properties']['shapeName'] == 'DATA NOT AVAILABLE']))
pok = dna.intersection(ajk.buffer(0.01))
gb = dna.difference(ajk.buffer(0.01))
gb = unary_union([q for q in polys(gb) if q.area > MIN])
pok = unary_union([q for q in polys(pok) if q.area > MIN])
# PoK is simply part of Jammu and Kashmir (no separate area), at the user's request.
for st, fid, name, geom in (('IN-LA', 'IN-LA-gilgit-baltistan', 'Gilgit-Baltistan', gb),):
    fc = J(f'{R}ind_split/{st}.json')
    fc['features'] = [x for x in fc['features'] if x['properties']['id'] != fid]
    fc['features'].append({'type': 'Feature', 'properties': {'id': fid, 'name': name, 'pov': 1}, 'geometry': mapping(geom)})
    json.dump(fc, open(f'{R}ind_split/{st}.json', 'w'))
    print('admin2 added', fid, round(geom.area, 2), 'deg²')

# ------------------------------------------------------------------ historical snapshots after 1947
kashmir = ind.intersection(box(72.3, 32.0, 80.6, 37.2))
for y in (1960, 1994, 2000, 2010):
    h = J(f'{R}hist_{y}_orig.geojson')
    fs = []
    for f in h['features']:
        if not f.get('geometry'): fs.append(f); continue
        g = clean(shape(f['geometry']))
        n = f['properties'].get('NAME')
        if n == 'India':
            g = clean(unary_union([g, kashmir])); f = dict(f, geometry=mapping(g))
        elif g.intersects(kashmir) and g.intersection(kashmir).area > MIN:
            rest = g.difference(kashmir)
            keep = [q for q in polys(rest) if q.area > MIN]
            if not keep: continue
            f = dict(f, geometry=mapping(unary_union(keep)))
        fs.append(f)
    h['features'] = fs
    json.dump(h, open(f'{R}hist_{y}.geojson', 'w'))
    print('hist', y, 'updated')
