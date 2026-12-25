"""Light inside the pearl. K[c][x][y] = share of the light leaving at x that entered at y. Static: the pearl is rigid. sss.py walks"""
import numpy as np, time, sys, ctypes, subprocess
sys.path.insert(0,'/home/claude/jw'); import shape as SH
from scipy.spatial import cKDTree
subprocess.check_call('gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC /home/claude/jw/walk.c -o /home/claude/jw/walk.so -lm',shell=True); Lb=ctypes.CDLL('/home/claude/jw/walk.so'); ptr=lambda a:a.ctypes.data_as(ctypes.c_void_p)
SS=1.6; SA=np.array([.0025,.0085,.0220],np.float32); ETA=1.6          # reduced scattering, absorption per mm: nacre; cream because blue is eaten first
V,F=SH.sphere(5); P=SH.surface(V).astype(np.float32); N=SH.normal(P.astype(float)).astype(np.float32); n=len(V)
R=112; lo=SH.PC-SH.PS*1.35; hi=SH.PC+SH.PS*1.35; g=[np.linspace(lo[a],hi[a],R) for a in range(3)]; Q=np.stack(np.meshgrid(*g,indexing='ij'),-1).reshape(-1,3); FV=np.concatenate([SH.implicit(q) for q in np.array_split(Q,40)]).astype(np.float32)
T=256; u=(np.arange(T)+.5)/T*2-1; X,Y=np.meshgrid(u,u,indexing='ij'); Z=1-np.abs(X)-np.abs(Y); t=np.maximum(-Z,0); X,Y=X+np.where(X>=0,-t,t),Y+np.where(Y>=0,-t,t); D=np.stack([X,Y,Z],-1).reshape(-1,3); D/=np.linalg.norm(D,axis=1,keepdims=True); TAB=cKDTree(V).query(D)[1].astype(np.int32)
M=int(sys.argv[1]); K=np.zeros((3,n,n),np.float32); st=np.zeros(n,np.float32); a32=lambda x:np.ascontiguousarray(x,np.float32); l_,i_,pc,ps=a32(lo),a32((R-1)/(hi-lo)),a32(SH.PC),a32(SH.PS); t=time.time()
Lb.walk(ptr(P),ptr(N),n,ptr(FV),R,ptr(l_),ptr(i_),ptr(TAB),T,ptr(pc),ptr(ps),ctypes.c_float(SS),ptr(SA),ctypes.c_float(ETA),M,ptr(K),ptr(st))
a=K.sum(2); print('walks',M,'time',round(time.time()-t,1),'albedo rgb',a.mean(1).round(3),'min',a.min(1).round(3),'max',a.max(1).round(3),'mean steps',st.mean().round(1))
i=np.arange(0,n,7); d=np.linalg.norm(P[i][:,None,:]-P[None,:,:],axis=2); k=K[0][i]; print('mean distance entry-exit mm',((k*d).sum()/k.sum()).round(2),'share beyond 1, 3, 8 mm',[round(float(k[d>x].sum()/k.sum()),3) for x in (1,3,8)])
np.save('/home/claude/jw/K.npy',K)
