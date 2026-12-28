"""The second opinion on src/settle.js: the same mixture from the same lamps, by numpy.  python3 audit/fewer_looks.py
Reads the lamps tools/fewer_looks.mjs wrote to work/looks/. Prints how far off the light is after every number of looks, plain and mixed, and how far our mixture is from numpy's."""
import numpy as np, glob, os, re
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','work','looks')
load=lambda f: np.fromfile(f,np.float32).reshape(-1,184,4)[...,:3].astype(float)          # looks x (180 patches, exposure, picture -> lamp factor, ...) x rgb
apart=lambda a,b: 100*np.abs(a/a.sum()-b/b.sum()).sum()/2                                  # % of the light that sits in the wrong place
def mix(L,m,c):                                                                            # of all mixtures of the last six lamps shown, the one that comes back most nearly unchanged, once more through the hand
    k=np.arange(max(0,m-6),m); X=L[k,:180,c].T; Y=(L[k+1,:180,c]/L[k+1,181,c][:,None]).T; s=np.linalg.norm(X,axis=0); X=X/s; Y=Y/s; G=X.T@X
    w,v=np.linalg.eig(np.linalg.solve(G+1e-10*np.trace(G)*np.eye(len(G)),X.T@Y)); i=np.argmax(np.where(abs(w.imag)<=1e-6*abs(w),w.real,-1)); r=Y@v[:,i].real; return np.maximum(r*np.sign(r.sum()),0)
for d in sorted(glob.glob(os.path.join(D,'*',''))):
    U=load(d+'ref.f32')[-1,:180]; runs={f[:-4].split('_')[-1]:load(f) for f in glob.glob(d+'start_*.f32')}; print(f'hand at {os.path.basename(d[:-1])} s, {len(runs)} first patches x 3 colours, % off, mean / worst')
    for m in (2,3,4,5,6,7,8,10,12,14,16):
        a=[apart(L[m,:180,c],U[:,c]) for L in runs.values() for c in range(3)]; b=[apart(mix(L,m,c),U[:,c]) for L in runs.values() for c in range(3)]
        print(f'{m:3d} looks   the loop {np.mean(a):7.3f} /{np.max(a):7.3f}   mixed by numpy {np.mean(b):7.3f} /{np.max(b):7.3f}')
    o=[(apart(load(f)[0,:180,c],mix(runs[f[:-4].split('_')[-1]],int(re.search(r'mix(\d+)_',f)[1]),c))) for f in glob.glob(d+'mix*.f32') for c in range(3)]; print(f'our mixture against numpy\'s: {max(o):.4f} % apart at most\n')
