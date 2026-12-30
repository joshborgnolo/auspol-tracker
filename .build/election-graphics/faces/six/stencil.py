from PIL import Image, ImageFilter, ImageDraw
import sys
H=1100
# n: (chin y, face black share, hair black share, head outline, face outline)
from outlines6 import D
def spline(p,n=10):
    out=[]; N=len(p)
    for i in range(N):
        a,b,c,d=p[i-1],p[i],p[(i+1)%N],p[(i+2)%N]
        for j in range(n):
            t=j/n
            out.append(tuple(.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3) for q in(0,1)))
    return out
def cut(v,mask,share):
    h=v.histogram(mask); n=sum(h); t=0
    for i,c in enumerate(h):
        t+=c
        if t>=share*n: return i
    return 255
def go(n,fs=0,hs=0,s=3.0,b=62,p=1.5,**o):
    chin,f0,h0,HD,FC=D[n]; fs=fs or f0; hs=hs or h0
    im=Image.open(n+'.png').convert('RGB'); k=H/im.height; W=round(im.width*k)
    im=im.resize((W,H),Image.LANCZOS); L=im.convert('L',(.35,.5,.15,0))
    def poly(pts,bl):
        q=Image.new('L',(W,H),0); ImageDraw.Draw(q).polygon([(x*k,y*k) for x,y in spline(pts)],fill=255); return q.filter(ImageFilter.GaussianBlur(bl)).point(lambda v:255 if v>127 else 0)
    head=poly(HD,7); face=poly(FC,7)
    top=Image.new('L',(W,H),0); ImageDraw.Draw(top).rectangle((0,0,W,chin*k),fill=255)
    Z=Image.new('L',(W,H),0); fm=Image.composite(Image.composite(head,Z,face),Z,top); hm=Image.composite(Image.composite(Z,head,face),Z,top)
    fh=L.histogram(fm); mean=int(sum(i*c for i,c in enumerate(fh))/sum(fh))
    L=Image.composite(L,Image.new('L',(W,H),mean),head)
    g=lambda r:L.filter(ImageFilter.GaussianBlur(r)).tobytes()
    v=Image.frombytes('L',(W,H),bytes(max(0,min(255,int((x*(1+p)-y*p-mean)*.7+128))) for x,y in zip(g(s),g(b))))
    ft=cut(v,fm,fs); f=v.point(lambda x:255 if x>ft else 0)
    w=Image.frombytes('L',(W,H),bytes(max(0,min(255,int((x*2.4-y*1.4-mean)*.6+128))) for x,y in zip(g(4.5),g(36))))
    ht=cut(w,hm,hs); h=w.point(lambda x:255 if x>ht else 0)
    return Image.composite(f,h,face).filter(ImageFilter.GaussianBlur(5)).point(lambda x:max(0,min(255,(x-127)*5+127))),head
if __name__=='__main__':
    names=list(D); sh=Image.new('L',(2000,1120),150)
    for i,n in enumerate(names):
        o,h=go(n); z=(int(o.width*.33),int(o.height*.33)); sh.paste(o.resize(z,Image.LANCZOS),(i%8*250,i//8*560+30),h.resize(z))
        a=Image.open(n+'.png').convert('L'); a=a.resize((int(a.width*170/a.height),170)); sh.paste(a,(i%8*250+40,i//8*560+390))
    sh.save('sheet.png')
