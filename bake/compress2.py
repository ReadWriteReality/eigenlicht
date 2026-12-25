"""T -> 32 small numbers per row, with the dark rows as faithful as the bright ones: rows are weighted by brightness^-0.7 for the fit, and every row has its own scale."""
import numpy as np, sys, os, json, gzip, base64, time
from transport import *
R=int(os.environ.get('RANK',32)); NT=GX*GY; CW=np.array([1,1.15,1.35,.30,.30,.30],np.float32)      # green and blue errors show as tint in the shade
F=[np.load(f'{W}TS_{k:02d}.npy',mmap_mode='r') for k in KEYS]; n=F[0].shape[0]; K=len(KEYS); C=K*NT*6; q=R+24; ch=6000; rng=np.random.default_rng(5)
# the pane is not evenly bright: its middle, where the hand is seen, matters most
g=np.stack(np.meshgrid(np.linspace(-1,1,GX),np.linspace(-1,1,GY)),-1).reshape(-1,2); tw=(.35+np.exp(-((g/[.8,.95])**2).sum(1))).astype(np.float32); cw=np.tile((tw[:,None]*CW).ravel(),K)
get=lambda a: np.concatenate([f[a:a+ch].reshape(-1,NT*6) for f in F],1).astype(np.float32)*cw
rw=np.empty(n,np.float32)
for a in range(0,n,ch): rw[a:a+ch]=np.sqrt((get(a)**2).mean(1))+1e-5
om=rw**-.7; Q=rng.standard_normal((C,q)).astype(np.float32)
for it in range(3):
    G=np.zeros((C,q),np.float32)
    for a in range(0,n,ch): M=get(a)*om[a:a+ch,None]; G+=M.T@(M@Q)
    Q,_=np.linalg.qr(G); Q=Q.astype(np.float32)
S=np.zeros((q,q)); 
for a in range(0,n,ch): Y=(get(a)*om[a:a+ch,None])@Q; S+=Y.T@Y
ev,V=np.linalg.eigh(S); B=(Q@V[:,np.argsort(ev)[::-1][:R]]).astype(np.float32); U=np.empty((n,R),np.float32)
for a in range(0,n,ch): U[a:a+ch]=get(a)@B
# path tracing leaves each row with its own noise of a few per cent; neighbours on the mesh that face the same way are asked too (two rounds)
from scipy.sparse import coo_matrix
def smooth(U,rounds=2):
    r=0
    for nm,sd in ROWS:
        m=meta['pools'][nm]['n']; tri=np.concatenate([mesh(q)['vid'][mesh(q)['index']] for q in meta['meshes'] if meta['meshes'][q].get('pool')==nm]).astype(np.int64); e=np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]); e=np.unique(np.concatenate([e,e[:,::-1]]),axis=0)
        p,nn,_=pose(nm,0); w=np.clip(((nn[e[:,0]]*nn[e[:,1]]).sum(1)-.6)/.4,0,1)**2*np.exp(-(np.linalg.norm(p[e[:,0]]-p[e[:,1]],axis=1)/1.6)**2); A=coo_matrix((w,(e[:,0],e[:,1])),(m,m)).tocsr(); d=np.asarray(A.sum(1)).ravel(); k=.55 if nm!='skin' else .35
        x=U[r:r+m]
        for _ in range(rounds): x=((1-k)*x+k*(A@x)/np.maximum(d,1e-9)[:,None]*(d>1e-6)[:,None]+k*x*(d<=1e-6)[:,None]).astype(np.float32)
        U[r:r+m]=x; r+=m
    return U
U0=U.copy(); U=smooth(U); print('noise taken out: mean change',(np.abs(U-U0).sum(1)/(np.abs(U0).sum(1)+1e-9)).mean().round(4))
LV=int(os.environ.get('LEVELS',80)); sc=np.abs(U).max(1)+1e-12; Ui=np.round(U/sc[:,None]*LV).astype(np.int8); sc=sc*127/LV; Bv=B/cw[:,None]
# judge: a picture-like lamp; error against brightness, and hue in the shade
lamp=np.exp(-((g-[-.05,.05])**2/[.25,.5]).sum(1))[:,None]*np.array([1,.86,.72])*8; Eo=[];Er=[]
for a in range(0,n,ch*5):
    M=get(a)/cw; H=(Ui[a:a+ch]/127.*sc[a:a+ch,None]).astype(np.float32)@Bv.T
    for kk in (0,5): sl=slice(kk*NT*6,(kk+1)*NT*6); f=lambda X:np.einsum('rtc,tc->rc',X[:,sl].reshape(-1,NT,6)[...,:3],lamp); Eo.append(f(M)); Er.append(f(H))
Eo,Er=np.concatenate(Eo),np.maximum(np.concatenate(Er),0); y=Eo.mean(1); qs=np.quantile(y,[0,.1,.25,.5,.75,.9,1]); print('rank',R)
for a,b in zip(qs[:-1],qs[1:]): m=(y>=a)&(y<=b); print(f'light {a:.4f}..{b:.4f}: rel err {np.abs(Eo[m]-Er[m]).mean()/Eo[m].mean():.3f}  bias r,g,b {np.round(Er[m].mean(0)/Eo[m].mean(0),3)}')
BB=Bv.reshape(K,NT,6,R).transpose(0,3,1,2); cd=Ui.view(np.uint8); d=np.empty_like(cd); d[0]=cd[0]; d[1:]=cd[1:]-cd[:-1]
ls=np.round((np.log2(sc)+24)*2048).clip(0,65535).astype(np.uint16); dl=np.empty_like(ls); dl[0]=ls[0]; dl[1:]=ls[1:]-ls[:-1]                     # row scale: log2 in steps of 1/2048
raw=d.T.tobytes()+(dl&255).astype(np.uint8).tobytes()+(dl>>8).astype(np.uint8).tobytes()+BB.astype(np.float16).tobytes(); gz=gzip.compress(raw,9); pools={}; r=0
for nm,sd in ROWS: pools.setdefault(nm,[]).append(r); r+=meta['pools'][nm]['n']
json.dump(dict(rows=n,rank=R,tents=[GX,GY],keys=12,scaled=1,pools=pools,gz=base64.b64encode(gz).decode()),open('../data/light2.json','w')); print(round(os.path.getsize('../data/light2.json')/1e6,2),'MB')
