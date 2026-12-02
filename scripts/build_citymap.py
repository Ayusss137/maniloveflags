#!/usr/bin/env python3
"""Detailed, Google-style city basemap for the Mumbai region from OpenStreetMap.

Input : raw/local/cm_*.json (scripts/fetch_citymap.sh) + raw/local/osm_places.json
Output: public/geo/local/citymap.json   TopoJSON, objects: land, water, park, forest, wetland, airport, runway,
                                        rail, metro, motorway, trunk, primary, secondary, tertiary
        public/geo/local/citymap_minor.json   residential streets (loaded only when zoomed right in)
        public/geo/local/places.json    place labels (suburbs / neighbourhoods / airports)
© OpenStreetMap contributors (ODbL). Nothing is drawn by hand.
"""
import json, os, subprocess, tempfile, re, math
from shapely.geometry import shape, mapping, LineString, Polygon, MultiPolygon, Point, box
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'raw', 'local')
OUT = os.path.join(ROOT, 'public', 'geo', 'local')
MAPSHAPER = os.path.join(ROOT, 'node_modules', '.bin', 'mapshaper')
S, W, N, E = 18.84, 72.76, 19.32, 73.22
BBOX = box(W, S, E, N)

def load(name):
    p = os.path.join(RAW, f'cm_{name}.json')
    if not os.path.exists(p): print('missing', name); return []
    try: return json.load(open(p))['elements']
    except Exception as e: print('bad', name, e); return []

def lmerge(g):
    # linemerge that also accepts a single LineString / empty input
    if g.is_empty: return g
    if g.geom_type == 'LineString': return g
    try: return linemerge(g)
    except ValueError: return g

def way_line(e):
    g = e.get('geometry') or []
    return LineString([(p['lon'], p['lat']) for p in g]) if len(g) >= 2 else None

def way_poly(e):
    g = e.get('geometry') or []
    if len(g) < 4 or (g[0]['lat'], g[0]['lon']) != (g[-1]['lat'], g[-1]['lon']): return None
    p = Polygon([(q['lon'], q['lat']) for q in g])
    return p if p.is_valid else p.buffer(0)

def rel_poly(e):
    outer, inner = [], []
    for m in e.get('members', []):
        if m['type'] != 'way' or not m.get('geometry'): continue
        ls = LineString([(q['lon'], q['lat']) for q in m['geometry']])
        (inner if m.get('role') == 'inner' else outer).append(ls)
    if not outer: return None
    o = unary_union(list(polygonize(lmerge(unary_union(outer)))))
    if inner:
        i = unary_union(list(polygonize(lmerge(unary_union(inner)))))
        o = o.difference(i)
    return o.buffer(0) if not o.is_empty else None

def polys(elements, pred=lambda t: True):
    out = []
    for e in elements:
        t = e.get('tags', {})
        if not pred(t): continue
        g = way_poly(e) if e['type'] == 'way' else rel_poly(e) if e['type'] == 'relation' else None
        if g is not None and not g.is_empty: out.append(g.intersection(BBOX))
    return [g for g in out if not g.is_empty]

# ------------------------------------------------------------------ land from coastline
def build_land():
    lines = [way_line(e) for e in load('coast')]
    lines = [l for l in lines if l is not None]
    merged = lmerge(unary_union(lines))
    segs = []
    for l in (merged.geoms if hasattr(merged, 'geoms') else [merged]):
        c = list(l.coords)
        for a, b in zip(c, c[1:]): segs.append((a, b))
    tree = STRtree([LineString(s) for s in segs])
    cut = unary_union([merged.intersection(BBOX), BBOX.exterior])
    land = []
    for p in polygonize(cut):
        q = p.representative_point()
        i = tree.nearest(q)
        (ax, ay), (bx, by) = segs[i]
        cross = (bx - ax) * (q.y - ay) - (by - ay) * (q.x - ax)
        if cross > 0: land.append(p)        # OSM: land is on the LEFT of coastline ways
    return unary_union(land)

# ------------------------------------------------------------------ write helpers
def fc(geoms, props=None):
    feats = []
    for g in geoms:
        if g is None or g.is_empty: continue
        feats.append({'type': 'Feature', 'properties': props or {}, 'geometry': mapping(g)})
    return {'type': 'FeatureCollection', 'features': feats}

def write_topo(layers, dst, simplify='interval=3'):
    tmpd = tempfile.mkdtemp()
    files = []
    for name, coll in layers.items():
        if not coll['features']: continue
        f = os.path.join(tmpd, name + '.json'); json.dump(coll, open(f, 'w')); files.append(f)
    cmd = [MAPSHAPER, '-i', *files, 'combine-files', '-simplify', simplify, 'keep-shapes', '-o', 'format=topojson', 'quantization=200000', dst]
    subprocess.run(cmd, check=True, capture_output=True)
    print(os.path.basename(dst), os.path.getsize(dst) // 1024, 'KB')

def lines_of(elements, pred):
    out = []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] == 'way' and pred(t):
            l = way_line(e)
            if l is not None: out.append(l)
    return out

