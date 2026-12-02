#!/bin/bash
set -e
cd /home/user/flag-atlas
MS=node_modules/.bin/mapshaper
G=public/geo
cp raw/countries-110m.json $G/world-110m.json
cp raw/countries-50m.json $G/world-50m.json
# --- admin1: simplify then split per country
$MS raw/admin1.geojson -filter-fields name,iso_3166_2,adm0_a3,type_en,wikidataid,fips,adm1_code \
  -simplify 4% keep-shapes -o raw/admin1_s.json format=geojson precision=0.001 2>&1 | tail -1
python3 - <<'PY'
import json,os,subprocess
d=json.load(open('raw/admin1_s.json'))
by={}
for f in d['features']:
    by.setdefault(f['properties']['adm0_a3'],[]).append(f)
os.makedirs('raw/a1split',exist_ok=True)
for k,fs in by.items():
    json.dump({'type':'FeatureCollection','features':fs},open(f'raw/a1split/{k}.json','w'))
print(len(by))
PY
for f in raw/a1split/*.json; do k=$(basename $f .json); $MS $f -o $G/admin1/$k.json format=topojson quantization=1e5 >/dev/null 2>&1; done
ls $G/admin1 | wc -l
# --- US counties per state (us-atlas, FIPS ids)
mkdir -p $G/admin2/USA
$MS raw/counties-10m.json -o raw/us_counties.json format=geojson 2>&1 | tail -1 || true
ls raw/ | grep -i count
