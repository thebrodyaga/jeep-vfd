"""PPTC treated as a fixed resistance only for the initial pulse, no thermal model."""
import sys
sys.dont_write_bytecode=True
import calc
def faults():
    for u in (10,12,14.55,15.5):
        for rptc in (1.4,4.4):
            r=9.4+rptc
            i=(u-.7)/r
            yield [u,rptc,r,i,i*i*4.7,r*.0517]
def tests():
    for row in calc.sweep():
        yield row[:10]+row[11:]
calc.write('pptc-faults','J1 Rptc Rtotal initial_A W_each drop_51m7_V',faults())
for c in [135,330,423]:
    print(c,'nF ramp mA incl 50mA load + 1.7mA',2.33e-6*25.2/(c*1e-9)*150e-6*1000+51.7)
print('ms at 13.73V nominal 470nF',13.73*470e-9/(1.98e-6*24.6)*1e3)
for calc.rf in [1.4,4.4]:
    # corner/minR modes in calc.sweep ignore fuse resistance, kept as a sensitivity check.
    data=list(tests())
    print(calc.rf,'VBB max with PPTC',max(a[7] for a in data if a[3]>10),'step error',max(abs(a[7]-b[7]) for a,b in zip(data[::2],data[1::2])))
    calc.write('pptc-'+str(calc.rf),'case mode step Rtotal Cin load_A window_us VBBpk IF2pk I2t J_each',data)
