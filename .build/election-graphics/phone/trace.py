# marching squares on the anti-aliased art, then Douglas-Peucker
import sys; Y,KIND=sys.argv[1:3]
from PIL import Image
im=Image.new('L',(1,1)); a=Image.open(f'{Y}-{KIND}.png').getchannel('A'); im=Image.new('L',(a.width+8,a.height+8),255); im.paste(a.point(lambda v:255-v),(4,4)); W,H=im.size; p=im.tobytes(); t=127.5
nxt={}
for y in range(H-1):
    r=p[y*W:(y+1)*W]; q=p[(y+1)*W:(y+2)*W]
    if r==q and (min(r)>t or max(r)<t): continue
    for x in range(W-1):
        a,b,c,d=r[x]<t,r[x+1]<t,q[x+1]<t,q[x]<t
        k=a*8+b*4+c*2+d
        if k in(0,15): continue
        # edge ids: h=(x,y,0) between x,x+1 ; v=(x,y,1) between y,y+1
        T=(x,y,0);R=(x+1,y,1);B=(x,y+1,0);L=(x,y,1)
        # directed so that black lies on the right
        S={1:[(B,L)],2:[(R,B)],3:[(R,L)],4:[(T,R)],5:[(T,L),(B,R)],6:[(T,B)],7:[(T,L)],8:[(L,T)],9:[(B,T)],10:[(L,B),(R,T)],11:[(R,T)],12:[(L,R)],13:[(B,R)],14:[(L,B)]}[k]
        for s,e in S: nxt[s]=e
def pos(e):
    x,y,v=e; a=p[y*W+x]
    if v: b=p[(y+1)*W+x]; return(x+.5,y+.5+(t-a)/(b-a))
    b=p[y*W+x+1]; return(x+.5+(t-a)/(b-a),y+.5)
def dp(P,eps):
    keep=[0]*len(P); keep[0]=keep[-1]=1; st=[(0,len(P)-1)]
    while st:
        i,j=st.pop(); ax,ay=P[i]; bx,by=P[j]; dx,dy=bx-ax,by-ay; L=(dx*dx+dy*dy)**.5; m=0;mi=0
        for k in range(i+1,j):
            d=abs((P[k][0]-ax)*dy-(P[k][1]-ay)*dx)/L if L else ((P[k][0]-ax)**2+(P[k][1]-ay)**2)**.5
            if d>m: m=d;mi=k
        if m>eps: keep[mi]=1; st+=[(i,mi),(mi,j)]
    return [q for q,k in zip(P,keep) if k]
out=[]
while nxt:
    s,e=nxt.popitem(); loop=[s]
    while e!=s: loop.append(e); e=nxt.pop(e)
    P=[pos(q) for q in loop]; h=len(P)//2
    P=dp(P[:h+1],.55)[:-1]+dp(P[h:]+P[:1],.55)[:-1]
    if len(P)>2: out.append('M'+'L'.join(f'{x:.0f} {y:.0f}' for x,y in P)+'Z')
open(f'svg/election-{Y}-{KIND}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 {W-8} {H-8}"><path fill-rule="evenodd" d="'+''.join(out)+'"/></svg>'+chr(10))
