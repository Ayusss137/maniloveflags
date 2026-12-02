#!/usr/bin/env python3
"""Offline alternative to fetch_citymap.sh: cut the city-map layers out of a Geofabrik extract.

  curl -L -o western.osm.pbf https://download.geofabrik.de/asia/india/western-zone-latest.osm.pbf
  python3 scripts/extract_citymap.py western.osm.pbf

Writes raw/local/cm_<layer>.json in the same (Overpass "out geom") format that build_citymap.py reads.
Needs: pip install osmium shapely
"""
import json, os, re, sys, time
import osmium
from osmium.filter import KeyFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'raw', 'local')
S, W, N, E = 18.84, 72.76, 19.32, 73.22
PBF = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.cache/fa-raw/western.osm.pbf')
IDX = os.path.join(os.path.dirname(os.path.abspath(PBF)), 'nodes.idx')

KEYS = ('natural', 'water', 'waterway', 'landuse', 'leisure', 'aeroway', 'railway', 'highway', 'boundary')
ROADS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link'}
MINOR = {'residential', 'unclassified', 'living_street'}

def layers_for(t, is_rel=False):
    L = []
    g = t.get
    if not is_rel and g('natural') == 'coastline': L.append('coast')
    if g('natural') == 'water' or g('water') or g('waterway') == 'riverbank' or g('landuse') == 'reservoir': L.append('water')
    if not is_rel and g('waterway') in ('river', 'canal'): L.append('river')
    if (g('leisure') in ('park', 'garden', 'golf_course', 'nature_reserve') or g('landuse') in ('forest', 'grass', 'recreation_ground', 'meadow', 'village_green', 'cemetery')
            or g('natural') in ('wood', 'scrub', 'grassland') or g('boundary') in ('national_park', 'protected_area')): L.append('green')
    if g('natural') == 'wetland': L.append('wetland')
    if g('aeroway') in ('aerodrome', 'runway', 'taxiway', 'apron'): L.append('aero')
    if not is_rel and g('railway') in ('rail', 'subway', 'light_rail', 'monorail') and not g('service'): L.append('rail')
    if not is_rel and g('highway') in ROADS: L.append('roads')
    if not is_rel and g('highway') in MINOR: L.append('minor')
    return L

def in_box(coords, pad=0.02):
    return any(W - pad <= x <= E + pad and S - pad <= y <= N + pad for x, y in coords)

t0 = time.time()
# pass 1: relations (multipolygons / boundaries) and the ways they need
rels, need = {}, {}
for o in osmium.FileProcessor(PBF, osmium.osm.RELATION).with_filter(KeyFilter(*KEYS)):
    t = dict(o.tags)
    if t.get('type') not in ('multipolygon', 'boundary'): continue
    L = layers_for(t, True)
    if not L: continue
    mem = [(m.ref, m.role) for m in o.members if m.type == 'w']
    rels[o.id] = (t, mem, L)
    for ref, _ in mem: need[ref] = None
print(f'pass 1: {len(rels)} relations, {len(need)} member ways ({time.time()-t0:.0f}s)', flush=True)

# pass 2: ways with locations
if os.path.exists(IDX): os.remove(IDX)
out = {k: [] for k in ('coast', 'water', 'river', 'green', 'wetland', 'aero', 'rail', 'roads', 'minor')}
n = 0
fp = (osmium.FileProcessor(PBF, osmium.osm.NODE | osmium.osm.WAY).with_locations(f'sparse_file_array,{IDX}')
      .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)))   # nodes only feed the location cache
for o in fp:
    if not o.is_way(): continue
    n += 1
    if n % 2000000 == 0: print(f'  {n} ways… ({time.time()-t0:.0f}s)', flush=True)
    wid = o.id
    member = wid in need
    t = None
    if not member:
        # cheap key check before building the tag dict
        tags = o.tags
        if not any(k in tags for k in KEYS): continue
        t = dict(tags)
        L = layers_for(t)
        if not L: continue
    try:
        coords = [(nd.lon, nd.lat) for nd in o.nodes]
    except osmium.InvalidLocationError:
        coords = [(nd.lon, nd.lat) for nd in o.nodes if nd.location.valid()]
    if len(coords) < 2: continue
    if member: need[wid] = coords
    if t is None:
        t = dict(o.tags); L = layers_for(t)
    if L and in_box(coords):
        el = {'type': 'way', 'id': wid, 'tags': t, 'geometry': [{'lat': round(y, 7), 'lon': round(x, 7)} for x, y in coords]}
        for l in L: out[l].append(el)
print(f'pass 2: {n} ways scanned ({time.time()-t0:.0f}s)', flush=True)

for rid, (t, mem, L) in rels.items():
    members = []
    for ref, role in mem:
        c = need.get(ref)
        if c: members.append({'type': 'way', 'ref': ref, 'role': role or 'outer', 'geometry': [{'lat': round(y, 7), 'lon': round(x, 7)} for x, y in c]})
    if not members or not any(in_box([(g['lon'], g['lat']) for g in m['geometry']], 0) for m in members): continue
    el = {'type': 'relation', 'id': rid, 'tags': t, 'members': members}
    for l in L: out[l].append(el)

for k, els in out.items():
    p = os.path.join(OUT, f'cm_{k}.json')
    json.dump({'elements': els}, open(p, 'w'), separators=(',', ':'))
    print(f'  cm_{k}.json  {len(els):6d} elements  {os.path.getsize(p)//1024} KB')
os.remove(IDX)
print(f'done in {time.time()-t0:.0f}s')
