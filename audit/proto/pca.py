import numpy as np
from decode import *
tot=0
for n in ['skin','nail','glove','fold','band','ruffle']:
    X=np.stack([pose(n,k)[0] for k in range(NK)]); Nn=np.stack([pose(n,k)[1] for k in range(NK)])   # K,V,3
    m=X.mean(0); A=(X-m).reshape(NK,-1); U,S,Vt=np.linalg.svd(A,full_matrices=False)
    out=[]
    for r in (4,6,8,10,12):
        R=(U[:,:r]*S[:r])@Vt[:r]; e=np.linalg.norm((A-R).reshape(NK,-1,3),axis=2); out.append((r,round(float(np.sqrt((e**2).mean())),4),round(float(np.percentile(e,99.9)),3)))
    print(n,X.shape[1],'move mm rms',round(float(np.sqrt((A**2).reshape(NK,-1,3).sum(2).mean())),2),out); tot+=X.shape[1]
print('total verts',tot)