def merged_lines(ls):
    if not ls: return []
    m = lmerge(unary_union(ls))
    return list(m.geoms) if hasattr(m, 'geoms') else [m]

# ------------------------------------------------------------------ build
land = build_land()
print('land area km2', round(land.area * 111.32 * 105.2))

water_el = load('water')
water = polys(water_el, lambda t: True)
rivers = lines_of(load('river'), lambda t: True)
green_el = load('green')
park = polys(green_el, lambda t: t.get('leisure') in ('park', 'garden', 'golf_course') or t.get('landuse') in ('grass', 'recreation_ground', 'meadow', 'village_green', 'cemetery'))
forest = polys(green_el, lambda t: t.get('landuse') == 'forest' or t.get('natural') in ('wood', 'scrub', 'grassland') or t.get('leisure') == 'nature_reserve'
               or (t.get('boundary') in ('national_park', 'protected_area') and re.search(r'National Park|Sanctuary|Reserve', t.get('name', ''))))
wetland = polys(load('wetland'))
aero_el = load('aero')
airport = polys(aero_el, lambda t: t.get('aeroway') in ('aerodrome', 'apron'))
runway = lines_of(aero_el, lambda t: t.get('aeroway') in ('runway', 'taxiway'))
rail_el = load('rail')
rail = lines_of(rail_el, lambda t: t.get('railway') == 'rail')
metro = lines_of(rail_el, lambda t: t.get('railway') in ('subway', 'light_rail', 'monorail'))
road_el = load('roads')
cls = lambda *ks: (lambda t: t.get('highway') in ks)

U = lambda gs: [unary_union(gs)] if gs else []
water_u = unary_union(water) if water else None
layers = {
    'land': fc([land]),
    'water': fc(U(water)),
    'river': fc(merged_lines(rivers)),
    'park': fc(U(park)),
    'forest': fc(U(forest)),
    'wetland': fc(U(wetland)),
    'airport': fc(U(airport)),
    'runway': fc(merged_lines(runway)),
    'rail': fc(merged_lines(rail)),
    'metro': fc(merged_lines(metro)),
    'motorway': fc(merged_lines(lines_of(road_el, cls('motorway', 'motorway_link')))),
    'trunk': fc(merged_lines(lines_of(road_el, cls('trunk', 'trunk_link')))),
    'primary': fc(merged_lines(lines_of(road_el, cls('primary', 'primary_link')))),
    'secondary': fc(merged_lines(lines_of(road_el, cls('secondary')))),
    'tertiary': fc(merged_lines(lines_of(road_el, cls('tertiary')))),
}
for k, v in layers.items(): print(f'  {k:10s} {len(v["features"])}')
write_topo(layers, os.path.join(OUT, 'citymap.json'))
minor = merged_lines(lines_of(load('minor'), lambda t: True))
if minor: write_topo({'minor': fc(minor)}, os.path.join(OUT, 'citymap_minor.json'), 'interval=4')

# ------------------------------------------------------------------ place labels
pl = []
for e in json.load(open(os.path.join(RAW, 'osm_places.json')))['elements']:
    t = e['tags']; n = t.get('name:en') or t.get('name') or ''
    if not re.search('[A-Za-z]', n) or re.search(r'\b(Building|Tower|Complex|CHS|Society|Apartment)\b', n): continue
    rank = {'city': 0, 'town': 1, 'suburb': 2, 'quarter': 3, 'village': 4, 'neighbourhood': 4}[t['place']]
    pl.append({'type': 'Feature', 'properties': {'name': n, 'rank': rank, 'kind': 'place'}, 'geometry': {'type': 'Point', 'coordinates': [round(e['lon'], 5), round(e['lat'], 5)]}})
for e in aero_el:
    t = e.get('tags', {})
    if t.get('aeroway') == 'aerodrome' and t.get('name'):
        g = way_poly(e) if e['type'] == 'way' else rel_poly(e)
        if g is None or g.area * 111.32 * 105.2 < 1: continue
        c = g.representative_point()
        pl.append({'type': 'Feature', 'properties': {'name': t.get('name:en') or t['name'], 'rank': 1, 'kind': 'airport'}, 'geometry': {'type': 'Point', 'coordinates': [round(c.x, 5), round(c.y, 5)]}})
json.dump({'type': 'FeatureCollection', 'features': pl}, open(os.path.join(OUT, 'places.json'), 'w'), separators=(',', ':'))
json.dump({'bbox': [W, S, E, N]}, open(os.path.join(OUT, 'citymap_meta.json'), 'w'))
print(len(pl), 'place labels')
