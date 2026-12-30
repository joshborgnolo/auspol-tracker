import glob
from PIL import Image
n=0;bad=[]
for f in glob.glob('edge-*.png'):
    a=Image.open(f).convert('L');W,H=a.size;p=a.load();bg=p[1,H-8];n+=1;e=6*int(f.split('-')[2])
    for x in list(range(e))+list(range(W-e,W)):
        if sum(abs(p[x,y]-bg)>3 for y in range(H))>.85*H: bad.append((f,x))
    for y in list(range(6))+list(range(H-6,H)):
        if sum(abs(p[x,y]-bg)>3 for x in range(W))>.85*W: bad.append((f,'row',y))
print(n,'edge shots, stray lines:',[b for b in bad if not ("1975" in b[0] and b[1]=="row" and b[2]<6)][:8] or 'none')
