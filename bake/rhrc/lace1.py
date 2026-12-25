import numpy as np, cv2, sys, time
from rh import solve
im=cv2.imread('/home/claude/dl/glove/dorsal.webp',cv2.IMREAD_UNCHANGED)  # b=cov g=ny r=nx a=height
cov=im[:,:,0].astype(np.float32)/255; hei=im[:,:,3].astype(np.float32)/255
PPM=4096/225.28
def window(cx,cy,mm,N):
    s=mm*PPM; M=np.float32([[s/N,0,cx-s/2],[0,s/N,cy-s/2]])
    f=lambda a: cv2.warpAffine(a,M,(N,N),flags=cv2.WARP_INVERSE_MAP|(cv2.INTER_AREA if s/N>1.2 else cv2.INTER_CUBIC),borderValue=0)
    c,h=f(cov),f(hei)
    if s/N>1.2:
        k=s/N; c=f(cv2.GaussianBlur(cov,(0,0),k*.45)); h=f(cv2.GaussianBlur(hei,(0,0),k*.45))
    return np.clip(c,0,1),np.clip(h,0,1)
def shot(cx,cy,mm,N,lamps,air=.0009,thr=.55,name='x',expo=1.,power=1.):
    c,h=window(cx,cy,mm,N)
    s=np.zeros((N,N,4),np.float32)
    a=1-(1-air)*(1-thr*c**1.5); s[...,3]=a
    for (x,y,w,hh,col) in lamps:
        s[int(y-hh/2):int(y+hh/2),int(x-w/2):int(x+w/2)]=[*[q*power for q in col],1]
    t=time.time(); F=solve(s); 
    # thread: lit by the light in the glass around it, shaded by its relief against the direction the light travels
    L=F@np.array([.3,.5,.2],np.float32); Lb=cv2.GaussianBlur(L,(0,0),1.5)
    gx,gy=cv2.Sobel(np.log(Lb+1e-6),cv2.CV_32F,1,0,ksize=3,scale=1/8),cv2.Sobel(np.log(Lb+1e-6),cv2.CV_32F,0,1,ksize=3,scale=1/8); n=np.hypot(gx,gy)+1e-6; dx,dy=gx/n,gy/n
    hb=cv2.GaussianBlur(h,(0,0),max(N/1024*1.2,.6)); hx,hy=cv2.Sobel(hb,cv2.CV_32F,1,0,ksize=3,scale=1/8),cv2.Sobel(hb,cv2.CV_32F,0,1,ksize=3,scale=1/8)
    rel=np.clip(1-(hx*dx+hy*dy)*14,.15,3.)
    glow=cv2.GaussianBlur(F,(0,0),N/900)
    img=glow*(1-c[...,None])*.42 + (cv2.dilate(F,np.ones((3,3)))*c[...,None]*rel[...,None])*1.5
    m=s[...,3]>=1; img[m]=s[m][:,:3]
    e=expo/np.percentile(img,97); y=1-np.exp(-img*e)
    y=np.where(y<=.0031308,12.92*y,1.055*np.clip(y,0,1)**(1/2.4)-.055)
    cv2.imwrite(name+'.png',(np.clip(y,0,1)[...,::-1]*255).astype(np.uint8)); print(name,round(time.time()-t,1),'s')
if __name__=='__main__':
    N=1024
    R,G,B=(1,.02,.01),(.02,1,.04),(.02,.05,1)
    sp=9  # sub-pixel pitch in cells
    lam=lambda x,y,k=1: [(x-sp*k,y,6*k,18*k,R),(x,y,6*k,18*k,G),(x+sp*k,y,6*k,18*k,B)]
    shot(1430,1830,26,N,lam(505,560),name='macro_a',power=6)
    shot(1700,2010,44,N,lam(512,512),name='macro_b',power=6)
    shot(2048,2048,232,N,lam(470,440,.7),name='whole',air=.0006,power=30)
