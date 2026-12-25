import sys; sys.path.insert(0,'/home/claude/proto')
from loop_cycles import *
W,H=216,270
sc,lm,_=setup(W=W,H=H,spp=24)
t=time.time()
L=np.zeros((H,W,3),np.float32); L[150,60]=2500.
seq=[]
for k in range(9):
    A=render(sc,lm,L); 
    g=np.percentile(A,99.3,axis=(0,1)); I=A/np.maximum(g,1e-9)
    save(I*np.array([1,.86,.72])*.9,f'k{k:02d}.png'); np.save(OUT+f'k{k:02d}.npy',I); print(k,'gain',g,round(time.time()-t,1),flush=True)
    L=np.maximum(I,0)*np.array([1,.86,.72],np.float32)*8
