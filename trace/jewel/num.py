"""num.py name view x y [r]: display-linear value (before the curve) round a pixel"""
import numpy as np,sys
S='/home/claude/jw/box/shots/'; f=sys.argv[1]; a=np.fromfile(S+f+'.f32',np.float32); W,H=(int(q) for q in (sys.argv[2].split('x'))); a=a.reshape(H,W,4)[...,:3]
import re
g=np.fromfile('/home/claude/jw/box/work/lampdump_0.00.f32',np.float32).reshape(-1,4)[180,:3]
for p in sys.argv[3:]:
    x,y=map(int,p.split(',')); v=a[y-1:y+2,x-1:x+2].mean((0,1))/g*np.array([1,.86,.72])*.92; print(p,v.round(3),'ratio',(v/v[0]).round(2))
