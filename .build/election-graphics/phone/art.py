import os,re,sys
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageFilter
G='../masters/'; F=os.environ.get('ELECTION_FONTS',os.path.expanduser('~/Library/Fonts/'))+'/HelveticaNeueLTStd-BlkEx.otf'
L,R,B,top=90,2310,2440,480; X0,X1,Y0,Y1=122,2278,512,2408
def drawn(Y,x0,x1):
    # without the font, the digits come from the published year drawing, made here at half size
    t=open(f'../../../assets/election-{Y}-year.svg').read(); vx,vy,vw,vh=map(float,re.search('viewBox="([^"]*)"',t).group(1).split()); w,h=x1-x0,1296; D=Image.new('1',(w*2,h*2),0)
    for sub in re.search(' d="([^"]*)"',t).group(1).split('M')[1:]:
        P=[[float(v) for v in q.split()] for q in sub.rstrip('Z').split('L')]; m=Image.new('1',D.size,0)
        ImageDraw.Draw(m).polygon([((x-vx)/vw*w*2,(y-vy)/vh*h*2) for x,y in P],fill=1); D=ImageChops.logical_xor(D,m)
    C=Image.new('L',(2400,2520),0); C.paste(D.convert('L').resize((w,h),Image.LANCZOS),(x0,top+34)); return C
def year(Y):
    one=Y.find('1'); xs=((L+34,L+1105),(L+1130,R-34)) if one<0 else ((L+70,L+800),(L+880,R-34)) if one==0 else ((L+34,L+1345),(L+1410,R-75))
    if not os.path.exists(F): return drawn(Y,xs[0][0],xs[1][1])
    C=Image.new('L',(2400,2520),0)
    for ch,(x0,x1) in zip(Y,xs):
        f=ImageFont.truetype(F,1500); b=f.getbbox(ch); t=Image.new('L',(b[2]-b[0]+4,b[3]-b[1]+4),0); ImageDraw.Draw(t).text((2-b[0],2-b[1]),ch,font=f,fill=255); t=t.crop(t.getbbox())
        C.paste(t.resize((x1-x0,1296),Image.LANCZOS),(x0,top+34))
    return C
W,H=1088,958
def save(b,n):
    m=Image.frombytes('L',(W,H),bytes(b)).filter(ImageFilter.GaussianBlur(.8)); o=Image.new('RGBA',m.size,(0,0,0,0)); o.putalpha(m); o.save(n)
def comps(on):
    lab=[0]*(W*H); C=[None]
    for s in range(W*H):
        if on[s] and not lab[s]:
            k=len(C); lab[s]=k; st=[s]; px=[]
            while st:
                p=st.pop(); px.append(p); x=p%W
                for q in ((p-1) if x else -1,(p+1) if x<W-1 else -1,p-W,p+W):
                    if 0<=q<W*H and on[q] and not lab[q]: lab[q]=k; st.append(q)
            C.append(px)
    return lab,C
def run(Y):
    yr=year(Y); y=[v>127 for v in yr.crop((X0,Y0,X1,Y1)).resize((W,H),Image.LANCZOS).tobytes()]
    ink=[v<128 for v in Image.open(G+f'election-{Y}.png').convert('L').resize((2400,2520)).crop((X0,Y0,X1,Y1)).resize((W,H),Image.LANCZOS).tobytes()]
    save([255*v for v in ink],f'{Y}-ink.png')
    _,C=comps(ink); yp=[False]*(W*H); feet=[]
    near={q+d for q in range(W*H) if y[q] and not all(0<=q+d<W*H and y[q+d] for d in (1,-1,W,-W)) for d in (0,1,-1,2,-2,W,-W,2*W,-2*W)}
    def onedge(c):
        s=set(c); rim=[p for p in c if not all(p+d in s for d in (1,-1,W,-W))]
        return sum(p in near for p in rim)/len(rim)
    for c in C[1:]:
        if len(c)>1500: fr=sum(y[p] for p in c)/len(c); tp=min(c)//W/H; print(Y,len(c),round(fr,3),round(tp,2))
        # a digit's foot can start below the top of a head, but its rim follows the digit's own outline, which a shadow on a face doesn't
        old=fr>.9 and tp<.3 or fr>.985 and tp<.47
        if len(c)>1500 and (old or fr>.95 and onedge(c)>.4):
            for p in c: yp[p]=True
            if not old: feet+=c
    white=Image.frombytes('L',(W,H),bytes(0 if v else 255 for v in ink))
    K={'28':9,'72':9,'74':9,'49':9}.get(Y,3)
    lab,C=comps([v>0 for v in white.filter(ImageFilter.MinFilter(K)).tobytes()]); bg=set(); e=K//2+1
    for p in range(W*H):
        x,r=p%W,p//W
        if lab[p] and (r<=e or (r<H*.45 and (x<=e or x>=W-1-e)) or (K==9 and (x<=e or x>=W-1-e))): bg.add(lab[p])
        if yp[p] and y[p]:
            for d in (e,-e,e*W,-e*W):
                if 0<=p+d<W*H and lab[p+d] and K==3: bg.add(lab[p+d])
    # the gaps between heads, and any hole in a digit
    if Y=='28': bg|={4,5,63,64}
    if K==9: bg|={i for i,c in enumerate(C) if i and len(c)>300 and min(c)//W<.38*H}
    b=Image.frombytes('L',(W,H),bytes(255 if lab[p] in bg else 0 for p in range(W*H))).filter(ImageFilter.MaxFilter(K+2)).tobytes()
    if Y=='28':
        for i,c in enumerate(C):
            if i and i not in bg and len(c)>400: print(i,len(c),'top',round(min(c)/W/H,2),'mid',c[len(c)//2]%W,c[len(c)//2]//W)
    # the white gap between a foot and a head goes dark too; on these drawings the step above leaves it light
    gap=set()
    if K==9:
        rim=feet
        for _ in range(9): rim=[q for p in rim for q in (p+1,p-1,p+W,p-W) if 0<=q<W*H and not ink[q] and q not in gap and not gap.add(q)]
    save([255 if yp[p] or (not ink[p] and not b[p] and p not in gap) else 0 for p in range(W*H)],f'{Y}-pale.png')
    a=yr.crop(yr.getbbox()); q=Image.new('RGBA',a.size,(0,0,0,0)); q.putalpha(a); q.resize((a.width//2,a.height//2),Image.LANCZOS).save(f'{Y}-year.png')
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as e: list(e.map(run,sys.argv[1:]))
