#!/bin/bash
# Rebuild all boundary layers with India's official depiction of its borders,
# then rebuild the flag data that joins to them.  See scripts/india_pov.py.
set -e
cd /home/user/flag-atlas
MS=node_modules/.bin/mapshaper
python3 scripts/india_pov.py
# world: two levels of detail
$MS raw/world_ind.geojson -simplify 0.6% keep-shapes -clean -filter-fields id,name -rename-layers countries \
  -o public/geo/world-110m.json format=topojson id-field=id quantization=1e5
$MS raw/world_ind.geojson -simplify 8% keep-shapes -clean -filter-fields id,name -rename-layers countries \
  -o public/geo/world-50m.json format=topojson id-field=id quantization=1e5
# admin1 (split per country by build_data.py)
$MS raw/admin1.geojson -filter-fields name,iso_3166_2,adm0_a3,type_en,wikidataid,fips,adm1_code \
  -simplify 4% keep-shapes -o raw/admin1_s.json format=geojson precision=0.001
python3 scripts/build_data.py
# India districts touched by the POV change
for s in IN-JK IN-LA; do
  $MS raw/ind_split/$s.json -simplify 8% keep-shapes -filter-fields id,name -o public/geo/admin2/IND/$s.json format=topojson quantization=1e5
done
# post-1947 historical snapshots
for y in 1960 1994 2000 2010; do
  $MS raw/hist_$y.geojson -simplify 22% keep-shapes -o public/geo/hist/world_$y.json format=topojson quantization=1e5
done
python3 scripts/landcover.py
