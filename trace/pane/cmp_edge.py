"""our edge against the exact tracer: profiles along the edge and side by side pictures"""
import numpy as np, sys; sys.path.insert(0,'/tmp/pane'); from slab import *
from PIL import Image
S='/tmp/pane/snap'; tag=sys.argv[1]; W,H=240,300; pic,gain,mul=load(); 
views={'zoom':(-62,7,900,7,(.05,.2)),'zoom2':(-62,7,900,7,(.05,-.3)),'side':(-62,7,900,1,(0,0))}
row=[]
for n,(az,el,d,z,sh) in views.items():
    f=f'{S}/work/{tag}_{n}.f16'
    a=np.frombuffer(open(f,'rb').read(),np.float16).reshape(H,W,4).astype(np.float32)[...,:3]; eye,dd=rays(orb(az,el,d),W,H,zoom=z,shift=sh,ss=3); c,ok=edge(pic,eye,dd); c=c.reshape(H,3,W,3,3).mean((1,3)); m=ok.reshape(H,3,W,3).mean((1,3))
    print(n,'pixels',(m>.99).sum()); ys=np.linspace(0,H,11).astype(int)
    for y0,y1 in zip(ys[:-1],ys[1:]):
        r=m[y0:y1]>.99
        if r.sum(): A,C=a[y0:y1][r],c[y0:y1][r]; print('  %3d ours %s exact %s  spread ours %.3f exact %.3f'%(y0,np.round(A.mean(0),3),np.round(C.mean(0),3),A[:,1].std(),C[:,1].std()))
    if n!='side': row+= [show(a,gain),show(np.where(m[...,None]>0,c,0),gain)]
Image.fromarray(np.hstack(row)).resize((len(row)*W*2,H*2),0).save(f'/tmp/pane/cmp_{tag}.png')
