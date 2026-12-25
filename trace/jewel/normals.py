import sys,os; os.chdir('/home/claude/src/lace-glove-webgpu'); sys.path.insert(0,'tools'); sys.path.insert(0,'/home/claude/eigen/bake')
import numpy as np
import ring as RG
R=np.load('/home/claude/eigen/work/ring_lod.npz'); print({k:v.shape for k,v in R.items()})
p,n,f=R['gold_hi_p'].astype(float),R['gold_hi_n'].astype(float),R['gold_hi_f']
def grad(q,h=.03):
    e=np.eye(3)*h; g=np.stack([RG.gold(q+e[i])-RG.gold(q-e[i]) for i in range(3)],1); return g/np.linalg.norm(g,axis=1,keepdims=True)
d=RG.gold(p); print('sdf at verts: mean',d.mean(),'std',d.std(),'pct',np.percentile(d,[1,50,99]))
for h in (.03,.08):
    g=grad(p,h); a=np.degrees(np.arccos(np.clip((g*n).sum(1),-1,1))); print('h',h,'angle mesh normal vs gradient: mean',a.mean().round(2),'p50',np.percentile(a,50).round(2),'p90',np.percentile(a,90).round(2),'p99',np.percentile(a,99).round(2))
# pearl
p,n,f=R['pearl_hi_p'].astype(float),R['pearl_hi_n'].astype(float),R['pearl_hi_f']
q=(p-RG.PC)/RG.PS; l=np.linalg.norm(q,axis=1); dd=q/l[:,None]; r=RG.pearl_dir(dd); print('pearl radial error (relative)',np.abs(l-r).mean(),np.abs(l-r).max())
def F(q): l=np.linalg.norm(q,axis=1); return l-RG.pearl_dir(q/l[:,None])
def gp(p,h=.02):
    e=np.eye(3)*h; g=np.stack([F((p+e[i]-RG.PC)/RG.PS)-F((p-e[i]-RG.PC)/RG.PS) for i in range(3)],1); return g/np.linalg.norm(g,axis=1,keepdims=True)
g=gp(p); a=np.degrees(np.arccos(np.clip((g*n).sum(1),-1,1))); print('pearl normals: mean',a.mean().round(2),'p90',np.percentile(a,90).round(2),'p99',np.percentile(a,99).round(2))
E=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); print('pearl edge mm',np.linalg.norm(p[E[:,0]]-p[E[:,1]],axis=1).mean())
p,f=R['gold_hi_p'],R['gold_hi_f']; E=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); L=np.linalg.norm(p[E[:,0]]-p[E[:,1]],axis=1); print('gold edge mm mean',L.mean(),'p95',np.percentile(L,95))
