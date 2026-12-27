"""Use the previous TPS26621 screening model read-only. Run in this folder."""
import sys, csv
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path('../tps26621').resolve()))
import run as tps
# Read the same sampled NGSpice nodes as the original script.
vectors={}
get=tps.vector
def record(name):
    data=get(name)
    if name in ('time','ign','vi'): vectors[name]=data
    return data
tps.vector=record
rf=.355
rs=4.7
melting=.0029
def pulse(case,mode,step,**p):
    result=tps.run(case,mode=mode,pre=True,m=step,**p)
    v=dict(zip(tps.headers,result))
    i=[max((a-b-p.get('vd',.70))/(v['R']+.06),0) for a,b in zip(vectors['ign'],vectors['vi'])]
    time=vectors['time']
    integral=sum((x*x+y*y)*.5*(b-a) for a,b,x,y in zip(time,time[1:],i,i[1:]))
    return [case,mode,step,v['R'],v['Cin_uF'],v['load_A'],v['window_us'],v['VBBpk'],max(i),integral,100*integral/melting,rs*integral]
def sweep():
    for case in ('short','medium','clip35','ld80','ld101','hard','mild','peak24','edge'):
        for mode in ['CL','pass','slow','late','corner','minR']:
            p=dict(R=rf+2*rs,ci=4.7,co=10,lim=.152 if mode=='CL' else 100,start=14.55 if case=='edge' else 14.55+(tps.cases[case][3]+.0556)*.362)
            if mode in ('slow','late','corner','minR'):
                p.update(start=15.5 if case=='edge' else 15.5+(tps.cases[case][3]+.0556)*.357,vd=.5,delay=20,vt=tps.hi,ron=.25,warm=True,cap=80,esr=.8,wire=1,load=.005,co=6)
                p['ci']=1 if mode in ('slow','minR') else 5.17
                if mode in ('corner','minR'):p['R']=2*rs*.99
            if case in ('short','mild'):p['longtail']=True
            for step in [1,.5]:
                yield pulse(case,mode,step,**p)
def steady():
    for vin in (10,12,14.55,15.5):
        for failure in [0,5,10,20,30,50,100]:
            i=(vin-.7)/(rf+2*rs+failure)
            yield [vin,failure,i,i/.2,i*i*rs,i*i*failure,melting/i**2*1e3 if 7<=i/.2<=9 else '']
def write(name,titles,rows):
    with open(name+'.csv','w') as f:
        w=csv.writer(f);w.writerow(titles.split())
        for row in rows:w.writerow([round(k,9) if isinstance(k,float) else k for k in row]);f.flush()
if __name__=='__main__':
    write('faults','J1 Rfault I_A multiple W_each W_fault estimate_melting_ms_near_8In',steady())
    write('pulses','case mode step Rtotal Cin load_A window_us VBBpk IF2pk I2t ratio_pct J_each',sweep())
