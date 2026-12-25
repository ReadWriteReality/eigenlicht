import cv2, numpy as np
for n in ('dorsal','palmar'):
    im=cv2.imread(f'/home/claude/dl/glove/{n}.webp',cv2.IMREAD_UNCHANGED); print(n,im.shape,im.dtype,[im[...,k].mean() for k in range(4)])
    c=im[:,:,0]; h=im[:,:,3]
    cv2.imwrite(f'{n}_cov.png',cv2.resize(c,(1400,1400),interpolation=cv2.INTER_AREA))
    np.save(f'{n}_cov.npy',c); np.save(f'{n}_hei.npy',h); np.save(f'{n}_nx.npy',im[:,:,2]); np.save(f'{n}_ny.npy',im[:,:,1])
