"""Delhi: municipal wards (datameet, 2012 delimitation + NDMC + Cantonment charges) grouped into well-known areas.
Each seed is either a ward ('W', ward name) or an OpenStreetMap metro station / place ('O', name)."""
import json, os, re
from shapely.geometry import shape, Point
from shapely.ops import unary_union

RAW = os.path.join(os.path.dirname(__file__), '..', 'raw', 'local')
KX = 0.88  # cos(28.6°)

SEEDS = [
  # Old Delhi & Central
  ('Chandni Chowk', 'W', 'CHANDNI CHOWK'), ('Daryaganj', 'W', 'DARYAGANJ'), ('Jama Masjid', 'W', 'JAMA MASJID'), ('Sadar Bazar', 'W', 'IDGAH ROAD'),
  ('Kashmere Gate', 'W', 'KASHMERE GATE'), ('Civil Lines', 'O', 'Civil Lines'), ('Paharganj', 'W', 'PAHAR GANJ'),
  ('Karol Bagh', 'W', 'KAROL BAGH'), ('Rajinder Nagar', 'W', 'RAJENDER NAGAR'), ('Patel Nagar', 'W', 'EAST PATEL NAGAR'),
  ('Connaught Place', 'W', 'NDMC CHARGE 1'), ('Rashtrapati Bhavan', 'W', 'NDMC CHARGE 3'), ('India Gate', 'W', 'NDMC CHARGE 4'), ('Khan Market', 'W', 'NDMC CHARGE 5'),
  ('Chanakyapuri', 'W', 'NDMC CHARGE 9'), ('Lodhi Road', 'W', 'NDMC CHARGE 6'), ('Sarojini Nagar', 'W', 'NDMC CHARGE 8'), ('Nizamuddin', 'W', 'NIZAMUDDIN'), ('Kamla Nagar', 'W', 'KAMLA NAGAR'),
  # South
  ('Hauz Khas', 'W', 'HAUZ KHAS'), ('Safdarjung Enclave', 'W', 'SAFDARJANG ENCLAVE'), ('R. K. Puram', 'W', 'R. K. PURAM'),
  ('Munirka', 'W', 'MUNIRKA'), ('Vasant Vihar', 'W', 'VASANT VIHAR'), ('Vasant Kunj', 'W', 'VASANTKUNJ'),
  ('Malviya Nagar', 'W', 'MALVIYA NAGAR'), ('Saket', 'O', 'Saket'), ('Mehrauli', 'W', 'MEHRAULI'), ('Chhatarpur', 'W', 'CHHATARPUR'),
  ('Sangam Vihar', 'W', 'SANGAM VIHAR'), ('Greater Kailash', 'W', 'GREATER KAILASH-I'), ('Lajpat Nagar', 'W', 'LAJPAT NAGAR'),
  ('Defence Colony', 'W', 'ANDREWSGANJ'), ('Kalkaji', 'W', 'KALKAJI'), ('Okhla', 'W', 'OKHLA'),
  ('Jamia Nagar', 'W', 'ZAKIR NAGAR'), ('Sarita Vihar', 'W', 'SARITA VIHAR'), ('Badarpur', 'W', 'BADAR PUR'),
  ('Tughlakabad', 'W', 'TUGHLAKABAD'), ('Chittaranjan Park', 'W', 'CHITRANJAN PARK'), ('Ambedkar Nagar', 'W', 'AMBEDKAR NAGAR'),
  ('Deoli', 'W', 'DEOLI'), ('Aya Nagar', 'W', 'AYA NAGAR'), ('Jaitpur', 'W', 'JAITPUR'),
  # South West / West
  ('Delhi Cantonment', 'W', 'DELHI CANTT CHARGE 2'), ('IGI Airport', 'W', 'DELHI CANTT CHARGE 6'), ('Mahipalpur', 'W', 'MAHIPALPUR'),
  ('Kapashera', 'W', 'KAPASHERA'), ('Bijwasan', 'W', 'BIJWASAN'), ('Dwarka', 'W', 'MATIALA'),
  ('Palam', 'W', 'PALAM'), ('Najafgarh', 'W', 'NAJAFGARH'), ('Chhawla', 'W', 'CHHAWLA'), ('Dichaon Kalan', 'W', 'DICHAON KALAN'),
  ('Uttam Nagar', 'W', 'UTTAM NAGAR'), ('Janakpuri', 'W', 'JANAK PURI SOUTH'), ('Vikaspuri', 'W', 'VIKAS PURI'),
  ('Tilak Nagar', 'W', 'TILAK NAGAR'), ('Rajouri Garden', 'W', 'RAJOURI GARDEN'), ('Kirti Nagar', 'W', 'KIRTI NAGAR'),
  ('Moti Nagar', 'W', 'MOTI NAGAR'), ('Naraina', 'W', 'NARAINA'), ('Punjabi Bagh', 'W', 'PUNJABI BAGH'), ('Paschim Vihar', 'W', 'PASCHIM VIHAR SOUTH'),
  ('Nangloi', 'W', 'NANGLOI JAT WEST'), ('Mundka', 'W', 'MUNDAKA'), ('Hari Nagar', 'W', 'HARI NAGAR'), ('Sagarpur', 'W', 'SAGARPUR'),
  # North West / North
  ('Rohini', 'W', 'ROHINI CENTRAL'), ('Rithala', 'W', 'RITHALA'), ('Pitampura', 'W', 'PITAMPURA SOUTH'), ('Shalimar Bagh', 'W', 'SHALIMAR BAGH NORTH'),
  ('Ashok Vihar', 'W', 'ASHOK VIHAR'), ('Netaji Subhash Place', 'W', 'SHAKUR PUR'), ('Wazirpur', 'W', 'WAJIRPUR'), ('Shastri Nagar', 'W', 'SHASTRI NAGAR'),
  ('Inderlok', 'W', 'INDER LOK COLONY'), ('Azadpur', 'O', 'Azadpur'), ('Model Town', 'W', 'MODEL TOWN'), ('Mukherjee Nagar', 'W', 'MUKHERJEE NAGAR'),
  ('Jahangirpuri', 'W', 'JAHANGIRPURI-I'), ('Burari', 'W', 'BURARI'), ('Timarpur', 'W', 'TIMAR PUR'), ('Mangolpuri', 'W', 'MANGOLPURI'),
  ('Sultanpuri', 'W', 'SULTANPURI  EAST'), ('Kirari', 'W', 'KIRARI SULEMAN NAGAR'), ('Kanjhawala', 'W', 'KARALA'), ('Bawana', 'W', 'BAWANA'),
  ('Narela', 'W', 'NARELA'), ('Alipur', 'W', 'ALIPUR'), ('Samaypur Badli', 'W', 'SAMAYPUR BADLI'), ('Mukundpur', 'W', 'MUKUND PUR'),
  # East / North East
  ('Shahdara', 'W', 'SHAHDARA'), ('Laxmi Nagar', 'W', 'LAXMI NAGAR'), ('Preet Vihar', 'W', 'PREET VIHAR'), ('Mayur Vihar', 'W', 'MAYUR VIHAR PHASE-I'),
  ('Patparganj', 'W', 'PATPARGANJ'), ('Kondli', 'W', 'KONDLI'), ('Trilokpuri', 'W', 'TRILOK PURI'), ('Anand Vihar', 'W', 'ANAND VIHAR'),
  ('Vivek Vihar', 'W', 'VIVEK VIHAR'), ('Dilshad Garden', 'W', 'DILSHAD GARDEN'), ('Gandhi Nagar', 'W', 'GANDHI NAGAR'),
  ('Krishna Nagar', 'W', 'KRISHNA  NAGAR'), ('Geeta Colony', 'W', 'GEETA COLONY'), ('Seelampur', 'W', 'ZAFFRABAD'), ('Yamuna Vihar', 'W', 'YAMUNA VIHAR'),
  ('Bhajanpura', 'W', 'BHAJANPURA'), ('Karawal Nagar', 'W', 'KARAWAL NAGAR EAST'), ('Mustafabad', 'W', 'MUSTAFABAD'), ('Gokulpuri', 'W', 'GOKALPUR'),
  ('Nand Nagri', 'W', 'NAND NAGRI'), ('Sonia Vihar', 'W', 'SONIA VIHAR'), ('Khajuri Khas', 'W', 'KHAJOORI KHAS'),
]
# wards placed by hand into the area they are commonly counted in (otherwise: nearest seed)
FORCE = {'KAKRAULA': 'Dwarka', 'HASTSAL': 'Uttam Nagar', 'MOHAN GARDEN': 'Uttam Nagar', 'NDMC CHARGE 2': 'Connaught Place',
         'NDMC CHARGE 7': 'Sarojini Nagar', 'GOVIND PURI': 'Kalkaji'}

