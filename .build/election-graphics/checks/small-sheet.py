import sys
from PIL import Image
t=sys.argv[1]; Y='28 25 22 19 16 13 10 07 04 01 98 96 93 90 87 84 83 80 77 75 74 72 69 66 63 61 58 55 54 51 49 46 43'.split()
for th,b in (('light','webkit'),('dark','chrome')):
    s=Image.new('RGB',(7*400,5*250),'#888')
    for i,y in enumerate(Y): s.paste(Image.open(f'c-{t}-{b}-{th}-390-{y}.png').convert('RGB').resize((390,290),Image.LANCZOS).crop((0,50,390,290)),(i%7*400,i//7*250))
    s.save(f'cs-{t}-{th}.png')
s=Image.new('RGB',(2400,1240),'#888'); x=y=0
for f in (f'c-{t}-webkit-light-320-28',f'c-{t}-chrome-dark-320-28',f'c-{t}-webkit-light-360-28',f'c-{t}-chrome-dark-375-19',f'c-{t}-webkit-light-430-19',f'c-{t}-chrome-override-390-28',f'c-{t}-webkit-dark-768-28',f'c-{t}-chrome-light-1024-28',f'c-{t}-menu-webkit-light',f'c-{t}-menu-chrome-dark'):
    a=Image.open(f+'.png').convert('RGB'); a=a.resize((a.width//2,a.height//2),Image.LANCZOS)
    if x+a.width>2400: x=0; y+=300
    if 'menu' in f and y<600: x,y=0,620
    s.paste(a,(x,y)); x+=a.width+15
s.save(f'cs-{t}-w.png')
import glob
bad=[]; n=0
for f in glob.glob(f'c-{t}-*.png'):
    if 'menu' in f: continue
    a=Image.open(f).convert('L'); W=a.width; w=int(f.split('-')[4]); n+=1
    # clear strip at the right, beside and above the words
    c=a.crop((W-2*18-2*66,2*96,W-2*18,2*(200 if w<700 else 190))); lo,hi=c.getextrema(); h=c.histogram(); m=max(range(256),key=h.__getitem__); off=sum(v for i,v in enumerate(h) if abs(i-m)>8)/sum(h)
    if off<.08 or hi-lo<12: bad.append((f,round(off,2),lo,hi))
print(n,'shots, art missing in',bad or 'none')
