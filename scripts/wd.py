import json,sys,urllib.request,urllib.parse,time
def sparql(q):
    url='https://query.wikidata.org/sparql?'+urllib.parse.urlencode({'query':q,'format':'json'})
    for i in range(4):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'FlagAtlasBuilder/1.0 (educational project)','Accept':'application/sparql-results+json'})
            return json.load(urllib.request.urlopen(req,timeout=120))['results']['bindings']
        except Exception as e:
            print('retry',e,file=sys.stderr); time.sleep(5)
    raise SystemExit('failed')