def ward_groups():
    wf = [f for f in json.load(open(os.path.join(RAW, 'delhi_wards.geojson')))['features']]
    wards = []
    for i, f in enumerate(wf):
        g = shape(f['geometry']).buffer(0)
        if g.is_empty: continue
        n = re.sub(r'\s+', ' ', (f['properties'].get('Ward_Name') or '').strip())
        wards.append({'i': i, 'name': n, 'raw': (f['properties'].get('Ward_Name') or '').strip(), 'g': g, 'pt': g.representative_point()})
    osm = {}
    for e in json.load(open(os.path.join(RAW, 'osm_delhi_places.json')))['elements']:
        n = e['tags'].get('name:en') or e['tags'].get('name')
        if not n: continue
        sub = e['tags'].get('station') == 'subway' or e['tags'].get('railway') == 'station'
        if n not in osm or sub: osm[n] = Point(e['lon'], e['lat'])
    byname = {w['raw']: w for w in wards}
    seeds, fixed = {}, {}
    for disp, kind, ref in SEEDS:
        if kind == 'W':
            w = byname[ref]; seeds[disp] = w['pt']; fixed[w['i']] = disp
        else:
            seeds[disp] = osm[ref]
    near = lambda p: min(seeds, key=lambda n: ((seeds[n].x - p.x) * KX) ** 2 + (seeds[n].y - p.y) ** 2)
    grp, river = {}, []
    for w in wards:
        if not w['raw']: river.append(w); continue
        k = fixed.get(w['i']) or FORCE.get(w['raw']) or (('Delhi Cantonment' if w['raw'].startswith('DELHI CANTT') else None)) or near(w['pt'])
        if w['raw'] in FORCE: fixed[w['i']] = k
        grp.setdefault(k, []).append(w)
    # contiguity: a ward that touches none of its group's other wards moves to the neighbouring group it shares most border with
    for _ in range(3):
        for k in list(grp):
            ws = grp[k]
            if len(ws) < 2: continue
            u = unary_union([w['g'] for w in ws]).buffer(0.0003)
            parts = sorted(getattr(u, 'geoms', [u]), key=lambda q: -q.area)
            for q in parts[1:]:
                for w in [w for w in ws if q.contains(w['pt'])]:
                    if w['i'] in fixed: continue
                    best, bv = None, 0
                    for k2, ws2 in grp.items():
                        if k2 == k: continue
                        v = w['g'].buffer(0.0004).intersection(unary_union([x['g'] for x in ws2])).area
                        if v > bv: best, bv = k2, v
                    if best: grp[k].remove(w); grp[best].append(w)
    # the unnamed ward (the Yamuna river belt) is cut into ~1 km strips, each given to the area it borders most
    from shapely.geometry import box
    for w in river:
        x0, y0, x1, y1 = w['g'].bounds
        y = y0
        while y < y1:
            for q in getattr(w['g'].intersection(box(x0 - 0.01, y, x1 + 0.01, y + 0.009)), 'geoms', [w['g'].intersection(box(x0 - 0.01, y, x1 + 0.01, y + 0.009))]):
                if q.is_empty or q.geom_type not in ('Polygon', 'MultiPolygon'): continue
                best = max(grp, key=lambda k: q.buffer(0.0005).intersection(unary_union([x['g'] for x in grp[k]])).area)
                grp[best].append({'i': -1, 'name': '(Yamuna)', 'raw': '', 'g': q, 'pt': q.representative_point()})
            y += 0.009
    return {k: v for k, v in grp.items() if v}

if __name__ == '__main__':
    gs = ward_groups()
    print(len(gs), 'areas')
    for k, ws in sorted(gs.items(), key=lambda x: x[0]):
        print(f"{k:22s} {round(unary_union([w['g'] for w in ws]).area*111.32*97.8,1):7}km²  " + ', '.join(w['name'].title() for w in ws))
