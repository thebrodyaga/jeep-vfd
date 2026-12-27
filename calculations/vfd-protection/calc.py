"""Модель входа LT3012. Запуск из этого каталога. Зависит от ../surge/simulate.py."""
import sys, csv, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0, str(Path('../surge').resolve()))
from simulate import command, vector, cases
vout=1.24*(1+8.06)+30e-9*8060
def run(case,curve='ref',cin=4.7,load=.01,ts=1,ig=.003):
    cesr,cap,rf,d3=.25,100,.0556,.70
    io=load+1.24e-3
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
Bd3 ign vfd I=max((v(ign)-v(vfd)-{d3})/(4.7+0.06),0)
Rcap2 vfd c2 .03
C2 c2 0 {cin}u
Ildo vfd 0 {io+ig}
.options method=gear reltol=1e-5 abstol=1e-10 vntol=1e-7 itl4=200
.save time v(src) v(ign) v(buck) v(c2) v(vfd) i(vsrc)
.tran {dt} {tstop} 0 {dt}
.end
"""
    with tempfile.TemporaryDirectory(dir='.') as t:
        p=Path(t)/'model.cir';p.write_text(net); command('source '+str(p))
        command('run')
        t,vs,a,b,c,d,fi=[vector(s) for s in ('time','src','ign','buck','c2','vfd','vsrc#branch')]
        assert t[-1]>.999*tstop,(case,curve,t[-1],tstop)
        command('destroy all');command('remcirc')
    # vfd is now the LDO input. Dissipation IF output regulated, no dynamic LDO model.
    def excess(power):
        return sum((t[k]-t[k-1])*(max(power[k]-power[0],0)+max(power[k-1]-power[0],0))/2
                   for k in range(1,len(t)))
    current=[max((x-y-d3)/4.76,0) for x,y in zip(a,d)]
    rpower=[4.7*i*i for i in current]
    p=[max(x-vout,0)*io+x*ig for x in d]
    return [case,curve,cin,round(1000*load),ts,peak,ri,max(a),max(d),max(current),
            max(rpower),1000*excess(rpower),max(p),excess(p),min(d)]

def sweep():
    for case in cases:
        for load in [.01,.03,.05]:
            for cin in [1,4.7,5.64]:
                yield run(case,cin=cin,load=load)
            for curve in ['low','warm','high']:
                if case=='hard' and curve=='high':continue
                yield run(case,curve=curve,load=load)
            yield run(case,load=load,ts=.5)
def write(name,fields,rows):
    with open(name+'.csv','w') as f:
        w=csv.writer(f); w.writerow(fields.split())
        for a in rows:
            w.writerow([round(i,9) if isinstance(i,float) else i for i in a])
def steady():
    for load in [.01,.03,.05]:
        io=load+.00124
        for ign in (10,12,12.6,14.4,15.5,18,24,30,38.9):
            for vf,vd,ig in [(.7,.25 if io<=.05 else .4,.003),(1.1,.42 if io<=.05 else .62,.003),(.7,.62,.018)]:
                vin=ign-vf-4.7*(io+ig)
                out=min(vout,vin-vd)
                p=(vin-out)*io+vin*ig
                yield [int(1000*load),ign,vf,vd,ig,vin,out,out-.8,p,85+62*p]
if __name__=='__main__':
    write('steady','load_mA IGN_F D3 dropout Ig_A Vin Vout grid4mA P_W TJ85_62',steady())
    write('results','case curve Cin_uF load_mA step source_V Ri IGNpk VINpk D3pk_A Rpk_W Rextra_mJ Ppk_W Pextra_J VINmin',sweep())
