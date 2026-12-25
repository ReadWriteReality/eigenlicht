"""continuity.py: the dive in display-linear light (before the curve), fine steps. Is the mean of the pixel we dive into always the colour of its square? Does the frame ever jump?"""
import json, subprocess, numpy as np, sys
R='/home/claude/eigen/'; src=sys.argv[1] if len(sys.argv)>1 else 'a_hero'; at=[float(x) for x in (sys.argv[2] if len(sys.argv)>2 else '.755,.41').split(',')]; step=float(sys.argv[3]) if len(sys.argv)>3 else .1
D=np.round(np.arange(0,13+1e-6,step),3); W,H=216,270
json.dump([{"out":"c%03d"%k,"src":src,"size":f"{W}x{H}","raw":1,"set":{"dive":float(d),"diveAt":at}} for k,d in enumerate(D)],open(R+'work/lens/jc.json','w'))
r=subprocess.run(['node',R+'trace/lens/bench.mjs','--jobs',R+'work/lens/jc.json'],capture_output=True,text=True); print([l for l in r.stderr.split('\n') if 'gpu]' in l][:3])
def octv(d,rows=540):
    if d<=5: return d
    n=8; t=min(1,(d-5)/n); top=np.log2(.58*rows); return 5+n*t*(1-t)**2+(top-5)*t*t*(3-2*t)
cell=[]; frame=[]; Q=[]
for k,d in enumerate(D):
    a=np.fromfile(R+'work/lens/c%03d.raw.f32'%k,'f4').reshape(H,W,4)[...,:3]; q=2**octv(d)/540; Q.append(q); s=q*H/2; y0,y1,x0,x1=[int(round(v)) for v in (H/2-s,H/2+s,W/2-s,W/2+s)]
    frame.append(a.mean((0,1))); cell.append(a[max(y0,0):y1,max(x0,0):x1].mean((0,1)) if s>4 else a[H//2-4:H//2+4,W//2-4:W//2+4].mean((0,1)))
cell=np.array(cell); frame=np.array(frame); L=np.array([.2126,.7152,.0722]); f=frame@L; c=cell@L
print('dive   q     centre square (r g b)        frame mean lum  step change frame  centre')
for k,d in enumerate(D):
    if k%max(1,int(round(.5/step)))==0 or d>8: print('%5.2f %.3f  %s  %.4f   %+.1f%%   %+.1f%%'%(d,Q[k],cell[k].round(4),f[k],100*(f[k]/f[k-1]-1) if k else 0,100*(c[k]/c[k-1]-1) if k else 0))
g=np.abs(np.diff(f)/f[:-1]); print('largest frame step %.1f%% at dive %.2f; for dive>=5: %.1f%% at %.2f'%(100*g.max(),D[g.argmax()+1],100*g[D[1:]>=5].max(),D[1:][D[1:]>=5][g[D[1:]>=5].argmax()]))
