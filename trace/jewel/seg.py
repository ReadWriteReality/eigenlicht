import sys; sys.path.insert(0,'/home/claude/eigen/bake')
import numpy as np
from decode import *
m=mesh('skinD'); print({k:(a.shape,a.min(0).round(2).tolist(),a.max(0).round(2).tolist()) for k,a in m['attr'].items()})
i=m['attr']['info']; print('info0 uniq', np.unique(np.round(i[:,0],2))[:30], len(np.unique(i[:,0])))
P,N,_=pose('skin',0); Q=P[m['vid']]
for f in np.unique(np.round(i[:,0])):
    s=np.round(i[:,0])==f; print(f, s.sum(), 'tt',i[s,1].min().round(2),i[s,1].max().round(2),'lo',Q[s].min(0).round(1),'hi',Q[s].max(0).round(1))
R=ring(0); print('ring local origin',R[:3,3],'pearl centre',R[:3,:3]@np.array([0,0,12.35])+R[:3,3])
