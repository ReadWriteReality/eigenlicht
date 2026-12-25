# joints.py: mean change from frame to frame (of 255) in the little films of the joints; a pop is a spike
import cv2, glob, numpy as np
for f in sorted(glob.glob('/home/claude/eigen/film/part_*.mp4')):
    c=cv2.VideoCapture(f); p=None; d=[]; m=[]
    while True:
        ok,x=c.read()
        if not ok: break
        h,w=x.shape[:2]; top=round(h*.066/2)*2; x=x[top:top+round(w*1.25)].astype(np.float32); m.append(x.mean())
        if p is not None: d.append(np.abs(cv2.GaussianBlur(x-p,(0,0),2)).mean())
        p=x
    print(f[-8:-4],'mean',np.round(m,1),'\n     change',np.round(d,2))
