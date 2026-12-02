#!/usr/bin/env bash
# Download OpenStreetMap layers for the detailed city basemap (Mumbai Metropolitan Region core).
# Output: raw/local/cm_<layer>.json (Overpass JSON). © OpenStreetMap contributors, ODbL.
set -u
cd "$(dirname "$0")/../raw/local"
BB="18.84,72.76,19.32,73.22"
EPS=(https://overpass.private.coffee/api/interpreter https://overpass-api.de/api/interpreter https://maps.mail.ru/osm/tools/overpass/api/interpreter https://overpass.kumi.systems/api/interpreter)
q() { # name query
  local name=$1 body=$2
  [ -s "cm_$name.json" ] && head -c1 "cm_$name.json" | grep -q "{" && { echo "have $name"; return; }
  for i in 1 2 3 4 5 6 7 8; do
    EP=${EPS[$(( (i-1) % ${#EPS[@]} ))]}
    code=$(curl -s -m 320 -A "FlagAtlas/1.0 (citymap build)" -H "Accept: application/json" \
      --data-urlencode "data=[out:json][timeout:300][bbox:$BB];$body" "$EP" -o "cm_$name.json" -w "%{http_code}")
    if [ "$code" = "200" ] && head -c1 "cm_$name.json" | grep -q "{"; then echo "ok $name $(du -h cm_$name.json | cut -f1)"; sleep 8; return; fi
    echo "retry $name ($code @ $EP)"; sleep 20
  done
  echo "FAILED $name"
}
q coast   'way["natural"="coastline"];out geom;'
q water   '(way["natural"="water"];relation["natural"="water"];way["waterway"="riverbank"];way["landuse"="reservoir"];way["water"];relation["water"];);out geom;'
q river   'way["waterway"~"^(river|canal)$"];out geom;'
q green   '(way["leisure"~"^(park|garden|golf_course|nature_reserve)$"];relation["leisure"~"^(park|nature_reserve)$"];way["landuse"~"^(forest|grass|recreation_ground|meadow|village_green|cemetery)$"];relation["landuse"="forest"];way["natural"~"^(wood|scrub|grassland)$"];relation["natural"="wood"];relation["boundary"~"^(national_park|protected_area)$"];);out geom;'
q wetland '(way["natural"="wetland"];relation["natural"="wetland"];);out geom;'
q aero    '(way["aeroway"~"^(aerodrome|runway|taxiway|apron)$"];relation["aeroway"="aerodrome"];);out geom;'
q rail    'way["railway"~"^(rail|subway|light_rail|monorail)$"]["service"!~"."];out geom;'
q roads   'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link)$"];out geom;'
q minor   'way["highway"~"^(residential|unclassified|living_street)$"];out geom;'
echo DONE
