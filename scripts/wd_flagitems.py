import json,urllib.request,urllib.parse,urllib.error,time
UA={'User-Agent':'FlagAtlasBuilder/1.0 (educational)'}
ids=sorted({i for v in json.load(open('raw/wd_admin0.json')).values() for i in v.get('flagItems',[])})
out={}
for i in range(0,len(ids),50):
    url='https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode({'action':'wbgetentities','ids':'|'.join(ids[i:i+50]),'props':'claims','format':'json'})
    for t in range(8):
        try: d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); break
        except urllib.error.HTTPError as e: print('429',flush=True); time.sleep(int(e.headers.get('Retry-After') or 0) or 20+t*10)
    for k,e in d.get('entities',{}).items():
        for c in e.get('claims',{}).get('P571',[]):
            v=c['mainsnak'].get('datavalue',{}).get('value')
            if v and c['rank']!='deprecated' and v['precision']>=9: out[k]=v['time'][1:11].replace('-00','-01'); break
    print(i,flush=True); time.sleep(3)
json.dump(out,open('raw/wd_flagitems.json','w')); print('done',len(out))
