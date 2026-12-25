from lace1 import *
def shot2(cx,cy,mm,N,lamps,air=.0008,thr=.05,name='x',key=.5,comp=.55,hz=.35):
    c,h=window(cx,cy,mm,N); s=np.zeros((N,N,4),np.float32); s[...,3]=1-(1-air)*(1-thr*c**1.3)
    for (x,y,w,hh,col) in lamps: s[int(y-hh/2):int(y+hh/2),int(x-w/2):int(x+w/2)]=[*col,1]
    F=solve(s); L=F@np.array([.33,.34,.33],np.float32); Lb=cv2.GaussianBlur(L,(0,0),2.)
    gx,gy=cv2.Sobel(np.log(Lb+1e-7),cv2.CV_32F,1,0,ksize=3,scale=1/8),cv2.Sobel(np.log(Lb+1e-7),cv2.CV_32F,0,1,ksize=3,scale=1/8); n=np.hypot(gx,gy)+1e-6; dx,dy=gx/n,gy/n
    hb=cv2.GaussianBlur(h,(0,0),max(N/1024*1.3,.6)); hx,hy=cv2.Sobel(hb,cv2.CV_32F,1,0,ksize=3,scale=1/8),cv2.Sobel(hb,cv2.CV_32F,0,1,ksize=3,scale=1/8)
    rel=np.clip(1-(hx*dx+hy*dy)*16,.10,3.2)
    img=F*(hz*(1-c[...,None])) + F*(c[...,None]*rel[...,None])*1.6
    Y=img.max(-1,keepdims=True)+1e-9; ref=np.percentile(Y,60); y=(Y/ref*key)**comp; y=y/(1+y*.55); img=img/Y*y
    m=s[...,3]>=1; img[m]=s[m][:,:3]*2
    img=img/np.percentile(img,99.8); img=np.clip(img,0,None); img=1-np.exp(-img*2.2)
    img=np.where(img<=.0031308,12.92*img,1.055*np.clip(img,0,1)**(1/2.4)-.055); cv2.imwrite(name+'.png',(np.clip(img,0,1)[...,::-1]*255).astype(np.uint8)); print(name)
N=1024; R,G,B=(1,.03,.02),(.03,1,.05),(.03,.06,1); sp=9
lam=lambda x,y,k=1: [(x-sp*k,y,6*k,18*k,R),(x,y,6*k,18*k,G),(x+sp*k,y,6*k,18*k,B)]
shot2(1430,1830,26,N,lam(505,560,1.4),name='m2_a',thr=.045)
shot2(1700,2010,60,N,lam(512,512),name='m2_b',thr=.05)
shot2(2048,2048,232,N,lam(470,440,.6),name='m2_w',thr=.022,air=.0003,comp=.6)
