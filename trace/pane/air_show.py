import numpy as np
from PIL import Image
l=np.frombuffer(open('/tmp/pane/air.lamp','rb').read(),np.float32); gain=l[720:723]; row=[]
for n in ('m20','m62','m84','m86','m88','m142','p62','up'):
    a=np.frombuffer(open(f'/tmp/pane/air_{n}.f16','rb').read(),np.float16).reshape(512,512,4).astype(np.float32); S=a[...,:3]/gain; o=a[...,3]; y=256; lit=(S.sum(-1)>0); dark=(S.sum(-1)==0)&(o>0.5)
    r=np.where(o[y]>0)[0]; print(n,'a max %.3f'%o.max(),' row 256: columns',(int(r.min()),int(r.max())) if len(r) else None,'lit texels',int(lit[y].sum()),'dark texels',int(dark[y].sum()),' a:',np.round(o[y][r[:7]],3) if len(r) else '', ' row S*a %.2f'%((S[...,1]*o)[y].sum()), ' whole %.0f'%((S[...,1]*o).sum()))
    v=np.clip(S*0.5,0,1)**(1/2.2); v=np.where(dark[...,None],np.array([.25,.05,.35]),v); row.append((v*255).astype(np.uint8)[:, :])
Image.fromarray(np.vstack([np.hstack(row[:4]),np.hstack(row[4:])])).resize((1600,800)).save('/tmp/pane/air_test.png')
