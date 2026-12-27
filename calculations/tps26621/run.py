"""Screening model only. Run from this folder, uses ../surge ngspice functions and source profiles."""
import sys, csv, math, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path('../surge').resolve()))
from simulate import command, vector, cases
cases['peak24']=(24.,.005,.2,2.)
cases['ramp']=(24.,.05,.2,2.)
cases['edge']=(38.9,.5e-6,.001,0.) # forced voltage at J1, independent of D1
def threshold(vref,e=.001,sgn=1):
    r=12100*(1+sgn*e)
    return vref*(1+r/(1000*(1-sgn*e)))+sgn*1e-7*r
hi=threshold(1.23,.0035)
def run(case,R=4.7,lim=.152,delay=4.84,vt=15.72,load=.01,cap=100,esr=.25,wire=.2,
        ron=.478,ci=1,co=1,vd=.70,m=1,warm=False,start=14.4,trace=False,mode='ref',pre=False,longtail=False):
    peak,tr,td,ri=cases[case]
    slow=tr>.001
    # Only first cut-off and peak. Stop before any restart. td denotes time to 10%.
    stop=tr+(.0002 if slow else 75e-6 if case=="edge" else 700e-6 if td>.0001 else 1200e-6)
    if slow:
        stop=min(stop, tr*(7.0/(peak-start))+.0008)
    if case=='soft': stop=tr+.0002
    dt=(.8e-6 if case=='ramp' else .28e-6 if slow else .03e-6)*m
    if case in ('short','mild'): dt=.06e-6*m
    if longtail:
        assert case in ('short','mild')
        stop=.006
        dt=.33e-6*m
    rb=R if pre else 0
    ra=R-rb
    src=f'0 {start} '+' '.join(f'{tr+td*i/400:.11g} {start+(peak-start)*10**(-i/400):.10g}' for i in range(1+min(2400,max(0,math.ceil(400*(stop-tr)/td)))))
    if longtail:
        src+=f' {tr+7*td} {start}'
    # Integrator time pin: 1 V/us, latch until end of run on first rising edge.
    # Gate is ramped open over 20 ns. The two modes use instantaneous CL or no CL.
    cir=f"""* Jeep VFD single positive edge, fixed D1 piecewise linear, F1 conducts
Vsrc src 0 pwl({src})
Rs src nx {ri+.0556}
Lh nx ign 1u
Bt ign 0 I=max((v(ign)-{32.07 if warm else 28.1})/0.06352941,0)
Bd2 ign buck I=max((v(ign)-v(buck)-0.4)/0.04,0)
Rcap1 buck c1 .25
C1 c1 0 100u
C34 buck 0 3u
Roff2 ign buck 10meg
Ibuck buck 0 0.35
Bd3 ign vi I=max((v(ign)-v(vi)-{vd})/{rb+.06},0)
Roff3 ign vi 10meg
Cin vi 0 {ci}u
Rdiv vi 0 13.1k
Iq vi 0 .000343
Rleak vi out 100meg
.nodeset v(vi)=13 v(out)=12.99 v(vfd)=12.9 v(vbb)=12.9 v(tm)=0
Btimer 0 tm I=(time>0 ? (max(v(vi)-{vt},v(tm)-.1)>0 ? 1 : 0) : 0)
Ctm tm 0 1u
Rtm tm 0 1g
Bpass vi out I=min(1,max(0,({delay}-v(tm))/.02))*max(0,min({lim},(v(vi)-v(out))/{ron}))
Cout out 0 {co}u
Riso out vfd {max(.0001,ra)}
Rcap2 vfd c2 {esr}
C2 c2 0 {cap}u
Rwire vfd wire .10
Lwire wire vbb {wire}u
C101103 vbb 0 .2u
Bclock vbb 0 I={load}*min(1,max(v(vbb)/5,0))
.options method=gear reltol=1e-5 abstol=1e-10 vntol=1e-7 itl4=200
.save time v(ign) v(vi) v(out) v(vfd) v(c2) v(vbb) v(tm)
.tran {dt} {stop} 0 {dt}
.end
"""
    if case=='edge':
        cir=cir[:cir.index('Rs src')].replace('Vsrc src','Vsrc ign')+cir[cir.index('Bd3 ign'):]
    with tempfile.TemporaryDirectory(dir='.') as tmp:
        p=Path(tmp)/'model.cir';p.write_text(cir)
        command('source '+str(p));command('run')
        t,j,x,y,d,c,u,b=[vector(s) for s in ('time','ign','vi','out','vfd','c2','vbb','tm')]
        command('destroy all');command('remcirc')
    assert t[-1]>.999*stop and b[0]<1e-6,(case,mode,t[-1],stop,b[0])
    assert abs(u[0]-(x[0]-load*(ron+ra+.1)))<.001
    cut=next((k for k,v in enumerate(b) if v>=delay),None)
    cross=next((k for k,v in enumerate(x) if v>=vt),None)
    fil=[max(0,min(lim,(a-o)/ron))*max(0,min(1,(delay-v)/.02)) for a,o,v in zip(x,y,b)]
    if cut:
        err=((t[cut]-t[cross])*1e6-delay)
        assert abs(err)<2.1*dt*1e6+.1,(case,mode,err,dt,t[cross],t[cut])
    if trace:
        pk=u.index(max(u))
        with open(f'trace-{case}-{mode}.csv','w') as f:
            w=csv.writer(f);w.writerow('us J1 IN OUT C2_node C2_stored VBB Ipass'.split())
            for k in range(len(t)):
                if k%max(1,len(t)//900)==0 or k in [cut,cross,pk]:
                    w.writerow([round(v,7) for v in (t[k]*1e6,j[k],x[k],y[k],d[k],c[k],u[k],fil[k])])
    return [case,mode,R,lim,delay,vt,load,cap,esr,wire,ron,ci,co,vd,m,int(warm),start,u[0],max(j),max(x),max(y),max(d),max(c),max(u),max(fil),
            t[cross]*1e6 if cross else '',t[cut]*1e6 if cut else '',u[cut] if cut else '',max(u)-max(c),x[0],int(pre),t[-1]*1e6,t[u.index(max(u))]*1e6,u[-1]]
headers='case mode R lim_A delay_us trip load_A C2_uF ESR wire_uH Ron Cin_uF Cout_uF VD3 step warm start VBB0 J1pk INpk OUTpk C2nodepk C2storedpk VBBpk Ipasspk tCross_us tCut_us VBBcut pkDifference IN0 pre window_us tPeak_us end_VBB'.split()
def sweep(names=None):
    for name in (names or cases):
        for label,params in [
            ('CL',{}),('pass',dict(lim=100)),('bareCL',dict(R=0,co=1)),('bare',dict(R=0,co=1,lim=100)),
            ('CL50',dict(load=.05)),('pass50',dict(load=.05,lim=100)),
            ('late10',dict(lim=100,delay=10)),('late20',dict(lim=100,delay=20)),
            ('cornCL',dict(lim=.159,delay=10)),('corn10',dict(lim=100,delay=10)),
            ('corn20',dict(lim=100,delay=20)),('corn10bare',dict(lim=100,delay=10,R=0,co=1)),
            ('corn10R4',dict(lim=100,delay=10,R=4.7)),
            ('corn10co1',dict(lim=100,delay=10,co=1)),
            ('corn10Cbig',dict(lim=100,delay=10,ci=4.7,co=15)),
            ('corn10low',dict(lim=100,delay=10,cap=120,esr=.05,wire=.05,ci=4.7,co=15)),
            ('cold',dict(load=.05,cap=80,vd=1.1,esr=.8,wire=1,ron=.8,vt=threshold(1.18,.0035,-1),delay=10,lim=.145))]:
            opt={'start':14.55 if name=='edge' else 14.4,'pre':True,'R':10,'co':10}
            if label.startswith('corn'):
                opt.update(start=(15.5 if name=='edge' else 15.5+(cases[name][3]+.0556)*.357),
                         vt=hi,load=.005,cap=80,esr=.8,wire=1,ron=.25,ci=1,co=6,vd=.5,warm=True)
            cfg={**opt,**params}
            record=(name in ('short','ld80','clip35','ramp','edge') and label in ('CL','pass'))
            yield run(name,mode=label,trace=record,**cfg)
            if label in ('pass','CL','corn10'):
                yield run(name,mode=label,m=.5,**cfg)
        if name not in ('ramp','edge'):
            for label,lc in [('jeepCL',.152),('jeepPass',100)]:
                yield run(name,R=10,pre=True,co=10,lim=lc,start=14.55+(cases[name][3]+.0556)*.362,mode=label)
if __name__=='__main__':
    with open('tps.csv','w') as f:
        w=csv.writer(f);w.writerow(headers)
        for row in sweep():
            assert len(row)==len(headers)
            w.writerow([round(v,7) if isinstance(v,float) else v for v in row]);f.flush()
