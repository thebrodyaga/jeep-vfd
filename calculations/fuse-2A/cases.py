from math import expm1
from pathlib import Path
heat=[(float(a[1]),float(a[3])) for a in (l.split() for l in Path("heat.txt").read_text().splitlines()) if a[0]=="ms"]
print("I_A   t_s   I²t_A²s  Vf_V   Z_K/W   dT_D1_K     dT_Cu_K   via_adiabatic_K")
for i,t,v,z in [(2.7,600,.8,55),(4,5,1.8,4),(7,.5,1.8,.85),(12,.1,1.8,.38),(50,.0036,1.8,.105),(100,.0009,1.8,.065),(50,.0072,1.8,.13),(100,.0018,1.8,.085)]:
 dt,k=min(heat,key=lambda t0:abs(t0[0]-t*1000))
 short=abs(dt-t*1000)<.01
 via=0
 if short:via=expm1(.00393*1.724e-8*(.276*i/(3.14159*.30e-3*20e-6))**2*t/(8960*385))/.00393
 print(i,t,round(t*i*i,2),v,z,round(i*v*z,2),round(k*i*i,2) if short else '-',round(via,2) if short else '-')
print("Illustrative source 12.6 V, Vf=1.20 V, external R excludes F1 and PCB")
for r in (.05,.10,.17,.30,.50,1,2,4):
 i=(12.6-1.2)/(r+.0556+.001572)
 print(r, round(i,2),round(9/i**2*1000,3) if i>35 else '-')
