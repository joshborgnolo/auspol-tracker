from PIL import Image, ImageFilter, ImageDraw, ImageMath, ImageChops
H=1100
HEAD={
'taylor':[(100,740),(92,640),(90,560),(92,472),(70,440),(54,390),(52,335),(66,310),(80,308),(78,240),(84,180),(110,125),(150,80),(205,54),(280,46),(350,56),(420,86),(470,130),(498,180),(510,235),(500,290),(488,350),(480,400),(474,480),(455,550),(425,610),(390,655),(372,690),(366,740)],
'albo':[(96,440),(94,380),(88,325),(78,292),(62,288),(48,265),(36,232),(36,214),(48,209),(50,170),(48,130),(58,95),(80,65),(112,46),(150,37),(190,41),(225,58),(255,82),(276,105),(288,140),(290,196),(302,202),(303,225),(294,262),(282,284),(276,310),(268,350),(272,440)],
'hanson':[(200,840),(200,720),(202,640),(185,612),(160,614),(142,595),(138,575),(112,520),(92,480),(88,440),(92,424),(90,370),(98,280),(112,210),(150,140),(210,90),(280,60),(350,46),(430,54),(500,78),(560,125),(600,190),(630,270),(628,320),(604,375),(588,400),(592,470),(590,540),(570,610),(552,680),(525,735),(490,765),(492,840)]}
FACE={
'taylor':[(110,350),(135,320),(158,260),(172,205),(215,182),(260,180),(300,200),(350,214),(420,208),(462,204),(476,250),(480,340),(520,340),(520,740),(30,740),(30,300)],
'albo':[(60,205),(62,160),(72,115),(100,90),(150,80),(200,80),(240,95),(262,125),(276,165),(284,196),(320,196),(320,440),(20,440),(20,205)],
'hanson':[(214,500),(222,420),(240,330),(275,280),(330,255),(395,225),(440,205),(490,235),(540,300),(580,365),(604,392),(720,420),(720,840),(60,840),(60,420),(150,440)]}
P={
'taylor':dict(mix=(.6,.35,.05),s=1.4,b=26,p=1.5,ft=84,ht=128,hp=1.2,spots=[(190,345,310,415,52),(370,360,470,415,52),(215,480,425,560,71)]),
'albo':dict(mix=(.45,.5,.05),s=1.2,b=30,p=1.5,ft=80,ht=170,hp=2.6,hb=16,hs=1.0,spots=[(108,176,170,234,62),(200,172,268,232,62)]),
'hanson':dict(mix=(.3,.5,.2),s=1.8,b=40,p=1.3,ft=88,ht=88)}
def spline(p,n=10):
    out=[]; N=len(p)
    for i in range(N):
        a,b,c,d=p[i-1],p[i],p[(i+1)%N],p[(i+2)%N]
        for j in range(n):
            t=j/n
            out.append(tuple(.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3) for q in(0,1)))
    return out
def go(n,**o):
    p={**P[n],**o}
    im=Image.open(n+'.png').convert('RGB'); k=H/im.height; W=round(im.width*k)
    im=im.resize((W,H),Image.LANCZOS)
    r,g,b=im.split(); m=p['mix']
    L=im.convert('L',(m[0],m[1],m[2],0))
    def poly(pts,bl):
        q=Image.new('L',(W,H),0); ImageDraw.Draw(q).polygon([(x*k,y*k) for x,y in spline(pts)],fill=255); return q.filter(ImageFilter.GaussianBlur(bl)).point(lambda v:255 if v>127 else 0)
    head=poly(HEAD[n],7); face=poly(FACE[n],7)
    # neutral fill outside the head so the backdrop does not bias local contrast
    mean=120
    L=Image.composite(L,Image.new('L',(W,H),mean),head)
    a=L.filter(ImageFilter.GaussianBlur(p['s']*k/1.6)); c=L.filter(ImageFilter.GaussianBlur(p['b']*k/1.6))
    pp=p['p']
    v=Image.frombytes('L',(W,H),bytes(max(0,min(255,int(x*(1+pp)-y*pp))) for x,y in zip(a.tobytes(),c.tobytes())))
    f=v.point(lambda x:255 if x>p['ft'] else 0); h=None
    hc=L.filter(ImageFilter.GaussianBlur(p.get('hb',p['b'])*k/1.6)); ha=L.filter(ImageFilter.GaussianBlur(p.get('hs',p['s'])*k/1.6)); hp=p.get('hp',pp)
    h=Image.frombytes('L',(W,H),bytes(255 if x*(1+hp)-y*hp>p['ht'] else 0 for x,y in zip(ha.tobytes(),hc.tobytes())))
    for (x0,y0,x1,y1,t) in p.get('spots',[]):
        e=v.point(lambda x:255 if x>t else 0); q=Image.new('L',(W,H),0); ImageDraw.Draw(q).ellipse((x0*k,y0*k,x1*k,y1*k),fill=255); f=Image.composite(e,f,q)
    out=Image.composite(f,h,face).filter(ImageFilter.GaussianBlur(5)).point(lambda x:max(0,min(255,(x-127)*5+127)))
    return out,head
if __name__=='__main__':
    sh=Image.new('L',(2100,1100),150); x=0
    for n in('taylor','albo','hanson'):
        o,h=go(n); s=.8; sh.paste(o.resize((int(o.width*s),int(o.height*s))),(x,50),h.resize((int(o.width*s),int(o.height*s)))); x+=int(o.width*s)-10
    sh.save('sheet.png')
