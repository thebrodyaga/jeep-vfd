"""Parametric transient screening, not a certified ISO test. Python stdlib + ngspice shared library."""
import csv, ctypes as ct, math, os, sys, tempfile
from pathlib import Path
lib=ct.CDLL(os.getenv("SPICE_LIB","/Applications/KiCad/KiCad.app/Contents/Frameworks/libngspice.0.dylib"))
class Vec(ct.Structure):
    _fields_=[("name",ct.c_char_p),("type",ct.c_int),("flags",ct.c_short),("real",ct.POINTER(ct.c_double)),("cx",ct.c_void_p),("length",ct.c_int)]
lib.ngGet_Vec_Info.restype=ct.POINTER(Vec)
@ct.CFUNCTYPE(ct.c_int,ct.c_char_p,ct.c_int,ct.c_void_p)
def msg(s,*_):
    if b'stderr' in s or b'ngspice-' in s:print(s.decode(),file=sys.stderr)
    return 0
lib.ngSpice_Init(msg,None,None,None,None,None,None)
def command(s):
    assert lib.ngSpice_Command(s.encode())==0,s
def vector(s):
    a=lib.ngGet_Vec_Info(s.encode()).contents
    return a.real[:a.length]
# Case: source peak V (absolute), rise seconds, time to 10% of excursion after crest, source ohms
cases={'short':(126.4,1e-6,50e-6,2),'medium':(80.,10e-6,1e-3,2),
       'clip35':(35.,.005,.2,2),'ld80':(80.,.005,.2,2),
       'ld101':(101.,.005,.4,2),'lab125':(101.,.005,.4,1.25),
       'hard':(101.,.005,.4,.5),'soft':(80.,.005,.04,4),'mild':(60.,1e-6,50e-6,2)}
def run(case,curve='ref',cesr=.25,cap=100,lwire=.2,load=.01,rf=.0556,d3=.70,ts=1):
    peak,tr,td,ri=cases[case]
    # PWL t0: 14.4 V, exponential tail via 400 points per decade in amplitude.
    tstop=td*2+tr
    src='0 14.4 '+' '.join(f'{tr+td*i/400:.10g} {14.4+(peak-14.4)*10**(-i/400):.10g}' for i in range(801))
    # I(V) = piecewise affine scenario, no thermal feedback
    points={'ref':[(28.1,0),(38.9,170)],'low':[(26.7,0),(35.2,170)],
        'high':[(29.,0),(32.4,10),(34.8,20),(36.6,30),(37.9,40),(38.9,50)],
        'warm':[(32.07,0),(42.87,170)]}[curve]
    prev=0;parts=[]
    for (v,i),(vv,ii) in zip(points,points[1:]):
        slope=(ii-i)/(vv-v)
        parts.append(f'({slope-prev:.9g})*max(v(ign)-{v},0)')
        prev=slope
    clamp='+'.join(parts)
    dt=min(td/2200,tr/20)*ts
    net=f"""* Jeep VFD, F1 modelled conductive, nominal TVS intact
Vsrc src 0 pwl({src})
Rs src n1 {ri}
Rf n1 n2 {rf}
Lh n2 ign 1u
Bt ign 0 I={clamp}
Bd2 ign buck I=max((v(ign)-v(buck)-0.4)/0.04,0)
Rcap1 buck c1 {cesr}
C1 c1 0 {cap}u
C34 buck 0 3u
Roff2 ign buck 10meg
Roff3 ign vfd 10meg
Ibuck buck 0 0.35
Bd3 ign vfd I=max((v(ign)-v(vfd)-{d3})/0.06,0)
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
    et=ef=ed=j=pt=it=di=0.;mark=None;peaku=0.;last=(0,)*3
    for k,now in enumerate(t):
        h=now-t[k-1] if k else 0
        curr=0;prev=0
        for (v,i),(vv,ii) in zip(points,points[1:]):
            slope=(ii-i)/(vv-v)
            curr+=(slope-prev)*max(a[k]-v,0)
            prev=slope
        p=curr*a[k];it=max(it,curr);pt=max(pt,p)
        d3i=max((a[k]-d[k]-d3)/.06,0);di=max(di,d3i)
        et+=h*(last[0]+p)/2;ef+=h*(last[1]+fi[k]**2)/2
        ed+=h*(last[2]+d3i**2)/2;last=(p,fi[k]**2,d3i**2)
        peaku=max(peaku,u[k])
        if ef>=9 and mark is None:mark=[now*1e3,et,peaku,vs[k]]
    def above(v):
        return round(1000*sum(t[k]-t[k-1] for k in range(1,len(t)) if u[k]>v),5)
    if case=="ld80" and (curve,cesr,cap,lwire,load,rf,d3,ts)==('ref',.25,100,.2,.01,.0556,.70,1):
        peak_i=u.index(max(u))
        with open('ld80.csv','w') as f:
            w=csv.writer(f);w.writerow(['ms','source','ign','vbb','ifuse'])
            for i in range(len(t)):
                if i%max(1,len(t)//1700)==0 or i==peak_i or i==len(t)-1:
                    w.writerow([round(n,6) for n in [t[i]*1000,vs[i],a[i],u[i],-fi[i]]])
    return [case,curve,cesr,cap,lwire,load,rf,d3,ts,peak,ri,u[0],max(a),max(d),max(c),max(u),u[-1],it,pt,et,di,ed,ef,*(mark or ['']*4),1000*t[u.index(max(u))],above(15.),above(20.),above(25.)]
fields='case curve ESR C_uF L_uH load_A Rf VD3 step peak_src Ri VBB0 IGNpk C2term C2stored VBBpk VBBend D1_A D1_W D1_J D3_A D3_A2s F1_A2s mark_ms mark_J mark_VBBpk mark_src VBBpeak_ms over15_ms over20_ms over25_ms'.split()
def sweep():
    for name in cases:
        yield run(name)
        yield run(name,ts=.5)
        for curve in ('low','warm','high'):
            if name=='hard' and curve=='high':continue
            yield run(name,curve)
    for name in ['short','medium','ld80','lab125']:
        for esr in (.05,.8):
            for cap in (80,120):
                for wire in (.05,1.):yield run(name,cesr=esr,cap=cap,lwire=wire)
        for f in (.005,.03):yield run(name,load=f)
        for d in (.5,1.):yield run(name,d3=d)
        yield run(name,rf=.15)
if __name__=='__main__':
    command('version')
    with open('scenarios.csv','w') as f:
        w=csv.writer(f);w.writerow(fields)
        for a in sweep():
            w.writerow([round(i,7) if isinstance(i,float) else i for i in a]);f.flush()
