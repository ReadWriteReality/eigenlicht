import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
L=np.load('lines.npz'); H=np.load('H.npy'); R=np.load('ratio.npy')
at=lambda A,X: A[np.clip(np.round(X[:,1]).astype(int),0,4095),np.clip(np.round(X[:,0]).astype(int),0,4095)]
x0,y0,w,h=1650,1750,700,700; z=2
im=cv2.cvtColor((np.clip(cv2.resize(H[y0:y0+h,x0:x0+w],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC)/.5,0,1)*255).astype(np.uint8),cv2.COLOR_GRAY2BGR)
X,p=L['Xc'],L['pc']; r=at(R,X); hh=at(H,X); tot=0
for a,b in zip(p[:-1],p[1:]):
    if b-a<12: continue
    x=X[a:b]; 
    q=gaussian_filter1d(r[a:b],4,mode='nearest'); s=gaussian_filter1d(hh[a:b],4,mode='nearest')
    m=((x>[x0,y0])&(x<[x0+w,y0+h])).all(1)
    if not m.any(): continue
    pts=np.round((x+.5-[x0,y0])*z*8).astype(np.int32)
    for i in range(len(x)-1):
        v=q[i]; col=(0,int(np.clip((v-1)*170,0,255)),255-int(np.clip((v-1)*170,0,255))) if v<2.5 else (255,200,0)
        cv2.line(im,tuple(pts[i]),tuple(pts[i+1]),col,1,cv2.LINE_AA,3)
cv2.imwrite('cls.png',im[:1100,:1100])
m=((X>[x0,y0])&(X<[x0+w,y0+h])).all(1); print(np.histogram(r[m],bins=[0,.4,.6,.8,1,1.2,1.4,1.6,1.8,2,2.2,2.5,3,4,6]))
