import numpy as np, cv2
from geo import *
g=Geo(); P=g.pos('skin'); N=g.nrm('skin'); n=len(P); F=np.concatenate([g.tri('skinD'),g.tri('skinP'),g.tri('skinA')]).astype(np.int64); L=np.load('light0.npz'); gain=np.array([1.65,1.157,.855]); rng=np.random.default_rng(3)
e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]],F[:,[1,0]],F[:,[2,1]],F[:,[0,2]]]); o=np.argsort(e[:,0],kind='stable'); e=e[o]; st=np.searchsorted(e[:,0],np.arange(n+1)); deg=np.diff(st)
def walk(steps):
    v=np.arange(n)
    for _ in range(steps): v=e[st[v]+(rng.random(n)*deg[v]).astype(np.int64),1]
    return v
K=8; nb=np.stack([walk(3+(i%3)*2) for i in range(K)],1); print('walk distance',np.linalg.norm(P[nb]-P[:,None],axis=2).mean())
def it(X,sig):
    d=np.abs(X[nb][:,:,:3]-X[:,None,:3])/(sig*gain+.08*np.maximum(X[nb][:,:,:3],X[:,None,:3])); w=1/(1+(d.max(2))**4); return (X+np.einsum('nk,nkc->nc',w,X[nb]))/(1+w.sum(1,keepdims=True))
eye,at=orb(-62,7,420,[-70,-140,-10]); W=np.array([1,.86,.72]); A=np.array([.8,.5,.38]); ims=[]; X=L['dec'].copy(); ts=L['ts']
def show(X): ims.append(raster(P,F,np.maximum(X[:,:3],0)*A/gain*W*2.5,eye,at,360,450)); print('err',np.abs(X[:,:3]-ts[:,:3]).mean())
show(X)
for k in range(2): X=it(X,.010)
show(X)
for k in range(2): X=it(X,.010)
show(X); show(ts)
cv2.imwrite('smooth.png',(srgb(np.hstack(ims))[:,:,::-1]*255).astype(np.uint8))
