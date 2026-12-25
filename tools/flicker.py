# flicker.py part...: second difference of a small copy of the picture. A flash or a jump is a spike far above its neighbours
import cv2, numpy as np, sys
for f in sys.argv[1:]:
    c=cv2.VideoCapture(f'/home/claude/eigen/film/part_{f}.mp4'); p=q=None; j=[0]; m=[]
    while True:
        ok,x=c.read()
        if not ok: break
        h,w=x.shape[:2]; top=round(h*.066/2)*2; x=cv2.resize(x[top:top+round(w*1.25)],(180,225),interpolation=cv2.INTER_AREA).astype(np.float32); m.append(x.mean())
        if q is not None: j.append(np.abs(x-2*p+q).mean())
        q,p=p,x
    j=np.array(j); r=np.array([j[i]/(np.median(j[max(0,i-9):i+10])+.15) for i in range(len(j))]); k=np.argsort(-r)[:4]
    print(f,'frames',len(m),'mean %.1f..%.1f'%(min(m),max(m)),'jerk median %.2f'%np.median(j),'spikes (frame, value, times its neighbours):',[(int(i)+1,round(float(j[i]),2),round(float(r[i]),1)) for i in k if r[i]>2.2])
