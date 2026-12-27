import csv
def read(f):
    with open(f) as g:
        return [{k:(v if k in ('case','mode') or v=='' else float(v)) for k,v in a.items()} for a in csv.DictReader(g)]
r=read('tps.csv')
extra=read('tail.csv')
assert len(r)==260 and len(extra)==22
def key(a): return a['case'],a['mode']
pairs=[(a,b) for a,b in zip(r,r[1:]) if b['step']==.5]
assert len(pairs)==36 and all(key(a)==key(b) for a,b in pairs)
print('Step check, pairs:',len(pairs),'max VBB difference:',max(abs(a['VBBpk']-b['VBBpk']) for a,b in pairs))
print('Tail peak at end of window:',[key(a) for a in extra if a['tPeak_us']==a['window_us']])
print('End peaks:',[key(a) for a in r if a['tPeak_us']==a['window_us']])
d={key(a):a for a in r if a['step']==1}
for a in extra:
    x=d[key(a)]
    if a['VBBpk']>x['VBBpk']+.001:
        print('Extended',*key(a),x['VBBpk'],a['VBBpk'])
        d[key(a)]=a
modes=['CL','pass','bare','jeepCL','jeepPass','cornCL','corn10','corn20','corn10bare']
with open('peaks.csv','w') as f:
    w=csv.writer(f); w.writerow(['case']+modes)
    for c in dict.fromkeys(a['case'] for a in r):
        row=[c]+[round(d[c,m]['VBBpk'],3) if (c,m) in d else '' for m in modes]
        print(*row)
        w.writerow(row)
