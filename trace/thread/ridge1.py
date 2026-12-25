import numpy as np, cv2, time
from scipy.ndimage import gaussian_filter
H=np.load('dorsal_H.npy'); c=np.load('dorsal_cov.npy').astype(np.float32)/255; A=np.load('dorsal_hei.npy').astype(np.float32)/255
def ridge(H,s):
    g=lambda ox,oy: gaussian_filter(H,(s,s),order=(oy,ox))*s*s
    xx,yy,xy=g(2,0),g(0,2),g(1,1); tr=(xx+yy)/2; d=np.sqrt(((xx-yy)/2)**2+xy**2); l1=tr-d; l2=tr+d      # l1 most negative
    th=.5*np.arctan2(2*xy,xx-yy)            # direction of the larger eigenvalue l2 -> along the ridge
    return np.maximum(-l1,0),np.maximum(-l1-np.abs(l2),0),th
x0,y0,w,h=1650,1750,700,700
for s in (1.2,2.4,3.2):
    r,r2,th=ridge(H[y0-40:y0+h+40,x0-40:x0+w+40],s); r2=r2[40:-40,40:-40]; print(s,np.percentile(r2,[50,90,99,99.8]))
    cv2.imwrite(f'ridge_{s}.png',cv2.resize((np.clip(r2/np.percentile(r2,99.7),0,1)*255).astype(np.uint8),None,fx=1.5,fy=1.5,interpolation=cv2.INTER_CUBIC))
cv2.imwrite('A_r.png',cv2.resize((A[y0:y0+h,x0:x0+w]*255).astype(np.uint8),None,fx=1.5,fy=1.5)); cv2.imwrite('H_r.png',cv2.resize((np.clip(H[y0:y0+h,x0:x0+w]/.3,0,1)*255).astype(np.uint8),None,fx=1.5,fy=1.5,interpolation=cv2.INTER_CUBIC))
