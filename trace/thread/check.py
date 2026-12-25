import numpy as np, cv2, sys
S={k:v for k,v in np.load('/tmp/thread/strands.npz').items()}; H=np.load('/tmp/thread/H.npy'); x0,y0,w,h=[int(q) for q in (sys.argv[1:5] if len(sys.argv)>4 else (1650,1750,550,550))]; z=2 if w>400 else 4; PPM=4096/225.28
base=(np.clip(cv2.resize(H[y0:y0+h,x0:x0+w],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC)/.4,0,1)*255).astype(np.uint8)
im=np.zeros((h*z,w*z,3),np.uint8)
def seg(im,X,r,col):
    q=((X+.5-[x0,y0])*z*8).astype(np.int32)
    for i in range(len(X)-1):
        cv2.line(im,tuple(int(v) for v in q[i]),tuple(int(v) for v in q[i+1]),col,max(1,int(round((r[i]+r[i+1])*PPM*z))),cv2.LINE_AA,3)
V,W=S['V'],S['W']; m=((V[W[:,0]]>[x0-20,y0-20])&(V[W[:,0]]<[x0+w+20,y0+h+20])).all(1)
for a,b in W[m]: seg(im,V[[a,b]],[.055,.055],(110,110,110))
p=np.r_[0,np.cumsum(S['n'])]; order=np.argsort(S['kind'],kind='stable'); COL={5:(0,0,255),1:(200,120,60),2:(90,200,90),3:(200,90,220),4:(80,200,255)}
for i in order:
    X,r=S['X'][p[i]:p[i+1]],S['r'][p[i]:p[i+1]]
    if ((X>[x0,y0])&(X<[x0+w,y0+h])).any(): seg(im,X,r*.9,COL[int(S['kind'][i])])
cv2.imwrite('/tmp/thread/check.png',np.hstack([im,cv2.cvtColor(base,cv2.COLOR_GRAY2BGR)]) if w<300 else im); cv2.imwrite('/tmp/thread/check_b.png',base)
