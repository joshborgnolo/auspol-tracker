from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageChops
import json,sys
Y=sys.argv[1]
from stencil import go, spline
F=__import__('os').environ.get('ELECTION_FONTS',__import__('os').path.expanduser('~/Library/Fonts/'))
W,HH=2400,2520
C=Image.new('L',(W,HH),255); D=ImageDraw.Draw(C)
def fit(ch,font,box):
    f=ImageFont.truetype(F+font,1500); b=f.getbbox(ch); t=Image.new('L',(b[2]-b[0]+4,b[3]-b[1]+4),0)
    ImageDraw.Draw(t).text((2-b[0],2-b[1]),ch,font=f,fill=255); t=t.crop(t.getbbox())
    x0,y0,x1,y1=box; t=t.resize((x1-x0,y1-y0),Image.LANCZOS); C.paste(0,(x0,y0),t)
L,R,T,B=90,2310,80,2440
fit('ELECTION','HelveticaNeueLTStd-BlkCn.otf',(L,T,R,T+370))
top=T+370+30
fit(Y[0],'HelveticaNeueLTStd-BlkEx.otf',(L+70,top+34,L+800,top+1330))
fit(Y[1],'HelveticaNeueLTStd-BlkEx.otf',(L+880,top+34,R-34,top+1330))
D.rectangle((L,top,R,B),outline=0,width=30)
def despeck(im,n):
    # drop blobs smaller than n px (both colours) at half size
    w,h=im.size; s=im.resize((w//2,h//2)).point(lambda v:255 if v>127 else 0); px=s.load(); sw,sh=s.size; seen=bytearray(sw*sh); out=im.copy(); od=out.load()
    for y0 in range(sh):
        for x0 in range(sw):
            if seen[y0*sw+x0]: continue
            c=px[x0,y0]; st=[(x0,y0)]; seen[y0*sw+x0]=1; pts=[]
            while st:
                x,y=st.pop(); pts.append((x,y))
                for X,Y in((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if 0<=X<sw and 0<=Y<sh and not seen[Y*sw+X] and px[X,Y]==c: seen[Y*sw+X]=1; st.append((X,Y))
            if len(pts)<n/4:
                for x,y in pts:
                    for dx in(-1,0,1,2):
                        for dy in(-1,0,1,2):
                            X,Y=2*x+dx,2*y+dy
                            if 0<=X<w and 0<=Y<h: od[X,Y]=255-c
    return out
def head(n,cx,ytop,scale,edge=0,halo=16,erase=None,chin=None,pearls=(),efrom=0,rings=(),rects=(),lines=(),**o):
    im,m=go(n,**o); im=despeck(im,900)
    if erase: 
        k=1100/Image.open(n+'.png').height
        ImageDraw.Draw(im).polygon([(x*k,y*k) for x,y in erase],fill=255)
    k=1100/Image.open(n+'.png').height; dd=ImageDraw.Draw(im)
    if chin:
        q=[chin[0]]+chin+[chin[-1]]; pts=spline(q,24)[24:24*(len(chin))]
        for i,(x,y) in enumerate(pts):
            t=i/len(pts); r=5+6*(4*t*(1-t))**.8
            dd.ellipse((x*k-r,y*k-r,x*k+r,y*k+r),fill=0)
    for x0,y0,x1,y1,w in rings:
        dd.ellipse((x0*k,y0*k,x1*k,y1*k),outline=0,width=int(w*k))
    for x0,y0,x1,y1,w in rects:
        dd.rounded_rectangle((x0*k,y0*k,x1*k,y1*k),radius=17*k,outline=0,width=int(w*k))
    for w,*q in lines:
        r=w*k/2
        for (ax,ay),(bx,by) in zip(q,q[1:]):
            for i in range(41):
                x=ax+(bx-ax)*i/40; y=ay+(by-ay)*i/40; dd.ellipse((x*k-r,y*k-r,x*k+r,y*k+r),fill=0)
    for x,y,r in pearls:
        r*=k; dd.ellipse((x*k-r,y*k-r,x*k+r,y*k+r),fill=0); r-=6; dd.ellipse((x*k-r,y*k-r,x*k+r,y*k+r),fill=255); dd.arc((x*k-r*.55,y*k-r*.55,x*k+r*.55,y*k+r*.55),20,130,fill=0,width=6)
    s=(int(im.width*scale),int(im.height*scale)); im=im.resize(s,Image.LANCZOS); m=m.resize(s,Image.LANCZOS).filter(ImageFilter.GaussianBlur(9)).point(lambda v:max(0,min(255,(v-127)*8+127)))
    pad=60; M=Image.new('L',(s[0]+2*pad,s[1]+2*pad),0); M.paste(m,(pad,pad)); I=Image.new('L',M.size,255); I.paste(im,(pad,pad))
    # extend the neck to the foot of the canvas so its cut edge is outside the frame
    big=M.filter(ImageFilter.GaussianBlur(halo)).point(lambda v:max(0,min(255,(v-40)*14)))
    x=int(cx-M.width/2); y=int(ytop-pad); C.paste(255,(x,y),big)
    if edge:
        inner=M.filter(ImageFilter.GaussianBlur(edge)).point(lambda v:max(0,min(255,(v-205)*12)))
        ImageDraw.Draw(inner).rectangle((0,0,M.width,pad+efrom*k*scale),fill=255)
        I=ImageChops.multiply(I,Image.composite(Image.new('L',M.size,255),Image.new('L',M.size,0),inner))
    C.paste(I,(x,y),M)
import json,sys
cfg=json.load(open(f'cfg{Y}.json'))
for h in cfg: head(**h)
# clean everything beyond the frame, then redraw it
D.rectangle((0,B+1,W,HH),fill=255); D.rectangle((0,top,L-1,HH),fill=255); D.rectangle((R+1,top,W,HH),fill=255)
D.rectangle((L,top,R,B),outline=0,width=30)
C=C.filter(ImageFilter.GaussianBlur(2)).point(lambda v:max(0,min(255,(v-127)*4+127)))
C=despeck(C,1100)
C.save(f'art{Y}.png'); C.resize((1200,1260),Image.LANCZOS).save(f'view{Y}.png')
