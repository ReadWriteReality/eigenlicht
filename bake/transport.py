"""Light transport for every vertex side, 12 poses. transport.py [bench|bake|sss|svd]"""
import ctypes, numpy as np, os, sys, time, cv2, json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from decode import *
HERE=os.path.dirname(os.path.abspath(__file__)); W=HERE+'/../work/'
L=ctypes.CDLL(HERE+'/libtransport.so')
ptr=lambda a: a.ctypes.data_as(ctypes.c_void_p)
# ---- datum: same numbers as src/params.js
DIST,FOV,Z0,ASP=750.7,20.,75.,.8
HH=np.tan(np.radians(FOV/2))*(DIST-Z0); HW=HH*ASP
GX,GY=12,15; KEYS=list(range(0,24,2)); MAXB=4
ROWS=[('skin',1),('nail',1),('glove',1),('glove',-1),('fold',1),('fold',-1),('band',1),('band',-1),('ruffle',1),('ruffle',-1)]
_cov={}
def cov(n):
    if n not in _cov:
        im=cv2.imread(f'{D}{n}.webp',cv2.IMREAD_UNCHANGED)[:,:,0]; w=1024; _cov[n]=np.ascontiguousarray(cv2.resize(im,(w,int(im.shape[0]*w/im.shape[1])),interpolation=cv2.INTER_AREA))
    return _cov[n]
ringlo=np.load(W+'ring_lod.npz')
def assemble(k):
    P=[];F=[];UV=[];M=[];o=0
    for n,mid in (('skinD',0),('skinP',0),('skinA',0),('nail',1),('gloveD',2),('gloveP',3),('fold',4),('ruffle',5),('band',6)):
        m=mesh(n); p,_,_=pose(m['pool'],k); q=p[m['vid']]; f=m['index']; P.append(q);F.append(f+o);UV.append(m['uv'][f].reshape(-1,6));M.append(np.full(len(f),mid,np.uint8)); o+=len(q)
    R=ring(k)
    for n,mid in (('gold',7),('pearl',8)):
        q=ringlo[n+'_lo_p']@R[:3,:3].T+R[:3,3]; f=ringlo[n+'_lo_f']; P.append(q);F.append(f+o);UV.append(np.zeros((len(f),6)));M.append(np.full(len(f),mid,np.uint8)); o+=len(q)
    return [np.ascontiguousarray(np.concatenate(a),t) for a,t in ((P,np.float32),(F,np.int32),(UV,np.float32),(M,np.uint8))]
_keep=None
def load(k):
    global _keep
    P,F,UV,M=assemble(k); T=[cov(n) for n in ('dorsal','palmar','ruffle','band')]; dim=np.array([[t.shape[1],t.shape[0]] for t in T],np.int32)
    L.scene(ptr(P),ptr(F),ptr(UV),ptr(M),len(F),*[ptr(t) for t in T],ptr(dim)); _keep=(P,F,UV,M,T,dim); return len(F)
def rows(k):
    A=[];B=[]
    for n,s in ROWS:
        p,q,_=pose(n,k); A.append(p); B.append(q*s)
    return np.ascontiguousarray(np.concatenate(A),np.float32),np.ascontiguousarray(np.concatenate(B),np.float32)
def gather(P,N,spp,seed=1):
    o=np.empty((len(P),GX*GY,6),np.float32); L.gather(ptr(P),ptr(N),len(P),spp,GX,GY,ctypes.c_float(HW),ctypes.c_float(HH),ctypes.c_float(Z0),ptr(o),MAXB,seed); return o
if __name__=='__main__':
    what=sys.argv[1]
    if what=='bench':
        t=time.time(); n=load(0); print('tris',n,'build',round(time.time()-t,2)); P,N=rows(0); print('rows',len(P)); i=np.random.default_rng(0).choice(len(P),6000,replace=False); t=time.time(); g=gather(P[i],N[i],256); dt=time.time()-t
        print('6000 rows x 256 in',round(dt,2),'s -> all rows, 12 keys, 320 spp:',round(dt/6000/256*len(P)*320*12/60,1),'min'); print('mean E for a white screen',g[...,:3].sum(1).mean(0))
    if what=='bake':
        spp=int(sys.argv[2]); 
        for k in KEYS:
            f=f'{W}T_{k:02d}.npy'
            if os.path.exists(f): continue
            t=time.time(); load(k); P,N=rows(k); out=np.lib.format.open_memmap(f+'.tmp',mode='w+',dtype=np.float16,shape=(len(P),GX*GY,6))
            for a in range(0,len(P),20000): out[a:a+20000]=gather(P[a:a+20000],N[a:a+20000],spp,seed=1+k*97+a)
            out.flush(); del out; os.rename(f+'.tmp',f); print('key',k,round(time.time()-t),'s',flush=True)
