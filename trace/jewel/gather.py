"""Light arriving on the pearl from each of the 180 tents, 12 poses, up to four bounces: the scene's own path tracer (bake/transport.c), with the fine ring in the scene. gather.py spp"""
import sys,time,os; sys.path.insert(0,'/home/claude/eigen/bake'); sys.path.insert(0,'/home/claude/jw'); os.chdir('/home/claude/eigen/bake')
import numpy as np, ctypes, transport as TR, shape as SH
from transport import *
hi=np.load(W+'ring_lod.npz'); V,F=SH.sphere(5); PV=SH.surface(V); PN=SH.normal(PV)
def load(k):
    P=[];Fs=[];UV=[];Mi=[];o=0
    for n,mid in (('skinD',0),('skinP',0),('skinA',0),('nail',1),('gloveD',2),('gloveP',3),('fold',4),('ruffle',5),('band',6)):
        m=mesh(n); p,_,_=pose(m['pool'],k); q=p[m['vid']]; f=m['index']; P.append(q);Fs.append(f+o);UV.append(m['uv'][f].reshape(-1,6));Mi.append(np.full(len(f),mid,np.uint8)); o+=len(q)
    R=ring(k)
    for p,f,mid in ((hi['gold_hi_p'],hi['gold_hi_f'],7),(PV,F,8)): q=p@R[:3,:3].T+R[:3,3]; P.append(q);Fs.append(f+o);UV.append(np.zeros((len(f),6)));Mi.append(np.full(len(f),mid,np.uint8)); o+=len(q)
    A=[np.ascontiguousarray(np.concatenate(a),t) for a,t in ((P,np.float32),(Fs,np.int32),(UV,np.float32),(Mi,np.uint8))]; T=[cov(n) for n in ('dorsal','palmar','ruffle','band')]; dim=np.array([[t.shape[1],t.shape[0]] for t in T],np.int32)
    L.scene(ptr(A[0]),ptr(A[1]),ptr(A[2]),ptr(A[3]),len(A[1]),*[ptr(t) for t in T],ptr(dim)); return A,T,dim,R
if __name__=='__main__':
    spp=int(sys.argv[1]); out=[]
    for k in KEYS:
        t=time.time(); keep=load(k); R=keep[3]; p=np.ascontiguousarray(PV@R[:3,:3].T+R[:3,3],np.float32); n=np.ascontiguousarray(PN@R[:3,:3].T,np.float32); g=gather(p,n,spp,seed=1+k*91); out.append(g.astype(np.float16)); print('key',k,round(time.time()-t,1),'s; white screen gives',g[...,:3].sum(1).mean(0).round(3),flush=True); np.save('/home/claude/jw/Tirr.npy',np.stack(out))
