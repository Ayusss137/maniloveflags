import json,urllib.request,urllib.error,urllib.parse,time,sys
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'FlagAtlasBuilder/1.0 (educational; contact: none)'}
def get(ids,props='claims|sitelinks',extra=''):
    url='https://www.wikidata.org/w/api.php?'+urllib.parse.urlencode({'action':'wbgetentities','ids':'|'.join(ids),'props':props,'format':'json','sitefilter':'enwiki','languages':'en'})
    for i in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60)).get('entities',{})
        except urllib.error.HTTPError as e:
            ra=int(e.headers.get('Retry-After') or 0); print('retry',e.code,ra,file=sys.stderr,flush=True); time.sleep(max(ra,10+i*15))
        except Exception as e: print('retry',e,file=sys.stderr); time.sleep(10)
    return {}
def tval(q):
    v=q.get('datavalue',{}).get('value')
    if isinstance(v,dict) and 'time' in v: return v['time'][1:11].replace('-00','-01'), v['precision']
    return None
def slim(e):
    out={'id':e.get('id')}
    cl=e.get('claims',{})
    flags=[]
    for c in cl.get('P41',[]):
        if c['rank']=='deprecated': continue
        v=c['mainsnak'].get('datavalue',{}).get('value')
        if not v: continue
        qs=c.get('qualifiers',{})
        f={'file':v,'rank':c['rank']}
        if 'P580' in qs: f['start']=tval(qs['P580'][0])
        if 'P582' in qs: f['end']=tval(qs['P582'][0])
        if 'P5102' in qs: f['nature']=[q.get('datavalue',{}).get('value',{}).get('id') for q in qs['P5102']]
        if 'P3831' in qs: f['role']=[q.get('datavalue',{}).get('value',{}).get('id') for q in qs['P3831']]
        flags.append(f)
    out['flags']=flags
    caps=[c['mainsnak'].get('datavalue',{}).get('value',{}).get('id') for c in cl.get('P36',[]) if c['rank']!='deprecated' and not c.get('qualifiers',{}).get('P582')]
    out['capitals']=[x for x in caps if x]
    pops=[]
    for c in cl.get('P1082',[]):
        if c['rank']=='deprecated': continue
        v=c['mainsnak'].get('datavalue',{}).get('value',{})
        t=c.get('qualifiers',{}).get('P585')
        pops.append((c['rank']=='preferred', tval(t[0])[0] if t and tval(t[0]) else '', float(v.get('amount','0')) if v else 0))
    if pops:
        p=sorted(pops)[-1]; out['population']=int(p[2]); out['population_date']=p[1]
    fi=[c['mainsnak'].get('datavalue',{}).get('value',{}).get('id') for c in cl.get('P163',[]) if c['rank']!='deprecated']
    out['flagItems']=[x for x in fi if x]
    sl=e.get('sitelinks',{}).get('enwiki')
    if sl: out['enwiki']=sl['title']
    return out
def run(ids,path):
    ids=sorted(set(i for i in ids if i))
    chunks=[ids[i:i+50] for i in range(0,len(ids),50)]
    res={}
    for n,ch in enumerate(chunks):
        ents=get(ch)
        for k,e in ents.items():
            if 'missing' not in e: res[k]=slim(e)
        print(path,n+1,'/',len(chunks),flush=True); time.sleep(1.5)
    json.dump(res,open(path,'w'))
    print(path,len(res))
if __name__=='__main__':
    a0=json.load(open('raw/ne_admin0_50m.geojson'))
    run([f['properties']['WIKIDATAID'] for f in a0['features']],'raw/wd_admin0.json')
    a1=json.load(open('raw/admin1.geojson'))
    run([f['properties']['wikidataid'] for f in a1['features']],'raw/wd_admin1.json')
