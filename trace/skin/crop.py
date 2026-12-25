# crop.py in.png x y w h scale out.png [gain]: a piece of a render, enlarged; prints mean colours
import sys, cv2, numpy as np
f,x,y,w,h,s,o=sys.argv[1],*map(int,sys.argv[2:6]),float(sys.argv[6]),sys.argv[7]; g=float(sys.argv[8]) if len(sys.argv)>8 else 1
i=cv2.imread(f)[y:y+h,x:x+w]
if g!=1:
    l=(i/255.)**2.2*g; i=(np.clip(l,0,1)**(1/2.2)*255).astype(np.uint8)
cv2.imwrite(o,cv2.resize(i,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC if s>1 else cv2.INTER_AREA))
m=i.reshape(-1,3)[:,::-1]; print('mean',m.mean(0).round(1),'median',np.median(m,0),'p95',np.percentile(m,95,axis=0))
