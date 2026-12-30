"""Redraw the election graphics from the faces and lettering in this folder.
   python3 build.py [YY ...]      -> out/election-YY.svg (and out/artYY.png)
   python3 build.py --check       -> also says how far each one is from assets/election-YY.svg"""
import glob, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
# the folder that holds each year's current drawing
FOLDER = {}
for d, ys in {'28': '28', '25': '25', '22': '22', '16': '16', 'y93-13': '10', 'y69-90': '72 75 77 80 84 87',
              'y43-66': '43 51 55 66', 'redo': '54 58 63 74 83 90 93 96 04', 'six': '19 13 07 01 98 61 69 46 49'}.items():
    for y in ys.split(): FOLDER[y] = d

def one(y):
    src = os.path.join(HERE, 'faces', FOLDER[y]); out = os.path.join(HERE, 'out')
    with tempfile.TemporaryDirectory() as t:
        w = os.path.join(t, 'faces', 'w'); shutil.copytree(src, w); os.symlink(os.path.join(HERE, 'masters'), os.path.join(t, 'masters'))
        draw = 'make.py' if os.path.exists(os.path.join(w, 'make.py')) else 'compose.py'
        for s in (draw, 'trace.py'):
            r = subprocess.run([sys.executable, s, y], cwd=w, capture_output=True, text=True)
            if r.returncode: return y + ' FAILED ' + s + ' ' + r.stderr[-300:]
        svg, = glob.glob(os.path.join(w, f'election-{y}*.svg')); shutil.copy(svg, os.path.join(out, f'election-{y}.svg'))
        art = os.path.join(w, f'art{y}.png'); art = art if os.path.exists(art) else os.path.join(w, 'art.png'); shutil.copy(art, os.path.join(out, f'art{y}.png'))
    if '--check' in sys.argv:
        from PIL import Image, ImageChops
        a = Image.open(os.path.join(out, f'art{y}.png')).convert('L'); b = Image.open(os.path.join(HERE, 'masters', f'election-{y}.png')).convert('L')
        if a.size != b.size: return f'{y} size {a.size} v {b.size}'
        h = ImageChops.difference(a, b).histogram(); same = open(os.path.join(out, f'election-{y}.svg')).read() == open(os.path.join(HERE, '../../assets', f'election-{y}.svg')).read()
        return f'{y} {100 * sum(h[128:]) / sum(h):.3f}% of pixels differ, svg {"identical" if same else "differs"}'
    return y + ' ok'

if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with ThreadPoolExecutor(5) as p:
        for r in p.map(one, [a for a in sys.argv[1:] if a[0] != '-'] or FOLDER): print(r, flush=True)
