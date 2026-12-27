"""Read only the saved KiCad fills in the D1/J1 region. Run from this directory."""
import re, math, json, sys
from pathlib import Path
from PIL import Image,ImageDraw
s=Path('../../hardware/main/jeep-main.kicad_pcb').read_text()
j=json.loads(Path('../inputs/main.json').read_text())
scale=int(sys.argv[1]) if len(sys.argv)>1 else 20
W,H=27*scale,21*scale
def X(x):return (x-108)*scale
def Y(y):return (y-115)*scale
def pos(x,y):return int(X(x)),int(Y(y))
g=[Image.new('L',(W,H)) for _ in range(4)]
for z in s.split('\n\t(zone\n')[1:]:
 z=z.split('\n\t)')[0]
 if not ('(net "GND")' in z or 'IGN_F' in z):continue
 k=3 if 'IGN_F' in z else ['F.Cu','In1.Cu','B.Cu'].index(re.search(r'\(layer "([^"]+)"',z)[1])
 for q in z.split('(filled_polygon')[1:]:
  pts=[(X(float(x)),Y(float(y))) for x,y in re.findall(r'\(xy ([.\d]+) ([.\d]+)\)',q)]
  rows=[[] for _ in range(H)]
  for (x,y),(a,b) in zip(pts,pts[1:]+pts[:1]):
   for r in range(max(0,math.ceil(min(y,b)-.5)),min(H,math.ceil(max(y,b)-.5))):
    rows[r].append(x+(r+.5-y)*(a-x)/(b-y))
  draw=ImageDraw.Draw(g[k])
  for r,rr in enumerate(rows):
   rr.sort()
   for m,n in zip(rr[::2],rr[1::2]):
    l,h=math.ceil(m-.5),math.ceil(n-.5)-1
    if l<=h:draw.line((l,r,h,r),1)
def disk(i,x,y,d,c):
 for u in range(max(0,int(X(x-d/2))),min(W,int(X(x+d/2))+1)):
  for v in range(max(0,int(Y(y-d/2))),min(H,int(Y(y+d/2))+1)):
   if (u+.5-X(x))**2+(v+.5-Y(y))**2<(d*scale/2)**2:g[i].putpixel((u,v),c)
for n,l,w,x,y,a,b in j['tr']:
 if n=='GND' or 'IGN_F' in n:
  k=3 if 'IGN_F' in n else 0
  if l=='F.Cu':ImageDraw.Draw(g[k]).line((pos(x,y),pos(a,b)),1,round(w*scale))
for i in range(4):
 a=128.1
 if i==0 or i==3:
  x,y,w,h=(115.8,125.55,9.8,10.7) if i==0 else (125.125,125.55,2.15,2.6)
  ImageDraw.Draw(g[i]).rectangle((pos(x-w/2,y-h/2),pos(x+w/2-.001,y+h/2-.001)),3)
 b=121.1 if i==3 else 124.1
 if i==3:ImageDraw.Draw(g[i]).rounded_rectangle((pos(a-1.01,b-.75),pos(a+1.009,b+.749)),.2*scale,1)
 else:
  disk(i,a-.26,b,1.5,1);disk(i,a+.26,b,1.5,1)
  ImageDraw.Draw(g[i]).rectangle((pos(a-.26,b-.75),pos(a+.259,b+.749)),1)
 disk(i,a,b,1.18,2);disk(i,a,b,1.02,0)
vias=[]
for net,x,y,w,d in j['vi']:
 if net=='GND' and 108.3<x<134.7 and 115.3<y<135.7:
  vias.append((x,y))
  for i in range(3):
   disk(i,x,y,w,1);disk(i,x,y,d,0)
print(W,H,scale,len(vias))
with open('masks.bin','wb') as f:
 f.write(('%d %d %d %d\n'%(W,H,scale,len(vias))).encode())
 for x,y in vias:f.write(('%f %f\n'%(X(x),Y(y))).encode())
 for im in g:f.write(im.tobytes())
out=Image.new('RGB',(W,H*2+2))
for k,c in [(0,(41,160,148)),(3,(241,153,71)),(1,(64,131,213))]:
 out.paste(c,(0,0 if k!=1 else H+2,W,H if k!=1 else H*2+2),g[k].point(lambda a:255 if a else 0))
out.save('copper.png')
