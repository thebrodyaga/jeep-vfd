"""Check exposure of VBB for the existing D1, no additional regulator. Run here."""
import sys, csv
sys.dont_write_bytecode=True
import simulate as s

s.cases['peak24']=(24.,.005,.2,2.)
def rows():
    for case in ['peak24','clip35','mild','ld80']:
        for load in [.005,.01,.03,.05]:
            for curve in ['ref','low','high','warm']:
                a,b=[dict(zip(s.fields,s.run(case,curve=curve,load=load,ts=q))) for q in (1,.5)]
                assert abs(a['VBBpk']-b['VBBpk'])<.01
                assert abs(a['over25_ms']-b['over25_ms'])<.25
                yield [case,curve,round(load*1000),*[round(b[k],5) for k in
                   ('IGNpk','D1_A','VBBpk','over15_ms','over20_ms','over25_ms','F1_A2s')]]
if __name__=='__main__':
    result=list(rows())
    with open('glass.csv','w') as f:
        w=csv.writer(f)
        w.writerow('case D1model load_mA IGNpk D1_A VBBpk over15_ms over20_ms over25_ms F1_A2s'.split())
        w.writerows(result)
    for r in result:
        if r[1]=='ref': print(*r)
    for i in [5,7,8]:
        v=[r[i] for r in result if r[0]=='clip35']
        print(i,min(v), max(v))
