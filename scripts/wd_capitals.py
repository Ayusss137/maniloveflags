import json,urllib.request,urllib.parse,urllib.error,time,sys
UA={'User-Agent':'FlagAtlasBuilder/1.0 (educational)'}
ids=set()
for f in ['raw/wd_admin0.json','raw/wd_admin1.json']:
    for v in json.load(open(f)).values(): ids.update(v.get('capitals',[])[:1])
ids=sorted(ids); out={}
for i in range(0,len(ids),50):
    ch=ids[i:i+50]
    url='https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode({'action':'wbgetentities','ids':'|'.join(ch),'props':'labels','languages':'en','format':'json'})
    for t in range(6):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)); break
        except urllib.error.HTTPError as e:
            print('429',flush=True); time.sleep(int(e.headers.get('Retry-After') or 0) or 20+t*10)
    else: continue
    for k,e in d.get('entities',{}).items():
        l=e.get('labels',{}).get('en',{}).get('value')
        if l: out[k]=l
    print(i//50+1,'/',len(ids)//50+1,flush=True); time.sleep(2)
json.dump(out,open('raw/wd_capitals.json','w')); print('done',len(out))
