# Flag Atlas

An interactive historical map of flags. The map is the interface.

```bash
npm install
npm start            # http://localhost:3000
```

Demo reviewer account: **admin / atlas-admin**. Regular users can sign up in the app.

## Structure

| Path | Purpose |
|---|---|
| `server.js` | Express server. Auth, eligibility, submissions, admin review, static files. Stores data in `data/db.json`. |
| `public/js/app.js` | Map (D3 + TopoJSON), hierarchy and level of detail, timeline, panels, flag detail, routing |
| `public/js/common.js` | Shared state, data loaders, search, auth helpers |
| `public/js/creator.js` | Create a Flag: location check, SVG designer, submit |
| `public/js/review.js` | Admin moderation queue |
| `public/js/flag-render.js` | Flag-design renderer and sanitiser, shared by browser and server |
| `public/geo/` | Pre-split TopoJSON: world, admin1 per country, admin2 (USA, India), historical snapshots |
| `public/data/` | Flag records: official, historical and none. Kept separate from community flags |
| `scripts/` | Data pipeline (Wikidata, Natural Earth, geoBoundaries, historical-basemaps). Run `npm run build:data` to rebuild |

## Map look and borders
- **Natural colours.** The colour layer is Natural Earth II land cover with shaded relief, reprojected to match the map (`scripts/landcover.py`). It is drawn on a canvas under the vector borders and fades to plain land colour at district zoom. You can turn it off in the flag menu.
- **India's official boundaries.** India, China and Pakistan use Natural Earth's *India point-of-view* boundaries. All other countries keep the default Natural Earth boundaries. The state layer is adjusted to match: PoK goes into the J&K union territory, and Gilgit-Baltistan, the Shaksgam valley and Aksai Chin go into Ladakh. The post-1947 historical snapshots get the same treatment. Rebuild with `bash scripts/build_pov.sh`.
- Community flags are not accepted for disputed areas.

## Data rules
- Flags come only from sourced records (Wikidata with Commons, or hand-curated entries with citations).
- Places with no documented flag show "No known official flag".
- For a historical year, any place without sourced data for that year shows "Historical data unavailable". The modern flag is never shown instead.
- Community flags are accepted only where no current official flag exists. The server enforces this. They are always labelled as not official.

## Sources
Natural Earth, us-atlas/world-atlas, geoBoundaries (ODbL), aourednik/historical-basemaps (CC-BY), Wikidata (CC0), Wikimedia Commons (various licences), flag-icons (MIT), mledoze/countries (ODbL).

## Local divisions: Mumbai, Navi Mumbai, Panvel

Below the district level the map now has city wards for the Mumbai region:

| Place | Level 1 | Level 2 (zoom further) |
| --- | --- | --- |
| Mumbai City + Mumbai Suburban districts | 24 BMC administrative wards (A … T) | 227 BMC electoral wards / prabhags (2017 delimitation) |
| Thane district | Navi Mumbai (NMMC) | 111 NMMC electoral wards (2015 delimitation) |
| Raigarh district | Panvel (PMC) | — (no open ward map yet) |

* Zoom in on a district and its wards appear automatically; zoom further into a ward for its electoral wards. Click any ward for its panel.
* Every ward lists the **railway, metro and monorail stations** inside it, plus the areas/neighbourhoods it covers, so you can find "your" ward by station. Station dots are drawn on the map at city zoom (red = suburban rail, blue = metro, green = monorail).
* Search works by station or area too: try "Vashi", "Andheri", "Kharghar".
* No ward has an official flag, so none is shown. Community flags can be proposed for any ward.
* IDs look like `lc:IND:mum-KW` (K/W ward), `lc:IND:mum-ew-063`, `lc:IND:navi-mumbai`, `lc:IND:nmmc-058`, `lc:IND:panvel`.

