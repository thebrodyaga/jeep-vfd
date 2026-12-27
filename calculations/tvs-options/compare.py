"""Run from this folder. Uses original surge circuit functions and profiles."""
import sys, csv, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path('../surge').resolve()))
from simulate import command, vector, cases
cases['peak24']=(24.,.005,.2,2.)
# VR: min/nom/max breakdown, max clamping at IPP, IPP, temperature coefficient in %/K.
ratings={24:(26.7,28.1,29.5,38.9,170,.087),16:(17.8,18.8,19.7,26.,254,.081),
         15:(16.7,17.6,18.5,24.4,61.5,.088)}
def curve(v,corner):
    lo,mid,hi,cl,ip,tc=ratings[v]
    threshold={'ref':mid,'low':lo,'high':hi,'warm':hi*(1+.01*tc*100),
               'cold':lo*(1-.01*tc*65),'steep':hi}[corner]
    return threshold,(cl-mid)/ip*(3 if corner=='steep' else 1)
def run(case,mode,load=.01,c1='ref',c4='ref',ts=1,cap=100,cesr=.25,lwire=.2,d3=.70):
    peak,tr,td,ri=cases[case]
    rf=.0556
    R=0 if mode in ('base','A') else float(mode[1:])
    v1,r1=curve(16 if mode=='A' else 24,c1)
    v4,r4=curve(15,c4)
    b4=f'Blocal vfd 0 I=max((v(vfd)-{v4})/{r4},0)' if R else ''
    tstop=td*2+tr
    src='0 14.4 '+' '.join(f'{tr+td*i/400:.10g} {14.4+(peak-14.4)*10**(-i/400):.10g}' for i in range(801))
    # I(V) = piecewise affine scenario, no thermal feedback
    dt=min(td/2200,tr/20)*ts
    net=f"""* Jeep VFD, F1 modelled conductive, nominal TVS intact
Vsrc src 0 pwl({src})
Rs src n1 {ri}
Rf n1 n2 {rf}
Lh n2 ign 1u
Bt ign 0 I=max((v(ign)-{v1})/{r1},0)
{b4}
Bd2 ign buck I=max((v(ign)-v(buck)-0.4)/0.04,0)
Rcap1 buck c1 {cesr}
C1 c1 0 {cap}u
C34 buck 0 3u
Roff2 ign buck 10meg
Roff3 ign vfd 10meg
Ibuck buck 0 0.35
Bd3 ign vfd I=max((v(ign)-v(vfd)-{d3})/{R+.06},0)
Rcap2 vfd c2 {cesr}
C2 c2 0 {cap}u
Rwire vfd wire 0.10
Lwire wire vbb {lwire}u
C101103 vbb 0 0.2u
Iclock vbb 0 {load}
.options method=gear reltol=1e-5 abstol=1e-10 vntol=1e-7 itl4=200
.save time v(src) v(ign) v(buck) v(c2) v(vfd) v(vbb) i(vsrc)
.tran {dt} {tstop} 0 {dt}
.end
"""
    with tempfile.TemporaryDirectory(dir='.') as t:
        p=Path(t)/'model.cir';p.write_text(net); command('source '+str(p))
        command('run')
        t,vs,a,b,c,d,u,fi=[vector(s) for s in ('time','src','ign','buck','c2','vfd','vbb','vsrc#branch')]
        assert t[-1]>.999*tstop,(case,curve,t[-1],tstop)
        command('destroy all');command('remcirc')
    def integral(arr):
        return sum((x+y)*(b-a)/2 for x,y,a,b in zip(arr,arr[1:],t,t[1:]))
    def duration(arr,threshold):
        return sum(y-x for x,y,v in zip(t,t[1:],arr[1:]) if v>threshold)*1000
    it=[max((x-v1)/r1,0) for x in a]
    il=[max((x-v4)/r4,0) if R else 0 for x in d]
    di=[max((x-y-d3)/(R+.06),0) for x,y in zip(a,d)]
    p1=[x*y for x,y in zip(a,it)]
    p4=[x*y for x,y in zip(d,il)]
    pr=[R*i*i for i in di]
    # Conservative D4 rectangular pulse screen using typical Zth curve, not SOA guarantee
    return [case,mode,round(load*1000),c1,c4,ts,cap,cesr,lwire,d3,max(a),max(u),
      duration(u,16.5),max(it),max(p1),integral(p1),max(di),max(il),max(p4),integral(p4),
      duration(il,.001),max(pr),integral([max(x-pr[0],0) for x in pr]),
      max([v for x,v in zip(t,pr) if x>.005] or [0]),duration(pr,3),
      integral([i*i for i in fi]),max(b)]
def sweep():
    for name in cases:
        for mode in ('base','A','B18'):
            for ts in (1,.5):
                yield run(name,mode,ts=ts)
            if mode=='base':continue
            for load in (.005,.03,.05):
                yield run(name,mode,load)
            for c in ('low','high','warm','steep','cold'):
                yield run(name,mode,c1=c,c4=c)
            if mode=='B18':
                yield run(name,mode,.005,'warm','low',d3=.5)
                yield run(name,mode,.005,'steep','low',d3=.5)
            if name in ('short','medium','mild'):
                for esr,cap,wire in ((.8,80,1.),(.05,120,.05)):
                    yield run(name,mode,cesr=esr,cap=cap,lwire=wire)
        if name in ('clip35','ld80','ld101','hard','short'):
            for mode in ('B10','B15','B22','B27','B33'):
                yield run(name,mode)
fields='case mode load_mA D1_model local_model step cap_uF ESR L_uH D3_V J1pk VBBpk over16_5_ms D1_A D1_W D1_J D3_A local_A local_W local_J local_ms R_W Rextra_J Rafter5ms_W Rover3W_ms F1_A2s buck_V'.split()
if __name__=='__main__':
    with open('results.csv','w') as f:
        w=csv.writer(f);w.writerow(fields)
        for a in sweep():
            assert len(fields)==len(a)
            w.writerow([round(v,7) if isinstance(v,float) else v for v in a]);f.flush()
