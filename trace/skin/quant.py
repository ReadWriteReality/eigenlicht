import numpy as np, cv2
from geo import *
CW=np.array([1,1,1,.35,.35,.35],np.float32); NT=180; nv=69908; R_=32
T=np.load('/home/claude/eigen/work/TS_00.npy',mmap_mode='r')[:nv].astype(np.float32).reshape(nv,-1); cw=np.tile(CW,NT); M=T*cw
G=M.T@M; ev,V=np.linalg.eigh(G.astype(np.float64)); V=V[:,::-1][:,:R_].astype(np.float32); U=M@V
lamp=np.fromfile('/home/claude/eigen/work/lamp_0.00.f32',np.float32).reshape(-1,4)[:180,:3]; ly=lamp@np.array([.2126,.7152,.0722]); Bv=(V/cw[:,None]).reshape(NT,6,R_); w=np.concatenate([np.einsum('tcr,tc->rc',Bv[:,:3],lamp),np.einsum('tcr,t->rc',Bv[:,3:],ly)],1)
tr=np.load('light0.npz')['ts']; s=np.maximum(np.percentile(np.abs(U),99.98,axis=0),np.abs(U).max(0)*.3)
def lin(U): return np.clip(np.round(U/s*127),-127,127)/127*s
def comp(U): x=np.clip(U/s,-1,1); q=np.round(np.sign(x)*np.sqrt(np.abs(x))*127)/127; return q*np.abs(q)*s
def rowg(U): x=U/s; g=np.abs(x).max(1); e=np.ceil(np.log2(np.maximum(g,2**-15.9))*16)/16; k=2.**e; return np.clip(np.round(x/k[:,None]*127),-127,127)/127*k[:,None]*s
g=Geo(); P=g.pos('skin'); arm=np.zeros(nv,bool); arm[g.tri('skinA').ravel()]=1; dark=arm&(tr[:,0]<.05)
ims=[]; F=np.concatenate([g.tri('skinD'),g.tri('skinP'),g.tri('skinA')]); eye,at=orb(-62,7,420,[-70,-140,-10]); gain=np.array([1.65,1.157,.855]); W=np.array([1,.86,.72]); A=np.array([.8,.5,.38])
for n,f in (('rank 32, no rounding',lambda U:U),('int8 linear (now)',lin),('int8 square root',comp),('int8 with a gain per row',rowg)):
    d=f(U)@w; e=np.abs(d[:,:3]-tr[:,:3]); print(f'{n:28s} mean abs err all {e.mean():.5f}  dark arm {e[dark].mean():.5f} (light there {tr[dark,:3].mean():.4f})'); ims.append(raster(P,F,np.maximum(d[:,:3],0)*A/gain*W*2.5,eye,at,360,450))
cv2.imwrite('quant.png',(srgb(np.hstack(ims))[:,:,::-1]*255).astype(np.uint8))
import gzip
for n,q in (('lin',np.clip(np.round(U/s*127),-127,127).astype(np.int8)),('sqrt',(np.sign(U)*np.sqrt(np.minimum(np.abs(U/s),1))*127).round().astype(np.int8))): d=q.view(np.uint8).copy(); d[1:]=d[1:]-q.view(np.uint8)[:-1]; print(n,'gz',len(gzip.compress(d.T.tobytes(),6))/1e6)
