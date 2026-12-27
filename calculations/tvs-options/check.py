import csv
def read(f):
    with open(f) as h:
        return [{k:s if k in ['case','mode','D1_model','local_model','curve','D1model'] else (float(s) if s else None) for k,s in row.items()} for row in csv.DictReader(h)]
r=read('results.csv')
pairs=[(a,b) for a,b in zip(r,r[1:]) if b['step']==.5]
assert len(r)==277 and len(pairs)==30
for a,b in pairs:
    assert all(a[k]==b[k] for k in list(a)[:5])
reference=read('../surge/scenarios.csv')+read('../surge/glass.csv')
for a,b in pairs:
    if a['mode']=='base':
        assert any(x['case']==a['case'] and abs(b['VBBpk']-x['VBBpk'])<1e-4 for x in reference)
print('OK',len(r),'runs, paired',len(pairs),'base peak matches prior results.')
for k in ['VBBpk','D1_J','local_J','Rextra_J','D1_A','local_W']:
    print('step delta',k,round(max(abs(a[k]-b[k]) for a,b in pairs),7))
for name in ('short','clip35','ld80','ld101','hard'):
    for mode in ('A','B18'):
        group=[a for a in r if a['case']==name and a['mode']==mode]
        v=[a['VBBpk'] for a in group]
        print(name,mode,'min,max VBB and max local W, R W',*[round(x,3) for x in (min(v),max(v),max(a['local_W'] for a in group),max(a['R_W'] for a in group))])
# Explicit DC conditions at J1. Excludes the additional voltage drop in the cable / contacts.
with open('dc.csv','w') as f:
    w=csv.writer(f);w.writerow('J1 Vd3 load_mA R VBB grid4mA PR_W Plocal_W'.split())
    for v in (10,12,14.55,15.5,18,24):
        for vd in (.5,.7,1.1):
            for i in (.005,.01,.03,.05):
                for r0 in (10,15,18,22,27,33):
                    z=(24.4-17.6)/61.5
                    iz=max(0,(v-vd-17.6-i*r0)/(r0+z))
                    out=v-vd-r0*(i+iz)
                    w.writerow([round(x,6) for x in (v,vd,i*1000,r0,out,out-.8,r0*(i+iz)**2,out*iz)])
