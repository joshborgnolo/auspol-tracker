import sys
from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageChops
from stencil import go, D
from lines import A
Y=sys.argv[1]
P={'46':(None,'ch46'),'54':('me54','ev54'),'58':('me58','ev58'),'63':('me63','ca63'),'74':('sn74',None),'83':('fr83',None),'90':(None,'hk90'),'93':('he93',None),'96':('ho96','ke96'),'01':(None,'bx01'),'04':(None,'la04'),'07':('ho07',None)}[Y]
src=open('compose.py').read(); a=src.index("def despeck"); exec(src[a:src.index("def head")])
F=__import__('os').environ.get('ELECTION_FONTS',__import__('os').path.expanduser('~/Library/Fonts/')); W,HH=2400,2520; C=Image.new('L',(W,HH),255); G=ImageDraw.Draw(C); L,R,T,B=90,2310,80,2440; top=T+400
def fit(ch,font,box):
    f=ImageFont.truetype(F+font,1500); b=f.getbbox(ch); t=Image.new('L',(b[2]-b[0]+4,b[3]-b[1]+4),0); ImageDraw.Draw(t).text((2-b[0],2-b[1]),ch,font=f,fill=255); t=t.crop(t.getbbox())
    x0,y0,x1,y1=box; C.paste(0,(x0,y0),t.resize((x1-x0,y1-y0),Image.LANCZOS))
fit('ELECTION','HelveticaNeueLTStd-BlkCn.otf',(L,T,R,T+370))
one=Y.find('1'); xs=((L+34,L+1105),(L+1130,R-34)) if one<0 else ((L+70,L+800),(L+880,R-34)) if one==0 else ((L+34,L+1345),(L+1410,R-75))
for ch,(x0,x1) in zip(Y,xs): fit(ch,'HelveticaNeueLTStd-BlkEx.otf',(x0,top+34,x1,top+1330))
def curve(p,n=16):
    if len(p)<3: return [tuple(p[0][q]+(p[1][q]-p[0][q])*t/40 for q in(0,1)) for t in range(41)]
    cl=p[0]==p[-1]; q=[p[-2]]+p+[p[1]] if cl else [p[0]]+p+[p[-1]]; o=[]
    for i in range(1,len(q)-2):
        a,b,c,d=q[i-1:i+3]
        for j in range(n+1):
            t=j/n; o.append(tuple(.5*(2*b[z]+(c[z]-a[z])*t+(2*a[z]-5*b[z]+4*c[z]-d[z])*t*t+(3*b[z]-a[z]-3*c[z]+d[z])*t**3) for z in(0,1)))
    return o
for n,cx in zip(P,(630,1755)):
    if not n: continue
    o,ln=A[n]; im,m=go(n,**o); im=despeck(im,900); k=1100/Image.open(n+'.png').height; dd=ImageDraw.Draw(im)
    chin=D[n][0]; hd=[p for p in D[n][3] if p[1]<=chin]; x0,x1=min(p[0] for p in hd)*k,max(p[0] for p in hd)*k; y0=min(p[1] for p in hd)*k
    sc=min(900/(x1-x0),1060/(chin*k-y0))
    for w,*pts in ln:
        if w==-1: dd.polygon([(x*k,y*k) for x,y in curve(list(pts))],fill=255); continue
        c=curve(list(pts)); r=abs(w)/2*1.25/sc; ink=255 if w<0 else 0
        if w==0: dd.polygon([(x*k,y*k) for x,y in c],fill=0); continue
        for (ax,ay),(bx,by) in zip(c,c[1:]):
            for i in range(9):
                x=(ax+(bx-ax)*i/8)*k; y=(ay+(by-ay)*i/8)*k; dd.ellipse((x-r,y-r,x+r,y+r),fill=ink)
    s=(int(im.width*sc),int(im.height*sc)); im=im.resize(s,Image.LANCZOS); m=m.resize(s,Image.LANCZOS).filter(ImageFilter.GaussianBlur(9)).point(lambda v:max(0,min(255,(v-127)*8+127)))
    pad=60; M=Image.new('L',(s[0]+120,s[1]+120),0); M.paste(m,(pad,pad)); I=Image.new('L',M.size,255); I.paste(im,(pad,pad))
    x=int(cx-(x0+x1)/2*sc-pad); y=int(1318-y0*sc-pad)
    C.paste(255,(x,y),M.filter(ImageFilter.GaussianBlur(17)).point(lambda v:max(0,min(255,(v-40)*14))))
    inner=M.filter(ImageFilter.GaussianBlur(16)).point(lambda v:max(0,min(255,(v-205)*12)))
    I=ImageChops.multiply(I,inner.point(lambda v:v)); C.paste(I,(x,y),M)
G.rectangle((0,B+1,W,HH),fill=255); G.rectangle((0,top,L-1,HH),fill=255); G.rectangle((R+1,top,W,HH),fill=255); G.rectangle((L,top,R,B),outline=0,width=30)
C=C.filter(ImageFilter.GaussianBlur(2)).point(lambda v:max(0,min(255,(v-127)*4+127))); C=despeck(C,1100)
OLD=Image.open('../../masters/election-%s.png'%Y).convert('L')
if not P[0]: C.paste(OLD.crop((0,0,1192,HH)),(0,0))
if not P[1]: C.paste(OLD.crop((1192,0,W,HH)),(1192,0))
C.save(f'art{Y}.png'); C.resize((1200,1260),Image.LANCZOS).save(f'view{Y}.png')
