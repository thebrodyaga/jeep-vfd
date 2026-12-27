import csv
p=list(csv.DictReader(open('pulses.csv')))
assert len(p)==108
for a,b in zip(p[::2],p[1::2]):
    assert (a['case'],a['mode'],a['step'],b['step'])==(b['case'],b['mode'],'1','0.5')
for f in ('ratio_pct','VBBpk','IF2pk'):
    print(f, 'step difference',max(abs(float(a[f])-float(b[f])) for a,b in zip(p[::2],p[1::2])))
    print('peak',max((float(z[f]),z['case'],z['mode']) for z in p))
r=2*4.7*.99
c=5.17e-6
u=15.5
j=c*u*u/(2*r)
print('Cin RC only, peak A, tau us, A^2s, percent of typical, mJ each:',u/r,r*c*1e6,j,100*j/.0029,1000*j*r/2)
print('Ramp with load, mA:',1000*(2.33e-6*25.2/135e-9*150e-6+.050+.0017))
print('At 0.50 A, W each (+1%):', .50**2*4.7*1.01)
