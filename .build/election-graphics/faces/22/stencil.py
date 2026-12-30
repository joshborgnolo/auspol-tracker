from PIL import Image, ImageFilter, ImageDraw, ImageMath, ImageChops
H=1100
HEAD={
'morrison':[(150,760),(142,690),(132,620),(120,556),(96,546),(70,510),(44,455),(26,400),(30,380),(50,376),(34,310),(24,240),(32,175),(62,125),(110,88),(170,62),(240,48),(320,46),(385,62),(435,100),(472,160),(496,230),(510,295),(528,312),(534,350),(530,410),(518,470),(506,490),(504,550),(496,610),(500,690),(506,760)],
'albo':[(122,480),(116,440),(114,380),(100,338),(84,334),(62,300),(45,262),(46,244),(62,240),(57,190),(59,140),(68,100),(95,68),(140,40),(190,29),(235,33),(275,55),(312,85),(332,120),(344,170),(346,214),(364,216),(368,240),(355,285),(335,314),(326,350),(322,385),(326,480)]}
FACE={
'morrison':[(100,400),(92,330),(88,260),(84,200),(110,150),(170,125),(250,108),(330,102),(390,112),(435,160),(458,220),(480,290),(498,340),(540,300),(580,760),(0,760),(0,370)],
'albo':[(76,240),(74,170),(84,120),(130,98),(180,92),(240,82),(285,92),(312,130),(326,200),(332,222),(400,200),(400,480),(20,480),(20,240)]}
P={
'morrison':dict(mix=(.4,.5,.1),s=1.7,b=40,p=1.4,ft=72,ht=172,hp=3.0,hb=14,hs=1.5,spots=[(135,285,305,440,40),(325,262,485,405,40),(235,478,412,545,-1)]),
'albo':dict(mix=(.3,.5,.2),s=1.8,b=36,p=1.6,ft=90,ht=138)}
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
    mean=110 if n=='morrison' else 120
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
    for n in('morrison','albo'):
        o,h=go(n); s=.8; sh.paste(o.resize((int(o.width*s),int(o.height*s))),(x,50),h.resize((int(o.width*s),int(o.height*s)))); x+=int(o.width*s)-10
    sh.save('sheet.png')
