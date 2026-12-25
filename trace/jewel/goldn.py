"""Gold normals from the formula itself (polished: gradient averaged over 0.1 mm), oct16. Writes blob parts to /home/claude/jw/blob/"""
import sys,os; os.makedirs('/home/claude/jw/blob',exist_ok=True); os.chdir('/home/claude/src/lace-glove-webgpu'); sys.path.insert(0,'tools')
import numpy as np, ring as RG
L=np.load('/home/claude/eigen/work/ring_lod.npz'); p=L['gold_hi_p'].astype(float); f=L['gold_hi_f']
def grad(q,h=.03):
    e=np.eye(3)*h; g=np.stack([RG.gold(q+e[i])-RG.gold(q-e[i]) for i in range(3)],1); return g/(np.linalg.norm(g,axis=1,keepdims=True)+1e-9)
rng=np.random.default_rng(1); n=np.zeros_like(p); K=26
for k in range(K):
    z=rng.normal(size=(1,3)); z*= .11/ np.sqrt(3) * np.linalg.norm(z)/np.linalg.norm(z) ; n+=grad(p+z)+grad(p-z)
n/=np.linalg.norm(n,axis=1,keepdims=True)
fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12; m=(n[f].mean(1)*fn).sum(1); print('faces against their normals',(m<0).sum(),'of',len(f),'mean cos',m.mean().round(3))
a=np.degrees(np.arccos(np.clip((n*L['gold_hi_n']).sum(1),-1,1))); print('change against shipped normals, mean deg',a.mean().round(2))
q=n/np.abs(n).sum(1,keepdims=True); e=q[:,:2].copy(); b=q[:,2]<0; sg=np.where(e>=0,1,-1); e[b]=((1-np.abs(q[:,1::-1]))*sg)[b]; o=np.round(e*32767).astype(np.int16); o.tofile('/home/claude/jw/blob/goldn.i16'); print(o.shape)
