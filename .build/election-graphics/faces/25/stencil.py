from PIL import Image, ImageFilter, ImageDraw, ImageMath, ImageChops
H=1100
HEAD={
'dutton':[(62,480),(60,400),(62,330),(70,290),(62,262),(48,232),(39,200),(42,178),(58,176),(60,140),(72,110),(98,60),(135,36),(175,29),(215,34),(252,56),(280,92),(292,135),(292,192),(302,196),(302,212),(292,240),(284,262),(276,300),(258,335),(238,362),(236,400),(246,480)],
'albo':[(112,580),(112,500),(108,460),(92,415),(80,378),(62,352),(44,318),(34,285),(38,270),(50,268),(48,215),(54,150),(74,105),(110,70),(160,45),(210,37),(260,46),(305,80),(345,105),(372,140),(383,190),(384,248),(391,253),(393,275),(388,315),(376,350),(364,366),(360,410),(356,440),(366,500),(372,580)]}
FACE={
'dutton':[(0,0),(340,0),(340,480),(0,480)],
'albo':[(66,262),(62,200),(72,150),(90,118),(130,104),(200,96),(262,94),(310,104),(334,140),(348,190),(356,246),(400,240),(400,580),(20,580),(20,262)]}
P={
'dutton':dict(mix=(.35,.5,.15),s=1.2,b=30,p=1.5,ft=124,ht=124,spots=[(102,190,182,246,110),(204,192,286,252,110)]),
'albo':dict(mix=(.4,.5,.1),s=1.5,b=34,p=1.5,ft=96,ht=143,hp=2.2,hb=18,hs=1.2,spots=[(86,268,176,342,80),(212,262,304,334,80)])}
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
    mean=150 if n=='dutton' else 125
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
    for n in('dutton','albo'):
        o,h=go(n); s=.8; sh.paste(o.resize((int(o.width*s),int(o.height*s))),(x,50),h.resize((int(o.width*s),int(o.height*s)))); x+=int(o.width*s)-10
    sh.save('sheet.png')
