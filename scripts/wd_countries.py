import json,sys
sys.path.insert(0,'/home/user/flag-atlas/scripts')
from wd import sparql
q='''SELECT ?c ?iso3 ?flagItem ?flagItemLabel ?inception ?img WHERE {
 ?c wdt:P298 ?iso3 . ?c wdt:P31/wdt:P279* wd:Q6256 .
 OPTIONAL { ?c wdt:P163 ?flagItem . OPTIONAL { ?flagItem wdt:P571 ?inception } OPTIONAL {?flagItem wdt:P18 ?img} }
 SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}'''
r=sparql(q)
json.dump(r,open('/home/user/flag-atlas/raw/wd_countries.json','w'))
print(len(r))
