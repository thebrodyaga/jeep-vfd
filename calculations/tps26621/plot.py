"""Zoom on a 5 ms rising edge. Same parameter set as jeepCL and jeepPass."""
import sys, csv
sys.dont_write_bytecode=True
from run import run
def data(mode,lim):
    run('ld80',R=10,pre=True,co=10,lim=lim,start=14.55+2.0556*.362,mode=mode,trace=True)
    with open('trace-ld80-'+mode+'.csv') as f:
        return [(float(a['us'])/1000,float(a['IN']),float(a['VBB'])) for a in csv.DictReader(f) if float(a['us'])<1251]
a,b=data('jeepCL',.152),data('jeepPass',100)
s=['<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="590" viewBox="0 0 1040 590">','<rect width="1040" height="590" rx="16" fill="#f8fafc"/>']
def label(x,y,msg,sz=16,color='#193549',weight=400,anchor='start'):
    s.append(f'<text x="{x}" y="{y}" font-family="Arial,sans-serif" font-size="{sz}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{msg}</text>')
def path(points,color,width=1,dash=''):
    p=' '.join(f'{x:.2f},{y:.2f}' for x,y in points)
    s.append(f'<polyline points="{p}" fill="none" stroke="{color}" stroke-width="{width}" stroke-dasharray="{dash or "none"}"/>')
def X(t):return 80+t*720
def Y(v):return 462-(v-13)*22.5
label(42,46,'Как отключается питание часов при выбросе 80 В',28,weight=700)
label(42,80,'Расчёт первых 1,25 мс из 5 мс подъёма  ·  J1 до выброса 14,55 В  ·  2 Ом  ·  нагрузка 10 мА',17)
for v in [13,14,16,18,20,22,24,26,28]:
    path([(80,Y(v)),(980,Y(v))],'#d1dce5')
    label(65,Y(v)+5,str(v),15,anchor='end')
label(36,99,'В',15)
for t in [0,.25,.5,.75,1,1.25]:
    path([(X(t),115),(X(t),462)],'#d1dce5')
    label(X(t),484,str(t).replace('.',','),15,anchor='middle')
label(982,508,'мс',15,anchor='end')
g,blue,gray='#008060','#1e55aa','#7b8999'
for vals,i,c,w in [(a,1,gray,2.2),(b,1,gray,2.2),(a,2,g,4),(b,2,blue,4)]:
    path([(X(row[0]),Y(row[i])) for row in vals],c,w)
path([(80,Y(15.72)),(980,Y(15.72))],'#b96b15',1.8,'6,5')
label(93,Y(15.72)-10,'Порог на IN 15,72 В',16,'#9e5610',600)
label(742,161,'Вход IN',16,gray,600)
for vals,c,txt,dy in [(a,g,'14,15 В',20),(b,blue,'15,50 В',-17)]:
    t,_,v=max(vals,key=lambda row:row[2])
    s.append(f'<circle cx="{X(t)}" cy="{Y(v)}" r="5" fill="{c}"/>')
    label(X(t)+9,Y(v)+dy,txt,17,c,700)
label(48,531,'Питание часов VBB',17,weight=700)
for x,c,txt in [(48,g,'При мгновенном ограничении тока 152 мА'),(518,blue,'Без ограничения тока до отключения')]:
    path([(x,555),(x+24,555)],c,4);label(x+35,561,txt,16,c,600)
s.append('</svg>')
open('cutoff.svg','w').write('\n'.join(s))
