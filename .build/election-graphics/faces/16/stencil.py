from PIL import Image, ImageFilter, ImageDraw, ImageMath, ImageChops
H=1100
HEAD={
'm19':[(120,812),(95,640),(92,540),(98,475),(82,440),(70,380),(68,310),(85,290),(105,290),(95,240),(105,175),(140,115),(190,72),(250,45),(320,38),(390,48),(450,75),(500,115),(540,165),(562,220),(562,290),(548,350),(562,385),(550,440),(528,470),(522,520),(500,580),(465,635),(420,685),(412,740),(415,812)],
't16':[(150,680),(158,600),(160,520),(140,470),(124,425),(105,415),(85,370),(64,320),(66,305),(85,303),(76,230),(82,160),(105,100),(150,50),(210,12),(280,3),(340,12),(395,60),(440,120),(458,190),(456,250),(454,270),(470,268),(474,285),(462,330),(440,385),(428,395),(425,440),(405,510),(410,600),(415,680)],
's16':[(140,760),(125,640),(122,540),(128,500),(100,440),(75,380),(55,320),(42,240),(48,170),(75,120),(120,75),(180,40),(250,25),(330,25),(410,38),(460,70),(492,115),(515,170),(524,230),(526,280),(538,300),(530,350),(516,390),(527,440),(520,490),(500,550),(490,590),(450,608),(410,620),(400,660),(410,760)],
's19':[(80,440),(72,350),(68,300),(75,265),(55,255),(38,220),(32,185),(42,175),(52,176),(38,140),(30,95),(45,65),(80,42),(130,30),(180,33),(225,50),(260,80),(280,115),(287,160),(283,210),(283,260),(272,310),(245,345),(228,370),(232,440)]}
FACE={
'm19':[(0,280),(110,300),(125,330),(170,300),(195,230),(195,165),(230,120),(290,100),(360,125),(430,115),(490,150),(530,200),(553,260),(548,350),(620,380),(620,812),(0,812)],
't16':[(0,300),(100,310),(102,240),(120,180),(125,120),(170,75),(230,50),(300,45),(370,80),(410,140),(428,200),(432,270),(520,265),(520,680),(0,680)],
's16':[(85,300),(130,290),(190,340),(205,365),(225,290),(290,255),(265,200),(245,150),(260,100),(330,80),(400,80),(460,95),(490,120),(580,200),(580,760),(0,760),(0,520),(125,500),(85,400)],
's19':[(0,170),(60,178),(85,195),(90,165),(110,150),(90,110),(105,80),(150,68),(210,68),(250,85),(275,120),(320,160),(320,440),(0,440)]}
P={
'm19':dict(mix=(.3,.5,.2),s=1.7,b=40,p=1.5,ft=105,ht=150,hp=2.5,hb=14,hs=1.5,mean=150),
't16':dict(mix=(.3,.5,.2),s=1.5,b=34,p=1.6,ft=105,ht=150,hp=2.5,hb=12,hs=1.4,mean=150),
's16':dict(mix=(.4,.5,.1),s=1.7,b=40,p=1.4,ft=72,ht=88,hp=1.8,hb=24,hs=3.6,mean=110),
's19':dict(mix=(.4,.5,.1),s=1.1,b=22,p=1.5,ft=88,ht=116,hp=2.0,hb=11,hs=1.7,mean=120)}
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
    mean=p['mean']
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
    sh=Image.new('L',(2100,740),150); x=0
    for n in HEAD:
        o,h=go(n); s=.62; z=(int(o.width*s),int(o.height*s)); sh.paste(o.resize(z),(x,30),h.resize(z)); x+=z[0]
    sh.save('sheet.png')
