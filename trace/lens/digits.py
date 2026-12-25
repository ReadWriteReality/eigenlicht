"""digits.py: the outlines of 0-9 and the point from Latin Modern Roman 10 (GUST Font License) as one short string: per glyph  advance|contours, relative integers in 1/1000 em, l = line, c = cubic"""
from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import RecordingPen; import sys
f=TTFont(sys.argv[1] if len(sys.argv)>1 else '/usr/share/texmf/fonts/opentype/public/lm/lmroman10-regular.otf'); gs=f.getGlyphSet(); cm=f.getBestCmap(); print('upm',f['head'].unitsPerEm,file=sys.stderr)
out=[]; seg=0
for ch in '0123456789.':
    g=gs[cm[ord(ch)]]; p=RecordingPen(); g.draw(p); s=''; x=y=0; sx=sy=0
    for op,a in p.value:
        if op=='moveTo': (nx,ny),=a; s+=f'm{round(nx)},{round(ny)}'; x,y=nx,ny; sx,sy=nx,ny
        elif op=='lineTo': (nx,ny),=a; s+=f'l{round(nx-x)},{round(ny-y)}'; x,y=nx,ny; seg+=1
        elif op=='curveTo': s+='c'+','.join(f'{round(q[0]-x)},{round(q[1]-y)}' for q in a); x,y=a[-1]; seg+=1
        elif op in('closePath','endPath'): s+='z'
    out.append(f'{round(g.width)}{s}'); b=gs[cm[ord(ch)]]
    ys=[q[1] for op,a in p.value for q in a]; xs=[q[0] for op,a in p.value for q in a]; print(ch,'adv',g.width,'x',min(xs),max(xs),'y',min(ys),max(ys),'contours',s.count('m'),file=sys.stderr)
t='|'.join(out).replace(',-','-'); print(t); print(len(t),'chars',seg,'segments',file=sys.stderr)
