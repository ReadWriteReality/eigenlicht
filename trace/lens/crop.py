"""crop.py out.png scale lift(0/1) file:y,x,h,w ... : enlarged crops side by side"""
import sys, cv2, numpy as np
o,k,l=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); T=[]
for a in sys.argv[4:]:
    f,b=a.rsplit(':',1); y,x,h,w=map(int,b.split(',')); i=cv2.imread(f)[y:y+h,x:x+w]
    if l: i=(np.clip((i/255.)**.5,0,1)*255).astype('u1')
    T.append(cv2.resize(i,None,fx=k,fy=k,interpolation=cv2.INTER_NEAREST))
cv2.imwrite(o,np.hstack(T))
