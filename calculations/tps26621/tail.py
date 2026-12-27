"""Check later peaks in untripped 50 us events while the other input cap discharges."""
import sys,csv
sys.dont_write_bytecode=True
import run as s
with open('tail.csv','w') as f:
    w=csv.writer(f); w.writerow(s.headers)
    for case in ('short','mild'):
        for label in ('CL','pass','pass50','corn10','corn10low','corn20','jeepCL','jeepPass','CL50','cold','bare'):
            cfg=dict(R=10,pre=True,co=10,longtail=True,lim=100 if label in ('pass','pass50','jeepPass','bare') or label.startswith('corn') else .152)
            if label.startswith('jeep'):cfg.update(start=14.55+2.0556*.362)
            if label.endswith('50'):cfg.update(load=.05)
            if label.startswith('corn'):
                cfg.update(start=15.5+2.0556*.357,vt=s.hi,load=.005,cap=80,esr=.8,wire=1,ron=.25,ci=1,co=6,vd=.5,warm=True,delay=20 if label=='corn20' else 10)
            if label=='corn10low':cfg.update(cap=120,esr=.05,wire=.05,ci=4.7,co=15)
            if label=='cold':cfg.update(load=.05,cap=80,vd=1.1,esr=.8,wire=1,ron=.8,vt=s.threshold(1.18,.0035,-1),delay=10,lim=.145)
            if label=='bare':cfg.update(R=0,co=1)
            w.writerow([round(v,7) if isinstance(v,float) else v for v in s.run(case,mode=label,**cfg)])
            f.flush()
