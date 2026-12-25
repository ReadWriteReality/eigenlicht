cd /tmp/pane
./look.sh snap --out s0 --raw 1 --size 540x675 --cams '[{"n":"hero","null":1},{"n":"pane","eye":[0,0,750.7],"at":[0,0,0]}]' --quality '{"coincide":0}' --turns 3
./look.sh snap --out s1 --raw 1 --size 540x675 --cams '[{"n":"hero","null":1},{"n":"pane","eye":[0,0,750.7],"at":[0,0,0]}]' --turns 3
python3 - <<'P'
import numpy as np, sys; sys.path.insert(0,'/tmp/pane'); from slab import show
from PIL import Image
W,H=540,675; S='/tmp/pane/snap/work/'
def rd(n): return np.frombuffer(open(S+n+'.f16','rb').read(),np.float16).reshape(H,W,4).astype(np.float32)[...,:3]
for t in ('s0','s1'):
    h,p=rd(t+'_hero'),rd(t+'_pane'); g=np.frombuffer(open(S+t+'_pane.lamp','rb').read(),np.float32)[720:723]; g0=np.frombuffer(open(S+t+'_hero.lamp','rb').read(),np.float32)[720:723]
    a,b=show(h,g0).astype(int),show(p,g).astype(int); d=abs(a-b); print(t,'8 bit: mean diff %.3f, 99%% %.1f, max %d'%(d.mean(),np.percentile(d,99),d.max()),' light: sum pane/hero',np.round(p.sum((0,1))/h.sum((0,1)),4), 'gain',g0,g)
    # registration: best sub-pixel shift/scale by comparing blurred pictures quadrant by quadrant
    import cv2
    A,B=[cv2.GaussianBlur((x/g).mean(-1),(0,0),2.0) for x in (h,p)]
    for nm,(y0,x0) in {'left low':(430,60),'middle':(280,190),'top right':(110,330),'cuff':(480,170)}.items():
        u,v=A[y0:y0+120,x0:x0+120],B[y0:y0+120,x0:x0+120]; gy,gx=np.gradient(u); M=np.stack([gx.ravel(),gy.ravel()],1); s,*_=np.linalg.lstsq(M,-(v-u*(v.sum()/max(u.sum(),1e-6))).ravel(),rcond=None); print('   shift at',nm,'px',np.round(s,3))
    Image.fromarray(np.hstack([a,b,np.clip(d*8,0,255)]).astype(np.uint8)).save(f'/tmp/pane/eye_{t}.png')
P
