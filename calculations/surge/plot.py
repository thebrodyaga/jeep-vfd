import csv
from pathlib import Path
pts=[list(map(float,row)) for row in list(csv.reader(open('ld80.csv')))[1:]]
a=['<svg xmlns="http://www.w3.org/2000/svg" width="940" height="490" viewBox="0 0 940 490" font-family="Arial,sans-serif"><rect width="940" height="490" fill="#fff"/>']
def label(x,y,t,c='#172940',size=16,align='start',w=400):
 a.append(f'<text x="{x}" y="{y}" fill="{c}" font-size="{size}" text-anchor="{align}" font-weight="{w}">{t}</text>')
def line(x,y,b,z,c,width=1,dash=''):
 a.append(f'<path d="M{x} {y} L{b} {z}" stroke="{c}" stroke-width="{width}" stroke-dasharray="{dash or "none"}"/>')
X=lambda t:70+2.32*t
Y=lambda v:400-(v-10)*13
label(28,36,'Сколько времени держится напряжение на питании часов',size=24,w=700)
label(28,64,'Модель 80 В, 2 Ом, спад до 10 % за 200 мс. C2 = 100 мкФ, нагрузка 10 мА.',size=17)
blue='#006886';rust='#b44418'
for y,x,col,desc in [(98,30,blue,'F1 проводит весь импульс'),(98,370,rust,'Пример отключения F1 через 22,5 мс')]:
 line(x,y-5,x+37,y-5,col,4);label(x+47,y,desc,col,16)
for i in [10,15,20,25,30]:
 line(X(0),Y(i),X(350),Y(i),'#d4dee5');label(59,Y(i)+5,str(i)+' В',align='end')
for t in range(0,351,50):
 line(X(t),Y(10),X(t),Y(30),'#e1e6eb');label(X(t),424,str(t),align='middle')
label(912,424,'мс',align='middle')
a.append('<polyline points="'+' '.join('%.2f,%.2f'%(X(t),Y(u)) for t,v,g,u,i in pts if t<=350)+'" stroke="'+blue+'" fill="none" stroke-width="3.5"/>')
line(X(22.5),Y(28.57),X(208.2),Y(10),rust,3.5)
label(84,128,'28,9 В через 5,1 мс',blue,16,w=700)
label(X(166),Y(15)-8,'158 мс',rust,16)
label(X(306),Y(15)-9,'307 мс',blue,16)
label(28,466,'15 В — ориентир для сравнения. Момент отключения F1 и допустимое напряжение стекла неизвестны.',size=15)
Path('surge.svg').write_text('\n'.join(a+['</svg>']))
