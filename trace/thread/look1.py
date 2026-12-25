import numpy as np, cv2
c=np.load('dorsal_cov.npy'); h=np.load('dorsal_hei.npy'); nx=np.load('dorsal_nx.npy'); ny=np.load('dorsal_ny.npy')
x0,y0,n,z=1500,1500,260,4
up=lambda a: cv2.resize(a[y0:y0+n,x0:x0+n],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC)
cv2.imwrite('hei_d.png',up(h)); cv2.imwrite('shade_d.png',np.clip(up(nx).astype(int)-60,0,255).astype(np.uint8))
print(np.percentile(h[c>40],[1,5,25,50,75,95,99]))
