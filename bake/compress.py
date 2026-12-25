"""T (rows x tents x 6, per key) -> diffuse under the skin -> 32 numbers per row + a small basis. compress.py [keys...]"""
import numpy as np, sys, os, ctypes, json, gzip, base64, time
from transport import *
S=ctypes.CDLL(HERE+'/sss.so'); R=32; NT=GX*GY; Df=np.array([1.0,.42,.22],np.float32); RAD=np.array([11.,5.,2.6],np.float32); CW=np.array([1,1,1,.35,.35,.35],np.float32)
def soften(k):
    f=f'{W}TS_{k:02d}.npy'
    if os.path.exists(f): return
    t=time.time(); T=np.load(f'{W}T_{k:02d}.npy',mmap_mode='r'); nv=meta['pools']['skin']['n']; p,n,_=pose('skin',k); ids=np.concatenate([mesh(q)['vid'][mesh(q)['index']] for q in ('skinD','skinP','skinA')])
    a=np.linalg.norm(np.cross(p[ids[:,1]]-p[ids[:,0]],p[ids[:,2]]-p[ids[:,0]]),axis=1)/2; A=np.zeros(nv); [np.add.at(A,ids[:,j],a/3) for j in range(3)]
    p=np.ascontiguousarray(p,np.float32); n=np.ascontiguousarray(n,np.float32); A=A.astype(np.float32); X=np.ascontiguousarray(T[:nv].astype(np.float32)); O=np.empty_like(X)
    S.sss(ptr(p),ptr(n),ptr(A),nv,ptr(Df),ptr(RAD),ptr(X),ptr(O),NT)
    o=np.lib.format.open_memmap(f+'.tmp',mode='w+',dtype=np.float16,shape=T.shape); o[:nv]=O; o[nv:]=T[nv:]; o.flush(); os.rename(f+'.tmp',f); print('soften',k,round(time.time()-t),'s',flush=True)
def run(keys,out='../data/light.json'):
    for k in keys: soften(k)
    F=[np.load(f'{W}TS_{k:02d}.npy',mmap_mode='r') for k in keys]; n=F[0].shape[0]; K=len(keys); C=K*NT*6; rng=np.random.default_rng(5); q=R+20
    cw=np.tile(CW,NT*K); ch=6000
    get=lambda a: (np.concatenate([f[a:a+ch].reshape(-1,NT*6) for f in F],1).astype(np.float32))*cw
    # range finder with two power steps, everything read in slices
    Q=rng.standard_normal((C,q)).astype(np.float32)
    for it in range(3):
        G=np.zeros((C,q),np.float32)
        for a in range(0,n,ch): M=get(a); G+=M.T@(M@Q)
        Q,_=np.linalg.qr(G); Q=Q.astype(np.float32)
    Y=np.empty((n,q),np.float32)
    for a in range(0,n,ch): Y[a:a+ch]=get(a)@Q
    ev,V=np.linalg.eigh(Y.T@Y); o=np.argsort(ev)[::-1][:R]; Bv=(Q@V[:,o]); U=Y@V[:,o]                  # M ~ U Bv^T
    s=np.abs(U).max(0); lim=np.percentile(np.abs(U),99.98,axis=0); s=np.maximum(lim,s*.3); Ui=np.clip(np.round(U/s*127),-127,127).astype(np.int8); Bv=(Bv*s/cw[:,None]).astype(np.float32)
    # error, measured with real-looking lamps: smooth pictures and white
    err=[];tot=[]; g=np.stack(np.meshgrid(np.linspace(-1,1,GX),np.linspace(-1,1,GY)),-1).reshape(-1,2); lamps=[np.ones(NT),np.exp(-((g-[.0,.1])**2).sum(1)*2.5),np.exp(-((g-[.4,.4])**2).sum(1)*8)]
    for a in range(0,n,ch*7):
        M=get(a)/cw; H=(Ui[a:a+ch]/127.).astype(np.float32)@Bv.T
        for L_ in lamps:
            for kk in range(K):
                sl=slice(kk*NT*6,(kk+1)*NT*6); m=M[:,sl].reshape(-1,NT,6)[...,:3]; h=H[:,sl].reshape(-1,NT,6)[...,:3]; e=np.einsum('rtc,t->rc',m,L_),np.einsum('rtc,t->rc',h,L_); err.append(np.abs(e[0]-e[1]).mean()); tot.append(e[0].mean())
    err=np.array(err).reshape(-1,3,K); tot=np.array(tot).reshape(-1,3,K); print('mean abs error / mean light: white, soft, small lamp =',(err.mean((0,2))/tot.mean((0,2))).round(4))
    B=Bv.reshape(K,NT,6,R).transpose(0,3,1,2)                    # key, rank, tent, channel
    if K<12: B=B[[int(round(i*(K-1)/11)) for i in range(12)]]
    cd=Ui.view(np.uint8); d=np.empty_like(cd); d[0]=cd[0]; d[1:]=cd[1:]-cd[:-1]
    raw=d.T.tobytes()+B.astype(np.float16).tobytes(); gz=gzip.compress(raw,9)
    pools={}; r=0
    for nm,sd in ROWS: pools.setdefault(nm,[]).append(r); r+=meta['pools'][nm]['n']
    json.dump(dict(rows=n,rank=R,tents=[GX,GY],keys=12,pools=pools,gz=base64.b64encode(gz).decode()),open(out,'w')); print('light.json',round(os.path.getsize(out)/1e6,2),'MB, rows',n,pools)
if __name__=='__main__': run([int(a) for a in sys.argv[1:]] or KEYS)