Data: ward boundaries from [datameet Municipal Spatial Data](https://github.com/datameet/Municipal_Spatial_Data) (CC BY-SA 2.5 India); city outlines, stations and area names © OpenStreetMap contributors (ODbL). Rebuild with `python3 scripts/build_local.py` (needs `pip install shapely` and `npm install`; inputs in `raw/local/`). Wards are matched to stations geometrically. Stations sit on the tracks, which are often the ward boundary, so an East and a West ward can share a station.

### Navi Mumbai areas (nodes)
Clicking Navi Mumbai shows 9 areas, just as a state shows its districts: Digha, Airoli, Ghansoli, Koparkhairane, Vashi, Turbhe, Sanpada & Juinagar, Nerul and CBD Belapur. Each area is made by merging NMMC's 2015 electoral wards, grouped by the node named in each ward's official name (`raw/local/nmmc_2015_ward_names.json`, from an archived copy of navimumbailifestyles.com). The map stops there: clicking an area (e.g. Vashi) just selects it. Mumbai works the same way: clicking a district shows about 53 areas named after their railway station (Andheri, Vile Parle, Bandra, Dadar …) or a well-known place (Colaba, Worli, Juhu, Powai, Malabar Hill, Gorai), and nothing deeper. Each area merges the BMC electoral wards (2017) closest to that station or place, adjusted so every area is one connected piece. These are approximate areas, not official boundaries. Electoral wards are not shown (`INCLUDE_ELECTORAL_WARDS = False` in `scripts/build_local.py`). The city view draws plain white sub-region shapes with names only. Station icons are off (`SHOW_STATIONS = false` in `public/js/app.js`). Rebuild with `python3 scripts/build_local.py`.

### Raigad, Panvel, Thane and Delhi (big chunks, no villages)
The village pieces are gone. Every district now splits into a few large, clean chunks:

- **Raigad**: the 14 other talukas (Alibag, Pen, Karjat, Khalapur, Uran …) as whole chunks (geoBoundaries ADM3, ODbL). Panvel taluka is split into the areas people actually name: Kharghar, Kamothe, Kalamboli, Taloja, Panvel, Karanjade, **Ulwe** (Bamandongri/Kharkopar/Targhar), Nere, Vavanje, Karnala. These are built by grouping census-2011 villages (datameet) around each place, so they are approximate, not official. The Navi Mumbai Airport land is shared between Panvel and Ulwe.
- **Thane district**: the city limits from OpenStreetMap (Thane, Mira-Bhayandar, Kalyan-Dombivli, Bhiwandi, Ulhasnagar, Ambernath, Badlapur), plus the rest of each taluka (Murbad, Shahapur, "Bhiwandi (rural)" …). Navi Mumbai stays as before.
- **Delhi**: 114 areas named the way people say them (Hauz Khas, Connaught Place, Karol Bagh, Dwarka, Saket, Rohini, Laxmi Nagar …). Each is a group of whole municipal wards (datameet Delhi wards: MCD + NDMC + Cantonment, CC BY-SA 2.5 IN), grouped around a seed in `scripts/delhi_areas.py`. Edit `SEEDS`/`FORCE` there to rename, split or merge areas. Each area sits under the district it overlaps most.

All of this is built by `python3 scripts/build_local.py` from the files in `raw/local/`.

## Dark mode, brand, Northern Cyprus, Kashmir
- **Dark mode:** use the moon/sun button in the top bar. The choice is saved in the browser; the first visit follows the system setting. All colours are CSS variables (`html.dark` block at the end of `public/css/app.css`).
- **Brand:** "maniloveflags" is lowercase, red (`--brand`) and uses the rounded Nunito font, bundled at `public/fonts/` (SIL OFL), so it works offline.
- **Northern Cyprus** (`c:CYN`): shape from Natural Earth; flag adopted 7 March 1984 (Law No. 15). It is shown as a de facto state under Turkish control, recognised only by Turkey. The UN buffer zone is drawn as part of Cyprus.
- **Kashmir:** there is no separate "Azad Kashmir / PoK" area. That land is simply part of India's Jammu and Kashmir union territory, inside its outline.
- JSON data now revalidates on every load, so data updates show up after a normal refresh.


## Names for places without a flag
A place with no known flag shows only its name on the map: no empty box. Names are placed after flags, so a name never pushes a flag off the map.

## Going live (Vercel)
See **DEPLOY.md** for the step-by-step guide and the security review.
- `server.js` exports the Express app. On Vercel, it runs as one function and `public/` is served by Vercel's CDN.
- `store.js` holds accounts, sessions and submissions. It uses Upstash Redis when its environment variables are set (on Vercel), and `data/db.json` otherwise (locally).
- `lookup.json` is built from `public/data` by `npm run build` (`scripts/build_lookup.js`). The server uses it to check whether a place may get a community flag.
- `vercel.json` sets the security headers (CSP, HSTS…), the cache rules and what goes into the server function. `.vercelignore` keeps `raw/` and `data/` off the server.
- Environment variables: `ADMIN_PASSWORD` (required on the live site, 12+ characters) and optional `ADMIN_USERNAME`. The Redis keys are added automatically by the Vercel Upstash integration.
