"""sheet.py out.png cols width a.png b.png ... : contact sheet with file names"""
import sys, cv2, numpy as np, os
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); T=[]
for f in sys.argv[4:]:
    i=cv2.imread(f); i=cv2.resize(i,(w,int(i.shape[0]*w/i.shape[1])),interpolation=cv2.INTER_AREA if i.shape[1]>w else cv2.INTER_CUBIC); cv2.putText(i,os.path.basename(f)[:-4],(6,14),0,.42,(120,220,255),1,cv2.LINE_AA); T.append(i)
h=max(i.shape[0] for i in T); T=[cv2.copyMakeBorder(i,0,h-i.shape[0],0,0,cv2.BORDER_CONSTANT) for i in T]
while len(T)%c: T.append(np.zeros_like(T[0]))
cv2.imwrite(o,np.vstack([np.hstack(T[i:i+c]) for i in range(0,len(T),c)]))
