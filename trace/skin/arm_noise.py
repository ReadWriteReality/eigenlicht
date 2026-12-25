import numpy as np, cv2
from geo import *
g=Geo(); P=g.pos('skin'); F=np.concatenate([g.tri('skinD'),g.tri('skinP'),g.tri('skinA')]); L=np.load('light0.npz'); eye,at=orb(-62,7,420,[-70,-140,-10]); gain=np.array([1.65,1.157,.855]); W=np.array([1,.86,.72]); A=np.array([.8,.5,.38]); out=[]
for k in ('dec','ts','raw'):
    im=raster(P,F,np.maximum(L[k][:,:3],0)*A/gain*W*2.5,eye,at,480,600); out.append(im)
cv2.imwrite('arm_noise.png',(srgb(np.hstack(out))[:,:,::-1]*255).astype(np.uint8))
